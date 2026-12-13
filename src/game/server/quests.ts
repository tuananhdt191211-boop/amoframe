import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { INGREDIENT_LIST } from "../data/ingredients";
import { ACHIEVEMENTS, DAILY_QUESTS, QUEST_KINDS, TUTORIAL_DONE, type AchievementMetric, type QuestKind } from "../data/quests";
import { MAX_DISH_LEVEL, dishLevel } from "../data/recipes";
import type { QuestsDTO } from "../data/types";
import { parseMastery, parsePantry, vnDayKey } from "../engine/rules";

/**
 * Tiến độ hướng dẫn tân thủ, nhiệm vụ ngày và thành tựu. Mọi con số do server ghi khi sự việc thật xảy ra
 * (nấu, bưng ra quầy, bán, dọn đĩa, giúp bạn…), client chỉ đọc QuestsDTO.
 */

type Tx = Prisma.TransactionClient;

export interface GameStats {
  /** Tổng khách đã phục vụ, khách VIP, chuột đã đuổi, đĩa đã dọn */
  served: number;
  vip: number;
  pests: number;
  cleaned: number;
  /** Thành tựu đã nhận thưởng */
  achClaimed: string[];
  /** ms của lần cuối phục vụ khách VIP (chống gửi khống) */
  lastVipAt: number;
  /** Quán tạo sau bản cập nhật hướng dẫn: không tự bỏ qua hướng dẫn */
  newbie: boolean;
  /** Bước hướng dẫn hiện tại đã xong, chờ nhận quà */
  tutReady: boolean;
  /** Số khách đã phục vụ trong bước "Phục vụ 3 khách" */
  tutServe: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

export function parseStats(v: unknown): GameStats {
  const o = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  return {
    served: num(o.served),
    vip: num(o.vip),
    pests: num(o.pests),
    cleaned: num(o.cleaned),
    achClaimed: Array.isArray(o.achClaimed) ? o.achClaimed.filter((x): x is string => typeof x === "string") : [],
    lastVipAt: num(o.lastVipAt),
    newbie: o.newbie === true,
    tutReady: o.tutReady === true,
    tutServe: num(o.tutServe),
  };
}

export type QuestProgress = Record<QuestKind, number>;

/** Tiến độ nhiệm vụ của hôm nay (sang ngày mới thì về 0) */
export function todayQuests(r: { questDate: string | null; questProgress: unknown; questClaimed: string[] }, now: Date) {
  const fresh = r.questDate !== vnDayKey(now);
  const o = (!fresh && r.questProgress && typeof r.questProgress === "object" ? r.questProgress : {}) as Record<string, unknown>;
  const progress = Object.fromEntries(QUEST_KINDS.map((k) => [k, num(o[k])])) as QuestProgress;
  return { progress, claimed: fresh ? [] : r.questClaimed };
}

/** Sự việc vừa xảy ra; tut = loại việc của bước hướng dẫn */
export interface GameEvents {
  add?: Partial<Record<QuestKind, number>>;
  /** Ghi đè tiến độ (ví dụ số bạn đã phụ quán hôm nay) */
  set?: Partial<Record<QuestKind, number>>;
  tut?: "place" | "cook" | "collect" | "serve" | "rest" | "daily" | "visit";
  /** Số khách vừa phục vụ (bước 3 của hướng dẫn) */
  tutCount?: number;
  stats?: Partial<Pick<GameStats, "served" | "vip" | "pests" | "cleaned">>;
  lastVipAt?: number;
}

const TUT_EVENT = ["place", "cook", "collect", "serve", "rest", "daily", "visit"] as const;
const TUT_SERVE_GOAL = 3;

type RestaurantRow = NonNullable<Awaited<ReturnType<Tx["gameRestaurant"]["findUnique"]>>>;

export const friendCount = async (tx: { gameFriend: Tx["gameFriend"] }, userId: string) => (await tx.gameFriend.findMany({ where: { userId, status: "ACCEPTED" }, select: { id: true } })).length;

/** Giá trị hiện tại của một chỉ số thành tựu */
function metricOf(r: RestaurantRow, s: GameStats, friends: number, m: AchievementMetric) {
  const mastery = parseMastery(r.dishMastery);
  switch (m) {
    case "popularity":
      return r.popularity;
    case "served":
      return s.served;
    case "dishMax":
      return Object.values(mastery).filter((c) => dishLevel(c) >= MAX_DISH_LEVEL).length;
    case "friends":
      return friends;
    case "pantryKinds": {
      const p = parsePantry(r.ingredients);
      return INGREDIENT_LIST.filter((i) => (p[i.id] ?? 0) > 0).length;
    }
    case "level":
      return r.level;
    case "batches":
      return Object.values(mastery).reduce((a, b) => a + b, 0);
    case "vip":
      return s.vip;
    case "pests":
      return s.pests;
    case "decor":
      return r.decorScore;
  }
}

/** Thành tựu mới đạt (chưa có trong r.achievements) */
export function newAchievements(r: RestaurantRow, s: GameStats, friends: number) {
  const have = new Set(r.achievements);
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && metricOf(r, s, friends, a.metric) >= a.goal).map((a) => a.id);
}

