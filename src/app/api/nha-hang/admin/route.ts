import { connection } from "next/server";
import { z } from "zod";
import { INGREDIENTS } from "@/game/data/ingredients";
import { levelForExp } from "@/game/data/levels";
import { growLayout, isPile } from "@/game/engine/rules";
import {
  cancelGameGemOrder,
  getGemPacks,
  listGemOrders,
  recordGameGemPayment,
  saveGemPacks,
} from "@/game/server/gem-topup";
import {
  GameError,
  handle,
  json,
  liveState,
  parseInventory,
  parseLayout,
  readJson,
  requireGameUser,
  withRestaurant,
} from "@/game/server/restaurant";

const packSchema = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(40),
  amount: z.number().int().min(1000).max(50_000_000),
  gems: z.number().int().min(1).max(1_000_000),
  bonus: z.number().int().min(0).max(1_000_000),
  badge: z.string().max(20).optional(),
  enabled: z.boolean(),
});

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_resources"),
    coins: z.number().int().min(0).max(99_999_999).optional(),
    gems: z.number().int().min(0).max(9_999_999).optional(),
    level: z.number().int().min(1).max(50).optional(),
    popularity: z.number().int().min(0).max(100).optional(),
    gridSize: z.union([z.literal(8), z.literal(10), z.literal(12), z.literal(14), z.literal(16)]).optional(),
    floors: z.union([z.literal(1), z.literal(2)]).optional(),
  }),
  z.object({
    action: z.literal("add_currency"),
    coins: z.number().int().min(-99_999_999).max(99_999_999).optional(),
    gems: z.number().int().min(-9_999_999).max(9_999_999).optional(),
  }),
  z.object({
    action: z.literal("full_ingredients"),
    qty: z.number().int().min(1).max(999).optional(),
  }),
  z.object({ action: z.literal("preset_full") }),
  z.object({ action: z.literal("finish_cooking") }),
  z.object({ action: z.literal("refill_staff") }),
  z.object({
    action: z.literal("save_packs"),
    packs: z.array(packSchema).min(1).max(12),
  }),
  z.object({
    action: z.literal("approve_order"),
    code: z.string().min(4).max(20),
  }),
  z.object({
    action: z.literal("cancel_order"),
    code: z.string().min(4).max(20),
  }),
]);

function expForTargetLevel(targetLevel: number): { exp: number; level: number } {
  const maxLv = levelForExp(5_000_000);
  const clamped = Math.max(1, Math.min(maxLv, Math.floor(targetLevel)));
  if (clamped <= 1) return { exp: 0, level: 1 };
  let lo = 0;
  let hi = 5_000_000;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (levelForExp(mid) >= clamped) hi = mid;
    else lo = mid + 1;
  }
  return { exp: lo, level: levelForExp(lo) };
}

function allIngredientsRecord(qty: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of Object.keys(INGREDIENTS)) {
    out[id] = qty;
  }
  return out;
}

async function requireAdminGameUser() {
  const user = await requireGameUser();
  if (user.role !== "ADMIN") {
    throw new GameError("Chỉ tài khoản Admin mới có quyền thao tác chức năng này", 403);
  }
  return user;
}

/** Admin lấy toàn bộ gói nạp (gồm gói ẩn) và 30 đơn nạp gần nhất */
export async function GET() {
  await connection();
  return handle(async () => {
    await requireAdminGameUser();
    const [packs, orders] = await Promise.all([getGemPacks(), listGemOrders({ limit: 30 })]);
    return Response.json({ packs, orders }, { headers: { "Cache-Control": "private, no-store" } });
  });
}

