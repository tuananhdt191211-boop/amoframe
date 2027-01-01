import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { dayKey, STATUS_META, timeOf } from "@/lib/booking";
import { isCreatorRole, SPECIALTIES_BY_ROLE } from "@/lib/studio-tags";
import { BookingForm } from "../BookingForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Sửa lịch" };

export default async function EditBookingPage({ params }: PageProps<"/dashboard/studio/calendar/[id]">) {
  const [{ id }, user, t] = await Promise.all([params, requireUser(), getTr()]);
  // Chỉ lịch thuộc Studio của chính người này
  const b = await db.studioBooking.findFirst({ where: { id, profile: { userId: user.id } }, include: { profile: { select: { role: true } } } });
  if (!b || !isCreatorRole(b.profile.role)) notFound();
  const lastDay = dayKey(new Date(b.endAt.getTime() - 1));
  const endDate = b.allDay ? lastDay : dayKey(b.endAt);
  const back = `/dashboard/studio/calendar?thang=${dayKey(b.startAt).slice(0, 7)}&ngay=${dayKey(b.startAt)}`;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={back} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Lịch làm việc", "Calendar")}
      </Link>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-normal">
        {b.isBlock ? t("Sửa khoảng bận", "Edit busy time") : t("Sửa lịch", "Edit booking")}
        {!b.isBlock && <span className={`rounded-md px-3 py-1 text-xs font-semibold ${STATUS_META[b.status].chip}`}>{t(STATUS_META[b.status].label, STATUS_META[b.status].en)}</span>}
      </h1>
      {b.status === "REQUEST" && (
        <p className="mt-2 text-sm text-stone-500">
          {t("Chỉnh giờ, giá sau khi đã trao đổi với khách, rồi quay lại lịch và bấm Xác nhận.", "Adjust the time and price after talking to the client, then go back to the calendar and tap Confirm.")}
        </p>
      )}
      <div className="card mt-6">
        <BookingForm
          services={SPECIALTIES_BY_ROLE[b.profile.role].map((s) => ({ vi: s.label, en: s.en }))}
          initial={{
            id: b.id,
            isBlock: b.isBlock,
            title: b.title,
            service: b.service ?? "",
            clientName: b.clientName ?? "",
            clientPhone: b.clientPhone ?? "",
            clientEmail: b.clientEmail ?? "",
            location: b.location ?? "",
            startDate: dayKey(b.startAt),
            endDate: endDate === dayKey(b.startAt) ? "" : endDate,
            allDay: b.allDay,
            startTime: b.allDay ? "" : timeOf(b.startAt),
            endTime: b.allDay ? "" : timeOf(b.endAt),
            priceVnd: b.priceVnd != null ? String(b.priceVnd) : "",
            depositVnd: b.depositVnd != null ? String(b.depositVnd) : "",
            depositPaid: b.depositPaid,
            note: b.note ?? "",
            clientNote: b.clientNote,
          }}
        />
      </div>
    </div>
  );
}
