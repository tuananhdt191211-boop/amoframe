import { formatDay } from "./booking";

/** Tin nhắn giao album để thợ dán gửi khách qua Zalo: nội dung theo đúng cài đặt của album (PIN, hạn, chọn ảnh, tải ảnh, đặt in) */
export function deliveryMessage(
  a: { title: string; link: string; client: string | null; count: number; visibility: "PUBLIC" | "PASSCODE" | "PRIVATE"; lastDay: string | null; allowProofing: boolean; pickLimit: number | null; allowDownload: boolean; prints: boolean },
  studio: string,
  lang: "vi" | "en" = "vi",
) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const limit = a.pickLimit ? t(` (tối đa ${a.pickLimit} ảnh)`, ` (up to ${a.pickLimit})`) : "";
  return [
    t(`Chào ${a.client ?? "anh/chị"}, ${studio} gửi album “${a.title}” (${a.count} ảnh):`, `Hi ${a.client ?? "there"}, here is your album “${a.title}” from ${studio} (${a.count} photos):`),
    a.link,
    a.visibility === "PASSCODE" && t("• Mã PIN mở album: [điền PIN]", "• Album PIN: [fill in the PIN]"),
    a.allowProofing && t(`• Chọn ảnh: bấm dấu ✓ trên ảnh anh/chị thích${limit}, mở ảnh để ghi yêu cầu chỉnh, xong bấm Gửi lựa chọn`, `• Picking photos: tap ✓ on the ones you like${limit}, open a photo to add retouch notes, then tap Send picks`),
    a.allowDownload && t("• Tải ảnh: bấm Lưu ảnh về máy ở đầu album", "• Saving photos: use the save button at the top of the album"),
    a.prints && t("• Đặt in, đóng khung, làm album: bấm Đặt in", "• Prints, frames and photo books: tap Order"),
    a.lastDay && t(`• Album mở tới hết ${formatDay(a.lastDay)}, anh/chị nhớ tải ảnh về trước ngày này nhé`, `• The album is open until the end of ${formatDay(a.lastDay, "en")}, please save your photos before then`),
    t("Cần gì anh/chị nhắn mình nhé. Cảm ơn anh/chị!", "Message me if you need anything. Thank you!"),
  ]
    .filter(Boolean)
    .join("\n");
}
