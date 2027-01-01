import { userAvatarUrl } from "./avatar";
import type { StudioPlan } from "@/generated/prisma/enums";
import { STUDIO_PLANS, activeStudioPlan } from "./studio-plans";
import { type IconName } from "@/components/MenuIcon";
export const STUDIO_FEED_TAG = "studio:feed";
export const studioProfileTag = (username: string) => `studio:profile:${username}`;
export const studioAlbumTag = (albumId: string) => `studio:album:${albumId}`;

export type StudioRole = "PHOTOGRAPHER" | "ARTIST" | "CLIENT";

/**
 * Thẻ của hồ sơ, chia theo vai trò: chuyên môn của nhiếp ảnh gia / họa sĩ, nhu cầu của khách hàng.
 * Form chỉ hiện thẻ của vai trò đang chọn và server bỏ thẻ không thuộc vai trò. Không đổi `value` đã có
 * (lưu trong CreatorProfile.specialties và dùng trong ?chuyen-mon=).
 */
export const SPECIALTIES_BY_ROLE = {
  PHOTOGRAPHER: [
    { value: "anh-cuoi", label: "Ảnh cưới", en: "Wedding photos" },
    { value: "pre-wedding", label: "Pre-wedding", en: "Pre-wedding" },
    { value: "phong-su-cuoi", label: "Phóng sự cưới", en: "Wedding reportage" },
    { value: "quay-phim", label: "Quay phim cưới", en: "Wedding film" },
    { value: "chan-dung", label: "Chân dung", en: "Portraits" },
    { value: "gia-dinh", label: "Gia đình & em bé", en: "Family & baby" },
    { value: "ky-yeu", label: "Kỷ yếu", en: "Yearbook" },
    { value: "thoi-trang", label: "Thời trang", en: "Fashion" },
    { value: "su-kien", label: "Sự kiện", en: "Events" },
    { value: "san-pham", label: "Sản phẩm", en: "Products" },
    { value: "phong-canh", label: "Phong cảnh", en: "Landscape" },
  ],
  ARTIST: [
    { value: "ve-chan-dung", label: "Vẽ chân dung", en: "Portrait painting" },
    { value: "ky-hoa-tiec-cuoi", label: "Ký họa tại tiệc cưới", en: "Live wedding sketching" },
    { value: "son-dau", label: "Tranh sơn dầu", en: "Oil painting" },
    { value: "mau-nuoc", label: "Màu nước", en: "Watercolor" },
    { value: "digital-art", label: "Digital Art", en: "Digital art" },
    { value: "minh-hoa", label: "Minh họa", en: "Illustration" },
    { value: "thiet-ke-thiep", label: "Thiết kế thiệp", en: "Card design" },
    { value: "thu-phap", label: "Thư pháp", en: "Calligraphy" },
    { value: "tranh-tuong", label: "Tranh tường", en: "Murals" },
    { value: "chibi", label: "Chibi / hoạt hình", en: "Chibi / cartoon" },
  ],
  CLIENT: [
    { value: "tim-chup-cuoi", label: "Tìm thợ chụp cưới", en: "Wedding photographer wanted" },
    { value: "tim-pre-wedding", label: "Tìm chụp pre-wedding", en: "Pre-wedding shoot wanted" },
    { value: "tim-quay-phim", label: "Tìm quay phim cưới", en: "Wedding videographer wanted" },
    { value: "tim-chup-gia-dinh", label: "Chụp gia đình / em bé", en: "Family / baby shoot" },
    { value: "tim-ve-chan-dung", label: "Đặt vẽ chân dung", en: "Portrait commission" },
    { value: "tim-ky-hoa", label: "Mời ký họa tại tiệc", en: "Live sketching at the party" },
    { value: "tim-thiet-ke-thiep", label: "Thiết kế thiệp riêng", en: "Custom card design" },
    { value: "tim-tranh-qua-tang", label: "Tranh làm quà tặng", en: "Painting as a gift" },
  ],
} as const satisfies Record<StudioRole, readonly { value: string; label: string; en: string }[]>;

