/**
 * Đích chuyển hướng sau đăng nhập. Dùng được ở server lẫn proxy (không import gì của server).
 *
 * Quy tắc phân quyền:
 * - USER  -> / (trang chủ; "Thiệp của tôi" nằm ở tab Tôi / menu tài khoản), không bao giờ vào /admin
 * - ADMIN -> /admin (vẫn dùng được /dashboard để tạo thiệp của chính mình)
 * Bấm nút cần đăng nhập (Tạo thiệp, Studio…) thì đi kèm ?next= nên đăng nhập xong vào thẳng trang đó.
 */

export type Role = "USER" | "STAFF" | "ADMIN";

export function homeFor(role: Role) {
  return (role === "ADMIN" || role === "STAFF") ? "/admin" : "/";
}

/**
 * Chỉ chấp nhận đường dẫn nội bộ ("/..."), chặn "//evil.com" và "/\evil.com"
 * (trình duyệt hiểu là link sang trang khác) để không thành lỗ hổng open redirect.
 */
export function safeNext(value: unknown, role: Role): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  const path = value.split(/[?#]/)[0];
  // Không quay lại trang đăng nhập/đăng ký (tránh vòng lặp)
  if (["/login", "/signup", "/admin/login", "/forgot-password", "/reset-password"].includes(path)) return null;
  if (path === "/admin" || path.startsWith("/admin/")) return (role === "ADMIN" || role === "STAFF") ? value : null;
  return value;
}

/** Nút "Tạo thiệp": khách mới đăng ký xong vào thẳng trang tạo thiệp; đã đăng nhập thì /signup chuyển tiếp luôn */
export const CREATE_HREF = `/signup?next=${encodeURIComponent("/dashboard/new")}`;

/** Đích sau khi đăng nhập: trang người dùng định vào (nếu hợp lệ), không thì trang chính theo quyền. */
export function afterLogin(role: Role, next: unknown) {
  return safeNext(next, role) ?? homeFor(role);
}
