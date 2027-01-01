/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import type { ReactNode } from "react";
import Link from "next/link";
import { HeaderAccount, MenuAccount } from "@/components/HeaderAccount";
import { Logo } from "@/components/site/Brand";
import { getPlanPrices } from "@/lib/plan-prices";
import { FREE_FOR_ALL, planFeatures, planLabel } from "@/lib/plan-features";
import { SITE_NAME } from "@/lib/site";
import { SITE_TEXT, createHrefIn, hrefIn, moneyIn, type SiteLang } from "@/lib/site-lang";
import { InstallLink } from "@/components/pwa/InstallApp";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { landingCopy } from "./landing-copy";
import { solarToLunar, canChiYear } from "@/lib/lunar";
import { OPENING_LABEL, TEMPLATES, getTemplate, isTemplateId, openingLabel } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";
import { Film } from "@/components/motion/Film";
import { JsonLd } from "@/components/site/JsonLd";
import { SiteMenu } from "@/components/site/SiteMenu";
import { faqLd, organizationLd, serviceLd, websiteLd } from "@/lib/seo";
import type { FilmId } from "@/components/motion/films";
import { HeroStack } from "./HeroStack";
import { display } from "./landing-fonts";
import "./luxe.css";
import "./home.css";

/*
 * Trang giới thiệu cho khách chưa đăng nhập (người đã đăng nhập được proxy đưa sang /home).
 * Lấy chất liệu từ thiệp giấy (home.css, lớp hm-paper): nền giấy phẳng, mực đen, đỏ áo dài, góc gần vuông.
 * Màu và chi tiết nằm ở ảnh cưới và chính các tấm thiệp; phần khung giữ yên. Không nhãn viết hoa giãn chữ,
 * không chữ chuyển màu, không quầng sáng. Chuyển động lấy từ chính tấm thiệp: phim mở phong bì,
 * chồng thiệp xếp lên nhau khi cuộn (motion.css, components/motion). Chạy một lần rồi đứng yên, hoặc đi theo tay cuộn.
 * Thứ tự: tạo thiệp (sản phẩm chính) → các kiểu mở thiệp → mẫu thiệp → cách làm → tính năng trong thiệp → các dịch vụ khác
 * → Creator Studio cho nhiếp ảnh gia → bảng giá → hỏi đáp → lời mời cuối.
 */

/** Chồng thiệp lật được ở đầu trang: chọn các mẫu khác hẳn nhau về màu và bố cục */
const HERO_CARDS = ["khe-vuon", "hy-thu-dau-son", "hoa-hue", "voan-dem", "theu-lua-dieu", "lattrang-tra", "net-suong"];

/** Hai hàng thiệp trôi ngược chiều nhau khi cuộn ở phần Bộ sưu tập */
const ROWS = [
  ["net-do-son", "quatgiay-ca-phe", "seoul-tim-ca", "hy-su-do-vang-kim", "cotswolds", "phacchi-rom", "tem-lam-suong", "manhtre-ca-phe", "khe-vuon"],
  ["thu-in-cam-dat", "da-tiec-luc-bao", "maydan-hong-dat", "thu-tay-ngoc-trai", "hoa-hue", "theu-lua-dieu", "voan-dem", "lattrang-tra", "net-suong"],
];

