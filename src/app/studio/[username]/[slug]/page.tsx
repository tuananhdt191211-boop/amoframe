import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import type { GalleryItem } from "@/components/studio/MasonryGallery";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { GallerySkeleton, LikedGallery, OwnerOnly, toMeta, zaloLink } from "@/components/studio/StudioServer";
import { startStudioUnlock } from "@/app/actions/studio";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { printPath } from "@/lib/studio-prints";
import { hasPermission } from "@/lib/permissions";
import { EXPIRY_BANNER_DAYS, daysLeft, isAlbumExpired, lastOpenDay } from "@/lib/studio-expiry";
import { formatDay } from "@/lib/booking";
import { paymentAccount } from "@/lib/payments";
import { formatVnd } from "@/lib/plans";
import { canDownloadOriginal } from "@/lib/studio-payments";
import { hasAlbumPasscodeAccess } from "@/lib/studio-access";
import { getAlbumMetaBySlug, getCachedAlbumCollages, getCachedAlbumVideos, getCachedPublicAlbumItems } from "@/lib/studio-public";
import { AlbumCollages } from "@/components/studio/AlbumCollages";
import { AlbumVideos } from "@/components/studio/AlbumVideos";
import { getAlbumStats } from "@/lib/trending";
import { SaveAlbum } from "@/components/studio/SaveAlbum";
import { AlbumAppButton } from "@/components/studio/AlbumAppButton";
import { albumAppIconUrl, albumAppManifestUrl } from "@/lib/album-app";
import { ViewBeacon } from "@/components/studio/ViewBeacon";
import { siteUrl } from "@/lib/site";
import { ROLE_LABEL, ROLE_LABEL_EN, beforeVersion, mediaVersion, studioMediaUrl } from "@/lib/studio-tags";
import { readSections } from "@/lib/album-order";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";

// Mỗi album có đường dẫn riêng nên không prerender được; dữ liệu album và ảnh đã được cache.
export const instant = false;

type Album = NonNullable<Awaited<ReturnType<typeof getAlbumMetaBySlug>>>;

export async function generateMetadata({ params }: PageProps<"/studio/[username]/[slug]">): Promise<Metadata> {
  const { username, slug } = await params;
  const album = await getAlbumMetaBySlug(username, slug);
  if (!album) return {};
  // Album thành app: manifest + biểu tượng (logo studio) riêng của album, tên trên màn hình chính iPhone
  const open = album.visibility === "PUBLIC" && album.profile.isPublic;
  const app: Metadata = {
    manifest: albumAppManifestUrl(album.id),
    icons: { apple: [{ url: albumAppIconUrl(album.id, 180), sizes: "180x180" }] },
    appleWebApp: { capable: true, title: (open ? album.title : album.profile.displayName).slice(0, 30), statusBarStyle: "default" },
  };
  // Album không công khai (hoặc của Studio đang ẩn): không lộ tên album và ảnh, không cho máy tìm kiếm lập chỉ mục.
  // Link gửi qua Zalo/Messenger vẫn hiện tên studio để khách biết ai gửi.
  if (album.visibility !== "PUBLIC" || !album.profile.isPublic) {
    const title = `Album ảnh từ ${album.profile.displayName}`;
    const description = album.allowProofing ? "Mở link để xem và chọn ảnh của bạn." : "Mở link để xem ảnh của bạn.";
    return { ...app, title, description, openGraph: { title, description }, robots: { index: false, follow: false } };
  }
  const title = `${album.title} · ${album.profile.displayName}`;
  const description = album.description ?? `Album của ${album.profile.displayName} (${ROLE_LABEL[album.profile.role]}).`;
  const photos = await getCachedPublicAlbumItems(album.id);
  const cover = photos.find((m) => m.isCover) ?? photos[0];
  return {
    ...app,
    title,
    description,
    alternates: { canonical: `/studio/${username}/${slug}` },
    openGraph: { title, description, ...(cover && { images: [{ url: `${siteUrl()}${studioMediaUrl(cover.id, "preview")}`, width: cover.width, height: cover.height }] }) },
    // Tranh của họa sĩ: xin các bot AI không dùng để huấn luyện
    robots: album.profile.role === "ARTIST" ? "index, follow, noai, noimageai" : undefined,
  };
}

