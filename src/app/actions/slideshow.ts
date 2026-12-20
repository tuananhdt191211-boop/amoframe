"use server";

import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getMyWedding } from "@/lib/dal";
import { PLANS } from "@/lib/plans";
import { SLIDESHOW_SECONDS, newSlideshowToken, slideshowTag } from "@/lib/slideshow";
import { isFxChoice, readSlides } from "@/lib/slideshow-slides";
import { Prisma } from "@/generated/prisma/client";

type Result = { ok: boolean; message?: string };

async function myPaidWedding(weddingId: string) {
  const wedding = await getMyWedding(weddingId);
  return PLANS[wedding.plan].slideshow ? wedding : null;
}

/** Bật slideshow (tạo link) hoặc đổi link mới: link cũ hết hiệu lực ngay */
export async function createSlideshowLink(weddingId: string): Promise<Result> {
  const wedding = await myPaidWedding(weddingId);
  if (!wedding) return { ok: false, message: "Slideshow dành cho gói Premium trở lên" };
  await db.wedding.update({ where: { id: wedding.id }, data: { slideshowToken: newSlideshowToken() } });
  if (wedding.slideshowToken) updateTag(slideshowTag(wedding.slideshowToken));
  refresh();
  return { ok: true };
}

/** Tắt slideshow: link đang mở trên máy chiếu ngừng hoạt động */
export async function disableSlideshow(weddingId: string): Promise<Result> {
  const wedding = await getMyWedding(weddingId);
  await db.wedding.update({ where: { id: wedding.id }, data: { slideshowToken: null } });
  if (wedding.slideshowToken) updateTag(slideshowTag(wedding.slideshowToken));
  refresh();
  return { ok: true };
}

export async function saveSlideshowSettings(weddingId: string, values: { seconds: number; wishes: boolean; qr: boolean }): Promise<Result> {
  const wedding = await myPaidWedding(weddingId);
  if (!wedding) return { ok: false, message: "Slideshow dành cho gói Premium trở lên" };
  const seconds = (SLIDESHOW_SECONDS as readonly number[]).includes(Number(values.seconds)) ? Number(values.seconds) : 7;
  await db.wedding.update({ where: { id: wedding.id }, data: { slideshowSeconds: seconds, slideshowWishes: !!values.wishes, slideshowQr: !!values.qr } });
  if (wedding.slideshowToken) updateTag(slideshowTag(wedding.slideshowToken));
  refresh();
  return { ok: true };
}

/**
 * Lưu kịch bản trình chiếu (thứ tự slide, trang chữ, chú thích, kiểu bày ảnh, hiệu ứng từng slide) và hiệu ứng mặc định.
 * `slides = null`: quay về chiếu mọi ảnh theo thứ tự thư viện. Không tin dữ liệu trình duyệt: readSlides bỏ ảnh không thuộc thiệp này.
 */
export async function saveSlideshowSlides(weddingId: string, slides: unknown, fx: unknown): Promise<Result> {
  const wedding = await myPaidWedding(weddingId);
  if (!wedding) return { ok: false, message: "Slideshow dành cho gói Premium trở lên" };
  const photos = await db.photo.findMany({ where: { weddingId: wedding.id }, select: { id: true } });
  const clean = slides === null ? null : readSlides(slides, new Set(photos.map((p) => p.id)), PLANS[wedding.plan].maxPhotos);
  await db.wedding.update({
    where: { id: wedding.id },
    data: {
      slideshowSlides: clean === null ? Prisma.DbNull : (clean as Prisma.InputJsonValue),
      slideshowFx: isFxChoice(fx) ? fx : "auto",
    },
  });
  if (wedding.slideshowToken) updateTag(slideshowTag(wedding.slideshowToken));
  refresh();
  return { ok: true };
}
