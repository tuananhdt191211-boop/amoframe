import "server-only";
import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

/**
 * Đăng nhập app bằng trình duyệt (cần cho tài khoản Google / Facebook, vốn không có mật khẩu), theo kiểu OAuth + PKCE:
 *   1. App tạo `verifier` ngẫu nhiên, mở /dashboard/app-login?challenge=SHA256(verifier)&redirect=amoframestudio://auth
 *   2. Người dùng đăng nhập web như thường rồi bấm đồng ý; web chuyển về app kèm mã sống 2 phút.
 *   3. App đổi mã + verifier lấy khóa phiên ở POST /api/app/login. App khác bắt được mã cũng vô dụng vì thiếu verifier.
 */

const CODE_TTL = "2m";
const key = () => {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("Thiếu biến môi trường SESSION_SECRET");
  // Khóa ký riêng: mã đăng nhập không dùng thay khóa phiên được
  return new TextEncoder().encode(`app-login:${s}`);
};

const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
export const isChallenge = (v: unknown): v is string => typeof v === "string" && CHALLENGE_RE.test(v);

/** Chỉ chuyển về app của mình; Expo Go (exp://) chỉ được phép khi chạy thử trên máy */
export function isAppRedirect(v: unknown): v is string {
  if (v === "amoframestudio://auth") return true;
  return process.env.NODE_ENV !== "production" && typeof v === "string" && /^exps?:\/\/[\w.:-]+\/--\/auth$/.test(v);
}

export const createLoginCode = (userId: string, challenge: string) =>
  new SignJWT({ sub: userId, challenge }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(CODE_TTL).sign(key());

/** Trả id người dùng nếu mã còn hạn và khớp verifier */
export async function redeemLoginCode(code: unknown, verifier: unknown): Promise<string | null> {
  if (typeof code !== "string" || typeof verifier !== "string" || verifier.length < 43 || verifier.length > 128) return null;
  try {
    const { payload } = await jwtVerify(code, key(), { algorithms: ["HS256"] });
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    return payload.challenge === challenge && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
