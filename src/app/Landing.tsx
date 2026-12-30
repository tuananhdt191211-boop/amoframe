/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { HeaderAccount } from "@/components/HeaderAccount";
import { LuxeDevice } from "@/components/site/LuxeDevice";
import { JsonLd } from "@/components/site/JsonLd";
import { StyleLinks } from "./templates/StyleLinks";
import { Logo } from "@/components/site/Brand";
import { getPlanPrices } from "@/lib/plan-prices";
import { FREE_FOR_ALL, planFeatures, planLabel } from "@/lib/plan-features";
import { appLd, siteLd } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import { SITE_TEXT, createHrefIn, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { InstallLink } from "@/components/pwa/InstallApp";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { landingCopy } from "./landing-copy";
import { OPENING_LABEL, TEMPLATES, getTemplate, isTemplateId, openingLabel } from "@/templates";
import { display } from "./landing-fonts";
import "./luxe.css";
import "./landing.css";
import "./home.css";

/*
 * Trang giới thiệu cho khách chưa đăng nhập (người đã đăng nhập được proxy đưa sang /home).
 * Phong cách tạp chí cưới (home.css, lớp hm-*): ảnh thật, chữ có chân, kẻ mảnh, không emoji / biểu tượng.
 * Thứ tự: tạo thiệp (sản phẩm chính) → mẫu thiệp → cách làm → tính năng trong thiệp → các dịch vụ khác
 * → Creator Studio cho nhiếp ảnh gia → bảng giá → hỏi đáp → lời mời cuối.
 */

/** Mẫu chạy ngang ở phần Bộ sưu tập */
const SHOWCASE = ["hong-phan", "xanh-reu", "sen-hong", "den-vang", "hai-quy-trang", "polaroid", "dien-anh", "hy-su", "trang-tinh", "mau-don-tim", "hong-nhung", "lan-trang", "vuon-anh", "hoang-gia"];

/** Mẫu trong khung điện thoại ở phần đầu trang */
const HERO_TEMPLATE = "hong-phan";
/** Mẫu trong điện thoại ở phần Tính năng */
const FEATURE_TEMPLATE = "xanh-reu";

/** Thẻ ảnh các mục khác của site (chữ theo ngôn ngữ trong landing-copy.ts, cùng thứ tự) */
const SERVICES: { href: string; img: string }[] = [
  { href: "/cards", img: "/mau/letter-lg.webp" },
  { href: "/vendors", img: "/mau/bride-lg.webp" },
  { href: "/moments", img: "/mau/roses-lg.webp" },
  { href: "/community", img: "/mau/tea-lg.webp" },
  { href: "/blog", img: "/mau/rings-lg.webp" },
];


/** Trang chủ giới thiệu; bản tiếng Anh ở /en (src/app/en/page.tsx) */
export async function Landing({ lang }: { lang: SiteLang }) {
  const prices = await getPlanPrices();
  const c = landingCopy(lang, prices);
  const ui = SITE_TEXT[lang];
  const create = createHrefIn(lang);
  const to = (href: string) => hrefIn(lang, href);
  const NAV: [string, string][] = [
    [to("/templates"), c.nav.templates],
    ["/features", c.nav.features],
    ["#dich-vu", c.nav.services],
    ["#creator-studio", c.nav.creators],
    ["#bang-gia", c.nav.pricing],
    ["#hoi-dap", c.nav.faq],
  ];
  const openings = Object.values(OPENING_LABEL).length;
  const heroTemplate = getTemplate(HERO_TEMPLATE);
  const featureTemplate = getTemplate(FEATURE_TEMPLATE);

  return (
    <div className="lx-page lp hm flex flex-1 flex-col">
      <JsonLd data={[...siteLd(), appLd(c.metaDescription, (["FREE", "PREMIUM", "VIP"] as const).map((p) => ({ name: planLabel(p, lang), price: prices[p] })))]} />
      {/* ================= Header ================= */}
      <header className="lx-header sticky top-0 z-40 h-[64px]">
        <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-6 px-5">
          <Logo href={hrefIn(lang, "/")} />
          <nav className="lx-nav hidden items-center gap-7 text-[13.5px] font-medium lg:flex">
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="lx-account flex items-center gap-3">
            <SiteLangSwitch lang={lang} className="max-lg:hidden" />
            <HeaderAccount lang={lang} />
          </div>
        </div>
      </header>
      {/* Điện thoại: menu là một hàng chữ cuộn ngang dưới header */}
      <nav className="lx-nav flex items-center gap-6 overflow-x-auto border-b border-[var(--lx-line)] px-5 py-3 text-[13px] font-medium [scrollbar-width:none] lg:hidden">
        <SiteLangSwitch lang={lang} />
        {NAV.map(([href, label]) => (
          <NavLink key={href} href={href} className="shrink-0">
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="flex-1">
        {/* ================= Phần đầu: tạo thiệp ================= */}
        <section className="hm-hero relative overflow-hidden">
          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-10 sm:pt-14 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pb-28 lg:pt-16">
            <div className="lx-rise relative z-10" style={{ "--d": "0.05s" } as CSSProperties}>
              <p className="hm-label">{c.hero.label}</p>
              <h1 className={`${display.className} mt-5 text-[2.45rem] font-normal leading-[1.06] tracking-tight sm:text-[4rem] lg:text-[4.75rem]`}>
                {c.hero.title1}
                <br />
                <em className="hm-grad">{c.hero.accent}</em>
                {c.hero.title2}
              </h1>
              <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-[var(--lx-dim)] sm:text-[17px]">
                {c.hero.lead}
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href={create} className="hm-btn hm-btn-primary">
                  {ui.createFree} <span aria-hidden>→</span>
                </Link>
                <Link href={to("/templates")} prefetch={false} className="hm-btn hm-btn-outline">
                  {c.hero.browse}
                </Link>
              </div>
              <Link href="/features" prefetch={false} className="hm-link mt-6 inline-flex">
                {c.features.all} <span aria-hidden>→</span>
              </Link>
              <p className="hm-trust mt-7">
                <span>{c.hero.trust[0]}</span>
                <span>{c.hero.trust[1]}</span>
                <span className="max-sm:hidden">{c.hero.trust[2]}</span>
              </p>
            </div>

            {/* Ảnh cưới lớn, ảnh nhẫn chồng góc, thiệp trong điện thoại và con dấu chữ xoay */}
            <div className="relative mx-auto w-full max-w-[560px] pb-12 pl-10 pr-6 pt-6 sm:pl-20 sm:pr-10" aria-hidden>
              <div className="lx-rise hm-photo hm-shadow aspect-[4/5] w-full" style={{ "--d": "0.15s" } as CSSProperties}>
                <img src="/mau/red-lg.webp" alt="" fetchPriority="high" className="hm-kenburns" />
              </div>
              <div
                className="lx-rise hm-photo hm-shadow absolute right-0 top-0 aspect-square w-[30%] max-w-[170px] border-[5px] border-white"
                style={{ "--d": "0.35s" } as CSSProperties}
              >
                <img src="/mau/rings-sm.webp" alt="" />
              </div>
              <div className="lx-rise absolute bottom-0 left-0 w-[36%] min-w-[124px] max-w-[190px]" style={{ "--d": "0.5s" } as CSSProperties}>
                <div className="hm-float drop-shadow-[0_30px_40px_rgb(28_25_23/0.35)]">
                  <LuxeDevice t={heroTemplate} />
                </div>
              </div>
              <Seal ring={c.seal.ring} label={c.seal.label} className="lx-rise absolute -right-1 bottom-[18%] w-[26%] min-w-[100px] max-w-[128px] sm:-right-3" />
            </div>
          </div>
        </section>

        {/* ================= Số liệu ================= */}
        <section className="border-y border-[var(--lx-line)] bg-white/70">
          <dl className="mx-auto grid max-w-7xl grid-cols-2 px-5 lg:grid-cols-4">
            {c.stats(openings).map(([n, l], i) => (
              <div key={l} className={`flex flex-col-reverse py-7 sm:py-9 ${i % 2 ? "pl-5 sm:pl-8" : ""} ${i > 0 ? "lg:border-l lg:border-[var(--lx-line)] lg:pl-8" : ""} ${i < 2 ? "border-b border-[var(--lx-line)] lg:border-b-0" : ""}`}>
                <dt className="mt-1 text-sm text-[var(--lx-dim)]">{l}</dt>
                <dd className={`${display.className} hm-grad text-[2rem] leading-tight sm:text-5xl`}>{n}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ================= Bộ sưu tập mẫu ================= */}
        <section id="mau-thiep" className="hm-blush scroll-mt-20 py-24 sm:py-28">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 md:flex-row md:items-end md:justify-between">
            <Heading label={c.collection.label} title={c.collection.title}>
              {c.collection.desc}
            </Heading>
            <Link href={to("/templates")} prefetch={false} className="hm-link shrink-0 self-start md:self-auto">
              {c.collection.all} <span aria-hidden>→</span>
            </Link>
          </div>
          <TemplateRow ids={SHOWCASE} lang={lang} />
          <StyleLinks lang={lang} className="mx-auto mt-10 max-w-7xl px-5 sm:justify-center" />
        </section>

        {/* ================= Ba bước ================= */}
        <section className="border-t border-[var(--lx-line)] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <Heading label={c.steps.label} title={c.steps.title} />
            <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              {c.steps.items.map(([title, desc], i) => (
                <li key={title} className="hm-rule lp-reveal pt-6" style={{ "--i": i } as CSSProperties}>
                  <span className={`${display.className} hm-grad text-[4rem] leading-none`}>{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 leading-relaxed text-[var(--lx-dim)]">{desc}</p>
                </li>
              ))}
            </ol>
            <div className="mt-14">
              <Link href={create} className="hm-btn hm-btn-primary">
                {c.steps.cta}
              </Link>
            </div>
          </div>
        </section>

        {/* ================= Tính năng trong thiệp ================= */}
        <section id="tinh-nang" className="scroll-mt-20 border-t border-[var(--lx-line)] py-24 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
            <div className="lp-reveal lg:sticky lg:top-24 lg:self-start">
              <div className="relative pb-10 pr-10 sm:pr-16" aria-hidden>
                <div className="hm-photo hm-shadow aspect-[4/5]">
                  <img src="/mau/letter-lg.webp" alt="" loading="lazy" />
                </div>
                <div className="absolute bottom-0 right-0 w-[36%] min-w-[124px] max-w-[180px] drop-shadow-[0_30px_40px_rgb(28_25_23/0.35)]">
                  <LuxeDevice t={featureTemplate} />
                </div>
              </div>
            </div>
            <div>
              <Heading label={c.features.label} title={c.features.title}>
                {c.features.desc}
              </Heading>
              <div className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2">
                {c.features.items.map(([title, desc], i) => (
                  <div key={title} className="hm-rule lp-reveal pt-5" style={{ "--i": i % 2 } as CSSProperties}>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p className="mt-2 leading-relaxed text-[var(--lx-dim)]">{desc}</p>
                  </div>
                ))}
              </div>
              <Link href="/features" prefetch={false} className="hm-link lp-reveal mt-12 inline-flex">
                {c.features.all} <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ================= Các dịch vụ khác ================= */}
        <section id="dich-vu" className="scroll-mt-20 border-t border-[var(--lx-line)] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <Heading label={c.services.label} title={c.services.title}>
              {c.services.desc}
            </Heading>
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {SERVICES.map((s, i) => (
                <Link key={s.href} href={s.href} prefetch={false} className="lp-reveal group block" style={{ "--i": i % 4 } as CSSProperties}>
                  <div className="hm-photo hm-tile relative aspect-[3/4] lg:aspect-[4/7]">
                    <img src={s.img} alt="" loading="lazy" />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-white lg:p-5">
                      <h3 className={`${display.className} text-[1.7rem] leading-tight lg:text-[1.5rem]`}>{c.services.items[i].title}</h3>
                      <p className="mt-2 text-[14.5px] leading-relaxed text-white/85">{c.services.items[i].desc}</p>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
                        {c.services.more} <span aria-hidden className="transition group-hover:translate-x-1">→</span>
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ================= Creator Studio ================= */}
        <section id="creator-studio" className="hm-dark relative scroll-mt-20 overflow-hidden py-24 sm:py-28">
          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 lg:grid-cols-2 lg:gap-20">
            <div className="lp-reveal">
              <p className="hm-label">{c.studio.label}</p>
              <h2 className={`${display.className} mt-4 text-[2.4rem] font-normal leading-[1.1] sm:text-5xl`}>Creator Studio</h2>
              <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-white/70">
                {c.studio.desc}
              </p>
              <ul className="mt-9 max-w-lg">
                {c.studio.points.map((p) => (
                  <li key={p} className="hm-rule py-4 text-[15px] text-white/90">
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-10 flex flex-wrap items-center gap-6">
                <Link href="/dashboard/studio" prefetch={false} className="hm-btn hm-btn-light">
                  {c.studio.cta}
                </Link>
                <Link href="/explore" prefetch={false} className="hm-link">
                  {c.studio.see} <span aria-hidden>→</span>
                </Link>
              </div>
            </div>
            <div className="lp-reveal grid grid-cols-2 gap-4" style={{ "--i": 1 } as CSSProperties} aria-hidden>
              <div className="hm-photo aspect-[3/4] -rotate-2">
                <img src="/mau/groom-lg.webp" alt="" loading="lazy" />
              </div>
              <div className="hm-photo mt-12 aspect-[3/4] rotate-2">
                <img src="/mau/bouquet-lg.webp" alt="" loading="lazy" />
              </div>
            </div>
          </div>
        </section>

        {/* ================= Bảng giá ================= */}
        <section id="bang-gia" className="scroll-mt-20 py-24 sm:py-28">
          <div className="mx-auto max-w-6xl px-5">
            <Heading label={c.pricing.label} title={c.pricing.title} center>
              {c.pricing.desc}
            </Heading>
            <div className="mt-16 grid items-stretch gap-6 md:grid-cols-3">
              {(["FREE", "PREMIUM", "VIP"] as const).map((plan, i) => (
                <PriceCard
                  key={plan}
                  i={i}
                  highlight={plan === "PREMIUM"}
                  name={planLabel(plan, lang)}
                  price={moneyIn(lang, prices[plan])}
                  features={planFeatures(plan, lang)}
                  cta={plan === "FREE" ? c.pricing.startFree : c.pricing.choose(planLabel(plan, lang))}
                  href={create}
                  popular={c.pricing.popular}
                  per={c.pricing.per}
                />
              ))}
            </div>
            <p className="lp-reveal mx-auto mt-12 max-w-2xl text-center text-[14.5px] leading-relaxed text-[var(--lx-dim)]">{FREE_FOR_ALL[lang]}</p>
            <p className="lp-reveal mt-5 text-center">
              <Link href="/features#so-sanh-goi" prefetch={false} className="hm-link">
                {c.pricing.compare} <span aria-hidden>→</span>
              </Link>
            </p>
          </div>
        </section>

        {/* ================= Hỏi đáp ================= */}
        <section id="hoi-dap" className="scroll-mt-20 border-t border-[var(--lx-line)] py-24 sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 md:grid-cols-[1fr_1.6fr] md:gap-16">
            <div className="md:sticky md:top-28 md:self-start">
              <Heading label={c.faq.label} title={c.faq.title}>
                {c.faq.desc}
              </Heading>
            </div>
            <div className="border-b border-[var(--lx-line)]">
              {c.faq.items.map(([q, a]) => (
                <details key={q} className="hm-faq hm-rule group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[17px] font-semibold">
                    {q}
                    <span className="hm-plus shrink-0 text-2xl font-light leading-none text-[var(--hm-accent)]" aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-2xl leading-relaxed text-[var(--lx-dim)]">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ================= Lời mời cuối ================= */}
        <section className="px-5 pb-24">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[1.75rem]">
            <img src="/mau/white-lg.webp" alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-stone-950/85 via-stone-950/60 to-stone-950/20" />
            <div className="relative max-w-2xl px-7 py-20 text-white sm:px-14 sm:py-28">
              <h2 className={`${display.className} text-[2.4rem] font-normal leading-[1.1] sm:text-[3.4rem]`}>{c.final.title}</h2>
              <p className="mt-5 max-w-md text-[16px] leading-relaxed text-white/80">{c.final.desc}</p>
              <Link href={create} className="hm-btn hm-btn-light mt-9">
                {ui.createFree}
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* ================= Footer ================= */}
      <footer className="site-footer border-t border-[var(--lx-line)] bg-white py-16 text-sm text-[var(--lx-dim)]">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Logo href={hrefIn(lang, "/")} />
            <p className="mt-4 max-w-xs leading-relaxed">{c.footer.tagline}</p>
            <SiteLangSwitch lang={lang} className="mt-5" />
            <InstallLink className="mt-5 block font-semibold text-rose-600 transition hover:text-rose-700" />
          </div>
          <FooterCol
            title={c.footer.invitations}
            links={[
              [to("/templates"), ui.templates],
              ["/cards", ui.letters],
              ["/features", c.nav.features],
              ["#bang-gia", ui.pricing],
              [create, c.footer.create],
            ]}
          />
          <FooterCol
            title={c.footer.explore}
            links={[
              ["/vendors", ui.vendors],
              ["/moments", c.footer.moments],
              ["/explore", "Creator Studio"],
              ["/community", ui.community],
              ["/blog", c.footer.blog],
            ]}
          />
          <FooterCol
            title={c.footer.support}
            links={[
              ["#hoi-dap", c.nav.faq],
              [to("/login"), ui.login],
              [to("/signup"), ui.signup],
              ["/terms", ui.termsShort],
              ["/refund-policy", ui.refundShort],
              ["/privacy", ui.privacyShort],
            ]}
          />
        </div>
        <p className="mx-auto mt-14 max-w-7xl border-t border-[var(--lx-line)] px-5 pt-6 text-xs">© {SITE_NAME}</p>
      </footer>
    </div>
  );
}

/* ======================================================================= */

function NavLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return href.startsWith("#") ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} prefetch={false} className={className}>
      {children}
    </Link>
  );
}

function Heading({ label, title, center, children }: { label: string; title: string; center?: boolean; children?: ReactNode }) {
  return (
    <div className={`lp-reveal max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <p className="hm-label">{label}</p>
      <h2 className={`${display.className} mt-4 text-[2.3rem] font-normal leading-[1.1] sm:text-5xl`}>{title}</h2>
      {children && <p className="mt-5 text-[16px] leading-relaxed text-[var(--lx-dim)]">{children}</p>}
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-semibold text-[var(--lx-ink)]">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map(([href, label]) => (
          <li key={href}>
            <NavLink href={href} className="transition hover:text-[var(--lx-ink)]">
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TemplateRow({ ids, lang }: { ids: string[]; lang: SiteLang }) {
  const list = ids.filter(isTemplateId).map(getTemplate);
  return (
    <div className="lp-marquee mt-14 overflow-hidden py-4">
      <div className="lp-track flex" style={{ "--t": "110s" } as CSSProperties}>
        {[0, 1].map((copy) => (
          <ul key={copy} className="flex shrink-0 gap-6 pr-6 sm:gap-8 sm:pr-8" aria-hidden={copy === 1}>
            {list.map((t) => (
              <li key={t.id} className="w-40 shrink-0 sm:w-52">
                <Link href={hrefIn(lang, `/templates/${t.id}`)} prefetch={false} tabIndex={copy === 1 ? -1 : undefined} className="lx-card">
                  <LuxeDevice t={t}>
                    <span className="lx-peek">{SITE_TEXT[lang].preview}</span>
                  </LuxeDevice>
                  <p className={`${display.className} lx-card-name mt-3 truncate text-lg`}>{t.name}</p>
                  <p className="truncate text-xs text-[var(--lx-dim)]">{openingLabel(t.opening, lang)}</p>
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

function PriceCard({
  i,
  name,
  price,
  features,
  highlight,
  cta,
  href,
  popular,
  per,
}: {
  i: number;
  name: string;
  price: string;
  features: string[];
  highlight?: boolean;
  cta: string;
  href: string;
  popular: string;
  per: string;
}) {
  return (
    <div
      className={`lp-reveal relative flex flex-col rounded-[1.5rem] border p-7 sm:p-8 ${highlight ? "hm-dark hm-price-hi border-transparent max-md:order-first md:-my-4 md:py-12" : "border-[var(--lx-line)] bg-white/70"}`}
      style={{ "--i": i } as CSSProperties}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">{name}</h3>
        {highlight && <span className="hm-badge">{popular}</span>}
      </div>
      <div className="mt-5 flex items-baseline gap-2">
        <span className={`${display.className} text-5xl lining-nums`}>{price}</span>
        <span className={`text-sm ${highlight ? "text-white/60" : "text-[var(--lx-dim)]"}`}>{per}</span>
      </div>
      <ul className="hm-rule mt-7 flex-1 space-y-3 pt-7 text-[15px]">
        {features.map((f) => (
          <li key={f} className="hm-dash">
            {f}
          </li>
        ))}
      </ul>
      <Link href={href} className={`hm-btn mt-9 w-full ${highlight ? "hm-btn-primary hm-btn-glow" : "hm-btn-outline"}`}>
        {cta}
      </Link>
    </div>
  );
}

/** Con dấu tròn: chữ chạy vòng quanh (xoay chậm trên máy có chuột), giữa là số mẫu thiệp */
function Seal({ className, ring: text, label }: { className?: string; ring: string; label: string }) {
  return (
    <div className={`${className} hm-seal`}>
      <svg viewBox="0 0 120 120" className="hm-seal-ring">
        <defs>
          <path id="hm-seal-path" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" />
        </defs>
        <text fontSize="8.6" fontWeight="600" letterSpacing="1.6" fill="currentColor">
          <textPath href="#hm-seal-path">{text}</textPath>
        </text>
      </svg>
      <span className="absolute inset-0 grid place-content-center text-center leading-none">
        <span className={`${display.className} text-[1.55rem] sm:text-[1.9rem]`}>{TEMPLATES.length}</span>
        <span className="mt-1 text-[7.5px] font-semibold uppercase tracking-[0.14em] sm:text-[9px] sm:tracking-[0.18em]">{label}</span>
      </span>
    </div>
  );
}
