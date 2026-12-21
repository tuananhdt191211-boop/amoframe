"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { afterLogin } from "@/lib/auth-redirect";
import { authStateIn, formSiteLang } from "@/lib/auth-text";
import { EmailError, emailConfig, emailLayout, sendEmail } from "@/lib/email";
import { RESET_TTL_MS, findValidResetToken, hashResetToken, newResetToken } from "@/lib/password-reset";
import { clientIp, hitShared, resetShared } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { hrefIn, type SiteLang } from "@/lib/site-lang";
import { formToObject, invalid, type FormState } from "@/lib/validation";

const NO_PASSWORD = ["password", "password2", "token"];

const requestSchema = z.object({ email: z.email("Email không hợp lệ").trim().toLowerCase() });
const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(100),
    password2: z.string(),
  })
  .refine((v) => v.password === v.password2, { path: ["password2"], message: "Hai mật khẩu không khớp" });

/** Bước 1: nhập email, gửi link đặt lại. Luôn trả cùng một câu để không dò được email nào đã đăng ký. */
export async function requestPasswordReset(prev: FormState, formData: FormData): Promise<FormState> {
  const lang = formSiteLang(formData);
  return authStateIn(lang, await requestForm(lang, formData));
}

async function requestForm(lang: SiteLang, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const { email } = parsed.data;

  const config = await emailConfig();
  if (!config) return { ...invalid({}, raw), message: "Chức năng quên mật khẩu chưa được bật. Vui lòng liên hệ hỗ trợ." };
  if (!(await hitShared(`reset:ip:${await clientIp()}`, 5, 60 * 60_000)) || !(await hitShared(`reset:email:${email}`, 3, 60 * 60_000))) {
    return { ...invalid({}, raw), message: "Bạn thao tác quá nhiều, vui lòng thử lại sau." };
  }

  // Tra tài khoản và gửi mail sau khi đã trả lời: thời gian phản hồi như nhau dù email có tồn tại hay không
  after(async () => {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, blockedAt: true } });
    if (!user || user.blockedAt || email.endsWith("@oauth.invalid")) return;
    const token = newResetToken();
    await db.$transaction([
      db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      db.passwordResetToken.create({ data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) } }),
    ]);
    const link = `${siteUrl()}${hrefIn(lang, "/reset-password")}?token=${token}`;
    try {
      await sendEmail({ to: email, ...resetEmail(lang, user.name, link) }, config);
    } catch (e) {
      console.error("password reset email:", e instanceof EmailError ? e.message : e);
    }
  });

  return {
    ok: true,
    message: "Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu trong vài phút. Nhớ xem cả mục Spam / Quảng cáo.",
    values: { email },
  };
}

function resetEmail(lang: SiteLang, name: string, link: string) {
  const minutes = RESET_TTL_MS / 60_000;
  if (lang === "en") {
    const lines = [`Hi ${name},`, `We received a request to reset the password of your ${SITE_NAME} account. The link works once and expires in ${minutes} minutes.`];
    const footer = "If you did not ask for this, ignore this email: your password stays the same.";
    return {
      subject: `Reset your ${SITE_NAME} password`,
      html: emailLayout({ title: "Reset your password", lines, button: { href: link, label: "Choose a new password" }, footer }),
      text: `${lines.join("\n\n")}\n\n${link}\n\n${footer}`,
    };
  }
  const lines = [`Chào ${name},`, `Chúng tôi nhận được yêu cầu đặt lại mật khẩu tài khoản ${SITE_NAME} của bạn. Link chỉ dùng được một lần và hết hạn sau ${minutes} phút.`];
  const footer = "Nếu bạn không yêu cầu, hãy bỏ qua email này: mật khẩu của bạn vẫn giữ nguyên.";
  return {
    subject: `Đặt lại mật khẩu ${SITE_NAME}`,
    html: emailLayout({ title: "Đặt lại mật khẩu", lines, button: { href: link, label: "Đặt mật khẩu mới" }, footer }),
    text: `${lines.join("\n\n")}\n\n${link}\n\n${footer}`,
  };
}

/** Bước 2: mở link trong email, đặt mật khẩu mới. Xong thì đăng xuất mọi máy khác và đăng nhập luôn. */
export async function resetPassword(prev: FormState, formData: FormData): Promise<FormState> {
  return authStateIn(formSiteLang(formData), await resetForm(formData));
}

async function resetForm(formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = resetSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw, NO_PASSWORD);
  const expired = { ...invalid({}, raw, NO_PASSWORD), message: "Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu link mới." };

  const row = await findValidResetToken(parsed.data.token);
  if (!row) return expired;
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  // Mốc tính theo giây vì thời điểm tạo phiên (iat) làm tròn xuống giây
  const validAfter = new Date(Math.floor(Date.now() / 1000) * 1000);
  const used = await db.$transaction(async (tx) => {
    // Chỉ một request dùng được token (hai tab bấm cùng lúc)
    const claim = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claim.count !== 1) return false;
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, sessionsValidAfter: validAfter } });
    await tx.passwordResetToken.deleteMany({ where: { userId: row.userId, usedAt: null } });
    return true;
  });
  if (!used) return expired;

  await resetShared(`login:email:${row.user.email}`);
  await createSession(row.userId);
  redirect(afterLogin(row.user.role, null));
}
