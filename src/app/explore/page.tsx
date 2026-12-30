import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PageIntro, SiteFooter, SiteHeader } from "@/components/site/Brand";
import type { GalleryItem } from "@/components/studio/MasonryGallery";
import { GallerySkeleton, LikedGallery, toMeta } from "@/components/studio/StudioServer";
import type { CreatorRole } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/dal";
import { getFollowingFeed } from "@/lib/studio-dal";
import { getClientRequests, getPublicFeed } from "@/lib/studio-public";
import { getFeaturedMedia, getRecentStudioVideos, getTopCreators, getTrendingAlbums, getTrendingFeed } from "@/lib/trending";
import { formatDuration, videoThumb } from "@/lib/studio-video";
import { FeaturedCarousel } from "@/components/studio/FeaturedCarousel";
import { CREATOR_SPECIALTIES, ROLE_LABEL, ROLE_LABEL_EN, roleL, SPECIALTIES_BY_ROLE, specialtyLabel, studioMediaUrl, studioProfileImageUrl } from "@/lib/studio-tags";
import { Avatar } from "@/components/studio/MasonryGallery";
import { zaloLink } from "@/components/studio/StudioServer";
import { Icon } from "@/components/MenuIcon";
import { T, TL, type L } from "@/components/T";

export const metadata: Metadata = pageMeta("/explore", {
  title: "Tìm nhiếp ảnh gia cưới và họa sĩ",
  description: "Xem tác phẩm của nhiếp ảnh gia và họa sĩ: ảnh cưới, chân dung, phong cảnh, tranh sơn dầu, màu nước. Tìm người chụp, người vẽ cho ngày vui của bạn.",
});

type Search = Record<string, string | string[] | undefined>;
type Filters = { tab?: string; nghe?: string; chuyenMon?: string; can?: string; sap?: string; sau?: string };

const ROLES: [param: string, role: "PHOTOGRAPHER" | "ARTIST", label: L][] = [
  ["nhiep-anh", "PHOTOGRAPHER", { vi: "Nhiếp ảnh", en: "Photography" }],
  ["hoa-si", "ARTIST", { vi: "Hội họa", en: "Painting" }],
];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parse(sp: Search): Filters {
  const nghe = one(sp.nghe);
  const chuyenMon = one(sp["chuyen-mon"]);
  const can = one(sp.can);
  const sau = one(sp.sau);
  const tab = one(sp.tab);
  return {
    tab: tab === "dang-theo-doi" || tab === "khach" ? tab : undefined,
    nghe: ROLES.some(([p]) => p === nghe) ? nghe : undefined,
    chuyenMon: CREATOR_SPECIALTIES.some((s) => s.value === chuyenMon) ? chuyenMon : undefined,
    can: SPECIALTIES_BY_ROLE.CLIENT.some((s) => s.value === can) ? can : undefined,
    // Mặc định "Nổi bật tuần"; link cũ ?sap=noi-bat cũng về đây
    sap: one(sp.sap) === "moi" || one(sp.sap) === "yeu-thich" ? one(sp.sap) : undefined,
    sau: sau && /^[a-z0-9]{10,40}$/.test(sau) ? sau : undefined,
  };
}

/** Link giữ nguyên các bộ lọc khác, bỏ con trỏ trang (trừ khi truyền `sau`) */
function href(f: Filters, patch: Partial<Filters>) {
  const next = { ...f, sau: undefined, ...patch };
  const q = new URLSearchParams();
  if (next.tab) q.set("tab", next.tab);
  if (next.nghe) q.set("nghe", next.nghe);
  if (next.chuyenMon) q.set("chuyen-mon", next.chuyenMon);
  if (next.can) q.set("can", next.can);
  if (next.sap) q.set("sap", next.sap);
  if (next.sau) q.set("sau", next.sau);
  const s = q.toString();
  return s ? `/explore?${s}` : "/explore";
}

