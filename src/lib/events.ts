import { toVietnamInputValue } from "./dates";

/**
 * Nhiều lễ cưới: lễ chính nằm ở các cột eventTitle/eventDate/venue... của Wedding, các lễ khác ở Wedding.extraEvents.
 * Mỗi lễ dành cho một bên khách: link /invite/{slug}?ben=nha-trai chỉ hiện lễ của nhà trai (và lễ chung).
 * Dùng được ở cả server lẫn client.
 */

export type Side = "both" | "groom" | "bride";

export const SIDES: [Side, string][] = [
  ["both", "Cả hai họ"],
  ["groom", "Khách nhà trai"],
  ["bride", "Khách nhà gái"],
];
export const SIDE_LABEL: Record<Side, string> = { both: "Hai họ", groom: "Nhà trai", bride: "Nhà gái" };
export const SIDES_EN: Record<Side, string> = { both: "Both families", groom: "Groom's family guests", bride: "Bride's family guests" };
export const SIDE_LABEL_EN: Record<Side, string> = { both: "Both families", groom: "Groom's family", bride: "Bride's family" };

/** Giá trị ?ben= trên link mời */
export const SIDE_PARAM: Record<Exclude<Side, "both">, string> = { groom: "nha-trai", bride: "nha-gai" };

export function sideFromParam(value: string | undefined): Exclude<Side, "both"> | undefined {
  if (value === SIDE_PARAM.groom) return "groom";
  if (value === SIDE_PARAM.bride) return "bride";
  return undefined;
}

export const isSide = (v: unknown): v is Side => v === "both" || v === "groom" || v === "bride";

export type WeddingEvent = {
  /** Mã cố định của lễ ("main" = lễ chính), giữ nguyên khi đổi tên / xóa lễ khác: Rsvp.events lưu mã này */
  id: string;
  title: string;
  date: Date;
  venueName: string;
  venueAddress: string;
  mapUrl: string | null;
  side: Side;
  /** Ô ảnh riêng của lễ trong Wedding.sectionPhotos: "event:main" cho lễ chính, "event:<i>" theo thứ tự lễ thêm trong form */
  photoSlot?: string;
};

/** Lễ phụ trong form: date là chuỗi datetime-local (giờ Việt Nam) */
export type EventInput = { id?: string; title: string; date: string; venueName: string; venueAddress: string; mapUrl: string; side: Side };

export const MAX_EXTRA_EVENTS = 4;

export const MAIN_EVENT_ID = "main";
export const EVENT_ID_RE = /^[a-z0-9]{1,12}$/;
/** Mã của lễ thêm thứ i: mã đã lưu, hoặc "x<i>" với lễ tạo trước khi có mã (form lưu lại đúng mã này) */
export function eventId(id: unknown, i: number) {
  return typeof id === "string" && EVENT_ID_RE.test(id) && id !== MAIN_EVENT_ID ? id : `x${i}`;
}

/** Đọc an toàn Wedding.extraEvents (Json, date là chuỗi ISO) */
export function readExtraEvents(value: unknown): WeddingEvent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((e, i) => {
    const date = new Date(typeof e?.date === "string" ? e.date : NaN);
    if (typeof e?.title !== "string" || Number.isNaN(date.getTime())) return [];
    return [
      {
        id: eventId(e.id, i),
        title: e.title,
        date,
        venueName: typeof e.venueName === "string" ? e.venueName : "",
        venueAddress: typeof e.venueAddress === "string" ? e.venueAddress : "",
        mapUrl: typeof e.mapUrl === "string" && e.mapUrl ? e.mapUrl : null,
        side: isSide(e.side) ? e.side : "both",
        photoSlot: `event:${i}`,
      },
    ];
  });
}

/** Giá trị cho form (input ẩn extraEvents): JSON các EventInput */
export function extraEventsToForm(value: unknown) {
  // Mã chỉ có mặt khi đã lưu: thêm mã suy ra ở đây sẽ làm bản nháp cũ trong trình duyệt bị coi là lệch với thiệp
  const stored = Array.isArray(value) ? new Set(value.map((e) => e?.id)) : new Set();
  const list: EventInput[] = readExtraEvents(value).map((e) => ({
    ...(stored.has(e.id) ? { id: e.id } : {}),
    title: e.title,
    date: toVietnamInputValue(e.date),
    venueName: e.venueName,
    venueAddress: e.venueAddress,
    mapUrl: e.mapUrl ?? "",
    side: e.side,
  }));
  return list.length ? JSON.stringify(list) : "";
}

type EventSource = {
  eventTitle: string;
  eventDate: Date;
  venueName: string;
  venueAddress: string;
  mapUrl: string | null;
  eventSide?: string;
  extraEvents?: unknown;
};

/**
 * Các lễ khách này được xem. `primary`: lễ hiện ở bìa, đếm ngược, khung ngày cưới (lễ chính nếu khách được mời,
 * không thì lễ sớm nhất của bên khách). `list`: mọi lễ khách được xem, xếp theo thời gian.
 */
export function eventsFor(data: EventSource, side?: Exclude<Side, "both">) {
  const main: WeddingEvent = {
    id: MAIN_EVENT_ID,
    title: data.eventTitle,
    date: data.eventDate,
    venueName: data.venueName,
    venueAddress: data.venueAddress,
    mapUrl: data.mapUrl,
    side: isSide(data.eventSide) ? data.eventSide : "both",
    photoSlot: "event:main",
  };
  const all = [main, ...readExtraEvents(data.extraEvents)];
  const visible = side ? all.filter((e) => e.side === "both" || e.side === side) : all;
  const list = [...(visible.length ? visible : all)].sort((a, b) => a.date.getTime() - b.date.getTime());
  const primary = visible.includes(main) || visible.length === 0 ? main : list[0];
  return { primary, list };
}
