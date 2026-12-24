import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicBook } from "@/lib/photobooks";
import { BookReader } from "@/photobook/BookReader";
import { bookGraph } from "@/photobook/meta";

// Mỗi cuốn có slug riêng nên không dựng sẵn được; dữ liệu đã cache trong getPublicBook
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/book/[slug]">): Promise<Metadata> {
  const found = await getPublicBook((await params).slug);
  if (!found) return { robots: { index: false } };
  // Link gửi qua Zalo, Messenger chỉ hiện tên người nhận, không lộ ảnh
  const title = `Có một cuốn photobook gửi ${found.book.nameB}`;
  const description = "Chạm để mở sách.";
  return { title: { absolute: title }, description, robots: { index: false }, openGraph: bookGraph(title, description) };
}

export default async function BookPublicPage({ params }: PageProps<"/book/[slug]">) {
  const found = await getPublicBook((await params).slug);
  if (!found) notFound();
  return (
    <main className="h-dvh w-full">
      <h1 className="sr-only">{found.book.title || "Photobook"}</h1>
      <BookReader {...found} />
    </main>
  );
}
