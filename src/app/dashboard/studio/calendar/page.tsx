import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { addDays, dayKey, googleCalendarUrl, dayStart, daysOf, dayState, formatDay, formatVnd, isDayKey, isMonthKey, loadByDay, monthGrid, monthLabel, shiftMonth, STATUS_META, timeOf, WEEKDAYS, WEEKDAYS_EN } from "@/lib/booking";
import { isCreatorRole, SPECIALTIES_BY_ROLE } from "@/lib/studio-tags";
import { BookingCard, type BookingRow } from "./BookingCard";
import { ChecklistSettings } from "./ChecklistSettings";
import { BookingForm } from "./BookingForm";
import { AddButton } from "./AddButton";
import { BookingSettings } from "./BookingSettings";
import { CalendarSync, PhoneCalendarButton } from "./PhoneCalendar";
import { siteUrl } from "@/lib/site";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Lịch làm việc" };

const SELECT = {
  id: true,
  status: true,
  isBlock: true,
  title: true,
  service: true,
  clientName: true,
  clientPhone: true,
  clientNote: true,
  location: true,
  startAt: true,
  endAt: true,
  allDay: true,
  priceVnd: true,
  depositVnd: true,
  depositPaid: true,
  contract: { select: { id: true } },
  note: true,
  fromGuest: true,
  cancelReason: true,
  clientConfirmedAt: true,
  rescheduleNote: true,
  rescheduleAt: true,
} as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
      <p className="text-xs font-semibold text-stone-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-stone-900">{value}</p>
      {hint && <p className="text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

export default async function BookingCalendarPage({ searchParams }: PageProps<"/dashboard/studio/calendar">) {
  const [user, sp, t] = await Promise.all([requireUser(), searchParams, getTr()]);
  const profile = await db.creatorProfile.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      role: true,
      username: true,
      displayName: true,
      location: true,
      specialties: true,
      bookingEnabled: true,
      dailyCapacity: true,
      bookingNote: true,
      bookingChecklist: true,
      calendarToken: true,
    },
  });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");

  const today = dayKey(new Date());
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const month = isMonthKey(one(sp.thang)) ? one(sp.thang)! : today.slice(0, 7);
  const rawDay = one(sp.ngay);
  const selected = isDayKey(rawDay) && rawDay.startsWith(month) ? rawDay : today.startsWith(month) ? today : `${month}-01`;
  // Vừa lưu (?da-luu=<id>): mời lưu ngay lịch đó vào app Lịch của điện thoại
  const savedId = one(sp["da-luu"]);
  const saved =
    savedId && savedId !== "1"
      ? await db.studioBooking.findFirst({
          where: { id: savedId, profileId: profile.id, isBlock: false, status: { not: "CANCELLED" } },
          select: { id: true, title: true, startAt: true, endAt: true, allDay: true, location: true, service: true, clientName: true, clientPhone: true },
        })
      : null;
  const cells = monthGrid(month);
  const from = dayStart(`${month}-01`);
  const to = dayStart(`${shiftMonth(month, 1)}-01`);

  const [monthRows, requests, upcoming] = await Promise.all([
    db.studioBooking.findMany({
      where: {
        profileId: profile.id,
        startAt: { lt: to },
        endAt: { gt: from },
      },
      select: SELECT,
      orderBy: { startAt: "asc" },
    }),
    db.studioBooking.findMany({
      where: { profileId: profile.id, status: "REQUEST" },
      select: SELECT,
      orderBy: { startAt: "asc" },
      take: 50,
    }),
    db.studioBooking.findMany({
      where: {
        profileId: profile.id,
        status: "CONFIRMED",
        isBlock: false,
        endAt: { gt: new Date() },
        startAt: { lt: dayStart(addDays(today, 15)) },
      },
      select: SELECT,
      orderBy: { startAt: "asc" },
      take: 20,
    }),
  ]);

  // Lịch theo từng ngày trong tháng (lịch kéo dài nhiều ngày hiện ở mọi ngày nó chạm)
  const byDay = new Map<string, BookingRow[]>();
  for (const b of monthRows) for (const k of daysOf(b.startAt, b.endAt)) byDay.set(k, [...(byDay.get(k) ?? []), b]);
  const load = loadByDay(monthRows);
  const dayList = byDay.get(selected) ?? [];

  // Tiền trong tháng: lịch đã xác nhận / đã xong bắt đầu trong tháng
  const earning = monthRows.filter((b) => !b.isBlock && (b.status === "CONFIRMED" || b.status === "DONE") && b.startAt >= from);
  const revenue = earning.reduce((n, b) => n + (b.priceVnd ?? 0), 0);
  const deposits = earning.reduce((n, b) => n + (b.depositPaid ? (b.depositVnd ?? 0) : 0), 0);
  const list = one(sp.xem) === "ds";
  const href = (m: string, d?: string, opts: { list?: boolean; hash?: string } = {}) =>
    `/dashboard/studio/calendar?thang=${m}${d ? `&ngay=${d}` : ""}${(opts.list ?? list) ? "&xem=ds" : ""}${opts.hash ? `#${opts.hash}` : ""}`;
  const studio = profile.displayName;
  // Danh sách: các ngày trong tháng có lịch (bỏ lịch đã hủy), theo thứ tự
  const agenda = [...byDay.entries()]
    .map(([k, rows]) => [k, rows.filter((b) => b.status !== "CANCELLED")] as const)
    .filter(([k, rows]) => rows.length && k.startsWith(month))
    .sort(([a], [b]) => a.localeCompare(b));
  const services = [...new Set([...profile.specialties, ...SPECIALTIES_BY_ROLE[profile.role].map((s) => s.value)])].map(
    (v) => {
      const s = SPECIALTIES_BY_ROLE[profile.role].find((x) => x.value === v);
      return { vi: s?.label ?? v, en: s?.en ?? v };
    },
  );
  const blank = {
    isBlock: false,
    title: "",
    service: "",
    clientName: "",
    clientPhone: "",
    location: "",
    startDate: selected,
    endDate: "",
    allDay: false,
    startTime: "08:00",
    endTime: "",
    priceVnd: "",
    depositVnd: "",
    depositPaid: false,
    note: "",
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
            <Icon name="arrowLeft" /> Creator Studio
          </Link>
          <h1 className="mt-2 text-3xl font-normal">
            <Icon name="calendar" /> {t("Lịch làm việc", "Calendar")}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {t("Lịch chụp, lịch vẽ, ngày bận và yêu cầu đặt lịch của khách. Lịch trùng giờ sẽ được cảnh báo.", "Shoots, commissions, busy days and client booking requests. Overlaps are flagged.")}
          </p>
        </div>
        <AddButton className="btn-primary hidden px-5 py-2 text-sm lg:inline-flex">
          <Icon name="plus" /> {t("Thêm lịch", "Add booking")}
        </AddButton>
      </div>

      {requests.length > 0 && (
        <section className="rounded-3xl bg-amber-50/70 p-5 ring-1 ring-amber-200">
          <h2 className="font-bold text-amber-900">
            <Icon name="bell" /> {requests.length} {t("yêu cầu đặt lịch chờ bạn trả lời", "booking requests waiting for you")}
          </h2>
          <p className="mt-1 text-xs text-amber-800">
            {t(
              "Gọi hoặc nhắn Zalo cho khách để chốt giá và giờ, sửa lịch nếu cần, rồi bấm Xác nhận. Ngày chỉ hiện “Kín” với khách khác sau khi bạn xác nhận.",
              "Call or message the client on Zalo to agree on price and time, edit the booking if needed, then tap Confirm. The day only shows as full to others after you confirm.",
            )}
          </p>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {requests.map((b) => (
              <BookingCard key={b.id} b={b} showDate studio={studio} area={profile.location} lang={t.lang} />
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label={t(`Lịch ${monthLabel(month).toLowerCase()}`, `Bookings in ${monthLabel(month, "en")}`)} value={String(earning.length)} />
        <Stat label={t("Doanh thu dự kiến", "Expected revenue")} value={formatVnd(revenue)} hint={t("Lịch đã xác nhận + đã xong", "Confirmed + done")} />
        <Stat label={t("Cọc đã nhận", "Deposits received")} value={formatVnd(deposits)} />
        <Stat label={t("Còn phải thu", "Still to collect")} value={formatVnd(Math.max(0, revenue - deposits))} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Lịch tháng */}
        <section className="card !p-4 sm:!p-5">
          <div className="flex items-center justify-between gap-2">
            <Link href={href(shiftMonth(month, -1))} scroll={false} className="rounded-md px-3 py-1.5 text-lg hover:bg-stone-100" aria-label={t("Tháng trước", "Previous month")}>
              <Icon name="back" />
            </Link>
            <div className="text-center">
              <p className="text-lg font-bold">{monthLabel(month, t.lang)}</p>
              {month !== today.slice(0, 7) && (
                <Link href={href(today.slice(0, 7), today)} scroll={false} className="text-xs font-semibold text-rose-600">
                  {t("Về hôm nay", "Today")}
                </Link>
              )}
            </div>
            <Link href={href(shiftMonth(month, 1))} scroll={false} className="rounded-md px-3 py-1.5 text-lg hover:bg-stone-100" aria-label={t("Tháng sau", "Next month")}>
              <Icon name="next" />
            </Link>
          </div>
          <div className="mt-3 flex justify-center">
            <div className="ui-seg text-sm">
              <Link href={href(month, selected, { list: false })} scroll={false} aria-current={list ? undefined : "page"}>
                {t("Lịch tháng", "Month")}
              </Link>
              <Link href={href(month, selected, { list: true })} scroll={false} aria-current={list ? "page" : undefined}>
                {t("Danh sách", "List")}
              </Link>
            </div>
          </div>
          {list ? (
            agenda.length ? (
              <ol className="mt-4 space-y-5">
                {agenda.map(([k, rows]) => (
                  <li key={k}>
                    <Link href={href(month, k, { hash: "chi-tiet" })} className={`text-sm font-bold ${k === today ? "text-rose-600" : k < today ? "text-stone-400" : "text-stone-800"}`}>
                      {formatDay(k, t.lang)}
                      {k === today && ` · ${t("Hôm nay", "Today")}`}
                    </Link>
                    <ul className="mt-2 space-y-3">
                      {rows.map((b) => (
                        <BookingCard key={b.id} b={b} studio={studio} area={profile.location} lang={t.lang} />
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-6 text-center text-sm text-stone-500">{t("Tháng này chưa có lịch nào.", "No bookings this month.")}</p>
            )
          ) : (
            <>
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-stone-500">
                {(t.lang === "en" ? WEEKDAYS_EN : WEEKDAYS).map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {cells.map((k, i) => {
                  if (!k) return <span key={i} />;
                  const list = (byDay.get(k) ?? []).filter((b) => b.status !== "CANCELLED");
                  const state = dayState(load.get(k), profile.dailyCapacity);
                  return (
                    <Link
                      key={k}
                      href={href(month, k, { hash: "chi-tiet" })}
                      aria-current={k === selected ? "date" : undefined}
                      className={`flex min-h-[4.5rem] flex-col rounded-xl p-1 text-left text-[11px] ring-1 transition sm:min-h-[6rem] sm:p-1.5 ${
                        k === selected ? "ring-2 ring-rose-400" : "ring-stone-100 hover:ring-rose-200"
                      } ${state === "full" ? "bg-rose-50/70" : k < today ? "bg-stone-50" : "bg-white"} ${load.get(k)?.blocked ? "bg-[repeating-linear-gradient(135deg,#f5f5f4_0_6px,#fff_6px_12px)]" : ""}`}
                    >
                      <span
                        className={`mb-0.5 inline-grid h-6 w-6 place-content-center rounded-full text-xs font-bold ${k === today ? "bg-rose-500 text-white" : k < today ? "text-stone-400" : "text-stone-800"}`}
                      >
                        {Number(k.slice(8))}
                      </span>
                      {list.slice(0, 3).map((b) => (
                        <span key={b.id} className="flex items-center gap-1 truncate">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${b.isBlock ? "bg-stone-700" : STATUS_META[b.status].dot}`} />
                          <span className="hidden truncate text-stone-700 sm:inline">
                            {!b.allDay && dayKey(b.startAt) === k && `${timeOf(b.startAt)} `}
                            {b.isBlock ? t("Bận", "Busy") : (b.clientName ?? b.title)}
                          </span>
                        </span>
                      ))}
                      {list.length > 3 && <span className="text-stone-500">+{list.length - 3}</span>}
                    </Link>
                  );
                })}
              </div>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-500">
                {(["CONFIRMED", "REQUEST", "DONE"] as const).map((s) => (
                  <span key={s} className="flex items-center gap-1">
                    <span className={`h-2 w-2 rounded-full ${STATUS_META[s].dot}`} /> {t(STATUS_META[s].label, STATUS_META[s].en)}
                  </span>
                ))}
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-stone-700" /> {t("Bận riêng", "Busy")}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-3 rounded bg-rose-100" /> {t(`Ngày kín (đủ ${profile.dailyCapacity} lịch)`, `Full day (${profile.dailyCapacity} bookings)`)}
                </span>
              </p>
            </>
          )}
        </section>

        {/* Ngày đang chọn */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <section id="chi-tiet" className="card scroll-mt-24 !p-4 sm:!p-5">
            <h2 className="font-bold">
              {formatDay(selected, t.lang)}
              {selected === today && <span className="ml-2 text-xs font-semibold text-rose-600">{t("Hôm nay", "Today")}</span>}
            </h2>
            {sp["da-luu"] && (
              <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 ring-1 ring-emerald-200">
                <p>
                  <Icon name="check" /> {t("Đã lưu lịch", "Booking saved")}
                  {saved ? `: ${saved.title}` : "."}
                </p>
                {saved && !profile.calendarToken && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <PhoneCalendarButton
                      variant="button"
                      icsHref={`/api/studio/lich/${saved.id}/ics`}
                      googleHref={googleCalendarUrl({
                        ...saved,
                        details: [saved.service, saved.clientName && `Khách: ${saved.clientName}`, saved.clientPhone && `ĐT: ${saved.clientPhone}`].filter(Boolean).join("\n"),
                      })}
                    />
                  </div>
                )}
                {saved && profile.calendarToken && (
                  <p className="mt-1 text-xs text-emerald-700">
                    <Icon name="phone" /> {t("Đã đồng bộ: lịch này tự hiện trên điện thoại ở lần tải lại tới.", "Synced: it will show on your phone at the next refresh.")}
                  </p>
                )}
              </div>
            )}
            {dayList.length ? (
              <ul className="mt-3 space-y-3">
                {dayList.map((b) => (
                  <BookingCard key={b.id} b={b} studio={studio} area={profile.location} lang={t.lang} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-stone-500">{selected < today ? t("Không có lịch.", "No bookings.") : t("Ngày trống.", "Free day.")}</p>
            )}
          </section>

          {/* Mở sẵn khi ngày còn trống: chạm ngày là điền luôn */}
          <details id="them-lich" open={!dayList.length && selected >= today} className="card group scroll-mt-24 !p-4 sm:!p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between font-bold">
              <Icon name="plus" /> {t("Thêm lịch ngày", "Add booking on")} {t(`${Number(selected.slice(8))}/${Number(selected.slice(5, 7))}`, `${Number(selected.slice(5, 7))}/${Number(selected.slice(8))}`)}
              <span className="text-stone-400 transition group-open:rotate-45"><Icon name="plus" /></span>
            </summary>
            <div className="mt-4">
              <BookingForm key={selected} initial={blank} services={services} />
            </div>
          </details>
        </aside>
      </div>

      {upcoming.length > 0 && (
        <section>
          <h2 className="text-lg font-bold">{t("Sắp tới (15 ngày)", "Coming up (15 days)")}</h2>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {upcoming.map((b) => (
              <BookingCard key={b.id} b={b} showDate studio={studio} area={profile.location} lang={t.lang} />
            ))}
          </ul>
        </section>
      )}

      <AddButton
        label={t("Thêm lịch", "Add booking")}
        className="above-tabbar fixed bottom-5 right-5 z-30 grid h-14 w-14 place-content-center rounded-full bg-rose-600 text-3xl text-white lg:hidden"
      >
        <Icon name="plus" />
      </AddButton>

      <section id="dong-bo" className="card max-w-2xl scroll-mt-24">
        <h2 className="mb-3 font-bold">
          <Icon name="phone" /> {t("Tự động đưa lịch vào điện thoại", "Sync to your phone calendar")}
        </h2>
        <CalendarSync initialToken={profile.calendarToken} siteUrl={siteUrl()} />
      </section>

      <section className="card max-w-2xl">
        <h2 className="mb-4 font-bold">
          <Icon name="settings" /> {t("Nhận đặt lịch qua trang Studio", "Take bookings on your Studio page")}
        </h2>
        <BookingSettings
          profileUrl={`/studio/${profile.username}#dat-lich`}
          initial={{
            enabled: profile.bookingEnabled,
            capacity: profile.dailyCapacity,
            note: profile.bookingNote ?? "",
          }}
        />
      </section>

      <section className="card max-w-2xl">
        <h2 className="font-bold">
          <Icon name="link" /> {t("Link lịch hẹn gửi khách", "Appointment link for clients")}
        </h2>
        <p className="mb-4 mt-1 text-sm text-stone-500">
          {t(
            "Bấm “Link cho khách” trên một lịch để chép tin nhắn Zalo kèm link. Khách mở link thấy giờ, địa điểm (bản đồ), việc cần chuẩn bị, bấm “Tôi sẽ có mặt” hoặc xin dời lịch; bạn nhận thông báo. Lịch có email khách thì 20:00 hôm trước khách nhận email nhắc.",
            "Tap “Client link” on a booking to copy a Zalo message with the link. Clients see the time, place (map) and what to prepare, then tap “I'll be there” or ask to reschedule; you get notified. If the booking has a client email, they get a reminder email at 8pm the day before.",
          )}
        </p>
        <ChecklistSettings initial={profile.bookingChecklist ?? ""} />
      </section>
    </div>
  );
}
