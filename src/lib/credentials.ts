import "server-only";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { blockedShared, clientIp, hitShared, resetShared } from "./rate-limit";

const LOGIN_LIMIT = 8; // lần thử sai
const LOGIN_WINDOW = 15 * 60_000; // trong 15 phút
/** Hash giả để so sánh khi email không tồn tại: thời gian phản hồi như nhau, không dò được email nào đã đăng ký */
const DUMMY_HASH = "$2b$10$KsnBEEPue7hupPoP5id8YuecHzg.K2gxuXvRMbMWVOuvG97OJparu";

/**
 * Kiểm tra email + mật khẩu, có giới hạn số lần SAI theo IP và theo email.
 * Chỉ đếm lần sai: nhiều người dùng chung một IP (mạng di động, wifi công ty) không chặn nhau khi đăng nhập đúng.
 * Trả về user hoặc thông báo lỗi (không nói rõ sai email hay mật khẩu).
 */
export async function checkCredentials(email: string, password: string, scope: string) {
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
