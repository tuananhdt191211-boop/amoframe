import "server-only";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const COOKIE_NAME = "session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 ngày

function getKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Thiếu biến môi trường SESSION_SECRET");
  return new TextEncoder().encode(secret);
}

export type SessionPayload = { userId: string };
/** `issuedAt`: lúc tạo phiên (ms), so với `User.sessionsValidAfter` */
export type Session = SessionPayload & { issuedAt: number };

/** Khóa phiên đã ký: web cất trong cookie, app điện thoại cất trong kho khóa của máy và gửi `Authorization: Bearer` */
export async function signSession(userId: string) {
  return new SignJWT({ userId } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getKey());
}

export async function createSession(userId: string) {
  const token = await signSession(userId);

  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

const bearerToken = (h: string | null) => (h?.startsWith("Bearer ") ? h.slice(7).trim() : undefined);

export async function getSession(): Promise<Session | null> {
  // App điện thoại không có cookie: gửi cùng loại khóa trong header Authorization
  const token = (await cookies()).get(COOKIE_NAME)?.value ?? bearerToken((await headers()).get("authorization"));
  if (!token) return null;
  // jwtVerify reads the current time to check expiry. Run it at request time.
  await io();
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    return typeof payload.userId === "string" ? { userId: payload.userId, issuedAt: (payload.iat ?? 0) * 1000 } : null;
  } catch {
    return null;
  }
}

export async function deleteSession() {
  (await cookies()).delete(COOKIE_NAME);
}
