import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { FARM } from "@/game/data/farm";
import { FISH, POND, fishItemId } from "@/game/data/pond";
import { addBarn } from "@/game/engine/farm-rules";
import { activePondEvents, fishStage, fishStealable } from "@/game/engine/pond-rules";
import { helpsToday, isFriend, ownerName, parseFarm, pondView, saveFarm, withTwoFarms, type FarmLogEntry } from "@/game/server/farm";
import { GameError, handle, limit, progress, readJson, requireGameUser, shortName } from "@/game/server/restaurant";

const schema = z.object({
  action: z.enum(["steal", "help"]),
  /** rỗng = mọi con câu được */
  uids: z.array(z.string().min(1).max(40)).max(POND.maxCap),
});

async function hostOf(id: string, me: string) {
  if (id === me) throw new GameError("Đây là ao của bạn");
  const host = await db.gameRestaurant.findUnique({ where: { userId: id }, select: { id: true, user: { select: { blockedAt: true } } } });
  if (!host || host.user.blockedAt) throw new GameError("Không tìm thấy ao cá", 404);
  if (!(await isFriend(me, id))) throw new GameError("Chỉ ghé được ao của bạn bè", 403);
}

const left = (h: { host: number; total: number }) => Math.max(0, Math.min(FARM.helpsPerHost - h.host, FARM.helpsPerDay - h.total));

/** Xem ao cá của một người bạn */
export async function GET(_req: Request, ctx: RouteContext<"/api/nong-trai/tham/[id]/ao">) {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`pond-visit:get:${user.id}`, 60);
    const { id } = await ctx.params;
    await hostOf(id, user.id);
    const host = await db.gameRestaurant.findUniqueOrThrow({ where: { userId: id }, include: { farm: true, user: { select: { name: true } } } });
    if (!host.farm) throw new GameError("Bạn này chưa có ao cá", 404);
    const h = await helpsToday(db, user.id, id, new Date());
    return Response.json({ ...pondView(host, host.user.name, parseFarm(host.farm), user.id), helpsLeft: left(h) }, { headers: { "Cache-Control": "private, no-store" } });
  });
}

/**
 * Câu trộm (mỗi người một lần mỗi con, 1 phần, chủ giữ ít nhất 65%; chó no có thể bắt được và phạt)
 * hoặc giúp dọn ao (rêu, rác, nước đục), chung giới hạn lượt giúp mỗi ngày với nông trại.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/nong-trai/tham/[id]/ao">) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`pond-visit:${user.id}`, 40);
    const { id } = await ctx.params;
    await hostOf(id, user.id);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const body = parsed.data;
    const [myName, hostName] = await Promise.all([ownerName(user.id), ownerName(id)]);

    return Response.json(
      await withTwoFarms(user.id, id, async (tx, a, fa, b, fb) => {
        const [me, myFarm, host, hostFarm] = a.userId === user.id ? [a, fa, b, fb] : [b, fb, a, fa];
        const now = Date.now();
        const nowD = new Date(now);
        const fed = hostFarm.row.pondFedUntil?.getTime() ?? 0;
        const log = (e: Omit<FarmLogEntry, "t" | "who" | "name">) => hostFarm.log.unshift({ t: now, who: user.id, name: shortName(myName), ...e });
        let coins = 0;
        let exp = 0;
        let hostCoins = 0;
        const got: Record<string, number> = {};
        let caught = false;
        const h = await helpsToday(tx, user.id, id, nowD);
        const bad = activePondEvents(hostFarm.pondEv, now);

        if (body.action === "steal") {
          const want = new Set(body.uids);
          const fish = hostFarm.fish.filter(
            (f) => (!want.size || want.has(f.uid)) && fishStage(f, fed, now) === 3 && !f.by?.includes(user.id) && fishStealable(f, FISH[f.kind], bad.length) > 0,
          );
          if (!fish.length) throw new GameError("Không còn con nào để câu ở đây");
          const dog = hostFarm.row.hasDog && (hostFarm.row.dogFedUntil?.getTime() ?? 0) > now;
          if (dog && Math.random() < FARM.dogCatchPct) {
            caught = true;
            const fine = Math.min(FARM.dogFine, me.coins);
            coins -= fine;
            hostCoins += fine;
            hostFarm.stats.caught += 1;
            fish[0].by = [...(fish[0].by ?? []), user.id];
            log({ action: "fishcaught", qty: fine });
          } else {
            for (const f of fish) {
              f.stolen = (f.stolen ?? 0) + 1;
              f.by = [...(f.by ?? []), user.id];
              const item = fishItemId(f.kind);
              got[item] = (got[item] ?? 0) + 1;
              myFarm.barn = addBarn(myFarm.barn, item, 1);
              myFarm.stats.stolen += 1;
              exp += POND.stealExp;
              log({ action: "fish", item, qty: 1 });
            }
          }
          await tx.gameFarmVisit.upsert({
            where: { visitorId_hostId_dayKey: { visitorId: user.id, hostId: id, dayKey: h.day } },
            create: { visitorId: user.id, hostId: id, dayKey: h.day, steals: 1 },
            update: { steals: { increment: 1 } },
          });
        } else {
          let n = 0;
          let can = left(h);
          if (can <= 0) throw new GameError("Hôm nay bạn đã giúp đủ rồi, mai quay lại nhé");
          for (const e of bad) {
            if (can <= 0) break;
            e.done = true;
            can--;
            n++;
          }
          if (!n) throw new GameError("Ao này đang sạch, không cần giúp");
          coins += n * FARM.helpCoins;
          exp += n * FARM.helpExp;
          myFarm.stats.helped += n;
          log({ action: "fishhelp", qty: n });
          await tx.gameFarmVisit.upsert({
            where: { visitorId_hostId_dayKey: { visitorId: user.id, hostId: id, dayKey: h.day } },
            create: { visitorId: user.id, hostId: id, dayKey: h.day, helps: n },
            update: { helps: { increment: n } },
          });
        }

        const pr = progress(me, exp, nowD);
        const meNext = await tx.gameRestaurant.update({ where: { id: me.id }, data: { ...pr.data, coins: { increment: coins } } });
        const hostNext = hostCoins ? await tx.gameRestaurant.update({ where: { id: host.id }, data: { coins: { increment: hostCoins } } }) : host;
        await saveFarm(tx, myFarm);
        await saveFarm(tx, hostFarm);
        return {
          ...pondView(hostNext, hostName, hostFarm, user.id, now),
          helpsLeft: left(await helpsToday(tx, user.id, id, nowD)),
          caught,
          gained: { coins, exp, items: got },
          myCoins: meNext.coins,
          levelUp: pr.levelUp ? pr.level : null,
        };
      }),
    );
  });
}
