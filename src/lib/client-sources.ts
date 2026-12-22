/** File thuần: app Amoframe Studio (mobile/) cũng dùng */

/** Khách biết Studio qua đâu */
export const CLIENT_SOURCES = [
  { key: "facebook", label: "Facebook", en: "Facebook" },
  { key: "instagram", label: "Instagram", en: "Instagram" },
  { key: "tiktok", label: "TikTok", en: "TikTok" },
  { key: "zalo", label: "Zalo", en: "Zalo" },
  { key: "website", label: "Trang Studio / web", en: "Studio page / web" },
  { key: "referral", label: "Người quen giới thiệu", en: "Referral" },
  { key: "returning", label: "Khách cũ quay lại", en: "Returning client" },
  { key: "other", label: "Khác", en: "Other" },
] as const;
export const isClientSource = (v: unknown) => CLIENT_SOURCES.some((s) => s.key === v);
