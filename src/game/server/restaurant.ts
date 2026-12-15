import { ensureCustomCatalogLoaded } from "@/lib/game-sprites";
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { hit } from "@/lib/rate-limit";
import { normalizeExterior, parseFloorTiles } from "../data/exterior";
import { FURNITURE } from "../data/furniture";
import { STARTER_INGREDIENTS } from "../data/ingredients";
import { levelDef, levelForExp, OFFLINE_MAX_HOURS, QUIZ_PER_DAY } from "../data/levels";
import { RECIPES, dishExp, sellPrice } from "../data/recipes";
import type {
  CookSlotView,
  EyeStyle,
  GameStateDTO,
  HairStyle,
  HatStyle,
  LayoutPreset,
  InventoryItem,
  OfflineReport,
  Outfit,
  PlacedItem,
  RestaurantView,
  Rot,
  ShirtStyle,
  StaffRole,
  StaffView,
} from "../data/types";
import { TUTORIAL_DONE } from "../data/quests";
import { DEFAULT_MENU, counterCapacity, decorScore, defaultLayout, isPile, parseMastery, parsePantry, pileUid, vnDayKey, vnDayStart, vnWeekKey } from "../engine/rules";
import { friendCount, parseStats, questsView } from "./quests";

/**
 * Phần server của mini game: tạo quán, khoá hàng khi ghi, tính thu nhập lúc vắng mặt, lên cấp.
 * Chỉ /api/nha-hang/** dùng file này. Mọi số vàng/EXP đều do server quyết định.
 */

export class GameError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

type Tx = Prisma.TransactionClient;
type RestaurantRow = NonNullable<Awaited<ReturnType<typeof db.gameRestaurant.findUnique>>>;
type SlotRow = Awaited<ReturnType<typeof db.gameCookSlot.findMany>>[number];
type StaffRow = Awaited<ReturnType<typeof db.gameStaff.findMany>>[number];

/** Như requireUser() nhưng trả lỗi JSON 401 thay vì chuyển trang (route handler gọi bằng fetch) */
export async function requireGameUser() {
  const user = await getCurrentUser();
  if (!user) throw new GameError("Đăng nhập để mở quán", 401);
  return user;
}

export function limit(key: string, max: number, windowMs = 60_000) {
  if (!hit(`game:${key}`, max, windowMs)) throw new GameError("Thao tác nhanh quá, thử lại sau ít giây", 429);
}

/** Bọc route handler: GameError → JSON lỗi đúng mã */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: e.status });
    console.error("[nha-hang]", e);
    return Response.json({ error: "Có lỗi, thử lại sau" }, { status: 500 });
  }
}

export async function readJson(req: Request) {
  return req.json().catch(() => null) as Promise<unknown>;
}

export const json = (v: unknown) => v as Prisma.InputJsonValue;

/* ───────── Đọc JSON trong DB an toàn ───────── */

export function parseLayout(v: unknown): PlacedItem[] {
  if (!Array.isArray(v)) return [];
  const out: PlacedItem[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    if (typeof o.uid !== "string" || typeof o.itemId !== "string" || !FURNITURE[o.itemId]) continue;
    const gx = Number(o.gx);
    const gy = Number(o.gy);
    const rot = Number(o.rot);
    if (!Number.isInteger(gx) || !Number.isInteger(gy)) continue;
    out.push({ uid: o.uid, itemId: o.itemId, gx, gy, rot: ([0, 1, 2, 3].includes(rot) ? rot : 0) as Rot });
  }
  // Tu dong chuyen cua chinh tu bo cuc cu (gy = n - 1) sang tuong trai (gx = 0)
  const door = out.find((i) => FURNITURE[i.itemId]?.kind === "door");
  if (door && door.gx !== 0) {
    const blocked = new Set<number>();
    for (const it of out) {
      if (it.uid === door.uid) continue;
      const d = FURNITURE[it.itemId];
      if (!d || d.mount === "wall") continue;
      const w = it.rot % 2 === 0 ? d.w : d.h;
      const h = it.rot % 2 === 0 ? d.h : d.w;
      if (it.gx <= 0 && it.gx + w > 0) {
        for (let yy = it.gy; yy < it.gy + h; yy++) blocked.add(yy);
      }
    }
    const targetGy = [3, 4, 5, 2, 1, 6, 7, 0].find((y) => !blocked.has(y)) ?? 3;
    door.gx = 0;
    door.gy = targetGy;
    door.rot = 0;
  }
  return out;
}

