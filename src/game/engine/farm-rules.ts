import { ANIMALS, CROPS, FARM, REGROW_PCT, type CropDef } from "../data/farm";

/**
 * Luật nông trại thuần TypeScript (client hiển thị, server quyết định). Thời gian là ms epoch.
 * Một ô đang trồng lưu giờ gieo `at` và giờ chín `ripe`; giai đoạn cây tính từ tỉ lệ thời gian đã qua.
 * Sự cố (cỏ / sâu / khô) do server tung lúc gieo, có giờ xuất hiện `t`; chưa xử lý lúc thu hoạch thì trừ sản lượng.
 */

export type FarmEventKind = "weed" | "bug" | "dry";
export const EVENT_KINDS: readonly FarmEventKind[] = ["weed", "bug", "dry"];
export const EVENT_LABEL: Record<FarmEventKind, string> = { weed: "Nhổ cỏ", bug: "Bắt sâu", dry: "Tưới nước" };

export interface FarmEvent {
  k: FarmEventKind;
  t: number;
  done?: boolean;
}

export interface Plot {
  i: number;
  crop?: string;
  at?: number;
  ripe?: number;
  /** Vụ thứ mấy (1-based) */
  season?: number;
  ev?: FarmEvent[];
  /** Giai đoạn cuối cùng đã bón phân (mỗi giai đoạn bón một lần) */
  fert?: number;
  /** Số nông sản đã bị hái trộm vụ này và ai đã hái */
  stolen?: number;
  by?: string[];
  /** Cây khô héo sau vụ cuối, cần xới đất */
  dead?: boolean;
}

export interface Animal {
  uid: string;
  kind: string;
  fedUntil: number;
  lastAt: number;
  stock: number;
}

export type Stage = 0 | 1 | 2 | 3 | 4;

/** Giai đoạn: 0 hạt, 1 mầm, 2 cây non, 3 ra hoa, 4 chín. Vụ sau mọc lại từ cây non. */
export function stageOf(p: Plot, now: number): Stage | null {
  if (!p.crop || p.at == null || p.ripe == null || p.dead) return null;
  if (now >= p.ripe) return 4;
  const f = (now - p.at) / Math.max(1, p.ripe - p.at);
  if ((p.season ?? 1) > 1) return f < 0.5 ? 2 : 3;
  if (f < 0.1) return 0;
  if (f < 0.35) return 1;
  if (f < 0.68) return 2;
  return 3;
}

/** Sự cố đang hiện trên ô (đã tới giờ, chưa xử lý, cây chưa chín lúc nó xuất hiện) */
export function activeEvents(p: Plot, now: number): FarmEvent[] {
  if (!p.crop || p.dead || p.ripe == null) return [];
  return (p.ev ?? []).filter((e) => !e.done && e.t <= now && e.t < p.ripe!);
}

/** Sản lượng của ô lúc thu hoạch (trừ sự cố chưa xử lý), trước khi trừ phần bị hái trộm */
export function grossYield(p: Plot, crop: CropDef, now: number) {
  const bad = activeEvents(p, now).length;
  const pct = Math.max(FARM.minYieldPct, 1 - bad * FARM.eventPenalty);
  return Math.max(1, Math.round(crop.yield * pct));
}

/** Phần chủ còn nhận khi thu hoạch */
export function ownerYield(p: Plot, crop: CropDef, now: number) {
  return Math.max(1, grossYield(p, crop, now) - (p.stolen ?? 0));
}

/** Còn hái trộm được bao nhiêu ở ô này (chủ luôn giữ keepPct) */
export function stealable(p: Plot, crop: CropDef, now: number) {
  const g = grossYield(p, crop, now);
  return Math.max(0, g - Math.ceil(g * FARM.keepPct) - (p.stolen ?? 0));
}

export const growMs = (crop: CropDef, season: number) => Math.round(crop.growMin * 60_000 * (season > 1 ? REGROW_PCT : 1));

