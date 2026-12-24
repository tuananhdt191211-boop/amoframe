/* eslint-disable @next/next/no-img-element -- ảnh hoa tĩnh đã nén sẵn trong public/hoa */
import { AppBack } from "@/components/app/AppBack";
import { CREATE_HREF } from "@/lib/auth-redirect";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { InstallLink } from "@/components/pwa/InstallApp";
import { display, script } from "@/app/landing-fonts";
import { HeaderAccount } from "@/components/HeaderAccount";
import { SITE_NAME } from "@/lib/site";
import { S, T } from "@/components/T";
import { SiteLangSwitch } from "./SiteLangSwitch";
import type { SITE_TEXT } from "@/lib/site-lang";

/**
 * Các mảnh giao diện dùng chung cho mọi trang không phải thiệp: logo, header, nền trang trí, phần mở đầu trang, footer.
 * Kiểu dáng nằm trong src/app/site.css (lớp ui-*), cùng bảng màu với trang chủ.
 */

export function HeartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

/**
 * Biểu tượng Amoframe: monogram chữ A nghiêng (Playfair Display Italic, đã đổi thành nét vẽ) trong hai vòng nhẫn cưới,
 * chấm tim trên đỉnh, màu vàng hồng. `light`: trên nền tối. Biểu tượng tab / app (src/app/icon.svg, public/app/*.png)
 * là cùng hình đặt trên nền mực tối, nét dày hơn để rõ ở cỡ nhỏ.
 */
export function LogoMark({ className, light = false }: { className?: string; light?: boolean }) {
  const id = light ? "amo-gold-l" : "amo-gold";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {light ? (
            <>
              <stop offset="0" stopColor="#f3d9c1" />
              <stop offset=".45" stopColor="#cf9d79" />
              <stop offset=".72" stopColor="#efcfb1" />
              <stop offset="1" stopColor="#b98260" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#d8a988" />
              <stop offset=".45" stopColor="#a8714f" />
              <stop offset=".72" stopColor="#cf9f7c" />
              <stop offset="1" stopColor="#8e5a3c" />
            </>
          )}
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${id})`}>
        <circle cx="32" cy="32" r="29" strokeWidth="1.6" />
        <circle cx="32" cy="32" r="25.4" strokeWidth=".7" />
      </g>
      <g fill={`url(#${id})`}>
        <path transform="translate(19.4 17.4) scale(.0406)" d="M167 551Q130 603 122.5 634Q115 665 134 678.5Q153 692 194 693L189 713Q161 711 131 710.5Q101 710 75 710Q50 710 33 710.5Q16 711 0 713L5 693Q19 690 34 680.5Q49 671 67 653Q85 635 105 606L536 0Q540 0 543.5 0Q547 0 551 0L591 629Q594 665 609.5 678.5Q625 692 640 693L636 713Q616 711 586 710.5Q556 710 527 710Q491 710 459 710.5Q427 711 407 713L411 693Q459 691 479 675.5Q499 660 497 609L470 115L477 113ZM247 425H539L531 445H229Z" />
        <path transform="translate(29.6 9.6) scale(1.04)" d="M2.3 4C.8 3 0 2.1 0 1.2 0 .5.5 0 1.2 0c.5 0 .9.3 1.1.7C2.5.3 2.9 0 3.4 0c.7 0 1.2.5 1.2 1.2 0 .9-.8 1.8-2.3 2.8z" />
      </g>
    </svg>
  );
}

