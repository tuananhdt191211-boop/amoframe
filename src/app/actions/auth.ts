"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AD_COOKIE, cleanAdSource } from "@/lib/ad-source";
import { db } from "@/lib/db";
import { afterLogin } from "@/lib/auth-redirect";
import { checkCredentials } from "@/lib/credentials";
import { clientIp, hitShared } from "@/lib/rate-limit";
import { createSession, deleteSession } from "@/lib/session";
import { formToObject, invalid, loginSchema, signupSchema, type FormState } from "@/lib/validation";
import { authStateIn, formSiteLang } from "@/lib/auth-text";

const NO_PASSWORD = ["password"];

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
    data: { name, email, passwordHash: await bcrypt.hash(password, 10), adSource: cleanAdSource((await cookies()).get(AD_COOKIE)?.value) },
    select: { id: true },
  });
  await createSession(user.id);
  redirect(afterLogin("USER", formData.get("next")));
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
