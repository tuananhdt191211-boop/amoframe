import type { Plan } from "@/generated/prisma/enums";
import { TEMPLATES } from "@/templates";
import { PLANS } from "./plans";
import { SITE_NAME } from "./site";
import type { SiteLang } from "./site-lang";

/** Tên gói theo ngôn ngữ (PLANS[plan].label là tiếng Việt) */
export const planLabel = (plan: Plan, lang: SiteLang = "vi") => (lang === "en" && plan === "FREE" ? "Free" : PLANS[plan].label);

/** Các dòng quyền lợi hiển thị cho từng gói (trang chủ, trang nâng cấp). Lấy số liệu từ PLANS để luôn khớp. */
export function planFeatures(plan: Plan, lang: SiteLang = "vi"): string[] {
  const p = PLANS[plan];
  if (lang === "en") return planFeaturesEn(plan);
  const photos = `Album tối đa ${p.maxPhotos.toLocaleString("vi-VN")} ảnh`;
  if (plan === "FREE")
    return [
      `${TEMPLATES.filter((t) => !t.premium).length} mẫu thiệp cơ bản`,
      "Xác nhận tham dự & sổ lưu bút",
      "Link mời riêng + mã QR",
      `Trạm phát nhạc: ${p.maxTracks} bài + khách yêu cầu bài hát`,
      photos,
      `Có dòng "Tạo bởi ${SITE_NAME}"`,
    ];
  if (plan === "PREMIUM")
    return [
      `Tất cả ${TEMPLATES.length} mẫu, kể cả màn mở 3D, hoa tươi, đen vàng…`,
      "Hộp quà mừng với mã QR ngân hàng",
      photos,
      `Danh sách phát tới ${p.maxTracks} bài`,
      "Slide chiếu tại tiệc cưới",
      "Màn mở thiệp bằng video của hai bạn",
      "Tự thiết kế thiệp: màu, phông chữ, màn mở, hiệu ứng, hoa",
      "Không có dòng thương hiệu",
    ];
  return [
    "Mọi quyền lợi của gói Premium",
    photos,
    `Danh sách phát tới ${p.maxTracks} bài`,
    "Hỗ trợ chỉnh thiệp 1-1 theo ý bạn",
    "Ưu tiên trả lời hỗ trợ",
  ];
}

function planFeaturesEn(plan: Plan): string[] {
  const p = PLANS[plan];
  const photos = `Album of up to ${p.maxPhotos.toLocaleString("en-US")} photos`;
  if (plan === "FREE")
    return [
      `${TEMPLATES.filter((t) => !t.premium).length} basic templates`,
      "RSVP & guestbook",
      "Personal guest links + QR code",
      `Music station: ${p.maxTracks} songs + guest song requests`,
      photos,
      `"Made with ${SITE_NAME}" line`,
    ];
  if (plan === "PREMIUM")
    return [
      `All ${TEMPLATES.length} templates, including 3D openings, real flowers, black & gold…`,
      "Gift box with bank QR codes",
      photos,
      `Playlist of up to ${p.maxTracks} songs`,
      "Reception slideshow",
      "Opening screen with your own video",
      "Design your own: colors, fonts, opening, effects, flowers",
      "No branding line",
    ];
  return ["Everything in Premium", photos, `Playlist of up to ${p.maxTracks} songs`, "1-on-1 help designing your invitation", "Priority support"];
}
