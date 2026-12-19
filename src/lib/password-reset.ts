import "server-only";
import crypto from "node:crypto";
import { db } from "./db";

/** Link đặt lại mật khẩu còn hạn trong bao lâu */
export const RESET_TTL_MS = 30 * 60_000;

export const newResetToken = () => crypto.randomBytes(32).toString("base64url");
export const hashResetToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** Token còn dùng được (chưa dùng, chưa hết hạn, tài khoản không bị khóa) hoặc null */
export async function findValidResetToken(token: unknown) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    include: { user: { select: { id: true, email: true, role: true, blockedAt: true } } },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now() || row.user.blockedAt) return null;
  return row;
}
