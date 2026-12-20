"use client";
/* eslint-disable @next/next/no-img-element -- ảnh SVG data URL / ảnh Admin, không qua next/image */

import { useEffect, useState } from "react";
import { ANIMAL_LIST, CROP_LIST, CROPS, FARM, FERTILIZERS, PRODUCTS, barnItem, maxAnimals } from "../data/farm";
import type { FarmDTO, FarmFriend, PlotView } from "../data/farm-types";
import { activeEvents, EVENT_LABEL, grossYield, stageOf } from "../engine/farm-rules";
import { ApiError, duration, errText, fmt } from "../ui/api";
import { btnBuy, btnCoral, btnGo, btnPlain, card, chip, sectionTitle } from "../ui/cozy";
import { Sheet } from "../ui/Hud";
import { cropSpriteId, itemSpriteId } from "../art/farm-svg";

/** Gọi /api/nong-trai/{path}: GET khi không có body, POST JSON khi có */
export async function farmApi<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/nong-trai/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Mất kết nối mạng", 0);
  }
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(data?.error ?? "Có lỗi, thử lại sau", res.status);
  return data as T;
}

type Act = (body: Record<string, unknown>, at?: { x: number; y: number }, okText?: string) => Promise<unknown>;
type SpriteFn = (id: string) => string;

const Coin = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-0.5 tabular-nums">
    <span className="grid size-3.5 place-items-center rounded-full bg-gradient-to-b from-yellow-200 to-amber-500 text-[8px] font-black text-amber-950 ring-1 ring-amber-700">$</span>
    {fmt(n)}
  </span>
);

const growText = (min: number) => duration(min * 60);

export type ShopTab = "seeds" | "animals" | "fert" | "dog" | "land";