export function Logo({ href = "/", light = false, size = "md" }: { href?: string; light?: boolean; size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    // Không prefetch trang chủ: prefetch kéo theo ảnh lớn, ảnh hoa và font của trang chủ vào mọi trang có logo
    <Link href={href} prefetch={false} aria-label={SITE_NAME} className="flex items-center gap-2.5 sm:gap-3">
      <LogoMark light={light} className={`ui-logo-mark shrink-0 ${lg ? "h-12 w-12" : "h-9 w-9 sm:h-10 sm:w-10"}`} />
      {/* Vạch mảnh ngăn biểu tượng và chữ (ẩn trên điện thoại cho gọn) */}
      <span aria-hidden className={`hidden w-px bg-gradient-to-b from-transparent to-transparent sm:block ${light ? "via-[#cf9d79]" : "via-[#c9a07f]"} ${lg ? "h-10" : "h-8"}`} />
      {/* light: trên nền tối (trang đăng nhập admin) */}
      <span aria-hidden className="leading-none">
        <span
          className={`${display.className} -mr-[0.3em] block whitespace-nowrap font-medium uppercase tracking-[0.24em] sm:tracking-[0.3em] ${lg ? "text-[1.45rem]" : "text-[0.95rem] sm:text-[1.2rem]"} ${
            light ? "bg-gradient-to-r from-[#f1d6bf] via-[#d8ab88] to-[#f1d6bf] bg-clip-text text-transparent" : "text-stone-900"
          }`}
        >
          {SITE_NAME}
        </span>
        <span className={`mt-1.5 block whitespace-nowrap text-[0.45rem] font-normal uppercase tracking-[0.36em] sm:text-[0.55rem] sm:tracking-[0.42em] ${light ? "text-[#a89a8f]" : "text-stone-400"}`}>
          Wedding · Studio
        </span>
      </span>
    </Link>
  );
}

type Section = "thu-tay" | "photobook" | "tinh-nang" | "mau-thiep" | "dich-vu-cuoi" | "khoanh-khac" | "kham-pha" | "cong-dong" | "blog";

