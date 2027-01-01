"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TL, type L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import { SiteMenu } from "@/components/site/SiteMenu";

/**
 * Menu chính khi đã đăng nhập: "Thiệp của tôi" + các trang công khai của web.
 * Chức năng cá nhân (Studio, blog, dịch vụ, tài khoản…) nằm trong menu ảnh đại diện (AccountMenu).
 */
const ITEMS: { href: string; label: L; match: (p: string) => boolean; /** Chỉ hiện ở menu điện thoại: header máy tính hết chỗ, đã có trong menu tài khoản */ mobileOnly?: boolean }[] = [
  { href: "/dashboard", label: { vi: "Thiệp của tôi", en: "My invitations" }, match: (p) => p === "/dashboard" || /^\/dashboard\/(?!studio|blog|vendors|account|budget|plan|cards|photobook)/.test(p) },
  { href: "/templates", label: { vi: "Mẫu thiệp", en: "Templates" }, match: (p) => p.startsWith("/templates") },
  { href: "/cards", label: { vi: "Thiệp thư tay", en: "Letters" }, match: (p) => p.startsWith("/cards") || p.startsWith("/dashboard/cards") },
  { href: "/photobook", label: { vi: "Photobook", en: "Photobook" }, match: (p) => p.startsWith("/photobook") || p.startsWith("/dashboard/photobook"), mobileOnly: true },
  { href: "/vendors", label: { vi: "Studio cưới", en: "Wedding studios" }, match: (p) => p.startsWith("/vendors") },
  { href: "/explore", label: { vi: "Khám phá", en: "Explore" }, match: (p) => p.startsWith("/explore") || p.startsWith("/studio/") },
  { href: "/community", label: { vi: "Cộng đồng", en: "Community" }, match: (p) => p.startsWith("/community") },
  { href: "/blog", label: { vi: "Blog", en: "Blog" }, match: (p) => p.startsWith("/blog") },
  { href: "/moments", label: { vi: "Khoảnh khắc", en: "Moments" }, match: (p) => p.startsWith("/moments") },
];

/** Menu trong header (màn rộng) */
export function DashNav() {
  const path = usePathname();
  const tr = useTr();
  return (
    <nav aria-label={tr("Menu chính", "Main menu")} className="ui-nav hidden items-center gap-3.5 text-[13px] font-semibold text-stone-500 lg:flex xl:gap-6 xl:text-sm">
      {ITEMS.filter((item) => !item.mobileOnly).map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.match(path) ? "page" : undefined} className="shrink-0 whitespace-nowrap hover:text-stone-900">
          <TL t={item.label} />
        </Link>
      ))}
    </nav>
  );
}

/** Menu ba gạch (điện thoại, máy tính bảng) */
export function DashMenu() {
  const path = usePathname();
  return <SiteMenu className="web-only lg:hidden" links={ITEMS.map((i) => ({ href: i.href, label: i.label, current: i.match(path) }))} />;
}
