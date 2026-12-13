import { connection } from "next/server";
import { handle, limit, requireGameUser, settle, stateFor, withRestaurant } from "@/game/server/restaurant";

/** Trạng thái quán của mình (tự tạo quán lần đầu, tính mẻ chín và thu nhập lúc vắng mặt) */
export async function GET() {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`state:${user.id}`, 60);
    const now = new Date();
    const { r, offline } = await withRestaurant(user.id, (tx, r) => settle(tx, r, now));
    return Response.json({ ...(await stateFor(r, now, offline)), isAdmin: user.role === "ADMIN" }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
