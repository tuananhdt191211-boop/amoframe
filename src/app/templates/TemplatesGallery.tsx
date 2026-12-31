import { CollectionMenu } from "@/components/site/CollectionMenu";
import { AppBack } from "@/components/app/AppBack";
import Link from "next/link";
import { display, Logo } from "@/components/site/Brand";
import { getPlanPrices } from "@/lib/plan-prices";
import type { PlanPrices } from "@/lib/plans";
import { SITE_TEXT, createHrefIn, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { CATEGORY_LABEL, OPENING_LABEL, TEMPLATES, categoryLabel, categoryOf, openingLabel, type Category, type Opening, type Template } from "@/templates";
import { LuxeDevice as Device } from "@/components/site/LuxeDevice";
import { TemplateFilters } from "./TemplateFilters";
import { TemplateHeart } from "./TemplateHeart";
import { searchKey } from "./search";
import "../luxe.css";

/** Chữ của trang theo ngôn ngữ (bản tiếng Anh: /en/templates) */
export function galleryCopy(lang: SiteLang, prices: PlanPrices) {
  const n = TEMPLATES.length;
  const price = moneyIn(lang, prices.PREMIUM);
  return lang === "en"
    ? {
        metaTitle: "Wedding invitation templates",
        metaDescription: `${n} online wedding invitation templates: floral, minimal, traditional Vietnamese, Korean… with 3D openings, music, photo albums and motion effects.`,
        title: "Wedding invitation templates",
        stats: ["Templates", "Openings", "Free templates"],
        note: `Premium · ${price} per wedding. One payment unlocks every Premium design.`,
        filters: { liked:"Favorites", reset:"Clear filters", matches:"matching designs", empty:"No matching designs.", searchLabel: "Search templates", openingLabel: "Opening" },
      }
    : {
        metaTitle: "Mẫu thiệp cưới",
        metaDescription: "",
        title: "Mẫu thiệp cưới",
        stats: ["Mẫu thiệp", "Màn mở đầu", "Mẫu miễn phí"],
        note: `Premium · ${price} cho mỗi đám cưới. Thanh toán một lần để mở tất cả mẫu Premium.`,
        filters: { liked:"Đã thích", reset:"Xóa bộ lọc", matches:"mẫu phù hợp", empty:"Không có mẫu phù hợp.", searchLabel: "Tìm mẫu thiệp", openingLabel: "Màn mở đầu" },
      };
}

function countBy<K extends string>(keyOf: (t: Template) => K) {
  const m = new Map<K, number>();
  for (const t of TEMPLATES) m.set(keyOf(t), (m.get(keyOf(t)) ?? 0) + 1);
  return m;
}

export async function TemplatesGallery({ lang }: { lang: SiteLang }) {
  const c = galleryCopy(lang, await getPlanPrices());
  const ui = SITE_TEXT[lang];
  const here = hrefIn(lang, "/templates");
  const create = createHrefIn(lang);
  const NAV: [string, string][] = [
    [here, ui.templates],
    ["/moments", ui.moments],
    ["/explore", ui.explore],
    [hrefIn(lang, "/about#bang-gia"), ui.pricing],
  ];
  const cats = countBy(categoryOf);
  const opens = countBy((t) => t.opening);
  const freeCount = TEMPLATES.filter((t) => !t.premium).length;

  return (
    <div className="lx-page lx-gallery">
      <header className="lx-header sticky top-0 z-40 h-[64px]">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-6 px-5">
          <div className="flex min-w-0 items-center gap-1">
            <AppBack />
            <Logo href={hrefIn(lang, "/")} />
          </div>
          <nav className="lx-nav hidden items-center gap-8 text-[13px] font-medium tracking-wide md:flex">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} prefetch={false} aria-current={href === here ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2.5 md:ml-0">
            <SiteLangSwitch lang={lang} className="max-md:hidden" />
            {/* lx-btn tự đặt display: ẩn qua thẻ bọc */}
            <span className="max-[370px]:hidden">
              <Link href={create} className="lx-btn lx-btn-gold shrink-0 !px-4 !py-2 !text-[13px]">
                {ui.create}
              </Link>
            </span>
          </div>
          <CollectionMenu links={NAV} lang={lang} className="md:hidden" />
        </div>
      </header>

      <section className="lx-gallery-title">
        <div>
          <h1 className={display.className}>{c.title}</h1>
          <p>{lang === "vi" ? "Chạm để xem thử, thả tim để lưu mẫu bạn thích." : "Tap to preview a design. Use the heart to save your favorites."}</p>
        </div>
        <dl>
          {[[TEMPLATES.length, c.stats[0]], [opens.size, c.stats[1]], [freeCount, c.stats[2]]].map(([n, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className={display.className}>{n}</dd>
            </div>
          ))}
        </dl>
      </section>

      <TemplateFilters
        lang={lang}
        total={TEMPLATES.length}
        text={{ ...c.filters, free: ui.free }}
        categories={(Object.keys(CATEGORY_LABEL) as Category[])
          .filter((k) => cats.has(k))
          .map((k) => ({ value: k, label: categoryLabel(k, lang), count: cats.get(k)! }))}
        openings={(Object.keys(OPENING_LABEL) as Opening[])
          .filter((o) => opens.has(o))
          .map((o) => ({ value: o, label: openingLabel(o, lang), count: opens.get(o)! }))}
      />

      {/* ---------- Bộ sưu tập ---------- */}
      <main id="bo-suu-tap" className="mx-auto max-w-7xl scroll-mt-64 px-5 pb-28 pt-5">
        <p className="mb-6 text-[13px] leading-relaxed text-[var(--lx-dim)]">
          {c.note}
        </p>
        <ul data-mo="off" className="tpl-grid lx-grid grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-8 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-16">
          {[...TEMPLATES].sort((a, b) => Number(b.opening === "hy-thu") - Number(a.opening === "hy-thu")).map((t) => (
            <li
              key={t.id}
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
              <Link href={hrefIn(lang, `/templates/${t.id}`)} prefetch={false} className="lx-card outline-none">
                <div className="relative">
                  <span className={`lx-badge ${t.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{t.premium ? "Premium" : ui.free}</span>
                  <Device t={t}>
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
                  <p className="min-w-0 truncate text-xs font-semibold text-[var(--lx-gold)]">
                    {categoryLabel(categoryOf(t), lang)} · {openingLabel(t.opening, lang)}
                  </p>
                </div>
                <h2 className={`${display.className} lx-card-name mt-1 text-lg leading-tight sm:mt-1.5 sm:text-xl`}>{t.name}</h2>
                {/* Mô tả mẫu chỉ có tiếng Việt */}
                {lang === "vi" && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--lx-dim)] sm:mt-1.5 sm:text-[13px]">{t.description}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </main>

      <footer className="site-footer flex flex-col items-center gap-4 border-t border-[var(--lx-line)] py-10">
        <Logo href={hrefIn(lang, "/")} />
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-[var(--lx-dim)]">
          <Link href="/terms" prefetch={false} className="transition hover:text-[var(--lx-ink)]">
            {ui.terms}
          </Link>
          <Link href="/refund-policy" prefetch={false} className="transition hover:text-[var(--lx-ink)]">
            {ui.refund}
          </Link>
          <Link href="/privacy" prefetch={false} className="transition hover:text-[var(--lx-ink)]">
            {ui.privacy}
          </Link>
        </nav>
        <SiteLangSwitch lang={lang} />
      </footer>
    </div>
  );
}
