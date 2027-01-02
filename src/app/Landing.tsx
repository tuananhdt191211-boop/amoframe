import { HomeMusic } from "@/components/HomeMusic";
import { getHomeTracks } from "@/lib/home-music";
/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import type { CSSProperties, ReactNode } from "react";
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
import { OPENING_LABEL, TEMPLATES, getTemplate, isTemplateId, openingLabel } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";
import { Film } from "@/components/motion/Film";
import { JsonLd } from "@/components/site/JsonLd";
import { SiteMenu } from "@/components/site/SiteMenu";
import { faqLd, organizationLd, serviceLd, websiteLd } from "@/lib/seo";
import type { FilmId } from "@/components/motion/films";
import { LunarDate } from "./LunarDate";
import { TryOpening } from "./TryOpening";
import { display } from "./landing-fonts";
import "./luxe.css";
import "./home.css";

/*
 * Trang giới thiệu cho khách chưa đăng nhập (người đã đăng nhập được proxy đưa sang /home).
 * Bảng màu chung của cả hai app: nền trắng, đỏ lụa áo dài, đỏ rượu, hồng nhạt (home.css). Tiêu đề Imbue cỡ lớn.
 * Điểm nhấn là chính sản phẩm: cánh cửa đỏ mở ra ảnh cưới, khách gõ tên mình rồi xem phong bì mở, chọn ngày dương ra ngày âm.
 * Chuyển động chạy một lần rồi đứng yên, hoặc đi theo tay cuộn (motion.css, components/motion).
 * Thứ tự: phần đầu → thử mở thiệp → mẫu thiệp → cách làm → ngày âm → tính năng trong thiệp → các dịch vụ khác
 * → Creator Studio cho nhiếp ảnh gia → bảng giá → hỏi đáp → lời mời cuối.
 */

/** Hai hàng thiệp trôi ngược chiều nhau khi cuộn ở phần Bộ sưu tập */
const ROWS = [
  ["net-do-son", "quatgiay-ca-phe", "seoul-tim-ca", "hy-su-do-vang-kim", "cotswolds", "phacchi-rom", "tem-lam-suong", "manhtre-ca-phe", "khe-vuon"],
  ["thu-in-cam-dat", "da-tiec-luc-bao", "maydan-hong-dat", "thu-tay-ngoc-trai", "hoa-hue", "theu-lua-dieu", "voan-dem", "lattrang-tra", "net-suong"],
];

