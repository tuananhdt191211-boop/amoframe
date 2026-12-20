import type { Wedding } from "@/generated/prisma/client";
import { DEFAULT_TEMPLATE_ID } from "@/templates";
import { ALBUM_SECONDS_DEFAULT } from "./album";
import { toVietnamInputValue } from "./dates";
import { extraEventsToForm } from "./events";
import { timelineToText } from "./timeline";

/** Giá trị form tạo/sửa thiệp: tất cả là chuỗi, đúng như trong <input> */
export const WEDDING_FORM_FIELDS = [
  "templateId",
  "groomName",
  "brideName",
  "eventDate",
  "venueName",
  "venueAddress",
  "mapUrl",
  "message",
  "groomFather",
  "groomMother",
  "groomFamilyAddress",
  "brideFather",
  "brideMother",
  "brideFamilyAddress",
  "groomFamilyMapUrl",
  "brideFamilyMapUrl",
  "dressCode",
  "dressColors",
  "hotelName",
  "hotelAddress",
  "hotelUrl",
  /** "1" | "0": hiện mục khách sạn gợi ý */
  "hotelShown",
  "eventTitle",
  /** "both" | "groom" | "bride" */
  "eventSide",
  /** JSON mảng EventInput (src/lib/events.ts); "" = không có lễ thêm */
  "extraEvents",
  "coupleStory",
  "timeline",
  /** "vi" | "en" | "both" */
  "lang",
  "messageEn",
  "coupleStoryEn",
  "dressCodeEn",
  "eventTitleEn",
  "groomBankBin",
  "groomBankAccount",
  "groomBankHolder",
  "brideBankBin",
  "brideBankAccount",
  "brideBankHolder",
  "groomQrKey",
  "brideQrKey",
  /** Danh sách phát: "trackId1,trackId2" (bảng WeddingTrack, không phải cột của Wedding) */
  "tracks",
  /** "1" | "0" */
  "songRequests",
  /** "1" | "0" */
  "musicShuffle",
  /** "auto" | "coverflow" | "flip" (src/lib/album.ts) */
  "albumStyle",
  /** Số giây tự chuyển ảnh, "0" = không tự chuyển */
  "albumSeconds",
  /** Tự thiết kế: JSON (src/templates/design.ts), "" = theo mẫu */
  "design",
] as const;

export type WeddingFormField = (typeof WEDDING_FORM_FIELDS)[number];
export type WeddingFormValues = Record<WeddingFormField, string>;

export function emptyWeddingForm(): WeddingFormValues {
  const values = Object.fromEntries(WEDDING_FORM_FIELDS.map((k) => [k, ""])) as WeddingFormValues;
  values.templateId = DEFAULT_TEMPLATE_ID;
  values.timeline = "17:30 Đón khách\n18:00 Làm lễ\n18:30 Khai tiệc";
  values.eventTitle = "Lễ Thành Hôn";
  values.eventSide = "both";
  values.songRequests = "1";
  values.musicShuffle = "0";
  // Thiệp mới: ẩn khách sạn, chỉ bật khi có khách ở xa
  values.hotelShown = "0";
  values.albumStyle = "auto";
  values.lang = "vi";
  values.albumSeconds = String(ALBUM_SECONDS_DEFAULT);
  return values;
}

/** `trackIds`: danh sách phát hiện tại theo thứ tự */
export function weddingToForm(w: Wedding, trackIds: string[] = []): WeddingFormValues {
  const values = emptyWeddingForm();
  const row = w as unknown as Record<string, unknown>;
  for (const k of WEDDING_FORM_FIELDS) {
    const v = row[k];
    if (typeof v === "string") values[k] = v;
  }
  values.eventDate = toVietnamInputValue(w.eventDate);
  values.timeline = timelineToText(w.timeline);
  values.extraEvents = extraEventsToForm(w.extraEvents);
  values.dressColors = w.dressColors.join(",");
  values.tracks = trackIds.join(",");
  values.songRequests = w.songRequests ? "1" : "0";
  values.musicShuffle = w.musicShuffle ? "1" : "0";
  // Thiệp cũ chưa nhập khách sạn thì công tắc tắt (mục này vốn không hiện)
  values.hotelShown = w.hotelShown && w.hotelName ? "1" : "0";
  values.albumSeconds = String(w.albumSeconds);
  values.design = w.design ? JSON.stringify(w.design) : "";
  return values;
}

/**
 * Giá trị điền sẵn cho thiệp mới từ một thiệp cũ của chính người đó: mọi thông tin đã nhập (tên, gia đình,
 * ngày giờ, địa điểm, lời mời, lịch trình, trang phục, tài khoản mừng cưới, ảnh QR…), trừ mẫu thiệp
 * (giữ mặc định / mẫu vừa chọn) và danh sách nhạc (nhạc tự tải gắn với thiệp cũ). Ảnh thuộc từng thiệp nên không chép.
 * Ảnh QR ngân hàng chỉ chép khi nằm trong thư mục của chính chủ (`qr/{ownerId}/…`).
 */
export function prefillFromWedding(w: Wedding, ownerId: string): WeddingFormValues {
  const values = weddingToForm(w);
  values.templateId = DEFAULT_TEMPLATE_ID;
  values.tracks = "";
  // Thiết kế riêng đi kèm mẫu của thiệp cũ
  values.design = "";
  const sec = (w.sectionPhotos && typeof w.sectionPhotos === "object" && !Array.isArray(w.sectionPhotos) ? w.sectionPhotos : {}) as Record<string, { qrKey?: unknown } | undefined>;
  for (const side of ["groom", "bride"] as const) {
    const key = sec[`${side}Qr`]?.qrKey;
    if (typeof key === "string" && key.startsWith(`qr/${ownerId}/`)) values[`${side}QrKey`] = key;
  }
  return values;
}
