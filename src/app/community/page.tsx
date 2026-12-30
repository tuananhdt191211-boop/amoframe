import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import type { CSSProperties, ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import type { CreatorRole } from "@/generated/prisma/enums";
import { COMMUNITY_TOPICS, isCommunityTopic, type CommunityTopic } from "@/lib/community";
import { getActiveCreators, getCommunityWeekly, getFeedPage, getFeedTrending } from "@/lib/community-public";
import { FeaturedCarousel } from "@/components/studio/FeaturedCarousel";
import { feedImageUrl, timeAgo, topicLabel } from "@/lib/community";
import { userAvatarUrl } from "@/lib/avatar";
import { titleOf } from "./PostCard";
import { getCommentsFor, getCommunityViewer, getFollowingPosts, getLikedIds } from "@/lib/community-viewer";
import { SITE_NAME } from "@/lib/site";
import { ROLE_LABEL, ROLE_LABEL_EN, roleL, studioProfileImageUrl } from "@/lib/studio-tags";
import { T } from "@/components/T";
import { Avatar, Composer } from "./Composer";
import { PostCard } from "./PostCard";
import "../luxe.css";
import "./community.css";
import { Icon } from "@/components/MenuIcon";

// Đọc ?tab= & bộ lọc theo từng request; dữ liệu công khai đã cache trong community-public.ts
export const instant = false;

export const metadata: Metadata = pageMeta("/community", {
  title: "Cộng đồng nhiếp ảnh và hội họa",
  description: `Bảng tin tác phẩm của nhiếp ảnh gia và họa sĩ trên ${SITE_NAME}, cùng góc bàn luận về máy ảnh, ánh sáng, hậu kỳ, chất liệu và nghề.`,
});

type Filters = { tab: "tac-pham" | "ban-luan"; nghe?: "nhiep-anh" | "hoa-si"; theoDoi?: boolean; chuDe?: CommunityTopic; tuan?: boolean; sau?: string };

const ROLES: [param: NonNullable<Filters["nghe"]>, role: CreatorRole, label: string, en: string][] = [
  ["nhiep-anh", "PHOTOGRAPHER", "Nhiếp ảnh", "Photography"],
  ["hoa-si", "ARTIST", "Hội họa", "Art"],
];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parse(sp: Record<string, string | string[] | undefined>): Filters {
  const tab = one(sp.tab) === "ban-luan" ? "ban-luan" : "tac-pham";
  const nghe = one(sp.nghe);
  const chuDe = one(sp["chu-de"]);
  const sau = one(sp.sau);
  return {
    tab,
    nghe: tab === "tac-pham" && ROLES.some(([p]) => p === nghe) ? (nghe as Filters["nghe"]) : undefined,
    theoDoi: tab === "tac-pham" && one(sp["theo-doi"]) === "1",
    chuDe: tab === "ban-luan" && isCommunityTopic(chuDe) ? chuDe : undefined,
    // Mặc định xếp "Nổi bật tuần" như Khám phá; ?sx=moi = mới nhất. Tab Đang theo dõi luôn theo thời gian
    tuan: one(sp.sx) !== "moi" && !(tab === "tac-pham" && one(sp["theo-doi"]) === "1"),
    sau: sau && /^[a-z0-9]{10,40}$/.test(sau) ? sau : undefined,
  };
}

function href(f: Filters, patch: Partial<Filters>) {
  const n = { ...f, sau: undefined, ...patch };
  const q = new URLSearchParams();
  if (n.tab === "ban-luan") q.set("tab", "ban-luan");
  if (n.nghe) q.set("nghe", n.nghe);
  if (n.theoDoi) q.set("theo-doi", "1");
  if (n.chuDe) q.set("chu-de", n.chuDe);
  if (!n.tuan && !n.theoDoi) q.set("sx", "moi");
  if (n.sau) q.set("sau", n.sau);
  const s = q.toString();
  return s ? `/community?${s}` : "/community";
}

function Chip({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link href={to} scroll={false} aria-current={active ? "page" : undefined} className="br-chip shrink-0">
      {children}
    </Link>
  );
}

/** Khung đăng bài: theo người xem nên nằm trong Suspense */
async function ComposerSlot({ f }: { f: Filters }) {
  const viewer = await getCommunityViewer();
  if (!viewer) {
    return (
      <div className="cd-card flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-stone-700">
          <T vi="Đăng nhập để đăng tác phẩm, đặt câu hỏi và bình luận." en="Log in to post your work, ask questions and comment." />
        </p>
        <Link href={`/login?next=${encodeURIComponent(href(f, {}))}`} className="btn-primary px-5 py-2 text-sm">
          <T vi="Đăng nhập" en="Log in" />
        </Link>
      </div>
    );
  }
  return (
    <Composer
      defaultKind={f.tab === "ban-luan" ? "DISCUSSION" : "WORK"}
      viewer={{
        name: viewer.profile?.displayName || viewer.name,
        avatarUrl: viewer.profile ? studioProfileImageUrl(viewer.profile.id, "avatar", viewer.profile.avatarKey) : null,
        hasProfile: !!viewer.profile && viewer.profile.role !== "CLIENT",
        hasStudio: !!viewer.profile,
      }}
    />
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="cd-card p-10 text-center text-sm text-stone-500">{children}</div>;
}

async function Feed({ f }: { f: Filters }) {
  const viewer = await getCommunityViewer();
  if (f.theoDoi && !viewer) {
    return (
      <Empty>
        <p className="font-semibold text-stone-900">
          <T vi="Đăng nhập để xem tác phẩm mới từ các Studio bạn theo dõi" en="Log in to see new work from the Studios you follow" />
        </p>
        <Link href={`/login?next=${encodeURIComponent(href(f, {}))}`} className="btn-primary mt-5 px-5 py-2">
          <T vi="Đăng nhập" en="Log in" />
        </Link>
      </Empty>
    );
  }
  const role = ROLES.find(([p]) => p === f.nghe)?.[1];
  const { posts, nextCursor } =
    f.theoDoi && viewer
      ? await getFollowingPosts(viewer.id, f.sau)
      : f.tuan
        ? await getFeedTrending({ kind: f.tab === "ban-luan" ? "DISCUSSION" : "WORK", role, topic: f.chuDe, cursor: f.sau })
        : await getFeedPage({ kind: f.tab === "ban-luan" ? "DISCUSSION" : "WORK", role, topic: f.chuDe, cursor: f.sau });
  const [liked, threads, weekly] = await Promise.all([getLikedIds(posts.map((p) => p.id)), getCommentsFor(posts), getCommunityWeekly()]);
  const cardViewer = viewer && { id: viewer.id, isAdmin: viewer.isAdmin, name: viewer.name, avatar: viewer.avatar };

  if (!posts.length) {
    return (
      <Empty>
        {f.sau ? (
          <T vi="Đã xem hết bài." en="You have seen every post." />
        ) : f.theoDoi ? (
          <>
            <T vi="Các Studio bạn theo dõi chưa đăng tác phẩm nào." en="The Studios you follow have not posted any work yet." />{" "}
            <Link href="/explore" className="font-semibold text-rose-600 underline">
              <T vi="Tìm thêm người để theo dõi" en="Find more people to follow" />
            </Link>
          </>
        ) : f.tab === "ban-luan" ? (
          <T vi="Chưa có bài bàn luận nào ở đây. Hãy mở lời đầu tiên!" en="No discussions here yet. Start the first one!" />
        ) : (
          <T vi="Chưa có tác phẩm nào. Hãy là người đầu tiên chia sẻ!" en="No work yet. Be the first to share!" />
        )}
      </Empty>
    );
  }

  return (
    <>
      <div className="ui-reveal-grid space-y-5">
        {posts.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            liked={liked.has(p.id)}
            viewer={cardViewer}
            comments={threads.get(p.id)?.comments ?? []}
            moderator={threads.get(p.id)?.moderator ?? false}
            trend={{ rank: weekly.ranks[p.id], weekLikes: weekly.weekLikes[p.id] }}
          />
        ))}
      </div>
      {(f.sau || nextCursor) && (
        <div className="mt-8 flex justify-center gap-3">
          {f.sau && (
            <Link href={href(f, {})} className="btn-secondary">
              ↑ <T vi="Về đầu" en="Back to top" />
            </Link>
          )}
          {nextCursor && (
            <Link href={href(f, { sau: nextCursor })} className="btn-secondary">
              <T vi="Xem thêm" en="See more" /> →
            </Link>
          )}
        </div>
      )}
    </>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="cd-card animate-pulse p-5">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-full bg-stone-200" />
            <span className="h-3 w-40 rounded bg-stone-200" />
          </div>
          <div className="mt-4 aspect-[4/3] rounded-xl bg-stone-100" />
        </div>
      ))}
    </div>
  );
}

