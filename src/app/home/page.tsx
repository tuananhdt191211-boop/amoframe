/* eslint-disable @next/next/no-img-element -- ảnh Studio đi qua route có kiểm tra quyền */
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Landing } from "../Landing";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { dayKey, formatDay, rangeLabel } from "@/lib/booking";
import { moneyIn } from "@/lib/site-lang";
import { T } from "@/components/T";
import { getCurrentUser } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { getStudioHome, getWeddingHome } from "@/lib/home";
import { studioMediaUrl } from "@/lib/studio-tags";
import { getFeaturedMedia } from "@/lib/trending";
import { getTr } from "@/lib/site-lang-server";
import { planLabel } from "@/lib/plan-features";

type Tr = Awaited<ReturnType<typeof getTr>>;
import { Icon, type IconName } from "@/components/MenuIcon";

export const metadata: Metadata = { title: "Trang chủ · Home", robots: { index: false, follow: false } };

/**
 * Trang chủ cá nhân: src/proxy.ts đổi "/" sang đây khi trình duyệt có cookie phiên (đường dẫn vẫn là "/").
 * Cô dâu chú rể thấy thiệp sắp cưới và số liệu khách; thợ chụp / họa sĩ thấy việc hôm nay, ngày mai.
 * Cookie hết hạn / không hợp lệ thì hiện trang giới thiệu như khách.
 */