export function parseInventory(v: unknown): InventoryItem[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const o = x as Record<string, unknown> | null;
    return o && typeof o.uid === "string" && typeof o.itemId === "string" && FURNITURE[o.itemId] ? [{ uid: o.uid, itemId: o.itemId }] : [];
  });
}

/* ───────── Chuyển sang dữ liệu gửi client ───────── */

export function parsePresets(v: unknown): LayoutPreset[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 3).flatMap((x) => {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o !== "object") return [];
    return [
      {
        name: typeof o.name === "string" ? o.name.slice(0, 24) : "Bố cục",
        layout: parseLayout(o.layout),
        wallTheme: typeof o.wallTheme === "string" ? o.wallTheme : "viet_classic",
        floorTheme: typeof o.floorTheme === "string" ? o.floorTheme : "viet_classic",
      },
    ];
  });
}

/** Món đặc biệt hôm nay (null nếu chưa chọn cho ngày này) */
export const dishOfDay = (r: Pick<RestaurantRow, "dishOfDayId" | "dishOfDayDate">, now = new Date()) =>
  r.dishOfDayDate === vnDayKey(now) && r.dishOfDayId && RECIPES[r.dishOfDayId] ? r.dishOfDayId : null;

export function restaurantView(r: RestaurantRow): RestaurantView {
  return {
    id: r.id,
    name: r.name,
    coins: r.coins,
    gems: r.gems ?? 0,
    exp: r.exp,
    level: r.level,
    popularity: r.popularity,
    gridSize: r.gridSize,
    wallTheme: r.wallTheme,
    floorTheme: r.floorTheme,
    menuIds: r.menuIds.filter((id) => RECIPES[id]),
    layout: parseLayout(r.layout),
    inventory: parseInventory(r.inventory),
    ingredients: parsePantry(r.ingredients),
    dishMastery: parseMastery(r.dishMastery),
    weekExp: r.weekKey === vnWeekKey(new Date()) ? r.weekExp : 0,
    dishOfDayId: dishOfDay(r),
    hireEarnings: r.hireEarnings,
    tutorialStep: r.tutorialStep,
    decorScore: r.decorScore,
    layoutPresets: parsePresets(r.layoutPresets),
    exterior: normalizeExterior(r.exterior),
    floors: Math.max(1, Math.min(2, r.floors || 1)),
    layoutFloor2: parseLayout(r.layoutFloor2),
    floorTiles: parseFloorTiles(r.floorTiles, r.gridSize),
    floorTilesFloor2: parseFloorTiles(r.floorTilesFloor2, r.gridSize),
  };
}

export const ROLES: readonly StaffRole[] = ["CHEF", "WAITER", "CLEANER", "ENTERTAINER"];
export const HATS: readonly HatStyle[] = ["none", "chef", "cap", "bandana", "beret", "nonla"];
export const SHIRTS: readonly ShirtStyle[] = ["tee", "apron", "vest", "aodai"];
export const OUTFIT_COLORS = ["#f43f5e", "#f97316", "#0ea5e9", "#22c55e", "#a855f7", "#eab308", "#14b8a6", "#1e293b"];
export const HAIR_STYLES: readonly HairStyle[] = ["short", "bob", "pony", "spiky", "bun", "curly"];
export const EYE_STYLES: readonly EyeStyle[] = ["dot", "happy", "wink", "lash"];
const COLOR_RE = /^#[0-9a-f]{6}$/i;

