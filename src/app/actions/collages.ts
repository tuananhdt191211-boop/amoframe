"use server";

import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { editableAlbumWhere } from "@/lib/permissions";
import { logAdminAction } from "@/lib/dal";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, msgIn } from "@/lib/site-messages";
import { MAX_COLLAGES, readCollage } from "@/lib/studio-collage";
import { studioAlbumTag } from "@/lib/studio-tags";
import type { Prisma } from "@/generated/prisma/client";

/** Ảnh ghép của album Studio: chỉ chủ album (hoặc admin có quyền studio:edit_any) lưu, sửa, xóa được */

export type CollageResult = { ok: true; ids: string[] } | { ok: false; error: string };

const fail = async (vi: string): Promise<CollageResult> => ({ ok: false, error: msgIn(await getSiteLang(), vi) });

async function myAlbum(albumId: string) {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({
    where: { id: String(albumId), ...editableAlbumWhere(user) },
    select: { id: true, title: true, profileId: true, profile: { select: { userId: true } } },
  });
  return album && { album, user };
}

/** Xong một thay đổi: trang album của khách đọc lại; admin sửa hộ thì ghi nhật ký */
async function done({ album, user }: NonNullable<Awaited<ReturnType<typeof myAlbum>>>, what: string) {
  if (album.profile.userId !== user.id) {
    await logAdminAction({ actorId: user.id, action: "STUDIO_ALBUM_EDIT", targetType: "STUDIO", targetId: album.profileId, note: `${album.title} · ${what}` });
  }
  updateTag(studioAlbumTag(album.id));
  refresh();
}

const ratiosOf = async (albumId: string) =>
  new Map((await db.studioMedia.findMany({ where: { albumId, hiddenAt: null }, select: { id: true, width: true, height: true } })).map((m) => [m.id, m.width / m.height]));

/** Lưu các ảnh ghép mới (một tấm vừa làm, hoặc nhiều gợi ý cùng lúc) */
export async function addCollages(albumId: string, designs: unknown[]): Promise<CollageResult> {
  const mine = await myAlbum(albumId);
  if (!mine || !Array.isArray(designs)) return fail("Không tìm thấy album");
  const photos = await ratiosOf(mine.album.id);
  const clean = designs.slice(0, 20).flatMap((d) => readCollage(d, photos) ?? []);
  if (!clean.length) return fail("Ảnh ghép cần ít nhất 2 ảnh của album này");
  const now = await db.studioCollage.aggregate({ where: { albumId: mine.album.id }, _count: { _all: true }, _max: { sortOrder: true } });
  if (now._count._all + clean.length > MAX_COLLAGES) return fail(both(`Mỗi album tối đa ${MAX_COLLAGES} ảnh ghép`, `Each album can have up to ${MAX_COLLAGES} collages`));
  const first = (now._max.sortOrder ?? 0) + 1;
  const rows = await db.$transaction(clean.map((d, i) => db.studioCollage.create({ data: { albumId: mine.album.id, design: d as unknown as Prisma.InputJsonValue, sortOrder: first + i }, select: { id: true } })));
  await done(mine, `thêm ${rows.length} ảnh ghép`);
  return { ok: true, ids: rows.map((r) => r.id) };
}

export async function updateCollage(albumId: string, id: string, design: unknown): Promise<CollageResult> {
  const mine = await myAlbum(albumId);
  if (!mine) return fail("Không tìm thấy album");
  const clean = readCollage(design, await ratiosOf(mine.album.id));
  if (!clean) return fail("Ảnh ghép cần ít nhất 2 ảnh của album này");
  const r = await db.studioCollage.updateMany({ where: { id: String(id), albumId: mine.album.id }, data: { design: clean as unknown as Prisma.InputJsonValue } });
  if (!r.count) return fail("Ảnh ghép này đã bị xóa");
  await done(mine, "sửa ảnh ghép");
  return { ok: true, ids: [String(id)] };
}

/** Xóa ảnh ghép; các ảnh trong đó vẫn còn nguyên trong album */
export async function deleteCollage(albumId: string, id: string): Promise<CollageResult> {
  const mine = await myAlbum(albumId);
  if (!mine) return fail("Không tìm thấy album");
  await db.studioCollage.deleteMany({ where: { id: String(id), albumId: mine.album.id } });
  await done(mine, "xóa ảnh ghép");
  return { ok: true, ids: [String(id)] };
}

/** Ẩn / hiện ảnh ghép với khách */
export async function setCollageHidden(albumId: string, id: string, hidden: boolean): Promise<CollageResult> {
  const mine = await myAlbum(albumId);
  if (!mine) return fail("Không tìm thấy album");
  await db.studioCollage.updateMany({ where: { id: String(id), albumId: mine.album.id }, data: { hiddenAt: hidden ? new Date() : null } });
  await done(mine, hidden ? "ẩn ảnh ghép" : "hiện ảnh ghép");
  return { ok: true, ids: [String(id)] };
}

/** Đưa ảnh ghép lên đầu album */
export async function collageToTop(albumId: string, id: string): Promise<CollageResult> {
  const mine = await myAlbum(albumId);
  if (!mine) return fail("Không tìm thấy album");
  const first = await db.studioCollage.aggregate({ where: { albumId: mine.album.id }, _min: { sortOrder: true } });
  await db.studioCollage.updateMany({ where: { id: String(id), albumId: mine.album.id }, data: { sortOrder: (first._min.sortOrder ?? 0) - 1 } });
  await done(mine, "đổi thứ tự ảnh ghép");
  return { ok: true, ids: [String(id)] };
}
