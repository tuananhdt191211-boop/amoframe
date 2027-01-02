"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { MAX_SAVED_LOOKS, readLook, readSavedLooks, type SavedLook } from "@/lib/photo-edit";
import { editableAlbumWhere } from "@/lib/permissions";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

/** Công thức màu riêng của Studio (lưu từ trình chỉnh ảnh, dùng lại cho album khác) */

type Result = { looks: SavedLook[]; error?: string };

async function change(albumId: string, edit: (looks: SavedLook[]) => SavedLook[] | string): Promise<Result> {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({ where: { id: String(albumId), ...editableAlbumWhere(user) }, select: { profileId: true } });
  if (!album) return { looks: [], error: msgIn(await getSiteLang(), "Không tìm thấy album") };
  return db.$transaction(async (tx) => {
    // Khóa hàng: lưu ở hai tab cùng lúc không mất công thức của nhau
    const [row] = await tx.$queryRaw<{ editPresets: unknown }[]>`SELECT "editPresets" FROM "CreatorProfile" WHERE "id" = ${album.profileId} FOR UPDATE`;
    const looks = readSavedLooks(row?.editPresets);
    const next = edit(looks);
    if (typeof next === "string") return { looks, error: msgIn(await getSiteLang(), next) };
    await tx.creatorProfile.update({ where: { id: album.profileId }, data: { editPresets: next } });
    return { looks: next };
  });
}

export async function saveStudioLook(albumId: string, name: string, look: unknown) {
  const title = String(name ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  return change(albumId, (looks) => {
    if (!title) return "Nhập tên công thức";
    // Trùng tên = cập nhật công thức đó
    const same = looks.find((l) => l.name.toLowerCase() === title.toLowerCase());
    if (same) return looks.map((l) => (l === same ? { ...l, look: readLook(look) } : l));
    if (looks.length >= MAX_SAVED_LOOKS) return "Mỗi Studio lưu tối đa 30 công thức, xóa bớt trước nhé";
    return [...looks, { id: crypto.randomUUID(), name: title, look: readLook(look) }];
  });
}

export async function deleteStudioLook(albumId: string, id: string) {
  return change(albumId, (looks) => looks.filter((l) => l.id !== id));
}
