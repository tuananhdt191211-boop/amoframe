"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { TL, type L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import type { SiteLang } from "@/lib/site-lang";
import { SiteLangSwitch } from "./SiteLangSwitch";

export type MenuLink = { href: string; label: L; current?: boolean };

/**
 * Menu của điện thoại và máy tính bảng, dùng chung cho mọi header (trang công khai, trang chủ, khu quản lý):
 * nút ba gạch mở tấm menu bên phải, có nút VI / EN, các link và phần tài khoản (`children`).
 * `lang`: trang đã cố định một ngôn ngữ (trang chủ, mẫu thiệp); bỏ trống = theo nút VI / EN.
 */
export function SiteMenu({ links, lang, className = "", children }: { links: MenuLink[]; lang?: SiteLang; className?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const live = useTr();
  const tr = (vi: string, en: string) => (lang ? (lang === "en" ? en : vi) : live(vi, en));
  const close = () => ref.current?.close();
  return (
    <div className={className}>
      <button type="button" className="site-menu-btn" aria-label={tr("Mở menu", "Open menu")} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M2 6h20M2 12h20M2 18h14" />
        </svg>
      </button>
      {/* Bấm vào link bất kỳ hoặc vùng tối bên ngoài thì đóng */}
      <dialog ref={ref} className="site-menu" aria-label="Menu" onClick={(e) => (e.target === ref.current || (e.target as Element).closest("a:not([hreflang])")) && close()}>
        <div className="flex min-h-full flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <SiteLangSwitch lang={lang} />
            <button className="site-menu-btn text-3xl" type="button" aria-label={tr("Đóng menu", "Close menu")} onClick={close}>
              ×
            </button>
          </div>
          <nav aria-label={tr("Menu chính", "Main menu")}>
            {links.map((l) => (
              <Link href={l.href} key={l.href} prefetch={false} aria-current={l.current ? "page" : undefined}>
                <TL t={l.label} lang={lang} />
              </Link>
            ))}
          </nav>
          {children && <div className="mt-6 grid gap-2.5">{children}</div>}
        </div>
      </dialog>
    </div>
  );
}