export const roleOf = (v: string): StaffRole => (ROLES as readonly string[]).includes(v) ? (v as StaffRole) : "WAITER";

/** Đồng phục mặc định theo vai */
export function defaultOutfit(role: StaffRole, color = OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)]): Outfit {
  switch (role) {
    case "CHEF":
      return { hat: "chef", shirt: "apron", color };
    case "WAITER":
      return { hat: "none", shirt: "vest", color };
    case "CLEANER":
      return { hat: "bandana", shirt: "tee", color };
    case "ENTERTAINER":
      return { hat: "beret", shirt: "tee", color };
  }
}

export function parseOutfit(v: unknown, role: StaffRole): Outfit {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const base = defaultOutfit(role, OUTFIT_COLORS[0]);
  const color = (k: string) => (typeof o[k] === "string" && COLOR_RE.test(o[k] as string) ? (o[k] as string).toLowerCase() : undefined);
  const out: Outfit = {
    hat: HATS.includes(o.hat as HatStyle) ? (o.hat as HatStyle) : base.hat,
    shirt: SHIRTS.includes(o.shirt as ShirtStyle) ? (o.shirt as ShirtStyle) : base.shirt,
    color: color("color") ?? base.color,
  };
  if (HAIR_STYLES.includes(o.hairStyle as HairStyle)) out.hairStyle = o.hairStyle as HairStyle;
  if (EYE_STYLES.includes(o.eyeStyle as EyeStyle)) out.eyeStyle = o.eyeStyle as EyeStyle;
  const hair = color("hairColor");
  const apron = color("apronColor");
  const skin = color("skinTone");
  if (hair) out.hairColor = hair;
  if (apron) out.apronColor = apron;
  if (skin) out.skinTone = skin;
  if (typeof o.customOutfitId === "string" && /^[a-z0-9_-]{2,40}$/.test(o.customOutfitId)) out.customOutfitId = o.customOutfitId;
  return out;
}

export const slotView = (s: SlotRow): CookSlotView => ({
  stoveUid: s.stoveUid,
  recipeId: s.recipeId,
  status: s.status === "READY" ? "READY" : "COOKING",
  startedAt: s.startedAt.getTime(),
  finishAt: s.finishAt.getTime(),
  servingsLeft: s.servingsLeft,
  queuedRecipeId: s.queuedRecipeId && RECIPES[s.queuedRecipeId] ? s.queuedRecipeId : null,
});

/** `own`: quán của người đang xem, kèm id bạn được thuê */
export function staffView(s: StaffRow, own = false): StaffView {
  const role = roleOf(s.role);
  return {
    ...(own && s.friendUserId ? { friendUserId: s.friendUserId } : {}),
    id: s.id,
    role,
    name: s.name,
    outfit: parseOutfit(s.outfit, role),
    energy: s.energy,
    status: s.status === "RESTING" ? "RESTING" : "WORKING",
    friend: !!s.friendUserId,
  };
}

/** Tên gọi ngắn (tên riêng, chữ cuối) để hiện cho người chơi khác */
export function shortName(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1].slice(0, 20) : "Bạn bếp";
}

/* ───────── Tạo quán & khoá ───────── */

const STAFF_NAMES = ["Tèo", "Bống", "Su", "Mít", "Na", "Cốm", "Bơ", "Tũn", "Xoài", "Khoai", "Ổi", "Gạo"];
export const randomStaffName = () => STAFF_NAMES[Math.floor(Math.random() * STAFF_NAMES.length)];

