import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { BOOK_SELECT, bookUrl, getBookTracks, toBook } from "@/lib/photobooks";
import { BookEditor } from "@/photobook/BookEditor";

export const metadata: Metadata = { title: "Sửa photobook" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/cards)
export const instant = false;

export default async function EditBookPage({ params }: PageProps<"/dashboard/photobook/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const [row, tracks] = await Promise.all([db.photobook.findFirst({ where: { id, userId: user.id }, select: { slug: true, trackId: true, ...BOOK_SELECT } }), getBookTracks()]);
  if (!row) notFound();
  const { slug, trackId, ...rest } = row;
  const book = toBook(rest);
  if (!book) notFound();
  return <BookEditor initial={book} initialPhotos={rest.photos} tracks={tracks} initialTrack={trackId} bookId={id} url={bookUrl(slug)} />;
}
