import { z } from "zod";
import { FLOOR2_UNLOCK, normalizeExterior, parseFloorTiles } from "@/game/data/exterior";
import { FURNITURE } from "@/game/data/furniture";
import { MAX_PRESETS, nextExpansion } from "@/game/data/levels";
import type { ExteriorState, InventoryItem, PlacedItem } from "@/game/data/types";
import { validateFloor2Layout, validateLayout } from "@/game/engine/pathfinding";
import { applyPreset, decorScore, exteriorCost, floorTilesCost, growLayout, isPile, isUnlockedRecipe, layoutCost, menuLimit, newUid, storeAll } from "@/game/engine/rules";
import { friendCount, recordEvents } from "@/game/server/quests";
import { GameError, handle, json, limit, liveState, parseInventory, parseLayout, parsePresets, readJson, requireGameUser, withRestaurant } from "@/game/server/restaurant";

const item = z.object({
  uid: z.string().min(3).max(40),
  itemId: z.string().min(1).max(40),
  gx: z.number().int().min(0).max(31),
  gy: z.number().int().min(0).max(31),
  rot: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});

const exteriorSchema = z.object({
  roofId: z.string().min(1).max(40),
  wallId: z.string().min(1).max(40),
  signId: z.string().min(1).max(40),
  doorId: z.string().min(1).max(40),
  awningId: z.string().min(1).max(40),
  lightId: z.string().min(1).max(40),
  owned: z.array(z.string().max(60)).max(250).optional(),
});