/** Ảnh của album + phần theo người xem (tải bản gốc, chọn ảnh, mua mở khóa). Luôn nằm trong <Suspense>. */
async function Gallery({ album }: { album: Album }) {
  const forSale = !!album.unlockPriceVnd && !album.allowDownload && album.visibility !== "PRIVATE";
  const printsOn = album.allowPrints && album.visibility !== "PRIVATE";
  const [rows, videos, collages, download, account, printProducts, user] = await Promise.all([
    getCachedPublicAlbumItems(album.id),
    getCachedAlbumVideos(album.id),
    getCachedAlbumCollages(album.id),
    canDownloadOriginal(album),
    forSale ? paymentAccount() : null,
    printsOn ? db.studioPrintProduct.findMany({ where: { profileId: album.profile.id, active: true }, orderBy: { priceVnd: "asc" }, take: 1, select: { priceVnd: true } }) : [],
    getCurrentUser(),
  ]);
  const printHref = printsOn && printProducts.length > 0 && rows.length > 0 ? printPath(album.profile.username, album.slug) : undefined;
  const showUnlock = forSale && !download && !!account && rows.some((r) => r.originalKey);
  const items: GalleryItem[] = rows.map((m) => ({
    id: m.id,
    width: m.width,
    height: m.height,
    caption: m.caption,
    likeCount: m.likeCount,
    metadata: toMeta(m.metadata),
    hasOriginal: !!m.originalKey,
    before: beforeVersion(m.beforeKey),
    viewCount: m.viewCount,
    v: mediaVersion(m.previewKey),
    section: m.sectionId,
  }));
  return (
    <>
      {showUnlock && (
        <form
          action={startStudioUnlock.bind(null, album.id)}
          className="mx-auto mb-8 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70"
        >
          <p className="text-sm text-stone-700">
            <b>
              <T vi="Tải ảnh gốc chất lượng cao" en="Download high-quality originals" />
            </b>
            <span className="block text-xs text-stone-500">
              <T
                vi="Chuyển khoản VietQR, mở khóa tự động trên trình duyệt này sau khi tiền về."
                en="Pay by VietQR transfer; this browser unlocks automatically once the money arrives."
              />
            </span>
          </p>
          <button className="btn-primary px-5 py-2 text-sm">
            <T vi="Mở khóa" en="Unlock" /> · {formatVnd(album.unlockPriceVnd!)}
          </button>
        </form>
      )}
      {printHref && (
        <Link
          href={printHref}
          className="mx-auto mb-8 flex max-w-2xl items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 transition hover:ring-rose-300"
        >
          <span className="min-w-0 text-sm text-stone-700">
            <b>
              <Icon name="printer" /> <T vi="Đặt in ảnh, khung, album" en="Order prints, frames, photo books" />
            </b>
            <span className="block text-xs text-stone-500">
              <T vi={`Chọn ảnh trong album, ${album.profile.displayName} in và giao cho bạn. Từ ${formatVnd(printProducts[0].priceVnd)}.`} en={`Pick photos from the album; ${album.profile.displayName} prints and delivers them. From ${formatVnd(printProducts[0].priceVnd)}.`} />
            </span>
          </span>
          <span className="btn-primary shrink-0 px-5 py-2 text-sm">
            <T vi="Đặt in" en="Order" /> <Icon name="arrowRight" />
          </span>
        </Link>
      )}
      <AlbumVideos videos={videos} />
      {download && <SaveAlbum items={items.map((i) => ({ id: i.id, hasOriginal: i.hasOriginal }))} title={album.title} slug={album.slug} />}
      <ViewBeacon albumId={album.id} />
      <AlbumCollages collages={collages} items={items.map((i) => ({ id: i.id, width: i.width, height: i.height, original: !!i.hasOriginal }))} slug={album.slug} canDownload={download} />
      <LikedGallery
        albumId={album.id}
        items={items}
        sections={readSections(album.sections)}
        editHref={`/dashboard/studio/${album.id}`}
        canDelete={user?.id === album.profile.userId || hasPermission(user, "studio:edit_any")}
        allowDownload={download}
        canLike={album.visibility !== "PRIVATE"}
        proofingAlbumId={album.allowProofing && album.visibility !== "PRIVATE" ? album.id : undefined}
        pickLimit={album.pickLimit}
        printHref={printHref}
        emptyText={<T vi="Album chưa có ảnh nào." en="No photos in this album yet." />}
      />
    </>
  );
}

