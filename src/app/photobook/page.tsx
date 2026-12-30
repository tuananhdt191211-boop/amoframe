import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { PageIntro, SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T } from "@/components/T";
import { BookReader } from "@/photobook/BookReader";
import { DESIGNS, designId } from "@/photobook/designs";
import { bookGraph } from "@/photobook/meta";
import { photoMap } from "@/photobook/model";
import { SAMPLE_PHOTOS, sampleBook } from "@/photobook/sample";
import { DesignCard } from "./DesignCard";

const description = `Làm photobook online cho cặp đôi: ${DESIGNS.length} kiểu sách, mỗi kiểu 3 màu. Tải ảnh lên, sách tự xếp trang, người ấy mở link và lật từng trang.`;
export const metadata: Metadata = pageMeta("/photobook", {
  title: "Làm photobook online cho cặp đôi",
  description: description,
  graph: bookGraph("Photobook cặp đôi", description),
});

export default function PhotobookPage() {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="photobook" />
      <main className="flex-1">
        <section className="app-hero mx-auto grid w-full max-w-6xl items-center gap-8 px-5 pb-14 pt-10 lg:grid-cols-[0.8fr_1.2fr]">
          <PageIntro align="left" eyebrow={<T vi="Sách ảnh của hai bạn" en="A photo book of you two" />} title={<T vi="Photobook cặp đôi" en="Couple photobook" />}>
            <p>
              <T
                vi="Chọn ảnh, sách tự xếp thành trang. Thêm vài dòng viết tay, một lá thư ở cuối, rồi gửi link để người ấy cởi ruy băng và lật từng trang."
                en="Pick your photos and the book lays itself out. Add a few handwritten lines and a closing letter, then send the link for them to untie the ribbon and turn the pages."
              />
            </p>
            <div className="mt-7 flex flex-wrap gap-3 text-base">
              <Link href={`/photobook/make/${designId(DESIGNS[0])}`} prefetch={false} className="btn-primary whitespace-nowrap"><T vi="Làm sách ngay" en="Make a book" /></Link>
              <a href="#mau" className="whitespace-nowrap rounded-full bg-white px-5 py-2.5 font-semibold text-stone-800 ring-1 ring-stone-300 hover:ring-stone-900"><T vi={`Xem ${DESIGNS.length} kiểu`} en={`See ${DESIGNS.length} designs`} /></a>
            </div>
          </PageIntro>
          <div className="h-[34rem] overflow-hidden rounded-3xl shadow-xl sm:h-[33rem]">
            <BookReader book={sampleBook("linen.hong-dat")} photos={photoMap(SAMPLE_PHOTOS)} preview />
          </div>
        </section>
        <section id="mau" className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 pb-20">
          <h2 className={`${display.className} border-t border-stone-200/80 pt-8 text-2xl text-stone-900 sm:text-3xl`}><T vi="Chọn kiểu sách" en="Choose a design" /></h2>
          <p className="mt-1 text-stone-600"><T vi="Đổi kiểu lúc nào cũng được, ảnh và lời giữ nguyên." en="Switch designs any time, your photos and words stay." /></p>
          <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-4">
            {DESIGNS.map((d, i) => (
              <li key={d.key} className="min-w-0"><DesignCard index={i} /></li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