/** Mọi thẻ (để tra nhãn) */
export const STUDIO_SPECIALTIES = [...SPECIALTIES_BY_ROLE.PHOTOGRAPHER, ...SPECIALTIES_BY_ROLE.ARTIST, ...SPECIALTIES_BY_ROLE.CLIENT];
/** Thẻ của người sáng tác (bộ lọc tác phẩm ở Khám phá) */
export const CREATOR_SPECIALTIES = [...SPECIALTIES_BY_ROLE.PHOTOGRAPHER, ...SPECIALTIES_BY_ROLE.ARTIST];

export const specialtyLabel = (v: string, lang: "vi" | "en" = "vi") => {
  const s = STUDIO_SPECIALTIES.find((s) => s.value === v);
  return (lang === "en" ? s?.en : s?.label) ?? v;
};
export const isCreatorRole = (role: StudioRole) => role !== "CLIENT";

export const STUDIO_LIMITS = {
  MAX_STORAGE_BYTES: BigInt(20 * 1024 * 1024 * 1024), // 20GB mặc định mỗi Studio (ảnh + video); admin mở thêm qua storageLimitGb
  MAX_FILE_BYTES: 100 * 1024 * 1024, // 100MB mỗi ảnh (ảnh > 4MB đi thẳng lên kho file, không qua thân request)
  MAX_VIDEO_BYTES: 1024 * 1024 * 1024, // 1GB mỗi video tải lên
};
/** Ảnh lớn hơn mức này tải thẳng lên kho file (link ký sẵn / từng khúc), dưới mức này gửi một request như cũ */
export const STUDIO_DIRECT_UPLOAD_BYTES = 4 * 1024 * 1024;

const GB = BigInt(1024 * 1024 * 1024);
/** Các mức dung lượng admin chọn nhanh (GB); vẫn gõ được số khác trong khoảng 1 – STORAGE_GB_MAX */
export const STORAGE_GB_PRESETS = [20, 50, 100, 200, 500, 1000];
export const STORAGE_GB_MAX = 10000;
export const DEFAULT_STORAGE_GB = Number(STUDIO_LIMITS.MAX_STORAGE_BYTES / GB);

/**
 * Dung lượng tối đa của một Studio: mức admin mở (storageLimitGb) hoặc mặc định 20GB, và gói trả phí còn hạn
 * (studio-plans.ts), lấy mức lớn hơn. Mọi chỗ kiểm tra dung lượng dùng hàm này. Các trường đều bắt buộc
 * để typecheck báo khi một câu select quên lấy gói.
 */
export function storageLimitOf(p: { storageLimitGb: number | null; studioPlan: StudioPlan | null; studioPlanUntil: Date | null }): bigint {
  const base = p.storageLimitGb && p.storageLimitGb > 0 ? Math.min(p.storageLimitGb, STORAGE_GB_MAX) : DEFAULT_STORAGE_GB;
  const plan = activeStudioPlan(p);
  return BigInt(Math.max(base, plan ? STUDIO_PLANS[plan].gb : 0)) * GB;
}

export type StudioVariant = "thumb" | "preview" | "before" | "original";

/** Ảnh Studio chỉ phát qua route có kiểm tra quyền, không bao giờ qua /media */
export const studioMediaUrl = (id: string, variant: StudioVariant = "thumb", v?: string) => `/api/studio/media/${id}?variant=${variant}${v ? `&v=${v}` : ""}`;
/** Mã phiên bản file của ảnh: thay bản đã chỉnh là đổi link, trình duyệt không dùng lại bản cũ */
export const mediaVersion = (previewKey: string) => (previewKey.split("/").pop() ?? "").slice(0, 8);
/** Mã phiên bản của bản "trước khi chỉnh" (đuôi khóa file): đổi ảnh trước là đổi link, không dính cache cũ */
export const beforeVersion = (beforeKey: string | null | undefined) => (beforeKey ? (beforeKey.split("/").pop() ?? "").slice(0, 8) : null);
/** Link bản trước khi chỉnh, kèm phiên bản */
export const studioBeforeUrl = (id: string, version: string) => `${studioMediaUrl(id, "before")}&v=${version}`;

