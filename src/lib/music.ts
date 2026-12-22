import "server-only";
import type { Plan } from "@/generated/prisma/enums";
import { db } from "./db";
import { mediaUrl } from "./media";
import { currentPlanPrices } from "./plan-prices";
import { PLANS, limitMessage } from "./plans";
import type { PickerTrack, PlayerTrack } from "./tracks";

/*
 * Trạm phát nhạc. Một thiệp có danh sách phát (WeddingTrack) gồm bài từ kho chung
 * (Track.weddingId = null, admin quản lý) và/hoặc nhạc riêng chủ thiệp tải lên (Track.weddingId = thiệp đó).
 */

/**
 * Link phát một bài: bài Jamendo phát thẳng từ externalUrl, bài tải lên qua /media như cũ.
 * Mọi chỗ trả bài nhạc ra trình duyệt dùng hàm này, không ghép mediaUrl(storageKey) trực tiếp.
 */
export function trackSrc(t: { storageKey: string | null; externalUrl: string | null }) {
  return t.externalUrl ?? (t.storageKey ? mediaUrl(t.storageKey) : "");
}

/** Cột cần cho trackSrc */
export const TRACK_SRC_SELECT = { storageKey: true, externalUrl: true } as const;

const pickerSelect = { id: true, title: true, artist: true, category: true, ownerId: true, weddingId: true, jamendoId: true, ...TRACK_SRC_SELECT } as const;

export function toPicker(t: {
  id: string;
  title: string;
  artist: string | null;
  category: string | null;
  storageKey: string | null;
  externalUrl: string | null;
  ownerId?: string | null;
  weddingId: string | null;
  jamendoId: string | null;
}): PickerTrack {
  return {
    id: t.id,
    title: t.title,
    artist: t.artist,
    category: t.category,
    src: trackSrc(t),
    own: t.weddingId !== null || !!t.ownerId,
    ...(t.jamendoId ? { jamendoId: t.jamendoId } : {}),
  };
}

export const PICKER_SELECT = pickerSelect;

/** Kho nhạc chung, xếp theo nhóm rồi tên bài */
export async function getLibraryTracks(): Promise<PickerTrack[]> {
  const rows = await db.track.findMany({
    where: { weddingId: null, ownerId: null },
    orderBy: [{ category: "asc" }, { title: "asc" }],
    select: pickerSelect,
  });
  return rows.map(toPicker);
}

/** Nhạc riêng của một thiệp (gọi sau khi đã kiểm tra quyền sở hữu) */
export async function getOwnTracks(weddingId: string | null, ownerId?: string): Promise<PickerTrack[]> {
  const filters = [...(weddingId ? [{ weddingId }] : []), ...(ownerId ? [{ ownerId }] : [])];
  if (filters.length === 0) return [];
  const rows = await db.track.findMany({
    where: { OR: filters },
    orderBy: { createdAt: "asc" },
    select: pickerSelect,
  });
  return rows.map(toPicker);
}

export async function getPlaylistIds(weddingId: string) {
  const rows = await db.weddingTrack.findMany({ where: { weddingId }, orderBy: { sortOrder: "asc" }, select: { trackId: true } });
  return rows.map((r) => r.trackId);
}

/**
 * Lọc danh sách phát gửi từ form: chỉ giữ bài trong kho chung hoặc nhạc riêng của chính thiệp này
 * (weddingId null khi đang tạo thiệp mới), giữ nguyên thứ tự. Quá giới hạn gói thì trả lỗi.
 */
export async function resolvePlaylist(
  weddingId: string | null,
  ids: string[],
  plan: Plan,
  ownerId?: string,
): Promise<{ ids: string[] } | { error: string }> {
  if (ids.length === 0) return { ids };
  const max = PLANS[plan].maxTracks;
  if (ids.length > max) {
    return {
      error: limitMessage(await currentPlanPrices(), plan, "maxTracks", "playlist"),
    };
  }
  const allowed = await db.track.findMany({
    where: {
      id: { in: ids },
      OR: [
        { weddingId: null, ownerId: null },
        ...(weddingId ? [{ weddingId }] : []),
        ...(ownerId ? [{ ownerId }] : []),
      ],
    },
    select: { id: true },
  });
  const ok = new Set(allowed.map((t) => t.id));
  return { ids: ids.filter((id) => ok.has(id)) };
}

/** Bài để phát ở trang xem trước: chỉ bài được phép (kho chung / nhạc riêng của thiệp), đúng thứ tự, tối đa `max` */
export async function getPlayerTracks(ids: string[], weddingId: string | null, max: number, ownerId?: string): Promise<PlayerTrack[]> {
  if (ids.length === 0) return [];
  const rows = await db.track.findMany({
    where: {
      id: { in: ids },
      OR: [
        { weddingId: null, ownerId: null },
        ...(weddingId ? [{ weddingId }] : []),
        ...(ownerId ? [{ ownerId }] : []),
      ],
    },
    select: { id: true, title: true, artist: true, ...TRACK_SRC_SELECT },
  });
  const byId = new Map(rows.map((t) => [t.id, t]));
  return ids
    .map((id) => byId.get(id))
    .filter((t) => t !== undefined)
    .slice(0, max)
    .map((t) => ({ id: t.id, title: t.title, artist: t.artist, src: trackSrc(t) }));
}

/** Slug các thiệp đang phát một bài (để làm mới cache thiệp khi bài bị sửa/xóa) */
export async function slugsUsingTrack(trackId: string) {
  const rows = await db.weddingTrack.findMany({ where: { trackId }, select: { wedding: { select: { slug: true } } } });
  return rows.map((r) => r.wedding.slug);
}
