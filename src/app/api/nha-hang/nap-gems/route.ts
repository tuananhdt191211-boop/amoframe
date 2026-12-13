import { connection } from "next/server";
import { z } from "zod";
import {
  buildOrderQr,
  createGemOrder,
  getGemOrder,
  getGemPacks,
  getPaymentBankInfo,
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

const createSchema = z.object({
  packId: z.string().min(1).max(40),
});

/** Lấy bảng gói nạp, lịch sử đơn nạp của mình, hoặc kiểm tra trạng thái 1 mã đơn (?code=WDG...) */
export async function GET(req: Request) {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`nap-gems-get:${user.id}`, 90);

    const url = new URL(req.url);
    const code = url.searchParams.get("code")?.trim().toUpperCase();

    if (code) {
      const order = await getGemOrder(code);
      if (!order || (order.userId !== user.id && user.role !== "ADMIN")) {
        throw new GameError("Không tìm thấy đơn nạp", 404);
      }
      const live =
        order.status === "PAID"
          ? await withRestaurant(user.id, (tx, r) => liveState(tx, r.id))
          : null;
      return Response.json({ order, live }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const [allPacks, orders, payInfo] = await Promise.all([
      getGemPacks(),
      listGemOrders({ userId: user.id, limit: 12 }),
      getPaymentBankInfo(),
    ]);

    return Response.json(
      {
        packs: allPacks.filter((p) => p.enabled),
        orders,
        bank: payInfo.bank,
        zaloUrl: payInfo.zaloUrl,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}

/** Tạo đơn nạp Kim Cương mới kèm mã VietQR */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`nap-gems-post:${user.id}`, 20);

    const parsed = createSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Gói nạp không hợp lệ");

    const packs = await getGemPacks();
    const pack = packs.find((p) => p.id === parsed.data.packId && p.enabled);
    if (!pack) throw new GameError("Gói nạp này không tồn tại hoặc đang tạm khóa");

    const restaurant = await withRestaurant(user.id, async (_tx, r) => ({ id: r.id, name: r.name }));
    const order = await createGemOrder({
      userId: user.id,
      userName: user.name || user.email.split("@")[0],
      userEmail: user.email,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      pack,
    });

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
