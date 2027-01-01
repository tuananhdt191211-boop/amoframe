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

/** Tiêu đề và mô tả trang chủ trên Google (bản tiếng Anh: landing-copy.ts). Mô tả dưới 160 ký tự để không bị cắt. */
export const HOME_TITLE = `Tạo thiệp cưới online đẹp, dùng thử miễn phí | ${SITE_NAME}`;
export const HOME_DESCRIPTION = "Hơn 700 mẫu thiệp cưới online: nhạc, album ảnh, bản đồ, QR mừng cưới, khách xác nhận tham dự ngay trên thiệp. Dùng thử 7 ngày, gửi bằng một link.";
