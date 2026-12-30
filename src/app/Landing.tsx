/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import type { ReactNode } from "react";
import Link from "next/link";
import { HeaderAccount } from "@/components/HeaderAccount";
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
import { solarToLunar, canChiYear } from "@/lib/lunar";
import { OPENING_LABEL, getTemplate, isTemplateId, openingLabel } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";
import { HeroStack } from "./HeroStack";
import { display } from "./landing-fonts";
import "./luxe.css";
import "./home.css";

/*
 * Trang giới thiệu cho khách chưa đăng nhập (người đã đăng nhập được proxy đưa sang /home).
 * Lấy chất liệu từ thiệp giấy (home.css, lớp hm-paper): nền giấy phẳng, mực đen, đỏ áo dài, góc gần vuông.
 * Màu và chi tiết nằm ở ảnh cưới và chính các tấm thiệp; phần khung giữ yên. Không nhãn viết hoa giãn chữ,
 * không chữ chuyển màu, không quầng sáng, không thứ gì tự chạy.
 * Thứ tự: tạo thiệp (sản phẩm chính) → mẫu thiệp → cách làm → tính năng trong thiệp → các dịch vụ khác
 * → Creator Studio cho nhiếp ảnh gia → bảng giá → hỏi đáp → lời mời cuối.
 */

/** Chồng thiệp lật được ở đầu trang: chọn các mẫu khác hẳn nhau về màu và bố cục */
const HERO_CARDS = ["khe-vuon", "hoa-hue", "voan-dem", "theu-lua-dieu", "lattrang-tra", "net-suong"];

/** Mười hai tấm bày ở phần Bộ sưu tập */
const SHOWCASE = ["net-do-son", "quatgiay-ca-phe", "seoul-tim-ca", "hy-su-do-vang-kim", "cotswolds", "phacchi-rom", "tem-lam-suong", "manhtre-ca-phe", "thu-in-cam-dat", "da-tiec-luc-bao", "maydan-hong-dat", "thu-tay-ngoc-trai"];

/** Ngày cưới mẫu (cùng ngày với thiệp mẫu) để minh họa phần lịch âm */
const SAMPLE_DATE = { day: 20, month: 12, year: 2027 };

