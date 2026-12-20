import { FISH, POND, type FishDef, type FishStage, type PondEventKind } from "../data/pond";

/**
 * Luật ao cá thuần TypeScript (client hiển thị, server quyết định). Thời gian là ms epoch.
 * Cá chỉ lớn khi cả ao còn no (`fedUntil`); `grown` là số ms đã lớn, đủ `growMin` thì trưởng thành.
 * Sự cố của ao (rêu / rác / nước đục) do server hẹn lúc cho ăn; chưa dọn lúc vớt cá thì trừ sản lượng.
 */

export interface Fish {
  uid: string;
  kind: string;
  grown: number;
  lastAt: number;
  at: number;
  stolen?: number;
  by?: string[];
}

export interface PondEvent {
  k: PondEventKind;
  t: number;
  /** Vị trí trên mặt nước (0–1), server chọn để hai máy thấy giống nhau */
  x: number;
  y: number;
  done?: boolean;
}

export const POND_EVENT_KINDS: readonly PondEventKind[] = ["algae", "trash", "murky"];

export const fishGrowMs = (d: FishDef) => d.growMin * 60_000;

/** Cộng phần đã lớn tới `now` (chỉ lúc còn no). Trả bản mới. */
export function advanceFish(f: Fish, fedUntil: number, now: number): Fish {
  const d = FISH[f.kind];
  if (!d) return f;
  const end = Math.min(now, fedUntil);
  const grown = end > f.lastAt ? Math.min(fishGrowMs(d), f.grown + (end - f.lastAt)) : f.grown;
  return { ...f, grown, lastAt: Math.max(f.lastAt, now) };
}

export function fishStage(f: Fish, fedUntil: number, now: number): FishStage {
  const d = FISH[f.kind];
  if (!d) return 0;
  const p = advanceFish(f, fedUntil, now).grown / fishGrowMs(d);
  return p >= 1 ? 3 : p >= 0.55 ? 2 : p >= 0.25 ? 1 : 0;
}

export const fishPct = (f: Fish, fedUntil: number, now: number) => {
  const d = FISH[f.kind];
  return d ? Math.min(1, advanceFish(f, fedUntil, now).grown / fishGrowMs(d)) : 0;
};

/** ms còn lại tới trưởng thành nếu cứ được cho ăn */
export const fishLeftMs = (f: Fish, fedUntil: number, now: number) => {
  const d = FISH[f.kind];
  return d ? Math.max(0, fishGrowMs(d) - advanceFish(f, fedUntil, now).grown) : 0;
};

export const activePondEvents = (ev: readonly PondEvent[], now: number) => ev.filter((e) => !e.done && e.t <= now);

export function fishGross(d: FishDef, badEvents: number) {
  return Math.max(1, Math.round(d.yield * Math.max(POND.minYieldPct, 1 - badEvents * POND.eventPenalty)));
}

export const fishOwnerYield = (f: Fish, d: FishDef, bad: number) => Math.max(1, fishGross(d, bad) - (f.stolen ?? 0));

export function fishStealable(f: Fish, d: FishDef, bad: number) {
  const g = fishGross(d, bad);
  return Math.max(0, g - Math.ceil(g * POND.keepPct) - (f.stolen ?? 0));
}

/** Hẹn sự cố cho mấy giờ tới (server dùng Math.random) */
export function rollPondEvents(now: number, pending: number, rand: () => number = Math.random): PondEvent[] {
  const n = Math.max(0, Math.floor(rand() * (POND.maxEvents + 1)) - pending);
  return Array.from({ length: n }, () => ({
    k: POND_EVENT_KINDS[Math.floor(rand() * POND_EVENT_KINDS.length)],
    t: Math.round(now + rand() * POND.eventWindowHours * 3_600_000),
    x: Math.round((0.15 + rand() * 0.7) * 100) / 100,
    y: Math.round((0.2 + rand() * 0.6) * 100) / 100,
  }));
}

/* ───────── Đọc JSON an toàn ───────── */

const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.floor(Number(v)) : undefined);

export function parseFish(v: unknown): Fish[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): Fish[] => {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o.uid !== "string" || typeof o.kind !== "string" || !FISH[o.kind]) return [];
    return [
      {
        uid: o.uid,
        kind: o.kind,
        grown: Math.max(0, int(o.grown) ?? 0),
        lastAt: int(o.lastAt) ?? 0,
        at: int(o.at) ?? 0,
        stolen: Math.max(0, int(o.stolen) ?? 0),
        by: Array.isArray(o.by) ? o.by.filter((s): s is string => typeof s === "string").slice(0, 50) : [],
      },
    ];
  });
}

export function parsePondEvents(v: unknown): PondEvent[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): PondEvent[] => {
    const o = x as Record<string, unknown> | null;
    const k = o?.k as PondEventKind;
    const t = int(o?.t);
    if (!o || !POND_EVENT_KINDS.includes(k) || t == null) return [];
    const n = (z: unknown) => Math.min(0.9, Math.max(0.1, Number(z) || 0.5));
    return [{ k, t, x: n(o.x), y: n(o.y), ...(o.done === true && { done: true }) }];
  });
}
