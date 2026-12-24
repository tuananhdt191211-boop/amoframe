import type { IconName } from "@/components/MenuIcon";
import type { QueueKey } from "@/lib/admin-queues";
import { type AdminPermission, type AuthUserLike, hasPermission } from "@/lib/permissions";

/**
 * Menu khu quản trị, chia theo nhóm. Mục không có `perm` thì mọi người vào được khu quản trị đều thấy
 * (trang đó tự lọc nội dung theo quyền). `queues` = các hàng chờ cộng vào số đỏ cạnh mục.
 * Trang mới: thêm vào đúng nhóm ở đây và gọi requirePermission(perm) trong trang.
 */
export type AdminNavItem = {
  href: string;
  label: string;
  icon: IconName;
  perm?: AdminPermission;
  /** Hiện khi có ít nhất một trong các quyền này (trang tự lọc phần còn lại) */
  anyPerm?: readonly AdminPermission[];
  queues?: readonly QueueKey[];
};
export type AdminNavGroup = { label: string; items: readonly AdminNavItem[] };

export const ADMIN_NAV: readonly AdminNavGroup[] = [
  {
    label: "Việc hôm nay",
    items: [
      { href: "/admin", label: "Tổng quan", icon: "chart" },
      { href: "/admin/inbox", label: "Cần xử lý", icon: "inbox", queues: ["photos", "orders", "studioOrders", "studioPlanOrders", "letterOrders", "payouts", "blog", "community", "vendors"] },
    ],
  },
  {
    label: "Kinh doanh",
    items: [
      { href: "/admin/orders", label: "Đơn hàng", icon: "card", perm: "order:read", queues: ["orders", "studioOrders", "studioPlanOrders", "letterOrders"] },
      { href: "/admin/pricing", label: "Giá gói", icon: "tag", perm: "settings:manage" },
      { href: "/admin/revenue", label: "Doanh thu", icon: "trend", perm: "report:read" },
      { href: "/admin/analytics", label: "Truy cập", icon: "chart", perm: "report:read" },
    ],
  },
  {
    label: "Khách hàng",
    items: [
      { href: "/admin/users", label: "Người dùng", icon: "users", perm: "user:read" },
      { href: "/admin/invitations", label: "Thiệp cưới", icon: "invite", perm: "wedding:read" },
      { href: "/admin/templates", label: "Mẫu thiệp", icon: "image", perm: "wedding:read" },
      { href: "/admin/studio", label: "Creator Studio", icon: "camera", perm: "studio:read" },
      { href: "/admin/vendors", label: "Studio cưới", icon: "store", perm: "vendor:moderate", queues: ["vendors"] },
    ],
  },
  {
    label: "Kiểm duyệt",
    items: [
      { href: "/admin/moderation", label: "Khoảnh khắc", icon: "shield", perm: "media:moderate", queues: ["photos"] },
      { href: "/admin/community", label: "Cộng đồng", icon: "comment", perm: "community:moderate", queues: ["community"] },
      { href: "/admin/blog", label: "Blog", icon: "edit", perm: "blog:moderate", queues: ["blog"] },
      { href: "/admin/comments", label: "Bình luận", icon: "quote", anyPerm: ["blog:moderate", "community:moderate", "studio:manage"] },
    ],
  },
  {
    label: "Nội dung",
    items: [
      { href: "/admin/music", label: "Kho nhạc", icon: "music", perm: "music:manage" },
      { href: "/admin/decor", label: "Đồ trang trí", icon: "palette", perm: "decor:manage" },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      { href: "/admin/settings", label: "Cài đặt", icon: "settings", perm: "settings:manage" },
      { href: "/admin/system", label: "Sức khỏe hệ thống", icon: "checkCircle", perm: "settings:manage" },
      { href: "/admin/errors", label: "Lỗi hệ thống", icon: "warning", perm: "settings:manage" },
      { href: "/admin/staff", label: "Nhân viên", icon: "id", perm: "staff:manage" },
      { href: "/admin/audit-log", label: "Nhật ký", icon: "clipboard", perm: "audit:read" },
    ],
  },
];

/** Menu đã lọc theo quyền; nhóm trống bị bỏ */
export function navFor(user: AuthUserLike): AdminNavGroup[] {
  const allowed = (i: AdminNavItem) => (!i.perm || hasPermission(user, i.perm)) && (!i.anyPerm || i.anyPerm.some((p) => hasPermission(user, p)));
  return ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length > 0);
}