/** Quán của người chơi; lần đầu thì dựng quán mặc định (1 đầu bếp + 1 phục vụ, 2 món cấp 1, WC, 10 loại nguyên liệu) */
export async function ensureRestaurant(userId: string) {
  const found = await db.gameRestaurant.findUnique({ where: { userId } });
  if (found) return found;
  try {
    return await db.gameRestaurant.create({
      data: {
        userId,
        menuIds: DEFAULT_MENU,
        layout: json(defaultLayout()),
        inventory: json([]),
        ingredients: json(STARTER_INGREDIENTS),
        stats: json({ newbie: true }),
        decorScore: decorScore(defaultLayout()),
        staff: {
          create: [
            { role: "CHEF", name: "Tèo", outfit: json(defaultOutfit("CHEF", "#f43f5e")) },
            { role: "WAITER", name: "Bống", outfit: json(defaultOutfit("WAITER", "#0ea5e9")) },
          ],
        },
      },
    });
  } catch {
    // Hai yêu cầu đầu tiên chạy song song: bản kia đã tạo
    const again = await db.gameRestaurant.findUnique({ where: { userId } });
    if (again) return again;
    throw new GameError("Không tạo được quán, thử lại", 500);
  }
}

/** Chạy `fn` trong transaction với hàng quán đã khoá (SELECT … FOR UPDATE) để hai yêu cầu không ghi đè nhau */
export async function withRestaurant<T>(userId: string, fn: (tx: Tx, r: RestaurantRow) => Promise<T>): Promise<T> {
  await ensureCustomCatalogLoaded();
  const base = await ensureRestaurant(userId);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GameRestaurant" WHERE id = ${base.id} FOR UPDATE`;
    const r = await tx.gameRestaurant.findUniqueOrThrow({ where: { id: base.id } });
    return fn(tx, r);
  });
}

/** Khoá hai quán theo thứ tự id (tránh deadlock khi hai người đổi đồ với nhau cùng lúc) */
export async function withTwoRestaurants<T>(userA: string, userB: string, fn: (tx: Tx, a: RestaurantRow, b: RestaurantRow) => Promise<T>): Promise<T> {
  const [ba, bb] = await Promise.all([ensureRestaurant(userA), ensureRestaurant(userB)]);
  return db.$transaction(async (tx) => {
    for (const id of [ba.id, bb.id].sort()) await tx.$queryRaw`SELECT id FROM "GameRestaurant" WHERE id = ${id} FOR UPDATE`;
    const [a, b] = await Promise.all([
      tx.gameRestaurant.findUniqueOrThrow({ where: { id: ba.id } }),
      tx.gameRestaurant.findUniqueOrThrow({ where: { id: bb.id } }),
    ]);
    return fn(tx, a, b);
  });
}

/* ───────── Hàng chờ nấu ───────── */

/** Ghi bản sao hàng chờ { stoveUid: recipeId } trên GameRestaurant theo các mẻ đang có */
export async function mirrorQueue(tx: Tx, restaurantId: string) {
  const rows = await tx.gameCookSlot.findMany({ where: { restaurantId, queuedRecipeId: { not: null } }, select: { stoveUid: true, queuedRecipeId: true } });
  await tx.gameRestaurant.update({ where: { id: restaurantId }, data: { queuedRecipes: json(Object.fromEntries(rows.map((x) => [x.stoveUid, x.queuedRecipeId]))) } });
}

/** Bếp vừa trống: nấu luôn món đã xếp hàng (nguyên liệu đã trừ lúc xếp), bắt đầu từ `startAt` */
export async function startQueued(tx: Tx, r: Pick<RestaurantRow, "id" | "layout">, stoveUid: string, recipeId: string | null, startAt: Date) {
  const recipe = recipeId ? RECIPES[recipeId] : undefined;
  const stove = parseLayout(r.layout).find((i) => i.uid === stoveUid);
  const def = stove ? FURNITURE[stove.itemId] : undefined;
  if (!recipe || !def || def.kind !== "stove") return false;
  const ms = Math.round(recipe.cookSeconds * (def.cookSpeed ?? 1) * 1000);
  await tx.gameCookSlot.create({ data: { restaurantId: r.id, stoveUid, recipeId: recipe.id, startedAt: startAt, finishAt: new Date(startAt.getTime() + ms) } });
  return true;
}

