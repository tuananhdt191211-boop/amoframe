"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { afterLogin } from "@/lib/auth-redirect";
import { blockedShared, clientIp, hitShared, resetShared } from "@/lib/rate-limit";
import { createSession, deleteSession } from "@/lib/session";
import { formToObject, invalid, loginSchema, signupSchema, type FormState } from "@/lib/validation";
import { authStateIn, formSiteLang } from "@/lib/auth-text";

const NO_PASSWORD = ["password"];
const LOGIN_LIMIT = 8; // lần thử sai
const LOGIN_WINDOW = 15 * 60_000; // trong 15 phút
/** Hash giả để so sánh khi email không tồn tại: thời gian phản hồi như nhau, không dò được email nào đã đăng ký */
const DUMMY_HASH = "$2b$10$KsnBEEPue7hupPoP5id8YuecHzg.K2gxuXvRMbMWVOuvG97OJparu";

/** Form tiếng Anh (/en/signup, input ẩn lang=en) nhận lỗi bằng tiếng Anh */
export async function signup(prev: FormState, formData: FormData): Promise<FormState> {
  return authStateIn(formSiteLang(formData), await signupForm(prev, formData));
}

async function signupForm(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw, NO_PASSWORD);

  if (!(await hitShared(`signup:${await clientIp()}`, 10, 60 * 60_000))) {
    return { ...invalid({}, raw, NO_PASSWORD), message: "Bạn thao tác quá nhiều, vui lòng thử lại sau." };
  }

  const { name, email, password } = parsed.data;
  const exists = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return invalid({ email: ["Email này đã được đăng ký"] }, raw, NO_PASSWORD);

  const user = await db.user.create({
    data: { name, email, passwordHash: await bcrypt.hash(password, 10) },
    select: { id: true },
  });
  await createSession(user.id);
  redirect(afterLogin("USER", formData.get("next")));
}

/**
 * Kiểm tra email + mật khẩu, có giới hạn số lần SAI theo IP và theo email.
 * Chỉ đếm lần sai: nhiều người dùng chung một IP (mạng di động, wifi công ty) không chặn nhau khi đăng nhập đúng.
 * Trả về user hoặc thông báo lỗi (không nói rõ sai email hay mật khẩu).
 */
async function checkCredentials(email: string, password: string, scope: string) {
  const ipKey = `${scope}:ip:${await clientIp()}`;
  const emailKey = `${scope}:email:${email}`;
  if ((await blockedShared(ipKey, LOGIN_LIMIT * 3)) || (await blockedShared(emailKey, LOGIN_LIMIT))) {
    return { error: "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút." } as const;
  }
  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    await Promise.all([hitShared(ipKey, LOGIN_LIMIT * 3, LOGIN_WINDOW), hitShared(emailKey, LOGIN_LIMIT, LOGIN_WINDOW)]);
    return { error: "Email hoặc mật khẩu không đúng" } as const;
  }
  await resetShared(emailKey);
  return { user } as const;
}

export async function login(prev: FormState, formData: FormData): Promise<FormState> {
  return authStateIn(formSiteLang(formData), await loginForm(prev, formData));
}

async function loginForm(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw, NO_PASSWORD);

  const result = await checkCredentials(parsed.data.email, parsed.data.password, "login");
  if ("error" in result) return { ...invalid({}, raw, NO_PASSWORD), message: result.error };
  if (result.user.blockedAt) {
    return { ...invalid({}, raw, NO_PASSWORD), message: "Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ." };
  }
  await createSession(result.user.id);
  // Admin đăng nhập ở trang thường cũng được đưa vào khu quản trị
  redirect(afterLogin(result.user.role, formData.get("next")));
}

/** Đăng nhập khu quản trị: chỉ tài khoản có role ADMIN (tạo bằng `npm run admin:create`). */
export async function adminLogin(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw, NO_PASSWORD);

  const result = await checkCredentials(parsed.data.email, parsed.data.password, "admin");
  // Không cho biết tài khoản có tồn tại hay không phải admin
  const user = "user" in result ? result.user : null;
  if (!user || (user.role !== "ADMIN" && user.role !== "STAFF") || user.blockedAt) {
    const limited = "error" in result && result.error?.startsWith("Đăng nhập sai quá");
    return { ...invalid({}, raw, NO_PASSWORD), message: limited ? result.error : "Thông tin đăng nhập không hợp lệ" };
  }
  await createSession(user.id);
  const next = afterLogin(user.role, formData.get("next"));
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function logout() {
  await deleteSession();
  redirect("/");
}

export async function adminLogout() {
  await deleteSession();
  redirect("/admin/login");
}