export default async function PersonalHome() {
  const user = await getCurrentUser();
  if (!user) return <Landing lang="vi" />;
  const [wedding, studio, t] = await Promise.all([getWeddingHome(user.id), getStudioHome(user.id), getTr()]);
  // Tên người Việt gọi bằng chữ cuối ("Nguyễn Thu Trang" → Trang); tên ngắn (vd "Mây Studio") giữ nguyên
  const words = (user.name || user.email.split("@")[0]).trim().split(/\s+/);
  const name = words.length >= 3 ? words.at(-1) : words.join(" ");
  const creator = studio?.creator ?? null;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const hello =
    hour < 11 ? t("Chào buổi sáng", "Good morning") : hour < 14 ? t("Chào buổi trưa", "Good afternoon") : hour < 18 ? t("Chào buổi chiều", "Good afternoon") : t("Chào buổi tối", "Good evening");

  type Action = [href: string, icon: IconName, label: string];
  const weddingActions: Action[] = wedding
    ? [
        [`/dashboard/${wedding.focus.id}`, "edit", t("Sửa thiệp", "Edit invitation")],
        [`/dashboard/${wedding.focus.id}/guests`, "users", t("Khách mời", "Guests")],
      ]
    : [["/dashboard/new", "invite", t("Tạo thiệp", "New invitation")]];
  const studioActions: Action[] = creator
    ? [
        ["/dashboard/studio", "camera", "Studio"],
        ["/dashboard/studio/calendar", "calendar", t("Lịch", "Calendar")],
        ["/dashboard/studio/contracts", "contract", t("Hợp đồng", "Contracts")],
      ]
    : [];
  // Thợ chưa có thiệp: việc của Studio lên trước
  const actions: Action[] = [
    ...(creator && !wedding ? [...studioActions, ...weddingActions] : [...weddingActions, ...studioActions]),
    [t.lang === "en" ? "/en/templates" : "/templates", "palette", t("Mẫu thiệp", "Templates")],
    ["/explore", "compass", t("Khám phá", "Explore")],
    ["/community", "comment", t("Cộng đồng", "Community")],
  ];

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-5 sm:pt-8">
        <p className="text-sm font-medium text-stone-500 first-letter:uppercase">{formatDay(dayKey(new Date()), t.lang)}</p>
        <h1 className="mt-1 text-2xl font-bold text-stone-900 sm:text-3xl">
          {hello}, {name} <Icon name="wave" />
        </h1>

        <nav className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t("Lối tắt", "Shortcuts")}>
          {actions.map(([href, icon, label]) => (
            <Link
              key={href}
              href={href}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-stone-700 shadow-sm ring-1 ring-stone-200/70 transition hover:ring-rose-300 active:bg-stone-50"
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {wedding ? <WeddingCard data={wedding} t={t} /> : !creator && <Welcome hasStudio={!!studio} t={t} />}
            {creator && studio && <StudioCard profile={studio.profile} data={creator} t={t} />}
            {studio && !creator && (
              <Card title={t("Hồ sơ tìm thợ", "Your request profile")} href="/dashboard/studio" more={t("Sửa hồ sơ", "Edit profile")}>
                <p className="text-sm text-stone-600">
                  {t(
                    "Thợ chụp, họa sĩ xem nhu cầu của bạn ở Khám phá → Khách tìm thợ và liên hệ qua Zalo.",
                    "Photographers and artists see your request under Explore → Clients and contact you on Zalo.",
                  )}
                </p>
              </Card>
            )}
          </div>
          <div className="space-y-5">
            {creator && !wedding && (
              <Card title={t("Thiệp cưới online", "Online wedding invitations")}>
                <p className="text-sm text-stone-600">
                  {t(
                    "Làm thiệp cho chính bạn hoặc tặng khách hàng: 200+ mẫu, gửi qua Zalo, khách xác nhận dự tiệc ngay trên thiệp.",
                    "Make one for yourself or as a gift for clients: 200+ templates, sent over Zalo, guests RSVP right on the invitation.",
                  )}
                </p>
                <Link href="/dashboard/new" className="btn-secondary mt-3 inline-flex">
                  {t("Tạo thiệp miễn phí", "Create one for free")}
                </Link>
              </Card>
            )}
            <Suspense fallback={<div className="h-56 animate-pulse rounded-3xl bg-stone-200/60" />}>
              <Featured t={t} />
            </Suspense>
            <p className="px-1 text-center text-xs text-stone-500">
              <Link href={t.lang === "en" ? "/en" : "/about"} className="font-semibold text-stone-600 underline-offset-2 hover:underline">
                {t("Trang giới thiệu", "About")}
              </Link>{" "}
              ·{" "}
              <Link href={t.lang === "en" ? "/en#bang-gia" : "/about#bang-gia"} className="font-semibold text-stone-600 underline-offset-2 hover:underline">
                {t("Bảng giá", "Pricing")}
              </Link>
              {user.role === "ADMIN" && (
                <>
                  {" "}
                  ·{" "}
                  <Link href="/admin" className="font-semibold text-stone-600 underline-offset-2 hover:underline">
                    {t("Quản trị", "Admin")}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Card({ title, href, more, children, className = "" }: { title: ReactNode; href?: string; more?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-bold text-stone-900">{title}</h2>
        {href && (
          <Link href={href} className="shrink-0 whitespace-nowrap text-sm font-semibold text-rose-600">
            {more ?? <T vi="Xem" en="View" />} ›
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-stone-50 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <p className="mt-0.5 text-xl font-bold text-stone-900">{value}</p>
      {sub && <p className="text-xs text-stone-500">{sub}</p>}
    </div>
  );
}

function Welcome({ hasStudio, t }: { hasStudio: boolean; t: Tr }) {
  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-rose-50 via-white to-orange-50 p-6 shadow-sm ring-1 ring-rose-100">
      <p className="text-4xl" aria-hidden>
        <Icon name="invite" />
      </p>
      <h2 className="mt-2 text-xl font-bold text-stone-900">{t("Bắt đầu thiệp cưới của bạn", "Start your wedding invitation")}</h2>
      <p className="mt-1 text-sm text-stone-600">
        {t("Chọn một mẫu, điền tên và ngày cưới, gửi link qua Zalo. Mất khoảng 5 phút, miễn phí.", "Pick a template, add your names and date, share the link. About 5 minutes, free.")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/dashboard/new" className="btn-primary">
          {t("Tạo thiệp ngay", "Create it now")}
        </Link>
        <Link href={t.lang === "en" ? "/en/templates" : "/templates"} className="btn-secondary">
          {t("Xem mẫu thiệp", "Browse templates")}
        </Link>
      </div>
      {!hasStudio && (
        <p className="mt-5 border-t border-rose-100 pt-4 text-sm text-stone-600">
          {t("Bạn là thợ chụp hoặc họa sĩ?", "Are you a photographer or an artist?")}{" "}
          <Link href="/dashboard/studio" className="font-semibold text-rose-600">
            {t("Tạo Studio miễn phí", "Create a free Studio")} ›
          </Link>
        </p>
      )}
    </section>
  );
}

function countdown(days: number, t: Tr) {
  if (days > 0) return { big: String(days), small: t("ngày nữa là cưới", days === 1 ? "day to go" : "days to go") };
  if (days === 0) return { big: "♥", small: t("Hôm nay là ngày cưới!", "It's the wedding day!") };
  return { big: String(-days), small: t("ngày từ hôm cưới", days === -1 ? "day since the wedding" : "days since the wedding") };
}

function WeddingCard({ data, t }: { data: NonNullable<Awaited<ReturnType<typeof getWeddingHome>>>; t: Tr }) {
  const { focus, stats, days, wishes, others } = data;
  const c = countdown(days, t);
  const id = focus.id;
  // Việc nên làm tiếp (chỉ trước ngày cưới)
  const next: [string, string] | null =
    days < 0
      ? null
      : stats.photos === 0
        ? [`/dashboard/${id}`, t("Thêm ảnh cưới vào album thiệp", "Add wedding photos to the album")]
        : stats.tracks === 0
          ? [`/dashboard/${id}`, t("Chọn nhạc cho thiệp", "Pick music for the invitation")]
          : stats.guests === 0
            ? [`/dashboard/${id}/guests`, t("Nhập danh sách khách mời để gửi link riêng từng người", "Add your guest list to send each guest a personal link")]
            : stats.sent < stats.guests
              ? [`/dashboard/${id}/guests`, t(`Còn ${stats.guests - stats.sent} khách chưa gửi thiệp`, `${stats.guests - stats.sent} guests haven't been sent the invitation`)]
              : null;

  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/70">
      <div className="flex items-center gap-4 bg-gradient-to-br from-rose-500 to-orange-400 p-5 text-white">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/80">{t("Thiệp cưới", "Wedding invitation")}</p>
          <h2 className="mt-0.5 line-clamp-2 break-words text-xl font-bold leading-tight">
            {focus.groomName} &amp; {focus.brideName}
          </h2>
          <p className="mt-0.5 text-sm capitalize text-white/90">{formatWeddingDate(focus.eventDate, t.lang)}</p>
          <span className="mt-2 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
            {planLabel(focus.plan, t.lang)}
            {focus.hiddenAt && t(" · đang bị ẩn", " · hidden")}
          </span>
        </div>
        <div className="shrink-0 text-center">
          <p className="text-4xl font-bold leading-none">{c.big}</p>
          <p className="mt-1 max-w-[6.5rem] text-xs font-medium text-white/90">{c.small}</p>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("Đã gửi", "Sent")} value={stats.guests ? `${stats.sent}/${stats.guests}` : stats.sent} sub={t("khách mời", "guests")} />
          <Stat
            label={t("Đã mở thiệp", "Opened")}
            value={stats.opened}
            sub={stats.guests ? t(`trên ${stats.guests} khách`, `of ${stats.guests} guests`) : t("qua link riêng", "via personal links")}
          />
          <Stat
            label={t("Sẽ đến", "Coming")}
            value={stats.attending}
            sub={t(`${stats.people} người${stats.declined ? ` · ${stats.declined} vắng` : ""}`, `${stats.people} people${stats.declined ? ` · ${stats.declined} declined` : ""}`)}
          />
          <Stat label={t("Lời chúc mới", "New wishes")} value={stats.newWishes} sub={t("trong 7 ngày", "in 7 days")} />
        </div>
        {stats.newRsvps > 0 && <p className="text-sm font-semibold text-emerald-700">✓ {t(`${stats.newRsvps} khách vừa xác nhận trong 7 ngày qua`, `${stats.newRsvps} guests replied in the last 7 days`)}</p>}

        {next && (
          <Link href={next[0]} className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">
            <span>
              {t("Việc tiếp theo:", "Next up:")} {next[1]}
            </span>
            <span aria-hidden>›</span>
          </Link>
        )}

        {wishes.length > 0 && (
          <ul className="space-y-2">
            {wishes.map((w) => (
              <li key={w.id} className="rounded-2xl bg-rose-50/60 px-4 py-3 text-sm">
                <p className="line-clamp-2 text-stone-700">“{w.message}”</p>
                <p className="mt-1 text-xs font-semibold text-stone-500">{w.name}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Link href={`/dashboard/${id}`} className="btn-secondary justify-center whitespace-nowrap text-sm">
            {t("Quản lý", "Manage")}
          </Link>
          <Link href={`/dashboard/${id}/guests`} className="btn-secondary justify-center whitespace-nowrap text-sm">
            {t("Gửi thiệp", "Send")}
          </Link>
          <a href={`/invite/${focus.slug}`} target="_blank" rel="noopener" className="btn-secondary justify-center whitespace-nowrap text-sm">
            {t("Xem thiệp", "View")}
          </a>
        </div>

        {others.length > 0 && (
          <p className="text-sm text-stone-500">
            {t("Thiệp khác:", "Other invitations:")}{" "}
            {others.map((w, i) => (
              <span key={w.id}>
                {i > 0 && ", "}
                <Link href={`/dashboard/${w.id}`} className="font-semibold text-stone-700 hover:text-rose-600">
                  {w.groomName} &amp; {w.brideName}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

const ddmm = (d: Date) => {
  const k = dayKey(d);
  return `${k.slice(8)}/${k.slice(5, 7)}`;
};

function trend(cur: number, prev: number) {
  if (cur === prev) return null;
  const up = cur > prev;
  return <span className={`ml-1 text-xs font-semibold ${up ? "text-emerald-600" : "text-stone-400"}`}>{up ? `▲${cur - prev}` : `▼${prev - cur}`}</span>;
}

function StudioCard({
  profile,
  data,
  t,
}: {
  profile: NonNullable<Awaited<ReturnType<typeof getStudioHome>>>["profile"];
  data: NonNullable<NonNullable<Awaited<ReturnType<typeof getStudioHome>>>["creator"]>;
  t: Tr;
}) {
  const { bookings, requests, picks, signed, due, week, todayKey } = data;
  const today = Date.parse(`${todayKey}T00:00:00+07:00`);
  const dayLabel = (d: Date) => (dayKey(d) === todayKey ? t("Hôm nay", "Today") : d.getTime() >= today ? t("Ngày mai", "Tomorrow") : t("Đang diễn ra", "Ongoing"));
  const news = picks.length + signed.length + due.length + (requests ? 1 : 0);

  return (
    <>
      <Card title={t("Lịch hôm nay & ngày mai", "Today & tomorrow")} href="/dashboard/studio/calendar" more={t("Mở lịch", "Calendar")}>
        {requests > 0 && (
          <Link href="/dashboard/studio/calendar" className="mb-3 flex items-center justify-between rounded-2xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">
            <span>
              <Icon name="calendar" /> {t(`${requests} yêu cầu đặt lịch chờ bạn xác nhận`, `${requests} booking request${requests === 1 ? "" : "s"} waiting for you`)}
            </span>
            <span aria-hidden>›</span>
          </Link>
        )}
        {bookings.length === 0 ? (
          <p className="rounded-2xl bg-stone-50 px-4 py-3 text-sm text-stone-500">{t("Không có lịch nào hôm nay và ngày mai.", "Nothing booked today or tomorrow.")}</p>
        ) : (
          <ul className="space-y-2">
            {bookings.map((b) => (
              <li key={b.id}>
                <Link href={`/dashboard/studio/calendar/${b.id}`} className="flex gap-3 rounded-2xl bg-stone-50 px-4 py-3 active:bg-stone-100">
                  <span className="w-[6.5rem] shrink-0 text-xs font-semibold leading-tight text-stone-500">
                    {dayLabel(b.startAt)}
                    <span className="block text-sm text-stone-900">{rangeLabel(b, t.lang)}</span>
                  </span>
                  <span className="min-w-0 flex-1 text-sm leading-tight">
                    <span className="block truncate font-semibold text-stone-900">{b.isBlock ? `${b.title}` : b.title}</span>
                    <span className="block truncate text-xs text-stone-500">{[b.clientName, b.service, b.location].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {news > 0 && (
        <Card title={t("Cần bạn xem", "Needs your attention")}>
          <ul className="divide-y divide-stone-100 text-sm">
            {picks.map((p) => (
              <Row key={p.id} href={`/dashboard/studio/${p.album.id}#anh-khach-chon`} icon="checkCircle">
                <b>{p.guestName}</b> {t(`đã gửi ${p.count} ảnh chọn`, `sent ${p.count} picks`)} · {p.album.title}
              </Row>
            ))}
            {signed.map((c) => (
              <Row key={c.id} href={`/dashboard/studio/contracts/${c.id}`} icon="pen">
                <b>{c.clientName}</b> {t("đã ký hợp đồng", "signed contract")} {c.number}
              </Row>
            ))}
            {due.map((p) => {
              const late = p.dueDate && p.dueDate.getTime() < today;
              return (
                <Row key={p.id} href={`/dashboard/studio/contracts/${p.contract.id}`} icon="wallet">
                  {p.label} {moneyIn(t.lang, p.amountVnd)} · {p.contract.clientName}{" "}
                  <span className={late ? "font-semibold text-rose-600" : "text-stone-500"}>
                    {late ? t("quá hạn", "overdue") : t("hạn", "due")} {p.dueDate && ddmm(p.dueDate)}
                  </span>
                </Row>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title={profile.displayName} href="/dashboard/studio" more="Studio">
        {profile._count.albums === 0 ? (
          <Link href="/dashboard/studio" className="flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            <span>{t("Tạo album đầu tiên để gửi ảnh cho khách", "Create your first album to deliver photos")}</span>
            <span aria-hidden>›</span>
          </Link>
        ) : (
          <>
            <p className="mb-2 text-xs text-stone-500">{t("7 ngày qua (so với tuần trước)", "Last 7 days (vs the week before)")}</p>
            <div className="grid grid-cols-3 gap-2">
              <Stat label={t("Lượt xem", "Views")} value={<>{week.cur.views}{trend(week.cur.views, week.prev.views)}</>} />
              <Stat label={t("Lượt thích", "Likes")} value={<>{week.cur.likes}{trend(week.cur.likes, week.prev.likes)}</>} />
              <Stat label={t("Theo dõi", "Followers")} value={<>{week.cur.follows}{trend(week.cur.follows, week.prev.follows)}</>} />
            </div>
          </>
        )}
        {!profile.isPublic && <p className="mt-3 text-xs text-stone-500">{t("Trang Studio đang ẩn: chỉ album có mã PIN mở được cho khách.", "Your Studio page is hidden: only PIN albums open for clients.")}</p>}
      </Card>
    </>
  );
}

function Row({ href, icon, children }: { href: string; icon: IconName; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-2.5 active:bg-stone-50">
        <Icon name={icon} />
        <span className="min-w-0 flex-1 text-stone-700">{children}</span>
        <span className="text-stone-300" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}

async function Featured({ t }: { t: Tr }) {
  const items = (await getFeaturedMedia(9)).slice(0, 9);
  if (!items.length) return null;
  return (
    <Card title={t("Nổi bật tuần này", "Trending this week")} href="/explore" more={t("Khám phá", "Explore")}>
      <ul className="grid grid-cols-3 gap-1.5">
        {items.map((m) => (
          <li key={m.id}>
            <Link href={`/studio/${m.album.profile.username}/${m.album.slug}`} className="relative block aspect-square overflow-hidden rounded-xl bg-stone-100">
              <img src={studioMediaUrl(m.id, "thumb")} alt={m.caption ?? m.album.title} loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 truncate text-xs text-stone-500">{t("Từ", "From")} {[...new Set(items.map((m) => m.album.profile.displayName))].slice(0, 3).join(", ")}…</p>
    </Card>
  );
}
