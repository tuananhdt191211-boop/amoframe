"use server";

import { refresh, updateTag } from "next/cache";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { bookTag, deleteBookFiles } from "@/lib/photobooks";

/** Photobook đã ngừng làm mới; chủ sách vẫn xóa được sách và ảnh của mình. */
export async function deleteBook(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const found = await db.photobook.findFirst({ where: { id, userId: user.id }, select: { id: true, slug: true, photos: { select: { key: true } } } });
  if (!found) return { ok: false };
  await db.photobook.delete({ where: { id: found.id } });
  await deleteBookFiles(found.photos.map((p) => p.key));
  updateTag(bookTag(found.slug));
  refresh();
  return { ok: true };
}
