"use client";

import { useRef, useState } from "react";
import { FieldErrors } from "@/components/ui";
import { formatWeddingDate, formatWeddingTime, parseVietnamDateTime } from "@/lib/dates";
import { MAX_EXTRA_EVENTS, eventId, SIDES, SIDES_EN, type EventInput, type Side } from "@/lib/events";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { formatLunarDate } from "@/lib/lunar";
import { SectionPhotoField, type PickerPhotoItem } from "@/components/SectionPhotoField";
import type { SectionPhotosMap, SectionPhotoSlot } from "@/lib/section-photos";

type Item = EventInput & { key: number };

type Props = {
  /** JSON mảng EventInput ("" = chưa có lễ thêm) */
  defaultValue: string;
  errors?: string[];
  /** Báo form cha làm mới khung xem trước */
  onChange: () => void;
  /** Địa chỉ nhà trai / nhà gái đã điền ở bước Cặp đôi, để điền sẵn cho lễ tại tư gia */
  familyAddress: (side: "groom" | "bride") => string;
  weddingId?: string;
  photos?: PickerPhotoItem[];
  sectionPhotos?: SectionPhotosMap;
  /** Báo tên các lễ hiện có (theo thứ tự, ô ảnh `event:<i>`) cho bảng "Tất cả ảnh trên thiệp" ở bước Album */
  onEvents?: (titles: string[]) => void;
};

const PRESETS: { label: string; labelEn: string; make: (addr: Props["familyAddress"]) => EventInput }[] = [
  {
    label: "Lễ Vu Quy (nhà gái)",
    labelEn: "Bride's family ceremony",
    make: (addr) => ({ title: "Lễ Vu Quy", date: "", venueName: "Tư gia nhà gái", venueAddress: addr("bride"), mapUrl: "", side: "bride" }),
  },
  {
    label: "Lễ Thành Hôn (nhà trai)",
    labelEn: "Wedding at the groom's home",
    make: (addr) => ({ title: "Lễ Thành Hôn", date: "", venueName: "Tư gia nhà trai", venueAddress: addr("groom"), mapUrl: "", side: "groom" }),
  },
  {
    label: "Tiệc cưới",
    labelEn: "Reception",
    make: () => ({ title: "Tiệc Cưới", date: "", venueName: "", venueAddress: "", mapUrl: "", side: "both" }),
  },
  {
    label: "Lễ khác",
    labelEn: "Other",
    make: () => ({ title: "", date: "", venueName: "", venueAddress: "", mapUrl: "", side: "both" }),
  },
];

/** Mã ngẫu nhiên cho lễ mới: câu trả lời của khách bám theo mã, không theo tên hay thứ tự */
const newEventId = () => `e${Math.random().toString(36).slice(2, 10)}`;

function parse(value: string): Item[] {
  try {
    const list = JSON.parse(value || "[]");
    return Array.isArray(list) ? list.slice(0, MAX_EXTRA_EVENTS).map((e, i) => ({ ...e, id: eventId(e?.id, i), key: i })) : [];
  } catch {
    return [];
  }
}

/**
 * Các lễ ngoài lễ chính, VD lễ Vu Quy ở nhà gái và lễ Thành Hôn ở nhà trai khác ngày, khác nơi.
 * Gửi lên form qua input ẩn name="extraEvents" (JSON). Ô nhập không có name nhưng vẫn `required`,
 * nên trình duyệt chặn gửi khi còn trống (form cha mở đúng bước và chỉ ô thiếu).
 */
