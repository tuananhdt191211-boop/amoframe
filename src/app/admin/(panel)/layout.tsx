import type { Metadata } from "next";
import Link from "next/link";
import { adminLogout } from "@/app/actions/auth";
import { queueCounts } from "@/lib/admin-queues";
import { requirePanelUser } from "@/lib/dal";
import { SITE_NAME } from "@/lib/site";
import { AdminNav } from "./AdminNav";
import { navFor } from "./nav";
import { QuickSearch } from "./QuickSearch";
import { Icon } from "@/components/MenuIcon";

export const instant = false;
export const metadata: Metadata = { title: { default: "Quản trị", template: "%s · Quản trị" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requirePanelUser();
  const counts = await queueCounts(admin);
  const groups = navFor(admin);
  const pages = groups.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, group: g.label })));

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-stone-100 md:flex-row">
      <aside className="shrink-0 bg-stone-950 text-stone-300 md:sticky md:top-0 md:h-screen md:w-60 md:overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 md:block">
          <Link href="/admin" className="block text-lg font-bold text-white">
            {SITE_NAME} <span className="text-xs font-normal text-stone-400">{admin.role === "STAFF" ? "Nhân viên" : "Admin"}</span>
          </Link>
          <p className="truncate text-xs text-stone-500 md:mt-1">{admin.email}</p>
        </div>
        <QuickSearch pages={pages} />
        <AdminNav groups={groups} counts={counts} />
        <div className="flex gap-5 overflow-x-auto whitespace-nowrap border-t border-stone-800 px-5 py-3 text-sm md:block md:space-y-2 md:py-4">
          <Link href="/" className="block hover:text-white">
            <Icon name="external" /> Xem trang chủ
          </Link>
          <Link href="/dashboard" className="block hover:text-white">
            <Icon name="invite" /> Thiệp của tôi
          </Link>
          <form action={adminLogout}>
            <button className="hover:text-white">Đăng xuất</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
