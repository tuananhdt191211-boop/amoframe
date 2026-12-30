import Link from "next/link";
import { TL } from "@/components/T";
import type { SiteLang } from "@/lib/site-lang";
import { STYLE_PAGES, styleHref } from "@/lib/template-styles";

/** Dãy liên kết tới các trang phong cách. `lang`: trang cố định một ngôn ngữ (trang chủ, /templates và bản /en) */
export function StyleLinks({ lang, current, className = "" }: { lang?: SiteLang; current?: string; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {STYLE_PAGES.map((s) => (
        <li key={s.key}>
          <Link
            href={styleHref(s.key)}
            prefetch={false}
            aria-current={s.key === current ? "page" : undefined}
            className="block rounded-full border border-[var(--lx-line)] bg-white px-4 py-2 text-[13px] text-[var(--lx-dim)] transition hover:border-stone-400 hover:text-stone-900 aria-[current=page]:border-stone-900 aria-[current=page]:bg-stone-900 aria-[current=page]:text-white"
          >
            <TL t={s.label} lang={lang} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
