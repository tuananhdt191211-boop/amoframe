"use client";

import { useActionState, useEffect, useState } from "react";
import { requestBooking } from "@/app/actions/booking";
import { formatDay, monthGrid, monthLabel, shiftMonth, WEEKDAYS, WEEKDAYS_EN } from "@/lib/booking";
import type { L } from "@/components/T";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";

/**
 * Lịch trống công khai + form gửi yêu cầu đặt lịch. Khách chỉ thấy ngày trống / còn ít / kín.
 * today, until: do server tính (giờ VN) để HTML server và client khớp nhau.
 */
/** Nút "Đặt gói này" trong bảng giá phát sự kiện này (detail = tên gói) để form đặt lịch chọn sẵn gói */
export const PICK_PACKAGE_EVENT = "studio:pick-package";

export function BookingWidget({
  username,
  today,
  until,
  full,
  few,
  note,
  services,
  packages = [],
}: {
  username: string;
  today: string;
  until: string;
  full: string[];
  few: string[];
  note: string | null;
  services: L[];
  /** Gói trong bảng giá: thêm vào ô "Dịch vụ"; nút "Đặt gói này" chọn sẵn gói (sự kiện PICK_PACKAGE_EVENT) */
  packages?: { name: string; price: string }[];
}) {
  const lang = useSiteLang();
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(requestBooking.bind(null, username), {});
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState<string | null>(state.values?.date ?? null);
  const fullSet = new Set(full);
  const fewSet = new Set(few);
  const lastMonth = until.slice(0, 7);
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const [service, setService] = useState(v.service ?? "");
  useEffect(() => {
    const pick = (ev: Event) => setService((ev as CustomEvent<string>).detail);
    window.addEventListener(PICK_PACKAGE_EVENT, pick);
    return () => window.removeEventListener(PICK_PACKAGE_EVENT, pick);
  }, []);

  if (state.ok) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-6 text-center ring-1 ring-emerald-200">
        <p className="text-3xl" aria-hidden>
          <Icon name="sparkle" />
        </p>
        <p className="mt-2 font-semibold text-emerald-900">{state.message}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, -1))}
            disabled={month <= today.slice(0, 7)}
            className="rounded-full px-3 py-1 text-lg hover:bg-stone-100 disabled:opacity-30"
            aria-label={tr("Tháng trước", "Previous month")}
          >
            ‹
          </button>
          <p className="font-bold text-stone-900">{monthLabel(month, lang)}</p>
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={month >= lastMonth}
            className="rounded-full px-3 py-1 text-lg hover:bg-stone-100 disabled:opacity-30"
            aria-label={tr("Tháng sau", "Next month")}
          >
            ›
          </button>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-stone-500">
          {(lang === "en" ? WEEKDAYS_EN : WEEKDAYS).map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {monthGrid(month).map((k, i) => {
            if (!k) return <span key={i} />;
            const out = k < today || k >= until;
            const isFull = fullSet.has(k);
            const disabled = out || isFull;
            return (
              <button
                key={k}
                type="button"
                disabled={disabled}
                onClick={() => setDate(k)}
                aria-pressed={date === k}
                title={isFull ? tr("Đã kín lịch", "Fully booked") : fewSet.has(k) ? tr("Còn ít chỗ", "Few slots left") : out ? undefined : tr("Còn trống", "Available")}
                className={`relative aspect-square rounded-xl text-sm font-semibold transition ${
                  date === k
                    ? "bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow"
                    : out
                      ? "text-stone-300"
                      : isFull
                        ? "bg-stone-100 text-stone-400 line-through"
                        : "bg-white text-stone-800 ring-1 ring-stone-200 hover:ring-rose-300"
                }`}
              >
                {Number(k.slice(8))}
                {!disabled && fewSet.has(k) && date !== k && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-amber-400" />}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-500">
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-white ring-1 ring-stone-200" /> {tr("Còn trống", "Available")}
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> {tr("Còn ít chỗ", "Few slots left")}
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-stone-100" /> {tr("Đã kín", "Fully booked")}
          </span>
        </p>
        {note && <p className="mt-4 rounded-xl bg-rose-50/70 px-4 py-3 text-sm text-stone-700"><Icon name="pin" /> {note}</p>}
      </div>

      <form action={action} className="space-y-3">
        <input type="hidden" name="date" value={date ?? ""} />
        {/* Bẫy bot */}
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <div className={`rounded-xl px-4 py-3 text-sm ${date ? "bg-rose-50 text-rose-800" : "bg-stone-50 text-stone-500"}`}>
          {date ? (
            <>
              {tr("Ngày đã chọn", "Selected day")}: <b>{formatDay(date, lang)}</b>
            </>
          ) : (
            tr("Chọn một ngày còn trống trên lịch", "Pick an available day on the calendar")
          )}
        </div>
        {e.date && <p className="text-sm text-red-600">{e.date[0]}</p>}
        {state.message && !state.ok && <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{state.message}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">{tr("Giờ mong muốn", "Preferred time")}</span>
            <input type="time" name="time" step={900} defaultValue={v.time} className="field-input" />
            <span className="mt-1 block text-xs text-stone-500">{tr("Trống = cả ngày / linh hoạt", "Empty = all day / flexible")}</span>
          </label>
          <label className="block">
            <span className="field-label">{tr("Dịch vụ", "Service")}</span>
            <select name="service" value={service} onChange={(ev) => setService(ev.target.value)} className="field-input">
              <option value="">{tr("Chọn (không bắt buộc)", "Choose (optional)")}</option>
              {packages.length > 0 && (
                <optgroup label={tr("Gói trong bảng giá", "Packages")}>
                  {packages.map((p) => (
                    <option key={p.name} value={p.name.slice(0, 80)}>
                      {p.name} · {p.price}
                    </option>
                  ))}
                </optgroup>
              )}
              {services.map((s) => (
                <option key={s.vi} value={s.vi}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">{tr("Tên của bạn", "Your name")}</span>
            <input name="name" required maxLength={80} defaultValue={v.name} className="field-input" />
            {e.name && <span className="mt-1 block text-xs text-red-600">{e.name[0]}</span>}
          </label>
          <label className="block">
            <span className="field-label">{tr("Số điện thoại / Zalo", "Phone / Zalo")}</span>
            <input name="phone" required inputMode="tel" defaultValue={v.phone} className="field-input" />
            {e.phone && <span className="mt-1 block text-xs text-red-600">{e.phone[0]}</span>}
          </label>
        </div>
        <label className="block">
          <span className="field-label">{tr("Địa điểm (nếu có)", "Location (optional)")}</span>
          <input name="location" maxLength={200} defaultValue={v.location} className="field-input" placeholder={tr("VD: Tiệc cưới tại Hà Nội", "E.g. wedding party in Hanoi")} />
        </label>
        <label className="block">
          <span className="field-label">{tr("Lời nhắn", "Message")}</span>
          <textarea name="note" rows={3} maxLength={1000} defaultValue={v.note} className="field-input resize-y" placeholder={tr("Concept, số người, ngân sách dự kiến…", "Concept, number of people, expected budget…")} />
        </label>
        <button type="submit" disabled={pending || !date} className="btn-primary w-full justify-center disabled:opacity-50">
          {pending ? tr("Đang gửi…", "Sending…") : tr("Gửi yêu cầu đặt lịch", "Send booking request")}
        </button>
        <p className="text-xs text-stone-500">{tr("Đây là yêu cầu, chưa phải lịch đã chốt. Studio sẽ liên hệ để xác nhận giá và giờ.", "This is a request, not a confirmed booking. The studio will contact you to confirm the price and time.")}</p>
      </form>
    </div>
  );
}
