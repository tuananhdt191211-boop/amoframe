import { connection } from "next/server";
import { z } from "zod";
import { FISH, FISH_LIST, POND, fishItemId, pondUnlock } from "@/game/data/pond";
import { addBarn } from "@/game/engine/farm-rules";
import { activePondEvents, advanceFish, fishOwnerYield, fishStage, rollPondEvents } from "@/game/engine/pond-rules";
import { newUid, vnDayKey } from "@/game/engine/rules";
import { assertLevel, ownerName, pondView, saveFarm, withFarm } from "@/game/server/farm";
import { GameError, handle, limit, progress, readJson, requireGameUser } from "@/game/server/restaurant";

const uids = z.array(z.string().min(1).max(40)).max(POND.maxCap);

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy_fry"), kind: z.string().max(20), qty: z.number().int().min(1).max(POND.maxCap) }),
  z.object({ action: z.literal("feed") }),
  /** uids rỗng = mọi con trưởng thành */
  z.object({ action: z.literal("harvest"), uids }),
  z.object({ action: z.literal("clean") }),
  z.object({ action: z.literal("unlock") }),
  z.object({ action: z.literal("net") }),
  z.object({ action: z.literal("release"), uid: z.string().max(40) }),
]);

/** Ao cá của chính mình */
export async function GET() {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`pond-state:${user.id}`, 60);
    const name = await ownerName(user.id);
    return Response.json(await withFarm(user.id, async (_tx, r, f) => pondView(r, name, f, user.id)), { headers: { "Cache-Control": "private, no-store" } });
  });
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/**
 * Thao tác trên ao của mình. Server tính cá lớn (chỉ lúc ao còn no), sự cố, sản lượng;
 * cá vớt lên vào kho nông sản (`f_{loài}`), bán hoặc gửi bếp ở Kho của nông trại.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`pond:${user.id}`, 90);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const body = parsed.data;
    const name = await ownerName(user.id);

    return Response.json(
      await withFarm(user.id, async (tx, r, f) => {
        const now = Date.now();
        const level = r.level;
        let coins = 0;
        let exp = 0;
        const got: Record<string, number> = {};
        const extra: Parameters<typeof saveFarm>[2] = {};
        let fedUntil = f.row.pondFedUntil?.getTime() ?? 0;
        let netFish: string | undefined;
        const firstCatch: string[] = [];
        const pay = (n: number) => {
          if (r.coins + coins < n) throw new GameError("Không đủ vàng");
          coins -= n;
        };
        // Tính phần cá đã lớn tới bây giờ trước mọi thay đổi
        f.fish = f.fish.map((x) => advanceFish(x, fedUntil, now));
        const room = () => f.row.pondCap - f.fish.length;

        switch (body.action) {
          case "buy_fry": {
            const d = FISH[body.kind];
            if (!d || d.netOnly) throw new GameError("Cửa hàng không bán loài này");
            assertLevel(level, d.level, d.name);
            const n = Math.min(body.qty, room());
            if (n <= 0) throw new GameError("Ao đã đầy, vớt cá lớn hoặc mở rộng ao");
            const can = Math.min(n, Math.floor((r.coins + coins) / d.fry));
            if (!can) throw new GameError("Không đủ vàng mua cá giống");
            pay(can * d.fry);
            for (let k = 0; k < can; k++) f.fish.push({ uid: newUid("f"), kind: d.id, grown: 0, lastAt: now, at: now, stolen: 0, by: [] });
            exp += can;
            break;
          }
          case "feed": {
            if (!f.fish.length) throw new GameError("Ao chưa có cá");
            const cap = now + POND.maxFedHours * 3_600_000;
            if (fedUntil >= cap - 60_000) throw new GameError("Cá còn no lâu, lát nữa cho ăn tiếp");
            let lua = f.barn.lua ?? 0;
            let ngo = f.barn.ngo ?? 0;
            let paid = 0;
            for (let k = 0; k < f.fish.length; k++) {
              if (lua > 0) lua--;
              else if (ngo > 0) ngo--;
              else paid++;
            }
            pay(paid * POND.feedCoins);
            f.barn = addBarn(addBarn(f.barn, "lua", lua - (f.barn.lua ?? 0)), "ngo", ngo - (f.barn.ngo ?? 0));
            fedUntil = Math.min(cap, Math.max(now, fedUntil) + POND.feedHours * 3_600_000);
            extra.pondFedUntil = new Date(fedUntil);
            f.pondEv.push(...rollPondEvents(now, f.pondEv.filter((e) => !e.done).length));
            exp += 1;
            break;
          }
          case "harvest": {
            const bad = activePondEvents(f.pondEv, now).length;
            const ripe = f.fish.filter((x) => (body.uids.length ? body.uids.includes(x.uid) : true) && fishStage(x, fedUntil, now) === 3);
            if (!ripe.length) throw new GameError("Chưa có con nào trưởng thành");
            const seen = new Set(f.row.fishSeen);
            for (const x of ripe) {
              const d = FISH[x.kind];
              const qty = fishOwnerYield(x, d, bad);
              const id = fishItemId(d.id);
              f.barn = addBarn(f.barn, id, qty);
              got[id] = (got[id] ?? 0) + qty;
              f.stats.harvested += qty;
              if (!seen.has(d.id)) {
                seen.add(d.id);
                firstCatch.push(d.id);
                exp += d.exp * POND.firstCatchExp;
              } else exp += d.exp;
            }
            const gone = new Set(ripe.map((x) => x.uid));
            f.fish = f.fish.filter((x) => !gone.has(x.uid));
            if (firstCatch.length) extra.fishSeen = [...seen];
            break;
          }
          case "clean": {
            const act = activePondEvents(f.pondEv, now);
            if (!act.length) throw new GameError("Ao đang sạch");
            for (const e of act) e.done = true;
            exp += act.length;
            coins += act.length;
            break;
          }
          case "unlock": {
            const u = pondUnlock(f.row.pondCap);
            if (!u) throw new GameError("Ao đã rộng hết cỡ");
            assertLevel(level, u.level, "Mở rộng ao");
            pay(u.cost);
            extra.pondCap = f.row.pondCap + POND.capStep;
            f.row.pondCap += POND.capStep;
            break;
          }
          case "net": {
            const day = vnDayKey(new Date(now));
            if (f.row.pondNetDay === day) throw new GameError("Hôm nay đã thả lưới rồi, mai quay lại nhé");
            if (room() <= 0) throw new GameError("Ao đã đầy, chừa một chỗ để thả cá");
            const roll = Math.random();
            const open = FISH_LIST.filter((d) => !d.netOnly && d.level <= level);
            const rare = open.filter((d) => d.rarity !== "common");
            const d = roll < POND.netGoldPct ? FISH.chep_vang : roll < POND.netGoldPct + POND.netRarePct && rare.length ? pick(rare) : pick(open.filter((x) => x.rarity === "common"));
            f.fish.push({ uid: newUid("f"), kind: d.id, grown: 0, lastAt: now, at: now, stolen: 0, by: [] });
            extra.pondNetDay = day;
            f.row.pondNetDay = day;
            netFish = d.id;
            break;
          }
          case "release": {
            const i = f.fish.findIndex((x) => x.uid === body.uid);
            if (i < 0) throw new GameError("Không thấy con cá này");
            f.fish.splice(i, 1);
            break;
          }
        }

        const pr = progress(r, exp);
        const updated = await tx.gameRestaurant.update({ where: { id: r.id }, data: { ...pr.data, coins: { increment: coins } } });
        if (extra.pondFedUntil) f.row.pondFedUntil = extra.pondFedUntil as Date;
        if (extra.fishSeen) f.row.fishSeen = extra.fishSeen as string[];
        await saveFarm(tx, f, extra);
        return {
          ...pondView(updated, name, f, user.id, now),
          gained: { coins, exp, items: got },
          levelUp: pr.levelUp ? pr.level : null,
          ...(netFish && { netFish }),
          ...(firstCatch.length && { firstCatch }),
        };
      }),
    );
  });
}
