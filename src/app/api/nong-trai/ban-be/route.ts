import { connection } from "next/server";
import { db } from "@/lib/db";
import { CROPS } from "@/game/data/farm";
import { activeEvents, parsePlots, stageOf, stealable } from "@/game/engine/farm-rules";
import { FISH } from "@/game/data/pond";
import { activePondEvents, fishStage, fishStealable, parseFish, parsePondEvents } from "@/game/engine/pond-rules";
import type { FarmFriend } from "@/game/data/farm-types";
import { handle, limit, requireGameUser, shortName } from "@/game/server/restaurant";

/** Bạn bè trong game (kết bạn ở Quán → Ra phố) và nông trại của họ có gì để hái / giúp */
export async function GET() {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`farm-friends:${user.id}`, 30);
    const ids = (await db.gameFriend.findMany({ where: { userId: user.id, status: "ACCEPTED" }, select: { friendId: true } })).map((f) => f.friendId);
    const rows = ids.length
      ? await db.gameRestaurant.findMany({
          where: { userId: { in: ids }, user: { blockedAt: null } },
          select: { userId: true, name: true, level: true, user: { select: { name: true } }, farm: { select: { plots: true, plotCount: true, hasDog: true, dogFedUntil: true, pondFish: true, pondEv: true, pondFedUntil: true } } },
        })
      : [];
    const now = Date.now();
    const friends: FarmFriend[] = rows.map((r) => {
      const plots = r.farm ? parsePlots(r.farm.plots, r.farm.plotCount) : [];
      let steal = 0;
      let help = 0;
      for (const p of plots) {
        if (!p.crop) continue;
        if (stageOf(p, now) === 4 && !p.by?.includes(user.id) && stealable(p, CROPS[p.crop], now) > 0) steal++;
        if (activeEvents(p, now).length) help++;
      }
      let fishSteal = 0;
      const ev = r.farm ? activePondEvents(parsePondEvents(r.farm.pondEv), now) : [];
      const fed = r.farm?.pondFedUntil?.getTime() ?? 0;
      for (const f of r.farm ? parseFish(r.farm.pondFish) : []) {
        if (fishStage(f, fed, now) === 3 && !f.by?.includes(user.id) && fishStealable(f, FISH[f.kind], ev.length) > 0) fishSteal++;
      }
      return {
        userId: r.userId,
        name: shortName(r.user.name),
        restaurantName: r.name,
        level: r.level,
        steal,
        help,
        fishSteal,
        fishHelp: ev.length,
        dog: !!r.farm?.hasDog && (r.farm.dogFedUntil?.getTime() ?? 0) > now,
      };
    });
    friends.sort((a, b) => b.steal + b.help + b.fishSteal + b.fishHelp - (a.steal + a.help + a.fishSteal + a.fishHelp) || b.level - a.level);
    return Response.json({ friends }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
