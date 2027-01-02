"use client";

import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { SITE_LANG_COOKIE, hasEnglish, switchHref, type SiteLang } from "@/lib/site-lang";
import { useSiteLang } from "@/components/useSiteLang";

/** Đổi ngôn ngữ ngay trên trang hiện tại: <T> đổi theo <html data-lang>, cookie nhớ cho các trang sau */
export function applySiteLang(to: SiteLang) {
  document.cookie = `${SITE_LANG_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.setAttribute("data-lang", to);
  document.documentElement.lang = to;
}

/**
 * Nút VI / EN của website. Trang có bản /en riêng (trang chủ, mẫu thiệp, đăng nhập…) thì mở bản kia, giữ ?query và #hash;
 * mọi trang khác đổi chữ ngay tại chỗ (không tải lại). `lang`: ngôn ngữ cố định của trang /en; bỏ trống = theo nút.
 */
export function SiteLangSwitch({ lang: fixed, className = "" }: { lang?: SiteLang; className?: string }) {
  // A signed-in visit to / renders /home on the server. Both use the live language switch.
  const pathname = usePathname();
  const path = pathname === "/" && !fixed ? "/home" : pathname;
  const router = useRouter();
  const live = useSiteLang();
  const lang = fixed ?? live;
  const twin = path === "/en" || path.startsWith("/en/") || hasEnglish(path);
  const go = (to: SiteLang) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    applySiteLang(to);
    if (to === lang) return;
    if (twin) window.location.assign(switchHref(path, to) + window.location.search + window.location.hash);
    // Trang động (khu quản lý…) đọc ngôn ngữ trên server: tải lại phần dữ liệu, chữ <T> đã đổi ngay
    else router.refresh();
  };
  const item = (to: SiteLang, label: string, title: string) => (
    <a
      href={twin ? switchHref(path, to) : "#"}
      hrefLang={to}
      lang={to}
      title={title}
      onClick={go(to)}
      aria-current={to === lang ? "true" : undefined}
      className={`rounded-md px-2.5 py-1 transition-colors duration-300 ${to === lang ? "bg-stone-900 text-white" : "text-stone-400 hover:text-stone-900"}`}
    >
      {label}
    </a>
  );
  return (
    <span role="group" aria-label="Language / Ngôn ngữ" className={`inline-flex shrink-0 rounded-lg border border-stone-900/10 bg-white/70 p-0.5 text-[10.5px] font-medium tracking-[0.12em] ${className}`}>
      {item("vi", "VI", "Tiếng Việt")}
      {item("en", "EN", "English")}
    </span>
  );
}
