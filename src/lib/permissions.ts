/**
 * Quyền của nhân viên (STAFF) trong khu quản trị. ADMIN có mọi quyền.
 * Mỗi trang /admin và mỗi action/route quản trị kiểm tra đúng quyền của nó qua requirePermission (src/lib/dal.ts),
 * menu (src/app/admin/(panel)/nav.ts) chỉ hiện mục người đó được phép.
 * Không đổi tên khóa: User.permissions lưu các khóa này.
 */
export const ADMIN_PERMISSIONS = {
  "wedding:read": "Xem danh sách thiệp cưới",
  "wedding:grant_free": "Mở public & nâng gói miễn phí (không cần thanh toán)",
  "wedding:edit_any": "Vào trang quản lý sửa nội dung/ảnh thiệp hộ khách",
  "wedding:hide": "Ẩn / hiện thiệp vi phạm",
  "user:read": "Xem danh sách người dùng",
  "user:manage": "Khóa tài khoản & cấp lượt thiệp miễn phí",
  "order:read": "Xem đơn hàng",
  "order:confirm": "Xác nhận thanh toán thủ công, hủy đơn, đổi gói",
  "payout:manage": "Đánh dấu đã trả tiền bán ảnh cho thợ",
  "report:read": "Xem báo cáo doanh thu",
  "studio:read": "Xem hồ sơ Creator Studio",
  "studio:manage": "Ẩn hồ sơ Studio vi phạm, gỡ tên miền riêng",
  "studio:edit_any": "Xem, sửa, xóa album Studio hộ khách (cả album riêng tư), tải ảnh gốc miễn phí",
  "media:moderate": "Kiểm duyệt ảnh Khoảnh khắc",
  "blog:moderate": "Duyệt bài Blog",
  "community:moderate": "Kiểm duyệt Cộng đồng",
  "vendor:moderate": "Duyệt Studio / Dịch vụ cưới",
  "music:manage": "Quản lý Kho nhạc",
  "decor:manage": "Quản lý Đồ trang trí (game)",
  "settings:manage": "Sửa Cài đặt hệ thống",
  "staff:manage": "Phân quyền nhân viên",
  "audit:read": "Xem nhật ký thao tác",
} as const;

export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;

/** Nhóm quyền theo khu vực, dùng cho form phân quyền */
export const PERMISSION_GROUPS: readonly { label: string; perms: readonly AdminPermission[] }[] = [
  { label: "Kinh doanh", perms: ["order:read", "order:confirm", "payout:manage", "report:read"] },
  { label: "Khách hàng", perms: ["user:read", "user:manage", "wedding:read", "wedding:edit_any", "wedding:grant_free", "wedding:hide", "studio:read", "studio:manage", "studio:edit_any"] },
  { label: "Kiểm duyệt", perms: ["media:moderate", "community:moderate", "blog:moderate", "vendor:moderate"] },
  { label: "Nội dung", perms: ["music:manage", "decor:manage"] },
  { label: "Hệ thống", perms: ["settings:manage", "staff:manage", "audit:read"] },
];

/** Gói quyền có sẵn cho các vị trí hay gặp; chọn xong vẫn sửa từng ô được */
export const PERMISSION_PRESETS: readonly { id: string; label: string; hint: string; perms: readonly AdminPermission[] }[] = [
  {
    id: "kiem-duyet",
    label: "Kiểm duyệt viên",
    hint: "Duyệt ảnh, blog, cộng đồng, nhà cung cấp",
    perms: ["media:moderate", "community:moderate", "blog:moderate", "vendor:moderate", "user:read", "studio:read"],
  },
  {
    id: "cskh",
    label: "Chăm sóc khách hàng",
    hint: "Tra cứu khách, sửa thiệp hộ, xem đơn",
    perms: ["user:read", "wedding:read", "wedding:edit_any", "order:read", "studio:read"],
  },
  {
    id: "ke-toan",
    label: "Kế toán",
    hint: "Đối soát đơn, trả tiền thợ, báo cáo",
    perms: ["order:read", "order:confirm", "payout:manage", "report:read", "user:read", "wedding:read", "studio:read"],
  },
];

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

/** Điều kiện Prisma trên StudioAlbum: album của chính mình, hoặc mọi album khi có quyền studio:edit_any */
export function editableAlbumWhere(user: AuthUserLike): { profile?: { userId: string } } {
  return hasPermission(user, "studio:edit_any") ? {} : { profile: { userId: user.id } };
}

export function canAccessAdminPanel(user: AuthUserLike | null | undefined): boolean {
  if (!user) return false;
  return user.role === "ADMIN" || (user.role === "STAFF" && user.permissions.length > 0);
}

export function isAdminPermission(p: string): p is AdminPermission {
  return Object.prototype.hasOwnProperty.call(ADMIN_PERMISSIONS, p);
}
