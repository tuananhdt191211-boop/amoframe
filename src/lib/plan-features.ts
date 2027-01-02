import type { Plan } from "@/generated/prisma/enums";
import { TEMPLATES } from "@/templates";
import { PLANS } from "./plans";
import { SITE_NAME } from "./site";
import type { SiteLang } from "./site-lang";

/** Tên gói theo ngôn ngữ (PLANS[plan].label là tiếng Việt) */
export const planLabel = (plan: Plan, lang: SiteLang = "vi") => (lang === "en" && plan === "FREE" ? "Free trial" : PLANS[plan].label);

/** 365 ngày → "1 năm" / "a year"; ngày lẻ thì ghi số ngày */
function keepYears(days: number | null, lang: SiteLang = "vi") {
  if (days == null) return lang === "en" ? "forever" : "vĩnh viễn";
  const y = days / 365;
  if (Number.isInteger(y)) return lang === "en" ? (y === 1 ? "a year" : `${y} years`) : `${y} năm`;
  return lang === "en" ? `${days} days` : `${days} ngày`;
}

/**
 * Các dòng quyền lợi hiển thị cho từng gói (trang chủ, trang nâng cấp). Lấy số liệu từ PLANS để luôn khớp.
 * Thứ tự: điều khách quan tâm nhất trước (thời hạn, mẫu), giới hạn số lượng gộp chung một dòng.
 * Những gì miễn phí cho mọi tài khoản (sổ thu chi, sổ tiền mừng…) nằm ở `FREE_FOR_ALL`, không lặp trong từng gói.
 */
export function planFeatures(plan: Plan, lang: SiteLang = "vi"): string[] {
  const p = PLANS[plan];
  if (lang === "en") return planFeaturesEn(plan);
  const limits = `Album ${p.maxPhotos.toLocaleString("vi-VN")} ảnh, nhạc ${p.maxTracks} bài`;
  if (plan === "FREE")
    return [
      `Dùng thử ${p.trialDays} ngày, hết hạn link tạm khóa, dữ liệu vẫn giữ`,
      `${TEMPLATES.filter((t) => !t.premium).length} mẫu thiệp cơ bản`,
      "Link mời ghi tên từng khách + mã QR",
      "Xác nhận tham dự và sổ lưu bút",
      `${limits}, khách được yêu cầu bài hát`,
      `Có dòng "Tạo bởi ${SITE_NAME}" cuối thiệp`,
    ];
  if (plan === "PREMIUM")
    return [
      `Thiệp mở cho khách đến ${keepYears(p.keepDaysAfterWedding)} sau ngày cưới`,
      `Đủ ${TEMPLATES.length} mẫu, kể cả màn mở 3D, hoa tươi, đen vàng`,
      "Tự thiết kế: màu, phông chữ, màn mở, hiệu ứng, hoa",
      "Màn mở thiệp bằng video của hai bạn",
      "Hộp quà mừng với mã QR ngân hàng",
      "Slide chiếu ảnh trên màn hình tiệc cưới",
      "Gợi ý nhạc cho từng phần của ngày cưới",
      limits,
      "Không có dòng thương hiệu",
    ];
  return [
    "Mọi quyền lợi của gói Premium",
    "Thiệp và album lưu giữ vĩnh viễn",
    limits,
    "Có người chỉnh thiệp 1-1 theo ý bạn",
    "Ưu tiên trả lời hỗ trợ",
  ];
}

function planFeaturesEn(plan: Plan): string[] {
  const p = PLANS[plan];
  const limits = `${p.maxPhotos.toLocaleString("en-US")} photos, ${p.maxTracks} songs`;
  if (plan === "FREE")
    return [
      `${p.trialDays}-day trial, then the link pauses, your data is kept`,
      `${TEMPLATES.filter((t) => !t.premium).length} basic templates`,
      "A named link for every guest + QR code",
      "RSVP and guestbook",
      `${limits}, guests can request songs`,
      `"Made with ${SITE_NAME}" line at the end`,
    ];
  if (plan === "PREMIUM")
    return [
      `Online until ${keepYears(p.keepDaysAfterWedding, "en")} after the wedding`,
      `All ${TEMPLATES.length} templates, incl. 3D openings, real flowers, black & gold`,
      "Design your own: colours, fonts, opening, effects, flowers",
      "Opening screen with your own video",
      "Gift box with bank QR codes",
      "Photo slideshow for the reception screen",
      "Song ideas for every part of the wedding day",
      limits,
      "No branding line",
    ];
  return ["Everything in Premium", "Invitation and album kept forever", limits, "A person edits your invitation 1-on-1", "Priority support"];
}

/** Dùng được với mọi tài khoản, không phụ thuộc gói của thiệp (dòng dưới bảng giá) */
export const FREE_FOR_ALL = {
  vi: "Miễn phí cho mọi tài khoản: sổ thu chi đám cưới, sổ tiền mừng, tìm studio và dịch vụ cưới, Khoảnh khắc, Cộng đồng, Blog và Creator Studio (20GB).",
  en: "Free for every account: wedding budget, gift book, studio and vendor search, Moments, Community, Blog and Creator Studio (20GB).",
} as const;
