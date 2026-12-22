/** Tên thương hiệu: đổi ở đây là đổi toàn bộ web. */
export const SITE_NAME = "Amoframe";
/** Tên hai app cài từ web (/apps), theo yêu cầu của chủ web: đều mang tên Amoframe nhưng khác nhau */
export const APP_NAME = `${SITE_NAME} Thiệp`;
export const STUDIO_APP_NAME = `${SITE_NAME} Studio`;

/** Múi giờ hiển thị/nhập ngày cưới. */
export const TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Địa chỉ gốc của web (dùng cho link tuyệt đối và mã QR). Đặt SITE_URL trong .env khi chạy thật. */
export function siteUrl() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
