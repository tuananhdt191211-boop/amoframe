import "server-only";
import { randomBytes } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { cleanBook, photoMap, usedIds, type Book, type BookPhoto } from "@/photobook/model";
import { db } from "./db";
import { photoFileKey } from "./media";
import { TRACK_SRC_SELECT, getLibraryTracks, trackSrc } from "./music";
import { siteUrl } from "./site";
import { deleteFile } from "./storage";

/** Photobook đã lưu (bảng Photobook, PhotobookPhoto). Mẫu và cách vẽ nằm trong src/photobook. */

export const bookTag = (slug: string) => `photobook:${slug}`;
export const bookUrl = (slug: string) => `${siteUrl()}/book/${slug}`;
/** 16 ký tự ngẫu nhiên: ảnh riêng tư, không ghép tên vào link để khỏi đoán được */
export const newBookSlug = () => randomBytes(12).toString("base64url");
export const MAX_BOOKS = 20;
/** Ảnh tải lên mà chưa lưu vào sách nào: giữ 7 ngày rồi dọn */
const ORPHAN_MS = 7 * 86_400_000;

export const PHOTO_SELECT = { id: true, key: true, width: true, height: true } as const;
export const BOOK_SELECT = {
  designId: true, title: true, nameA: true, nameB: true, since: true, letter: true, content: true,
  photos: { select: PHOTO_SELECT, orderBy: { createdAt: "asc" } },
} as const;

type Row = Omit<Book, "cover" | "pages" | "note"> & { content: unknown; photos: BookPhoto[] };
/** Dòng DB thành sách để vẽ; đi qua cleanBook nên dữ liệu cũ hay thiếu ảnh vẫn mở được */
export function toBook({ content, photos, ...text }: Row): Book | null {
  return cleanBook({ ...(content as object), ...text }, new Set(photos.map((p) => p.id)));
}

/** Sách người nhận mở, chỉ kèm ảnh đang nằm trên trang. Tài khoản bị khóa thì sách cũng ẩn. Sửa / xóa phải gọi updateTag(bookTag(slug)). */
export async function getPublicBook(slug: string) {
  "use cache";
  cacheTag(bookTag(slug));
  cacheLife("hours");
  const row = await db.photobook.findFirst({
    where: { slug, user: { blockedAt: null } },
    select: { ...BOOK_SELECT, track: { select: { title: true, ...TRACK_SRC_SELECT } } },
  });
  if (!row) return null;
  const { track, ...rest } = row;
  const book = toBook(rest);
  if (!book) return null;
  // Trang người làm bỏ trống hoàn toàn thì người nhận không phải lật qua
  book.pages = book.pages.filter((p) => p.t || p.s.some(Boolean));
  const used = usedIds(book);
  return { book, photos: photoMap(rest.photos.filter((p) => used.has(p.id))), track: track ? { title: track.title, src: trackSrc(track) } : null };
}

/** Kho nhạc chung cho ô chọn nhạc. Trang làm sách dựng sẵn nên danh sách được cache ngắn. */
export async function getBookTracks() {
  "use cache";
  cacheLife("minutes");
  return (await getLibraryTracks()).map(({ id, title, artist, src }) => ({ id, title, artist, src }));
}

/** Slug các sách đang dùng một bài nhạc (để làm mới cache khi admin sửa / xóa bài) */
export async function bookSlugsUsingTrack(trackId: string) {
  return (await db.photobook.findMany({ where: { trackId }, select: { slug: true } })).map((b) => b.slug);
}

export async function deleteBookFiles(keys: string[]) {
  await Promise.all(keys.flatMap((k) => [deleteFile(photoFileKey(k, "lg")), deleteFile(photoFileKey(k, "sm"))])).catch((e) => console.error("photobook: không xóa được file", e));
}

export async function cleanupOrphans(userId: string) {
  try {
    const old = await db.photobookPhoto.findMany({ where: { ownerId: userId, bookId: null, createdAt: { lt: new Date(Date.now() - ORPHAN_MS) } }, select: { id: true, key: true }, take: 50 });
    if (!old.length) return;
    await db.photobookPhoto.deleteMany({ where: { id: { in: old.map((p) => p.id) }, bookId: null } });
    await deleteBookFiles(old.map((p) => p.key));
  } catch (err) {
    console.error("photobook orphan cleanup:", err);
  }
}
