import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";
import { trackSrc } from "./music";
import type { PlayerTrack } from "./tracks";

export const weddingTag = (slug: string) => `wedding:${slug}`;

/**
 * Dữ liệu thiệp công khai (không cần đăng nhập). Được cache trên server vì
 * một thiệp có thể được hàng trăm khách mở cùng lúc. Sửa thiệp hoặc có lời chúc mới
 * phải gọi updateTag(weddingTag(slug)).
 */
export async function getPublicWedding(slug: string) {
  "use cache";
  cacheTag(weddingTag(slug));
  cacheLife("days");

  // Thiệp bị admin ẩn thì coi như không tồn tại (404)
  const wedding = await db.wedding.findFirst({
    where: { slug, hiddenAt: null },
    omit: { ownerId: true, updatedAt: true, hiddenAt: true, musicPlan: true },
    include: {
      playlist: {
        orderBy: { sortOrder: "asc" },
        select: { track: { select: { id: true, title: true, artist: true, storageKey: true, externalUrl: true } } },
      },
      wishes: {
        where: { hidden: false },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, name: true, message: true, createdAt: true },
      },
      photos: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, storageKey: true, width: true, height: true },
      },
    },
  });
  if (!wedding) return null;
  const { playlist, ...rest } = wedding;
  const tracks: PlayerTrack[] = playlist.map(({ track: t }) => ({
    id: t.id,
    title: t.title,
    artist: t.artist,
    src: trackSrc(t),
  }));
  return { ...rest, tracks };
}

export type PublicWedding = NonNullable<Awaited<ReturnType<typeof getPublicWedding>>>;