const schema = z.object({
  action: z.enum(["store_all", "save_preset", "apply_preset", "delete_preset", "expand", "save_exterior", "unlock_floor2"]).optional(),
  currency: z.enum(["coins", "gems"]).optional(),
  slot: z.number().int().min(0).max(MAX_PRESETS - 1).optional(),
  presetName: z.string().max(40).optional(),
  layout: z.array(item).max(300).optional(),
  layoutFloor2: z.array(item).max(300).optional(),
  inventory: z.array(z.object({ uid: z.string().min(3).max(40), itemId: z.string().min(1).max(40) })).max(300).optional(),
  wallTheme: z.string().max(40).optional(),
  floorTheme: z.string().max(40).optional(),
  floorTiles: z.record(z.string().max(8), z.string().max(40)).optional(),
  floorTilesFloor2: z.record(z.string().max(8), z.string().max(40)).optional(),
  exterior: exteriorSchema.optional(),
  menuIds: z.array(z.string().max(40)).max(12).optional(),
  name: z.string().max(80).optional(),
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`layout:${user.id}`, 25);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const body = parsed.data;
    const out = await withRestaurant(user.id, async (tx, r) => {
      const prevLayout1 = parseLayout(r.layout);
      const prevLayout2 = parseLayout(r.layoutFloor2);
      const prevInv = parseInventory(r.inventory);
      const prevTiles1 = parseFloorTiles(r.floorTiles, r.gridSize);
      const prevTiles2 = parseFloorTiles(r.floorTilesFloor2, r.gridSize);
      const prevExt = normalizeExterior(r.exterior);
      const floors = Math.max(1, Math.min(2, r.floors || 1));

      const slots = await tx.gameCookSlot.findMany({ where: { restaurantId: r.id } });
      const busyStoves = new Set(slots.filter((s) => !isPile(s)).map((s) => s.stoveUid));
      const presets = parsePresets(r.layoutPresets);

      if (body.action === "unlock_floor2") {
        if (floors >= 2) throw new GameError("Quán đã mở Tầng 2 rồi");
        if (r.level < FLOOR2_UNLOCK.minLevel) throw new GameError(`Cần đạt cấp ${FLOOR2_UNLOCK.minLevel} để mở Tầng 2`);
        if (r.coins < FLOOR2_UNLOCK.coins) throw new GameError(`Không đủ vàng: cần ${FLOOR2_UNLOCK.coins}, đang có ${r.coins}`);
        const hasStair = [...prevLayout1, ...prevLayout2, ...prevInv].some((i) => i.itemId === "stair_wood");
        const nextInv = hasStair ? prevInv : [...prevInv, { uid: newUid("st"), itemId: "stair_wood" }];
        await tx.gameRestaurant.update({
          where: { id: r.id },
          data: {
            floors: 2,
            coins: { decrement: FLOOR2_UNLOCK.coins },
            inventory: json(nextInv),
            decorScore: decorScore(prevLayout1, prevLayout2, prevExt),
          },
        });
        await recordEvents(tx, r.id, { tut: "place" });
        return liveState(tx, r.id);
      }

      if (body.action === "save_exterior") {
        if (!body.exterior) throw new GameError("Thiếu thông tin mặt tiền");
        const nextExt: ExteriorState = normalizeExterior({ ...body.exterior, owned: prevExt.owned });
        const extCost = exteriorCost(prevExt, nextExt, r.level);
        if (!extCost.ok) throw new GameError(extCost.errors[0]);
        if (r.coins < extCost.cost) throw new GameError(`Không đủ vàng: cần ${extCost.cost}, đang có ${r.coins}`);
        const savedExt: ExteriorState = { ...nextExt, owned: extCost.nextOwned };
        await tx.gameRestaurant.update({
          where: { id: r.id },
          data: {
            coins: { decrement: extCost.cost },
            exterior: json(savedExt),
            decorScore: decorScore(prevLayout1, prevLayout2, savedExt),
          },
        });
        if (extCost.bought.length) await recordEvents(tx, r.id, { tut: "place" });
        else await recordEvents(tx, r.id, {});
        return liveState(tx, r.id);
      }

      if (body.action === "expand") {
        const next = nextExpansion(r.gridSize);
        if (!next) throw new GameError("Sàn đã rộng tối đa");
        const currency = body.currency ?? "coins";
        if (currency === "gems") {
          if ((r.gems ?? 0) < next.gems) {
            throw new GameError(`Không đủ Kim Cương: cần ${next.gems} 💎, đang có ${r.gems ?? 0} 💎`);
          }
          await tx.gameRestaurant.update({
            where: { id: r.id },
            data: {
              gridSize: next.size,
              layout: json(growLayout(prevLayout1, next.size)),
              gems: { decrement: next.gems },
            },
          });
        } else {
          if (r.level < next.earlyLevel) {
            throw new GameError(`Cần đạt cấp ${next.earlyLevel} để mở rộng sàn ${next.size}×${next.size} bằng vàng (hoặc mở ngay bằng ${next.gems} 💎)`);
          }
          if (r.coins < next.coins) {
            throw new GameError(`Không đủ vàng: cần ${next.coins}, đang có ${r.coins}`);
          }
          await tx.gameRestaurant.update({
            where: { id: r.id },
            data: {
              gridSize: next.size,
              layout: json(growLayout(prevLayout1, next.size)),
              coins: { decrement: next.coins },
            },
          });
        }
        return { ...(await liveState(tx, r.id)), expanded: next.size };
      }

      if (body.action === "save_preset" || body.action === "delete_preset") {
        const slot = body.slot ?? 0;
        const list = [...presets];
        if (body.action === "delete_preset") list.splice(slot, 1);
        else {
          const name = (body.presetName ?? "").replace(/\s+/g, " ").trim().slice(0, 24) || `Bố cục ${slot + 1}`;
          list[Math.min(slot, list.length)] = { name, layout: prevLayout1, wallTheme: r.wallTheme, floorTheme: r.floorTheme };
        }
        await tx.gameRestaurant.update({ where: { id: r.id }, data: { layoutPresets: json(list.slice(0, MAX_PRESETS)) } });
        return liveState(tx, r.id);
      }

      let nextLayout1: PlacedItem[];
      let nextLayout2: PlacedItem[] = floors >= 2 ? (body.layoutFloor2 ?? prevLayout2) : prevLayout2;
      let nextInv: InventoryItem[];
      let nextWall = body.wallTheme ?? r.wallTheme;
      let nextFloor = body.floorTheme ?? r.floorTheme;

      if (body.action === "store_all") {
        const stored = storeAll({ layout: [...prevLayout1, ...prevLayout2], inventory: prevInv }, busyStoves);
        nextLayout1 = stored.layout.filter((i) => FURNITURE[i.itemId]?.kind === "door" || busyStoves.has(i.uid));
        nextLayout2 = [];
        nextInv = stored.inventory;
      } else if (body.action === "apply_preset") {
        const p = presets[body.slot ?? 0];
        if (!p) throw new GameError("Chưa có mẫu bố cục ở ô này");
        const applied = applyPreset({ layout: [...prevLayout1, ...prevLayout2], inventory: prevInv }, p.layout, r.gridSize);
        nextLayout1 = applied.layout;
        nextLayout2 = [];
        nextInv = applied.inventory;
        nextWall = p.wallTheme;
        nextFloor = p.floorTheme;
      } else {
        nextLayout1 = body.layout ?? prevLayout1;
        nextInv = body.inventory ?? prevInv;
      }

      const nextTiles1 = body.floorTiles ? parseFloorTiles(body.floorTiles, r.gridSize) : prevTiles1;
      const nextTiles2 = floors >= 2 && body.floorTilesFloor2 ? parseFloorTiles(body.floorTilesFloor2, r.gridSize) : prevTiles2;
      const nextExt = body.exterior ? normalizeExterior({ ...body.exterior, owned: prevExt.owned }) : prevExt;

      const cost = layoutCost(
        { layout: [...prevLayout1, ...prevLayout2], inventory: prevInv, wallTheme: r.wallTheme, floorTheme: r.floorTheme },
        { layout: [...nextLayout1, ...nextLayout2], inventory: nextInv, wallTheme: nextWall, floorTheme: nextFloor },
        r.level,
      );
      if (!cost.ok) throw new GameError(cost.errors[0]);

      const tCost1 = floorTilesCost(prevTiles1, nextTiles1, r.level, r.gridSize);
      if (!tCost1.ok) throw new GameError(tCost1.errors[0]);
      const tCost2 = floors >= 2 ? floorTilesCost(prevTiles2, nextTiles2, r.level, r.gridSize) : { ok: true, errors: [], cost: 0 };
      if (!tCost2.ok) throw new GameError(tCost2.errors[0]);
      const extCost = exteriorCost(prevExt, nextExt, r.level);
      if (!extCost.ok) throw new GameError(extCost.errors[0]);

      const layoutChanged = body.layout || body.layoutFloor2 || body.floorTiles || body.floorTilesFloor2 || body.action;
      if (layoutChanged) {
        if (body.action !== "store_all") {
          const check1 = validateLayout(r.gridSize, nextLayout1, nextTiles1);
          if (!check1.ok) throw new GameError(check1.errors[0]);
          if (floors >= 2) {
            const check2 = validateFloor2Layout(r.gridSize, nextLayout2);
            if (!check2.ok) throw new GameError(check2.errors[0]);
          }
        }
        const stoves = new Set(nextLayout1.filter((i) => FURNITURE[i.itemId]?.kind === "stove").map((i) => i.uid));
        if ([...busyStoves].some((uid) => !stoves.has(uid))) throw new GameError("Có bếp đang nấu: đợi món chín rồi mới cất hoặc bán bếp đó");
      }

      let menuIds = r.menuIds;
      if (body.menuIds) {
        menuIds = [...new Set(body.menuIds)];
        if (menuIds.some((id) => !isUnlockedRecipe(id, r.level))) throw new GameError("Có món chưa mở khoá");
        if (menuIds.length > menuLimit(r.level)) throw new GameError(`Thực đơn cấp ${r.level} có tối đa ${menuLimit(r.level)} món`);
      }
      let name = r.name;
      if (body.name !== undefined) {
        name = body.name.replace(/\s+/g, " ").trim();
        if (name.length < 2 || name.length > 40) throw new GameError("Tên quán dài 2–40 ký tự");
      }

      const totalDelta = cost.delta - tCost1.cost - tCost2.cost - extCost.cost;
      if (r.coins + totalDelta < 0) throw new GameError(`Không đủ vàng: cần ${-totalDelta}, đang có ${r.coins}`);
      if ((r.gems ?? 0) + cost.deltaGems < 0) throw new GameError(`Không đủ Kim Cương: cần ${-cost.deltaGems}, đang có ${r.gems ?? 0}`);
      const savedExt: ExteriorState = { ...nextExt, owned: extCost.nextOwned };

      await tx.gameRestaurant.update({
        where: { id: r.id },
        data: {
          coins: { increment: totalDelta },
          ...(cost.deltaGems ? { gems: { increment: cost.deltaGems } } : {}),
          layout: json(nextLayout1),
          layoutFloor2: json(nextLayout2),
          inventory: json(nextInv),
          wallTheme: nextWall,
          floorTheme: nextFloor,
          floorTiles: json(nextTiles1),
          floorTilesFloor2: json(nextTiles2),
          exterior: json(savedExt),
          menuIds,
          name,
          decorScore: decorScore(nextLayout1, nextLayout2, savedExt),
        },
      });
      const placed = new Set([...nextLayout1, ...nextLayout2].map((i) => i.uid));
      if (cost.bought.some((uid) => placed.has(uid)) || extCost.bought.length) await recordEvents(tx, r.id, { tut: "place" });
      else await recordEvents(tx, r.id, {});
      return { ...(await liveState(tx, r.id)), cost: { buy: cost.buy + tCost1.cost + tCost2.cost + extCost.cost, refund: cost.refund, themes: cost.themes } };
    });
    return Response.json({ ...out, now: Date.now() });
  });
}
