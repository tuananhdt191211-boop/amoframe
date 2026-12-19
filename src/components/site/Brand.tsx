/* eslint-disable @next/next/no-img-element -- ảnh hoa tĩnh đã nén sẵn trong public/hoa */
import { AppBack } from "@/components/app/AppBack";
import { CREATE_HREF } from "@/lib/auth-redirect";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { InstallLink } from "@/components/pwa/InstallApp";
import { display, script } from "@/app/landing-fonts";
import { HeaderAccount } from "@/components/HeaderAccount";
import { LOGO_PARTS, SITE_NAME } from "@/lib/site";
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
 * Biểu tượng Amoframe: khung ngắm máy ảnh (ảnh, tác phẩm) ôm trái tim (tình yêu, đám cưới).
 * Giữ giống src/app/icon.svg (biểu tượng tab).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="amo-mark-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fb7185" />
          <stop offset=".5" stopColor="#f43f5e" />
          <stop offset="1" stopColor="#fb923c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#amo-mark-g)" />
      <path
        d="M13 24v-5a6 6 0 0 1 6-6h5M40 13h5a6 6 0 0 1 6 6v5M51 40v5a6 6 0 0 1-6 6h-5M24 51h-5a6 6 0 0 1-6-6v-5"
        fill="none"
        stroke="#fff"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        fill="#fff"
        d="M32 44.5s-12-7.3-12-15.4c0-4.1 3-7.1 6.7-7.1 2.4 0 4.3 1.2 5.3 3.1 1-1.9 2.9-3.1 5.3-3.1 3.7 0 6.7 3 6.7 7.1 0 8.1-12 15.4-12 15.4z"
      />
    </svg>
  );
}

export function Logo({ href = "/", light = false, size = "md" }: { href?: string; light?: boolean; size?: "md" | "lg" }) {
  return (
    // Không prefetch trang chủ: prefetch kéo theo ảnh lớn, ảnh hoa và font của trang chủ vào mọi trang có logo
    <Link href={href} prefetch={false} aria-label={SITE_NAME} className="flex items-center gap-2.5">
      <LogoMark className={`ui-logo-mark shrink-0 drop-shadow-[0_4px_10px_rgba(244,63,94,0.3)] ${size === "lg" ? "h-11 w-11" : "h-9 w-9"}`} />
      {/* light: trên nền tối (trang đăng nhập admin) */}
      <span
        aria-hidden
        className={`whitespace-nowrap leading-none tracking-[-0.02em] ${size === "lg" ? "text-[2.1rem]" : "text-[1.55rem] sm:text-[1.7rem]"}`}
      >
        <span
          className={`${display.className} bg-gradient-to-r bg-clip-text pr-[0.1em] font-semibold italic text-transparent ${
            light ? "from-rose-300 to-orange-300" : "from-[#f43f5e] to-[#fb923c]"
          }`}
        >
          {LOGO_PARTS[0]}
        </span>
        <span className={`font-bold ${light ? "text-[#f6ece4]" : "text-stone-900"}`}>{LOGO_PARTS[1]}</span>
      </span>
    </Link>
  );
}

type Section = "mau-thiep" | "dich-vu-cuoi" | "khoanh-khac" | "kham-pha" | "cong-dong" | "blog";

/** Header các trang công khai: trong suốt ở đầu trang, mờ kính khi cuộn, có thanh tiến độ cuộn */
export function SiteHeader({ active }: { active?: Section }) {
  const links: [string, keyof (typeof SITE_TEXT)["vi"], Section | null][] = [
    ["/templates", "templates", "mau-thiep"],
    ["/vendors", "vendors", "dich-vu-cuoi"],
    ["/moments", "moments", "khoanh-khac"],
    ["/explore", "explore", "kham-pha"],
    ["/community", "community", "cong-dong"],
    ["/blog", "blog", "blog"],
    ["/about#bang-gia", "pricing", null],
  ];
  return (
    <header className="ui-header sticky top-0 z-40">
      <div className="mx-auto flex h-[64px] w-full max-w-6xl items-center justify-between gap-4 px-5">
        <div className="flex min-w-0 items-center gap-1">
          <AppBack />
          <Logo />
        </div>
        <nav className="ui-nav hidden items-center gap-5 whitespace-nowrap text-sm font-semibold xl:flex 2xl:gap-7">
          {links.map(([href, label, key]) => (
            <Link key={href} href={href} aria-current={key && key === active ? "page" : undefined} prefetch={false}>
              <S k={label} />
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <SiteLangSwitch className="max-xl:hidden" />
          <HeaderAccount />
        </div>
      </div>
      {/* Điện thoại, máy tính bảng: menu thành một hàng cuộn ngang dưới logo, nút VI / EN đứng đầu */}
      <nav className="ui-nav flex items-center gap-6 overflow-x-auto border-t border-stone-200/70 bg-white/85 px-5 py-2.5 text-[13px] font-semibold [scrollbar-width:none] xl:hidden">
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
                <path d="M4 16 C 90 4, 180 22, 260 10 S 370 6, 396 14" fill="none" stroke="#fb923c" strokeWidth="2.5" strokeLinecap="round" />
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
  ["/vendors", "vendors"],
  ["/moments", "moments"],
  ["/explore", "explore"],
  ["/community", "community"],
  ["/blog", "blog"],
  ["/about#bang-gia", "pricing"],
  [CREATE_HREF, "createFree"],
  ["/privacy", "privacyShort"],
];

/** Chân trang sáng: đường kẻ hồng mảnh, logo, liên kết, dòng ký tên */
export function SiteFooter() {
  return (
    <footer className="site-footer relative mt-auto border-t border-stone-200/80 bg-white/80 py-12 text-sm text-stone-500 backdrop-blur">
      <span className="absolute inset-x-0 top-0 mx-auto h-px max-w-md bg-gradient-to-r from-transparent via-[#fb7185] to-transparent" aria-hidden />
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-5 md:flex-row">
        <Logo />
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          {FOOTER_LINKS.map(([href, label]) => (
            <Link key={href} href={href} prefetch={false} className="transition hover:text-rose-600">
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