function Chip({ href: to, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={to}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active ? "bg-rose-600 text-white shadow-sm" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:text-stone-900"
      }`}
    >
      {children}
    </Link>
  );
}

/** Phần chung của feed công khai (cache) và feed đang theo dõi (theo người dùng) */
type FeedRow = {
  id: string;
  width: number;
  height: number;
  caption: string | null;
  likeCount: number;
  viewCount?: number;
  metadata: unknown;
  week?: { likes: number } | null;
  rank?: number | null;
  album: { slug: string; title: string; profile: { id: string; username: string; displayName: string; role: CreatorRole; avatarKey: string | null } };
};

function toGallery(items: FeedRow[]): GalleryItem[] {
  return items.map((m) => ({
    id: m.id,
    width: m.width,
    height: m.height,
    caption: m.caption,
    likeCount: m.likeCount,
    metadata: toMeta(m.metadata),
    author: {
      username: m.album.profile.username,
      displayName: m.album.profile.displayName,
      role: m.album.profile.role,
      avatarUrl: studioProfileImageUrl(m.album.profile.id, "avatar", m.album.profile.avatarKey),
    },
    album: { href: `/studio/${m.album.profile.username}/${m.album.slug}`, title: m.album.title },
    viewCount: m.viewCount,
    badge:
      m.rank && m.rank <= 3 ? (
        <T vi={`#${m.rank} tuần`} en={`#${m.rank} this week`} />
      ) : m.week?.likes ? (
        <T vi={`+${m.week.likes} ♥ tuần này`} en={`+${m.week.likes} ♥ this week`} />
      ) : null,
  }));
}

/** Băng chuyền ảnh nổi bật tuần (cache 15 phút) */
async function Featured() {
  const items = await getFeaturedMedia(15);
  if (items.length < 3) return null;
  return (
    <FeaturedCarousel
      items={items.map((m) => ({
        id: m.id,
        width: m.width,
        height: m.height,
        title: m.caption || m.album.title,
        href: `/studio/${m.album.profile.username}/${m.album.slug}`,
        author: {
          username: m.album.profile.username,
          displayName: m.album.profile.displayName,
          avatarUrl: studioProfileImageUrl(m.album.profile.id, "avatar", m.album.profile.avatarKey),
          roleLabel: roleL(m.album.profile.role),
        },
        rank: m.rank,
        weekLikes: m.week?.likes ?? 0,
        views: m.viewCount,
        likes: m.likeCount,
      }))}
    />
  );
}

