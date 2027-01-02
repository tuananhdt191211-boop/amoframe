"use server";

import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { logAdminAction, requireUser } from "@/lib/dal";
import { MAX_SECTIONS, MAX_SHIFT, PHOTO_ORDERS, UNSORTED, readOrder, readSections, readShifts, type Section } from "@/lib/album-order";
import { editableAlbumWhere } from "@/lib/permissions";
import { arrangeAlbum } from "@/lib/studio-arrange";
import { removeMediaRows } from "@/lib/studio-album-save";
import { STUDIO_FEED_TAG, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";
import { Prisma } from "@/generated/prisma/client";

/** Xếp ảnh, chia phần và sửa nhiều ảnh một lúc trong album Studio (chủ album, hoặc admin có quyền studio:edit_any) */

async function editable(albumId: string) {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({
    where: { id: String(albumId), ...editableAlbumWhere(user) },
    select: { id: true, title: true, profileId: true, photoOrder: true, sections: true, cameraShifts: true, profile: { select: { username: true, userId: true } } },
  });
  return album && { ...album, user };
}
type Editable = NonNullable<Awaited<ReturnType<typeof editable>>>;

async function done(a: Editable, what: string, action: "STUDIO_ALBUM_EDIT" | "STUDIO_MEDIA_DELETE" = "STUDIO_ALBUM_EDIT") {
  if (a.profile.userId !== a.user.id) await logAdminAction({ actorId: a.user.id, action, targetType: "STUDIO", targetId: a.profileId, note: `${a.title} · ${what}` });
  updateTag(studioAlbumTag(a.id));
  updateTag(studioProfileTag(a.profile.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();
  return { ok: true as const };
}
const NO = { ok: false as const };

export async function setPhotoOrder(albumId: string, order: string) {
  const a = await editable(albumId);
  if (!a || !PHOTO_ORDERS.some((o) => o === order)) return NO;
  await db.studioAlbum.update({ where: { id: a.id }, data: { photoOrder: order } });
  await arrangeAlbum(a.id);
  return done(a, `xếp ảnh ${order}`);
}

/** Chỉnh giờ một máy chụp (giây cộng thêm, 0 = bỏ chỉnh) rồi xếp lại theo giờ chụp */
export async function setCameraShift(albumId: string, camera: string, seconds: number) {
  const a = await editable(albumId);
  const s = Math.round(Number(seconds));
  if (!a || typeof camera !== "string" || !camera || camera.length > 200 || !Number.isFinite(s) || Math.abs(s) > MAX_SHIFT) return NO;
  const shifts = { ...readShifts(a.cameraShifts), [camera]: s };
  if (!s) delete shifts[camera];
  if (Object.keys(shifts).length > 30) return NO;
  await db.studioAlbum.update({ where: { id: a.id }, data: { cameraShifts: shifts, photoOrder: "SHOT" } });
  await arrangeAlbum(a.id);
  return done(a, `chỉnh giờ máy ${camera}`);
}

/** Lưu các phần của album; reassign = chia lại mọi ảnh theo giờ bắt đầu của từng phần. Danh sách rỗng = bỏ chia phần */
export async function saveSections(albumId: string, input: Section[], reassign = false) {
  const a = await editable(albumId);
  if (!a) return NO;
  const sections = readSections(input);
  // "Mới tải lên trước" không hợp với album chia phần theo buổi: chuyển sang giờ chụp
  const order = sections.length && readOrder(a.photoOrder) === "NEW" ? "SHOT" : a.photoOrder;
  await db.$transaction([
    db.studioAlbum.update({ where: { id: a.id }, data: { sections: sections.length ? sections : Prisma.DbNull, photoOrder: order } }),
    ...(reassign || !sections.length ? [db.studioMedia.updateMany({ where: { albumId: a.id }, data: { sectionId: null } })] : []),
  ]);
  await arrangeAlbum(a.id);
  return done(a, sections.length ? `chia ${sections.length} phần` : "bỏ chia phần");
}

export type BulkOp =
  | { op: "hide" | "show" | "delete" | "feedOn" | "feedOff" | "first" | "last" | "cover" }
  | { op: "caption"; caption: string }
  /** id phần có sẵn, hoặc title = tạo phần mới */
  | { op: "section"; id?: string; title?: string };

export async function editPhotos(albumId: string, ids: string[], o: BulkOp) {
  const a = await editable(albumId);
  if (!a || !Array.isArray(ids) || !ids.length || !o) return NO;
  const list = [...new Set(ids.slice(0, 5000).map(String))];
  const where = { albumId: a.id, id: { in: list } };
  const n = list.length;
  switch (o.op) {
    case "hide":
      // Ảnh bìa bị ẩn thì thôi làm bìa, không lộ ở trang Studio
      await db.studioMedia.updateMany({ where, data: { hiddenAt: new Date(), isCover: false } });
      return done(a, `ẩn ${n} ảnh`);
    case "show":
      await db.studioMedia.updateMany({ where, data: { hiddenAt: null } });
      return done(a, `hiện lại ${n} ảnh`);
    case "feedOn":
    case "feedOff":
      await db.studioMedia.updateMany({ where, data: { showOnFeed: o.op === "feedOn" } });
      return done(a, `${o.op === "feedOn" ? "hiện" : "bỏ"} ${n} ảnh trên Khám phá`);
    case "caption":
      await db.studioMedia.updateMany({ where, data: { caption: String(o.caption ?? "").trim().slice(0, 500) || null } });
      return done(a, `sửa chú thích ${n} ảnh`);
    case "cover":
      await db.$transaction([
        db.studioMedia.updateMany({ where: { albumId: a.id, isCover: true }, data: { isCover: false } }),
        db.studioMedia.updateMany({ where: { albumId: a.id, id: list[0], hiddenAt: null }, data: { isCover: true } }),
      ]);
      return done(a, "đổi ảnh bìa");
    case "delete": {
      const rows = await db.studioMedia.findMany({ where, select: { id: true, sizeBytes: true, thumbKey: true, previewKey: true, originalKey: true, beforeKey: true, editBaseKey: true } });
      const gone = await removeMediaRows(a.profileId, rows);
      return done(a, `xóa ${gone} ảnh`, "STUDIO_MEDIA_DELETE");
    }
    case "first":
    case "last": {
      // Đưa lên đầu / xuống cuối trong phần của ảnh, từ đây album giữ nguyên thứ tự thợ xếp
      const rows = await db.studioMedia.findMany({ where: { albumId: a.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true } });
      const picked = new Set(list);
      const inside = rows.filter((r) => picked.has(r.id));
      const rest = rows.filter((r) => !picked.has(r.id));
      const next = o.op === "first" ? [...inside, ...rest] : [...rest, ...inside];
      await db.$transaction([
        db.$executeRaw`UPDATE "StudioMedia" m SET "sortOrder" = v.rank FROM unnest(${next.map((r) => r.id)}::text[], ${next.map((_, i) => i + 1)}::int[]) AS v(id, rank) WHERE m."id" = v.id`,
        db.studioAlbum.update({ where: { id: a.id }, data: { photoOrder: "MANUAL" } }),
      ]);
      await arrangeAlbum(a.id);
      return done(a, `đưa ${n} ảnh ${o.op === "first" ? "lên đầu" : "xuống cuối"}`);
    }
    case "section": {
      const sections = readSections(a.sections);
      let id = sections.find((s) => s.id === o.id)?.id;
      if (!id) {
        const title = String(o.title ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
        if (!title || sections.length >= MAX_SECTIONS) return NO;
        id = `m${Date.now().toString(36)}`;
        const order = readOrder(a.photoOrder);
        await db.studioAlbum.update({ where: { id: a.id }, data: { sections: [...sections, { id, title, from: null }], photoOrder: order === "NEW" ? "SHOT" : order } });
      }
      // Xếp tay: ảnh chuyển sang đứng cuối phần mới; các kiểu xếp khác tự tính lại
      await db.studioMedia.updateMany({ where, data: { sectionId: id, ...(a.photoOrder === "MANUAL" ? { sortOrder: UNSORTED } : {}) } });
      await arrangeAlbum(a.id);
      return done(a, `chuyển ${n} ảnh sang phần khác`);
    }
    default:
      return NO;
  }
}
