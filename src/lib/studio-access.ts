import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { type AuthUserLike, hasPermission } from "./permissions";
import { isAlbumExpired } from "./studio-expiry";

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
  /** Hạn bàn giao (studio-expiry.ts): qua hạn thì chỉ người quản lý album còn xem được */
  expiresAt: Date | null;
  profile: { userId: string; isPublic: boolean; user: { blockedAt: Date | null } };
};

/** Phần select Prisma đủ cho albumAccess */
export const ACCESS_ALBUM_SELECT = {
  id: true,
  visibility: true,
  expiresAt: true,
  profile: { select: { userId: true, isPublic: true, user: { select: { blockedAt: true } } } },
} as const;

/**
 * Luật xem album Studio dùng chung cho route ảnh, bình luận, chọn ảnh và thả tim:
 * chủ luôn xem được; PRIVATE chỉ chủ; PASSCODE cần cookie PIN; PUBLIC cần Studio đang công khai.
 * canManage: chủ, hoặc người quản trị có quyền studio:edit_any (xem được mọi album, thấy cả ảnh đang ẩn, không tính lượt xem / tải).
 * Album đã qua hạn bàn giao (expiresAt): chỉ người quản lý xem được, khách thì `expired`.
 */
export async function albumAccess(album: AccessAlbum, user: AuthUserLike | null): Promise<{ canView: boolean; isOwner: boolean; canManage: boolean; expired?: boolean }> {
  if (album.profile.user.blockedAt) return { canView: false, isOwner: false, canManage: false };
  const isOwner = !!user && user.id === album.profile.userId;
  const canManage = isOwner || hasPermission(user, "studio:edit_any");
  if (canManage) return { canView: true, isOwner, canManage };
  if (isAlbumExpired(album.expiresAt)) return { canView: false, isOwner, canManage, expired: true };
  if (album.visibility === "PRIVATE") return { canView: false, isOwner, canManage };
  if (album.visibility === "PASSCODE") return { canView: await hasAlbumPasscodeAccess(album.id), isOwner, canManage };
  return { canView: album.profile.isPublic, isOwner, canManage };
}
