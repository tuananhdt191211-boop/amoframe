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
  "dressCode",
  "dressColors",
  "hotelName",
  "hotelAddress",
  "hotelUrl",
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
  values.albumSeconds = String(w.albumSeconds);
  return values;
}
