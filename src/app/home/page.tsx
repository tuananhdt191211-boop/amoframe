/* eslint-disable @next/next/no-img-element -- ảnh Studio đi qua route có kiểm tra quyền */
import type { Metadata } from "next";
import Link from "next/link";
import { PushPrompt } from "@/components/pwa/PushPrompt";
import { vapidKeys } from "@/lib/push";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { Landing } from "../Landing";
import { TEMPLATES } from "@/templates";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { dayKey, formatDay, rangeLabel } from "@/lib/booking";
import { moneyIn } from "@/lib/site-lang";
import { T } from "@/components/T";
import { getCurrentUser } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { getStudioHome, getWeddingHome } from "@/lib/home";
import { studioMediaUrl } from "@/lib/studio-tags";
import { photoUrl } from "@/lib/media";
import { getFeaturedMedia } from "@/lib/trending";
import { getTr } from "@/lib/site-lang-server";
import { planLabel } from "@/lib/plan-features";
import { WeddingHub } from "../dashboard/plan/WeddingHub";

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
  const [wedding, studio, t, push] = await Promise.all([getWeddingHome(user.id), getStudioHome(user.id), getTr(), vapidKeys().catch(() => null)]);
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
    ["/dashboard/plan", "clipboard", t("Kế hoạch", "Plan")],
    ["/dashboard/budget", "wallet", t("Thu chi", "Budget")],
    [t.lang === "en" ? "/en/templates" : "/templates", "palette", t("Mẫu thiệp", "Templates")],
    ["/explore", "compass", t("Khám phá", "Explore")],
    ["/community", "comment", t("Cộng đồng", "Community")],
  ];

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader />
      <main className="ui-stagger mx-auto w-full max-w-6xl flex-1 px-5 pb-24 pt-8 sm:pt-14 lg:px-8" style={{ "--d0": "0.05s" } as CSSProperties}>
        <header>
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-stone-500">{formatDay(dayKey(new Date()), t.lang)}</p>
          <h1 className="mt-3 text-[2.1rem] text-stone-900 sm:text-[3.2rem]">
            {hello}, <em className="font-normal italic text-rose-800">{name}</em>
          </h1>
          <span className="br-rule mt-6 max-w-md" aria-hidden />
        </header>
        {/* Mời bật thông báo (tự bật lại nếu máy này đã cho phép); mặc định nhận mọi loại tin */}
        {push && <PushPrompt publicKey={push.publicKey} className="mt-6" />}

        <nav
          className="-mx-5 mt-8 flex overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:rounded-[1.25rem] sm:bg-white sm:px-2 sm:py-2 sm:shadow-[0_16px_36px_-30px_rgb(28_25_23/0.3)] sm:ring-1 sm:ring-stone-900/[0.06]"
          aria-label={t("Lối tắt", "Shortcuts")}
        >
          {/* web-only: việc của thợ ẩn trong app Amoframe Thiệp vì đã có app Amoframe Studio, web vẫn đủ */}
          {actions.map(([href, icon, label], i) => (
            <Link
              key={href}
              href={href}
              className={`${href.startsWith("/dashboard/studio") ? "web-only " : ""}br-tile group flex min-w-[5.75rem] flex-1 flex-col items-center gap-2.5 rounded-2xl px-2 py-3.5 text-center text-[12.5px] font-medium text-stone-600 transition-colors duration-300 hover:text-stone-900 sm:min-w-0 ${i > 0 ? "sm:border-l sm:border-stone-900/[0.06] sm:rounded-none" : ""}`}
            >
              <span className="br-tile-ico grid h-11 w-11 place-content-center rounded-full border border-stone-900/10 bg-white text-[1.15rem] text-stone-800 sm:bg-[#faf7f3]">
                <Icon name={icon} />
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            {wedding ? <WeddingCard data={wedding} t={t} /> : !creator && <Welcome hasStudio={!!studio} t={t} />}
            {creator && !wedding && (
              <div className="app-only">
                <Welcome hasStudio t={t} />
              </div>
            )}
            {creator && studio && (
              <>
                <div className="web-only space-y-6">
                  <StudioCard profile={studio.profile} data={creator} t={t} />
                </div>
                <div className="app-only">
                  <Card title={t("Công việc của studio", "Your studio work")} href="/apps#studio" more={t("Mở app", "Open the app")}>
                    <p className="text-sm leading-relaxed text-stone-600">
                      {t("Lịch chụp, album, hợp đồng và khách hàng nằm trong app riêng Amoframe Studio, dùng chung tài khoản này.", "Shoots, albums, contracts and clients live in the separate Amoframe Studio app, with this same account.")}
                    </p>
                  </Card>
                </div>
              </>
            )}
            {studio && !creator && (
              <Card title={t("Hồ sơ tìm thợ", "Your request profile")} href="/dashboard/studio" more={t("Sửa hồ sơ", "Edit profile")}>
                <p className="text-sm leading-relaxed text-stone-600">
                  {t(
                    "Thợ chụp, họa sĩ xem nhu cầu của bạn ở Khám phá → Khách tìm thợ và liên hệ qua Zalo.",
                    "Photographers and artists see your request under Explore → Clients and contact you on Zalo.",
                  )}
                </p>
              </Card>
            )}
          </div>
          <div className="space-y-6">
            {creator && !wedding && (
              <div className="web-only">
                <Card title={t("Thiệp cưới online", "Online wedding invitations")}>
                  <p className="text-sm leading-relaxed text-stone-600">
                    {t(
                      "Làm thiệp cho chính bạn hoặc tặng khách hàng: 200+ mẫu, gửi qua Zalo, khách xác nhận dự tiệc ngay trên thiệp.",
                      "Make one for yourself or as a gift for clients: 200+ templates, sent over Zalo, guests RSVP right on the invitation.",
                    )}
                  </p>
                  <Link href="/dashboard/new" className="btn-secondary mt-4 inline-flex text-sm">
                    {t("Tạo thiệp miễn phí", "Create one for free")} <span className="br-arrow" aria-hidden>→</span>
                  </Link>
                </Card>
              </div>
            )}
            {/* Chuẩn bị cưới: đếm ngược, việc cần làm, tiền và những gì sắp đến hạn (thợ chụp chưa có thiệp thì ẩn khi trống) */}
            <Suspense fallback={<div className="h-64 animate-pulse rounded-[1.25rem] bg-stone-200/50" />}>
              <WeddingHub hideEmpty={!!creator && !wedding} />
            </Suspense>
            <Suspense fallback={<div className="h-72 animate-pulse rounded-[1.25rem] bg-stone-200/50" />}>
              <Featured t={t} />
            </Suspense>
            <p className="px-1 text-center text-xs text-stone-500">
              <Link href={t.lang === "en" ? "/en" : "/about"} className="transition-colors hover:text-stone-900">
                {t("Trang giới thiệu", "About")}
              </Link>
              <span className="mx-2 text-stone-300">·</span>
              <Link href={t.lang === "en" ? "/en#bang-gia" : "/about#bang-gia"} className="transition-colors hover:text-stone-900">
                {t("Bảng giá", "Pricing")}
              </Link>
              {user.role === "ADMIN" && (
                <>
                  <span className="mx-2 text-stone-300">·</span>
                  <Link href="/admin" className="transition-colors hover:text-stone-900">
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
    <section className={`rounded-[1.25rem] bg-white p-6 shadow-[0_16px_36px_-30px_rgb(28_25_23/0.3)] ring-1 ring-stone-900/[0.06] ${className}`}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-[15px] font-semibold text-stone-900">{title}</h2>
        {href && (
          <Link href={href} className="shrink-0 whitespace-nowrap text-[13px] text-stone-500 transition-colors hover:text-stone-900">
            {more ?? <T vi="Xem" en="View" />} <span className="br-arrow" aria-hidden>→</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Số đếm lên khi trang mở (br-count); số thật cho trình đọc màn hình */
function Count({ n }: { n: number }) {
  return (
    <>
      <span className="br-count tabular-nums" style={{ "--to": n } as CSSProperties} aria-hidden />
      <span className="sr-only">{n}</span>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="px-1 py-1 sm:px-5 sm:first:pl-0">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-stone-500">{label}</p>
      <p className="mt-2 text-[1.9rem] font-light leading-none tracking-tight text-stone-900">{typeof value === "number" ? <Count n={value} /> : value}</p>
      {sub && <p className="mt-1.5 text-xs text-stone-500">{sub}</p>}
    </div>
  );
}

function Welcome({ hasStudio, t }: { hasStudio: boolean; t: Tr }) {
  return (
    <section className="br-noir rounded-[1.25rem] p-7 sm:p-9">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-white/55">{t("Bắt đầu", "Get started")}</p>
      <h2 className="mt-3 font-display text-[1.9rem] font-normal leading-tight sm:text-4xl">{t("Thiệp cưới của bạn, trong năm phút", "Your wedding invitation, in five minutes")}</h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70">
        {t("Chọn một mẫu, điền tên và ngày cưới, gửi link qua Zalo. Miễn phí.", "Pick a template, add your names and date, share the link. Free.")}
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Link href="/dashboard/new" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-medium text-stone-900 transition hover:-translate-y-px hover:bg-rose-50">
          {t("Tạo thiệp ngay", "Create it now")} <span className="br-arrow" aria-hidden>→</span>
        </Link>
        <Link href={t.lang === "en" ? "/en/templates" : "/templates"} className="inline-flex items-center rounded-full border border-white/25 px-6 py-2.5 text-sm font-medium text-white transition hover:border-white/60">
          {t("Xem mẫu thiệp", "Browse templates")}
        </Link>
      </div>
      {!hasStudio && (
        <p className="mt-7 border-t border-white/10 pt-5 text-sm text-white/65">
          {t("Bạn là thợ chụp hoặc họa sĩ?", "Are you a photographer or an artist?")}{" "}
          <Link href="/dashboard/studio" className="web-only font-medium text-white underline decoration-white/30 underline-offset-4 transition hover:decoration-white">
            {t("Tạo Studio miễn phí", "Create a free Studio")}
          </Link>
          <Link href="/apps#studio" className="app-only font-medium text-white underline decoration-white/30 underline-offset-4">
            {t("Dùng app Amoframe Studio", "Use the Amoframe Studio app")}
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
  const { focus, stats, days, wishes, others, cover } = data;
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
    <section className="overflow-hidden rounded-[1.25rem] bg-white shadow-[0_24px_48px_-34px_rgb(28_25_23/0.45)] ring-1 ring-stone-900/[0.06]">
      <div className={`br-noir relative flex min-h-[16rem] flex-col justify-end px-6 pb-7 pt-6 sm:min-h-[20rem] sm:px-8 sm:pb-9 ${cover ? "br-has-photo" : ""}`}>
        {cover && (
          <>
            <img src={photoUrl(cover, "lg")} alt="" className="br-cover absolute inset-0 -z-10 h-full w-full object-cover object-[50%_22%]" />
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-black/10" aria-hidden />
          </>
        )}
        <div className="absolute inset-x-6 top-6 flex items-center justify-between gap-3 sm:inset-x-8">
          <span className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.26em] text-white/70">
            {t("Thiệp cưới", "Wedding invitation")}
            <span className="rounded-full border border-white/25 px-2.5 py-0.5 text-[10px] tracking-[0.18em] text-white/90 backdrop-blur-sm">
              {planLabel(focus.plan, t.lang)}
              {focus.hiddenAt && t(" · đang bị ẩn", " · hidden")}
            </span>
          </span>
          {!cover && (
            <Link href={`/dashboard/${id}`} className="whitespace-nowrap text-xs text-white/60 underline decoration-white/25 underline-offset-4 transition hover:text-white">
              {t("Thêm ảnh bìa", "Add a cover photo")}
            </Link>
          )}
        </div>
        {/* Tên đủ chiều ngang (không bị số ngày ép xuống ba dòng trên điện thoại); ngày cưới và đếm ngược ở hàng dưới */}
        <div className="mt-16">
          <h2 className="line-clamp-3 text-balance break-words font-display text-[2rem] font-normal leading-[1.08] [text-shadow:0_2px_24px_rgb(0_0_0/0.35)] sm:line-clamp-2 sm:text-[2.8rem]">
            {focus.groomName} <span className="italic text-rose-200">&amp;</span> {focus.brideName}
          </h2>
          <div className="mt-4 flex items-end justify-between gap-4 border-t border-white/20 pt-4">
            <p className="text-sm text-white/75 first-letter:uppercase">{formatWeddingDate(focus.eventDate, t.lang)}</p>
            <div className="flex shrink-0 items-end gap-2 text-right">
              <p className="font-display text-[2.6rem] font-normal leading-none lining-nums sm:text-[3.4rem]">{/^\d+$/.test(c.big) ? <Count n={Number(c.big)} /> : c.big}</p>
              <p className="mb-1 max-w-[5.5rem] text-balance text-left text-[10px] font-medium uppercase leading-tight tracking-[0.14em] text-white/70 sm:max-w-[7rem] sm:text-[10.5px]">{c.small}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6 p-6 sm:p-8">
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-stone-900/[0.07]">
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
        {stats.newRsvps > 0 && <p className="text-sm font-medium text-emerald-700">✓ {t(`${stats.newRsvps} khách vừa xác nhận trong 7 ngày qua`, `${stats.newRsvps} guests replied in the last 7 days`)}</p>}

        {next && (
          <Link
            href={next[0]}
            className="group flex items-center justify-between gap-4 rounded-2xl border border-stone-900/[0.08] px-4 py-3.5 transition-colors duration-300 hover:border-stone-900/30"
          >
            <span className="min-w-0">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.18em] text-rose-700">{t("Việc tiếp theo", "Next up")}</span>
              <span className="mt-0.5 block text-sm text-stone-800">{next[1]}</span>
            </span>
            <span className="br-arrow text-stone-400 group-hover:text-stone-900" aria-hidden>
              →
            </span>
          </Link>
        )}

        {wishes.length > 0 && (
          <ul className="space-y-2.5">
            {wishes.map((w) => (
              <li key={w.id} className="border-l-2 border-rose-200 py-1 pl-4">
                <p className="line-clamp-2 font-display text-[15px] italic leading-relaxed text-stone-700">“{w.message}”</p>
                <p className="mt-1 text-xs text-stone-500">{w.name}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <Link href={`/dashboard/${id}`} className="btn-secondary justify-center whitespace-nowrap !px-2 text-[13px] sm:!px-3 sm:text-sm">
            {t("Quản lý", "Manage")}
          </Link>
          <Link href={`/dashboard/${id}/guests`} className="btn-primary justify-center whitespace-nowrap !px-2 text-[13px] sm:!px-3 sm:text-sm">
            {t("Gửi thiệp", "Send")}
          </Link>
          <a href={`/invite/${focus.slug}`} target="_blank" rel="noopener" className="btn-secondary justify-center whitespace-nowrap !px-2 text-[13px] sm:!px-3 sm:text-sm">
            {t("Xem thiệp", "View")} <span className="max-[379px]:hidden"><span className="br-arrow" aria-hidden>↗</span></span>
          </a>
        </div>

        {others.length > 0 && (
          <p className="text-sm text-stone-500">
            {t("Thiệp khác:", "Other invitations:")}{" "}
            {others.map((w, i) => (
              <span key={w.id}>
                {i > 0 && ", "}
                <Link href={`/dashboard/${w.id}`} className="font-medium text-stone-700 transition-colors hover:text-stone-900">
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
  return <span className={`ml-1.5 font-sans text-xs font-medium ${up ? "text-emerald-600" : "text-stone-400"}`}>{up ? `▲${cur - prev}` : `▼${prev - cur}`}</span>;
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
            <span className="br-arrow" aria-hidden>→</span>
          </Link>
        )}
        {bookings.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-900/10 px-4 py-4 text-sm text-stone-500">{t("Không có lịch nào hôm nay và ngày mai.", "Nothing booked today or tomorrow.")}</p>
        ) : (
          <ul className="space-y-2">
            {bookings.map((b) => (
              <li key={b.id}>
                <Link href={`/dashboard/studio/calendar/${b.id}`} className="flex gap-3 rounded-2xl border border-stone-900/[0.06] bg-[#faf7f3] px-4 py-3 transition-colors hover:border-stone-900/20">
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
          <Link href="/dashboard/studio" className="flex items-center justify-between rounded-2xl border border-stone-900/[0.08] px-4 py-3.5 text-sm text-stone-800 transition-colors hover:border-stone-900/30">
            <span>{t("Tạo album đầu tiên để gửi ảnh cho khách", "Create your first album to deliver photos")}</span>
            <span className="br-arrow" aria-hidden>→</span>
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
      <Link href={href} className="group flex items-center gap-3 py-3 active:bg-stone-50">
        <span className="grid h-8 w-8 shrink-0 place-content-center rounded-full bg-[#f4efe9] text-stone-700">
          <Icon name={icon} />
        </span>
        <span className="min-w-0 flex-1 text-stone-700">{children}</span>
        <span className="br-arrow text-stone-300 group-hover:text-stone-900" aria-hidden>
          →
        </span>
      </Link>
    </li>
  );
}

async function Featured({ t }: { t: Tr }) {
  const items = (await getFeaturedMedia(9)).slice(0, 9);
  if (!items.length) return <Inspiration t={t} />;
  return (
    <Card title={t("Nổi bật tuần này", "Trending this week")} href="/explore" more={t("Khám phá", "Explore")}>
      <ul className="ui-stagger grid grid-cols-3 gap-2" style={{ "--d0": "0.2s" } as CSSProperties}>
        {items.map((m) => (
          <li key={m.id}>
            <Link href={`/studio/${m.album.profile.username}/${m.album.slug}`} className="br-zoom relative block aspect-[4/5] overflow-hidden rounded-xl bg-stone-100">
              <img src={studioMediaUrl(m.id, "thumb")} alt={m.caption ?? m.album.title} loading="lazy" className="h-full w-full object-cover" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3 truncate text-xs text-stone-500">{t("Từ", "From")} {[...new Set(items.map((m) => m.album.profile.displayName))].slice(0, 3).join(", ")}…</p>
    </Card>
  );
}

/** Chưa có ảnh nổi bật (site mới, máy dev): thẻ cảm hứng bằng ảnh cưới có sẵn, dẫn tới Mẫu thiệp */
function Inspiration({ t }: { t: Tr }) {
  const photos = ["red", "white", "bouquet"];
  return (
    <Card title={t("Cảm hứng cho thiệp của bạn", "Inspiration for your invitation")} href={t.lang === "en" ? "/en/templates" : "/templates"} more={t("Mẫu thiệp", "Templates")}>
      <Link href={t.lang === "en" ? "/en/templates" : "/templates"} className="ui-stagger grid grid-cols-3 gap-2" style={{ "--d0": "0.2s" } as CSSProperties}>
        {photos.map((p) => (
          <span key={p} className="br-zoom relative block aspect-[4/5] overflow-hidden rounded-xl bg-stone-100">
            <img src={`/mau/${p}-sm.webp`} alt="" loading="lazy" className="h-full w-full object-cover" />
          </span>
        ))}
      </Link>
      <p className="mt-3 text-xs leading-relaxed text-stone-500">
        {t(`${TEMPLATES.length} mẫu thiệp: hiện đại, cổ điển, châu Âu và truyền thống Việt.`, `${TEMPLATES.length} templates: modern, classic, European and traditional Vietnamese.`)}
      </p>
    </Card>
  );
}
