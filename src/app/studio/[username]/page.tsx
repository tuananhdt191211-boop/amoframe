/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { BookingWidget } from "@/components/studio/BookingWidget";
import { FollowButton } from "@/components/studio/FollowButton";
import { Avatar, type GalleryItem } from "@/components/studio/MasonryGallery";
import { SocialButtons, SocialIcon, SocialList } from "@/components/studio/SocialLinks";
import { IfOwner, LikedGallery, OwnerOnly, toMeta, zaloLink } from "@/components/studio/StudioServer";
import { getAvailability } from "@/lib/booking-public";
import { getFollowState, getPrivateAlbumsForOwner } from "@/lib/studio-dal";
import { getPublicProfile } from "@/lib/studio-public";
import { ROLE_CHIP, ROLE_ICON, ROLE_LABEL, ROLE_LABEL_EN, SPECIALTIES_BY_ROLE, beforeVersion, isCreatorRole, specialtyLabel, studioMediaUrl, studioProfileImageUrl } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { Translatable } from "@/components/Translatable";
import { translateTarget } from "@/lib/translate";
import { T } from "@/components/T";
import { PackageBookButton } from "@/components/studio/PackageBookButton";
import { formatVnd } from "@/lib/plans";

// Mỗi Studio có username riêng nên không prerender được; dữ liệu đã cache trong getPublicProfile.
export const instant = false;

type Profile = NonNullable<Awaited<ReturnType<typeof getPublicProfile>>>;

export async function generateMetadata({ params }: PageProps<"/studio/[username]">): Promise<Metadata> {
  const { username } = await params;
  const data = await getPublicProfile(username);
  if (!data) return {};
  const { profile } = data;
  // Hồ sơ đang ẩn: không để lộ tên qua thẻ <title> cho người ngoài
  if (!profile.isPublic) return { robots: { index: false, follow: false } };
  const title = `${profile.displayName} · ${ROLE_LABEL[profile.role]}`;
  const description =
    profile.bio?.slice(0, 180) ?? (isCreatorRole(profile.role) ? `Tác phẩm của ${profile.displayName} trên Creator Studio.` : `Nhu cầu của ${profile.displayName} trên Creator Studio.`);
  return {
    title,
    description,
    // Studio có tên miền riêng vẫn khai địa chỉ trên web chính, tránh Google thấy hai bản trùng nhau
    alternates: { canonical: `/studio/${profile.username}` },
    openGraph: { title, description, url: `/studio/${profile.username}` },
    robots: profile.role === "ARTIST" ? "index, follow, noai, noimageai" : undefined,
  };
}

async function Follow({ profile }: { profile: Profile["profile"] }) {
  const state = await getFollowState(profile.id);
  return (
    <FollowButton
      profileId={profile.id}
      username={profile.username}
      initialFollowing={state.following}
      initialCount={profile._count.followers}
      loggedIn={state.loggedIn}
      isOwner={state.isOwner}
    />
  );
}