export function ShopSheet(props: {
  farm: FarmDTO;
  t: number;
  tab: ShopTab;
  busy: boolean;
  sprite: SpriteFn;
  seed: string;
  fert: string;
  onTab: (t: ShopTab) => void;
  onClose: () => void;
  onPickSeed: (id: string) => void;
  onPickFert: (id: string) => void;
  act: Act;
}) {
  const { farm, sprite } = props;
  const lv = farm.owner.level;
  const coins = farm.owner.coins;
  const tabs: [ShopTab, string][] = [
    ["seeds", "Hạt giống"],
    ["animals", "Vật nuôi"],
    ["fert", "Phân bón"],
    ["dog", "Chó giữ nhà"],
    ["land", "Mở đất"],
  ];
  return (
    <Sheet title="Cửa hàng nông trại" onClose={props.onClose}>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" className={chip(props.tab === k)} onClick={() => props.onTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {props.tab === "seeds" && (
        <>
          <p className="mb-2 text-xs font-semibold text-stone-500">Chọn hạt rồi chạm ô trống để gieo. Tiền hạt trả lúc gieo. Cây nhiều vụ mọc lại sau khi thu hoạch.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CROP_LIST.map((c) => {
              const locked = lv < c.level;
              // Lãi cả lần gieo khi không mất mùa: mọi vụ cộng lại, trừ tiền hạt một lần
              const profit = c.yield * c.price * c.seasons - c.seed;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={locked}
                  onClick={() => props.onPickSeed(c.id)}
                  className={`${card} relative flex flex-col items-center p-2 text-center transition active:scale-95 disabled:opacity-50 ${props.seed === c.id ? "ring-2 ring-emerald-500" : ""}`}
                >
                  <img src={sprite(`farm_item_${c.id}`)} alt="" className="size-12 object-contain" />
                  <span className="mt-1 text-sm font-black text-stone-800">{c.name}</span>
                  <span className="text-[11px] font-semibold text-stone-500">
                    {growText(c.growMin)}
                    {c.seasons > 1 ? ` · ${c.seasons} vụ` : ""}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-[11px] font-bold text-stone-700">
                    <Coin n={c.seed} />
                    <span className="text-emerald-700">lãi +{fmt(profit)}</span>
                  </span>
                  {c.kitchen && <span className="mt-1 rounded-full bg-orange-100 px-1.5 text-[10px] font-bold text-orange-800">Dùng được trong bếp</span>}
                  {locked && <span className="absolute inset-0 grid place-items-center rounded-2xl bg-stone-900/40 text-xs font-black text-white">Cấp {c.level}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}

      {props.tab === "animals" && (
        <>
          <p className="mb-2 text-xs font-semibold text-stone-500">
            Đồng cỏ: {farm.animals.length}/{maxAnimals(lv)} con (lên cấp để nuôi thêm). Cho ăn bằng ngô trong kho, hết ngô thì trả vàng. Đói thì ngừng làm ra sản phẩm.
          </p>
          <div className="space-y-2">
            {ANIMAL_LIST.map((a) => {
              const locked = lv < a.level;
              const full = farm.animals.length >= maxAnimals(lv);
              return (
                <div key={a.id} className={`${card} flex items-center gap-3 p-2.5 ${locked ? "opacity-60" : ""}`}>
                  <img src={sprite(`farm_animal_${a.id}`)} alt="" className="size-14 shrink-0 object-contain" />
                  <div className="min-w-0 flex-1">
                    <p className="font-black text-stone-800">{a.name}</p>
                    <p className="text-[11px] font-semibold text-stone-500">
                      1 {PRODUCTS[a.product].name.toLowerCase()} / {growText(a.everyMin)}, giữ tối đa {a.cap}
                      {a.needsFeed ? ` · ăn ${a.feedCorn} ngô hoặc ${a.feedCoins} vàng` : " · không cần cho ăn"}
                    </p>
                    <p className="text-[11px] font-semibold text-stone-500">Có {farm.animals.filter((x) => x.kind === a.id).length} con</p>
                  </div>
                  {locked ? (
                    <span className="text-xs font-black text-stone-500">Cấp {a.level}</span>
                  ) : (
                    <button type="button" disabled={props.busy || full || coins < a.cost} className={btnBuy} onClick={() => void props.act({ action: "buy_animal", kind: a.id }, undefined, `Đã mua ${a.name}`)}>
                      <Coin n={a.cost} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {farm.animals.length > 0 && (
            <>
              <h3 className={sectionTitle}>Bán bớt (nhận nửa giá)</h3>
              <div className="flex flex-wrap gap-1.5">
                {farm.animals.map((a) => (
                  <button
                    key={a.uid}
                    type="button"
                    disabled={props.busy}
                    className={btnPlain}
                    onClick={() => {
                      if (confirm(`Bán ${ANIMAL_LIST.find((x) => x.id === a.kind)?.name} lấy nửa giá?`)) void props.act({ action: "sell_animal", uid: a.uid });
                    }}
                  >
                    <img src={sprite(`farm_animal_${a.kind}`)} alt="" className="size-5" /> Bán
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {props.tab === "fert" && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-stone-500">Mỗi giai đoạn của cây bón được một lần. Bón xong cây rút ngắn thời gian còn lại.</p>
          {FERTILIZERS.map((f) => (
            <div key={f.id} className={`${card} flex items-center gap-3 p-2.5 ${lv < f.level ? "opacity-60" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="font-black text-stone-800">{f.name}</p>
                <p className="text-[11px] font-semibold text-stone-500">Rút ngắn {Math.round(f.cut * 100)}% thời gian vụ · <Coin n={f.cost} /> mỗi lần bón</p>
              </div>
              {lv < f.level ? (
                <span className="text-xs font-black text-stone-500">Cấp {f.level}</span>
              ) : (
                <button type="button" className={props.fert === f.id ? btnGo : btnPlain} onClick={() => props.onPickFert(f.id)}>
                  Chọn
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {props.tab === "dog" && (
        <div className={`${card} flex flex-col items-center gap-2 p-4 text-center`}>
          <img src={sprite("farm_dog")} alt="" className="size-24 object-contain" />
          <p className="text-sm font-semibold text-stone-600">
            Chó còn no thì canh vườn: {Math.round(FARM.dogCatchPct * 100)}% kẻ hái trộm bị phát hiện, mất lượt hái và nộp phạt {FARM.dogFine} vàng cho bạn.
          </p>
          {!farm.hasDog ? (
            lv < FARM.dogLevel ? (
              <p className="font-black text-stone-500">Mở ở cấp {FARM.dogLevel}</p>
            ) : (
              <button type="button" disabled={props.busy || coins < FARM.dogCost} className={btnBuy} onClick={() => void props.act({ action: "buy_dog" }, undefined, "Đã có chó giữ nhà")}>
                Mua chó <Coin n={FARM.dogCost} />
              </button>
            )
          ) : (
            <>
              <p className="text-sm font-black text-stone-800">{farm.dogFedUntil > props.t ? `Còn no ${duration((farm.dogFedUntil - props.t) / 1000)}` : "Đang đói, không canh vườn"}</p>
              <button type="button" disabled={props.busy} className={btnGo} onClick={() => void props.act({ action: "feed_dog" }, undefined, `Chó no thêm ${FARM.dogMealHours} giờ`)}>
                Cho ăn <Coin n={FARM.dogMealCoins} />
              </button>
            </>
          )}
        </div>
      )}

      {props.tab === "land" && (
        <div className={`${card} p-4 text-center`}>
          <p className="text-sm font-semibold text-stone-600">
            Đang có {farm.plotCount}/{FARM.maxPlots} ô đất.
          </p>
          {farm.nextPlot ? (
            <>
              <p className="mt-1 text-sm font-black text-stone-800">
                Ô tiếp theo: cấp {farm.nextPlot.level} · <Coin n={farm.nextPlot.cost} />
              </p>
              <button
                type="button"
                className={`${btnBuy} mt-3`}
                disabled={props.busy || lv < farm.nextPlot.level || coins < farm.nextPlot.cost}
                onClick={() => void props.act({ action: "unlock_plot" }, undefined, "Đã mở thêm một ô đất")}
              >
                {lv < farm.nextPlot.level ? `Cần cấp ${farm.nextPlot.level}` : "Mở ô đất"}
              </button>
            </>
          ) : (
            <p className="mt-1 font-black text-emerald-700">Đã mở hết ô đất</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function BarnSheet({ farm, busy, sprite, onClose, act }: { farm: FarmDTO; busy: boolean; sprite: SpriteFn; onClose: () => void; act: Act }) {
  const items = Object.entries(farm.barn)
    .map(([id, qty]) => ({ ...barnItem(id)!, qty }))
    .filter((x) => x.id)
    .sort((a, b) => b.qty * b.price - a.qty * a.price);
  const total = items.reduce((s, x) => s + x.qty * x.price, 0);
  const kitchen = items.filter((x) => x.kitchen);
  return (
    <Sheet
      title="Kho nông sản"
      onClose={onClose}
      footer={
        items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {kitchen.length > 0 && (
              <button type="button" disabled={busy} className={`${btnCoral} flex-1`} onClick={() => void act({ action: "to_kitchen", items: kitchen.map((x) => ({ id: x.id, qty: x.qty })) }, undefined, "Đã gửi vào kho bếp của quán")}>
                Gửi hết vào bếp
              </button>
            )}
            <button type="button" disabled={busy} className={`${btnBuy} flex-1`} onClick={() => void act({ action: "sell", items: items.map((x) => ({ id: x.id, qty: x.qty })) }, undefined, `Bán được ${fmt(total)} vàng`)}>
              Bán hết <Coin n={total} />
            </button>
          </div>
        )
      }
    >
      {!items.length ? (
        <p className="py-6 text-center text-sm font-semibold text-stone-500">Kho trống. Thu hoạch cây, nhặt trứng sữa và vớt cá để có hàng.</p>
      ) : (
        <div className="space-y-1.5">
          <p className="mb-1 text-xs font-semibold text-stone-500">Nông sản có nhãn &quot;bếp&quot; gửi được vào kho nguyên liệu của quán. Ngô dùng để cho vật nuôi ăn; lúa và ngô là thức ăn của cá.</p>
          {items.map((x) => (
            <div key={x.id} className={`${card} flex items-center gap-2.5 p-2`}>
              <img src={sprite(itemSpriteId(x.id))} alt="" className="size-10 shrink-0 object-contain" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-stone-800">
                  {x.name} <span className="tabular-nums text-stone-500">×{fmt(x.qty)}</span>
                </p>
                <p className="text-[11px] font-semibold text-stone-500">
                  <Coin n={x.price} /> mỗi cái{x.kitchen && <span className="ml-1 rounded-full bg-orange-100 px-1.5 font-bold text-orange-800">bếp</span>}
                </p>
              </div>
              {x.kitchen && (
                <button type="button" disabled={busy} className={btnPlain} onClick={() => void act({ action: "to_kitchen", items: [{ id: x.id, qty: x.qty }] }, undefined, `Đã gửi ${x.qty} ${x.name} vào bếp`)}>
                  Vào bếp
                </button>
              )}
              <button type="button" disabled={busy} className={btnBuy} onClick={() => void act({ action: "sell", items: [{ id: x.id, qty: x.qty }] }, undefined, `Bán được ${fmt(x.qty * x.price)} vàng`)}>
                Bán
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

export function FriendsSheet({ onClose, onVisit, pond = false }: { onClose: () => void; onVisit: (userId: string) => void; pond?: boolean }) {
  const [list, setList] = useState<FarmFriend[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    farmApi<{ friends: FarmFriend[] }>("ban-be")
      .then((d) => setList(d.friends))
      .catch((e) => setErr(errText(e)));
  }, []);
  return (
    <Sheet title={pond ? "Ao cá bạn bè" : "Vườn bạn bè"} onClose={onClose}>
      {err && <p className="text-sm font-semibold text-rose-600">{err}</p>}
      {!list && !err && <p className="py-6 text-center text-sm font-semibold text-stone-500">Đang tải…</p>}
      {list && !list.length && (
        <div className="py-6 text-center text-sm font-semibold text-stone-500">
          Chưa có bạn trong game. Kết bạn ở Quán, mục &quot;Ra phố&quot;, rồi quay lại đây ghé {pond ? "ao" : "vườn"} của nhau.
        </div>
      )}
      <div className="space-y-1.5">
        {list?.map((f) => (
          <button key={f.userId} type="button" onClick={() => onVisit(f.userId)} className={`${card} flex w-full items-center gap-3 p-2.5 text-left active:scale-[.99]`}>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-sm font-black text-white">{f.level}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-black text-stone-800">{f.name}</span>
              <span className="block truncate text-[11px] font-semibold text-stone-500">{f.restaurantName}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px] font-black">
              {pond ? (
                <>
                  {f.fishSteal > 0 && <span className="rounded-full bg-amber-300 px-2 text-amber-950">{f.fishSteal} con câu được</span>}
                  {f.fishHelp > 0 && <span className="rounded-full bg-sky-500 px-2 text-white">{f.fishHelp} chỗ cần dọn</span>}
                </>
              ) : (
                <>
                  {f.steal > 0 && <span className="rounded-full bg-amber-300 px-2 text-amber-950">{f.steal} ô hái được</span>}
                  {f.help > 0 && <span className="rounded-full bg-emerald-500 px-2 text-white">{f.help} ô cần giúp</span>}
                </>
              )}
              {f.dog && <span className="text-rose-600">có chó canh</span>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function logText(l: FarmDTO["log"][number]) {
  const item = barnItem(l.item ?? "")?.name ?? "";
  switch (l.action) {
    case "steal":
      return `hái ${l.qty} ${item}`;
    case "help":
      return `giúp chăm ${l.qty} việc`;
    case "fish":
      return `câu trộm 1 ${item}`;
    case "fishhelp":
      return `giúp dọn ao ${l.qty} chỗ`;
    case "fishcaught":
      return `bị chó bắt khi câu trộm, nộp ${l.qty} vàng`;
    default:
      return `bị chó bắt khi hái trộm, nộp ${l.qty} vàng`;
  }
}

export function LogSheet({ farm, t: now, onClose }: { farm: FarmDTO; t: number; onClose: () => void }) {
  const ago = (t: number) => {
    const s = Math.max(1, (now - t) / 1000);
    return `${duration(s)} trước`;
  };
  return (
    <Sheet title="Nhật ký vườn và ao" onClose={onClose}>
      <div className="mb-3 grid grid-cols-4 gap-1.5 text-center">
        {(
          [
            ["Đã thu", farm.stats.harvested],
            ["Hái của bạn", farm.stats.stolen],
            ["Đã giúp", farm.stats.helped],
            ["Chó bắt", farm.stats.caught],
          ] as const
        ).map(([l, n]) => (
          <div key={l} className={`${card} p-1.5`}>
            <p className="text-base font-black tabular-nums text-stone-800">{fmt(n)}</p>
            <p className="text-[10px] font-bold text-stone-500">{l}</p>
          </div>
        ))}
      </div>
      {!farm.log.length ? (
        <p className="py-4 text-center text-sm font-semibold text-stone-500">Chưa ai ghé vườn hay ao.</p>
      ) : (
        <ul className="space-y-1.5">
          {farm.log.map((l, k) => (
            <li key={k} className={`${card} px-3 py-2 text-sm`}>
              <span className="font-black text-stone-800">{l.name}</span>{" "}
              <span className="font-semibold text-stone-600">
                {logText(l)}
              </span>
              <span className="block text-[11px] font-semibold text-stone-400">{ago(l.t)}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

const STAGE_NAME = ["Hạt mới gieo", "Mầm", "Cây non", "Ra hoa", "Chín"];

export function PlotSheet({ plot, t, sprite, busy, level, onClose, onFert }: { plot: PlotView; t: number; sprite: SpriteFn; busy: boolean; level: number; onClose: () => void; onFert: (id: string) => void }) {
  const crop = CROPS[plot.crop!];
  const st = stageOf(plot, t) ?? 0;
  const ev = activeEvents(plot, t);
  const left = Math.max(0, (plot.ripe ?? t) - t);
  const pct = plot.ripe && plot.at ? Math.min(100, ((t - plot.at) / (plot.ripe - plot.at)) * 100) : 0;
  const fertDone = (plot.fert ?? -1) >= st;
  return (
    <Sheet title={crop.name} onClose={onClose}>
      <div className="flex items-center gap-3">
        <img src={sprite(cropSpriteId(crop.id, st))} alt="" className="size-24 shrink-0 object-contain" />
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <p className="font-black text-stone-800">
            {STAGE_NAME[st]} · vụ {plot.season ?? 1}/{crop.seasons}
          </p>
          <span className="block h-2.5 overflow-hidden rounded-full bg-stone-200">
            <span className="block h-full rounded-full bg-gradient-to-r from-lime-300 to-emerald-500" style={{ width: `${pct}%` }} />
          </span>
          <p className="font-semibold text-stone-600">{st === 4 ? "Đã chín, chạm để thu hoạch" : `Chín sau ${duration(left / 1000)}`}</p>
          <p className="font-semibold text-stone-600">Dự kiến thu {grossYield(plot, crop, t) - (plot.stolen ?? 0)} {crop.name.toLowerCase()}{plot.stolen ? ` (bạn bè đã hái ${plot.stolen})` : ""}</p>
          {ev.length > 0 && <p className="font-bold text-amber-700">Cần: {ev.map((e) => EVENT_LABEL[e.k]).join(", ")} (mỗi việc bỏ qua trừ 15% sản lượng)</p>}
        </div>
      </div>
      {st < 4 && (
        <>
          <h3 className={sectionTitle}>Bón phân</h3>
          {fertDone ? (
            <p className="text-xs font-semibold text-stone-500">Giai đoạn này đã bón rồi, chờ cây lớn thêm.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {FERTILIZERS.map((f) => (
                <button key={f.id} type="button" disabled={busy || level < f.level} className={btnBuy} onClick={() => onFert(f.id)}>
                  {f.name} (−{Math.round(f.cut * 100)}%) <Coin n={f.cost} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
