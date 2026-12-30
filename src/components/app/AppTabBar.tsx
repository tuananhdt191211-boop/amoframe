"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/MenuIcon";
import { T, TL, type L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

/**
 * Thanh tab dưới đáy của bản app (chỉ hiện khi <html data-app>, CSS .app-only trong app-shell.css).
 * Web máy tính / trình duyệt điện thoại không thấy thanh này. Ẩn ở các màn cần tập trung (soạn thiệp,
 * thiệp khách mời, đăng nhập, quản trị).
 */
const HIDE = /^\/(invite|letter|book|cards\/write|photobook\/make|slideshow|contract|appointment|preview|admin|login|signup|forgot-password|reset-password|offline|restaurant|farm|pond)(\/|$)|^\/templates\/[^/]+|^\/dashboard\/(new|(?!studio|blog|vendors|account|me|cards$|photobook$)[^/]+)(\/|$)/;

type Tab = { href: string; label: L; icon: ReactNode; match: (p: string) => boolean };

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const TABS: Tab[] = [
  {
    href: "/",
    label: { vi: "Trang chủ", en: "Home" },
    icon: svg(<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />),
    // "/" của người đã đăng nhập là /home (proxy rewrite), usePathname có thể trả về đường dẫn đã đổi
    match: (p) => p === "/" || p === "/home",
  },
  {
    href: "/explore",
    label: { vi: "Khám phá", en: "Explore" },
    icon: svg(
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" />
      </>,
    ),
    match: (p) => /^\/(explore|studio|vendors|moments|templates|cards)(\/|$)/.test(p),
  },
  {
    href: "/community",
    label: { vi: "Cộng đồng", en: "Community" },
    icon: svg(
      <>
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" />
        <circle cx="17" cy="9" r="2.4" />
        <path d="M16 14.3c2.3.2 3.9 1.7 4.5 4.2" />
      </>,
    ),
    match: (p) => /^\/(community|blog)(\/|$)/.test(p),
  },
  {
    href: "/dashboard/me",
    label: { vi: "Tôi", en: "Me" },
    icon: svg(
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6" />
      </>,
    ),
    // Mọi trang cá nhân: Thiệp của tôi, Studio, lịch, blog, dịch vụ, tài khoản
    match: (p) => /^\/dashboard(\/|$)/.test(p),
  },
];

// Album Studio và lịch hẹn của thợ nằm ở app Amoframe Studio (nút Tạo này chỉ có trong app Thiệp, web không có)
const CREATE: { href: string; icon: IconName; label: L; note: L }[] = [
  { href: "/dashboard/new", icon: "invite", label: { vi: "Tạo thiệp cưới", en: "Create an invitation" }, note: { vi: "Chọn mẫu, điền thông tin, gửi khách", en: "Pick a template, fill in, send to guests" } },
  { href: "/cards", icon: "heart", label: { vi: "Viết thiệp thư tay", en: "Write a letter card" }, note: { vi: "Tỏ tình, sinh nhật, Giáng Sinh, Tết…", en: "Love, birthday, Christmas, New Year…" } },
  { href: "/photobook", icon: "book", label: { vi: "Làm photobook", en: "Make a photobook" }, note: { vi: "Sách ảnh lật trang của hai bạn", en: "A flip-through book of your photos" } },
  { href: "/community", icon: "image", label: { vi: "Đăng lên Cộng đồng", en: "Post to Community" }, note: { vi: "Khoe tác phẩm hoặc hỏi đáp", en: "Show your work or ask a question" } },
  { href: "/dashboard/blog/new", icon: "pen", label: { vi: "Viết bài blog", en: "Write a blog post" }, note: { vi: "Chia sẻ kinh nghiệm cưới", en: "Share wedding tips" } },
];

/** Phải nằm trong <Link>: sáng lên khi trang của tab đang tải (trang cần dữ liệu riêng, như Tôi). */
function TabPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="app-tab-pending" aria-hidden /> : null;
}

export function AppTabBar() {
  const path = usePathname();
  const [sheet, setSheet] = useState(false);
  const tr = useTr();
  // Tab vừa chạm sáng lên ngay, không đợi trang mới tải xong (cảm giác "ấn không ăn").
  // Gắn với trang đang đứng: khi đường dẫn đổi, giá trị này tự hết hiệu lực.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  if (HIDE.test(path)) return null;

  const pending = tapped?.from === path ? tapped.href : null;
  const tab = (t: Tab) => (
    <Link
      key={t.href}
      href={t.href}
      onClick={() => setTapped({ href: t.href, from: path })}
      aria-current={(pending ? pending === t.href : t.match(path)) ? "page" : undefined}
      className="app-tab"
    >
      <TabPending />
      <span className="app-tab-ico">{t.icon}</span>
      <TL t={t.label} />
    </Link>
  );

  return (
    <div className="app-only" data-tabbar>
      {/* Chừa chỗ cuối trang để nội dung không bị thanh tab che */}
      <div style={{ height: "var(--tabbar)" }} aria-hidden />
      <nav className="app-tabbar" aria-label={tr("Thanh tab ứng dụng", "App tabs")}>
        <div className="mx-auto flex h-[62px] max-w-lg items-stretch">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <button type="button" onClick={() => setSheet(true)} className="app-tab" aria-label={tr("Tạo mới", "Create")} aria-expanded={sheet}>
            <span className="app-plus">
              <svg viewBox="0 0 24 24" className="!h-6 !w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </button>
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
      {sheet &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-end bg-stone-900/45 backdrop-blur-[2px] [animation:app-fade-in_.2s_ease-out]" onClick={() => setSheet(false)} role="dialog" aria-modal="true" aria-label={tr("Tạo mới", "Create")}>
            <div
              className="w-full rounded-t-3xl bg-white px-4 pt-3 shadow-2xl [animation:app-sheet-in_.28s_cubic-bezier(.2,.9,.3,1)]"
              style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-stone-300" aria-hidden />
              <p className="px-2 pb-2 text-base font-bold text-stone-900"><T vi="Tạo mới" en="Create" /></p>
              {CREATE.map((c, i) => (
                <Link
                  key={c.href + c.label.vi}
                  href={c.href}
                  onClick={() => setSheet(false)}
                  className="app-sheet-item flex items-center gap-3 rounded-2xl px-2 py-2.5 active:bg-stone-100"
                  style={{ "--i": i } as CSSProperties}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50 text-xl ring-1 ring-rose-100" aria-hidden>
                    <Icon name={c.icon} />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block font-semibold text-stone-900"><TL t={c.label} /></span>
                    <span className="block truncate text-xs text-stone-500"><TL t={c.note} /></span>
                  </span>
                </Link>
              ))}
              <button type="button" onClick={() => setSheet(false)} className="mt-2 w-full rounded-2xl bg-stone-100 py-3 font-semibold text-stone-700 active:bg-stone-200">
                <T vi="Đóng" en="Close" />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
