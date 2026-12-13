import { connection } from "next/server";
import { z } from "zod";
import { vnDayKey, vnWeekKey } from "@/game/engine/rules";
import {
  VIP_TIERS,
  WEEKLY_MILESTONES,
  buildOrderQr,
  claimVipDailyReward,
  claimWeeklyMilestone,
  createGemOrder,
  currentWeekEndsAt,
  getGemOrder,
  getGemPacks,
  getPaymentBankInfo,
  getUserPerks,
  getWeeklyTheme,
  listGemOrders,
} from "@/game/server/gem-topup";
import {
  GameError,
  handle,
  limit,
  liveState,
  readJson,
  requireGameUser,
  withRestaurant,
} from "@/game/server/restaurant";

const postSchema = z.union([
  z.object({
    action: z.literal("claim_vip_daily"),
  }),
  z.object({
    action: z.literal("claim_weekly_milestone"),
    targetVnd: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("create_order").optional(),
    packId: z.string().min(1).max(40),
  }),
]);

/** Lấy bảng gói nạp, ưu đãi tuần, trạng thái VIP, lịch sử đơn hoặc kiểm tra 1 mã đơn (?code=WDG...) */
export async function GET(req: Request) {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`nap-gems-get:${user.id}`, 100);

    const url = new URL(req.url);
    const code = url.searchParams.get("code")?.trim().toUpperCase();

    if (code) {
      const order = await getGemOrder(code);
      if (!order || (order.userId !== user.id && user.role !== "ADMIN")) {
        throw new GameError("Không tìm thấy đơn nạp", 404);
      }
      const [live, perks] = await Promise.all([
        order.status === "PAID" ? withRestaurant(user.id, (tx, r) => liveState(tx, r.id)) : Promise.resolve(null),
        getUserPerks(user.id),
      ]);
      return Response.json({ order, live, perks }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const now = new Date();
    const [allPacks, orders, payInfo, perks] = await Promise.all([
      getGemPacks(),
      listGemOrders({ userId: user.id, limit: 12 }),
      getPaymentBankInfo(),
      getUserPerks(user.id),
    ]);

    return Response.json(
      {
        packs: allPacks.filter((p) => p.enabled),
        orders,
        bank: payInfo.bank,
        zaloUrl: payInfo.zaloUrl,
        perks,
        weeklyTheme: getWeeklyTheme(now),
        milestones: WEEKLY_MILESTONES,
        vipTiers: VIP_TIERS,
        weekKey: vnWeekKey(now),
        todayKey: vnDayKey(now),
        weekEndsAt: currentWeekEndsAt(now),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}

/** Tạo đơn nạp mới, nhận quà VIP hằng ngày, hoặc nhận mốc tích lũy nạp tuần */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`nap-gems-post:${user.id}`, 30);

    const parsed = postSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Yêu cầu không hợp lệ");
    const body = parsed.data;

    if (body.action === "claim_vip_daily") {
      const restaurant = await withRestaurant(user.id, async (_tx, r) => ({ id: r.id }));
      try {
        const res = await claimVipDailyReward(user.id, restaurant.id);
        const live = await withRestaurant(user.id, (tx, r) => liveState(tx, r.id));
        return Response.json({
          live,
          perks: res.perks,
          message: `Đã nhận quà VIP hôm nay: +${res.totalGems} 💎 và +${res.totalCoins.toLocaleString("vi-VN")} vàng!`,
        });
      } catch (e) {
        throw new GameError(e instanceof Error ? e.message : "Không thể nhận quà VIP");
      }
    }

    if (body.action === "claim_weekly_milestone") {
      const restaurant = await withRestaurant(user.id, async (_tx, r) => ({ id: r.id }));
      try {
        const res = await claimWeeklyMilestone(user.id, restaurant.id, body.targetVnd);
        const live = await withRestaurant(user.id, (tx, r) => liveState(tx, r.id));
        const extraIng = res.milestone.rareIngQty > 0 ? ` + ${res.milestone.rareIngQty} nguyên liệu hiếm` : "";
        return Response.json({
          live,
          perks: res.perks,
          message: `Đã nhận thưởng mốc tuần ${res.milestone.label}: +${res.milestone.gems} 💎, +${res.milestone.coins.toLocaleString("vi-VN")} vàng${extraIng}!`,
        });
      } catch (e) {
        throw new GameError(e instanceof Error ? e.message : "Không thể nhận thưởng mốc tuần");
      }
    }

    const packs = await getGemPacks();
    const pack = packs.find((p) => p.id === body.packId && p.enabled);
    if (!pack) throw new GameError("Gói nạp này không tồn tại hoặc đang tạm khóa");

    const restaurant = await withRestaurant(user.id, async (_tx, r) => ({ id: r.id, name: r.name }));
    let order;
    try {
      order = await createGemOrder({
        userId: user.id,
        userName: user.name || user.email.split("@")[0],
        userEmail: user.email,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        pack,
      });
    } catch (e) {
      throw new GameError(e instanceof Error ? e.message : "Không thể tạo đơn nạp");
    }

    const qr = await buildOrderQr(order.code, order.amount);
    return Response.json(
      {
        order,
        qrDataUrl: qr.qrDataUrl,
        bank: qr.bank,
        zaloUrl: qr.zaloUrl,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}