/** Phim cưới & video mới từ album công khai (bấm vào mở album ở mục #video) */
async function RecentVideos() {
  const videos = await getRecentStudioVideos(8);
  if (!videos.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold text-stone-900">
        <Icon name="video" /> <T vi="Phim cưới & video mới" en="New wedding films & videos" />
      </h2>
      <ul className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {videos.map((v) => {
          const thumb = videoThumb({ id: v.id, provider: v.provider, ref: v.ref, poster: true });
          return (
            <li key={v.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
              <Link href={`/studio/${v.album.profile.username}/${v.album.slug}#video`} className="group block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="relative aspect-video overflow-hidden bg-stone-900">
                  {thumb && (
                    // eslint-disable-next-line @next/next/no-img-element -- ảnh bìa video (YouTube / route có kiểm tra quyền)
                    <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105 group-hover:opacity-100" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 pl-0.5 text-lg text-rose-600 shadow-lg transition group-hover:scale-110">▶</span>
                  </span>
                  {v.durationSec ? <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{formatDuration(v.durationSec)}</span> : null}
                </div>
                <div className="p-3">
                  <p className="truncate font-semibold text-stone-900 group-hover:text-rose-600">{v.title ?? v.album.title}</p>
                  <p className="truncate text-xs text-stone-500">{v.album.profile.displayName}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Album nổi bật tuần + bảng người sáng tác được thích nhiều nhất tuần */
async function WeeklyBoard() {
  const [albums, creators] = await Promise.all([getTrendingAlbums(6), getTopCreators(5)]);
  if (!albums.length && !creators.length) return null;
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
      {albums.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-baseline justify-between text-lg font-bold text-stone-900">
            <T vi="Album nổi bật tuần" en="Top albums this week" />{" "}
            <span className="text-xs font-normal text-stone-500">
              <T vi="theo lượt thích, lưu, bình luận, lượt xem 7 ngày" en="by likes, saves, comments and views over 7 days" />
            </span>
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {albums.map((a) => (
              <li key={a.id}>
                <Link href={`/studio/${a.profile.username}/${a.slug}`} className="group block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="relative aspect-[4/3] overflow-hidden bg-stone-200">
                    {/* eslint-disable-next-line @next/next/no-img-element -- ảnh Studio đã nén */}
                    <img src={studioMediaUrl(a.cover!, "thumb")} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                    <span className="absolute left-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-xs font-bold text-white backdrop-blur">#{a.rank}</span>
                  </div>
                  <div className="p-3">
                    <p className="truncate font-semibold text-stone-900 group-hover:text-rose-600">{a.title}</p>
                    <p className="truncate text-xs text-stone-500">{a.profile.displayName}</p>
                    <p className="mt-1.5 flex flex-wrap gap-x-2.5 text-xs text-stone-600">
                      {a.week.likes > 0 && <span className="font-semibold text-rose-600">♥ {a.week.likes} <T vi="tuần này" en="this week" /></span>}
                      {a.views > 0 && <span><Icon name="eye" /> {a.views.toLocaleString("vi-VN")}</span>}
                      <span>
                        {a.count} <T vi="ảnh" en="photos" />
                      </span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {creators.length > 0 && (
        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
          <h2 className="mb-2 px-1 text-lg font-bold text-stone-900">
            <T vi="Được thích nhiều tuần này" en="Most loved this week" />
          </h2>
          <ol className="divide-y divide-stone-100">
            {creators.map((c) => (
              <li key={c.id}>
                <Link href={`/studio/${c.username}`} className="flex items-center gap-3 rounded-xl px-1 py-2.5 transition hover:bg-rose-50/60">
                  <span className={`w-5 text-center text-sm font-bold ${c.rank <= 3 ? "text-rose-600" : "text-stone-400"}`}>{c.rank}</span>
                  <Avatar name={c.displayName} url={studioProfileImageUrl(c.id, "avatar", c.avatarKey)} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-stone-900">{c.displayName}</span>
                    <span className="block truncate text-xs text-stone-500">
                      <T vi={ROLE_LABEL[c.role]} en={ROLE_LABEL_EN[c.role]} />
                      {c.location ? ` · ${c.location}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    <span className="block font-semibold text-rose-600">♥ {c.week.likes}</span>
                    {c.week.follows > 0 && <span className="block text-stone-500">+{c.week.follows} <T vi="theo dõi" en="followers" /></span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Pager({ f, nextCursor }: { f: Filters; nextCursor: string | null }) {
  if (!f.sau && !nextCursor) return null;
  return (
    <div className="mt-10 flex justify-center gap-3">
      {f.sau && (
        <Link href={href(f, {})} className="btn-secondary">
          ↑ <T vi="Về đầu" en="Back to start" />
        </Link>
      )}
      {nextCursor && (
        <Link href={href(f, { sau: nextCursor })} className="btn-secondary">
          <T vi="Xem thêm" en="More" /> →
        </Link>
      )}
    </div>
  );
}

function Tabs({ f }: { f: Filters }) {
  return (
    <div className="-mx-3 mb-5 flex justify-center gap-5 overflow-x-auto whitespace-nowrap border-b border-stone-200 px-3 text-sm font-semibold sm:gap-6">
      {(
        [
          [undefined, "Dành cho bạn", "For you"],
          ["dang-theo-doi", "Đang theo dõi", "Following"],
          ["khach", "Khách tìm thợ", "Client requests"],
        ] as const
      
      ).map(([tab, label, en]) => (
        <Link
          key={label}
          href={href({}, { tab })}
          scroll={false}
          aria-current={f.tab === tab ? "page" : undefined}
          className={`-mb-px border-b-2 pb-3 transition ${f.tab === tab ? "border-rose-500 text-rose-600" : "border-transparent text-stone-500 hover:text-stone-900"}`}
        >
          <T vi={label} en={en} />
        </Link>
      ))}
    </div>
  );
}

/** Tab "Khách tìm thợ": hồ sơ khách hàng công khai, lọc theo nhu cầu (dữ liệu cache) */
async function ClientRequests({ f }: { f: Filters }) {
  const { items, nextCursor } = await getClientRequests({ need: f.can, cursor: f.sau });
  return (
    <>
      <p className="mx-auto mb-4 max-w-xl text-center text-sm text-stone-600">
        <T
          vi="Cô dâu chú rể và khách hàng đang tìm thợ chụp, họa sĩ. Xem nhu cầu rồi liên hệ trực tiếp qua Zalo hoặc trang của họ."
          en="Couples and clients looking for a photographer or an artist. Read what they need, then contact them on Zalo or through their page."
        />
      </p>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:flex-wrap sm:justify-center">
        <Chip href={href(f, { can: undefined })} active={!f.can}>
          <T vi="Mọi nhu cầu" en="All requests" />
        </Chip>
        {SPECIALTIES_BY_ROLE.CLIENT.map((s) => (
          <Chip key={s.value} href={href(f, { can: s.value })} active={f.can === s.value}>
            <T vi={s.label} en={s.en} />
          </Chip>
        ))}
      </div>
      {items.length > 0 ? (
        <ul className="ui-reveal-grid mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.id} className="flex flex-col rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70">
              <Link href={`/studio/${c.username}`} className="flex items-center gap-3">
                <Avatar name={c.displayName} url={studioProfileImageUrl(c.id, "avatar", c.avatarKey)} size={44} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-stone-900 hover:text-rose-600">{c.displayName}</span>
                  <span className="block truncate text-xs text-stone-500">
                    {c.location ? `${c.location} · ` : ""}
                    <T
                      vi={c.updatedAt.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                      en={c.updatedAt.toLocaleDateString("en-US", { timeZone: "Asia/Ho_Chi_Minh" })}
                    />
                  </span>
                </span>
              </Link>
              {c.specialties.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.specialties.map((s) => (
                    <span key={s} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-100">
                      <T vi={specialtyLabel(s)} en={specialtyLabel(s, "en")} />
                    </span>
                  ))}
                </div>
              )}
              {c.bio && <p className="mt-3 line-clamp-4 whitespace-pre-line break-words text-sm leading-relaxed text-stone-700">{c.bio}</p>}
              <div className="mt-auto flex gap-2 pt-4">
                <Link href={`/studio/${c.username}`} className="btn-secondary flex-1 py-1.5 text-sm">
                  <T vi="Xem hồ sơ" en="View profile" />
                </Link>
                {c.contactZalo && (
                  <a href={zaloLink(c.contactZalo)} target="_blank" rel="noopener noreferrer" className="btn-primary flex-1 py-1.5 text-sm">
                    <T vi="Nhắn Zalo" en="Zalo message" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-3xl bg-white p-10 text-center text-sm text-stone-500 shadow-sm">
          {f.sau ? <T vi="Hết rồi." en="That is all." /> : <T vi="Chưa có khách nào đăng nhu cầu này." en="Nobody has posted this request yet." />}
        </p>
      )}
      <Pager f={f} nextCursor={nextCursor} />
      <p className="mt-8 text-center text-sm text-stone-500">
        <T vi="Bạn đang tìm thợ?" en="Looking for a creator?" />{" "}
        <Link href="/dashboard/studio" className="font-semibold text-rose-600 hover:underline">
          <T vi="Tạo hồ sơ khách hàng" en="Create a client profile" /> →
        </Link>
      </p>
    </>
  );
}

/** Tab "Đang theo dõi": theo từng người nên không cache; nằm trong Suspense của trang */
async function FollowingFeed({ f }: { f: Filters }) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl bg-white p-10 text-center shadow-sm">
        <p className="font-semibold">
          <T vi="Đăng nhập để xem tác phẩm mới từ các Studio bạn theo dõi" en="Log in to see new work from the Studios you follow" />
        </p>
        <Link href={`/login?next=${encodeURIComponent("/explore?tab=dang-theo-doi")}`} className="btn-primary mt-5">
          <T vi="Đăng nhập" en="Log in" />
        </Link>
      </div>
    );
  }
  const { items, nextCursor } = await getFollowingFeed(user.id, f.sau);
  return (
    <>
      <LikedGallery
        items={toGallery(items)}
        showAuthor
        emptyText={
          f.sau ? (
            <T vi="Hết tác phẩm rồi." en="That is all." />
          ) : (
            <T
              vi="Bạn chưa theo dõi Studio nào, hoặc họ chưa đăng tác phẩm mới. Bấm “+ Theo dõi” trên trang cá nhân của họ nhé."
              en="You do not follow any Studio yet, or they have not posted new work. Tap “+ Follow” on their page."
            />
          )
        }
      />
      <Pager f={f} nextCursor={nextCursor} />
    </>
  );
}

async function Feed({ searchParams }: { searchParams: Promise<Search> }) {
  const f = parse(await searchParams);
  if (f.tab === "dang-theo-doi") {
    return (
      <>
        <Tabs f={f} />
        <FollowingFeed f={f} />
      </>
    );
  }

  if (f.tab === "khach") {
    return (
      <>
        <Tabs f={f} />
        <ClientRequests f={f} />
      </>
    );
  }

  const role = ROLES.find(([p]) => p === f.nghe)?.[1];
  // Thẻ chuyên môn đổi theo nghề đang lọc
  const tags = role ? SPECIALTIES_BY_ROLE[role] : CREATOR_SPECIALTIES;
  const { items, nextCursor } = !f.sap
    ? await getTrendingFeed({ role, specialty: f.chuyenMon, cursor: f.sau })
    : await getPublicFeed({ role, specialty: f.chuyenMon, sort: f.sap === "yeu-thich" ? "popular" : "newest", cursor: f.sau });
  // Đầu trang mặc định (chưa lọc, chưa sang trang): ảnh & album nổi bật tuần
  const home = !f.nghe && !f.chuyenMon && !f.sau && !f.sap;

  return (
    <>
      <Tabs f={f} />
      {home && (
        <div className="mb-10">
          <Featured />
          <RecentVideos />
          <WeeklyBoard />
        </div>
      )}
      <div className="flex flex-col gap-3">
        <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:flex-wrap sm:justify-center">
          <Chip href={href(f, { nghe: undefined })} active={!f.nghe}>
            <T vi="Tất cả" en="All" />
          </Chip>
          {ROLES.map(([p, r, label]) => (
            <Chip
              key={p}
              href={href(f, { nghe: p, chuyenMon: SPECIALTIES_BY_ROLE[r].some((s) => s.value === f.chuyenMon) ? f.chuyenMon : undefined })}
              active={f.nghe === p}
            >
              <TL t={label} />
            </Chip>
          ))}
          <span className="mx-1 block h-5 w-px shrink-0 bg-stone-300" aria-hidden />
          <Chip href={href(f, { sap: undefined })} active={!f.sap}>
            <Icon name="trend" /> <T vi="Nổi bật tuần" en="Trending" />
          </Chip>
          <Chip href={href(f, { sap: "moi" })} active={f.sap === "moi"}>
            <T vi="Mới nhất" en="Newest" />
          </Chip>
          <Chip href={href(f, { sap: "yeu-thich" })} active={f.sap === "yeu-thich"}>
            <T vi="Thích nhiều nhất" en="Most liked" />
          </Chip>
        </div>
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:flex-wrap sm:justify-center">
          <Chip href={href(f, { chuyenMon: undefined })} active={!f.chuyenMon}>
            <T vi="Mọi chuyên môn" en="All specialties" />
          </Chip>
          {tags.map((s) => (
            <Chip key={s.value} href={href(f, { chuyenMon: s.value })} active={f.chuyenMon === s.value}>
              <T vi={s.label} en={s.en} />
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-8">
        <LikedGallery
          items={toGallery(items)}
          showAuthor
          emptyText={f.sau ? <T vi="Hết tác phẩm rồi." en="That is all." /> : <T vi="Chưa có tác phẩm nào phù hợp bộ lọc này." en="No work matches these filters." />}
        />
      </div>
      <Pager f={f} nextCursor={nextCursor} />
    </>
  );
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="kham-pha" />
      <section className="mx-auto w-full max-w-6xl px-5 pb-8 pt-12">
        <PageIntro eyebrow="Creator Studio" title={<T vi="Khám phá" en="Explore" />} accent={<T vi="tác phẩm" en="work" />}>
          <T
            vi="Ảnh của các nhiếp ảnh gia và tranh của các họa sĩ trong cộng đồng. Thả tim tác phẩm bạn thích, theo dõi người sáng tác và liên hệ trực tiếp qua Zalo."
            en="Photos by photographers and paintings by artists in the community. Like the work you love, follow its creators and contact them directly on Zalo."
          />
        </PageIntro>
      </section>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-16 sm:px-5">
        <Suspense fallback={<GallerySkeleton />}>
          <Feed searchParams={searchParams} />
        </Suspense>
        <section className="mt-16 rounded-3xl bg-white p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold">
            <T vi="Bạn là nhiếp ảnh gia, họa sĩ hay đang tìm thợ?" en="Are you a photographer, an artist, or looking for one?" />
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-stone-600">
            <T
              vi="Mở Studio miễn phí để khoe tác phẩm, trả ảnh cho khách bằng album khóa PIN. Đang tìm người chụp, người vẽ thì tạo hồ sơ khách hàng để thợ tìm đến bạn."
              en="Open a free Studio to show your work and deliver photos to clients in PIN-locked albums. Looking for a photographer or an artist? Create a client profile so they can find you."
            />
          </p>
          <Link href="/dashboard/studio" className="btn-primary mt-5">
            <T vi="Tạo hồ sơ Studio" en="Create a Studio profile" />
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
