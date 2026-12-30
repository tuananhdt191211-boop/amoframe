import Link from "next/link";
import { display } from "@/components/site/Brand";
import { LuxeDevice as Device } from "@/components/site/LuxeDevice";
import { SITE_TEXT, hrefIn, type SiteLang } from "@/lib/site-lang";
import { CATEGORY_LABEL, OPENING_LABEL, categoryLabel, categoryOf, openingLabel, type Template } from "@/templates";
import { TemplateHeart } from "./TemplateHeart";
import { searchKey } from "./search";

/** Một mẫu trong lưới bộ sưu tập (/templates) và trang phong cách (/templates/style/[style]); đặt trong <TiltGrid className={GRID_CLASS}> */
export const GRID_CLASS = "tpl-grid lx-grid grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-8 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-16";

export function TemplateCard({ t, lang }: { t: Template; lang: SiteLang }) {
  const ui = SITE_TEXT[lang];
  return (
    <li
      data-cat={categoryOf(t)}
      data-open={t.opening}
      data-plan={t.premium ? "premium" : "free"}
      data-q={searchKey(
        lang === "en"
          ? `${t.name} ${categoryLabel(categoryOf(t), "en")} ${openingLabel(t.opening, "en")}`
          : `${t.name} ${t.description} ${CATEGORY_LABEL[categoryOf(t)]} ${OPENING_LABEL[t.opening]}`,
      )}
      // Thẻ ngoài màn hình không vẽ: font và ảnh của các mẫu chỉ tải khi khách cuộn tới
      className="relative [contain-intrinsic-size:auto_30rem] [content-visibility:auto]"
    >
      {/* Nút tim nằm ngoài thẻ <a> (không lồng nút trong link) */}
      <TemplateHeart id={t.id} lang={lang} />
      {/* Không prefetch: mỗi trang xem trước kéo theo ảnh lớn và font của mẫu đó */}
      <Link href={hrefIn(lang, `/templates/${t.id}`)} prefetch={false} className="lx-card lx-reveal outline-none">
        <div className="relative">
          <span className={`lx-badge ${t.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{t.premium ? "✦ Premium" : ui.free}</span>
          <Device t={t} alt={lang === "en" ? `${t.name} wedding invitation template` : `Mẫu thiệp cưới ${t.name}`}>
            <span className="lx-peek">
              {ui.preview} <span aria-hidden>⟶</span>
            </span>
          </Device>
        </div>
        <div className="mt-4 flex items-center gap-2 sm:mt-5">
          {/* Bảng màu của mẫu: nền, màu nhấn, chữ */}
          <span className="flex shrink-0 -space-x-1" aria-hidden>
            {[t.colors.bg, t.colors.accent, t.colors.text].map((color, k) => (
              <span key={k} className="h-3 w-3 rounded-full ring-2 ring-[var(--lx-bg)]" style={{ background: color }} />
            ))}
          </span>
          <p className="min-w-0 truncate text-[8.5px] font-semibold uppercase tracking-[0.2em] text-[var(--lx-gold)] sm:text-[9.5px] sm:tracking-[0.32em]">
            {categoryLabel(categoryOf(t), lang)} · {openingLabel(t.opening, lang)}
          </p>
        </div>
        <h2 className={`${display.className} lx-card-name mt-1 text-lg leading-tight sm:mt-1.5 sm:text-xl`}>{t.name}</h2>
        {/* Mô tả mẫu chỉ có tiếng Việt */}
        {lang === "vi" && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--lx-dim)] sm:mt-1.5 sm:text-[13px]">{t.description}</p>}
      </Link>
    </li>
  );
}