/**
 * Bưng một mẻ đã chín ra quầy (cộng dồn vào chồng cùng món hoặc chiếm một chỗ quầy mới).
 * Có món xếp hàng thì bếp nấu tiếp ngay từ `queueStart`. false = quầy đầy.
 */
export async function moveToCounter(tx: Tx, r: Pick<RestaurantRow, "id" | "layout">, slot: SlotRow, queueStart: Date) {
  const recipe = RECIPES[slot.recipeId];
  if (!recipe) {
    await tx.gameCookSlot.delete({ where: { id: slot.id } });
    return true;
  }
  const piles = (await tx.gameCookSlot.findMany({ where: { restaurantId: r.id } })).filter(isPile);
  const same = piles.find((p) => p.recipeId === slot.recipeId);
  if (same) {
    await tx.gameCookSlot.update({ where: { id: same.id }, data: { servingsLeft: same.servingsLeft + recipe.servings } });
    await tx.gameCookSlot.delete({ where: { id: slot.id } });
  } else {
    if (piles.length >= counterCapacity(parseLayout(r.layout))) return false;
    await tx.gameCookSlot.update({ where: { id: slot.id }, data: { stoveUid: pileUid(slot.recipeId), status: "READY", servingsLeft: recipe.servings, queuedRecipeId: null } });
  }
  if (slot.queuedRecipeId) {
    await startQueued(tx, r, slot.stoveUid, slot.queuedRecipeId, queueStart);
    await mirrorQueue(tx, r.id);
  }
  return true;
}

/* ───────── Cập nhật theo thời gian ───────── */

const REST_MS_PER_POINT = 18_000;

/** Nhân viên nghỉ hồi năng lượng theo thời gian (1 điểm / 18 giây) */
async function recoverResting(tx: Tx, restaurantId: string, now: Date) {
  const resting = await tx.gameStaff.findMany({ where: { restaurantId, status: "RESTING", energy: { lt: 100 } } });
  for (const s of resting) {
    const gain = Math.floor((now.getTime() - s.updatedAt.getTime()) / REST_MS_PER_POINT);
    if (gain >= 1) await tx.gameStaff.update({ where: { id: s.id }, data: { energy: Math.min(100, s.energy + gain) } });
  }
}

/**
 * Cộng EXP, lên cấp và nới sàn nếu tới mốc; EXP tuần (bảng xếp hạng) reset khi sang tuần mới.
 * `data` dùng thẳng trong gameRestaurant.update.
 */
export function progress(r: Pick<RestaurantRow, "exp" | "level" | "gridSize" | "layout" | "weekExp" | "weekKey">, addExp: number, now = new Date()) {
  const exp = r.exp + addExp;
  const level = Math.max(r.level, levelForExp(exp));
  // Mo rong san bat buoc mua bang Vang/Gems, khong tu dong mo mien phi khi len cap
  const week = vnWeekKey(now);
  const weekExp = (r.weekKey === week ? r.weekExp : 0) + addExp;
  return {
    levelUp: level > r.level,
    level,
    data: { exp, level, gridSize: r.gridSize, weekExp, weekKey: week },
  };
}

/**
 * Đồng bộ khi mở game: mẻ đã tới giờ → READY, nhân viên nghỉ hồi sức,
 * và nếu vắng hơn 2 phút thì tính thu nhập thụ động (tối đa 8 giờ) từ số suất đang có trên quầy.
 */
