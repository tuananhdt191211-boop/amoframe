/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import { WatermarkSettings } from "@/components/studio/WatermarkSettings";
import { wmSettings } from "@/lib/studio-watermark";
import Link from "next/link";
import { Suspense } from "react";
import { studioTodos } from "@/lib/studio-todo";
import { ProfileImages } from "@/components/studio/ProfileImages";
import { CreateAlbumForm, StudioProfileForm } from "@/components/studio/StudioForms";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getMyStudioProfile } from "@/lib/studio-dal";
import { creatorWeekStats } from "@/lib/trending";
import { ROLE_CHIP, ROLE_ICON, ROLE_LABEL, ROLE_LABEL_EN, STUDIO_LIMITS, formatBytes, storageLimitOf, isCreatorRole, studioMediaUrl, studioProfileImageUrl } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

type Tr = Awaited<ReturnType<typeof getTr>>;

export const metadata = { title: "Creator Studio" };

const VIS_BADGE = {
  PUBLIC: ["Công khai", "Public", "bg-emerald-50 text-emerald-800"],
  PASSCODE: ["Khóa PIN", "PIN locked", "bg-amber-50 text-amber-800"],
  PRIVATE: ["Riêng tư", "Private", "bg-stone-100 text-stone-600"],
} as const;

type Profile = NonNullable<Awaited<ReturnType<typeof getMyStudioProfile>>>;