/** Admin chỉnh tiền, full tài nguyên test, chỉnh gói nạp và duyệt đơn nạp */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireAdminGameUser();
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) {
      throw new GameError(parsed.error.issues[0]?.message || "Dữ liệu Admin không hợp lệ");
    }
    const body = parsed.data;

    if (body.action === "save_packs") {
      const packs = await saveGemPacks(body.packs);
      return Response.json({ packs, message: "Đã lưu bảng giá nạp Kim Cương" });
    }

    if (body.action === "approve_order") {
      const res = await recordGameGemPayment(body.code, {
        amount: 0,
        forceApprove: true,
        note: `Admin ${user.email} duyệt thủ công`,
      });
      if (!res.order) throw new GameError("Không tìm thấy mã đơn này", 404);
      const [orders, live] = await Promise.all([
        listGemOrders({ limit: 30 }),
        res.order.userId === user.id ? withRestaurant(user.id, (tx, r) => liveState(tx, r.id)) : Promise.resolve(null),
      ]);
      return Response.json({
        orders,
        live,
        message: `Đã duyệt đơn ${res.order.code} (+${res.order.gems} 💎)`,
      });
    }

    if (body.action === "cancel_order") {
      const order = await cancelGameGemOrder(body.code, `Admin ${user.email} hủy`);
      if (!order) throw new GameError("Không tìm thấy mã đơn này", 404);
      const orders = await listGemOrders({ limit: 30 });
      return Response.json({ orders, message: `Đã hủy đơn ${order.code}` });
    }

    const result = await withRestaurant(user.id, async (tx, r) => {
      if (body.action === "set_resources") {
        const data: Record<string, unknown> = {};
        if (typeof body.coins === "number") data.coins = body.coins;
        if (typeof body.gems === "number") data.gems = body.gems;
        if (typeof body.popularity === "number") data.popularity = body.popularity;
        if (typeof body.level === "number") {
          const lv = expForTargetLevel(body.level);
          data.exp = lv.exp;
          data.level = lv.level;
        }
        if (typeof body.gridSize === "number" && body.gridSize >= r.gridSize) {
          data.gridSize = body.gridSize;
          if (body.gridSize > r.gridSize) {
            data.layout = json(growLayout(parseLayout(r.layout), body.gridSize));
          }
        }
        if (typeof body.floors === "number") {
          data.floors = body.floors;
          if (body.floors >= 2) {
            const inv = parseInventory(r.inventory);
            const lay1 = parseLayout(r.layout);
            const lay2 = parseLayout(r.layoutFloor2);
            const hasStair = [...lay1, ...lay2, ...inv].some((i) => i.itemId === "stair_wood");
            if (!hasStair) {
              data.inventory = json([...inv, { uid: `st_${Date.now().toString(36)}`, itemId: "stair_wood" }]);
            }
          }
        }
        await tx.gameRestaurant.update({ where: { id: r.id }, data });
        return { live: await liveState(tx, r.id), message: "Đã cập nhật thông số quán (Admin)" };
      }

      if (body.action === "add_currency") {
        const nextCoins = Math.max(0, r.coins + (body.coins ?? 0));
        const nextGems = Math.max(0, (r.gems ?? 0) + (body.gems ?? 0));
        await tx.gameRestaurant.update({
          where: { id: r.id },
          data: { coins: nextCoins, gems: nextGems },
        });
        return { live: await liveState(tx, r.id), message: "Đã cộng tài nguyên (Admin)" };
      }

      if (body.action === "full_ingredients") {
        const qty = body.qty ?? 99;
        await tx.gameRestaurant.update({
          where: { id: r.id },
          data: { ingredients: json(allIngredientsRecord(qty)) },
        });
        return { live: await liveState(tx, r.id), message: `Đã nạp ${qty} cho toàn bộ 52 nguyên liệu` };
      }

      if (body.action === "finish_cooking") {
        const slots = await tx.gameCookSlot.findMany({ where: { restaurantId: r.id } });
        const cookingIds = slots.filter((s) => !isPile(s) && s.status === "COOKING").map((s) => s.id);
        if (cookingIds.length > 0) {
          await tx.gameCookSlot.updateMany({
            where: { id: { in: cookingIds } },
            data: { finishAt: new Date(Date.now() - 1000) },
          });
        }
        return { live: await liveState(tx, r.id), message: `Đã làm chín ngay ${cookingIds.length} bếp` };
      }

      if (body.action === "refill_staff") {
        await tx.gameStaff.updateMany({
          where: { restaurantId: r.id },
          data: { energy: 100, status: "WORKING" },
        });
        return { live: await liveState(tx, r.id), message: "Đã hồi 100% thể lực toàn bộ nhân viên" };
      }

      // preset_full: Full toan bo tai nguyen de Admin test moi tinh nang
      const lv = expForTargetLevel(Math.max(r.level, 15));
      const inv = parseInventory(r.inventory);
      const lay1 = parseLayout(r.layout);
      const lay2 = parseLayout(r.layoutFloor2);
      const hasStair = [...lay1, ...lay2, ...inv].some((i) => i.itemId === "stair_wood");
      const nextInv = hasStair ? inv : [...inv, { uid: `st_${Date.now().toString(36)}`, itemId: "stair_wood" }];

      await tx.gameRestaurant.update({
        where: { id: r.id },
        data: {
          coins: Math.max(r.coins, 999_999),
          gems: Math.max(r.gems ?? 0, 9_999),
          exp: Math.max(r.exp, lv.exp),
          level: Math.max(r.level, lv.level),
          popularity: 100,
          gridSize: 16,
          floors: 2,
          layout: json(r.gridSize < 16 ? growLayout(lay1, 16) : lay1),
          inventory: json(nextInv),
          ingredients: json(allIngredientsRecord(99)),
        },
      });
      await tx.gameStaff.updateMany({
        where: { restaurantId: r.id },
        data: { energy: 100, status: "WORKING" },
      });
      const slots = await tx.gameCookSlot.findMany({ where: { restaurantId: r.id } });
      const cookingIds = slots.filter((s) => !isPile(s) && s.status === "COOKING").map((s) => s.id);
      if (cookingIds.length > 0) {
        await tx.gameCookSlot.updateMany({
          where: { id: { in: cookingIds } },
          data: { finishAt: new Date(Date.now() - 1000) },
        });
      }
      return {
        live: await liveState(tx, r.id),
        message: "Đã bật Full tài nguyên test (999.999 vàng, 9.999 💎, 99×52 nguyên liệu, sàn 16×16, Tầng 2)",
      };
    });

    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  });
}