/** Sáu thước phim mở thiệp chạy lần lượt ngay dưới phần đầu; bấm vào xem thử một mẫu mở kiểu đó */
const OPENINGS: FilmId[] = ["giay-song-hy", "hoa-do", "cua-do", "cuon-sen-trang", "nhan-do", "quat-do"];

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
  // Menu điện thoại: các mục của trang này, rồi những trang khác có ở mọi header
  const MENU: [string, string][] = [
    ...NAV.filter(([href]) => href !== "#dich-vu"),
    ["/cards", ui.letters],
    ["/vendors", ui.vendors],
    ["/moments", ui.moments],
    ["/community", ui.community],
    ["/blog", ui.blog],
  ];
  const openings = Object.values(OPENING_LABEL).length;

  return (
    <div className="lx-page hm hm-paper flex flex-1 flex-col">
      <JsonLd
        graph={[
          organizationLd(),
          websiteLd(),
          serviceLd(c.metaTitle, c.metaDescription, (["FREE", "PREMIUM", "VIP"] as const).map((p) => ({ name: planLabel(p, lang), price: prices[p] }))),
          faqLd(c.faq.items),
        ]}
      />
      {/* ================= Header ================= */}
      <header className="lx-header sticky top-0 z-40 h-[68px]">
        <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-2 px-5 xl:gap-6">
          <Logo href={hrefIn(lang, "/")} />
          <nav className="lx-nav hidden items-center gap-7 whitespace-nowrap text-[13.5px] font-medium xl:flex">
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="lx-account ml-auto flex xl:ml-0 items-center gap-3">
            <SiteLangSwitch lang={lang} className="max-xl:hidden" />
            <HeaderAccount lang={lang} />
          </div>
          <SiteMenu links={MENU.map(([href, label]) => ({ href, label: { vi: label, en: label } }))} lang={lang} className="xl:hidden">
            <MenuAccount lang={lang} />
          </SiteMenu>
        </div>
      </header>

      <main className="flex-1">
        {/* ================= Phần đầu: tạo thiệp ================= */}
        <section className="hm-hero">
          <div className="hm-hero-text">
            <div className="hm-vow" aria-hidden="true">
              <svg viewBox="0 0 68 42" width="58" height="36" fill="none" stroke="currentColor" strokeWidth="1.4">
                <circle cx="24" cy="23" r="14" /><circle cx="43" cy="23" r="14" />
                <path d="m37 6 3-4h7l3 4-7 7zM37 6h13m-9 0 2-4 3 4-3 7z" fill="var(--lx-bg)" strokeLinejoin="round"/>
              </svg>
            </div>
            <h1 className={display.className}>{c.hero.title} <em>{c.hero.accent}</em></h1>
            <p className="hm-intro">{c.hero.lead}</p>
            <div className="hm-actions">
              <Link href={create} className="hm-btn hm-btn-primary">{ui.createFree} <span aria-hidden>→</span></Link>
              <Link href={to("/templates")} prefetch={false} className="hm-browse">{c.hero.browse}</Link>
            </div>
            <p className="hm-trial">{c.hero.note}</p>
          </div>

          {/* Ảnh cưới trong vòm, chồng thiệp đặt lên góc: khách kéo / bấm để xem mẫu khác */}
          <div className="hm-hero-scene">
            <div className="hm-hero-window">
              <img src="/mau/red-lg.webp" alt={c.hero.photo} width={1200} height={1800} fetchPriority="high" className="hm-hero-photo" />
            </div>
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

        {/* ================= Các kiểu mở thiệp: sáu thước phim liền nhau ================= */}
        <section className="hm-openings">
          <div className="mx-auto max-w-7xl px-5">
            <Heading title={c.openings.title(openings)}>{c.openings.desc}</Heading>
          </div>
          <ul className="hm-films" data-mo="off">
            {OPENINGS.map((film, i) => {
              const t = TEMPLATES.find((x) => x.photoOpening === film);
              return (
                <li key={film}>
                  <Link href={to(t ? `/templates/${t.id}` : "/templates")} prefetch={false} className="group block">
                    <Film id={film} delay={i * 260} className="hm-film">
                      {film === "cua-do" ? <img src="/mau/white-lg.webp" alt="" loading="lazy" className="object-[50%_85%]" /> : <CardNames />}
                    </Film>
                    <span className="hm-film-name">
                      {c.openings.names[i]}
                      <span aria-hidden className="br-arrow">
                        →
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ================= Bộ sưu tập mẫu ================= */}
        <section id="mau-thiep" className="hm-sheet scroll-mt-20 overflow-x-clip py-20 sm:py-28">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 md:flex-row md:items-end md:justify-between">
            <Heading title={c.collection.title}>{c.collection.desc(openings)}</Heading>
            <Link href={to("/templates")} prefetch={false} className="hm-link shrink-0 self-start md:self-auto">
              {c.collection.all}
            </Link>
          </div>
          <TemplateRow ids={ROWS[0]} lang={lang} dir="left" />
          <TemplateRow ids={ROWS[1]} lang={lang} dir="right" />
        </section>

        {/* ================= Ba bước: ba tấm thiệp xếp chồng lên nhau khi cuộn ================= */}
        <section className="py-20 sm:py-28">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 md:flex-row md:items-end md:justify-between">
            <Heading title={c.steps.title} />
            <Link href={create} className="hm-btn hm-btn-primary shrink-0 self-start md:self-auto">
              {c.steps.cta}
            </Link>
          </div>
          <ol className="hm-steps" data-mo="off">
            {c.steps.items.map(([title, desc], i) => (
              <li key={title}>
                <div className="hm-step-text">
                  <span className={`${display.className} hm-step-no`} aria-hidden>
                    {i + 1}
                  </span>
                  <h3 className={`${display.className} text-[1.75rem] leading-tight sm:text-4xl`}>{title}</h3>
                  <p className="mt-3 max-w-md leading-relaxed opacity-80 sm:mt-4 sm:text-[17px]">{desc}</p>
                </div>
                <div className="hm-step-art" aria-hidden>
                  {i === 0 && (
                    <div className="hm-fan">
                      {["net-suong", "hy-su-do-vang-kim", "khe-vuon"].filter(isTemplateId).map((id) => (
                        <TemplateCover key={id} template={getTemplate(id)} />
                      ))}
                    </div>
                  )}
                  {i === 1 && (
                    <div className="hm-write">
                      <p className={display.className}>
                        <span>Minh Khang</span>
                        <i>&</i>
                        <span>Thu Hà</span>
                      </p>
                      <SampleDate lang={lang} />
                    </div>
                  )}
                  {i === 2 && (
                    <Film id="giay-song-hy" className="h-full w-full">
                      <span className="text-[4cqw]">{c.steps.dear}</span>
                      <span className={`${display.className} mt-[1cqw] text-[8cqw] leading-tight`}>{c.steps.guest}</span>
                    </Film>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ================= Tính năng trong thiệp ================= */}
        <section id="tinh-nang" className="hm-sheet scroll-mt-20 py-20 sm:py-28">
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
                <img src="/mau/bouquet-lg.webp" alt="" loading="lazy" className="mo-drift" />
              </div>
              <SampleDate lang={lang} caption={c.features.dateNote} />
            </div>
          </div>
        </section>

        {/* ================= Các dịch vụ khác ================= */}
        <section id="dich-vu" className="scroll-mt-20 py-20 sm:py-28">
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
            {/* Ống kính mở khẩu, trong vòng kính là một khung của buổi chụp */}
            <Film id="kinh-dong" className="hm-lens">
              <img src="/mau/aodai-lg.webp" alt="" loading="lazy" />
            </Film>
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
          <img src="/mau/quat-lg.webp" alt="" loading="lazy" width={900} height={1350} className="mo-drift" />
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

/** Tên cô dâu chú rể mẫu, in lên tờ thiệp trong phim khi phong bì đã mở */
function CardNames() {
  return (
    <span className={`${display.className} text-[7.5cqw] leading-[1.25]`}>
      Minh Khang
      <br />& Thu Hà
    </span>
  );
}

/** Một hàng thiệp chạm hai mép màn hình, trôi ngang theo tay cuộn; điện thoại vuốt ngang được */
function TemplateRow({ ids, lang, dir }: { ids: string[]; lang: SiteLang; dir: "left" | "right" }) {
  return (
    <div className="hm-row" data-dir={dir} data-mo="off">
      <ul>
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
    </div>
  );
}

/**
 * Khối ngày cưới như in trên thiệp Việt: thứ, ngày, tháng rồi dòng "nhằm ngày" âm lịch.
 * Ngày âm tính thật bằng src/lib/lunar.ts, đúng như trên thiệp của khách.
 */
function SampleDate({ lang, caption }: { lang: SiteLang; caption?: string }) {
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
      {caption && <figcaption className="mt-3 text-center text-sm text-[var(--lx-dim)]">{caption}</figcaption>}
    </figure>
  );
}

function Plan({ name, price, features, main, cta, href, per }: { name: string; price: string; features: string[]; main?: boolean; cta: string; href: string; per: string }) {
  return (
    <div className={main ? "hm-plan hm-plan-featured" : "hm-plan"}>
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
