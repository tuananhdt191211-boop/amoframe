"use client";

/* eslint-disable @next/next/no-img-element -- hình trang trí tĩnh đã nén sẵn trong public/hoa, public/thiep-tay */
import Link from "next/link";
import { useState } from "react";
import { LAYOUTS, LAYOUT_KEYS, artsOf, assetUrl, cardName, templatesOf, themeOf, type LetterText, type ThemeKey } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

const PAGE = 20;

/** Lưới mẫu của một chủ đề: chọn chủ đề riêng bằng hình, lọc theo kiểu giấy, mỗi lần hiện thêm 20 mẫu cho nhẹ máy */
export function ThemeGallery({ theme, letters }: { theme: ThemeKey; letters: LetterText[] }) {
  const tr = useTr();
  const [art, setArt] = useState("");
  const [layout, setLayout] = useState("");
  const [shown, setShown] = useState(PAGE);
  const list = templatesOf(theme).filter((t) => (!art || t.art === art) && (!layout || t.layout === layout));
  const pick = (set: (v: string) => void, v: string) => {
    set(v);
    setShown(PAGE);
  };
  const arts = artsOf(themeOf(theme));

  return (
    <>
      <div role="group" aria-label={tr("Chọn chủ đề", "Pick a theme")} className="-mx-3 mb-6 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))] sm:gap-3 sm:overflow-visible sm:px-1">
        {arts.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={art === a.id}
            onClick={() => pick(setArt, art === a.id ? "" : a.id)}
            className={`flex w-[6.5rem] shrink-0 flex-col items-center gap-2 rounded-xl bg-white px-2 pb-2.5 pt-3 ring-1 transition sm:w-auto ${art === a.id ? "text-rose-800 ring-2 ring-rose-700" : "text-stone-700 ring-stone-200 hover:ring-rose-300"}`}
          >
            <img src={assetUrl(a.main)} alt="" loading="lazy" decoding="async" className="h-14 w-full object-contain" />
            <span className="flex min-h-[2.5em] items-center text-center text-[13px] font-semibold leading-tight">{tr(a)}</span>
          </button>
        ))}
      </div>
      <div className="mb-5 flex items-end justify-between gap-3 px-1">
        <label className="block w-44 sm:w-56">
          <span className="field-label"><T vi="Kiểu giấy" en="Paper" /></span>
          <select value={layout} onChange={(e) => pick(setLayout, e.target.value)} className="field-input">
            <option value="">{tr("Tất cả", "All")}</option>
            {LAYOUT_KEYS.map((k) => (
              <option key={k} value={k}>{tr(LAYOUTS[k])}</option>
            ))}
          </select>
        </label>
        <p className="pb-3 text-right text-sm text-stone-500" aria-live="polite">
          {list.length} <T vi="mẫu" en="designs" />
          {art && (
            <button type="button" onClick={() => pick(setArt, "")} className="ml-3 font-semibold text-rose-700">
              <T vi="Xem tất cả" en="Show all" />
            </button>
          )}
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
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-lg bg-white px-7 py-3 font-semibold text-stone-800 ring-1 ring-stone-300 transition hover:ring-stone-900">
            <T vi={`Xem thêm (còn ${list.length - shown})`} en={`Show more (${list.length - shown} left)`} />
          </button>
        </div>
      )}
    </>
  );
}
