import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import crypto from "node:crypto";

const PASSCODE_COOKIE_PREFIX = "studio_pin_";
const VISITOR_COOKIE = "vid"; // Tái sử dụng đúng tên cookie khách từ /moments

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Thiếu biến môi trường SESSION_SECRET");
  return new TextEncoder().encode(secret);
}

export async function grantAlbumPasscode(albumId: string) {
  const token = await new SignJWT({ albumId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());

  const store = await cookies();
  store.set(`${PASSCODE_COOKIE_PREFIX}${albumId}`, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function hasAlbumPasscodeAccess(albumId: string): Promise<boolean> {
  const store = await cookies();
  const token = store.get(`${PASSCODE_COOKIE_PREFIX}${albumId}`)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ["HS256"] });
    return payload.albumId === albumId;
  } catch {
    return false;
  }
}

export async function getOrCreateVisitorId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(VISITOR_COOKIE)?.value;
  if (existing) return existing;

  const vid = crypto.randomUUID();
  store.set(VISITOR_COOKIE, vid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return vid;
}

export async function readVisitorId(): Promise<string | null> {
  const store = await cookies();
  return store.get(VISITOR_COOKIE)?.value ?? null;
}
type AccessAlbum = {
  id: string;
  visibility: "PUBLIC" | "PASSCODE" | "PRIVATE";
  profile: { userId: string; isPublic: boolean; user: { blockedAt: Date | null } };
};

/** Phần select Prisma đủ cho albumAccess */
export const ACCESS_ALBUM_SELECT = {
  id: true,
  visibility: true,
  profile: { select: { userId: true, isPublic: true, user: { select: { blockedAt: true } } } },
} as const;

/**
 * Luật xem album Studio dùng chung cho route ảnh, bình luận, chọn ảnh và thả tim:
 * chủ luôn xem được; PRIVATE chỉ chủ; PASSCODE cần cookie PIN; PUBLIC cần Studio đang công khai.
 */
export async function albumAccess(album: AccessAlbum, userId: string | null): Promise<{ canView: boolean; isOwner: boolean }> {
  if (album.profile.user.blockedAt) return { canView: false, isOwner: false };
  const isOwner = !!userId && userId === album.profile.userId;
  if (isOwner) return { canView: true, isOwner };
  if (album.visibility === "PRIVATE") return { canView: false, isOwner };
  if (album.visibility === "PASSCODE") return { canView: await hasAlbumPasscodeAccess(album.id), isOwner };
  return { canView: album.profile.isPublic, isOwner };
}
