import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { JsonLd } from "@/components/site/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { getPlanPrices } from "@/lib/plan-prices";
import type { PlanPrices } from "@/lib/plans";
import { SITE_TEXT, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { CATEGORY_LABEL, OPENING_LABEL, TEMPLATES, categoryLabel, categoryOf, openingLabel, type Category, type Opening, type Template } from "@/templates";
import { TemplateCard } from "./TemplateCard";
import { TemplateFilters } from "./TemplateFilters";
import { TemplatesMore } from "./TemplatesMore";
import { styleHref } from "./styles";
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
  const cats = countBy(categoryOf);
  const opens = countBy((t) => t.opening);
  const freeCount = TEMPLATES.filter((t) => !t.premium).length;

  return (
    <div className="lx-page lx-gallery br-theme">
      <JsonLd graph={[breadcrumbLd([[lang === "en" ? "Home" : "Trang chủ", hrefIn(lang, "/")], [c.title, hrefIn(lang, "/templates")]])]} />
      <SiteHeader active="mau-thiep" lang={lang} />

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
              <TemplateCard t={t} lang={lang} />
            </li>
          ))}
        </ul>
        <TemplatesMore lang={lang} total={TEMPLATES.length} />

        {/* Trang riêng từng phong cách (song ngữ tại chỗ) */}
        <nav className="mt-16 border-t border-[var(--lx-line)] pt-10" aria-labelledby="phong-cach">
          <h2 id="phong-cach" className={`${display.className} text-2xl sm:text-3xl`}>
            {lang === "en" ? "Browse by style" : "Xem theo phong cách"}
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((k) => (
              <li key={k}>
                <Link href={styleHref(k)} prefetch={false} className="br-chip">
                  {categoryLabel(k, lang)} ({cats.get(k) ?? 0})
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>

      <SiteFooter lang={lang} />
    </div>
  );
}
