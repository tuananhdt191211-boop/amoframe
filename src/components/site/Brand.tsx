import { AppBack } from "@/components/app/AppBack";
import { CREATE_HREF } from "@/lib/auth-redirect";
import type { ReactNode } from "react";
import Link from "next/link";
import { InstallLink } from "@/components/pwa/InstallApp";
import { display, script } from "@/app/landing-fonts";
import { HeaderAccount, MenuAccount } from "@/components/HeaderAccount";
import { S, TL, type L } from "@/components/T";
import { SiteLangSwitch } from "./SiteLangSwitch";
import { Logo, LogoMark } from "./Logo";
import { SiteMenu } from "./SiteMenu";
import { SITE_TEXT, createHrefIn, hrefIn, type SiteLang } from "@/lib/site-lang";

/**
 * Các mảnh giao diện dùng chung cho mọi trang không phải thiệp: logo, header, phần mở đầu trang, footer.
 * Kiểu dáng nằm trong src/app/site.css (lớp ui-*), cùng bảng màu với trang chủ.
 */

export function HeartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

type Section = "thu-tay" | "photobook" | "tinh-nang" | "mau-thiep" | "dich-vu-cuoi" | "khoanh-khac" | "kham-pha" | "cong-dong" | "blog";

/**
 * Header các trang công khai: nền giấy phẳng, kẻ mảnh phía dưới. Dưới mốc `xl` các link nằm trong menu ba gạch (SiteMenu).
 * `lang`: trang có bản /en riêng thì truyền vào để link và chữ cố định một ngôn ngữ; bỏ trống = theo nút VI / EN.
 */
export function SiteHeader({ active, lang }: { active?: Section; lang?: SiteLang }) {
  const links: [string, keyof (typeof SITE_TEXT)["vi"], Section | null][] = [
    ["/templates", "templates", "mau-thiep"],
    ["/cards", "letters", "thu-tay"],
    ["/photobook", "photobook", "photobook"],
    ["/features", "features", "tinh-nang"],
    ["/vendors", "vendors", "dich-vu-cuoi"],
    ["/moments", "moments", "khoanh-khac"],
    ["/explore", "explore", "kham-pha"],
    ["/community", "community", "cong-dong"],
    ["/blog", "blog", "blog"],
    ["/about#bang-gia", "pricing", null],
  ];
  const to = (href: string) => hrefIn(lang ?? "vi", href);
  return (
    <header className="ui-header sticky top-0 z-40">
      <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-2 px-3.5 sm:gap-3 sm:px-5 lg:gap-8 lg:px-8 xl:gap-3 xl:px-5 2xl:max-w-[1440px] 2xl:gap-8 2xl:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          <AppBack />
          <Logo href={to("/")} />
        </div>
        <nav className="ui-nav hidden flex-1 items-center justify-center gap-[15px] whitespace-nowrap text-[13px] xl:flex 2xl:gap-7 2xl:text-[13.5px]">
          {/* Header máy tính không đủ chỗ cho mười mục: Photobook nhường, vẫn có ở /cards, menu tài khoản và chân trang */}
          {links.map(([href, label, key]) => (
            <Link key={href} href={to(href)} aria-current={key && key === active ? "page" : undefined} prefetch={false} className={key === "photobook" ? "hidden" : undefined}>
              <S k={label} lang={lang} />
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <SiteLangSwitch lang={lang} className="max-xl:hidden" />
          <HeaderAccount lang={lang} />
          {/* Bản app đã có thanh tab dưới đáy */}
          <SiteMenu
            className="web-only xl:hidden"
            lang={lang}
            links={links.map(([href, k, key]) => ({ href: to(href), label: { vi: SITE_TEXT.vi[k], en: SITE_TEXT.en[k] }, current: !!key && key === active }))}
          >
            <MenuAccount lang={lang} />
          </SiteMenu>
        </div>
      </div>
    </header>
  );
}

/** Phần mở đầu trang: tiêu đề phẳng và mô tả. `eyebrow` chỉ dùng khi là liên kết quay về trang cha */
export function PageIntro({
  eyebrow,
  title,
  children,
  align = "left",
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  align?: "center" | "left";
  className?: string;
}) {
  const center = align === "center";
  return (
    <div className={`ui-intro ${center ? "text-center" : ""} ${className}`}>
      {eyebrow && <p className="ui-eyebrow mb-3">{eyebrow}</p>}
      <h1 className={`${display.className} text-[2.4rem] font-normal leading-[1.1] text-stone-900 sm:text-5xl`}>{title}</h1>
      {children && <div className={`mt-5 max-w-2xl text-lg leading-relaxed text-stone-600 ${center ? "mx-auto" : ""}`}>{children}</div>}
    </div>
  );
}

const FOOTER_GROUPS: { title: L; links: [string, keyof (typeof SITE_TEXT)["vi"]][] }[] = [
  {
    title: { vi: "Thiệp và quà", en: "Cards and gifts" },
    links: [
      ["/templates", "templates"],
      ["/cards", "letters"],
      ["/photobook", "photobook"],
      ["/features", "features"],
      ["/about#bang-gia", "pricing"],
      [CREATE_HREF, "createFree"],
    ],
  },
  {
    title: { vi: "Khám phá", en: "Explore" },
    links: [
      ["/vendors", "vendors"],
      ["/moments", "moments"],
      ["/explore", "explore"],
      ["/community", "community"],
      ["/blog", "blog"],
    ],
  },
  {
    title: { vi: "Chính sách", en: "Policies" },
    links: [
      ["/terms", "termsShort"],
      ["/refund-policy", "refundShort"],
      ["/privacy", "privacyShort"],
    ],
  },
];

/** Chân trang chung: logo, ba nhóm liên kết. `lang` như SiteHeader */
export function SiteFooter({ lang }: { lang?: SiteLang }) {
  const to = (href: string) => (href === CREATE_HREF ? createHrefIn(lang ?? "vi") : hrefIn(lang ?? "vi", href));
  return (
    <footer className="site-footer relative mt-auto border-t border-stone-900/[0.07] bg-[#fffdf9] py-12 text-sm text-stone-600">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-9 px-5 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <Logo href={to("/")} />
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <SiteLangSwitch lang={lang} />
            <InstallLink className="font-semibold text-rose-600 transition hover:text-rose-700" />
          </div>
        </div>
        {FOOTER_GROUPS.map((g) => (
          <nav key={g.title.vi}>
            <p className="font-semibold text-stone-900">
              <TL t={g.title} lang={lang} />
            </p>
            <ul className="mt-2">
              {g.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={to(href)} prefetch={false} className="inline-block py-1.5 transition-colors duration-300 hover:text-stone-900">
                    <S k={label} lang={lang} />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

export { Logo, LogoMark, display, script };
