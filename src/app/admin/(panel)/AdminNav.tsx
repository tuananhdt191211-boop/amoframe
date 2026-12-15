"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/MenuIcon";
import { type AdminPermission, hasPermission } from "@/lib/permissions";

const ITEMS: readonly { href: string; label: string; icon: IconName; perm?: AdminPermission }[] = [
  { href: "/admin", label: "Tổng quan", icon: "chart" },
  { href: "/admin/nguoi-dung", label: "Người dùng", icon: "user", perm: "user:read" },
  { href: "/admin/thiep", label: "Thiệp cưới", icon: "invite", perm: "wedding:read" },
  { href: "/admin/don-hang", label: "Đơn hàng", icon: "card", perm: "order:read" },
  { href: "/admin/kiem-duyet", label: "Kiểm duyệt ảnh", icon: "shield", perm: "media:moderate" },
  { href: "/admin/blog", label: "Duyệt blog", icon: "edit", perm: "blog:moderate" },
  { href: "/admin/cong-dong", label: "Cộng đồng", icon: "image", perm: "community:moderate" },
  { href: "/admin/dich-vu", label: "Studio cưới", icon: "store", perm: "vendor:moderate" },
  { href: "/admin/nhac", label: "Kho nhạc", icon: "music", perm: "music:manage" },
  { href: "/admin/do-trang-tri", label: "Đồ trang trí", icon: "image", perm: "decor:manage" },
  { href: "/admin/cai-dat", label: "Cài đặt", icon: "settings", perm: "settings:manage" },
];

export function AdminNav({
  role,
  permissions,
  moderation,
  orders,
  blog,
  community,
  vendors,
}: {
  role: "USER" | "STAFF" | "ADMIN";
  permissions: string[];
  moderation: number;
  orders: number;
  blog: number;
  community: number;
  vendors: number;
}) {
  const path = usePathname();
  const visible = ITEMS.filter((item) => !item.perm || hasPermission({ id: "", role, permissions }, item.perm));

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-1 md:pb-6">
      {visible.map((item) => {
        const active = item.href === "/admin" ? path === "/admin" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
              active ? "bg-stone-800 font-semibold text-white" : "hover:bg-stone-900 hover:text-white"
            }`}
          >
            <Icon name={item.icon} />
            {item.label}
            {item.href === "/admin/kiem-duyet" && moderation > 0 && (
              <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white">{moderation}</span>
            )}
            {item.href === "/admin/blog" && blog > 0 && (
              <span className="ml-auto rounded-full bg-sky-500 px-1.5 text-xs font-bold text-white">{blog}</span>
            )}
            {item.href === "/admin/cong-dong" && community > 0 && (
              <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white">{community}</span>
            )}
            {item.href === "/admin/dich-vu" && vendors > 0 && (
              <span className="ml-auto rounded-full bg-sky-500 px-1.5 text-xs font-bold text-white">{vendors}</span>
            )}
            {item.href === "/admin/don-hang" && orders > 0 && (
              <span className="ml-auto rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white">{orders}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