export async function settle(tx: Tx, rIn: RestaurantRow, now: Date): Promise<{ r: RestaurantRow; offline: OfflineReport | null }> {
  let r = rIn;
  await tx.gameCookSlot.updateMany({ where: { restaurantId: r.id, status: "COOKING", finishAt: { lte: now } }, data: { status: "READY" } });
  await recoverResting(tx, r.id, now);

  // Món đặc biệt trong ngày, điểm trang trí, bỏ qua hướng dẫn cho quán cũ
  const day = vnDayKey(now);
  const patch: Prisma.GameRestaurantUpdateInput = {};
  if (r.dishOfDayDate !== day) {
    const pool = Object.values(RECIPES).filter((x) => x.unlockLevel <= r.level);
    let h = 0;
    for (const ch of `${r.id}|${day}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
    patch.dishOfDayId = pool[h % pool.length]?.id ?? null;
    patch.dishOfDayDate = day;
  }
  const rawArr = Array.isArray(r.layout) ? (r.layout as Record<string, unknown>[]) : [];
  const rawDoor = rawArr.find((x) => typeof x?.itemId === "string" && FURNITURE[x.itemId]?.kind === "door");
  const parsedL1 = parseLayout(r.layout);
  if (rawDoor && Number(rawDoor.gx) !== 0) patch.layout = json(parsedL1);
  const decor = decorScore(parsedL1, parseLayout(r.layoutFloor2), normalizeExterior(r.exterior));
  if (decor !== r.decorScore) patch.decorScore = decor;
  if (r.tutorialStep < TUTORIAL_DONE && r.tutorialStep === 0 && !parseStats(r.stats).newbie && (r.level > 1 || r.exp > 0)) patch.tutorialStep = TUTORIAL_DONE;
  if (Object.keys(patch).length) r = await tx.gameRestaurant.update({ where: { id: r.id }, data: patch });

  // Món xếp hàng: mẻ trước đã chín thì bày ra quầy và nấu tiếp mẻ sau ngay từ lúc mẻ trước chín
  const queued = await tx.gameCookSlot.findMany({ where: { restaurantId: r.id, status: "READY", queuedRecipeId: { not: null } } });
  for (const s of queued) if (!isPile(s)) await moveToCounter(tx, r, s, s.finishAt);
  if (queued.length) await tx.gameCookSlot.updateMany({ where: { restaurantId: r.id, status: "COOKING", finishAt: { lte: now } }, data: { status: "READY" } });

  const away = now.getTime() - r.lastTickAt.getTime();
  if (away < 120_000) return { r, offline: null };
  const elapsedSec = Math.min(away, OFFLINE_MAX_HOURS * 3600_000) / 1000;

  const layout = parseLayout(r.layout);
  const slots = await tx.gameCookSlot.findMany({ where: { restaurantId: r.id } });
  const staff = await tx.gameStaff.findMany({ where: { restaurantId: r.id } });
  const working = (role: string) => staff.filter((s) => s.role === role && s.status === "WORKING" && s.energy > 0);

  // Đầu bếp còn sức thì đã bưng các mẻ chín ra quầy
  if (working("CHEF").length) {
    const cap = counterCapacity(layout);
    const piles = slots.filter(isPile);
    for (const s of slots.filter((x) => !isPile(x) && x.status === "READY")) {
      const recipe = RECIPES[s.recipeId];
      if (!recipe) continue;
      const pile = piles.find((p) => p.recipeId === s.recipeId);
      if (pile) {
        pile.servingsLeft += recipe.servings;
        await tx.gameCookSlot.update({ where: { id: pile.id }, data: { servingsLeft: pile.servingsLeft } });
        await tx.gameCookSlot.delete({ where: { id: s.id } });
      } else if (piles.length < cap) {
        const moved = await tx.gameCookSlot.update({ where: { id: s.id }, data: { stoveUid: pileUid(s.recipeId), servingsLeft: recipe.servings, queuedRecipeId: null } });
        piles.push(moved);
      } else continue;
      if (s.queuedRecipeId) await startQueued(tx, r, s.stoveUid, s.queuedRecipeId, s.finishAt);
    }
    await mirrorQueue(tx, r.id);
  }

  // Phục vụ bán dần các suất trên quầy
  const waiters = working("WAITER");
  const menu = new Set(r.menuIds);
  const piles = (await tx.gameCookSlot.findMany({ where: { restaurantId: r.id, stoveUid: { startsWith: "ctr:" } } })).filter((p) => menu.has(p.recipeId));
  const energyBudget = Math.floor(waiters.reduce((s, w) => s + w.energy, 0) / 2);
  const factor = 0.25 + (r.popularity / 100) * 0.75;
  let capacity = Math.min(energyBudget, Math.floor((elapsedSec / 20) * waiters.length * factor));
  let served = 0;
  let coins = 0;
  let exp = 0;
  const mastery = parseMastery(r.dishMastery);
  for (const p of piles) {
    if (capacity <= 0) break;
    const recipe = RECIPES[p.recipeId];
    if (!recipe) continue;
    const take = Math.min(capacity, p.servingsLeft);
    if (take <= 0) continue;
    capacity -= take;
    served += take;
    coins += take * sellPrice(recipe, mastery[recipe.id] ?? 0);
    exp += take * dishExp(recipe, mastery[recipe.id] ?? 0);
    if (take >= p.servingsLeft) await tx.gameCookSlot.delete({ where: { id: p.id } });
    else await tx.gameCookSlot.update({ where: { id: p.id }, data: { servingsLeft: p.servingsLeft - take } });
  }
  // Năng lượng phục vụ giảm 2 điểm mỗi suất, chia đều
  let cost = served * 2;
  for (const w of waiters) {
    if (cost <= 0) break;
    const use = Math.min(w.energy, Math.ceil(cost / waiters.length));
    cost -= use;
    await tx.gameStaff.update({ where: { id: w.id }, data: { energy: w.energy - use } });
  }
  const p = progress(r, exp, now);
  const updated = await tx.gameRestaurant.update({
    where: { id: r.id },
    data: { coins: { increment: coins }, ...p.data, lastTickAt: now },
  });
  return { r: updated, offline: served ? { minutes: Math.round(elapsedSec / 60), served, coins, exp } : null };
}

/* ───────── Toàn bộ trạng thái cho client ───────── */

/** Vỉa hè của quán `hostUserId` đã được ai quét hôm nay chưa */
export async function sweptToday(hostUserId: string, now: Date) {
  return !!(await db.gameVisitLog.findFirst({ where: { hostId: hostUserId, action: "SWEEP", dayKey: vnDayKey(now) }, select: { id: true } }));
}

export const quizLeft = (r: Pick<RestaurantRow, "dailyQuizCount" | "dailyQuizDate">, now: Date) =>
  Math.max(0, QUIZ_PER_DAY - (r.dailyQuizDate === vnDayKey(now) ? r.dailyQuizCount : 0));

export async function stateFor(r: RestaurantRow, now: Date, offline: OfflineReport | null): Promise<GameStateDTO> {
  const [slots, staff, swept, friends] = await Promise.all([
    db.gameCookSlot.findMany({ where: { restaurantId: r.id } }),
    db.gameStaff.findMany({ where: { restaurantId: r.id }, orderBy: { id: "asc" } }),
    sweptToday(r.userId, now),
    friendCount(db, r.userId),
  ]);
  return {
    now: now.getTime(),
    restaurant: restaurantView(r),
    cookSlots: slots.map(slotView),
    staff: staff.map((x) => staffView(x, true)),
    canClaimDaily: !r.lastDailyAt || r.lastDailyAt < vnDayStart(now),
    quizLeft: quizLeft(r, now),
    swept,
    offline,
    quests: questsView(r, friends, now),
  };
}

/** Phần trạng thái hay đổi (sau nấu, thu, đồng bộ, nhân viên) */
export async function liveState(tx: Tx, restaurantId: string) {
  const [r, slots, staff] = await Promise.all([
    tx.gameRestaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
    tx.gameCookSlot.findMany({ where: { restaurantId } }),
    tx.gameStaff.findMany({ where: { restaurantId }, orderBy: { id: "asc" } }),
  ]);
  const friends = await friendCount(tx, r.userId);
  return { restaurant: restaurantView(r), cookSlots: slots.map(slotView), staff: staff.map((x) => staffView(x, true)), quests: questsView(r, friends, new Date()) };
}
