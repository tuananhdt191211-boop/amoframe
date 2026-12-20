import "server-only";
import crypto from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";
import { photoUrl } from "./media";
import { trackSrc } from "./music";
import { PLANS } from "./plans";
import { weddingTag } from "./public-data";
import { isFxChoice, readSlides, type FxChoice, type GroupLayout, type SlideFx, type SlideItem, type SlideLook } from "./slideshow-slides";

export type ShowPhoto = { src: string; width: number; height: number };
/** Một slide sau màn tên mở đầu, đã đổi sang URL ảnh cho màn chiếu. `secs`: thời gian riêng (bỏ trống = mặc định) */
export type ShowSlide =
  | ({ kind: "photo"; fx?: SlideFx; look: SlideLook; caption?: string; secs?: number } & ShowPhoto)
  | { kind: "group"; layout: GroupLayout; photos: ShowPhoto[]; fx?: SlideFx; caption?: string; secs?: number }
  | { kind: "text"; title: string; subtitle?: string; fx?: SlideFx; bg?: string; secs?: number };

/**
 * Slideshow tiệc cưới: trang chiếu toàn màn hình /slideshow/{token} cho máy chiếu ở tiệc (không cần đăng nhập).
 * Token bí mật ở `Wedding.slideshowToken`, chỉ thiệp gói có `PLANS[plan].slideshow` mới chiếu được.
 * Lời chúc mới lấy qua GET /api/slideshow/{token}/wishes (không cache) để hiện trực tiếp.
 */

export const SLIDESHOW_SECONDS = [4, 5, 7, 10, 15] as const;
export const SLIDESHOW_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
export const slideshowTag = (token: string) => `slideshow:${token}`;
export const newSlideshowToken = () => crypto.randomBytes(18).toString("base64url");

/** Lời chúc hiện trên màn chiếu: mới nhất trước */
export function slideshowWishes(weddingId: string) {
  return db.wish.findMany({
    where: { weddingId, hidden: false },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, name: true, message: true },
  });
}

/** Dữ liệu dựng màn chiếu; null nếu token sai, thiệp bị ẩn hoặc gói không có slideshow */
export async function getSlideshow(token: string) {
  "use cache";
  cacheTag(slideshowTag(token));
  cacheLife("hours");
  if (!SLIDESHOW_TOKEN_RE.test(token)) return null;

  const w = await db.wedding.findFirst({
    where: { slideshowToken: token, hiddenAt: null },
    select: {
      id: true,
      slug: true,
      plan: true,
      lang: true,
      groomName: true,
      brideName: true,
      eventDate: true,
      eventTitle: true,
      eventTitleEn: true,
      slideshowSeconds: true,
      slideshowWishes: true,
      slideshowQr: true,
      slideshowSlides: true,
      slideshowFx: true,
      photos: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, storageKey: true, width: true, height: true } },
      playlist: { orderBy: { sortOrder: "asc" }, select: { track: { select: { id: true, title: true, artist: true, storageKey: true, externalUrl: true } } } },
    },
  });
  if (!w) return null;
  // Ảnh, nhạc, lời chúc đổi thì thiệp gọi updateTag(weddingTag): màn chiếu cũng làm mới theo
  cacheTag(weddingTag(w.slug));
  if (!PLANS[w.plan].slideshow) return { locked: true as const, slug: w.slug };

  const byId = new Map(w.photos.map((p) => [p.id, p]));
  const src = (key: string) => photoUrl(key, "lg");
  const script = readSlides(w.slideshowSlides, new Set(byId.keys()), PLANS[w.plan].maxPhotos);
  const items: SlideItem[] = script ?? w.photos.map((p) => ({ kind: "photo", photoId: p.id }));
  const slides: ShowSlide[] = items.map((it) => {
    if (it.kind === "text") {
      const bg = it.bgPhotoId ? byId.get(it.bgPhotoId) : undefined;
      return { kind: "text", title: it.title, subtitle: it.subtitle, fx: it.fx, bg: bg ? src(bg.storageKey) : undefined, secs: it.secs };
    }
    if (it.kind === "group") {
      const photos = it.photoIds.map((id) => byId.get(id)!).map((p) => ({ src: src(p.storageKey), width: p.width, height: p.height }));
      return { kind: "group", layout: it.layout, photos, fx: it.fx, caption: it.caption, secs: it.secs };
    }
    const p = byId.get(it.photoId)!;
    return { kind: "photo", src: src(p.storageKey), width: p.width, height: p.height, fx: it.fx, look: it.look ?? "full", caption: it.caption, secs: it.secs };
  });

  return {
    locked: false as const,
    weddingId: w.id,
    slug: w.slug,
    lang: w.lang === "en" ? ("en" as const) : ("vi" as const),
    groomName: w.groomName,
    brideName: w.brideName,
    eventDate: w.eventDate,
    eventTitle: (w.lang === "en" && w.eventTitleEn) || w.eventTitle,
    seconds: w.slideshowSeconds,
    showWishes: w.slideshowWishes,
    showQr: w.slideshowQr,
    /** Ảnh nền màn tên mở đầu: ảnh bìa */
    cover: w.photos[0] ? src(w.photos[0].storageKey) : null,
    slides,
    fx: (isFxChoice(w.slideshowFx) ? w.slideshowFx : "auto") as FxChoice,
    tracks: w.playlist.map(({ track: t }) => ({ id: t.id, title: t.title, artist: t.artist, src: trackSrc(t) })),
    wishes: w.slideshowWishes ? await slideshowWishes(w.id) : [],
  };
}

export type Slideshow = Extract<NonNullable<Awaited<ReturnType<typeof getSlideshow>>>, { locked: false }>;
