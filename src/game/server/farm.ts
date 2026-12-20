import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { FARM, maxAnimals, plotUnlock } from "../data/farm";
import { levelProgress } from "../data/levels";
import type { FarmDTO, FarmLogEntry, FarmStats, PondDTO } from "../data/farm-types";
import { pondUnlock } from "../data/pond";
import { parseFish, parsePondEvents, type Fish, type PondEvent } from "../engine/pond-rules";
import { parseAnimals, parseBarn, parsePlots, type Animal, type Barn, type Plot } from "../engine/farm-rules";
import { vnDayKey } from "../engine/rules";
import { GameError, json, shortName, withRestaurant, withTwoRestaurants } from "./restaurant";

/**
 * Nông trại: một hàng GameFarm cho mỗi quán. Mọi lần ghi khoá hàng GameRestaurant (withRestaurant),
 * nên xu / EXP / kho bếp của quán và nông trại luôn cùng một giao dịch.
 */

type Tx = Prisma.TransactionClient;
type RestaurantRow = Parameters<Parameters<typeof withRestaurant>[1]>[1];
export type FarmRow = NonNullable<Awaited<ReturnType<typeof db.gameFarm.findUnique>>>;

export interface Farm {
  row: FarmRow;
  plots: Plot[];
  barn: Barn;
  animals: Animal[];
  log: FarmLogEntry[];
  stats: FarmStats;
  fish: Fish[];
  pondEv: PondEvent[];
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

export function parseFarm(row: FarmRow): Farm {
  const s = (row.stats && typeof row.stats === "object" ? row.stats : {}) as Record<string, unknown>;
  return {
    row,
    plots: parsePlots(row.plots, row.plotCount),
    barn: parseBarn(row.barn),
    animals: parseAnimals(row.animals),
    log: Array.isArray(row.log) ? (row.log as unknown as FarmLogEntry[]).filter((l) => l && typeof l.t === "number").slice(0, FARM.logKeep) : [],
    stats: { harvested: num(s.harvested), stolen: num(s.stolen), helped: num(s.helped), caught: num(s.caught) },
    fish: parseFish(row.pondFish),
    pondEv: parsePondEvents(row.pondEv),
  };
}

async function farmFor(tx: Tx, restaurantId: string, now: number): Promise<FarmRow> {
  await tx.gameFarm.upsert({
    where: { restaurantId },
    create: { restaurantId, animals: json([{ uid: "a-start", kind: "ga", fedUntil: now + FARM.feedHours * 3_600_000, lastAt: now, stock: 0 }]) },
    update: {},
  });
  return tx.gameFarm.findUniqueOrThrow({ where: { restaurantId } });
}

/** Khoá quán của người chơi, rồi mở (hoặc tạo) nông trại trong cùng giao dịch */
export async function withFarm<T>(userId: string, fn: (tx: Tx, r: RestaurantRow, f: Farm) => Promise<T>): Promise<T> {
  return withRestaurant(userId, async (tx, r) => fn(tx, r, parseFarm(await farmFor(tx, r.id, Date.now()))));
}

/** Khoá hai quán theo thứ tự id (khách ghé và chủ nhà) */
export async function withTwoFarms<T>(
  visitorId: string,
  hostId: string,
  fn: (tx: Tx, me: RestaurantRow, myFarm: Farm, host: RestaurantRow, hostFarm: Farm) => Promise<T>,
): Promise<T> {
  return withTwoRestaurants(visitorId, hostId, async (tx, a, b) => {
    const now = Date.now();
    const [fa, fb] = [parseFarm(await farmFor(tx, a.id, now)), parseFarm(await farmFor(tx, b.id, now))];
    return fn(tx, a, fa, b, fb);
  });
}

export async function saveFarm(tx: Tx, f: Farm, extra: Prisma.GameFarmUpdateInput = {}) {
  await tx.gameFarm.update({
    where: { id: f.row.id },
    data: {
      plots: json(f.plots.filter((p) => p.crop || p.dead)),
      pondFish: json(f.fish),
      pondEv: json(f.pondEv.filter((e) => !e.done)),
      barn: json(f.barn),
      animals: json(f.animals),
      log: json(f.log.slice(0, FARM.logKeep)),
      stats: json(f.stats),
      ...extra,
    },
  });
}

export const isFriend = async (userId: string, friendId: string) =>
  (await db.gameFriend.findUnique({ where: { userId_friendId: { userId, friendId } }, select: { status: true } }))?.status === "ACCEPTED";

/* ───────── Dữ liệu gửi client ───────── */

export type { FarmLogEntry };

export function farmView(r: RestaurantRow, ownerName: string | null, f: Farm, viewerId: string, now = Date.now()): FarmDTO {
  const own = viewerId === r.userId;
  const p = levelProgress(r.exp);
  return {
    now,
    owner: { userId: r.userId, name: shortName(ownerName), restaurantName: r.name, level: r.level, exp: r.exp, coins: own ? r.coins : 0, expInto: p.into, expNeed: p.need },
    plotCount: f.row.plotCount,
    plots: f.plots.map(({ by, ...rest }) => ({ ...rest, ...(by?.includes(viewerId) && { mine: true }) })),
    barn: own ? f.barn : {},
    animals: f.animals,
    maxAnimals: maxAnimals(r.level),
    hasDog: f.row.hasDog,
    dogFedUntil: f.row.dogFedUntil?.getTime() ?? 0,
    nextPlot: f.row.plotCount < FARM.maxPlots ? plotUnlock(f.row.plotCount) : null,
    log: own ? f.log : [],
    stats: f.stats,
  };
}

export async function ownerName(userId: string) {
  return (await db.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? null;
}

/** Lượt giúp hôm nay: ở nhà này và tổng cộng */
export async function helpsToday(tx: Tx, visitorId: string, hostId: string, now: Date) {
  const day = vnDayKey(now);
  const rows = await tx.gameFarmVisit.findMany({ where: { visitorId, dayKey: day }, select: { hostId: true, helps: true } });
  return { host: rows.find((x) => x.hostId === hostId)?.helps ?? 0, total: rows.reduce((s, x) => s + x.helps, 0), day };
}

export function assertLevel(have: number, need: number, what: string) {
  if (have < need) throw new GameError(`${what} mở ở cấp ${need}`);
}

/** Ao cá gửi client: chủ thấy kho thức ăn (lúa, ngô) và lưới hôm nay; khách chỉ thấy cá và sự cố */
export function pondView(r: RestaurantRow, ownerName: string | null, f: Farm, viewerId: string, now = Date.now()): PondDTO {
  const own = viewerId === r.userId;
  const p = levelProgress(r.exp);
  return {
    now,
    owner: { userId: r.userId, name: shortName(ownerName), restaurantName: r.name, level: r.level, exp: r.exp, coins: own ? r.coins : 0, expInto: p.into, expNeed: p.need },
    cap: f.row.pondCap,
    nextCap: pondUnlock(f.row.pondCap),
    fish: f.fish.map(({ by, ...rest }) => ({ ...rest, ...(by?.includes(viewerId) && { mine: true }) })),
    fedUntil: f.row.pondFedUntil?.getTime() ?? 0,
    ev: f.pondEv.filter((e) => !e.done),
    seen: f.row.fishSeen,
    netReady: own && f.row.pondNetDay !== vnDayKey(new Date(now)),
    feed: own ? { lua: f.barn.lua ?? 0, ngo: f.barn.ngo ?? 0 } : { lua: 0, ngo: 0 },
    hasDog: f.row.hasDog,
    dogFedUntil: f.row.dogFedUntil?.getTime() ?? 0,
    log: own ? f.log : [],
  };
}

