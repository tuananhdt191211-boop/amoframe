"use client";

import Link from "next/link";
import { useState } from "react";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import { BookCover } from "@/photobook/BookPage";
import { DESIGNS, designId } from "@/photobook/designs";
import { photoMap } from "@/photobook/model";
import { SAMPLE_PHOTOS, sampleBook } from "@/photobook/sample";

const PHOTOS = photoMap(SAMPLE_PHOTOS);

/** Một kiểu sách trong bộ sưu tập: bìa, tên, chấm màu để đổi thử */
export function DesignCard({ index }: { index: number }) {
  const tr = useTr();
  const design = DESIGNS[index];
  const [color, setColor] = useState(design.colors[0]);
  const id = designId(design, color);
  return (
    <>
      <Link href={`/photobook/make/${id}`} prefetch={false} className="br-lift block overflow-hidden rounded-r-lg rounded-l-sm shadow-lg" aria-label={tr(`Làm sách mẫu ${design.vi}`, `Make a ${design.en} book`)}>
        <BookCover book={sampleBook(id)} photos={PHOTOS} />
      </Link>
      <h3 className="mt-3 font-semibold text-stone-900"><T vi={design.vi} en={design.en} /></h3>
      <p className="mt-0.5 text-sm text-stone-600"><T vi={design.noteVi} en={design.noteEn} /></p>
      <div className="mt-2 flex gap-1">
        {design.colors.map((c) => (
          <button key={c.key} type="button" aria-pressed={c === color} aria-label={tr(c.vi, c.en)} title={tr(c.vi, c.en)} onClick={() => setColor(c)} className="grid h-9 w-9 place-items-center rounded-full">
            <span className={`h-6 w-6 rounded-full ring-offset-2 ${c === color ? "ring-2 ring-stone-900" : "ring-1 ring-black/15"}`} style={{ background: `linear-gradient(135deg, ${c.cover} 60%, ${c.on} 60%)` }} />
          </button>
        ))}
      </div>
    </>
  );
}
