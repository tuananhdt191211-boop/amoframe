import { z } from "zod";
import { ANIMALS, CROPS, FARM, FERTILIZERS, barnItem, maxAnimals, plotUnlock } from "@/game/data/farm";
import { activeEvents, addBarn, advanceAnimal, growMs, isHungry, ownerYield, rollEvents, stageOf, EVENT_KINDS } from "@/game/engine/farm-rules";
import { addPantry, newUid, parsePantry } from "@/game/engine/rules";
import { assertLevel, farmView, ownerName, saveFarm, withFarm } from "@/game/server/farm";
import { GameError, handle, json, limit, progress, readJson, requireGameUser } from "@/game/server/restaurant";

const plots = z.array(z.number().int().min(0).max(FARM.maxPlots - 1)).max(FARM.maxPlots);
const uids = z.array(z.string().min(1).max(40)).max(20);
const items = z.array(z.object({ id: z.string().min(1).max(30), qty: z.number().int().min(1).max(100_000) })).min(1).max(40);

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plant"), crop: z.string().max(30), plots }),
  /** plots rỗng = mọi ô đã chín */
  z.object({ action: z.literal("harvest"), plots }),
  z.object({ action: z.literal("tend"), plots, kind: z.enum(EVENT_KINDS as [string, ...string[]]).optional() }),
  z.object({ action: z.literal("hoe"), plots }),
  z.object({ action: z.literal("fertilize"), plot: z.number().int().min(0).max(FARM.maxPlots - 1), fert: z.string().max(20) }),
  z.object({ action: z.literal("unlock_plot") }),
  z.object({ action: z.literal("buy_animal"), kind: z.string().max(20) }),
  z.object({ action: z.literal("sell_animal"), uid: z.string().max(40) }),
  /** uids rỗng = mọi con đang cần ăn / có sản phẩm */
  z.object({ action: z.literal("feed"), uids }),
  z.object({ action: z.literal("collect"), uids }),
  z.object({ action: z.literal("sell"), items }),
  z.object({ action: z.literal("to_kitchen"), items }),
  z.object({ action: z.literal("buy_dog") }),
  z.object({ action: z.literal("feed_dog") }),
]);

export type FarmAction = z.infer<typeof schema>;