/** Tung sự cố cho một vụ (server dùng Math.random; client không bao giờ gọi) */
export function rollEvents(at: number, ripe: number, rand: () => number = Math.random): FarmEvent[] {
  const n = Math.floor(rand() * (FARM.maxEvents + 1));
  const out: FarmEvent[] = [];
  for (let k = 0; k < n; k++) {
    const kind = EVENT_KINDS[Math.floor(rand() * EVENT_KINDS.length)];
    if (out.some((e) => e.k === kind)) continue;
    out.push({ k: kind, t: Math.round(at + (ripe - at) * (0.15 + rand() * 0.75)) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/* ───────── Vật nuôi ───────── */

/**
 * Cộng sản phẩm đã làm ra tới `now`. Chỉ tính lúc còn no; đói thì phần dở dang bỏ đi (lastAt = now).
 * Trả bản mới, không sửa đầu vào.
 */
export function advanceAnimal(a: Animal, now: number): Animal {
  const def = ANIMALS[a.kind];
  if (!def) return a;
  const period = def.everyMin * 60_000;
  const end = def.needsFeed ? Math.min(now, a.fedUntil) : now;
  let { stock, lastAt } = a;
  if (end > lastAt) {
    const n = Math.floor((end - lastAt) / period);
    stock = Math.min(def.cap, stock + n);
    lastAt = stock >= def.cap ? end : lastAt + n * period;
  }
  if (def.needsFeed && now > a.fedUntil) lastAt = Math.max(lastAt, now);
  if (stock >= def.cap) lastAt = Math.max(lastAt, end);
  return { ...a, stock, lastAt };
}

/** ms tới sản phẩm kế tiếp (null: đói hoặc đầy) */
export function nextProductIn(a: Animal, now: number): number | null {
  const def = ANIMALS[a.kind];
  if (!def) return null;
  const cur = advanceAnimal(a, now);
  if (cur.stock >= def.cap) return null;
  if (def.needsFeed && now >= a.fedUntil) return null;
  const at = cur.lastAt + def.everyMin * 60_000;
  if (def.needsFeed && at > a.fedUntil) return null;
  return Math.max(0, at - now);
}

export const isHungry = (a: Animal, now: number) => !!ANIMALS[a.kind]?.needsFeed && now >= a.fedUntil;

/* ───────── Đọc JSON an toàn ───────── */

const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.floor(Number(v)) : undefined);

export function parsePlots(v: unknown, count: number): Plot[] {
  const byI = new Map<number, Plot>();
  if (Array.isArray(v)) {
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const o = x as Record<string, unknown>;
      const i = int(o.i);
      if (i == null || i < 0 || i >= FARM.maxPlots) continue;
      const crop = typeof o.crop === "string" && CROPS[o.crop] ? o.crop : undefined;
      const p: Plot = { i };
      if (crop) {
        p.crop = crop;
        p.at = int(o.at);
        p.ripe = int(o.ripe);
        p.season = Math.max(1, int(o.season) ?? 1);
        p.ev = Array.isArray(o.ev)
          ? o.ev.flatMap((e): FarmEvent[] => {
              const r = e as Record<string, unknown> | null;
              const k = r?.k as FarmEventKind;
              const t = int(r?.t);
              return r && EVENT_KINDS.includes(k) && t != null ? [{ k, t, ...(r.done === true && { done: true }) }] : [];
            })
          : [];
        p.fert = int(o.fert) ?? -1;
        p.stolen = Math.max(0, int(o.stolen) ?? 0);
        p.by = Array.isArray(o.by) ? o.by.filter((s): s is string => typeof s === "string").slice(0, 50) : [];
        if (o.dead === true) p.dead = true;
        if (p.at == null || p.ripe == null) {
          delete p.crop;
        }
      }
      byI.set(i, p);
    }
  }
  return Array.from({ length: count }, (_, i) => byI.get(i) ?? { i });
}

export function parseAnimals(v: unknown): Animal[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): Animal[] => {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o.uid !== "string" || typeof o.kind !== "string" || !ANIMALS[o.kind]) return [];
    return [{ uid: o.uid, kind: o.kind, fedUntil: int(o.fedUntil) ?? 0, lastAt: int(o.lastAt) ?? 0, stock: Math.max(0, int(o.stock) ?? 0) }];
  });
}

export type Barn = Record<string, number>;

export function parseBarn(v: unknown): Barn {
  const out: Barn = {};
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      const q = int(n);
      if (q && q > 0) out[k] = q;
    }
  }
  return out;
}

export function addBarn(b: Barn, id: string, qty: number): Barn {
  const next = { ...b, [id]: (b[id] ?? 0) + qty };
  if (next[id] <= 0) delete next[id];
  return next;
}