/** Album PASSCODE: chủ album, admin (studio:edit_any) hoặc người đã nhập đúng PIN thấy ảnh, người khác thấy màn nhập PIN. */
async function PasscodeAccess({ album }: { album: Album }) {
  const [user, unlocked] = await Promise.all([getCurrentUser(), hasAlbumPasscodeAccess(album.id)]);
  const manager = user?.id === album.profile.userId || hasPermission(user, "studio:edit_any");
  // Qua hạn bàn giao: khách thấy thông báo khóa (kể cả đã nhập PIN), chủ vẫn xem như thường
  if (!manager && isAlbumExpired(album.expiresAt)) return <ExpiredNotice album={album} />;
  if (!manager && !unlocked) {
    return (
      <div className="py-10">
        <PasscodeGate albumId={album.id} title={album.title} studioName={album.profile.displayName} />
      </div>
    );
  }
  const left = daysLeft(album.expiresAt);
  return (
    <>
      <AlbumHeader album={album} />
      {left !== null && left <= EXPIRY_BANNER_DAYS && <ExpiryBanner album={album} left={left} />}
      <Gallery album={album} />
    </>
  );
}

/** Album sắp hết hạn bàn giao: nhắc khách tải ảnh về máy */
function ExpiryBanner({ album, left }: { album: Album; left: number }) {
  const day = formatDay(lastOpenDay(album.expiresAt!));
  const dayEn = formatDay(lastOpenDay(album.expiresAt!), "en");
  return (
    <p className="mx-auto mb-8 flex max-w-2xl items-start gap-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
      <Icon name="clock" className="mt-0.5 shrink-0" />
      <span>
        <T
          vi={`Album mở tới hết ${day} (${left === 1 ? "hôm nay là ngày cuối" : `còn ${left} ngày`}). Bạn nhớ tải ảnh về máy trước khi album đóng nhé.`}
          en={`This album is open until the end of ${dayEn} (${left === 1 ? "today is the last day" : `${left} days left`}). Please save your photos before it closes.`}
        />
      </span>
    </p>
  );
}

/** Album đã qua hạn bàn giao: ảnh vẫn được thợ giữ, khách liên hệ để mở lại */
function ExpiredNotice({ album }: { album: Album }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-stone-100 text-2xl text-stone-500">
        <Icon name="clock" />
      </span>
      <h1 className="mt-4 text-2xl font-normal text-stone-900">
        <T vi="Album đã hết hạn xem" en="This album has expired" />
      </h1>
      <p className="mt-2 text-stone-600">
        <T
          vi={`Album này đã đóng sau ngày ${formatDay(lastOpenDay(album.expiresAt!))}. Ảnh vẫn được ${album.profile.displayName} lưu giữ, bạn liên hệ để được mở lại.`}
          en={`This album closed after ${formatDay(lastOpenDay(album.expiresAt!), "en")}. ${album.profile.displayName} still keeps the photos; get in touch to reopen it.`}
        />
      </p>
      {album.profile.contactZalo && (
        <a href={zaloLink(album.profile.contactZalo)} target="_blank" rel="noopener noreferrer" className="btn-primary mt-6 inline-flex px-6 py-2.5 text-sm">
          <Icon name="comment" /> <T vi="Nhắn Zalo cho Studio" en="Message the Studio on Zalo" />
        </a>
      )}
    </div>
  );
}