/** Sáu kiểu mở cho khách thử với tên mình (TryOpening), cùng thứ tự tên trong landing-copy.ts */
const OPENINGS: FilmId[] = ["giay-song-hy", "hoa-do", "cua-do", "cuon-sen-trang", "nhan-do", "quat-do"];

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
  const [prices, tracks] = await Promise.all([getPlanPrices(), getHomeTracks()]);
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
      <HomeMusic tracks={tracks} lang={lang} />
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
        {/* ================= Phần đầu: câu chào trên nền đỏ, cánh cửa đỏ mở ra ảnh cưới ================= */}
        <section className="hm-hero">
          <div className="hm-hero-text">
            <h1 className={`${display.className} mo-words`}>
              {[c.hero.title, c.hero.accent].map((line, i) => (
                <span key={line} className="mo-word" style={{ "--i": i * 2 } as CSSProperties}>
                  <span>{line} </span>
                </span>
              ))}
            </h1>
            <p className="hm-intro">{c.hero.lead}</p>
            <div className="hm-actions">
              <Link href={create} className="hm-btn hm-btn-light">{ui.createFree}</Link>
              <Link href={to("/templates")} prefetch={false} className="hm-browse">{c.hero.browse}</Link>
            </div>
            <p className="hm-trial">{c.hero.note}</p>
          </div>
          <Film id="cua-do" className="hm-hero-film" delay={500} eager>
            <img src="/mau/red-lg.webp" alt="" width={1200} height={1800} fetchPriority="high" />
          </Film>
        </section>

        {/* ================= Thử mở thiệp với tên của khách ================= */}
        <section className="hm-section">
          <div className="hm-wrap">
            <Heading title={c.openings.title(openings)}>{c.openings.desc}</Heading>
            <TryOpening
              copy={c.openings.form}
              signup={to("/signup")}
              next={lang === "en" ? "/dashboard/new?lang=en" : "/dashboard/new"}
              options={OPENINGS.map((film, i) => {
                const t = TEMPLATES.find((x) => x.photoOpening === film);
                return { film, name: c.openings.names[i], href: to(t ? `/templates/${t.id}` : "/templates") };
              })}
            />
          </div>
        </section>

        {/* ================= Bộ sưu tập mẫu ================= */}
        <section id="mau-thiep" className="hm-section hm-soft scroll-mt-16 overflow-x-clip">
          <div className="hm-wrap hm-split">
            <Heading title={c.collection.title}>{c.collection.desc(openings)}</Heading>
            <Link href={to("/templates")} prefetch={false} className="hm-btn hm-btn-primary">
              {c.collection.all}
            </Link>
          </div>
          <TemplateRow ids={ROWS[0]} lang={lang} dir="left" />
          <TemplateRow ids={ROWS[1]} lang={lang} dir="right" />
        </section>

        {/* ================= Ba bước: ba tấm thiệp xếp chồng lên nhau khi cuộn ================= */}
        <section className="hm-section">
          <div className="hm-wrap hm-split">
            <Heading title={c.steps.title} />
            <Link href={create} className="hm-btn hm-btn-primary">
              {c.steps.cta}
            </Link>
          </div>
          <ol className="hm-steps" data-mo="off">
            {c.steps.items.map(([title, desc], i) => (
              <li key={title}>
                <div className="hm-step-text">
                  <h3 className={display.className}>
                    {i + 1}. {title}
                  </h3>
                  <p>{desc}</p>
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
                    <div className={`${display.className} hm-write`}>
                      <p>
                        <span>Minh Khang</span>
                        <i>&</i>
                        <span>Thu Hà</span>
                      </p>
                      <span>20.12.2027</span>
                    </div>
                  )}
                  {i === 2 && (
                    <Film id="giay-song-hy" className="h-full w-full">
                      <span className="text-[4cqw]">{c.steps.dear}</span>
                      <span className={`${display.className} mt-[1cqw] text-[9cqw]`}>{c.steps.guest}</span>
                    </Film>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ================= Ngày cưới phóng lớn: chọn ngày dương, ra ngày âm ================= */}
        <section className="hm-section hm-soft">
          <div className="hm-wrap">
            <LunarDate lang={lang} title={c.features.dateNote} label={c.features.dateLabel} />
          </div>
        </section>

        {/* ================= Tính năng trong thiệp ================= */}
        <section id="tinh-nang" className="hm-features scroll-mt-16">
          <div className="hm-features-photo">
            <img src="/mau/bouquet-lg.webp" alt="" loading="lazy" className="mo-drift" />
          </div>
          <div className="hm-features-text">
            <Heading title={c.features.title}>{c.features.desc}</Heading>
            <dl>
              {c.features.items.map(([title, desc]) => (
                <div key={title} data-mo="rise">
                  <dt>{title}</dt>
                  <dd>{desc}</dd>
                </div>
              ))}
            </dl>
            <Link href="/features" prefetch={false} className="hm-link mt-10">
              {c.features.all}
            </Link>
          </div>
        </section>

        {/* ================= Các dịch vụ khác: rê vào tên nào thì ảnh bên phải đổi theo ================= */}
        <section id="dich-vu" className="hm-section scroll-mt-16">
          <div className="hm-wrap">
            <Heading title={c.services.title}>{c.services.desc}</Heading>
            <ul className="hm-services" data-mo="off">
              {SERVICES.map((s, i) => (
                <li key={s.href}>
                  <Link href={s.href} prefetch={false}>
                    <img src={s.img} alt="" loading="lazy" />
                    <span>
                      <h3 className={display.className}>{c.services.items[i].title}</h3>
                      <p>{c.services.items[i].desc}</p>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ================= Creator Studio ================= */}
        <section id="creator-studio" className="hm-dark hm-studio scroll-mt-16">
          <div className="hm-studio-text">
            <Heading title={c.studio.title}>{c.studio.desc}</Heading>
            <ul>
              {c.studio.points.map((p) => (
                <li key={p} data-mo="rise">
                  {p}
                </li>
              ))}
            </ul>
            <div className="hm-actions">
              <Link href="/dashboard/studio" prefetch={false} className="hm-btn hm-btn-light">
                {c.studio.cta}
              </Link>
              <Link href="/explore" prefetch={false} className="hm-browse">
                {c.studio.see}
              </Link>
            </div>
          </div>
          {/* Ống kính mở khẩu, trong vòng kính là một khung của buổi chụp */}
          <Film id="kinh-dong" className="hm-lens">
            <img src="/mau/aodai-lg.webp" alt="" loading="lazy" />
          </Film>
        </section>

        {/* ================= Bảng giá ================= */}
        <section id="bang-gia" className="hm-section scroll-mt-16">
          <div className="hm-wrap">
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
        <section id="hoi-dap" className="hm-section hm-soft scroll-mt-16">
          <div className="hm-wrap grid gap-10 md:grid-cols-[1fr_1.6fr] md:gap-20">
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
            <h2 className={display.className}>{c.final.title}</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-white/85">{c.final.desc}</p>
            <Link href={create} className="hm-btn hm-btn-light mt-8">
              {ui.createFree}
            </Link>
          </div>
          <img src="/mau/quat-lg.webp" alt="" loading="lazy" width={900} height={1350} className="mo-drift" />
        </section>
      </main>

      {/* ================= Footer ================= */}
      <footer className="site-footer ui-footer py-16 text-sm">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-5 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Logo light href={hrefIn(lang, "/")} />
            <p className="mt-4 max-w-xs leading-relaxed">{c.footer.tagline}</p>
            <SiteLangSwitch lang={lang} className="mt-5" />
            <InstallLink className="mt-5 block font-medium text-white underline-offset-4 hover:underline" />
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
        <p className="mx-auto mt-14 max-w-7xl px-5 text-xs">© {SITE_NAME}</p>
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
    <div className="hm-heading">
      <h2 className={display.className}>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-medium text-white">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map(([href, label]) => (
          <li key={href}>
            <NavLink href={href} className="transition hover:text-white">
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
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

function Plan({ name, price, features, main, cta, href, per }: { name: string; price: string; features: string[]; main?: boolean; cta: string; href: string; per: string }) {
  return (
    <div className={main ? "hm-plan hm-plan-featured" : "hm-plan"}>
      <h3 className="text-lg font-medium">{name}</h3>
      <p className="mt-4 flex items-baseline gap-2">
        <span className={`${display.className} hm-plan-price`}>{price}</span>
        <span className="text-sm opacity-75">{per}</span>
      </p>
      <Link href={href} className={`hm-btn mt-7 w-full ${main ? "hm-btn-light" : "hm-btn-outline"}`}>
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
