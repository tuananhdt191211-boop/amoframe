import { z } from "zod";
import { DISH_FEED_ENERGY, DRINKS } from "@/game/data/drinks";
import { STAFF_HIRE_COST, levelDef } from "@/game/data/levels";
import { pileUid } from "@/game/engine/rules";
import { db } from "@/lib/db";
import { recordEvents } from "@/game/server/quests";
import {
  EYE_STYLES,
  GameError,
  HAIR_STYLES,
  HATS,
  ROLES,
  SHIRTS,
  defaultOutfit,
  handle,
  json,
  limit,
  liveState,
  parseOutfit,
  randomStaffName,
  readJson,
  requireGameUser,
  roleOf,
  shortName,
  withRestaurant,
} from "@/game/server/restaurant";

const id = z.string().min(1).max(40);
const role = z.enum(ROLES as [string, ...string[]]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const outfit = z.object({
  hat: z.enum(HATS as [string, ...string[]]),
  shirt: z.enum(SHIRTS as [string, ...string[]]),
  color,
  hairStyle: z.enum(HAIR_STYLES as [string, ...string[]]).optional(),
  hairColor: color.optional(),
  eyeStyle: z.enum(EYE_STYLES as [string, ...string[]]).optional(),
  apronColor: color.optional(),
  skinTone: color.optional(),
  customOutfitId: z.string().regex(/^[a-z0-9_-]{2,40}$/).optional(),
});
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("toggle_rest"), staffId: id }),
  z.object({ action: z.literal("feed"), staffId: id, drinkId: id.optional(), recipeId: id.optional() }),
  z.object({ action: z.literal("fire"), staffId: id }),
  z.object({ action: z.literal("hire"), role, friendUserId: id.optional() }),
  z.object({ action: z.literal("set_role"), staffId: id, role }),
  z.object({ action: z.literal("set_outfit"), staffId: id, outfit }),
  z.object({ action: z.literal("customize"), staffId: id, name: z.string().max(40), outfit }),
  z.object({ action: z.literal("claim_hire_earnings") }),
]);

