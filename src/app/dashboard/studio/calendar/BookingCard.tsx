import Link from "next/link";
import { confirmMessage, dayKey, formatDay, formatVnd, googleCalendarUrl, rangeLabel, STATUS_META, timeOf, type BookingStatusKey } from "@/lib/booking";
import { BookingActions } from "./BookingActions";
import { AppointmentLinkButton, RescheduleNotice } from "./AppointmentLink";
import { PhoneCalendarButton } from "./PhoneCalendar";
import { SunLine } from "@/components/studio/SunLine";
import { Icon } from "@/components/MenuIcon";

export type BookingRow = {
  id: string;
  status: BookingStatusKey;
  isBlock: boolean;
  title: string;
  service: string | null;
  clientName: string | null;
  clientPhone: string | null;
  clientNote: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  priceVnd: number | null;
  depositVnd: number | null;
  depositPaid: boolean;
  note: string | null;
  fromGuest: boolean;
  cancelReason: string | null;
  /** Hợp đồng đã lập cho lịch này (nếu có) */
  contract?: { id: string } | null;
  /** Khách bấm "Tôi sẽ có mặt" / xin dời lịch trên link lịch hẹn */
  clientConfirmedAt?: Date | null;
  rescheduleNote?: string | null;
  rescheduleAt?: Date | null;
};

/** Một lịch trong danh sách: trạng thái, giờ, khách, tiền, liên hệ nhanh và các nút */
export function BookingCard({ b, showDate = false, studio, area, lang = "vi" }: { b: BookingRow; showDate?: boolean; studio: string; /** Khu vực của Studio: tính giờ vàng khi lịch chưa ghi địa điểm */ area?: string | null; lang?: "vi" | "en" }) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const st = STATUS_META[b.status];
  const phone = b.clientPhone?.replace(/[^\d+]/g, "");
  const past = b.endAt < new Date();
  const details = [b.service, b.clientName && `Khách: ${b.clientName}`, b.clientPhone && `ĐT: ${b.clientPhone}`, b.note].filter(Boolean).join("\n");

  return (
    <li className={`rounded-2xl border bg-white p-4 ${b.isBlock ? "border-dashed border-stone-300 bg-stone-50" : "border-stone-200"} ${b.status === "CANCELLED" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {b.isBlock ? (
          <span className="rounded-full bg-stone-800 px-2.5 py-0.5 font-semibold text-white"><Icon name="ban" /> {t("Bận riêng", "Busy")}</span>
        ) : (
          <span className={`rounded-full px-2.5 py-0.5 font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
        )}
        {b.fromGuest && <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">{t("Khách đặt qua web", "Booked online")}</span>}
        {b.status === "REQUEST" && past && <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">{t("Đã quá ngày", "Date passed")}</span>}
        {b.clientConfirmedAt && b.status === "CONFIRMED" && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"><Icon name="check" /> {t("Khách hẹn có mặt", "Client will attend")}</span>}
        <span className="font-semibold text-stone-700">
          {showDate && `${formatDay(dayKey(b.startAt), lang)} · `}
          {rangeLabel(b, lang)}
        </span>
      </div>
      <p className="mt-2 font-semibold text-stone-900">{b.title}</p>
      {!b.isBlock && (
        <div className="mt-1 space-y-0.5 text-sm text-stone-600">
          {b.service && <p><Icon name="tag" /> {b.service}</p>}
          {b.clientName && (
            <p>
              <Icon name="user" /> {b.clientName}
              {phone && (
                <>
                  {" · "}
                  <a href={`tel:${phone}`} className="font-semibold text-rose-600 hover:underline">
                    {b.clientPhone}
                  </a>
                  {" · "}
                  <a href={`https://zalo.me/${phone.replace(/^\+84/, "0")}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-600 hover:underline">
                    Zalo
                  </a>
                </>
              )}
            </p>
          )}
          {b.location && <p><Icon name="pin" /> {b.location}</p>}
          {b.status !== "CANCELLED" && !past && <SunLine b={b} fallback={area} lang={lang} className="text-amber-800" />}
          {b.priceVnd != null && (
            <p>
              <Icon name="wallet" /> {formatVnd(b.priceVnd)}
              {b.depositVnd != null && (
                <span className={b.depositPaid ? "text-emerald-700" : "text-amber-700"}>
                  {" "}
                  · {t("cọc", "deposit")} {formatVnd(b.depositVnd)} {b.depositPaid ? t("✓ đã nhận", "✓ received") : t("(chưa nhận)", "(not received)")}
                </span>
              )}
            </p>
          )}
          {b.clientNote && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sky-900"><Icon name="comment" /> {b.clientNote}</p>}
          {b.cancelReason && (
            <p className="text-xs text-stone-500">
              {t("Lý do hủy", "Cancel reason")}: {b.cancelReason}
            </p>
          )}
        </div>
      )}
      {b.note && <p className="mt-2 whitespace-pre-line rounded-lg bg-amber-50/60 px-3 py-2 text-xs text-stone-700"><Icon name="edit" /> {b.note}</p>}
      {b.rescheduleNote && b.rescheduleAt && b.status !== "CANCELLED" && (
        <RescheduleNotice id={b.id} note={b.rescheduleNote} at={`${formatDay(dayKey(b.rescheduleAt), lang)} ${timeOf(b.rescheduleAt)}`} />
      )}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
        <BookingActions id={b.id} status={b.status} isBlock={b.isBlock} deposit={!b.isBlock && b.depositVnd ? { paid: b.depositPaid } : null} message={b.isBlock ? null : confirmMessage(b, studio, lang)} />
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
          <Link href={`/dashboard/studio/calendar/${b.id}`} className="text-stone-600 hover:text-stone-900">
            {t("Sửa", "Edit")}
          </Link>
          {!b.isBlock && b.status !== "CANCELLED" && !past && <AppointmentLinkButton id={b.id} intro={confirmMessage(b, studio, lang).split("\n").slice(0, -1).join("\n")} />}
          {!b.isBlock && (b.contract || b.status !== "CANCELLED") && (
            <Link href={b.contract ? `/dashboard/studio/contracts/${b.contract.id}` : `/dashboard/studio/contracts/new?lich=${b.id}`} className="text-violet-700 hover:text-violet-900">
              <Icon name="contract" /> {b.contract ? t("Hợp đồng", "Contract") : t("Lập hợp đồng", "Draft contract")}
            </Link>
          )}
          {!b.isBlock && b.status !== "CANCELLED" && (
            <PhoneCalendarButton
              icsHref={`/api/studio/lich/${b.id}/ics`}
              googleHref={googleCalendarUrl({ title: b.title, startAt: b.startAt, endAt: b.endAt, allDay: b.allDay, location: b.location, details })}
            />
          )}
        </div>
      </div>
    </li>
  );
}
