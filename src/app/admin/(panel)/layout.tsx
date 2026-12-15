import type { Metadata } from "next";
import Link from "next/link";
import { adminLogout } from "@/app/actions/auth";
import { requirePanelUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { orderCutoff } from "@/lib/payments";
import { SITE_NAME } from "@/lib/site";
import { AdminNav } from "./AdminNav";
import { Icon } from "@/components/MenuIcon";

export const instant = false;
export const metadata: Metadata = { title: { default: "Quản trị", template: "%s · Quản trị" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requirePanelUser();
  const [pending, reports, orders, blog, community, vendors] = await Promise.all([
    db.photo.count({ where: { shareStatus: "PENDING" } }),
    db.photoReport.count({ where: { resolvedAt: null } }),
    // Đơn chờ trong 3 ngày gần đây: khách có thể đã chuyển khoản mà webhook chưa nhận ra
    db.order.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
    db.blogPost.count({ where: { status: "PENDING" } }),
    // Bài cộng đồng có báo cáo chưa xử lý
    db.feedPost.count({ where: { reports: { some: { resolvedAt: null } } } }),
    // Trang nhà cung cấp chờ duyệt + yêu cầu nhận trang chờ xác minh
    Promise.all([db.vendor.count({ where: { status: "PENDING" } }), db.vendorClaim.count({ where: { status: "PENDING" } })]).then(([a, b]) => a + b),
  ]);

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-stone-100 md:flex-row">
      <aside className="shrink-0 bg-stone-950 text-stone-300 md:w-60">
        <div className="flex items-center justify-between px-5 py-4 md:block">
          <Link href="/admin" className="block text-lg font-bold text-white">
            {SITE_NAME} <span className="text-xs font-normal text-stone-400">{admin.role === "STAFF" ? "Staff" : "Admin"}</span>
          </Link>
          <p className="truncate text-xs text-stone-500 md:mt-1">{admin.email}</p>
        </div>
        <AdminNav role={admin.role} permissions={admin.permissions} moderation={pending + reports} orders={orders} blog={blog} community={community} vendors={vendors} />
        <div className="flex gap-5 overflow-x-auto whitespace-nowrap border-t border-stone-800 px-5 py-3 text-sm md:block md:space-y-2 md:py-4">
          <Link href="/" className="block hover:text-white">
            ↗ Xem trang chủ
          </Link>
          <Link href="/quan-ly" className="block hover:text-white">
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
