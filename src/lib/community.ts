/**
 * Cộng đồng (/community): bảng tin cho nhiếp ảnh gia và họa sĩ, hai kiểu bài.
 *  - Tác phẩm (WORK): người có hồ sơ Creator Studio đăng 1–10 ảnh kèm lời giới thiệu.
 *  - Bàn luận (DISCUSSION): mọi thành viên đăng nhập đăng bài ngắn có tiêu đề, chủ đề, tùy chọn vài ảnh.
 * Bài hiện ngay; người xem báo cáo, admin ẩn ở /admin/community. Hằng số dùng chung cho server và trang.
 */

export const COMMUNITY_TOPICS = [
  { value: "gop-y", label: "Nhờ góp ý tác phẩm", en: "Feedback on my work" },
  { value: "hoi-dap", label: "Hỏi đáp", en: "Q&A" },
  { value: "thiet-bi", label: "Máy ảnh & thiết bị", en: "Cameras & gear" },
  { value: "anh-sang", label: "Kỹ thuật & ánh sáng", en: "Technique & lighting" },
  { value: "hau-ky", label: "Hậu kỳ & chỉnh màu", en: "Editing & color grading" },
  { value: "chat-lieu", label: "Chất liệu & dụng cụ vẽ", en: "Art materials & tools" },
  { value: "nghe", label: "Nghề, khách hàng & báo giá", en: "Business, clients & pricing" },
  { value: "tro-chuyen", label: "Trò chuyện", en: "Chat" },
] as const;

export type CommunityTopic = (typeof COMMUNITY_TOPICS)[number]["value"];

export function isCommunityTopic(v: unknown): v is CommunityTopic {
  return COMMUNITY_TOPICS.some((t) => t.value === v);
}

export function topicLabel(v: string | null | undefined, lang: "vi" | "en" = "vi") {
  const t = COMMUNITY_TOPICS.find((t) => t.value === v);
  return lang === "en" ? (t?.en ?? "Other") : (t?.label ?? "Khác");
}

export const COMMUNITY_LIMITS = {
  title: [6, 140] as const,
  /** Lời giới thiệu tác phẩm (không bắt buộc) */
  caption: 2200,
  /** Nội dung bài bàn luận */
  body: [10, 5000] as const,
  workImages: 10,
  discussionImages: 4,
  comment: 1000,
  imageBytes: 15 * 1024 * 1024,
  /** Bài đăng mỗi 24 giờ của một người (chống spam) */
  postsPerDay: 20,
  perPage: 12,
};

export const REPORT_REASONS = ["Spam / quảng cáo", "Đạo nhái, lấy tác phẩm của người khác", "Nội dung không phù hợp", "Khác"] as const;

/** Lý do báo cáo lưu bằng tiếng Việt (admin đọc); đây chỉ là nhãn hiện cho người dùng giao diện EN */
export const REPORT_REASON_EN: Record<(typeof REPORT_REASONS)[number], string> = {
  "Spam / quảng cáo": "Spam / advertising",
  "Đạo nhái, lấy tác phẩm của người khác": "Plagiarism, someone else's work",
  "Nội dung không phù hợp": "Inappropriate content",
  "Khác": "Other",
};

/** Tag cache: danh sách bài và từng bài */
export const FEED_TAG = "feed";
export const feedPostTag = (id: string) => `feed:${id}`;

/** Ảnh cộng đồng lưu dưới feed/{userId}/{tên}-lg.webp; bản nhỏ cùng tên đuôi -sm */
export const FEED_KEY_RE = /^feed\/[a-z0-9]+\/[a-z0-9]+-(lg|sm)\.webp$/;

export function feedImageUrl(key: string, size: "lg" | "sm" = "lg") {
  return `/media/${size === "lg" ? key : key.replace(/-lg\.webp$/, "-sm.webp")}`;
}

export type FeedExif = { camera?: string; lens?: string; focalLength?: string; fNumber?: string; shutter?: string; iso?: string };

/** Dòng thông số chụp ngắn gọn: "Sony A7 IV · 85mm · f/1.8 · 1/250s · ISO 400" */
export function exifLine(exif: unknown) {
  if (!exif || typeof exif !== "object") return null;
  const e = exif as FeedExif;
  const parts = [e.camera, e.focalLength, e.fNumber, e.shutter, e.iso].filter((v): v is string => typeof v === "string" && !!v);
  return parts.length ? parts.join(" · ") : null;
}

export { timeAgo } from "./time-ago";