/**
 * Nhân viên: thuê (4 vai, kể cả nhân vật của một người bạn đã kết bạn), đổi vai, tuỳ chỉnh diện mạo chibi và tên,
 * cho nghỉ / làm lại, cho uống (đồ uống mua bằng vàng) hoặc ăn một suất trên quầy để hồi năng lượng,
 * cho nghỉ việc, nhận lương đi làm thuê ở quán bạn.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`staff:${user.id}`, 40);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const body = parsed.data;
    const out = await withRestaurant(user.id, async (tx, r) => {
      if (body.action === "claim_hire_earnings") {
        if (r.hireEarnings <= 0) throw new GameError("Chưa có lương để nhận");
        await tx.gameRestaurant.update({ where: { id: r.id }, data: { coins: { increment: r.hireEarnings }, hireEarnings: 0 } });
        return { ...(await liveState(tx, r.id)), claimed: r.hireEarnings };
      }
      if (body.action === "hire") {
        const count = await tx.gameStaff.count({ where: { restaurantId: r.id } });
        const max = levelDef(r.level).maxStaff;
        if (count >= max) throw new GameError(`Cấp ${r.level} thuê tối đa ${max} người`);
        const newRole = roleOf(body.role);
        const price = STAFF_HIRE_COST[newRole];
        if (r.coins < price) throw new GameError(`Cần ${price} vàng để thuê`);
        let name = randomStaffName();
        let friendUserId: string | null = null;
        if (body.friendUserId) {
          const link = await tx.gameFriend.findUnique({
            where: { userId_friendId: { userId: user.id, friendId: body.friendUserId } },
            select: { status: true },
          });
          if (link?.status !== "ACCEPTED") throw new GameError("Chỉ thuê được bạn bè đã kết bạn");
          const friend = await db.user.findUnique({ where: { id: body.friendUserId }, select: { name: true, blockedAt: true } });
          if (!friend || friend.blockedAt) throw new GameError("Không tìm thấy người chơi này");
          if (await tx.gameStaff.findFirst({ where: { restaurantId: r.id, friendUserId: body.friendUserId } })) throw new GameError("Bạn này đang làm ở quán rồi");
          name = shortName(friend.name);
          friendUserId = body.friendUserId;
        }
        await tx.gameRestaurant.update({ where: { id: r.id }, data: { coins: { decrement: price } } });
        await tx.gameStaff.create({ data: { restaurantId: r.id, role: newRole, name, friendUserId, outfit: json(defaultOutfit(newRole)) } });
        return liveState(tx, r.id);
      }
      const s = await tx.gameStaff.findFirst({ where: { id: body.staffId, restaurantId: r.id } });
      if (!s) throw new GameError("Không tìm thấy nhân viên");
      switch (body.action) {
        case "feed": {
          if (s.energy >= 100) throw new GameError(`${s.name} đang đầy năng lượng`);
          let gain = 0;
          if (body.drinkId) {
            const d = DRINKS[body.drinkId];
            if (!d) throw new GameError("Đồ uống không tồn tại");
            if (r.coins < d.price) throw new GameError(`Cần ${d.price} vàng`);
            await tx.gameRestaurant.update({ where: { id: r.id }, data: { coins: { decrement: d.price } } });
            gain = d.energy;
          } else if (body.recipeId) {
            const pile = await tx.gameCookSlot.findUnique({ where: { restaurantId_stoveUid: { restaurantId: r.id, stoveUid: pileUid(body.recipeId) } } });
            if (!pile || pile.servingsLeft <= 0) throw new GameError("Món này trên quầy đã hết");
            if (pile.servingsLeft <= 1) await tx.gameCookSlot.delete({ where: { id: pile.id } });
            else await tx.gameCookSlot.update({ where: { id: pile.id }, data: { servingsLeft: pile.servingsLeft - 1 } });
            gain = DISH_FEED_ENERGY;
          } else throw new GameError("Chọn đồ uống hoặc một món trên quầy");
          await tx.gameStaff.update({ where: { id: s.id }, data: { energy: Math.min(100, s.energy + gain), status: "WORKING" } });
          await recordEvents(tx, r.id, { tut: "rest" });
          break;
        }
        case "fire":
          if ((await tx.gameStaff.count({ where: { restaurantId: r.id } })) <= 1) throw new GameError("Quán cần ít nhất một người");
          await tx.gameStaff.delete({ where: { id: s.id } });
          break;
        case "set_role": {
          const next = roleOf(body.role);
          const old = parseOutfit(s.outfit, roleOf(s.role));
          // Giữ tóc, mắt, da khi đổi vai; mũ và áo theo đồng phục vai mới
          await tx.gameStaff.update({ where: { id: s.id }, data: { role: next, outfit: json({ ...old, ...defaultOutfit(next, old.color) }) } });
          break;
        }
        case "set_outfit":
          await tx.gameStaff.update({ where: { id: s.id }, data: { outfit: json(parseOutfit(body.outfit, roleOf(s.role))) } });
          break;
        case "customize": {
          const name = body.name.replace(/\s+/g, " ").trim();
          if (name.length < 1 || name.length > 20) throw new GameError("Tên nhân viên dài 1–20 ký tự");
          // Nhân vật của bạn bè giữ tên thật của họ
          await tx.gameStaff.update({ where: { id: s.id }, data: { ...(s.friendUserId ? {} : { name }), outfit: json(parseOutfit(body.outfit, roleOf(s.role))) } });
          break;
        }
        case "toggle_rest": {
          // Nghỉ → làm: cộng phần năng lượng đã hồi trong lúc nghỉ (1 điểm / 18 giây)
          const gain = s.status === "RESTING" ? Math.floor((Date.now() - s.updatedAt.getTime()) / 18_000) : 0;
          await tx.gameStaff.update({
            where: { id: s.id },
            data: { status: s.status === "RESTING" ? "WORKING" : "RESTING", energy: Math.min(100, s.energy + gain) },
          });
          if (s.status !== "RESTING") await recordEvents(tx, r.id, { tut: "rest" });
        }
      }
      return liveState(tx, r.id);
    });
    return Response.json({ ...out, now: Date.now() });
  });
}
