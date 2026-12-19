"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { refresh, updateTag } from "next/cache";
import { getMyWedding } from "@/lib/dal";
import { db } from "@/lib/db";
import { MOMENTS_TAG } from "@/lib/moments";
import { clientIp, hit } from "@/lib/rate-limit";
import { REPORT_REASONS } from "@/lib/report-reasons";

const VISITOR_COOKIE = "vid";

/** Mã ngẫu nhiên của trình duyệt khách (không cần đăng nhập) để mỗi người chỉ thả tim một lần mỗi ảnh. */
async function visitorId() {
  const jar = await cookies();
  let id = jar.get(VISITOR_COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = randomUUID();
    jar.set(VISITOR_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return id;
}

/**
 * Chủ thiệp xin công khai một ảnh lên trang Khoảnh khắc (chờ admin duyệt) hoặc rút lại.
 * Ảnh đã bị từ chối thì không xin lại được.
 */
export async function setPhotoShared(weddingId: string, photoId: string, share: boolean) {
  const wedding = await getMyWedding(weddingId);
  const photo = await db.photo.findFirst({ where: { id: photoId, weddingId: wedding.id }, select: { shareStatus: true } });
  if (!photo || photo.shareStatus === "REJECTED") return;
  if (share && photo.shareStatus !== "PRIVATE") return;
  await db.photo.update({
    where: { id: photoId },
    data: share ? { shareStatus: "PENDING", sharedAt: new Date() } : { shareStatus: "PRIVATE", sharedAt: null },
  });
  updateTag(MOMENTS_TAG);
  refresh();
}

/** Thả / bỏ tim. Trả về trạng thái mới để nút tim cập nhật ngay. */
export async function toggleLike(photoId: string): Promise<{ liked: boolean; count: number } | null> {
  if (!hit(`like:${await clientIp()}`, 120, 10 * 60_000)) return null;
  const vid = await visitorId();
  const photo = await db.photo.findFirst({ where: { id: photoId, shareStatus: "APPROVED" }, select: { id: true } });
  if (!photo) return null;

  const existing = await db.photoLike.findUnique({ where: { photoId_visitorId: { photoId, visitorId: vid } } });
  const updated = await db.$transaction(async (tx) => {
    if (existing) {
      await tx.photoLike.delete({ where: { photoId_visitorId: { photoId, visitorId: vid } } });
      return tx.photo.update({ where: { id: photoId }, data: { likeCount: { decrement: 1 } }, select: { likeCount: true } });
    }
    await tx.photoLike.create({ data: { photoId, visitorId: vid } });
    return tx.photo.update({ where: { id: photoId }, data: { likeCount: { increment: 1 } }, select: { likeCount: true } });
  });
  // Số tim và thứ tự "Nổi bật" phải đúng khi người thả tim tải lại trang
  updateTag(MOMENTS_TAG);
  return { liked: !existing, count: Math.max(0, updated.likeCount) };
}

/** Khách báo cáo ảnh vi phạm; admin xử lý ở /admin/moderation. */
export async function reportPhoto(photoId: string, reason: string) {
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { ok: false };
  if (!hit(`report:${await clientIp()}`, 10, 60 * 60_000)) return { ok: false };
  const vid = await visitorId();
  const photo = await db.photo.findFirst({ where: { id: photoId, shareStatus: "APPROVED" }, select: { id: true } });
  if (!photo) return { ok: false };
  await db.photoReport.upsert({
    where: { photoId_visitorId: { photoId, visitorId: vid } },
    create: { photoId, visitorId: vid, reason },
    update: { reason, resolvedAt: null },
  });
  return { ok: true };
}
