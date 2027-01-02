"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { saveBooking } from "@/app/actions/booking";
import { BOOKING_LIMITS, formatVnd, parseMoney, TIME_SLOTS } from "@/lib/booking";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import type { L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

export type BookingInitial = {
  id?: string;
  isBlock: boolean;
  title: string;
  service: string;
  clientName: string;
  clientPhone: string;
  /** Email nhận nhắc lịch hôm trước (trống = lấy email trong hồ sơ khách) */
  clientEmail?: string;
  location: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  priceVnd: string;
  depositVnd: string;
  depositPaid: boolean;
  note: string;
  /** Yêu cầu của khách: chỉ đọc */
  clientNote?: string | null;
};

type Slot = (typeof TIME_SLOTS)[number]["key"] | "ca-ngay" | "tuy-chinh";

function slotOf(allDay: boolean, start: string, end: string): Slot {
  if (allDay) return "ca-ngay";
  return TIME_SLOTS.find((s) => s.start === start && s.end === end)?.key ?? "tuy-chinh";
}

function Field({ label, error, hint, children, className = "" }: { label: string; error?: string[]; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {error?.length ? <span className="mt-1 block text-xs text-red-600">{error[0]}</span> : hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

const chip = (on: boolean) =>
  `rounded-lg px-3.5 py-2 text-sm font-semibold transition ${on ? "bg-rose-500 text-white shadow-sm" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300"}`;

/**
 * Thêm / sửa lịch hẹn hoặc khoảng bận riêng, làm cho thao tác trên điện thoại: chọn buổi bằng một chạm,
 * chọn dịch vụ bằng chip, gõ tiền tắt ("8tr", "800k"), cọc nhanh 30% / 50%; ô ít dùng gom vào "Thêm chi tiết".
 * services: loại việc gợi ý từ chuyên môn của Studio.
 */
export function BookingForm({ initial, services }: { initial: BookingInitial; services: L[] }) {
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(saveBooking, {});
  const sv = state.values as Record<string, string> | undefined;
  const flag = (k: keyof BookingInitial) => (sv ? sv[k] === "on" : !!initial[k]);
  const val = (k: keyof BookingInitial) => (sv ? (sv[k] ?? "") : String(initial[k] ?? ""));
  const e = state.errors ?? {};
  const conflict = sv?.conflict === "1";

  const [isBlock, setIsBlock] = useState(flag("isBlock"));
  const [slot, setSlot] = useState<Slot>(slotOf(flag("allDay"), val("startTime"), val("endTime")));
  const [multiDay, setMultiDay] = useState(!!val("endDate"));
  const [service, setService] = useState(val("service"));
  const [price, setPrice] = useState(val("priceVnd"));
  const [deposit, setDeposit] = useState(val("depositVnd"));
  const preset = TIME_SLOTS.find((s) => s.key === slot);
  const priceN = parseMoney(price);
  const depositN = parseMoney(deposit);
  const showMore = !!(val("title") || val("location") || val("note")) || !!(e.title || e.location || e.note);

  return (
    <form
      // Gọi action trong transition: React không reset form khi có lỗi
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {isBlock && <input type="hidden" name="isBlock" value="on" />}
      {slot === "ca-ngay" && <input type="hidden" name="allDay" value="on" />}
      {preset && (
        <>
          <input type="hidden" name="startTime" value={preset.start} />
          <input type="hidden" name="endTime" value={preset.end} />
        </>
      )}

      {!initial.id && (
        <div className="ui-seg ui-seg-full text-sm">
          <button type="button" aria-pressed={!isBlock} onClick={() => setIsBlock(false)} className="flex-1">
            <Icon name="camera" /> {tr("Lịch hẹn", "Booking")}
          </button>
          <button type="button" aria-pressed={isBlock} onClick={() => setIsBlock(true)} className="flex-1">
            <Icon name="ban" /> {tr("Bận riêng", "Busy")}
          </button>
        </div>
      )}

      {state.message && !state.ok && <p className={`rounded-xl px-4 py-3 text-sm ${conflict ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-red-50 text-red-700"}`}>{state.message}</p>}
      {conflict && (
        <label className="flex items-center gap-2 rounded-xl bg-amber-50/60 px-4 py-2 text-sm font-semibold text-amber-900">
          <input type="checkbox" name="force" className="h-4 w-4 accent-amber-600" /> {tr("Vẫn lưu dù trùng lịch", "Save anyway despite the overlap")}
        </label>
      )}
      {initial.clientNote && (
        <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <b>{tr("Khách nhắn:", "Client message:")}</b> {initial.clientNote}
        </p>
      )}

      {!isBlock && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={tr("Khách", "Client")} error={e.clientName ?? e.title}>
            <input name="clientName" defaultValue={val("clientName")} maxLength={80} autoComplete="off" className="field-input" placeholder="Tuấn & Lan" />
          </Field>
          <Field label={tr("SĐT / Zalo", "Phone / Zalo")} error={e.clientPhone}>
            <input name="clientPhone" defaultValue={val("clientPhone")} inputMode="tel" autoComplete="off" className="field-input" placeholder="0901234567" />
          </Field>
        </div>
      )}
      {isBlock && (
        <Field label={tr("Lý do (chỉ bạn thấy)", "Reason (only you see it)")} error={e.title}>
          <input name="title" defaultValue={val("title")} maxLength={BOOKING_LIMITS.title} className="field-input" placeholder={tr("VD: Nghỉ phép, về quê", "E.g. Day off, family trip")} />
        </Field>
      )}

      {/* Ngày + buổi */}
      <div className="space-y-3 rounded-2xl bg-stone-50 p-3.5">
        <div className={`grid grid-cols-1 ${multiDay ? "gap-3 sm:grid-cols-2" : "gap-1.5"}`}>
          <Field label={multiDay ? tr("Từ ngày", "From") : tr("Ngày", "Date")} error={e.startDate}>
            <input type="date" name="startDate" defaultValue={val("startDate")} required className="field-input" />
          </Field>
          {multiDay ? (
            <Field label={tr("Đến ngày", "To")} error={e.endDate}>
              <input type="date" name="endDate" defaultValue={val("endDate")} className="field-input" />
            </Field>
          ) : (
            <button type="button" onClick={() => setMultiDay(true)} className="justify-self-start py-1 text-left text-xs font-semibold text-rose-600">
              + {tr("Kéo dài nhiều ngày", "Spans several days")}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {TIME_SLOTS.map((s) => (
            <button key={s.key} type="button" onClick={() => setSlot(s.key)} className={chip(slot === s.key)}>
              {tr(s.label, s.en)}{" "}
              <span className="font-normal opacity-75">
                {s.start}–{s.end}
              </span>
            </button>
          ))}
          <button type="button" onClick={() => setSlot("ca-ngay")} className={chip(slot === "ca-ngay")}>
            {tr("Cả ngày", "All day")}
          </button>
          <button type="button" onClick={() => setSlot("tuy-chinh")} className={chip(slot === "tuy-chinh")}>
            {tr("Giờ khác…", "Other time…")}
          </button>
        </div>
        {slot === "tuy-chinh" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr("Bắt đầu", "Start")} error={e.startTime}>
              <input type="time" name="startTime" defaultValue={val("startTime") || "08:00"} step={900} className="field-input" />
            </Field>
            <Field label={tr("Kết thúc", "End")} error={e.endTime} hint={tr("Trống = +2 giờ", "Empty = +2 hours")}>
              <input type="time" name="endTime" defaultValue={val("endTime")} step={900} className="field-input" />
            </Field>
          </div>
        )}
        {slot !== "tuy-chinh" && (e.startTime || e.endTime) && <p className="text-xs text-red-600">{(e.startTime ?? e.endTime)![0]}</p>}
      </div>

      {!isBlock && (
        <>
          {/* Dịch vụ: chạm chip hoặc gõ */}
          <div>
            <span className="field-label">{tr("Dịch vụ", "Service")}</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {services.slice(0, 8).map((sv) => {
                const s = tr(sv);
                return (
                <button key={sv.vi} type="button" onClick={() => setService(service === s ? "" : s)} className={`${chip(service === s)} !px-3 !py-1.5 !text-xs`}>
                  {s}
                </button>
                );
              })}
            </div>
            <input name="service" value={service} onChange={(ev) => setService(ev.target.value)} maxLength={80} className="field-input mt-2" aria-label={tr("Hoặc gõ: Chụp phóng sự cưới…", "Or type: Wedding reportage…")} placeholder={tr("Hoặc gõ: Chụp phóng sự cưới…", "Or type: Wedding reportage…")} />
          </div>

          {/* Tiền: gõ tắt 8tr / 800k */}
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr("Giá", "Price")} error={e.priceVnd} hint={priceN != null && !Number.isNaN(priceN) ? `= ${formatVnd(priceN)}` : tr("Gõ 8tr, 800k…", "Type 8tr, 800k…")}>
              <input name="priceVnd" value={price} onChange={(ev) => setPrice(ev.target.value)} inputMode="decimal" autoComplete="off" className="field-input" placeholder="8tr" />
            </Field>
            <Field label={tr("Cọc", "Deposit")} error={e.depositVnd} hint={depositN != null && !Number.isNaN(depositN) ? `= ${formatVnd(depositN)}` : undefined}>
              <input name="depositVnd" value={deposit} onChange={(ev) => setDeposit(ev.target.value)} inputMode="decimal" autoComplete="off" className="field-input" placeholder="2tr" />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {priceN != null &&
              !Number.isNaN(priceN) &&
              priceN > 0 &&
              [30, 50].map((p) => (
                <button key={p} type="button" onClick={() => setDeposit(String(Math.round((priceN * p) / 100 / 1000) * 1000))} className={`${chip(false)} !px-3 !py-1 !text-xs`}>
                  {tr("Cọc", "Deposit")} {p}%
                </button>
              ))}
            <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-stone-700">
              <input type="checkbox" name="depositPaid" defaultChecked={flag("depositPaid")} className="h-5 w-5 accent-emerald-600" />
              {tr("Đã nhận cọc", "Deposit received")}
            </label>
          </div>

          <details open={showMore} className="group rounded-2xl ring-1 ring-stone-200">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-stone-600 group-open:border-b group-open:border-stone-100">
              <Icon name="plus" /> {tr("Thêm chi tiết", "More details")} <span className="font-normal text-stone-400">{tr("(địa điểm, email khách, tên lịch, ghi chú)", "(place, client email, title, notes)")}</span>
            </summary>
            <div className="space-y-3 p-4">
              <Field label={tr("Địa điểm", "Location")} error={e.location}>
                <input name="location" defaultValue={val("location")} maxLength={200} className="field-input" placeholder={tr("VD: Nhà hàng Riverside, Q.7", "E.g. Riverside Restaurant, District 7")} />
              </Field>
              {!isBlock && (
                <Field label={tr("Email khách", "Client email")} error={e.clientEmail} hint={tr("Khách nhận email nhắc lịch kèm link lịch hẹn lúc 20:00 hôm trước", "The client gets a reminder email with the appointment link at 8pm the day before")}>
                  <input type="email" name="clientEmail" defaultValue={val("clientEmail")} maxLength={120} autoComplete="off" className="field-input" placeholder="ten@gmail.com" />
                </Field>
              )}
              <Field label={tr("Tên lịch", "Title")} error={e.title} hint={tr("Trống = dùng tên khách", "Empty = client name")}>
                <input name="title" defaultValue={val("title")} maxLength={BOOKING_LIMITS.title} className="field-input" placeholder={tr("VD: Pre-wedding Đà Lạt", "E.g. Da Lat pre-wedding")} />
              </Field>
              <Field label={tr("Ghi chú riêng", "Private note")} error={e.note} hint={tr("Chỉ bạn thấy: concept, ê-kíp, đồ cần mang…", "Only you see it: concept, crew, gear to bring…")}>
                <textarea name="note" defaultValue={val("note")} rows={3} maxLength={BOOKING_LIMITS.text} className="field-input resize-y" />
              </Field>
            </div>
          </details>
        </>
      )}
      {isBlock && (
        <Field label={tr("Ghi chú", "Note")} error={e.note}>
          <textarea name="note" defaultValue={val("note")} rows={2} maxLength={BOOKING_LIMITS.text} className="field-input resize-y" />
        </Field>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full justify-center py-3 text-base">
        {pending ? tr("Đang lưu…", "Saving…") : initial.id ? tr("Lưu thay đổi", "Save changes") : isBlock ? tr("Chặn khoảng thời gian này", "Block this time") : tr("＋ Thêm vào lịch", "＋ Add to calendar")}
      </button>
    </form>
  );
}
