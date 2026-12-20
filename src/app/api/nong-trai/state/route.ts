import { connection } from "next/server";
import { farmView, ownerName, withFarm } from "@/game/server/farm";
import { handle, limit, requireGameUser } from "@/game/server/restaurant";

/** Nông trại của chính mình (tạo khi mở lần đầu, kèm một con gà) */
export async function GET() {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`farm-state:${user.id}`, 60);
    const name = await ownerName(user.id);
    return Response.json(await withFarm(user.id, async (_tx, r, f) => farmView(r, name, f, user.id)), { headers: { "Cache-Control": "private, no-store" } });
  });
}
