/**
 * Nhật ký thao tác quản trị (AdminAuditLog): loại đối tượng và nhãn tiếng Việt của từng hành động.
 * Ghi bằng logAdminAction (src/lib/dal.ts), xem ở /admin/audit-log.
 * Hành động mới: thêm nhãn vào ACTION_LABEL, khóa giữ nguyên vì đã lưu trong DB.
 */
import type { AdminPermission } from "./permissions";

export const AUDIT_TARGETS = {
  USER: "Người dùng",
  WEDDING: "Thiệp cưới",
  ORDER: "Đơn thiệp",
  STUDIO_ORDER: "Đơn ảnh Studio",
  STUDIO_PLAN_ORDER: "Đơn gói Studio",
  LETTER_ORDER: "Đơn thư tay",
  GEM_ORDER: "Đơn nạp Gems",
  STUDIO: "Creator Studio",
  PHOTO: "Ảnh Khoảnh khắc",
  BLOG: "Bài Blog",
  FEED: "Bài Cộng đồng",
  VENDOR: "Studio cưới",
  CLAIM: "Yêu cầu nhận trang",
  TRACK: "Kho nhạc",
  COMMENT: "Bình luận",
  SETTINGS: "Cài đặt",
  ERROR: "Lỗi hệ thống",
} as const;

export type AuditTarget = keyof typeof AUDIT_TARGETS;

export const ACTION_LABEL: Record<string, string> = {
  USER_BLOCK: "Khóa tài khoản",
  USER_UNBLOCK: "Mở khóa tài khoản",
  USER_PERMISSIONS: "Đổi vai trò / quyền",
  WEDDING_HIDE: "Ẩn thiệp",
  WEDDING_UNHIDE: "Hiện lại thiệp",
  WEDDING_GRANT_FREE: "Cấp gói miễn phí",
  WEDDING_REVOKE_FREE: "Thu hồi gói miễn phí",
  WEDDING_ADMIN_VIP: "Mở VIP miễn phí cho thiệp của admin",
  WEDDING_PLAN: "Đổi gói thiệp",
  ORDER_CONFIRM: "Xác nhận đã nhận tiền",
  ORDER_CANCEL: "Hủy đơn",
  STUDIO_ORDER_CONFIRM: "Xác nhận đơn ảnh Studio",
  STUDIO_ORDER_CANCEL: "Hủy đơn ảnh Studio",
  STUDIO_PLAN_CONFIRM: "Xác nhận đơn gói Studio",
  STUDIO_PLAN_CANCEL: "Hủy đơn gói Studio",
  LETTER_ORDER_CONFIRM: "Xác nhận đơn thư tay",
  LETTER_ORDER_CANCEL: "Hủy đơn thư tay",
  STUDIO_PLAN_END: "Kết thúc gói Studio",
  STUDIO_PAYOUT: "Đã trả tiền cho thợ",
  GEM_ORDER_CONFIRM: "Duyệt đơn nạp Gems",
  GEM_ORDER_CANCEL: "Hủy đơn nạp Gems",
  STUDIO_HIDE: "Ẩn hồ sơ Studio",
  STUDIO_UNHIDE: "Bỏ ẩn hồ sơ Studio",
  STUDIO_NOTE: "Ghi chú hồ sơ Studio",
  STUDIO_STORAGE: "Đổi dung lượng Studio",
  STUDIO_DOMAIN_REMOVE: "Gỡ tên miền riêng",
  STUDIO_VIDEO_REMOVE: "Gỡ video Studio",
  STUDIO_ALBUM_EDIT: "Sửa album Studio hộ khách",
  STUDIO_ALBUM_DELETE: "Xóa album Studio",
  STUDIO_MEDIA_DELETE: "Xóa ảnh Studio",
  PHOTO_APPROVE: "Duyệt ảnh",
  PHOTO_REJECT: "Từ chối ảnh",
  PHOTO_REPORT_REMOVE: "Gỡ ảnh bị báo cáo",
  PHOTO_REPORT_DISMISS: "Bỏ qua báo cáo ảnh",
  BLOG_APPROVE: "Duyệt bài Blog",
  BLOG_REJECT: "Từ chối bài Blog",
  BLOG_UNPUBLISH: "Gỡ bài Blog",
  FEED_HIDE: "Ẩn bài Cộng đồng",
  FEED_UNHIDE: "Hiện lại bài Cộng đồng",
  FEED_DISMISS: "Bỏ qua báo cáo Cộng đồng",
  FEED_DELETE: "Xóa bài Cộng đồng",
  VENDOR_APPROVE: "Duyệt nhà cung cấp",
  VENDOR_REJECT: "Từ chối nhà cung cấp",
  VENDOR_HIDE: "Ẩn nhà cung cấp",
  VENDOR_UNHIDE: "Hiện lại nhà cung cấp",
  VENDOR_DELETE: "Xóa nhà cung cấp",
  CLAIM_APPROVE: "Duyệt yêu cầu nhận trang",
  CLAIM_REJECT: "Từ chối yêu cầu nhận trang",
  TRACK_DELETE: "Xóa bài khỏi kho nhạc",
  COMMENT_HIDE: "Ẩn bình luận",
  COMMENT_SHOW: "Hiện lại bình luận",
  COMMENT_DELETE: "Xóa bình luận",
  SETTINGS_UPDATE: "Sửa cài đặt",
  PLAN_PRICE: "Đổi giá gói",
  ERROR_RESOLVE: "Đánh dấu lỗi đã xử lý",
};

export function actionLabel(action: string) {
  return ACTION_LABEL[action] ?? action;
}

/** Ba nguồn bình luận quản lý ở /admin/comments và quyền cần có cho mỗi nguồn */
export type CommentKind = "studio" | "blog" | "feed";

export const COMMENT_PERM: Record<CommentKind, AdminPermission> = {
  studio: "studio:manage",
  blog: "blog:moderate",
  feed: "community:moderate",
};

export const COMMENT_SOURCE: Record<CommentKind, string> = { studio: "Ảnh Studio", blog: "Blog", feed: "Cộng đồng" };