/** Tương tác 7 ngày qua so với 7 ngày trước đó (chỉ chủ Studio xem, không cache) */
async function WeekStats({ profileId, t }: { profileId: string; t: Tr }) {
  const { cur, prev } = await creatorWeekStats(profileId);
  const rows = [
    [t("♥ Lượt thích", "♥ Likes"), cur.likes, prev.likes],
    [t("Lượt xem", "Views"), cur.views, prev.views],
    [t("Lượt lưu", "Saves"), cur.saves, prev.saves],
    [t("Bình luận", "Comments"), cur.comments, prev.comments],
    [t("Theo dõi mới", "New followers"), cur.follows, prev.follows],
  ] as const;
  const delta = (a: number, b: number) => {
    if (a === b) return { text: t("như tuần trước", "same as last week"), cls: "text-stone-400" };
    if (!b) return { text: t("mới tuần này", "new this week"), cls: "text-emerald-600" };
    const pct = Math.round(((a - b) / b) * 100);
    return pct > 0 ? { text: t(`▲ ${pct}% so với tuần trước`, `▲ ${pct}% vs last week`), cls: "text-emerald-600" } : { text: t(`▼ ${-pct}% so với tuần trước`, `▼ ${-pct}% vs last week`), cls: "text-rose-600" };
  };
  return (
    <section className="mt-6">
      <h2 className="mb-2 font-bold">
        {t("Tuần này", "This week")}
        <span className="mt-0.5 block text-xs font-normal text-stone-500 sm:ml-2 sm:mt-0 sm:inline">
          {t("7 ngày gần nhất · ảnh hay được thích, lưu, xem sẽ lên mục Nổi bật tuần ở Khám phá", "Last 7 days · photos that get liked, saved and viewed rise to Trending on Explore")}
        </span>
      </h2>
      <div className="card grid grid-cols-3 gap-y-4 !p-0 !py-4 sm:grid-cols-5 sm:divide-x sm:divide-stone-100">
        {rows.map(([label, a, b]) => {
          const d = delta(a, b);
          return (
            <div key={label} className="px-4 sm:px-5">
              <p className="text-xs font-semibold text-stone-500">{label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{a.toLocaleString(t("vi-VN", "en-US"))}</p>
              <p className={`mt-0.5 text-[11px] font-semibold ${d.cls}`}>{d.text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Việc cần làm: việc gấp trước, mỗi dòng mở thẳng chỗ xử lý. Không có việc thì không chiếm chỗ */
async function TodoPanel({ profileId, t }: { profileId: string; t: Tr }) {
  const todos = await studioTodos(profileId);
  if (!todos.length) return null;
  return (
    <section className="card mt-4 !p-0">
      <h2 className="px-5 pt-4 font-bold">{t("Việc cần làm", "To do")}</h2>
      <ul className="mt-2 divide-y divide-stone-100 border-t border-stone-100">
        {todos.map((d) => (
          <li key={d.key}>
            <Link href={d.href} className="flex items-center gap-3 px-5 py-3 text-sm transition hover:bg-rose-50/50">
              <span className={d.urgent ? "text-rose-600" : "text-stone-400"}>
                <Icon name={d.icon} />
              </span>
              <span className={`min-w-0 flex-1 ${d.urgent ? "font-semibold text-stone-900" : "text-stone-700"}`}>{t(d.vi, d.en)}</span>
              <span aria-hidden className="text-stone-400">
                <Icon name="arrowRight" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TABS = [
  { key: "album", label: "Album", en: "Albums" },
  { key: "ho-so", label: "Hồ sơ & ảnh", en: "Profile & photos" },
] as const;

/** Các bước để hồ sơ trông "đầy đủ" trên trang /studio và Khám phá */
function checklist(p: Profile, t: Tr) {
  const creator = isCreatorRole(p.role);
  const items = [
    { done: !!p.avatarKey, label: t("Ảnh đại diện", "Profile photo"), album: false },
    { done: !!p.coverKey, label: t("Ảnh bìa", "Cover photo"), album: false },
    {
      done: (p.bio ?? "").trim().length >= 40,
      label: creator ? t("Giới thiệu (từ 40 ký tự)", "About (40+ characters)") : t("Mô tả nhu cầu (từ 40 ký tự)", "Request description (40+ characters)"),
      album: false,
    },
    { done: p.specialties.length > 0, label: creator ? t("Thẻ chuyên môn", "Specialty tags") : t("Thẻ nhu cầu", "Request tags"), album: false },
    { done: !!(p.contactZalo || p.websiteUrl || p.instagramUrl || p.facebookUrl || p.tiktokUrl), label: t("Zalo hoặc một liên kết", "Zalo or a link"), album: false },
  ];
  if (creator) items.push({ done: p.albums.some((a) => a._count.items > 0), label: t("Album đầu tiên có ảnh", "First album with photos"), album: true });
  return items;
}

function Checklist({ profile, t }: { profile: Profile; t: Tr }) {
  const items = checklist(profile, t);
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;
  const pct = Math.round((done / items.length) * 100);
  return (
    <section className="card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{t("Hoàn thiện hồ sơ", "Complete your profile")}</h2>
        <span className="text-sm font-semibold text-rose-600">
          {done}/{items.length} {t("bước", "steps")}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-rose-600" style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.label}>
            <Link
              href={i.album ? "/dashboard/studio?tab=album#tao-album" : "/dashboard/studio?tab=ho-so"}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold ${
                i.done ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600 hover:bg-rose-50 hover:text-rose-700"
              }`}
            >
              {i.done ? "✓" : "○"} {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProfileTab({ profile, t }: { profile: Profile; t: Tr }) {
  return (
    <div className="space-y-6">
      <section className="card">
        <h2 className="text-lg font-bold">{isCreatorRole(profile.role) ? t("Ảnh hồ sơ & watermark", "Profile images & watermark") : t("Ảnh hồ sơ", "Profile images")}</h2>
        <div className="mt-4">
          <ProfileImages
            avatarUrl={studioProfileImageUrl(profile.id, "avatar", profile.avatarKey)}
            coverUrl={studioProfileImageUrl(profile.id, "cover", profile.coverKey)}
            watermarkUrl={studioProfileImageUrl(profile.id, "watermark", profile.watermarkKey)}
            watermark={isCreatorRole(profile.role)}
          />
        </div>
        {isCreatorRole(profile.role) && (
          <div className="mt-4">
            <WatermarkSettings logoUrl={studioProfileImageUrl(profile.id, "watermark", profile.watermarkKey)} initial={wmSettings(profile)} />
          </div>
        )}
      </section>
      <StudioProfileForm
        profile={{
          username: profile.username,
          displayName: profile.displayName,
          role: profile.role,
          bio: profile.bio,
          contactZalo: profile.contactZalo,
          location: profile.location,
          websiteUrl: profile.websiteUrl,
          instagramUrl: profile.instagramUrl,
          facebookUrl: profile.facebookUrl,
          tiktokUrl: profile.tiktokUrl,
          specialties: profile.specialties,
          isPublic: profile.isPublic,
          adminHidden: !!profile.adminHiddenAt,
        }}
      />
    </div>
  );
}

function AlbumTab({ profile, t }: { profile: Profile; t: Tr }) {
  const photoCount = profile.albums.reduce((n, a) => n + a._count.items, 0);
  const limit = storageLimitOf(profile);
  const usedPct = Math.min(100, (Number(profile.storageBytes) / Number(limit)) * 100);
  return (
    <>
      {/* Số liệu thư viện: một dải gọn thay vì bốn ô cao */}
      <div className="card grid grid-cols-2 gap-y-4 !p-0 sm:grid-cols-4 sm:divide-x sm:divide-stone-100">
        {[
          [t("Album", "Albums"), profile.albums.length.toLocaleString("vi-VN")],
          [t("Ảnh", "Photos"), photoCount.toLocaleString("vi-VN")],
          [t("Người theo dõi", "Followers"), profile._count.followers.toLocaleString("vi-VN")],
        ].map(([label, value]) => (
          <div key={label} className="px-5 pt-4 sm:py-4">
            <p className="text-xs font-semibold text-stone-500">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
        <div className="px-5 pb-4 sm:py-4">
          <p className="text-xs font-semibold text-stone-500">{t("Dung lượng", "Storage")}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatBytes(profile.storageBytes)}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={Math.round(usedPct)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${usedPct > 90 ? "bg-red-500" : "bg-rose-500"}`} style={{ width: `${Math.max(usedPct, 1)}%` }} />
          </div>
          <p className="mt-1 text-xs text-stone-500">
            {t("trên", "of")} {formatBytes(limit)}
          </p>
          {usedPct > 80 && <p className="mt-1 text-xs font-semibold text-rose-600">{t("Sắp đầy, tải thêm có thể bị chặn.", "Almost full, new uploads may be blocked.")}</p>}
          <Link href="/dashboard/studio/plan" className="mt-1 inline-block py-1 text-xs font-semibold text-brand hover:underline">
            {profile.studioPlan ? t("Gói dung lượng", "Storage plan") : t("Thêm dung lượng", "Get more storage")} <Icon name="arrowRight" />
          </Link>
        </div>
      </div>

      {/* Tạo album: khung rộng mở / thu ngay trên danh sách (mở sẵn khi chưa có album; link #tao-album tự mở) */}
      <details id="tao-album" open={profile.albums.length === 0} className="group card mt-6 scroll-mt-24 !p-0">
        <summary className="flex cursor-pointer list-none items-center gap-4 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-rose-500 text-lg text-white" aria-hidden>
            <Icon name="plus" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">{t("Tạo album mới", "New album")}</span>
            <span className="mt-0.5 block text-sm text-stone-500">
              {t("Album công khai để khoe tác phẩm, khóa PIN để trả ảnh cho khách.", "Public albums show your work; PIN-locked albums deliver photos to clients.")}
            </span>
          </span>
          <span className="shrink-0 text-stone-400 transition group-open:rotate-180" aria-hidden>
            <Icon name="chevron-down" />
          </span>
        </summary>
        <div className="border-t border-stone-100 p-5 sm:p-6">
          <CreateAlbumForm />
        </div>
      </details>

      <div className="mt-8">
        <section>
          <h2 className="text-xl font-bold">{t("Album của bạn", "Your albums")}</h2>
          {profile.albums.length > 0 ? (
            <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {profile.albums.map((a) => {
                const [vi, en, cls] = VIS_BADGE[a.visibility];
                const cover = a.items[0]?.id;
                return (
                  <li key={a.id}>
                    <Link href={`/dashboard/studio/${a.id}`} className="group block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70 transition hover:shadow-md">
                      <div className="aspect-[4/3] bg-rose-50">
                        {cover ? (
                          <img src={studioMediaUrl(cover)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center text-3xl opacity-60" aria-hidden>
                            <Icon name="image" />
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="truncate font-semibold">{a.title}</p>
                        <p className="mt-1 flex items-center justify-between gap-2 text-xs">
                          <span className={`rounded-full px-2 py-0.5 font-semibold ${cls}`}>{t(vi, en)}</span>
                          <span className="text-stone-500">
                            {a._count.items} {t("ảnh", "photos")}
                          </span>
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card mt-4 text-center text-sm text-stone-500">
              <p className="text-3xl" aria-hidden>
                <Icon name="image" />
              </p>
              <p className="mt-2">
                {t("Chưa có album nào. Tạo album đầu tiên ở khung “Tạo album mới”, rồi tải ảnh lên.", "No albums yet. Create your first one under “New album”, then upload photos.")}
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export default async function StudioDashboardPage({ searchParams }: PageProps<"/dashboard/studio">) {
  const [user, profile, sp, t] = await Promise.all([requireUser(), getMyStudioProfile(), searchParams, getTr()]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold text-rose-600">Creator Studio</p>
        <h1 className="mt-2 text-3xl font-normal">{t("Tạo hồ sơ Studio", "Create your Studio profile")}</h1>
        <p className="mt-2 text-stone-600">
          <b>{t("Nhiếp ảnh gia, họa sĩ:", "Photographers, artists:")}</b>{" "}
          {t(
            `trang cá nhân để khoe tác phẩm trên Khám phá, album khóa PIN trả ảnh cho khách, watermark logo, bán bản gốc. Miễn phí ${formatBytes(STUDIO_LIMITS.MAX_STORAGE_BYTES)}.`,
            `a page to show your work on Explore, PIN-locked albums to deliver photos, logo watermarks, selling originals. ${formatBytes(STUDIO_LIMITS.MAX_STORAGE_BYTES)} free.`,
          )}
          <br />
          <b>{t("Khách hàng:", "Clients:")}</b>{" "}
          {t(
            "đăng nhu cầu (chụp cưới, vẽ chân dung…) để thợ tìm đến bạn, theo dõi và lưu tác phẩm yêu thích.",
            "post what you need (wedding photos, a portrait…) so creators find you; follow and save work you love.",
          )}
        </p>
        <div className="mt-6">
          <StudioProfileForm profile={null} suggestedName={user.name ?? undefined} />
        </div>
        <p className="mt-6 text-center text-sm text-stone-500">
          {t("Chỉ muốn xem tác phẩm?", "Just want to browse?")}{" "}
          <Link href="/explore" className="font-semibold text-rose-600">
            {t("Khám phá", "Explore")}
          </Link>{" "}
          ·{" "}
          <Link href="/dashboard/studio/saved" className="font-semibold text-rose-600">
            {t("Tác phẩm đã lưu", "Saved work")}
          </Link>
        </p>
      </div>
    );
  }

  const creator = isCreatorRole(profile.role);
  const tab = creator && sp.tab === "ho-so" ? "ho-so" : "album";
  // Yêu cầu đặt lịch khách gửi, chờ trả lời
  const requests = creator ? await db.studioBooking.count({ where: { profileId: profile.id, status: "REQUEST" } }) : 0;
  const avatar = studioProfileImageUrl(profile.id, "avatar", profile.avatarKey);

  return (
    <>
      <div className="card flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-4">
        <div className="grid size-14 shrink-0 place-content-center overflow-hidden rounded-full bg-rose-50 text-2xl ring-2 ring-white shadow sm:size-16">
          {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <span aria-hidden><Icon name={ROLE_ICON[profile.role]} /></span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-rose-600">Creator Studio</p>
          <h1 className="truncate text-2xl font-normal">{profile.displayName}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs [&>span]:whitespace-nowrap">
            <span className={`rounded-full px-2.5 py-0.5 font-semibold ${ROLE_CHIP[profile.role]}`}>
              <Icon name={ROLE_ICON[profile.role]} /> {t(ROLE_LABEL[profile.role], ROLE_LABEL_EN[profile.role])}
            </span>
            <span className={`rounded-full px-2.5 py-0.5 font-semibold ${profile.isPublic ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"}`}>
              {profile.isPublic ? t("Đang công khai", "Public") : t("Đang ẩn", "Hidden")}
            </span>
          </p>
        </div>
        <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:w-auto">
          <Link href="/dashboard/studio/saved" className="btn-secondary whitespace-nowrap max-[379px]:!px-3">
            <Icon name="bookmark" /> {t("Đã lưu", "Saved")}
          </Link>
          <Link href={`/studio/${profile.username}`} className="btn-secondary justify-center whitespace-nowrap max-[379px]:!px-3">
            {t("Trang của bạn", "Your page")} <Icon name="arrowRight" />
          </Link>
        </div>
      </div>

      {creator && (
        <Suspense fallback={null}>
          <TodoPanel profileId={profile.id} t={t} />
        </Suspense>
      )}

      <Checklist profile={profile} t={t} />

      {creator && (
        <Link href="/apps#studio" className="card mt-4 flex items-center gap-3 !p-4 transition hover:ring-rose-200">
          <img src="/studio-app/pwa/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1 leading-snug">
            <span className="block font-semibold">{t("Cài app Amoframe Studio", "Get the Amoframe Studio app")}</span>
            <span className="block text-sm text-stone-500">{t("Lịch, album, khách và công nợ, gọn trên điện thoại", "Calendar, albums, clients and money on your phone")}</span>
          </span>
          <span aria-hidden className="text-stone-400"><Icon name="arrowRight" /></span>
        </Link>
      )}

      {creator && <WeekStats profileId={profile.id} t={t} />}

      {creator ? (
        <>
          <nav className="mt-6 flex gap-1 rounded-2xl bg-stone-100 p-1 sm:inline-flex" aria-label={t("Quản lý Studio", "Manage Studio")}>
            {TABS.map((tb) => (
              <Link
                key={tb.key}
                href={tb.key === "album" ? "/dashboard/studio" : `/dashboard/studio?tab=${tb.key}`}
                aria-current={tab === tb.key ? "page" : undefined}
                className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-center text-sm font-semibold transition sm:flex-none sm:px-5 ${
                  tab === tb.key ? "bg-white text-rose-600 shadow-sm" : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {t(tb.label, tb.en)}
              </Link>
            ))}
            <Link
              href="/dashboard/studio/calendar"
              className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-center text-sm font-semibold text-stone-600 transition hover:text-stone-900 sm:flex-none sm:px-5"
            >
              <Icon name="calendar" /> {t("Lịch", "Calendar")}
              {requests > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white">{requests}</span>}
            </Link>
          </nav>
          <div className="mt-6">{tab === "album" ? <AlbumTab profile={profile} t={t} /> : <ProfileTab profile={profile} t={t} />}</div>
        </>
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          <ProfileTab profile={profile} t={t} />
          <aside className="card space-y-3 lg:sticky lg:top-24">
            <h2 className="font-bold">{t("Tìm thợ ở đâu?", "Where to find creators?")}</h2>
            <Link href="/explore" className="block rounded-xl bg-rose-50 p-3 text-sm hover:bg-rose-100">
              <b className="text-rose-700"><Icon name="search" /> {t("Khám phá", "Explore")}</b>
              <span className="block text-xs text-stone-600">{t("Xem tác phẩm, lọc theo chuyên môn, theo dõi Studio bạn thích.", "Browse work, filter by specialty, follow Studios you like.")}</span>
            </Link>
            <Link href="/community" className="block rounded-xl bg-orange-50 p-3 text-sm hover:bg-orange-100">
              <b className="text-orange-700"><Icon name="comment" /> {t("Cộng đồng", "Community")}</b>
              <span className="block text-xs text-stone-600">{t("Đăng bài “Bàn luận” để hỏi giá, xin gợi ý thợ.", "Post in “Discussions” to ask about prices or get recommendations.")}</span>
            </Link>
            <Link href="/dashboard/studio/saved" className="block rounded-xl bg-sky-50 p-3 text-sm hover:bg-sky-100">
              <b className="text-sky-700"><Icon name="bookmark" /> {t("Đã lưu", "Saved")}</b>
              <span className="block text-xs text-stone-600">{t("Ảnh và tranh bạn đã lưu để gửi thợ làm mẫu.", "Photos and paintings you saved to show creators as references.")}</span>
            </Link>
          </aside>
        </div>
      )}
    </>
  );
}