export const ROLE_LABEL = { PHOTOGRAPHER: "Nhiếp ảnh gia", ARTIST: "Họa sĩ", CLIENT: "Khách hàng" } as const;
export const ROLE_LABEL_EN = { PHOTOGRAPHER: "Photographer", ARTIST: "Artist", CLIENT: "Client" } as const;
/** Tên vai trò hai ngôn ngữ ({vi, en}) cho <TL> / useTr */
export const roleL = (role: keyof typeof ROLE_LABEL) => ({ vi: ROLE_LABEL[role], en: ROLE_LABEL_EN[role] });
export const ROLE_ICON: Record<"PHOTOGRAPHER" | "ARTIST" | "CLIENT", IconName> = { PHOTOGRAPHER: "camera", ARTIST: "palette", CLIENT: "handshake" };
/** Nhãn vai trò dạng chip: màu riêng mỗi vai trò */
export const ROLE_CHIP = { PHOTOGRAPHER: "bg-sky-100 text-sky-700", ARTIST: "bg-violet-100 text-violet-700", CLIENT: "bg-amber-100 text-amber-800" } as const;

/** Nhãn hiển thị thông số EXIF (ảnh chụp) và thông số tranh, theo thứ tự hiện trong Lightbox */
export const META_LABELS: [key: string, label: string, en: string][] = [
  ["camera", "Máy ảnh", "Camera"],
  ["lens", "Ống kính", "Lens"],
  ["focalLength", "Tiêu cự", "Focal length"],
  ["fNumber", "Khẩu độ", "Aperture"],
  ["shutter", "Tốc độ", "Shutter"],
  ["iso", "ISO", "ISO"],
  ["medium", "Chất liệu", "Medium"],
  ["dimensions", "Kích thước", "Size"],
  ["year", "Năm", "Year"],
  ["status", "Tình trạng", "Status"],
];

export function formatBytes(bytes: number | bigint) {
  const n = Number(bytes);
  if (n < 1024 * 1024) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export const PROFILE_IMAGE_KINDS = ["avatar", "cover", "watermark"] as const;
export type ProfileImageKind = (typeof PROFILE_IMAGE_KINDS)[number];

/** Ảnh hồ sơ (avatar/cover/watermark) phát qua route riêng; ?v= đổi theo file nên cache được lâu */
export function studioProfileImageUrl(profileId: string, kind: ProfileImageKind, key: string | null | undefined) {
  if (!key) return null;
  const v = key.split("/").pop()?.replace(/\.[a-z]+$/, "").slice(-12) ?? "";
  return `/api/studio/profile/${profileId}/${kind}?v=${v}`;
}

/**
 * Ảnh đại diện người bình luận: avatar Studio công khai nếu có, không thì ảnh đại diện tài khoản;
 * null thì giao diện hiện chữ cái đầu.
 */
export const commenterAvatar = (u: {
  avatarKey?: string | null;
  creatorProfile?: { id: string; avatarKey: string | null; isPublic: boolean } | null;
} | null | undefined) => {
  const p = u?.creatorProfile;
  return (p?.isPublic ? studioProfileImageUrl(p.id, "avatar", p.avatarKey) : null) ?? userAvatarUrl(u?.avatarKey);
};
/** select Prisma (trên User) đi kèm commenterAvatar */
export const COMMENTER_SELECT = { name: true, avatarKey: true, creatorProfile: { select: { id: true, avatarKey: true, isPublic: true } } } as const;