function ReviewStars({ n }: { n: number }) {
  return (
    <span className="tracking-tight" aria-label={`${n}/5`}>
      <span className="text-amber-400">{"★".repeat(n)}</span>
      <span className="text-stone-300">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

/** Đánh giá từ khách (thợ gửi link mời riêng từng khách): 6 đánh giá mới nhất, còn lại mở "Xem thêm" */
function Reviews({ reviews, rating, displayName }: { reviews: Profile["reviews"]; rating: Profile["rating"]; displayName: string }) {
  const item = (r: Profile["reviews"][number]) => {
    const d = r.submittedAt!;
    const month = d.toLocaleDateString("en-US", { timeZone: "Asia/Ho_Chi_Minh", month: "numeric", year: "numeric" });
    return (
      <li key={r.id} className="rounded-2xl bg-stone-50/80 p-5 ring-1 ring-stone-200/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-stone-900">{r.clientName}</span>
          <ReviewStars n={r.rating ?? 0} />
        </div>
        <p className="mt-0.5 text-xs text-stone-500">
          <T vi={`Tháng ${month}`} en={month} />
          {r.album?.visibility === "PUBLIC" && ` · ${r.album.title}`}
        </p>
        {r.body && <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-stone-700">{r.body}</p>}
        {r.reply && (
          <div className="mt-3 border-l-2 border-rose-200 pl-3 text-sm">
            <p className="text-xs font-semibold text-rose-700">
              <T vi={`${displayName} trả lời`} en={`${displayName} replied`} />
            </p>
            <p className="mt-0.5 whitespace-pre-line break-words text-stone-600">{r.reply}</p>
          </div>
        )}
      </li>
    );
  };
  const first = reviews.slice(0, 6);
  const rest = reviews.slice(6);
  return (
    <section id="danh-gia" className="mt-5 scroll-mt-24 rounded-[1.75rem] bg-white p-5 shadow-sm ring-1 ring-stone-200/70 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
          <span className="grid h-8 w-8 place-content-center rounded-xl bg-amber-50 text-amber-500"><Icon name="star" /></span> <T vi="Khách hàng nói gì" en="What clients say" />
        </h2>
        <p className="flex items-center gap-2 text-sm text-stone-600">
          <span className={`${display.className} text-2xl text-stone-900`}>{rating.average.toFixed(1)}</span>
          <ReviewStars n={Math.round(rating.average)} />
          <span>
            · {rating.count} <T vi="đánh giá" en={rating.count > 1 ? "reviews" : "review"} />
          </span>
        </p>
      </div>
      <ul className="mt-5 grid gap-4 md:grid-cols-2">{first.map(item)}</ul>
      {rest.length > 0 && (
        <details className="group mt-4">
          <summary className="cursor-pointer list-none text-center text-sm font-semibold text-rose-600 hover:underline group-open:hidden">
            <T vi={`Xem thêm ${rest.length} đánh giá`} en={`Show ${rest.length} more`} />
          </summary>
          <ul className="grid gap-4 md:grid-cols-2">{rest.map(item)}</ul>
        </details>
      )}
      <p className="mt-4 text-xs text-stone-400">
        <T vi="Mỗi đánh giá đến từ một khách được Studio mời qua link riêng." en="Each review comes from a client the Studio invited with a personal link." />
      </p>
    </section>
  );
}

/** Lịch trống (cache theo bookingTag) + form đặt lịch */
async function Availability({ profile }: { profile: Profile["profile"] }) {
  const a = await getAvailability(profile.id, profile.dailyCapacity);
  const own = profile.specialties.filter((v) => (SPECIALTIES_BY_ROLE[profile.role] as readonly { value: string }[]).some((s) => s.value === v));
  const services = (own.length ? own : SPECIALTIES_BY_ROLE[profile.role].map((s) => s.value)).map((v) => ({ vi: specialtyLabel(v), en: specialtyLabel(v, "en") }));
  const packages = profile.packages.map((p) => ({ name: p.name, price: formatVnd(p.priceVnd) }));
  return <BookingWidget username={profile.username} today={a.today} until={a.until} full={a.full} few={a.few} note={profile.bookingNote} services={services} packages={packages} />;
}

function Stat({ value, label, en }: { value: number; label: string; en: string }) {
  return (
    <div className="text-center">
      <p className={`${display.className} text-2xl tabular-nums text-rose-600`}>{value.toLocaleString("vi-VN")}</p>
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
        <T vi={label} en={en} />
      </p>
    </div>
  );
}

function AlbumCard({ href, title, count, coverId, badge }: { href: string; title: string; count: number; coverId?: string; badge?: ReactNode }) {
  return (
    <Link href={href} className="ui-lift group block overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200 transition hover:ring-stone-200">
      <div className="relative aspect-[4/3] bg-gradient-to-br from-rose-100 via-pink-50 to-orange-100">
        {coverId ? (
          <img src={studioMediaUrl(coverId)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <span className="flex h-full items-center justify-center text-3xl opacity-60" aria-hidden>
            <Icon name="image" />
          </span>
        )}
        {badge && <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">{badge}</span>}
      </div>
      <div className="p-3">
        <p className="truncate font-semibold">{title}</p>
        <p className="text-xs text-stone-500">{count.toLocaleString("vi-VN")} <T vi="ảnh" en="photos" />
        </p>
      </div>
    </Link>
  );
}

/** Khu "Riêng tư & Trả khách": album PIN / riêng tư, chỉ chính chủ thấy */
async function PrivateAlbums({ profileId, userId, username }: { profileId: string; userId: string; username: string }) {
  const albums = await getPrivateAlbumsForOwner(profileId, userId);
  return (
    <section className="mt-12 rounded-3xl border border-dashed border-rose-400/40 bg-rose-50/40 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold"><Icon name="lock" /> <T vi="Riêng tư & Trả khách" en="Private & client delivery" />
          </h2>
          <p className="text-sm text-stone-600">
            <T vi="Chỉ bạn nhìn thấy mục này. Gửi link kèm mã PIN để khách xem album khóa." en="Only you can see this. Send the link with the PIN so clients can open a locked album." />
          </p>
        </div>
        <Link href="/dashboard/studio" className="btn-secondary px-4 py-1.5 text-sm">
          + <T vi="Tạo album" en="New album" />
        </Link>
      </div>
      {albums.length > 0 ? (
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {albums.map((a) => (
            <AlbumCard
              key={a.id}
              href={`/studio/${username}/${a.slug}`}
              title={a.title}
              count={a._count.items}
              coverId={a.items[0]?.id}
              badge={a.visibility === "PASSCODE" ? <T vi="Khóa PIN" en="PIN locked" /> : <T vi="Riêng tư" en="Private" />}
            />
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-stone-500">
          <T vi="Chưa có album riêng tư nào." en="No private albums yet." />
        </p>
      )}
    </section>
  );
}

function ProfileView({ data, tab }: { data: Profile; tab: "tac-pham" | "album" }) {
  const { profile, publicItems, workCount, totalLikes, reviews, rating } = data;
  const items: GalleryItem[] = publicItems.map((m) => ({
    id: m.id,
    width: m.width,
    height: m.height,
    caption: m.caption,
    likeCount: m.likeCount,
    metadata: toMeta(m.metadata),
    before: beforeVersion(m.beforeKey),
    album: { href: `/studio/${profile.username}/${m.album.slug}`, title: m.album.title },
  }));
  const coverUrl = studioProfileImageUrl(profile.id, "cover", profile.coverKey);
  const avatarUrl = studioProfileImageUrl(profile.id, "avatar", profile.avatarKey);
  const tabs = [
    ["tac-pham", "Tác phẩm", "Work", workCount],
    ["album", "Album công khai", "Public albums", profile.albums.length],
  ] as const;

  const links = { websiteUrl: profile.websiteUrl, instagramUrl: profile.instagramUrl, facebookUrl: profile.facebookUrl, tiktokUrl: profile.tiktokUrl };
  const zalo = profile.contactZalo ? { href: zaloLink(profile.contactZalo), phone: profile.contactZalo } : null;
  const hasAbout = !!profile.bio || profile.specialties.length > 0;
  const hasContact = !!zalo || Object.values(links).some(Boolean);
  // Khách hàng: chỉ có hồ sơ nhu cầu, không có tác phẩm, album hay người theo dõi
  const creator = isCreatorRole(profile.role);

  return (
    <>
      {/* Ảnh bìa: khung bo góc giữa trang; chưa có ảnh thì nền hồng – đào */}
      <div className="mx-auto w-full max-w-6xl px-3 pt-4 sm:px-5">
        <div className="st-cover relative h-48 overflow-hidden rounded-[2rem] bg-rose-100 sm:h-80">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,#fda4af_0,transparent_50%),radial-gradient(circle_at_80%_70%,#fed7aa_0,transparent_45%),linear-gradient(135deg,#ffe4e6,#fff7ed)]" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(244,63,94,0.14)_1px,transparent_1px)] [background-size:18px_18px]" />
          {coverUrl && <img src={coverUrl} alt="" className="st-cover-img absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
        </div>
      </div>

      {/* Thẻ hồ sơ trắng kéo lên đè mép dưới ảnh bìa; tên luôn nằm trên nền trắng */}
      <section className="relative z-10 mx-auto -mt-16 w-full max-w-6xl px-3 sm:-mt-20 sm:px-5">
        <div className="rounded-[2rem] bg-white/95 px-5 pb-6 shadow-[0_30px_60px_-40px_rgba(28,25,23,0.45)] ring-1 ring-stone-200/70 backdrop-blur sm:px-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-end sm:gap-6">
            <span className="st-avatar -mt-14 shrink-0 rounded-full bg-gradient-to-br from-rose-300 via-rose-400 to-orange-400 p-[3px] shadow-[0_18px_40px_-14px_rgba(244,63,94,0.55)] sm:-mt-16">
              <span className="block rounded-full bg-white p-1">
                <Avatar name={profile.displayName} url={avatarUrl} size={120} />
              </span>
            </span>
            <div className="min-w-0 flex-1 text-center sm:pb-1 sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h1 className={`${display.className} text-3xl font-semibold leading-tight text-stone-900 sm:text-4xl`}>{profile.displayName}</h1>
                <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${ROLE_CHIP[profile.role]}`}>
                  <Icon name={ROLE_ICON[profile.role]} /> <T vi={ROLE_LABEL[profile.role]} en={ROLE_LABEL_EN[profile.role]} />
                </span>
                {!profile.isPublic && (
                  <span className="rounded-full bg-stone-800 px-3 py-0.5 text-xs font-semibold text-white">
                    <T vi="Đang ẩn" en="Hidden" />
                  </span>
                )}
              </div>
              <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-stone-500 sm:justify-start">
                <span>@{profile.username}</span>
                {profile.location && <span><Icon name="pin" /> {profile.location}</span>}
                {creator && rating.count > 0 && (
                  <a href="#danh-gia" className="font-semibold text-stone-700 hover:text-rose-600">
                    <span className="text-amber-400">★</span> {rating.average.toFixed(1)}{" "}
                    <span className="font-normal text-stone-500">
                      · {rating.count} <T vi="đánh giá" en={rating.count > 1 ? "reviews" : "review"} />
                    </span>
                  </a>
                )}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:pb-1">
              <SocialButtons links={links} />
              {creator && (
                <Suspense fallback={<span className="btn-secondary px-5 py-2 text-sm opacity-60">
                      + <T vi="Theo dõi" en="Follow" />
                    </span>
                  }
                >
                  <Follow profile={profile} />
                </Suspense>
              )}
              {creator && profile.bookingEnabled && profile.isPublic && (
                <a href="#dat-lich" className="btn-primary px-5 py-2 text-sm">
                  <Icon name="calendar" /> <T vi="Đặt lịch" en="Book" />
                </a>
              )}
              {zalo && (
                <a href={zalo.href} target="_blank" rel="noopener noreferrer" className="btn-secondary gap-1.5 px-5 py-2 text-sm">
                  <SocialIcon kind="zalo" className="h-4 w-4" /> Zalo
                </a>
              )}
            </div>
          </div>

          {creator && (
            <div className="mt-6 grid grid-cols-3 divide-x divide-stone-100 rounded-2xl bg-stone-50/80 py-3 sm:mx-auto sm:max-w-md">
              <Stat value={workCount} label="Tác phẩm" en="Works" />
              <Stat value={profile._count.followers} label="Theo dõi" en="Followers" />
              <Stat value={totalLikes} label="Lượt thích" en="Likes" />
            </div>
          )}
        </div>

        {(hasAbout || hasContact) && (
          <div className={`mt-5 grid items-start gap-5 ${hasAbout && hasContact ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
            {hasAbout && (
              <div className="rounded-[1.75rem] bg-white p-6 shadow-sm ring-1 ring-stone-200/70 sm:p-7">
                <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
                  <span className="grid h-8 w-8 place-content-center rounded-xl bg-rose-50 text-rose-500">✦</span> {creator ? <T vi="Giới thiệu" en="About" /> : <T vi="Nhu cầu" en="Request" />}
                </h2>
                {profile.bio && (
                  <Translatable kind="studio" id={profile.id} target={translateTarget(profile.bio)} variant="bio">
                    <p className="mt-4 whitespace-pre-line break-words leading-relaxed text-stone-700">{profile.bio}</p>
                  </Translatable>
                )}
                {profile.specialties.length > 0 && (
                  <div className="mt-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{creator ? <T vi="Chuyên môn" en="Specialties" /> : <T vi="Đang cần" en="Looking for" />}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {profile.specialties.map((s) => (
                        <Link
                          key={s}
                          href={creator ? `/explore?chuyen-mon=${s}` : `/explore?tab=khach&can=${s}`}
                          className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-100 transition hover:bg-rose-100"
                        >
                          #<T vi={specialtyLabel(s)} en={specialtyLabel(s, "en")} />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {hasContact && (
              <div className="rounded-[1.75rem] bg-white p-5 shadow-sm ring-1 ring-stone-200/70 sm:p-6">
                <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-stone-900">
                  <span className="grid h-8 w-8 place-content-center rounded-xl bg-sky-50 text-sky-600"><Icon name="link" /></span> <T vi="Liên hệ & mạng xã hội" en="Contact & social" />
                </h2>
                <SocialList links={links} zalo={zalo} />
              </div>
            )}
          </div>
        )}

        {creator && profile.isPublic && profile.packages.length > 0 && (
          <section id="bang-gia" className="mt-5 scroll-mt-24 rounded-[1.75rem] bg-white p-5 shadow-sm ring-1 ring-stone-200/70 sm:p-7">
            <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
              <span className="grid h-8 w-8 place-content-center rounded-xl bg-emerald-50 text-emerald-600"><Icon name="tag" /></span> <T vi="Bảng giá" en="Pricing" />
            </h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profile.packages.map((p) => (
                <li key={p.id} className="flex flex-col rounded-2xl bg-stone-50/80 p-5 ring-1 ring-stone-200/70">
                  <p className="font-semibold text-stone-900">{p.name}</p>
                  <p className={`${display.className} mt-1 text-2xl text-rose-600`}>{formatVnd(p.priceVnd)}</p>
                  {p.details && (
                    <ul className="mt-3 flex-1 space-y-1.5 text-sm text-stone-600">
                      {p.details
                        .split("\n")
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .map((l, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="text-rose-400" aria-hidden>✓</span>
                            <span className="min-w-0 break-words">{l}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                  {profile.bookingEnabled ? (
                    <PackageBookButton name={p.name} />
                  ) : (
                    zalo && (
                      <a href={zalo.href} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-4 w-full justify-center px-4 py-2 text-sm">
                        <T vi="Hỏi gói này qua Zalo" en="Ask about it on Zalo" />
                      </a>
                    )
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {creator && profile.isPublic && reviews.length > 0 && <Reviews reviews={reviews} rating={rating} displayName={profile.displayName} />}

        {creator && profile.bookingEnabled && profile.isPublic && (
          <section id="dat-lich" className="mt-5 scroll-mt-24 rounded-[1.75rem] bg-white p-5 shadow-sm ring-1 ring-stone-200/70 sm:p-7">
            <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
              <span className="grid h-8 w-8 place-content-center rounded-xl bg-amber-50 text-amber-600"><Icon name="calendar" /></span> <T vi="Lịch trống & đặt lịch" en="Availability & booking" />
            </h2>
            <div className="mt-5">
              <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-stone-50" />}>
                <Availability profile={profile} />
              </Suspense>
            </div>
          </section>
        )}

        <IfOwner userId={profile.userId}>
          {!hasContact && (
            <p className="mt-5 rounded-2xl border border-dashed border-rose-200 bg-rose-50/50 px-5 py-4 text-sm text-stone-600">
              <T
                vi="Thêm phần giới thiệu, khu vực và link Website / Instagram / Facebook / TikTok để khách dễ liên hệ hơn."
                en="Add an intro, your area and Website / Instagram / Facebook / TikTok links so clients can reach you more easily."
              />{" "}
              <Link href="/dashboard/studio" className="font-semibold text-rose-600 hover:underline">
                <T vi="Sửa hồ sơ" en="Edit profile" /> →
              </Link>
            </p>
          )}
        </IfOwner>

        {creator && (
          <>
            <nav className="mt-10 flex gap-6 border-b border-stone-200 text-sm font-semibold" aria-label="Studio">
              {tabs.map(([key, label, en, n]) => (
                <Link
                  key={key}
                  href={key === "tac-pham" ? `/studio/${profile.username}` : `/studio/${profile.username}?tab=album`}
                  scroll={false}
                  aria-current={tab === key ? "page" : undefined}
                  className={`-mb-px border-b-2 pb-3 transition ${tab === key ? "border-rose-500 text-rose-600" : "border-transparent text-stone-500 hover:text-stone-900"}`}
                >
                  <T vi={label} en={en} /> <span className="font-normal text-stone-400">{n}</span>
                </Link>
              ))}
            </nav>

            <div className="mt-6">
              {tab === "tac-pham" ? (
                <LikedGallery items={items} emptyText={<T vi="Chưa có tác phẩm công khai nào." en="No public work yet." />} />
              ) : profile.albums.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {profile.albums.map((a) => (
                    <AlbumCard key={a.id} href={`/studio/${profile.username}/${a.slug}`} title={a.title} count={a._count.items} coverId={a.items[0]?.id} />
                  ))}
                </div>
              ) : (
                <p className="rounded-3xl bg-white p-10 text-center text-sm text-stone-500 shadow-sm">
                  <T vi="Chưa có album công khai nào." en="No public albums yet." />
                </p>
              )}
            </div>

            <IfOwner userId={profile.userId}>
              <PrivateAlbums profileId={profile.id} userId={profile.userId} username={profile.username} />
            </IfOwner>
          </>
        )}
      </section>
    </>
  );
}

export default async function StudioProfilePage({ params, searchParams }: PageProps<"/studio/[username]">) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const data = await getPublicProfile(username);
  if (!data) notFound();
  const tab = sp.tab === "album" ? "album" : "tac-pham";
  const view = <ProfileView data={data} tab={tab} />;

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="kham-pha" />
      <main className="flex-1 pb-16">{data.profile.isPublic ? view : <OwnerOnly userId={data.profile.userId}>{view}</OwnerOnly>}</main>
      <SiteFooter />
    </div>
  );
}