async function ActiveCreators() {
  const creators = await getActiveCreators();
  if (!creators.length) return null;
  return (
    <div className="cd-card p-5">
      <p className="text-sm font-semibold text-stone-900">
        <T vi="Sáng tác nhiều tháng này" en="Most active this month" />
      </p>
      <ul className="mt-4 space-y-3">
        {creators.map((c) => (
          <li key={c.id}>
            <Link href={`/studio/${c.username}`} className="flex items-center gap-3 rounded-xl p-1 transition hover:bg-stone-100">
              <Avatar name={c.displayName} url={studioProfileImageUrl(c.id, "avatar", c.avatarKey)} size="sm" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold text-stone-900">{c.displayName}</span>
                <span className="text-xs text-stone-500">
                  <T vi={ROLE_LABEL[c.role]} en={ROLE_LABEL_EN[c.role]} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}


type Weekly = Awaited<ReturnType<typeof getCommunityWeekly>>;

function authorLink(a: Weekly["authors"][number]) {
  return a.profile?.isPublic ? `/studio/${a.profile.username}` : null;
}

function authorAvatar(a: Weekly["authors"][number]) {
  return a.profile ? studioProfileImageUrl(a.profile.id, "avatar", a.profile.avatarKey) : userAvatarUrl(a.avatarKey);
}

/** Bảng "Được yêu thích tuần này": người có bài được thích + bình luận nhiều nhất 7 ngày */
function AuthorRanking({ authors, compact = false }: { authors: Weekly["authors"]; compact?: boolean }) {
  if (!authors.length) return null;
  return (
    <ol className={compact ? "-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" : "mt-4 space-y-2"}>
      {authors.map((a, k) => {
        const to = authorLink(a);
        const inner = (
          <>
            <span className={`w-6 shrink-0 text-center font-serif text-base font-bold ${k < 3 ? "text-rose-600" : "text-stone-400"}`}>{k + 1}</span>
            <Avatar name={a.name} url={authorAvatar(a)} size="sm" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold text-stone-900">{a.name}</span>
              <span className="text-xs text-stone-500">{a.profile ? <T vi={ROLE_LABEL[a.profile.role]} en={ROLE_LABEL_EN[a.profile.role]} /> : <T vi="Thành viên" en="Member" />}</span>
            </span>
            <span className="shrink-0 text-xs font-semibold text-rose-600">♥ {a.likes}</span>
          </>
        );
        const cls = `flex items-center gap-2 rounded-xl p-1.5 transition ${compact ? "w-56 shrink-0 bg-white ring-1 ring-stone-200/70" : "hover:bg-stone-100"}`;
        return (
          <li key={a.id}>
            {to ? (
              <Link href={to} className={cls}>
                {inner}
              </Link>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

async function WeeklyAuthors() {
  const { authors } = await getCommunityWeekly();
  if (!authors.length) return null;
  return (
    <div className="cd-card p-5">
      <p className="text-sm font-semibold text-stone-900"><Icon name="trend" /> <T vi="Được yêu thích tuần này" en="Most loved this week" />
      </p>
      <p className="mt-0.5 text-xs text-stone-500">
        <T vi="theo lượt thích, bình luận 7 ngày qua" en="by likes and comments in the last 7 days" />
      </p>
      <AuthorRanking authors={authors} />
    </div>
  );
}

/** Đầu trang (chưa lọc): tab Tác phẩm = băng chuyền tác phẩm nổi bật, tab Bàn luận = bàn luận sôi nổi tuần */
async function WeeklyHighlight({ tab }: { tab: Filters["tab"] }) {
  const weekly = await getCommunityWeekly();
  const mobileRanking = weekly.authors.length > 0 && (
    <div className="mt-4 lg:hidden">
      <p className="mb-2 text-sm font-semibold text-stone-900">
        <Icon name="trend" /> <T vi="Được yêu thích tuần này" en="Most loved this week" />
      </p>
      <AuthorRanking authors={weekly.authors} compact />
    </div>
  );

  if (tab === "tac-pham") {
    const items = weekly.works;
    if (items.length < 2) return mobileRanking ? <div className="mx-auto w-full max-w-6xl px-3 pt-6 sm:px-5">{mobileRanking}</div> : null;
    return (
      <section className="mx-auto w-full max-w-6xl px-3 pt-6 sm:px-5" aria-label="Tác phẩm nổi bật tuần">
        <FeaturedCarousel
          linkLabel={{ vi: "Xem bài", en: "View post" }}
          items={items.map(({ post, week }) => {
            const img = post.images[0];
            const prof = post.profile;
            return {
              id: post.id,
              width: img.width,
              height: img.height,
              title: titleOf(post),
              href: `/community/${post.id}`,
              src: feedImageUrl(img.key, "lg"),
              thumb: feedImageUrl(img.key, "sm"),
              author: {
                username: prof?.username ?? "",
                displayName: prof?.displayName || post.author.name || "Thành viên",
                avatarUrl: prof ? studioProfileImageUrl(prof.id, "avatar", prof.avatarKey) : null,
                roleLabel: post.role ? roleL(post.role) : { vi: "Thành viên", en: "Member" },
              },
              authorHref: prof?.isPublic ? `/studio/${prof.username}` : null,
              rank: weekly.ranks[post.id] ?? null,
              weekLikes: week.likes,
              likes: post.likeCount,
              comments: post.commentCount,
            };
          })}
        />
        {mobileRanking}
      </section>
    );
  }

  if (!weekly.discussions.length) return mobileRanking ? <div className="mx-auto w-full max-w-6xl px-3 pt-6 sm:px-5">{mobileRanking}</div> : null;
  return (
    <section className="mx-auto w-full max-w-6xl px-3 pt-6 sm:px-5" aria-label="Bàn luận sôi nổi tuần">
      <div className="cd-card overflow-hidden">
        <div className="flex items-baseline justify-between gap-3 border-b border-stone-100 bg-gradient-to-r from-rose-50 to-orange-50 px-5 py-3">
          <p className="font-semibold text-stone-900"><Icon name="trend" /> <T vi="Bàn luận sôi nổi tuần này" en="Hot discussions this week" />
          </p>
          <p className="text-xs text-stone-500">
            <T vi="theo lượt thích, bình luận 7 ngày" en="by likes and comments in 7 days" />
          </p>
        </div>
        <ol className="divide-y divide-stone-100">
          {weekly.discussions.map(({ post, week }, k) => (
            <li key={post.id}>
              <Link href={`/community/${post.id}`} className="flex items-center gap-4 px-5 py-3 transition hover:bg-stone-50">
                <span className={`w-7 shrink-0 text-center text-2xl font-bold tabular-nums ${k < 3 ? "br-grad-text" : "text-stone-300"}`}>{k + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 font-semibold text-stone-900">{titleOf(post)}</span>
                  <span className="mt-0.5 block truncate text-xs text-stone-500">
                    {post.profile?.displayName || post.author.name || <T vi="Thành viên" en="Member" />}
                    {post.topic && (
                      <>
                        {" · "}
                        <T vi={topicLabel(post.topic)} en={topicLabel(post.topic, "en")} />
                      </>
                    )}{" "}
                    · <T vi={timeAgo(post.createdAt)} en={timeAgo(post.createdAt, "en")} />
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs font-semibold leading-5">
                  {week.likes > 0 && <span className="block text-rose-600">♥ +{week.likes}</span>}
                  {week.comments > 0 && <span className="block text-stone-500"><Icon name="comment" /> +{week.comments}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      {mobileRanking}
    </section>
  );
}

export default async function CommunityPage({ searchParams }: PageProps<"/community">) {
  const f = parse(await searchParams);
  const works = f.tab === "tac-pham";

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="cong-dong" />

      <section className="app-hero relative mx-auto w-full max-w-6xl px-5 pb-6 pt-12 text-center sm:pt-16">
        <div className="pointer-events-none absolute inset-x-0 -top-10 -z-10 mx-auto h-64 max-w-3xl rounded-full bg-[radial-gradient(closest-side,rgb(251_113_133/0.28),transparent)] blur-2xl" aria-hidden />
        <p className="br-eyebrow cd-rise justify-center">
          <T vi="Cộng đồng sáng tạo" en="Creative community" />
        </p>
        <h1 className={`${display.className} cd-rise mt-4 text-[2.3rem] leading-[1.1] sm:text-5xl`} style={{ "--d": "0.1s" } as CSSProperties}>
          <T
            vi={
              <>
                Nơi nhiếp ảnh gia & họa sĩ <em className="br-grad-text pr-1">khoe tác phẩm</em>
              </>
            }
            en={
              <>
                Where photographers & artists <em className="br-grad-text pr-1">show their work</em>
              </>
            }
          />
        </h1>
        <p className="cd-rise mx-auto mt-4 max-w-xl leading-relaxed text-stone-500" style={{ "--d": "0.2s" } as CSSProperties}>
          <T
            vi="Đăng ảnh, tranh mới nhất lên bảng tin, nhận góp ý, và trao đổi kinh nghiệm về máy ảnh, ánh sáng, hậu kỳ, chất liệu."
            en="Post your latest photos and paintings, get feedback, and share tips on cameras, lighting, editing and materials."
          />
        </p>
      </section>

      {/* Hai kiểu bài: Tác phẩm (bảng tin ảnh) và Bàn luận */}
      <nav className="br-tabs under-header sticky top-[64px] z-30 max-md:top-[106px]" aria-label="Kiểu bài">
        <div className="mx-auto flex max-w-6xl justify-center gap-8 px-5 text-sm font-semibold">
          {(
            [
              ["tac-pham", <T key="w" vi="Tác phẩm" en="Work" />],
              ["ban-luan", <T key="d" vi="Bàn luận" en="Discussions" />],
            ] as const
          ).map(([tab, label]) => (
            <Link key={tab} href={href({ tab }, {})} scroll={false} aria-current={f.tab === tab ? "page" : undefined} className="cd-tab">
              {label}
            </Link>
          ))}
        </div>
      </nav>

      {!f.sau && !f.theoDoi && !f.nghe && !f.chuDe && (
        <Suspense fallback={null}>
          <WeeklyHighlight tab={f.tab} />
        </Suspense>
      )}

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-3 pb-20 pt-6 sm:px-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main className="mx-auto w-full max-w-2xl min-w-0 space-y-5">
          <Suspense fallback={<div className="cd-card h-[118px] animate-pulse" />}>
            <ComposerSlot f={f} />
          </Suspense>

          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            <Chip to={href(f, { theoDoi: false, tuan: true })} active={!!f.tuan}>
              <Icon name="trend" /> <T vi="Nổi bật tuần" en="Trending" />
            </Chip>
            <Chip to={href(f, { theoDoi: false, tuan: false })} active={!f.tuan && !f.theoDoi}>
              <T vi="Mới nhất" en="Newest" />
            </Chip>
            <span className="mx-1 w-px shrink-0 self-stretch bg-stone-200" aria-hidden />
            {works ? (
              <>
                {ROLES.map(([p, , label, en]) => (
                  <Chip key={p} to={href(f, { nghe: f.nghe === p ? undefined : p, theoDoi: false, tuan: f.theoDoi ? true : f.tuan })} active={f.nghe === p}>
                    <T vi={label} en={en} />
                  </Chip>
                ))}
                <Chip to={href(f, { nghe: undefined, theoDoi: true, tuan: false })} active={!!f.theoDoi}>
                  ★ <T vi="Đang theo dõi" en="Following" />
                </Chip>
              </>
            ) : (
              <>
                <Chip to={href(f, { chuDe: undefined })} active={!f.chuDe}>
                  <T vi="Mọi chủ đề" en="All topics" />
                </Chip>
                {COMMUNITY_TOPICS.map((t) => (
                  <Chip key={t.value} to={href(f, { chuDe: t.value })} active={f.chuDe === t.value}>
                    <T vi={t.label} en={t.en} />
                  </Chip>
                ))}
              </>
            )}
          </div>

          <Suspense key={href(f, { sau: f.sau })} fallback={<FeedSkeleton />}>
            <Feed f={f} />
          </Suspense>
        </main>

        <aside className="hidden space-y-5 lg:block">
          <div className="sticky top-[132px] space-y-5">
            <div className="cd-card p-5 text-sm leading-relaxed text-stone-600">
              <p className="font-semibold text-stone-900">
                <T vi="Hai góc của cộng đồng" en="Two sides of the community" />
              </p>
              <p className="mt-3">
                <span className="font-semibold text-rose-600">
                  <Icon name="image" /> <T vi="Tác phẩm" en="Work" />
                </span>
                <T
                  vi=": bảng tin ảnh và tranh do nhiếp ảnh gia, họa sĩ có Studio đăng."
                  en=": a feed of photos and paintings posted by photographers and artists with a Studio."
                />
              </p>
              <p className="mt-2">
                <span className="font-semibold text-rose-600">
                  <Icon name="comment" /> <T vi="Bàn luận" en="Discussions" />
                </span>
                <T vi=": hỏi đáp, nhờ góp ý, chia sẻ kinh nghiệm. Thành viên nào cũng đăng được." en=": Q&A, feedback and tips. Every member can post." />
              </p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
                <Link href="/dashboard/studio" className="text-rose-600 hover:underline">
                  <T vi="Tạo Studio" en="Create a Studio" /> →
                </Link>
                <Link href="/explore" className="text-rose-600 hover:underline">
                  <T vi="Portfolio Studio" en="Studio portfolios" /> →
                </Link>
                <Link href="/blog" className="text-rose-600 hover:underline">
                  <T vi="Blog cưới" en="Wedding blog" /> →
                </Link>
              </div>
            </div>
            <Suspense fallback={null}>
              <WeeklyAuthors />
            </Suspense>
            <Suspense fallback={null}>
              <ActiveCreators />
            </Suspense>
          </div>
        </aside>
      </div>
      <SiteFooter />
    </div>
  );
}