/**
 * Mọi thao tác trên nông trại của chính mình. Server tính giờ chín, sự cố, sản lượng, sản phẩm vật nuôi;
 * client chỉ gửi ô / con nào. Trả về FarmDTO mới cùng `gained` (vàng, EXP, đồ) để hiện số bay.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`farm:${user.id}`, 90);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const body = parsed.data;
    const name = await ownerName(user.id);

    return Response.json(
      await withFarm(user.id, async (tx, r, f) => {
        const now = Date.now();
        let coins = 0;
        let exp = 0;
        const got: Record<string, number> = {};
        let pantry: Record<string, number> | null = null;
        const extra: Parameters<typeof saveFarm>[2] = {};
        const level = r.level;
        const pay = (n: number) => {
          if (r.coins + coins < n) throw new GameError("Không đủ vàng");
          coins -= n;
        };
        const pick = (list: number[], ok: (i: number) => boolean) => {
          const want = list.length ? list : f.plots.map((p) => p.i);
          return [...new Set(want)].filter((i) => i < f.row.plotCount && ok(i));
        };

        switch (body.action) {
          case "plant": {
            const crop = CROPS[body.crop];
            if (!crop) throw new GameError("Không có hạt giống này");
            assertLevel(level, crop.level, crop.name);
            const free = pick(body.plots, (i) => !f.plots[i].crop && !f.plots[i].dead);
            if (!free.length) throw new GameError("Không còn ô trống, xới đất hoặc mở thêm ô");
            const can = Math.min(free.length, Math.floor((r.coins + coins) / crop.seed));
            if (!can) throw new GameError("Không đủ vàng mua hạt");
            for (const i of free.slice(0, can)) {
              const ripe = now + growMs(crop, 1);
              f.plots[i] = { i, crop: crop.id, at: now, ripe, season: 1, ev: rollEvents(now, ripe), fert: -1, stolen: 0, by: [] };
            }
            pay(can * crop.seed);
            exp += can * FARM.tendExp;
            break;
          }
          case "harvest": {
            const ripe = pick(body.plots, (i) => stageOf(f.plots[i], now) === 4);
            if (!ripe.length) throw new GameError("Chưa có ô nào chín");
            for (const i of ripe) {
              const p = f.plots[i];
              const crop = CROPS[p.crop!];
              const qty = ownerYield(p, crop, now);
              got[crop.id] = (got[crop.id] ?? 0) + qty;
              f.barn = addBarn(f.barn, crop.id, qty);
              exp += crop.exp;
              f.stats.harvested += qty;
              const season = (p.season ?? 1) + 1;
              if (season <= crop.seasons) {
                const next = now + growMs(crop, season);
                f.plots[i] = { i, crop: crop.id, at: now, ripe: next, season, ev: rollEvents(now, next), fert: -1, stolen: 0, by: [] };
              } else {
                f.plots[i] = { i, crop: crop.id, at: p.at, ripe: p.ripe, season: p.season, dead: true };
              }
            }
            break;
          }
          case "tend": {
            let n = 0;
            for (const i of pick(body.plots, () => true)) {
              for (const e of activeEvents(f.plots[i], now)) {
                if (body.kind && e.k !== body.kind) continue;
                e.done = true;
                n++;
              }
            }
            if (!n) throw new GameError("Không có ô nào cần chăm");
            exp += n * FARM.tendExp;
            coins += n;
            break;
          }
          case "hoe": {
            const dead = pick(body.plots, (i) => !!f.plots[i].dead);
            if (!dead.length) throw new GameError("Không có ô nào cần xới");
            for (const i of dead) f.plots[i] = { i };
            exp += dead.length * FARM.hoeExp;
            break;
          }
          case "fertilize": {
            const fert = FERTILIZERS.find((x) => x.id === body.fert);
            if (!fert) throw new GameError("Không có loại phân này");
            assertLevel(level, fert.level, fert.name);
            const p = f.plots[body.plot];
            const st = p && body.plot < f.row.plotCount ? stageOf(p, now) : null;
            if (st == null || st === 4) throw new GameError("Chỉ bón cho cây đang lớn");
            if ((p.fert ?? -1) >= st) throw new GameError("Giai đoạn này đã bón phân rồi, chờ cây lớn thêm");
            pay(fert.cost);
            const total = p.ripe! - p.at!;
            const cut = Math.min(Math.round(total * fert.cut), p.ripe! - now);
            // Dời giờ gieo lùi lại cùng lượng: tỉ lệ đã lớn tăng đúng như cây được rút ngắn
            p.at = p.at! - cut;
            p.ripe = p.ripe! - cut;
            p.ev = (p.ev ?? []).map((e) => (e.done || e.t <= now ? e : { ...e, t: e.t - cut }));
            p.fert = st;
            exp += 1;
            break;
          }
          case "unlock_plot": {
            if (f.row.plotCount >= FARM.maxPlots) throw new GameError("Đã mở hết ô đất");
            const u = plotUnlock(f.row.plotCount);
            assertLevel(level, u.level, "Ô đất tiếp theo");
            pay(u.cost);
            extra.plotCount = f.row.plotCount + 1;
            f.row.plotCount += 1;
            f.plots.push({ i: f.row.plotCount - 1 });
            break;
          }
          case "buy_animal": {
            const a = ANIMALS[body.kind];
            if (!a) throw new GameError("Không có vật nuôi này");
            assertLevel(level, a.level, a.name);
            if (f.animals.length >= maxAnimals(level)) throw new GameError("Đồng cỏ đã đầy, lên cấp để nuôi thêm");
            pay(a.cost);
            f.animals.push({ uid: newUid("a"), kind: a.id, fedUntil: now + FARM.feedHours * 3_600_000, lastAt: now, stock: 0 });
            exp += 2;
            break;
          }
          case "sell_animal": {
            const idx = f.animals.findIndex((a) => a.uid === body.uid);
            if (idx < 0) throw new GameError("Không thấy vật nuôi");
            const a = advanceAnimal(f.animals[idx], now);
            const def = ANIMALS[a.kind];
            if (a.stock) {
              f.barn = addBarn(f.barn, def.product, a.stock);
              got[def.product] = a.stock;
            }
            coins += Math.floor(def.cost / 2);
            f.animals.splice(idx, 1);
            break;
          }
          case "feed": {
            let fed = 0;
            const cap = now + FARM.maxFedHours * 3_600_000;
            for (const a0 of f.animals) {
              if (body.uids.length ? !body.uids.includes(a0.uid) : !isHungry(a0, now)) continue;
              const def = ANIMALS[a0.kind];
              if (!def.needsFeed || a0.fedUntil >= cap - 60_000) continue;
              const a = advanceAnimal(a0, now);
              if ((f.barn.ngo ?? 0) >= def.feedCorn) f.barn = addBarn(f.barn, "ngo", -def.feedCorn);
              else pay(def.feedCoins);
              a.fedUntil = Math.min(cap, Math.max(now, a.fedUntil) + FARM.feedHours * 3_600_000);
              Object.assign(a0, a);
              fed++;
            }
            if (!fed) throw new GameError(body.uids.length ? "Con này đang no rồi" : "Không con nào đói");
            exp += fed;
            break;
          }
          case "collect": {
            let n = 0;
            for (const a0 of f.animals) {
              if (body.uids.length && !body.uids.includes(a0.uid)) continue;
              const a = advanceAnimal(a0, now);
              if (!a.stock) {
                Object.assign(a0, a);
                continue;
              }
              const def = ANIMALS[a.kind];
              const full = a.stock >= def.cap;
              f.barn = addBarn(f.barn, def.product, a.stock);
              got[def.product] = (got[def.product] ?? 0) + a.stock;
              exp += def.exp * a.stock;
              n += a.stock;
              Object.assign(a0, { ...a, stock: 0, lastAt: full ? now : a.lastAt });
            }
            if (!n) throw new GameError("Chưa có sản phẩm để nhặt");
            break;
          }
          case "sell":
          case "to_kitchen": {
            for (const { id, qty } of body.items) {
              const it = barnItem(id);
              if (!it) throw new GameError("Không có món này trong kho");
              if ((f.barn[id] ?? 0) < qty) throw new GameError(`Kho không đủ ${it.name}`);
              if (body.action === "to_kitchen" && !it.kitchen) throw new GameError(`${it.name} không dùng trong bếp`);
            }
            for (const { id, qty } of body.items) {
              const it = barnItem(id)!;
              f.barn = addBarn(f.barn, id, -qty);
              if (body.action === "sell") coins += it.price * qty;
              else pantry = addPantry(pantry ?? parsePantry(r.ingredients), { [it.kitchen!]: qty });
            }
            break;
          }
          case "buy_dog": {
            if (f.row.hasDog) throw new GameError("Đã có chó giữ nhà");
            assertLevel(level, FARM.dogLevel, "Chó giữ nhà");
            pay(FARM.dogCost);
            extra.hasDog = true;
            extra.dogFedUntil = new Date(now + FARM.dogMealHours * 3_600_000);
            f.row.hasDog = true;
            f.row.dogFedUntil = extra.dogFedUntil;
            break;
          }
          case "feed_dog": {
            if (!f.row.hasDog) throw new GameError("Chưa có chó giữ nhà");
            const until = f.row.dogFedUntil?.getTime() ?? 0;
            if (until > now + FARM.dogMealHours * 3_600_000) throw new GameError("Chó còn no lâu, mai cho ăn tiếp");
            pay(FARM.dogMealCoins);
            extra.dogFedUntil = new Date(Math.max(now, until) + FARM.dogMealHours * 3_600_000);
            f.row.dogFedUntil = extra.dogFedUntil;
            break;
          }
        }

        const pr = progress(r, exp);
        const updated = await tx.gameRestaurant.update({
          where: { id: r.id },
          data: { ...pr.data, coins: { increment: coins }, ...(pantry && { ingredients: json(pantry) }) },
        });
        await saveFarm(tx, f, extra);
        return { ...farmView(updated, name, f, user.id, now), gained: { coins, exp, items: got }, levelUp: pr.levelUp ? pr.level : null };
      }),
    );
  });
}
