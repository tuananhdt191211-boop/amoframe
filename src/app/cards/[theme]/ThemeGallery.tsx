"use client";

import Link from "next/link";
import { useState } from "react";
import { LAYOUTS, LAYOUT_KEYS, cardName, templatesOf, themeOf, type LetterText, type ThemeKey } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

const PAGE = 20;

/** Lưới mẫu của một chủ đề: lọc theo hình và kiểu giấy, mỗi lần hiện thêm 20 mẫu cho nhẹ máy */
export function ThemeGallery({ theme, letters }: { theme: ThemeKey; letters: LetterText[] }) {
  const tr = useTr();
  const [art, setArt] = useState("");
  const [layout, setLayout] = useState("");
  const [shown, setShown] = useState(PAGE);
  const list = templatesOf(theme).filter((t) => (!art || t.art === art) && (!layout || t.layout === layout));
  const pick = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setShown(PAGE);
  };

  return (
    <>
      <div className="mb-5 grid grid-cols-2 items-end gap-3 px-1 sm:flex">
        <label className="block sm:w-56">
          <span className="field-label"><T vi="Hình trang trí" en="Artwork" /></span>
          <select value={art} onChange={pick(setArt)} className="field-input">
            <option value="">{tr("Tất cả", "All")}</option>
            {themeOf(theme).arts.map((a) => (
              <option key={a.id} value={a.id}>{tr(a)}</option>
            ))}
          </select>
        </label>
        <label className="block sm:w-56">
          <span className="field-label"><T vi="Kiểu giấy" en="Paper" /></span>
          <select value={layout} onChange={pick(setLayout)} className="field-input">
            <option value="">{tr("Tất cả", "All")}</option>
            {LAYOUT_KEYS.map((k) => (
              <option key={k} value={k}>{tr(LAYOUTS[k])}</option>
            ))}
          </select>
        </label>
        <p className="col-span-2 text-sm text-stone-500 sm:ml-auto sm:pb-3" aria-live="polite">
          {list.length} <T vi="mẫu" en="designs" />
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
        {list.slice(0, shown).map((t) => (
          <li key={t.id}>
            <Link href={`/cards/write/${t.id}`} prefetch={false} className="group block">
              <span className="br-lift block overflow-hidden rounded-xl shadow-md">
                <LetterCard template={t} text={letters[t.letter]} thumb />
              </span>
              <span className="mt-2 block truncate px-1 text-sm text-stone-600 group-hover:text-stone-900">
                <T vi={cardName(t)} en={cardName(t, "en")} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown < list.length && (
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-full bg-white px-7 py-3 font-semibold text-stone-800 ring-1 ring-stone-300 transition hover:ring-stone-900">
            <T vi={`Xem thêm (còn ${list.length - shown})`} en={`Show more (${list.length - shown} left)`} />
          </button>
        </div>
      )}
    </>
  );
}
