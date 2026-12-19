/** Giới hạn chung của video mở thiệp (dùng ở cả trình duyệt lẫn máy chủ) */

/** Cỡ tối đa sau khi nén: một request ≤ 8MB vẫn dưới mức proxy cắt body (10MB) */
export const MAX_OPENING_VIDEO_BYTES = 8 * 1024 * 1024;
/** File gốc tối đa trước khi nén (video quay điện thoại vài chục giây) */
export const MAX_OPENING_SOURCE_BYTES = 600 * 1024 * 1024;
/** Độ dài tối đa giữ lại (giây): màn mở thiệp cần ngắn, lặp lại mượt */
export const OPENING_VIDEO_SECONDS = 15;
