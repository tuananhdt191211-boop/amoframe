/* eslint-disable @next/next/no-img-element -- ảnh đại diện Studio phát qua route riêng */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SunLine } from "@/components/studio/SunLine";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { zaloLink } from "@/components/studio/StudioServer";
import { APPOINTMENT_TOKEN_RE, DEFAULT_CHECKLIST, appointmentOpen, checklistLines, mapsUrl } from "@/lib/appointment-rules";
import { STATUS_META, dayKey, formatDay, formatVnd, googleCalendarUrl, rangeLabel, type BookingStatusKey } from "@/lib/booking";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatLunarDate } from "@/lib/lunar";
import { getTr } from "@/lib/site-lang-server";
import { ROLE_LABEL, ROLE_LABEL_EN, studioProfileImageUrl } from "@/lib/studio-tags";
import { AppointmentActions } from "./AppointmentActions";

// Mỗi lịch một khóa riêng, luôn đọc trạng thái mới nhất
export const instant = false;

export const metadata: Metadata = {
  title: "Lịch hẹn của bạn",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Appointment({ token }: { token: string }) {
  if (!APPOINTMENT_TOKEN_RE.test(token)) notFound();
  const b = await db.studioBooking.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      isBlock: true,
      title: true,
      service: true,
      clientName: true,
      location: true,
      startAt: true,
      endAt: true,
      allDay: true,
      priceVnd: true,
      depositVnd: true,
      depositPaid: true,
      clientConfirmedAt: true,
      rescheduleNote: true,
      cancelReason: true,
      profile: {
        select: {
          id: true,
          userId: true,
          username: true,
          displayName: true,
          role: true,
          avatarKey: true,
          isPublic: true,
          contactZalo: true,
          contractPhone: true,
          bookingChecklist: true,
          user: { select: { blockedAt: true } },
        },
      },
    },
  });
  if (!b || b.isBlock || b.profile.user.blockedAt) notFound();
  const [viewer, t] = await Promise.all([getCurrentUser(), getTr()]);
  const p = b.profile;
  const isOwner = viewer?.id === p.userId;
  const status = b.status as BookingStatusKey;
  const st = STATUS_META[status];
  const open = appointmentOpen(b);
  const day = dayKey(b.startAt);
  const checklist = checklistLines(p.bookingChecklist ?? DEFAULT_CHECKLIST);
  const avatar = studioProfileImageUrl(p.id, "avatar", p.avatarKey);
  const phone = p.contractPhone?.replace(/[^\d+]/g, "");
  const what = b.service ?? b.title;

  return (
    <>
      <header className="flex items-center gap-3">
        {avatar ? (
          <img src={avatar} alt="" className="size-12 rounded-full object-cover ring-1 ring-stone-200" />
        ) : (
          <span className="grid size-12 place-items-center rounded-full bg-rose-100 text-lg font-bold text-rose-700">{p.displayName.slice(0, 1)}</span>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold text-stone-900">{p.displayName}</p>
          <p className="text-xs text-stone-500">{t(ROLE_LABEL[p.role], ROLE_LABEL_EN[p.role])}</p>
        </div>
      </header>

      <section className="card mt-6 space-y-4 !p-5 sm:!p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-full px-2.5 py-0.5 font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
          {isOwner && <span className="rounded-full bg-stone-800 px-2.5 py-0.5 font-semibold text-white">{t("Bạn đang xem trang của khách", "You are viewing the client's page")}</span>}
        </div>
        <div>
          <p className="text-sm text-stone-500">{t(`Chào ${b.clientName ?? "bạn"}, đây là lịch hẹn của bạn`, `Hi ${b.clientName ?? "there"}, here is your appointment`)}</p>
          <h1 className="mt-1 text-2xl font-normal text-stone-900">{what}</h1>
        </div>
        <dl className="grid gap-3 text-sm">
          <div className="flex gap-3">
            <dt className="mt-0.5 text-stone-400">
              <Icon name="calendar" />
            </dt>
            <dd>
              <p className="font-semibold capitalize text-stone-900">{formatDay(day, t.lang)}</p>
              <p className="text-stone-600">
                {rangeLabel(b, t.lang)}
                {t.lang === "vi" && <span className="text-stone-400"> · Âm lịch {formatLunarDate(b.startAt)}</span>}
              </p>
            </dd>
          </div>
          {b.location && (
            <div className="flex gap-3">
              <dt className="mt-0.5 text-stone-400">
                <Icon name="pin" />
              </dt>
              <dd>
                <p className="text-stone-900">{b.location}</p>
                {open && <SunLine b={b} lang={t.lang} className="text-xs text-amber-800" />}
                <a href={mapsUrl(b.location)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-rose-600 hover:underline">
                  {t("Mở bản đồ", "Open in Maps")} <Icon name="arrowRight" />
                </a>
              </dd>
            </div>
          )}
          {b.priceVnd != null && (
            <div className="flex gap-3">
              <dt className="mt-0.5 text-stone-400">
                <Icon name="wallet" />
              </dt>
              <dd className="text-stone-700">
                {formatVnd(b.priceVnd)}
                {b.depositVnd != null && (
                  <span className={b.depositPaid ? "text-emerald-700" : "text-amber-700"}>
                    {" "}
                    · {t("cọc", "deposit")} {formatVnd(b.depositVnd)} {b.depositPaid ? t("✓ đã nhận", "✓ received") : t("(chưa nhận)", "(not received yet)")}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>

        {status === "REQUEST" && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{t(`${p.displayName} chưa xác nhận lịch này. Studio sẽ liên hệ bạn sớm.`, `${p.displayName} hasn't confirmed this yet. The Studio will contact you soon.`)}</p>
        )}
        {status === "CANCELLED" && (
          <p className="rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-700">
            {t("Lịch này đã hủy.", "This appointment was cancelled.")} {b.cancelReason && `${t("Lý do", "Reason")}: ${b.cancelReason}`}
          </p>
        )}
        {status === "DONE" && <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900">{t("Buổi hẹn đã xong. Cảm ơn bạn!", "This appointment is done. Thank you!")}</p>}
        {b.rescheduleNote && open && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t("Bạn đã xin dời lịch, Studio sẽ liên hệ để chốt giờ mới:", "You asked to reschedule; the Studio will contact you to set a new time:")} “{b.rescheduleNote}”
          </p>
        )}

        {open && !isOwner && <AppointmentActions token={token} confirmed={!!b.clientConfirmedAt} canConfirm={status === "CONFIRMED"} />}
        {open && (
          <a
            href={googleCalendarUrl({ title: `${what} · ${p.displayName}`, startAt: b.startAt, endAt: b.endAt, allDay: b.allDay, location: b.location })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900"
          >
            <Icon name="calendar" /> {t("Thêm vào Google Lịch", "Add to Google Calendar")}
          </a>
        )}
      </section>

      {open && checklist.length > 0 && (
        <section className="card mt-6 !p-5 sm:!p-6">
          <h2 className="font-bold">
            <Icon name="clipboard" /> {t("Bạn cần chuẩn bị", "Before the day")}
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-stone-700">
            {checklist.map((line, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-0.5 text-rose-500" aria-hidden>
                  <Icon name="check" />
                </span>
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(p.contactZalo || phone) && (
        <section className="mt-6 flex flex-wrap gap-2">
          {p.contactZalo && (
            <a href={zaloLink(p.contactZalo)} target="_blank" rel="noopener noreferrer" className="btn-secondary px-4 py-2 text-sm">
              <Icon name="comment" /> {t("Nhắn Zalo", "Zalo")}
            </a>
          )}
          {phone && (
            <a href={`tel:${phone}`} className="btn-secondary px-4 py-2 text-sm">
              <Icon name="call" /> {t("Gọi Studio", "Call the Studio")}
            </a>
          )}
          {p.isPublic && (
            <a href={`/studio/${p.username}`} className="px-3 py-2 text-sm font-semibold text-stone-500 hover:text-stone-800">
              {t("Trang Studio", "Studio page")} <Icon name="arrowRight" />
            </a>
          )}
        </section>
      )}
    </>
  );
}

export default async function AppointmentPage({ params }: PageProps<"/appointment/[token]">) {
  const { token } = await params;
  return (
    <div className="br-theme relative isolate min-h-screen">
      <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-8 sm:pt-12">
        <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-2xl bg-white/70 ring-1 ring-stone-200" />}>
          <Appointment token={token} />
        </Suspense>
        <p className="mt-10 text-center text-xs text-stone-400">
          <T vi="Lịch hẹn gửi qua Amoframe" en="Appointment sent via Amoframe" />
        </p>
      </main>
    </div>
  );
}
