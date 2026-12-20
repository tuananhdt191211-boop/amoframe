import "server-only";
import { inflateRawSync } from "node:zlib";
import type { z } from "zod";
import { DEFAULT_TEMPLATE_ID, isTemplateId } from "@/templates";
import type { InvitationData } from "@/templates/Invitation";
import { parseDesign } from "@/templates/design";
import { ALBUM_SECONDS_DEFAULT } from "./album";
import { parseVietnamDateTime } from "./dates";
import { MAX_EXTRA_EVENTS, isSide } from "./events";
import { weddingBase } from "./validation";
import { WEDDING_FORM_FIELDS } from "./wedding-form";

/** Giải ?d= của /preview (xem src/lib/draft.ts). Hỏng hoặc quá lớn thì coi như form trống. */
export function decodeDraft(d: string): Record<string, string> {
  if (!d || d.length > 40_000) return {};
  try {
    const json = inflateRawSync(Buffer.from(d, "base64url"), { maxOutputLength: 128 * 1024 }).toString("utf8");
    const obj: unknown = JSON.parse(json);
    if (!obj || typeof obj !== "object") return {};
    const out: Record<string, string> = {};
    for (const k of WEDDING_FORM_FIELDS) {
      const v = (obj as Record<string, unknown>)[k];
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Lễ thêm đang điền dở: lễ chưa chọn ngày thì bỏ qua, ô trống dùng chữ minh họa (dạng Json như trong DB) */
function draftEvents(json: string | undefined) {
  let list: unknown;
  try {
    list = JSON.parse(json || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_EXTRA_EVENTS).flatMap((e) => {
    const date = parseVietnamDateTime(typeof e?.date === "string" ? e.date : "");
    if (!date) return [];
    const str = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 250) : fallback);
    return [
      {
        title: str(e.title, "Lễ cưới"),
        date: date.toISOString(),
        venueName: str(e.venueName, "Địa điểm"),
        venueAddress: str(e.venueAddress, "Địa chỉ"),
        mapUrl: typeof e.mapUrl === "string" && /^https?:\/\//.test(e.mapUrl) ? e.mapUrl : null,
        side: isSide(e.side) ? e.side : "both",
      },
    ];
  });
}

/** Ngày minh họa khi chưa chọn ngày: 18:00 khoảng 3 tháng nữa */
function sampleDate() {
  const d = new Date(Date.now() + 90 * 86400_000);
  d.setUTCHours(11, 0, 0, 0); // 18:00 giờ Việt Nam
  return d;
}

/**
 * Form đang điền dở -> dữ liệu thiệp để xem trước. Khác với lúc lưu: trường sai/thiếu không báo lỗi
 * mà dùng giá trị trống hoặc chữ minh họa, để khung xem trước luôn hiện được.
 */
export function draftToInvitation(raw: Record<string, string>) {
  const s = weddingBase.shape;
  const p = <T>(schema: z.ZodType<T>, value: string | undefined, fallback: T): T => {
    const r = schema.safeParse(value ?? "");
    return r.success ? r.data : fallback;
  };
  const text = (k: string, fallback: string, max = 120) => (raw[k] ?? "").trim().slice(0, max) || fallback;

  const data: Omit<InvitationData, "wishes" | "photos" | "groomPhotoId" | "bridePhotoId" | "tracks"> = {
    groomName: text("groomName", "Chú rể", 60),
    brideName: text("brideName", "Cô dâu", 60),
    eventTitle: p(s.eventTitle, raw.eventTitle, "Lễ Thành Hôn"),
    eventDate: parseVietnamDateTime(raw.eventDate ?? "") ?? sampleDate(),
    venueName: text("venueName", "Tên nhà hàng / địa điểm"),
    venueAddress: text("venueAddress", "Địa chỉ tổ chức", 250),
    mapUrl: p(s.mapUrl, raw.mapUrl, null),
    message: p(s.message, raw.message, null),
    coupleStory: p(s.coupleStory, raw.coupleStory, null),
    messageEn: p(s.messageEn, raw.messageEn, null),
    coupleStoryEn: p(s.coupleStoryEn, raw.coupleStoryEn, null),
    dressCodeEn: p(s.dressCodeEn, raw.dressCodeEn, null),
    eventTitleEn: p(s.eventTitleEn, raw.eventTitleEn, null),
    groomFather: p(s.groomFather, raw.groomFather, null),
    groomMother: p(s.groomMother, raw.groomMother, null),
    groomFamilyAddress: p(s.groomFamilyAddress, raw.groomFamilyAddress, null),
    brideFather: p(s.brideFather, raw.brideFather, null),
    brideMother: p(s.brideMother, raw.brideMother, null),
    brideFamilyAddress: p(s.brideFamilyAddress, raw.brideFamilyAddress, null),
    groomFamilyMapUrl: p(s.groomFamilyMapUrl, raw.groomFamilyMapUrl, null),
    brideFamilyMapUrl: p(s.brideFamilyMapUrl, raw.brideFamilyMapUrl, null),
    dressCode: p(s.dressCode, raw.dressCode, null),
    dressColors: p(s.dressColors, raw.dressColors, []),
    hotelName: p(s.hotelName, raw.hotelName, null),
    hotelAddress: p(s.hotelAddress, raw.hotelAddress, null),
    hotelUrl: p(s.hotelUrl, raw.hotelUrl, null),
    hotelShown: p(s.hotelShown, raw.hotelShown, false),
    timeline: p(s.timeline, raw.timeline, []),
    groomBankBin: p(s.groomBankBin, raw.groomBankBin, null),
    groomBankAccount: p(s.groomBankAccount, raw.groomBankAccount, null),
    groomBankHolder: p(s.groomBankHolder, raw.groomBankHolder, null),
    brideBankBin: p(s.brideBankBin, raw.brideBankBin, null),
    brideBankAccount: p(s.brideBankAccount, raw.brideBankAccount, null),
    brideBankHolder: p(s.brideBankHolder, raw.brideBankHolder, null),
  };

  return {
    extra: {
      eventSide: p(s.eventSide, raw.eventSide, "both"),
      extraEvents: draftEvents(raw.extraEvents),
    },
    /** Thiệp song ngữ xem trước bằng tiếng Việt; thiệp chỉ tiếng Anh xem bằng tiếng Anh */
    lang: p(s.lang, raw.lang, "vi") === "en" ? ("en" as const) : ("vi" as const),
    templateId: isTemplateId(raw.templateId ?? "") ? raw.templateId! : DEFAULT_TEMPLATE_ID,
    data,
    trackIds: p(s.tracks, raw.tracks, []),
    songRequests: p(s.songRequests, raw.songRequests, true),
    /** Xem trước luôn áp thiết kế riêng (gói chưa có quyền vẫn xem thử được) */
    design: parseDesign(raw.design ?? ""),
    album: {
      style: p(s.albumStyle, raw.albumStyle, "auto"),
      seconds: p(s.albumSeconds, raw.albumSeconds, ALBUM_SECONDS_DEFAULT),
    },
  };
}
