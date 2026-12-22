import { AppBack } from "@/components/app/AppBack";
import type { CSSProperties } from "react";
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
import { TiltGrid } from "./TiltGrid";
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
        title1: "Wedding invitations",
        title2: "like a work of art",
        lead: `${n} designs, each with its own opening: a 3D wax-sealed envelope, lacquered gates, a boarding pass, a film reel… Real flowers, handwritten lettering, music and your own photo album.`,
        browse: "Browse the collection",
        stats: ["Templates", "Openings", "Free templates"],
        note: `Premium templates unlock for ${price}, paid once per wedding. Tap a template to preview it exactly as your guests will see it. Every template can be written in English or bilingual.`,
        filters: { all: "All", search: "Search: roses, magazine, boarding pass…", searchLabel: "Search templates", openingLabel: "Opening", anyOpening: "Any opening" },
      }
    : {
        metaTitle: "Mẫu thiệp cưới",
        metaDescription: "",
        title1: "Thiệp cưới",
        title2: "như một tác phẩm",
        lead: `${n} thiết kế, mỗi mẫu một màn mở đầu riêng: phong bì niêm sáp 3D, cánh cổng sơn mài, vé máy bay, cuộn phim… Hoa thật, chữ hiện từng nét, nhạc nền và album ảnh của chính bạn.`,
        browse: "Xem bộ sưu tập",
        stats: ["Mẫu thiệp", "Màn mở đầu", "Mẫu miễn phí"],
        note: `Mẫu Premium mở khóa với ${price}, trả một lần cho mỗi đám cưới. Bấm vào một mẫu để xem thử đúng như khách của bạn sẽ thấy.`,
        filters: { all: "Tất cả", search: "Tìm mẫu: hoa hồng, tạp chí, vé máy bay…", searchLabel: "Tìm mẫu thiệp", openingLabel: "Màn mở đầu", anyOpening: "Mọi màn mở đầu" },
      };
}

/** Ba mẫu đặt xòe ở phần mở đầu: chọn các kiểu khác hẳn nhau để khách thấy độ đa dạng ngay */
const FEATURED = ["nhung-do", "tap-chi-sua", "ve-bay-troi-xanh"];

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
  const featured = FEATURED.map((id) => TEMPLATES.find((t) => t.id === id)).filter((t): t is Template => !!t);

  return (
    <div className="lx-page">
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
          <div className="flex shrink-0 items-center gap-2.5">
            <SiteLangSwitch lang={lang} className="max-md:hidden" />
            {/* lx-btn tự đặt display: ẩn qua thẻ bọc */}
            <span className="max-sm:hidden">
              <Link href={create} className="lx-btn lx-btn-ghost shrink-0 !px-5 !py-2 !text-[11px]">
                {ui.create}
              </Link>
            </span>
          </div>
        </div>
      </header>

      {/* Điện thoại: menu là một hàng chữ mảnh dưới header (header giữ cao 64px cho thanh lọc dính bên dưới) */}
      <nav className="lx-nav flex items-center gap-5 overflow-x-auto whitespace-nowrap border-b border-[var(--lx-line)] px-5 py-3 text-[12px] font-medium tracking-wide [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
        <SiteLangSwitch lang={lang} />
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} prefetch={false} aria-current={href === here ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {/* ---------- Mở đầu ---------- */}
      <section className="mx-auto grid max-w-7xl items-center gap-2 px-5 pb-10 pt-10 sm:gap-6 sm:pb-16 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div className="text-center lg:text-left">
          <p className="lx-eyebrow lx-rise" style={{ "--d": "0.05s" } as CSSProperties}>
            The wedding collection
          </p>
          <h1
            className={`${display.className} lx-rise mt-6 text-[2.75rem] font-normal leading-[1.05] tracking-tight sm:text-6xl lg:text-[4.4rem]`}
            style={{ "--d": "0.15s" } as CSSProperties}
          >
            {c.title1}
            <br />
            <em className="lx-gold-text pr-2 font-normal">{c.title2}</em>
          </h1>
          <p className="lx-rise mx-auto mt-6 max-w-lg text-[15px] leading-relaxed text-[var(--lx-dim)] lg:mx-0" style={{ "--d": "0.3s" } as CSSProperties}>
            {c.lead}
          </p>
          <div className="lx-rise mt-9 flex flex-wrap justify-center gap-3 lg:justify-start" style={{ "--d": "0.45s" } as CSSProperties}>
            <a href="#bo-suu-tap" className="lx-btn lx-btn-gold">
              {c.browse} <span aria-hidden>↓</span>
            </a>
            <Link href={create} className="lx-btn lx-btn-ghost">
              {ui.createFree}
            </Link>
          </div>
          <dl className="lx-rise mt-10 grid sm:mt-12 grid-cols-3 gap-4 border-t border-[var(--lx-line)] pt-6 text-left" style={{ "--d": "0.6s" } as CSSProperties}>
            {[
              [TEMPLATES.length, c.stats[0]],
              [Object.keys(OPENING_LABEL).length, c.stats[1]],
              [freeCount, c.stats[2]],
            ].map(([n, label]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="mt-1 text-[10px] font-semibold uppercase leading-snug tracking-[0.18em] text-[var(--lx-dim)] sm:tracking-[0.3em]">{label}</dt>
                <dd className={`${display.className} text-3xl text-[var(--lx-gold-hi)] sm:text-4xl`}>{n}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lx-fan" aria-hidden>
          <span className="lx-halo" />
          <span className="lx-orbit" />
          {featured.map((t) => (
            <div key={t.id} className="lx-fan-item">
              <Device t={t} />
            </div>
          ))}
        </div>
      </section>

      <TemplateFilters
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
      <main id="bo-suu-tap" className="mx-auto max-w-7xl scroll-mt-32 px-5 pb-28 pt-12">
        <p className="mb-10 text-center text-[13px] text-[var(--lx-dim)]">
          {c.note}
        </p>
        <TiltGrid className="tpl-grid lx-grid grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-8 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-16">
          {TEMPLATES.map((t) => (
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
              <Link href={hrefIn(lang, `/templates/${t.id}`)} prefetch={false} className="lx-card lx-reveal outline-none">
                <div className="relative">
                  <span className={`lx-badge ${t.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{t.premium ? "✦ Premium" : ui.free}</span>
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
                  <p className="min-w-0 truncate text-[8.5px] font-semibold uppercase tracking-[0.2em] text-[var(--lx-gold)] sm:text-[9.5px] sm:tracking-[0.32em]">
                    {categoryLabel(categoryOf(t), lang)} · {openingLabel(t.opening, lang)}
                  </p>
                </div>
                <h2 className={`${display.className} lx-card-name mt-1 text-lg leading-tight sm:mt-1.5 sm:text-xl`}>{t.name}</h2>
                {/* Mô tả mẫu chỉ có tiếng Việt */}
                {lang === "vi" && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--lx-dim)] sm:mt-1.5 sm:text-[13px]">{t.description}</p>}
              </Link>
            </li>
          ))}
        </TiltGrid>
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