/** Lượt xem, lượt thích và hạng "Nổi bật tuần" của album công khai (cache 15 phút) */
async function AlbumStats({ albumId }: { albumId: string }) {
  const st = await getAlbumStats(albumId);
  return (
    <>
      {st.rank && <span className="rounded-md bg-rose-600 px-3 py-1 text-white"><Icon name="trend" /> #{st.rank} <T vi="nổi bật tuần" en="this week" /></span>}
      {st.views > 0 && <span className="rounded-md bg-white px-3 py-1 text-stone-700 ring-1 ring-stone-200"><Icon name="eye" /> {st.views.toLocaleString("vi-VN")} <T vi="lượt xem" en="views" /></span>}
      {st.likes > 0 && (
        <span className="rounded-md bg-rose-50 px-3 py-1 text-rose-700 ring-1 ring-rose-100">
          <Icon name="heart" className="fill-current" /> {st.likes.toLocaleString("vi-VN")} <T vi="lượt thích" en="likes" />
          {st.weekLikes > 0 && <T vi={` · +${st.weekLikes} tuần này`} en={` · +${st.weekLikes} this week`} />}
        </span>
      )}
    </>
  );
}

const BADGE = {
  PUBLIC: null,
  PASSCODE: { vi: "Album khóa PIN", en: "PIN-locked album" },
  PRIVATE: { vi: "Riêng tư · chỉ bạn thấy", en: "Private · only you" },
} as const;

function AlbumHeader({ album }: { album: Album }) {
  const badge = BADGE[album.visibility];
  return (
    <header className="mb-8 text-center">
      <Link href={`/studio/${album.profile.username}`} className="album-app-hide text-sm font-semibold text-rose-600 hover:underline">
        <Icon name="arrowLeft" /> {album.profile.displayName} · <T vi={ROLE_LABEL[album.profile.role]} en={ROLE_LABEL_EN[album.profile.role]} />
      </Link>
      <p className="album-app-only text-sm font-semibold text-rose-600">
        {album.profile.displayName} · <T vi={ROLE_LABEL[album.profile.role]} en={ROLE_LABEL_EN[album.profile.role]} />
      </p>
      <h1 className="mt-3 text-3xl font-normal text-stone-900 sm:text-4xl">{album.title}</h1>
      {album.description && <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-stone-600">{album.description}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
        {badge && (
          <span className="rounded-md bg-stone-800 px-3 py-1 text-white">
            <T vi={badge.vi} en={badge.en} />
          </span>
        )}
        {album.visibility === "PUBLIC" && (
          <Suspense fallback={null}>
            <AlbumStats albumId={album.id} />
          </Suspense>
        )}
        <AlbumAppButton icon={albumAppIconUrl(album.id, 192)} studio={album.profile.displayName} />
        {album.allowDownload && <span className="rounded-md bg-emerald-50 px-3 py-1 text-emerald-800"><Icon name="download" /> <T vi="Được tải bản gốc" en="Originals downloadable" /></span>}
        {album.profile.contactZalo && (
          <a
            href={zaloLink(album.profile.contactZalo)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-white px-3 py-1 text-stone-700 ring-1 ring-stone-200 hover:text-stone-900"
          >
            <Icon name="comment" /> <T vi="Liên hệ Zalo" en="Contact on Zalo" />
          </a>
        )}
      </div>
    </header>
  );
}

export default async function StudioAlbumPage({ params }: PageProps<"/studio/[username]/[slug]">) {
  const { username, slug } = await params;
  const album = await getAlbumMetaBySlug(username, slug);
  if (!album) notFound();

  let body;
  if (album.visibility === "PASSCODE") {
    body = (
      <Suspense fallback={<GallerySkeleton />}>
        <PasscodeAccess album={album} />
      </Suspense>
    );
  } else if (album.visibility === "PRIVATE" || !album.profile.isPublic) {
    // Album riêng tư, hoặc album công khai của Studio đang ẩn: chỉ chủ xem được
    body = (
      <OwnerOnly userId={album.profile.userId}>
        <AlbumHeader album={album} />
        <Gallery album={album} />
      </OwnerOnly>
    );
  } else {
    body = (
      <>
        <AlbumHeader album={album} />
        <Suspense fallback={<GallerySkeleton />}>
          <Gallery album={album} />
        </Suspense>
      </>
    );
  }

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="kham-pha" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-16 pt-10 sm:px-5">{body}</main>
      <SiteFooter />
    </div>
  );
}
