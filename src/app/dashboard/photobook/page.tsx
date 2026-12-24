import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { BOOK_SELECT, bookUrl, toBook } from "@/lib/photobooks";
import { getTr } from "@/lib/site-lang-server";
import { BookCover } from "@/photobook/BookPage";
import { photoMap } from "@/photobook/model";
import { BookActions } from "./BookActions";

export const metadata: Metadata = { title: "Photobook của tôi" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/cards)
export const instant = false;

export default async function MyBooksPage() {
  const user = await requireUser();
  const [t, rows] = await Promise.all([getTr(), db.photobook.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, slug: true, ...BOOK_SELECT } })]);
  const books = rows.flatMap(({ id, slug, ...row }) => {
    const book = toBook(row);
    return book ? [{ id, slug, book, photos: photoMap(row.photos) }] : [];
  });
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl text-stone-900">{t("Photobook của tôi", "My photobooks")}</h1>
          <p className="mt-1 text-stone-600">{t("Sửa lúc nào cũng được, link đã gửi vẫn giữ nguyên.", "Edit any time, the link you sent stays the same.")}</p>
        </div>
        <Link href="/photobook" className="btn-primary whitespace-nowrap">{t("Làm cuốn mới", "New photobook")}</Link>
      </div>
      {books.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-stone-200/70">
          <p className="text-stone-700">{t("Bạn chưa có cuốn nào. Chọn chừng 10 đến 20 tấm ảnh của hai bạn là đủ một cuốn.", "No photobooks yet. Ten to twenty photos of you two make a good first book.")}</p>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {books.map(({ id, slug, book, photos }) => (
            <li key={id} className="min-w-0">
              <Link href={`/dashboard/photobook/${id}`} className="br-lift block overflow-hidden rounded-l-sm rounded-r-lg shadow-md" aria-label={t(`Sửa photobook: ${book.title}`, `Edit photobook: ${book.title}`)}>
                <BookCover book={book} photos={photos} />
              </Link>
              <p className="mt-2 truncate px-1 text-sm text-stone-700">{book.nameA} &amp; {book.nameB}</p>
              <BookActions id={id} url={bookUrl(slug)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
