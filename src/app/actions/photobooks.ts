"use server";

import { refresh, updateTag } from "next/cache";
import { getCurrentUser, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { MAX_BOOKS, bookTag, bookUrl, deleteBookFiles, newBookSlug } from "@/lib/photobooks";
import { hit } from "@/lib/rate-limit";
import { tr } from "@/lib/site-lang-server";
import { MAX_PHOTOS, cleanBook, usedIds, type Book } from "@/photobook/model";

/** Photobook. Mỗi hàm tự kiểm tra đăng nhập và chỉ đụng đến sách, ảnh của chính người đó. */

export type SaveBookResult = { id: string; url: string } | { error: string } | { login: true };

/** `photoIds`: mọi ảnh còn trong khay của sách. Ảnh cũ không còn trong danh sách này bị xóa hẳn. */
export async function saveBook(input: Book & { id?: string; trackId?: string | null; photoIds: string[] }): Promise<SaveBookResult> {
  const user = await getCurrentUser();
  if (!user) return { login: true };
  if (!hit(`photobook:${user.id}`, 60, 60 * 60_000)) return { error: await tr("Bạn lưu hơi nhanh, chờ ít phút rồi thử lại.", "Too many saves, please wait a few minutes.") };

  const bookId = typeof input?.id === "string" ? input.id : null;
  const found = bookId ? await db.photobook.findFirst({ where: { id: bookId, userId: user.id }, select: { id: true, slug: true } }) : null;
  if (bookId && !found) return { error: await tr("Không tìm thấy photobook này.", "This photobook no longer exists.") };

  const ids = (Array.isArray(input?.photoIds) ? input.photoIds : []).filter((x) => typeof x === "string").slice(0, MAX_PHOTOS);
  // Ảnh của mình, chưa gắn sách nào hoặc đang ở chính sách này
  const mine = await db.photobookPhoto.findMany({ where: { id: { in: ids }, ownerId: user.id, OR: [{ bookId: null }, ...(found ? [{ bookId: found.id }] : [])] }, select: { id: true } });
  const owned = new Set(mine.map((p) => p.id));
  const book = cleanBook(input, owned);
  if (!book) return { error: await tr("Mẫu photobook không tồn tại.", "This photobook design does not exist.") };
  if (!book.nameA || !book.nameB) return { error: await tr("Vui lòng nhập tên hai bạn.", "Please enter both names.") };
  if (!usedIds(book).size) return { error: await tr("Thêm ảnh của hai bạn trước khi lưu nhé.", "Add your own photos before saving.") };

  const track = typeof input.trackId === "string" ? await db.track.findFirst({ where: { id: input.trackId, weddingId: null, ownerId: null }, select: { id: true } }) : null;
  const { cover, pages, note, ...text } = book;
  const data = { ...text, content: { cover, pages, note }, trackId: track?.id ?? null };

  if (!found && (await db.photobook.count({ where: { userId: user.id } })) >= MAX_BOOKS) {
    return { error: await tr(`Bạn đã có ${MAX_BOOKS} cuốn. Xóa bớt cuốn cũ để làm thêm.`, `You already have ${MAX_BOOKS} photobooks. Delete one to make another.`) };
  }
  const { saved, dropped } = await db.$transaction(async (tx) => {
    const saved = found
      ? await tx.photobook.update({ where: { id: found.id }, data, select: { id: true, slug: true } })
      : await tx.photobook.create({ data: { ...data, slug: newBookSlug(), userId: user.id }, select: { id: true, slug: true } });
    const dropped = await tx.photobookPhoto.findMany({ where: { bookId: saved.id, id: { notIn: [...owned] } }, select: { id: true, key: true } });
    await tx.photobookPhoto.deleteMany({ where: { id: { in: dropped.map((p) => p.id) } } });
    await tx.photobookPhoto.updateMany({ where: { id: { in: [...owned] }, ownerId: user.id }, data: { bookId: saved.id } });
    return { saved, dropped };
  });
  await deleteBookFiles(dropped.map((p) => p.key));
  updateTag(bookTag(saved.slug));
  return { id: saved.id, url: bookUrl(saved.slug) };
}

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
