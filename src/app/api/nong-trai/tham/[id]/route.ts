import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { CROPS, FARM } from "@/game/data/farm";
import { activeEvents, addBarn, stageOf, stealable } from "@/game/engine/farm-rules";
import { farmView, helpsToday, isFriend, ownerName, parseFarm, saveFarm, withTwoFarms, type FarmLogEntry } from "@/game/server/farm";
import { GameError, handle, limit, progress, readJson, requireGameUser, shortName } from "@/game/server/restaurant";

const schema = z.object({
  action: z.enum(["steal", "help"]),
  /** rỗng = mọi ô làm được */
  plots: z.array(z.number().int().min(0).max(FARM.maxPlots - 1)).max(FARM.maxPlots),
});

async function hostOf(id: string, me: string) {
  if (id === me) throw new GameError("Đây là nông trại của bạn");
  const host = await db.gameRestaurant.findUnique({ where: { userId: id }, select: { id: true, user: { select: { blockedAt: true } } } });
  if (!host || host.user.blockedAt) throw new GameError("Không tìm thấy nông trại", 404);
  if (!(await isFriend(me, id))) throw new GameError("Chỉ ghé được nông trại của bạn bè", 403);
}

/** Xem nông trại của một người bạn */
export async function GET(_req: Request, ctx: RouteContext<"/api/nong-trai/tham/[id]">) {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`farm-visit:get:${user.id}`, 60);
    const { id } = await ctx.params;
    await hostOf(id, user.id);
    const host = await db.gameRestaurant.findUniqueOrThrow({ where: { userId: id }, include: { farm: true, user: { select: { name: true } } } });
    if (!host.farm) throw new GameError("Bạn này chưa mở nông trại", 404);
    const h = await helpsToday(db, user.id, id, new Date());
    return Response.json(
      { ...farmView(host, host.user.name, parseFarm(host.farm), user.id), helpsLeft: Math.max(0, Math.min(FARM.helpsPerHost - h.host, FARM.helpsPerDay - h.total)) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}

/**
 * Hái trộm (mỗi ô một lần mỗi vụ, chủ giữ ít nhất 65%; chó no có thể bắt được và phạt) hoặc giúp
 * nhổ cỏ / bắt sâu / tưới (thưởng người giúp, giới hạn mỗi ngày).
 */
export async function POST(req: Request, ctx: RouteContext<"/api/nong-trai/tham/[id]">) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`farm-visit:${user.id}`, 40);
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
        const who = shortName(myName);
        const want = (ok: (i: number) => boolean) =>
          (body.plots.length ? [...new Set(body.plots)] : hostFarm.plots.map((p) => p.i)).filter((i) => i < hostFarm.row.plotCount && ok(i));
        const log = (e: Omit<FarmLogEntry, "t" | "who" | "name">) => hostFarm.log.unshift({ t: now, who: user.id, name: who, ...e });
        let coins = 0;
        let exp = 0;
        let hostCoins = 0;
        const got: Record<string, number> = {};
        let caught = false;
        const h = await helpsToday(tx, user.id, id, nowD);

        if (body.action === "steal") {
          const plots = want((i) => {
            const p = hostFarm.plots[i];
            return !!p.crop && stageOf(p, now) === 4 && !p.by?.includes(user.id) && stealable(p, CROPS[p.crop], now) > 0;
          });
          if (!plots.length) throw new GameError("Không còn gì để hái ở đây");
          const dog = hostFarm.row.hasDog && (hostFarm.row.dogFedUntil?.getTime() ?? 0) > now;
          if (dog && Math.random() < FARM.dogCatchPct) {
            caught = true;
            const fine = Math.min(FARM.dogFine, me.coins);
            coins -= fine;
            hostCoins += fine;
            hostFarm.stats.caught += 1;
            // Bị bắt thì mất lượt hái ô đầu tiên của vụ này
            hostFarm.plots[plots[0]].by = [...(hostFarm.plots[plots[0]].by ?? []), user.id];
            log({ action: "caught", qty: fine });
          } else {
            for (const i of plots) {
              const p = hostFarm.plots[i];
              const crop = CROPS[p.crop!];
              const qty = Math.min(stealable(p, crop, now), FARM.stealMin + Math.floor(Math.random() * (FARM.stealMax - FARM.stealMin + 1)));
              if (qty <= 0) continue;
              p.stolen = (p.stolen ?? 0) + qty;
              p.by = [...(p.by ?? []), user.id];
              got[crop.id] = (got[crop.id] ?? 0) + qty;
              myFarm.barn = addBarn(myFarm.barn, crop.id, qty);
              exp += FARM.stealExp;
              myFarm.stats.stolen += qty;
              log({ action: "steal", item: crop.id, qty });
            }
          }
          await tx.gameFarmVisit.upsert({
            where: { visitorId_hostId_dayKey: { visitorId: user.id, hostId: id, dayKey: h.day } },
            create: { visitorId: user.id, hostId: id, dayKey: h.day, steals: 1 },
            update: { steals: { increment: 1 } },
          });
        } else {
          let left = Math.min(FARM.helpsPerHost - h.host, FARM.helpsPerDay - h.total);
          if (left <= 0) throw new GameError("Hôm nay bạn đã giúp đủ rồi, mai quay lại nhé");
          let n = 0;
          for (const i of want((i) => activeEvents(hostFarm.plots[i], now).length > 0)) {
            for (const e of activeEvents(hostFarm.plots[i], now)) {
              if (left <= 0) break;
              e.done = true;
              left--;
              n++;
            }
          }
          if (!n) throw new GameError("Nông trại này đang ổn, không cần giúp");
          coins += n * FARM.helpCoins;
          exp += n * FARM.helpExp;
          myFarm.stats.helped += n;
          log({ action: "help", qty: n });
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
        const after = await helpsToday(tx, user.id, id, nowD);
        return {
          ...farmView(hostNext, hostName, hostFarm, user.id, now),
          helpsLeft: Math.max(0, Math.min(FARM.helpsPerHost - after.host, FARM.helpsPerDay - after.total)),
          caught,
          gained: { coins, exp, items: got },
          myCoins: meNext.coins,
          levelUp: pr.levelUp ? pr.level : null,
        };
      }),
    );
  });
}
