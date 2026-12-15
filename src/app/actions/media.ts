"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getMyWedding } from "@/lib/dal";
import { MOMENTS_TAG } from "@/lib/moments";
import { weddingTag } from "@/lib/public-data";
import type { Prisma } from "@/generated/prisma/client";
import { parseSectionPhotos, type SectionPhotoSlot } from "@/lib/section-photos";
import { deletePhotoFiles } from "@/lib/uploads";

async function myPhoto(weddingId: string, photoId: string) {
  const wedding = await getMyWedding(weddingId);
  const photo = await db.photo.findFirst({ where: { id: photoId, weddingId: wedding.id } });
  return photo ? { wedding, photo } : null;
}

/** Ảnh bìa = ảnh đứng đầu: đưa ảnh này lên đầu danh sách */
export async function setCoverPhoto(weddingId: string, photoId: string) {
  const found = await myPhoto(weddingId, photoId);
  if (!found) return;
  const first = await db.photo.findFirst({
    where: { weddingId: found.wedding.id },
    orderBy: { sortOrder: "asc" },
    select: { sortOrder: true },
  });
  await db.photo.update({ where: { id: photoId }, data: { sortOrder: (first?.sortOrder ?? 0) - 1 } });
  updateTag(weddingTag(found.wedding.slug));
}

export async function deletePhoto(weddingId: string, photoId: string) {
  const found = await myPhoto(weddingId, photoId);
  if (!found) return;
  await db.photo.delete({ where: { id: photoId } });
  const { wedding } = found;
  const currentSections = parseSectionPhotos(wedding.sectionPhotos);
  let sectionsChanged = false;
  const cleanedSections = { ...currentSections };
  for (const [k, val] of Object.entries(cleanedSections)) {
    if (Array.isArray(val)) {
      const nextArr = val.filter((item) => item?.photoId !== photoId);
      if (nextArr.length !== val.length) {
        cleanedSections[k] = nextArr;
        sectionsChanged = true;
      }
    } else if (val && val.photoId === photoId) {
      delete cleanedSections[k];
      sectionsChanged = true;
    }
  }
  if (wedding.groomPhotoId === photoId || wedding.bridePhotoId === photoId || sectionsChanged) {
    await db.wedding.update({
      where: { id: wedding.id },
      data: {
        groomPhotoId: wedding.groomPhotoId === photoId ? null : undefined,
        bridePhotoId: wedding.bridePhotoId === photoId ? null : undefined,
        ...(sectionsChanged ? { sectionPhotos: cleanedSections as Prisma.InputJsonValue } : {}),
      },
    });
  }
  await deletePhotoFiles(found.photo.storageKey);
  updateTag(weddingTag(found.wedding.slug));
  if (found.photo.shareStatus === "APPROVED") updateTag(MOMENTS_TAG);
}

/** Chọn ảnh chân dung cho mục cô dâu & chú rể (bấm lại lần nữa để bỏ chọn) */
export async function setPortrait(weddingId: string, photoId: string, role: "groom" | "bride") {
  const found = await myPhoto(weddingId, photoId);
  if (!found) return;
  const field = role === "groom" ? "groomPhotoId" : "bridePhotoId";
  const current = found.wedding[field];
  await db.wedding.update({
    where: { id: found.wedding.id },
    data: { [field]: current === photoId ? null : photoId },
  });
  updateTag(weddingTag(found.wedding.slug));
}


/** Gắn hoặc gỡ ảnh riêng cho một section (hero, couple, countdown, gift, event:0...) */
export async function setSectionPhoto(weddingId: string, slotKey: string, slot: SectionPhotoSlot | null) {
  const wedding = await getMyWedding(weddingId);
  if (slot?.photoId) {
    const exists = await db.photo.findFirst({
      where: { id: slot.photoId, weddingId: wedding.id },
      select: { id: true },
    });
    if (!exists) return;
  }

  const next = { ...parseSectionPhotos(wedding.sectionPhotos) };
  if (slot) next[slotKey] = slot;
  else delete next[slotKey];

  await db.wedding.update({
    where: { id: wedding.id },
    data: { sectionPhotos: next as Prisma.InputJsonValue },
  });
  updateTag(weddingTag(wedding.slug));
}


/** Lưu danh sách ảnh đã chọn & sắp xếp cho Album / Carousel (truyền null để quay về mặc định toàn bộ kho ảnh) */
export async function setSectionPhotoList(weddingId: string, slotKey: string, slots: SectionPhotoSlot[] | null) {
  const wedding = await getMyWedding(weddingId);
  const next = { ...parseSectionPhotos(wedding.sectionPhotos) };

  if (slots === null) {
    delete next[slotKey];
  } else {
    const validPhotos = await db.photo.findMany({
      where: { weddingId: wedding.id, id: { in: slots.map((s) => s.photoId) } },
      select: { id: true },
    });
    const allowed = new Set(validPhotos.map((p) => p.id));
    next[slotKey] = slots.filter((s) => allowed.has(s.photoId));
  }

  await db.wedding.update({
    where: { id: wedding.id },
    data: { sectionPhotos: next as Prisma.InputJsonValue },
  });
  updateTag(weddingTag(wedding.slug));
}
