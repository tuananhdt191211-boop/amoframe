export const ADMIN_PERMISSIONS = {
  "wedding:read": "Xem danh sách thiệp cưới",
  "wedding:grant_free": "Mở public & nâng gói miễn phí (không cần thanh toán)",
  "wedding:edit_any": "Vào trang quản lý sửa nội dung/ảnh thiệp hộ khách",
  "wedding:hide": "Ẩn / hiện thiệp vi phạm",
  "user:read": "Xem danh sách người dùng",
  "user:manage": "Khóa tài khoản & cấp lượt thiệp miễn phí",
  "order:read": "Xem đơn hàng",
  "order:confirm": "Xác nhận thanh toán thủ công",
  "media:moderate": "Kiểm duyệt ảnh Khoảnh khắc",
  "blog:moderate": "Duyệt bài Blog",
  "community:moderate": "Kiểm duyệt Cộng đồng",
  "vendor:moderate": "Duyệt Studio / Dịch vụ cưới",
  "music:manage": "Quản lý Kho nhạc",
  "decor:manage": "Quản lý Đồ trang trí",
  "settings:manage": "Sửa Cài đặt hệ thống",
  "staff:manage": "Phân quyền nhân viên",
} as const;

export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;

export type AuthUserLike = {
  id: string;
  role: "USER" | "STAFF" | "ADMIN";
  permissions: string[];
};

export function hasPermission(user: AuthUserLike | null | undefined, perm: AdminPermission): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "STAFF") return false;
  return user.permissions.includes(perm);
}

export function canAccessAdminPanel(user: AuthUserLike | null | undefined): boolean {
  if (!user) return false;
  return user.role === "ADMIN" || (user.role === "STAFF" && user.permissions.length > 0);
}
