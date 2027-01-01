import Link from "next/link";
import { playfair } from "@/app/landing-fonts";
import { SITE_NAME } from "@/lib/site";

/* Logo dùng được ở cả server lẫn client (trang lỗi). Các trang khác nhập qua Brand.tsx */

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
          className={`${playfair.className} -mr-[0.3em] block whitespace-nowrap font-medium uppercase tracking-[0.24em] sm:tracking-[0.3em] ${lg ? "text-[1.45rem]" : "text-[0.95rem] sm:text-[1.2rem]"} ${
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
