import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { JsonLd } from "@/components/site/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { getPlanPrices } from "@/lib/plan-prices";
import type { PlanPrices } from "@/lib/plans";
import { SITE_TEXT, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { CATEGORY_LABEL, OPENING_LABEL, TEMPLATES, categoryLabel, categoryOf, getTemplate, isTemplateId, openingLabel, type Category, type Opening, type Template } from "@/templates";
import { TemplateCover, coverSrc } from "@/templates/TemplateCover";
import { CardPlayer } from "./CardPlayer";
import { showOrder } from "./order";
import { playOf } from "./play-of";
import { TemplateCard } from "./TemplateCard";
import { TemplateFilters } from "./TemplateFilters";
import { TemplatesMore } from "./TemplatesMore";
import { styleHref } from "./styles";
import { searchKey } from "./search";
import "../luxe.css";

/** Ba mẫu dựng trên mảng đỏ đầu trang (giữa là tấm thứ hai) */
const STAGE = ["vuon-hoa", "long-phung", "amalfi"];

/** Chữ của trang theo ngôn ngữ (bản tiếng Anh: /en/templates) */
export function galleryCopy(lang: SiteLang, prices: PlanPrices) {
  const n = TEMPLATES.length;
  const price = moneyIn(lang, prices.PREMIUM);
  return lang === "en"
    ? {
        metaTitle: "Wedding invitation templates",
        metaDescription: `${n} online wedding invitation templates: floral, minimal, traditional Vietnamese, Korean… with 3D openings, music, photo albums and motion effects.`,
        title: "Wedding invitation templates",
        lead: (all: number, opens: number, free: number) => `${all} designs with ${opens} ways to open. ${free} of them are free.`,
        note: `Premium · ${price} per wedding. One payment unlocks every Premium design.`,
        filters: { liked:"Favorites", reset:"Clear filters", matches:"matching designs", empty:"No matching designs.", searchLabel: "Search templates", openingLabel: "Opening" },
      }
    : {
        metaTitle: "Mẫu thiệp cưới",
        metaDescription: "",
        title: "Mẫu thiệp cưới",
        lead: (all: number, opens: number, free: number) => `${all} mẫu với ${opens} kiểu mở thiệp, trong đó ${free} mẫu miễn phí.`,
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

  const ordered = showOrder(TEMPLATES);

  return (
    <div className="lx-page lx-gallery br-theme">
      <JsonLd graph={[breadcrumbLd([[lang === "en" ? "Home" : "Trang chủ", hrefIn(lang, "/")], [c.title, hrefIn(lang, "/templates")]])]} />
      <SiteHeader active="mau-thiep" lang={lang} />

      {/* Mảng đỏ: ba tấm thiệp dựng cạnh tiêu đề, tấm giữa tự mở khi trang vừa hiện */}
      <section className="lx-stage">
        <div className="lx-stage-text">
          <h1 className={display.className}>{c.title}</h1>
          <p>{c.lead(TEMPLATES.length, opens.size, freeCount)}</p>
        </div>
        <ul className="lx-stage-cards" data-mo="off">
          {STAGE.filter(isTemplateId).map((id) => {
            const t = getTemplate(id);
            return (
              <li key={id}>
                <Link href={hrefIn(lang, `/templates/${id}`)} prefetch={false} className="lx-card" aria-label={t.name}>
                  <div className="lx-cover" {...playOf(t)}>
                    <TemplateCover template={t} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <TemplateFilters
        lang={lang}
        total={TEMPLATES.length}
        text={{ ...c.filters, free: ui.free }}
        categories={(Object.keys(CATEGORY_LABEL) as Category[])
          .filter((k) => cats.has(k))
          .map((k) => ({ value: k, label: categoryLabel(k, lang), count: cats.get(k)!, cover: coverSrc(ordered.find((t) => categoryOf(t) === k)!) }))}
        openings={(Object.keys(OPENING_LABEL) as Opening[])
          .filter((o) => opens.has(o))
          .map((o) => ({ value: o, label: openingLabel(o, lang), count: opens.get(o)! }))}
      />

      {/* ---------- Bộ sưu tập ---------- */}
      <CardPlayer />
      <main id="bo-suu-tap" className="mx-auto max-w-7xl scroll-mt-64 px-5 pb-28 pt-5">
        <p className="mb-6 text-[13px] leading-relaxed text-[var(--lx-dim)]">
          {c.note}
        </p>
        <ul data-mo="off" className="tpl-grid lx-grid">
          {ordered.map((t) => (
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
              className="[contain-intrinsic-size:auto_38rem] [content-visibility:auto]"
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
