import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CREATE_HREF } from "@/lib/auth-redirect";
import { getPlanPrices } from "@/lib/plan-prices";
import { breadcrumbLd } from "@/lib/seo";
import { styleHref } from "@/lib/template-styles";
import { SITE_TEXT, createHrefIn, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { display } from "@/components/site/Brand";
import { JsonLd } from "@/components/site/JsonLd";
import { LuxeDevice } from "@/components/site/LuxeDevice";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { TEMPLATES, categoryLabel, categoryOf, getTemplate, isTemplateId, openingLabel, type Effect, type Template } from "@/templates";
import { Icon } from "@/components/MenuIcon";
import { TemplateHeart } from "./TemplateHeart";
import "../luxe.css";
import "./preview.css";

const NAV_TEXT = {
  vi: {
    all: "Tất cả mẫu",
    prev: "Mẫu trước",
    next: "Mẫu sau",
    use: "Dùng mẫu này",
    loading: "Đang mở mẫu…",
    frameTitle: "Thiệp mẫu",
    hint: "Chạm vào thiệp để mở, cuộn để xem tiếp",
    full: "Xem toàn màn hình",
    free: "Miễn phí",
    premium: (price: string) => `Mẫu Premium · mở khóa ${price}, trả một lần cho đám cưới`,
    freeNote: "Dùng miễn phí, nâng gói bất cứ lúc nào",
    colors: "Bảng màu",
    highlights: "Trong mẫu này",
    opening: "Màn mở đầu",
    effect: "Hiệu ứng",
    style: "Phong cách",
    features: [
      "Ảnh cưới, album và nhạc nền của chính bạn",
      "Khách xác nhận tham dự và gửi lời chúc ngay trên thiệp",
      "Hộp mừng cưới với mã QR ngân hàng",
      "Bản đồ, lịch trình, ngày âm lịch, đếm ngược",
      "Viết bằng tiếng Việt, tiếng Anh hoặc song ngữ",
    ],
    similar: "Mẫu cùng phong cách",
    seeStyle: "Xem cả nhóm này",
  },
  en: {
    all: "All templates",
    prev: "Previous template",
    next: "Next template",
    use: "Use this template",
    loading: "Opening template…",
    frameTitle: "Sample invitation",
    hint: "Tap the invitation to open it, scroll to read on",
    full: "Open full screen",
    free: "Free",
    premium: (price: string) => `Premium template · unlocks for ${price}, paid once per wedding`,
    freeNote: "Free to use, upgrade any time",
    colors: "Palette",
    highlights: "In this template",
    opening: "Opening",
    effect: "Effect",
    style: "Style",
    features: [
      "Your own wedding photos, album and music",
      "Guests RSVP and leave wishes right on the invitation",
      "Gift box with bank QR codes",
      "Map, schedule, lunar date, countdown",
      "Write it in English, Vietnamese or both",
    ],
    similar: "More in this style",
    seeStyle: "See the whole style",
  },
};

const EFFECT_LABEL: Record<Effect, [string, string] | null> = {
  petals: ["Cánh hoa rơi", "Falling petals"],
  hearts: ["Trái tim bay", "Floating hearts"],
  sparkles: ["Lấp lánh", "Sparkles"],
  stars: ["Sao đêm", "Night stars"],
  snow: ["Tuyết rơi", "Snowfall"],
  leaves: ["Lá bay", "Drifting leaves"],
  fireflies: ["Đom đóm", "Fireflies"],
  bubbles: ["Bong bóng", "Bubbles"],
  confetti: ["Pháo giấy", "Confetti"],
  lanterns: ["Đèn lồng", "Lanterns"],
  gold: ["Nhũ vàng", "Gold dust"],
  butterflies: ["Bướm bay", "Butterflies"],
  balloons: ["Bóng bay", "Balloons"],
  blossoms: ["Hoa đào", "Blossoms"],
  dandelion: ["Bồ công anh", "Dandelions"],
  feathers: ["Lông vũ", "Feathers"],
  none: null,
};

export function PreviewFallback({ lang }: { lang: SiteLang }) {
  return (
    <>
      <div className="sticky top-0 z-40 flex h-[52px] items-center justify-center bg-stone-900/90 text-sm text-white/60">{NAV_TEXT[lang].loading}</div>
      <div className="min-h-dvh bg-stone-100" />
    </>
  );
}

/** Các mẫu cùng phong cách, bắt đầu ngay sau mẫu đang xem (mỗi mẫu gợi ý một nhóm khác nhau) */
function similarTo(t: Template, n: number) {
  const same = TEMPLATES.filter((x) => categoryOf(x) === categoryOf(t));
  const i = same.indexOf(t);
  return Array.from({ length: Math.min(n, same.length - 1) }, (_, k) => same[(i + 1 + k) % same.length]);
}

/**
 * Trang xem thử: thiệp chạy trong <iframe> tới /templates/[id]/frame, nên màn mở đầu, hiệu ứng và chiều cao
 * màn hình giống hệt trên điện thoại. Máy tính: khung điện thoại bên phải, giới thiệu mẫu bên trái.
 * Điện thoại: thiệp chiếm trọn màn hình dưới thanh điều hướng, phần giới thiệu nằm sau thiệp.
 */
export async function TemplatePreview({ params, lang }: { params: Promise<{ id: string }>; lang: SiteLang }) {
  const { id } = await params;
  const t = NAV_TEXT[lang];
  const ui = SITE_TEXT[lang];
  const base = hrefIn(lang, "/templates");
  if (!isTemplateId(id)) notFound();
  const template = getTemplate(id);
  const prices = await getPlanPrices();
  const i = TEMPLATES.indexOf(template);
  const prev = TEMPLATES[(i - 1 + TEMPLATES.length) % TEMPLATES.length];
  const next = TEMPLATES[(i + 1) % TEMPLATES.length];
  const useHref = template.premium ? (lang === "en" ? createHrefIn("en") : CREATE_HREF) : createHrefIn(lang, template.id);
  const frameSrc = `${base}/${template.id}/frame`;
  const effect = EFFECT_LABEL[template.effect];
  const c = template.colors;
  const facts: [string, string][] = [
    [t.style, categoryLabel(categoryOf(template), lang)],
    [t.opening, openingLabel(template.opening, lang)],
    ...(effect ? [[t.effect, effect[lang === "en" ? 1 : 0]] as [string, string]] : []),
  ];

  return (
    <>
      <JsonLd data={[breadcrumbLd([[ui.templates, base], [categoryLabel(categoryOf(template), lang), styleHref(categoryOf(template))], [template.name, `${base}/${template.id}`]])]} />
      <nav className="sticky top-0 z-40 flex h-[52px] items-center gap-2 bg-stone-900/90 px-3 text-sm text-white backdrop-blur">
        <Link href={base} className="rounded-full px-2 py-1 hover:bg-white/15" title={t.all} aria-label={t.all}>
          <Icon name="menu" />
        </Link>
        <Link href={`${base}/${prev.id}`} className="rounded-full px-2 py-1 hover:bg-white/15" aria-label={`${t.prev}: ${prev.name}`}>
          ‹
        </Link>
        <SiteLangSwitch lang={lang} className="max-sm:hidden" />
        <span className="min-w-0 flex-1 truncate text-center">
          <b>{template.name}</b>
          {template.premium && <span className="ml-1 text-amber-300">★ Premium</span>}
        </span>
        <Link href={`${base}/${next.id}`} className="rounded-full px-2 py-1 hover:bg-white/15" aria-label={`${t.next}: ${next.name}`}>
          ›
        </Link>
        <Link href={useHref} className="shrink-0 whitespace-nowrap rounded-full bg-white px-4 py-1.5 font-semibold text-stone-900">
          {t.use}
        </Link>
      </nav>

      <div className="lx-page tp-page" style={{ "--tp-accent": c.accent } as CSSProperties}>
        <div className="tp-layout mx-auto max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-16 lg:px-8 lg:py-10">
          {/* Thiệp: trên điện thoại tràn màn hình, trên máy tính nằm trong khung điện thoại */}
          <div className="lg:order-2">
            <div className="tp-phone">
              <iframe
                key={template.id}
                src={frameSrc}
                title={`${t.frameTitle}: ${template.name}`}
                className="tp-frame"
                style={{ background: c.bg }}
                allow="autoplay; fullscreen; clipboard-write"
              />
            </div>
            <p className="mt-4 hidden items-center justify-center gap-3 text-xs text-[var(--lx-dim)] lg:flex">
              <span>{t.hint}</span>
              <span aria-hidden>·</span>
              <a href={frameSrc} target="_blank" rel="noopener" className="font-semibold text-[var(--lx-gold)] hover:underline">
                {t.full} ↗
              </a>
            </p>
          </div>

          {/* Giới thiệu mẫu */}
          <section className="px-5 py-10 lg:order-1 lg:px-0 lg:py-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[var(--lx-gold)]">
              <Link href={styleHref(categoryOf(template))} prefetch={false} className="hover:underline">
                {lang === "en" ? `${categoryLabel(categoryOf(template), "en")} wedding invitation` : `Mẫu thiệp cưới ${categoryLabel(categoryOf(template))}`}
              </Link>{" "}
              · {openingLabel(template.opening, lang)}
            </p>
            <h1 className={`${display.className} mt-3 text-4xl leading-tight sm:text-5xl lg:text-6xl`}>{template.name}</h1>
            {lang === "vi" && <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[var(--lx-dim)]">{template.description}</p>}

            <p className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className={`lx-badge !static ${template.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{template.premium ? "✦ Premium" : t.free}</span>
              <span className="text-[var(--lx-dim)]">{template.premium ? t.premium(moneyIn(lang, prices.PREMIUM)) : t.freeNote}</span>
            </p>

            <dl className="mt-7 grid max-w-md grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--lx-line)] pt-6 text-sm sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--lx-dim)]">{k}</dt>
                  <dd className="mt-1 font-medium">{v}</dd>
                </div>
              ))}
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--lx-dim)]">{t.colors}</dt>
                <dd className="mt-1.5 flex gap-1.5">
                  {[c.bg, c.surface, c.accent, c.text].map((color, k) => (
                    <span key={k} className="h-5 w-5 rounded-full ring-1 ring-black/10" style={{ background: color }} />
                  ))}
                </dd>
              </div>
            </dl>

            <h2 className="mt-8 text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--lx-dim)]">{t.highlights}</h2>
            <ul className="mt-3 max-w-md space-y-2 text-sm">
              {t.features.map((f) => (
                <li key={f} className="flex gap-3">
                  <span className="mt-2.5 h-px w-4 shrink-0 bg-[var(--lx-gold)]" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={useHref} className="lx-btn lx-btn-gold">
                {t.use} <span aria-hidden>→</span>
              </Link>
              <Link href={`${base}/${next.id}`} className="lx-btn lx-btn-ghost">
                {t.next} <span aria-hidden>›</span>
              </Link>
              <TemplateHeart id={template.id} lang={lang} variant="pill" />
            </div>
          </section>
        </div>

        <section className="mx-auto max-w-6xl border-t border-[var(--lx-line)] px-5 pb-20 pt-12 lg:px-8">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className={`${display.className} text-2xl sm:text-3xl`}>{t.similar}</h2>
            <Link href={styleHref(categoryOf(template))} prefetch={false} className="text-sm font-semibold text-[var(--lx-gold)] hover:underline">
              {t.seeStyle} →
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 sm:gap-x-8">
            {similarTo(template, 4).map((s) => (
              <li key={s.id}>
                <Link href={`${base}/${s.id}`} className="lx-card outline-none">
                  <div className="relative">
                    <span className={`lx-badge ${s.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{s.premium ? "✦ Premium" : ui.free}</span>
                    <LuxeDevice t={s} alt={lang === "en" ? `${s.name} wedding invitation template` : `Mẫu thiệp cưới ${s.name}`}>
                      <span className="lx-peek">
                        {ui.preview} <span aria-hidden>⟶</span>
                      </span>
                    </LuxeDevice>
                  </div>
                  <h3 className={`${display.className} lx-card-name mt-4 truncate text-lg`}>{s.name}</h3>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