/** Header các trang công khai: trong suốt ở đầu trang, mờ kính khi cuộn, có thanh tiến độ cuộn */
export function SiteHeader({ active }: { active?: Section }) {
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
  return (
    <header className="ui-header sticky top-0 z-40">
      <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-2 px-3.5 sm:gap-3 sm:px-5 lg:gap-8 lg:px-8 xl:gap-3 xl:px-5 2xl:max-w-[1440px] 2xl:gap-8 2xl:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          <AppBack />
          <Logo />
        </div>
        <nav className="ui-nav hidden flex-1 items-center justify-center gap-[15px] whitespace-nowrap text-[13px] xl:flex 2xl:gap-7 2xl:text-[13.5px]">
          {/* Header máy tính không đủ chỗ cho mười mục: Photobook nhường, vẫn có ở /cards, menu tài khoản và chân trang */}
          {links.map(([href, label, key]) => (
            <Link key={href} href={href} aria-current={key && key === active ? "page" : undefined} prefetch={false} className={key === "photobook" ? "hidden" : undefined}>
              <S k={label} />
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <SiteLangSwitch className="max-xl:hidden" />
          <HeaderAccount />
        </div>
      </div>
      {/* Điện thoại, máy tính bảng: menu thành một hàng cuộn ngang dưới logo, nút VI / EN đứng đầu */}
      <nav className="ui-nav flex items-center gap-6 overflow-x-auto border-t border-stone-900/[0.06] bg-[#faf7f3]/90 px-5 py-2.5 text-[13px] [scrollbar-width:none] xl:hidden">
        <SiteLangSwitch />
        {links.map(([href, label, key]) => (
          <Link key={href} href={href} aria-current={key && key === active ? "page" : undefined} prefetch={false} className="shrink-0">
            <S k={label} />
          </Link>
        ))}
      </nav>
      <span className="ui-progress" aria-hidden />
    </header>
  );
}

/** Cánh hoa rơi: vị trí cố định để HTML tĩnh giống nhau mỗi lần render */
const PETALS = [
  [6, 13, 14, 0, 40],
  [18, 10, 18, 4, -30],
  [31, 15, 16, 8, 60],
  [45, 9, 20, 2, -50],
  [58, 12, 15, 11, 30],
  [70, 11, 19, 6, -40],
  [82, 14, 17, 1, 50],
  [93, 10, 21, 9, -20],
].map(([x, s, t, d, dx]) => ({ "--x": `${x}%`, "--s": `${s}px`, "--t": `${t}s`, "--d": `-${d}s`, "--dx": `${dx}px` }) as CSSProperties);

/** Nền trang trí: các quầng màu trôi chậm, lưới chấm mờ, tùy chọn cánh hoa rơi */
export function Backdrop({ petals = false, fixed = false }: { petals?: boolean; fixed?: boolean }) {
  return (
    <div className="ui-backdrop" style={fixed ? { position: "fixed" } : undefined} aria-hidden>
      <span className="ui-blob left-[-8%] top-[-12%] h-[420px] w-[420px] bg-[#fda4af]" />
      <span className="ui-blob right-[-6%] top-[6%] h-[360px] w-[360px] bg-[#fed7aa]" style={{ animationDelay: "-6s" }} />
      <span className="ui-blob bottom-[-20%] left-[35%] h-[340px] w-[340px] bg-[#bae6fd]" style={{ animationDelay: "-12s" }} />
      <span className="ui-dots" />
      {petals && PETALS.map((style, i) => <span key={i} className="ui-petal" style={style} />)}
    </div>
  );
}

/** Hoa thật cắt nền (public/hoa) đặt trang trí, nở ra rồi đung đưa */
export function Flower({ name, className = "", delay = 0.3 }: { name: string; className?: string; delay?: number }) {
  return (
    <img
      src={`/hoa/${name}.webp`}
      alt=""
      aria-hidden
      loading="lazy"
      className={`ui-flower pointer-events-none absolute select-none ${className}`}
      style={{ "--d": `${delay}s` } as CSSProperties}
    />
  );
}

/** Phần mở đầu trang: dòng nhỏ, tiêu đề có chữ viết tay ánh kim, mô tả */
export function PageIntro({
  eyebrow,
  title,
  accent,
  children,
  align = "center",
  className = "",
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  accent?: ReactNode;
  children?: ReactNode;
  align?: "center" | "left";
  className?: string;
}) {
  const center = align === "center";
  return (
    <div className={`ui-intro ${center ? "text-center" : ""} ${className}`}>
      <p className="ui-in ui-eyebrow" style={{ "--d": "0.05s" } as CSSProperties}>
        {eyebrow}
      </p>
      <h1 className={`${display.className} ui-in mt-4 text-[2.4rem] font-semibold leading-[1.1] text-stone-900 sm:text-5xl`} style={{ "--d": "0.15s" } as CSSProperties}>
        {title}
        {accent && (
          <>
            {" "}
            <span className="relative inline-block">
              <span className={`${script.className} ui-shimmer px-1 text-[3.1rem] font-normal leading-[1.2] sm:text-[4.2rem]`}>{accent}</span>
              <svg viewBox="0 0 400 24" preserveAspectRatio="none" className="ui-underline absolute -bottom-1 left-0 h-4 w-full" aria-hidden>
                <path d="M4 16 C 90 4, 180 22, 260 10 S 370 6, 396 14" fill="none" stroke="#c29473" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </span>
          </>
        )}
      </h1>
      {children && (
        <div className={`ui-in mt-5 text-lg leading-relaxed text-stone-600 ${center ? "mx-auto max-w-2xl" : "max-w-2xl"}`} style={{ "--d": "0.3s" } as CSSProperties}>
          {children}
        </div>
      )}
    </div>
  );
}

const FOOTER_LINKS: [string, keyof (typeof SITE_TEXT)["vi"]][] = [
  ["/templates", "templates"],
  ["/cards", "letters"],
  ["/photobook", "photobook"],
  ["/features", "features"],
  ["/vendors", "vendors"],
  ["/moments", "moments"],
  ["/explore", "explore"],
  ["/community", "community"],
  ["/blog", "blog"],
  ["/about#bang-gia", "pricing"],
  [CREATE_HREF, "createFree"],
  ["/terms", "termsShort"],
  ["/refund-policy", "refundShort"],
  ["/privacy", "privacyShort"],
];

/** Chân trang sáng: đường kẻ hồng mảnh, logo, liên kết, dòng ký tên */
export function SiteFooter() {
  return (
    <footer className="site-footer relative mt-auto border-t border-stone-900/[0.07] bg-white/70 py-12 text-sm text-stone-500 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 md:flex-row">
        <Logo />
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          {FOOTER_LINKS.map(([href, label]) => (
            <Link key={href} href={href} prefetch={false} className="transition-colors duration-300 hover:text-stone-900">
              <S k={label} />
            </Link>
          ))}
          <InstallLink className="font-semibold text-rose-600 transition hover:text-rose-700" />
        </nav>
        <SiteLangSwitch />
        <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <T vi="Làm với" en="Made with" /> <HeartIcon className="ui-heartbeat h-3.5 w-3.5 text-rose-500" /> <T vi="cho những ngày vui" en="for happy days" />
        </p>
      </div>
    </footer>
  );
}

export { display, script };
