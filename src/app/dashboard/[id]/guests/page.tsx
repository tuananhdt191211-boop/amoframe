import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { getMyWedding } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { eventsFor } from "@/lib/events";
import { knownEvents, rsvpClosedWhy, weddingEndsAt } from "@/lib/rsvp";
import { dayKey } from "@/lib/booking";
import { nameKey, type GuestStatus } from "@/lib/guests";
import { siteUrl } from "@/lib/site";
import { GuestManager, type GuestRow } from "./GuestManager";
import { RsvpWindow } from "../RsvpWindow";
import { getTr } from "@/lib/site-lang-server";

export const metadata = { title: "Danh sách khách mời · Guest list" };

const ANSWER: Record<string, GuestStatus> = { ATTENDING: "yes", DECLINED: "no", MAYBE: "maybe" };

export default async function GuestListPage({ params }: PageProps<"/dashboard/[id]/guests">) {
  const { id } = await params;
  const [wedding, t] = await Promise.all([getMyWedding(id), getTr()]);
  // Lời mời gửi khách theo ngôn ngữ thiệp (song ngữ = tiếng Việt)
  const inviteLang = wedding.lang === "en" ? "en" : "vi";
  const [guests, loose] = await Promise.all([
    db.guest.findMany({
      where: { weddingId: wedding.id },
      orderBy: { createdAt: "asc" },
      include: { rsvps: { orderBy: { createdAt: "desc" }, take: 1, select: { attendance: true, guestCount: true, events: true } } },
    }),
    // Câu trả lời gửi từ link chung (không có mã khách): so tên để gợi ý
    db.rsvp.findMany({
      where: { weddingId: wedding.id, guestId: null },
      orderBy: { createdAt: "desc" },
      select: { name: true, attendance: true, guestCount: true, events: true },
    }),
  ]);
  const byName = new Map<string, (typeof loose)[number]>();
  for (const r of loose) if (!byName.has(nameKey(r.name))) byName.set(nameKey(r.name), r);

  const events = eventsFor(wedding).list;
  const rows: GuestRow[] = guests.map((g) => {
    const linked = g.rsvps[0];
    const guessed = linked ? null : byName.get(nameKey(g.name));
    const answer = linked ?? guessed;
    const status: GuestStatus = answer ? ANSWER[answer.attendance] : g.openedAt ? "opened" : g.sentAt ? "sent" : "new";
    return {
      id: g.id,
      token: g.token,
      name: g.name,
      side: g.side,
      group: g.group,
      phone: g.phone,
      note: g.note,
      sent: !!g.sentAt,
      openCount: g.openCount,
      lastOpenAt: g.lastOpenAt?.toISOString() ?? null,
      status,
      people: answer && answer.attendance !== "DECLINED" ? answer.guestCount : 0,
      guessed: !!guessed,
      events: answer && events.length > 1 ? knownEvents(events, answer.events).map((e) => e.id) : [],
    };
  });

  const hasSides = events.some((e) => e.side !== "both");

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/dashboard/${wedding.id}`} className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> {wedding.groomName} &amp; {wedding.brideName}
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t("Danh sách khách mời", "Guest list")}</h1>
        <p className="mt-1 text-sm text-stone-500">
          {t(
            "Mỗi khách một link riêng: bìa thiệp ghi đúng tên, bạn biết ai đã xem thiệp và ai đã trả lời.",
            "Each guest gets a personal link: the cover shows their name, and you see who opened it and who replied.",
          )}
        </p>
      </div>
      <div className="card">
        <RsvpWindow weddingId={wedding.id} until={wedding.rsvpUntil ? dayKey(wedding.rsvpUntil) : null} closed={rsvpClosedWhy(wedding)} lastDay={dayKey(weddingEndsAt(wedding))} today={dayKey(new Date())} />
      </div>
      <GuestManager
        weddingId={wedding.id}
        baseUrl={`${siteUrl()}/invite/${wedding.slug}`}
        couple={`${wedding.groomName} & ${wedding.brideName}`}
        dateText={formatWeddingDate(wedding.eventDate, inviteLang)}
        inviteLang={inviteLang}
        hasSides={hasSides}
        events={events.length > 1 ? events.map((e) => ({ id: e.id, title: e.title })) : []}
        guests={rows}
      />
    </div>
  );
}
