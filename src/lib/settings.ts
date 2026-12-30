import "server-only";
import { cache } from "react";
import { db } from "./db";

/*
 * Cấu hình admin sửa trên giao diện (/admin/settings), lưu ở bảng Setting dạng key → value.
 * Mỗi khóa có thể đặt bằng biến môi trường cùng tên làm dự phòng; giá trị trong DB (khác rỗng) được ưu tiên.
 * Đọc mỗi request (trang dùng nó đều là trang động), không cache, để lưu xong là có hiệu lực ngay.
 */

export const SETTING_KEYS = [
  "PAYMENT_BANK_BIN",
  "PAYMENT_ACCOUNT_NO",
  "PAYMENT_ACCOUNT_NAME",
  "SEPAY_API_KEY",
  "SUPPORT_ZALO",
  // Đăng nhập bằng Google / Facebook (src/lib/oauth.ts); để trống là ẩn tùy chọn đó
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "FACEBOOK_APP_ID",
  "FACEBOOK_APP_SECRET",
  // Email nhận yêu cầu về dữ liệu cá nhân (trang /privacy)
  "SUPPORT_EMAIL",
  // Thông tin người bán hiện ở trang Điều khoản / Hoàn tiền (/terms, /refund-policy); trống = không hiện dòng đó
  "BUSINESS_NAME",
  "BUSINESS_ADDRESS",
  "BUSINESS_TAX_ID",
  // Google Places API (New): sao đánh giá và gợi ý địa điểm ở /vendors (src/lib/google-places.ts); trống = tắt phần Google
  "GOOGLE_MAPS_API_KEY",
  // Trợ lý AI (src/lib/ai.ts): endpoint tương thích OpenAI (Gemini, Groq, OpenRouter, Ollama…); trống = tắt AI
  "AI_BASE_URL",
  "AI_API_KEY",
  "AI_MODEL",
  // AI dự phòng: JSON [{baseUrl, apiKey, model}], tự chuyển sang khi AI chính hết lượt / lỗi
  "AI_FALLBACKS",
  // Kho nhạc trực tuyến Jamendo (src/lib/jamendo.ts); trống = ẩn phần tìm nhạc Jamendo
  "JAMENDO_CLIENT_ID",
  // Nhập ảnh Studio từ Google Drive (src/lib/google-drive.ts): API key (Drive API + Picker API) và số dự án Google Cloud (appId của Picker).
  // Dán link thư mục chỉ cần API key; nút "Chọn từ Google Drive" cần thêm GOOGLE_CLIENT_ID và số dự án
  "GOOGLE_DRIVE_API_KEY",
  "GOOGLE_PROJECT_NUMBER",
  // Tên miền riêng cho Studio (src/lib/custom-domain.ts): máy chủ để trỏ CNAME + IP cho bản ghi A; trống = tắt
  "CUSTOM_DOMAIN_TARGET",
  "CUSTOM_DOMAIN_IP",
  // Gửi email (src/lib/email.ts, Resend): khóa API và địa chỉ gửi đã xác minh tên miền; trống = tắt quên mật khẩu
  "RESEND_API_KEY",
  "EMAIL_FROM",
  // Mã xác minh chủ web với Google Search Console / Meta (src/lib/site-verification.ts), in ở <head> trang chủ
  "GOOGLE_SITE_VERIFICATION",
  "FACEBOOK_DOMAIN_VERIFICATION",
  // Giá gói thiệp (VND), sửa ở /admin/pricing, đọc qua src/lib/plan-prices.ts; trống = giá gốc DEFAULT_PLAN_PRICES
  "PRICE_PREMIUM",
  "PRICE_VIP",
  "STUDIO_PRICE_PRO",
  "STUDIO_PRICE_MAX",
  // Giá mở link gửi một lá thư tay (src/lib/letter-price.ts); 0 = miễn phí
  "PRICE_LETTER",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];
export type Settings = Record<SettingKey, string>;

/** Cấu hình hiện hành (DB, rồi tới biến môi trường), dùng chung trong một request */
export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.setting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
  const fromDb = new Map(rows.map((r) => [r.key, r.value.trim()]));
  return Object.fromEntries(
    SETTING_KEYS.map((k) => [k, fromDb.get(k) || process.env[k]?.trim() || ""]),
  ) as Settings;
});

/** Ghi các khóa; chuỗi rỗng thì xóa khỏi DB (quay về biến môi trường nếu có) */
export async function saveSettings(values: Partial<Settings>) {
  await db.$transaction(
    Object.entries(values).map(([key, value]) =>
      value
        ? db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
        : db.setting.deleteMany({ where: { key } }),
    ),
  );
}

/** Số Zalo hỗ trợ khách (gói VIP, sự cố thanh toán); chưa nhập thì không hiện */
export async function supportZalo() {
  const phone = (await getSettings()).SUPPORT_ZALO.replace(/[^\d]/g, "");
  return phone.length >= 9 ? { phone, url: `https://zalo.me/${phone}` } : null;
}

/** Kênh liên hệ hiện trên trang chính sách quyền riêng tư (email + Zalo hỗ trợ); ô nào chưa nhập thì không hiện */
export async function privacyContacts() {
  const s = await getSettings();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.SUPPORT_EMAIL) ? s.SUPPORT_EMAIL : null;
  return { email, zalo: await supportZalo() };
}

/** Người bán + kênh liên hệ cho trang Điều khoản / Hoàn tiền; ô nào chưa nhập là null */
export async function sellerInfo() {
  const s = await getSettings();
  const v = (x: string) => x.trim() || null;
  return { name: v(s.BUSINESS_NAME), address: v(s.BUSINESS_ADDRESS), taxId: v(s.BUSINESS_TAX_ID), ...(await privacyContacts()) };
}

/** Client ID Jamendo API (kho nhạc Creative Commons); chưa nhập thì null và mọi phần tìm nhạc Jamendo ẩn đi */
export async function jamendoClientId() {
  const id = (await getSettings()).JAMENDO_CLIENT_ID;
  return /^[A-Za-z0-9]{4,64}$/.test(id) ? id : null;
}
