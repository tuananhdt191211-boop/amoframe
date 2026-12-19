"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { logout } from "@/app/actions/auth";
import { UserAvatar } from "@/components/UserAvatar";
import { InstallApp } from "@/components/pwa/InstallApp";
import { MenuIcon, type MenuIconName } from "@/components/MenuIcon";

import { T, TL, type L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import { menuGroups as groups, type MenuItem as Item, type MenuUser } from "./menu-items";

export type { MenuUser };

/**
 * Menu tài khoản kiểu Facebook: bấm ảnh đại diện mở bảng chức năng cá nhân.
 * Đóng khi bấm ra ngoài, nhấn Esc hoặc chuyển trang.
 */
export function AccountMenu({ user }: { user: MenuUser }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [seenPath, setSeenPath] = useState(path);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const tr = useTr();

  // Chuyển trang thì đóng menu
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const all = groups(user);
  const isActive = (it: Item) => (it.match ? it.match(path) : path === it.href || path.startsWith(`${it.href}/`));
  const inMenu = all.some((g) => g.items.some(isActive)) || path.startsWith("/dashboard/account");

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={tr("Menu tài khoản", "Account menu")}
        className={`group flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 outline-none transition hover:bg-stone-900/5 focus-visible:ring-2 focus-visible:ring-rose-300 ${open ? "bg-stone-900/5" : ""}`}
      >
        <UserAvatar url={user.avatarUrl} name={user.name} size={36} className={`ring-1 ring-offset-2 ring-offset-[#faf7f3] transition-shadow ${inMenu || open ? "ring-stone-900" : "ring-stone-900/10"}`} />
        <svg viewBox="0 0 20 20" className={`h-4 w-4 text-stone-500 transition ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          id={id}
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(20.5rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-2xl bg-white text-left shadow-[0_24px_60px_-20px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.07] [animation:am-in_.18s_ease-out]"
        >
          <div className="max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain p-1.5">
            {/* Hồ sơ: bấm để vào trang tài khoản */}
            <Link href="/dashboard/account" className="group/p flex items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-stone-50">
              <UserAvatar url={user.avatarUrl} name={user.name} size={44} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[15px] font-semibold text-stone-900">{user.name}</span>
                <span className="mt-0.5 block truncate text-[13px] text-stone-500">{user.email}</span>
              </span>
              <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-stone-300 transition group-hover/p:translate-x-0.5 group-hover/p:text-stone-500" aria-hidden>
                <path d="M8 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>

            {user.isAdmin && (
              <Row href="/admin" icon="shield" label={{ vi: "Trang quản trị", en: "Admin panel" }} badge="Admin" />
            )}

            {all.map((g) => (
              <div key={g.title.vi} className="mt-1.5 border-t border-stone-100 pt-1.5">
                <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-stone-400"><TL t={g.title} /></p>
                {g.items.map((it) => (
                  <Row key={it.href} href={it.href} icon={it.icon} label={it.label} note={it.note} active={isActive(it)} />
                ))}
              </div>
            ))}

            <div className="mt-1.5 border-t border-stone-100 pt-1.5">
              <InstallApp
                render={(install, label) => (
                  <button type="button" onClick={install} className={ROW}>
                    <MenuIcon name="install" className={ICON} />
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[14px] font-medium text-stone-800">{label}</span>
                      <span className="mt-0.5 block truncate text-xs text-stone-500"><T vi="Miễn phí, mở nhanh từ màn hình chính" en="Free, opens fast from your home screen" /></span>
                    </span>
                  </button>
                )}
              />
              <form action={logout}>
                <button className={`${ROW} group/out hover:!bg-rose-50`}>
                  <MenuIcon name="logout" className={`${ICON} group-hover/out:text-rose-600`} />
                  <span className="text-[14px] font-medium text-stone-800 group-hover/out:text-rose-700"><T vi="Đăng xuất" en="Log out" /></span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ROW = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-stone-100/80";
const ICON = "h-[19px] w-[19px] shrink-0 text-stone-500 transition";

function Row({ href, icon, label, note, active = false, badge }: { href: string; icon: MenuIconName; label: L; note?: L; active?: boolean; badge?: string }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={`${ROW} ${active ? "!bg-rose-50" : ""}`}>
      <MenuIcon name={icon} className={`${ICON} ${active ? "!text-rose-600" : ""}`} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className={`block text-[14px] font-medium ${active ? "text-rose-700" : "text-stone-800"}`}><TL t={label} /></span>
        {note && <span className="mt-0.5 block truncate text-xs text-stone-500"><TL t={note} /></span>}
      </span>
      {badge && <span className="rounded-full bg-stone-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">{badge}</span>}
    </Link>
  );
}