export function EventsEditor({ defaultValue, errors, onChange, familyAddress, weddingId, photos, sectionPhotos, onEvents }: Props) {
  const [items, setItems] = useState(() => parse(defaultValue));
  const nextKey = useRef(items.length);
  const tr = useTr();
  const ui = useSiteLang();

  const update = (next: Item[]) => {
    setItems(next);
    onEvents?.(next.map((e) => e.title));
    onChange(); // debounce ở form cha: đọc input ẩn sau khi đã render giá trị mới
  };
  const set = (key: number, patch: Partial<EventInput>) => update(items.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const add = (e: EventInput) => update([...items, { ...e, id: newEventId(), key: nextKey.current++ }]);
  const json = items.length
    ? JSON.stringify(
        items.map(({ id, title, date, venueName, venueAddress, mapUrl, side }) => ({ id, title, date, venueName, venueAddress, mapUrl, side })),
      )
    : "";

  return (
    <div className="space-y-4">
      <input type="hidden" name="extraEvents" value={json} />

      {items.map((e, i) => {
        const date = parseVietnamDateTime(e.date);
        return (
          <fieldset key={e.key} className="rounded-xl border border-stone-200 p-4">
            <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
              {tr("Lễ thêm", "Extra ceremony")} {i + 1}
              <button
                type="button"
                onClick={() => update(items.filter((x) => x.key !== e.key))}
                className="text-xs font-normal text-red-600 hover:underline"
              >
                {tr("Xóa lễ này", "Remove")}
              </button>
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">{tr("Tên lễ *", "Ceremony name *")}</span>
                <input
                  value={e.title}
                  onChange={(ev) => set(e.key, { title: ev.target.value })}
                  required
                  maxLength={40}
                  list="event-titles"
                  placeholder="Lễ Vu Quy"
                  className="field-input"
                />
              </label>
              <label className="block">
                <span className="field-label">{tr("Dành cho", "For")}</span>
                <select value={e.side} onChange={(ev) => set(e.key, { side: ev.target.value as Side })} className="field-input">
                  {SIDES.map(([v, label]) => (
                    <option key={v} value={v}>
                      {ui === "en" ? SIDES_EN[v] : label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">{tr("Ngày giờ *", "Date and time *")}</span>
                <input
                  type="datetime-local"
                  value={e.date}
                  onChange={(ev) => set(e.key, { date: ev.target.value })}
                  required
                  className="field-input"
                />
                {date && (
                  <span className="mt-1 block text-xs text-stone-600">
                    <span className="capitalize">{formatWeddingDate(date, ui)}</span> {tr("lúc", "at")} {formatWeddingTime(date)} · {tr("Âm lịch:", "Lunar:")}{" "}
                    {formatLunarDate(date)}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="field-label">{tr("Địa điểm *", "Venue *")}</span>
                <input
                  value={e.venueName}
                  onChange={(ev) => set(e.key, { venueName: ev.target.value })}
                  required
                  maxLength={120}
                  placeholder="Tư gia nhà gái"
                  className="field-input"
                />
              </label>
              <label className="block">
                <span className="field-label">{tr("Địa chỉ *", "Address *")}</span>
                <input
                  value={e.venueAddress}
                  onChange={(ev) => set(e.key, { venueAddress: ev.target.value })}
                  required
                  maxLength={250}
                  className="field-input"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">{tr("Link Google Maps", "Google Maps link")}</span>
                <input
                  type="url"
                  value={e.mapUrl}
                  onChange={(ev) => set(e.key, { mapUrl: ev.target.value })}
                  maxLength={500}
                  placeholder={tr("https://maps.app.goo.gl/... (không bắt buộc)", "https://maps.app.goo.gl/... (optional)")}
                  className="field-input"
                />
              </label>
              {weddingId && photos && (
                <div className="sm:col-span-2">
                  <SectionPhotoField
                    weddingId={weddingId}
                    slotKey={`event:${i}`}
                    label={tr("Ảnh riêng cho lễ này", "Photo for this ceremony")}
                    photos={photos}
                    value={(sectionPhotos?.[`event:${i}`] as SectionPhotoSlot | null) ?? null}
                  />
                </div>
              )}
            </div>
          </fieldset>
        );
      })}

      <FieldErrors errors={errors} />

      {items.length < MAX_EXTRA_EVENTS && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold text-stone-700">+ {tr("Thêm lễ:", "Add a ceremony:")}</span>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => add(p.make(familyAddress))}
              className="rounded-full border border-dashed border-stone-400 px-3 py-1 text-sm text-stone-700 hover:border-brand hover:text-brand"
            >
              {ui === "en" ? p.labelEn : p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