/** Thẻ ảnh các mục khác của site (chữ theo ngôn ngữ trong landing-copy.ts, cùng thứ tự) */
const SERVICES: { href: string; img: string }[] = [
  { href: "/cards", img: "/mau/thu-lg.webp" },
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

  return (
    <div className="lx-page hm hm-paper flex flex-1 flex-col">
      <JsonLd data={[...siteLd(), appLd(c.metaDescription, (["FREE", "PREMIUM", "VIP"] as const).map((p) => ({ name: planLabel(p, lang), price: prices[p] })))]} />
      {/* ================= Header ================= */}
      <header className="lx-header sticky top-0 z-40 h-[64px]">
        <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-6 px-5">
          <Logo href={hrefIn(lang, "/")} />
          <nav className="lx-nav hidden items-center gap-7 whitespace-nowrap text-[13.5px] font-medium xl:flex">
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="lx-account flex items-center gap-3">
            <SiteLangSwitch lang={lang} className="max-xl:hidden" />
            <HeaderAccount lang={lang} />
          </div>
        </div>
      </header>
      {/* Điện thoại: menu là một hàng chữ cuộn ngang dưới header */}
      <nav className="lx-nav flex items-center gap-6 overflow-x-auto border-b border-[var(--lx-line)] px-5 py-3 text-[13px] font-medium [scrollbar-width:none] xl:hidden">
        <SiteLangSwitch lang={lang} />
        {NAV.map(([href, label]) => (
          <NavLink key={href} href={href} className="shrink-0">
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="flex-1">
        {/* ================= Phần đầu: tạo thiệp ================= */}
        <section className="hm-hero">
          <div className="hm-hero-text">
            <h1 className={`${display.className} text-[2.5rem] font-normal leading-[1.1] tracking-[-0.01em] sm:text-[3.25rem] lg:text-[2.75rem] xl:text-[3.5rem]`}>
              {c.hero.title}
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-[var(--lx-dim)]">{c.hero.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={create} className="hm-btn hm-btn-primary">
                {ui.createFree}
              </Link>
              <Link href={to("/templates")} prefetch={false} className="hm-btn hm-btn-outline">
                {c.hero.browse}
              </Link>
            </div>
            <p className="mt-5 text-sm text-[var(--lx-dim)]">{c.hero.note}</p>
          </div>

          {/* Một tấm ảnh cưới lớn chạm mép phải, chồng thiệp đặt lên góc: khách kéo / bấm để xem mẫu khác */}
          <div className="hm-hero-scene">
            <img src="/mau/red-lg.webp" alt={c.hero.photo} width={1200} height={1800} fetchPriority="high" className="hm-hero-photo" />
            <HeroStack
              label={c.hero.stack}
              next={c.hero.next}
              view={ui.preview}
              cards={HERO_CARDS.filter(isTemplateId).map((id) => {
                const t = getTemplate(id);
                return { id, name: t.name, href: to(`/templates/${id}`), cover: <TemplateCover key={id} template={t} className="h-full" /> };
              })}
            />
          </div>
        </section>

        {/* ================= Bộ sưu tập mẫu ================= */}
        <section id="mau-thiep" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 md:flex-row md:items-end md:justify-between">
            <Heading title={c.collection.title}>{c.collection.desc(openings)}</Heading>
            <Link href={to("/templates")} prefetch={false} className="hm-link shrink-0 self-start md:self-auto">
              {c.collection.all}
            </Link>
          </div>
          <TemplateWall ids={SHOWCASE} lang={lang} />
          <StyleLinks lang={lang} className="mx-auto mt-10 max-w-7xl px-5" />
        </section>

        {/* ================= Ba bước ================= */}
        <section className="hm-sheet py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-x-20 gap-y-10 px-5 lg:grid-cols-[1fr_1.6fr] lg:grid-rows-[auto_1fr]">
            <Heading title={c.steps.title} />
            <ol className="space-y-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {c.steps.items.map(([title, desc], i) => (
                <li key={title} className="grid grid-cols-[2.5rem_1fr] sm:grid-cols-[4rem_1fr]">
                  <span className={`${display.className} text-[2rem] leading-none text-[var(--hm-accent)] lining-nums`}>{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold leading-8">{title}</h3>
                    <p className="mt-1 max-w-xl leading-relaxed text-[var(--lx-dim)]">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link href={create} className="hm-btn hm-btn-primary self-start justify-self-start">
              {c.steps.cta}
            </Link>
          </div>
        </section>

        {/* ================= Tính năng trong thiệp ================= */}
        <section id="tinh-nang" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
            <div>
              <Heading title={c.features.title}>{c.features.desc}</Heading>
              <dl className="mt-10">
                {c.features.items.map(([title, desc]) => (
                  <div key={title} className="hm-rule grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                    <dt className="font-semibold">{title}</dt>
                    <dd className="leading-relaxed text-[var(--lx-dim)]">{desc}</dd>
                  </div>
                ))}
              </dl>
              <Link href="/features" prefetch={false} className="hm-link mt-6">
                {c.features.all}
              </Link>
            </div>
            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="hm-photo aspect-[4/5]">
                <img src="/mau/bouquet-lg.webp" alt="" loading="lazy" />
              </div>
              <SampleDate lang={lang} caption={c.features.dateNote} />
            </div>
          </div>
        </section>

        {/* ================= Các dịch vụ khác ================= */}
        <section id="dich-vu" className="hm-sheet scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <Heading title={c.services.title}>{c.services.desc}</Heading>
            <div className="hm-services mt-12">
              {SERVICES.map((s, i) => (
                <Link key={s.href} href={s.href} prefetch={false} className="hm-service group">
                  <div className="hm-photo">
                    <img src={s.img} alt="" loading="lazy" />
                  </div>
                  <div>
                    <h3 className={`${display.className} text-[1.375rem] leading-snug decoration-1 underline-offset-4 group-hover:underline sm:text-2xl`}>{c.services.items[i].title}</h3>
                    <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-[var(--lx-dim)]">{c.services.items[i].desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ================= Creator Studio ================= */}
        <section id="creator-studio" className="hm-dark scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
            <div>
              <h2 className={`${display.className} text-[2rem] font-normal leading-[1.15] sm:text-[2.75rem]`}>{c.studio.title}</h2>
              <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-white/70">{c.studio.desc}</p>
              <ul className="mt-8 max-w-lg">
                {c.studio.points.map((p) => (
                  <li key={p} className="hm-rule py-4 text-[15px] text-white/90">
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-6">
                <Link href="/dashboard/studio" prefetch={false} className="hm-btn hm-btn-light">
                  {c.studio.cta}
                </Link>
                <Link href="/explore" prefetch={false} className="hm-link">
                  {c.studio.see}
                </Link>
              </div>
            </div>
            {/* Hai khung của cùng một buổi chụp: toàn cảnh và cận */}
            <div className="grid grid-cols-[1.5fr_1fr] items-end gap-3" aria-hidden>
              <div className="hm-photo aspect-[2/3]">
                <img src="/mau/white-lg.webp" alt="" loading="lazy" />
              </div>
              <div className="hm-photo aspect-[2/3]">
                <img src="/mau/aodai-lg.webp" alt="" loading="lazy" />
              </div>
            </div>
          </div>
        </section>

        {/* ================= Bảng giá ================= */}
        <section id="bang-gia" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <Heading title={c.pricing.title}>{c.pricing.desc}</Heading>
            <div className="hm-plans mt-12">
              {(["FREE", "PREMIUM", "VIP"] as const).map((plan) => (
                <Plan
                  key={plan}
                  main={plan === "PREMIUM"}
                  name={planLabel(plan, lang)}
                  price={moneyIn(lang, prices[plan])}
                  features={planFeatures(plan, lang)}
                  cta={plan === "FREE" ? c.pricing.startFree : c.pricing.choose(planLabel(plan, lang))}
                  href={create}
                  per={c.pricing.per}
                />
              ))}
            </div>
            <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-12">
              <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--lx-dim)]">{FREE_FOR_ALL[lang]}</p>
              <Link href="/features#so-sanh-goi" prefetch={false} className="hm-link shrink-0 self-start">
                {c.pricing.compare}
              </Link>
            </div>
          </div>
        </section>

        {/* ================= Hỏi đáp ================= */}
        <section id="hoi-dap" className="hm-sheet scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-[1fr_1.6fr] md:gap-20">
            <div className="md:sticky md:top-28 md:self-start">
              <Heading title={c.faq.title}>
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

        {/* ================= Lời mời cuối: nền đỏ áo dài nối liền với ảnh ================= */}
        <section className="hm-final">
          <div className="hm-final-text">
            <h2 className={`${display.className} text-[2.25rem] font-normal leading-[1.15] sm:text-[3.25rem]`}>{c.final.title}</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-white/85">{c.final.desc}</p>
            <Link href={create} className="hm-btn hm-btn-light mt-8">
              {ui.createFree}
            </Link>
          </div>
          <img src="/mau/quat-lg.webp" alt="" loading="lazy" width={900} height={1350} />
        </section>
      </main>

      {/* ================= Footer ================= */}
      <footer className="site-footer border-t border-[var(--lx-line)] bg-white py-16 text-sm text-[var(--lx-dim)]">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Logo href={hrefIn(lang, "/")} />
            <p className="mt-4 max-w-xs leading-relaxed">{c.footer.tagline}</p>
            <SiteLangSwitch lang={lang} className="mt-5" />
            <InstallLink className="mt-5 block font-semibold text-[var(--lx-ink)] underline-offset-4 hover:underline" />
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

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 className={`${display.className} text-balance text-[2rem] font-normal leading-[1.15] sm:text-[2.75rem]`}>{title}</h2>
      {children && <p className="mt-4 text-[17px] leading-relaxed text-[var(--lx-dim)]">{children}</p>}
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

/** Các tấm thiệp bày phẳng: lưới 6 cột trên máy tính, hai hàng vuốt ngang trên điện thoại */
function TemplateWall({ ids, lang }: { ids: string[]; lang: SiteLang }) {
  return (
    <ul className="hm-wall mt-10 sm:mt-12">
      {ids.filter(isTemplateId).map((id) => {
        const t = getTemplate(id);
        return (
          <li key={id}>
            <Link href={hrefIn(lang, `/templates/${id}`)} prefetch={false} className="hm-card group">
              <TemplateCover template={t} />
              <p className="mt-3 truncate text-[15px] font-medium underline-offset-4 group-hover:underline">{t.name}</p>
              <p className="truncate text-[13px] text-[var(--lx-dim)]">{openingLabel(t.opening, lang)}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Khối ngày cưới như in trên thiệp Việt: thứ, ngày, tháng rồi dòng "nhằm ngày" âm lịch.
 * Ngày âm tính thật bằng src/lib/lunar.ts, đúng như trên thiệp của khách.
 */
function SampleDate({ lang, caption }: { lang: SiteLang; caption: string }) {
  const { day, month, year } = SAMPLE_DATE;
  const date = new Date(Date.UTC(year, month - 1, day, 5));
  const lunar = solarToLunar(day, month, year);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "en" ? "en-US" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh", ...o }).format(date);
  return (
    <figure className="mt-8">
      <div className={`${display.className} hm-date`}>
        <span>{part({ weekday: "long" })}</span>
        <strong>{day}</strong>
        <span>{lang === "en" ? part({ month: "long" }) : `Tháng ${month}`}</span>
      </div>
      <p className="mt-3 text-center text-[15px]">
        {lang === "en" ? `Lunar date: day ${lunar.day}, month ${lunar.month}, ${canChiYear(lunar.year)}` : `Nhằm ngày ${lunar.day} tháng ${lunar.month} năm ${canChiYear(lunar.year)}`}
      </p>
      <figcaption className="mt-3 text-center text-sm text-[var(--lx-dim)]">{caption}</figcaption>
    </figure>
  );
}

function Plan({ name, price, features, main, cta, href, per }: { name: string; price: string; features: string[]; main?: boolean; cta: string; href: string; per: string }) {
  return (
    <div className="hm-plan">
      <h3 className="text-lg font-semibold">{name}</h3>
      <p className="mt-4 flex items-baseline gap-2">
        <span className={`${display.className} text-[2.75rem] leading-none lining-nums`}>{price}</span>
        <span className="text-sm text-[var(--lx-dim)]">{per}</span>
      </p>
      <Link href={href} className={`hm-btn mt-7 w-full ${main ? "hm-btn-primary" : "hm-btn-outline"}`}>
        {cta}
      </Link>
      <ul className="mt-7 space-y-3 text-[15px] leading-relaxed">
        {features.map((f) => (
          <li key={f} className="hm-dash">
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