/**
 * Ghi sự việc vào nhiệm vụ ngày, hướng dẫn và số liệu trọn đời, rồi mở khoá thành tựu vừa đạt.
 * Gọi trong transaction đã khoá hàng quán (withRestaurant).
 */
export async function recordEvents(tx: Tx, restaurantId: string, ev: GameEvents, now = new Date()) {
  const r = await tx.gameRestaurant.findUniqueOrThrow({ where: { id: restaurantId } });
  const day = vnDayKey(now);
  const q = todayQuests(r, now);
  for (const [k, v] of Object.entries(ev.add ?? {})) q.progress[k as QuestKind] += Math.max(0, Math.floor(v ?? 0));
  for (const [k, v] of Object.entries(ev.set ?? {})) q.progress[k as QuestKind] = Math.max(q.progress[k as QuestKind], Math.floor(v ?? 0));

  const s = parseStats(r.stats);
  for (const [k, v] of Object.entries(ev.stats ?? {})) s[k as "served"] += Math.max(0, Math.floor(v ?? 0));
  if (ev.lastVipAt) s.lastVipAt = ev.lastVipAt;
  if (ev.tut && r.tutorialStep < TUTORIAL_DONE && !s.tutReady && TUT_EVENT[r.tutorialStep] === ev.tut) {
    if (ev.tut === "serve") {
      s.tutServe += ev.tutCount ?? 0;
      if (s.tutServe >= TUT_SERVE_GOAL) s.tutReady = true;
    } else s.tutReady = true;
  }
  const unlocked = newAchievements(r, s, await friendCount(tx, r.userId));
  await tx.gameRestaurant.update({
    where: { id: r.id },
    data: {
      questDate: day,
      questProgress: q.progress,
      questClaimed: q.claimed,
      stats: { ...s },
      ...(unlocked.length ? { achievements: [...r.achievements, ...unlocked] } : {}),
    },
  });
  return unlocked;
}

/** Dữ liệu nhiệm vụ cho HUD */
export function questsView(r: RestaurantRow, friends: number, now: Date): QuestsDTO {
  const s = parseStats(r.stats);
  const q = todayQuests(r, now);
  const daily = DAILY_QUESTS.map((d) => ({ id: d.id, progress: Math.min(d.goal, q.progress[d.id]), goal: d.goal, claimed: q.claimed.includes(d.id) }));
  const chestClaimed = q.claimed.includes("chest");
  const chestReady = !chestClaimed && daily.every((d) => d.progress >= d.goal);
  const unlocked = new Set(r.achievements);
  const achievements = ACHIEVEMENTS.map((a) => ({
    id: a.id,
    goal: a.goal,
    progress: Math.min(a.goal, metricOf(r, s, friends, a.metric)),
    unlocked: unlocked.has(a.id),
    claimed: s.achClaimed.includes(a.id),
  }));
  const tutorialReady = r.tutorialStep < TUTORIAL_DONE && s.tutReady;
  const unclaimed =
    daily.filter((d) => d.progress >= d.goal && !d.claimed).length + (chestReady ? 1 : 0) + achievements.filter((a) => a.unlocked && !a.claimed).length + (tutorialReady ? 1 : 0);
  return { tutorialStep: r.tutorialStep, tutorialReady, tutorialCount: Math.min(TUT_SERVE_GOAL, s.tutServe), daily, chestReady, chestClaimed, achievements, unclaimed };
}
