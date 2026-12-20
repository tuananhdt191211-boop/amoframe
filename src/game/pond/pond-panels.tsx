"use client";
/* eslint-disable @next/next/no-img-element -- ảnh SVG data URL / ảnh Admin, không qua next/image */

import { FISH, FISH_LIST, FISH_STAGE_LABEL, POND, RARITY_LABEL, type FishDef } from "../data/pond";
import type { FishView, PondDTO } from "../data/farm-types";
import { activePondEvents, fishGross, fishLeftMs, fishPct, fishStage } from "../engine/pond-rules";
import { duration, fmt } from "../ui/api";
import { btnBuy, btnCoral, btnPlain, card, chip, sectionTitle } from "../ui/cozy";
import { Sheet } from "../ui/Hud";
import { fishSpriteId } from "../art/pond-svg";

type Act = (body: Record<string, unknown>, at?: { x: number; y: number }, okText?: string) => Promise<unknown>;
type SpriteFn = (id: string) => string;

export const Coin = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-0.5 tabular-nums">
    <span className="grid size-3.5 place-items-center rounded-full bg-gradient-to-b from-yellow-200 to-amber-500 text-[8px] font-black text-amber-950 ring-1 ring-amber-700">$</span>
    {fmt(n)}
  </span>
);

const RARITY_CLS = { common: "bg-stone-200 text-stone-700", rare: "bg-sky-100 text-sky-800", epic: "bg-fuchsia-100 text-fuchsia-800" } as const;

export const Rarity = ({ d }: { d: FishDef }) => <span className={`rounded-full px-1.5 text-[10px] font-black ${RARITY_CLS[d.rarity]}`}>{RARITY_LABEL[d.rarity]}</span>;

export type PondShopTab = "fry" | "expand";

export function PondShopSheet({ pond, tab, busy, sprite, onTab, onClose, act }: { pond: PondDTO; tab: PondShopTab; busy: boolean; sprite: SpriteFn; onTab: (t: PondShopTab) => void; onClose: () => void; act: Act }) {
  const lv = pond.owner.level;
  const room = pond.cap - pond.fish.length;
  return (
    <Sheet title="Cửa hàng cá giống" onClose={onClose}>
      <div className="mb-3 flex gap-1.5">
        <button type="button" className={chip(tab === "fry")} onClick={() => onTab("fry")}>
          Cá giống
        </button>
        <button type="button" className={chip(tab === "expand")} onClick={() => onTab("expand")}>
          Mở rộng ao
        </button>
      </div>
      {tab === "fry" ? (
        <>
          <p className="mb-2 text-xs font-semibold text-stone-500">
            Ao còn <b className="text-stone-800">{room}</b>/{pond.cap} chỗ. Cá chỉ lớn khi ao còn no; cá cảnh bán giá cao, cá thịt gửi được vào bếp của quán.
          </p>
          <div className="space-y-1.5">
            {FISH_LIST.filter((d) => !d.netOnly).map((d) => {
              const locked = lv < d.level;
              const profit = d.yield * d.price - d.fry;
              const full = Math.min(room, Math.floor(pond.owner.coins / Math.max(1, d.fry)));
              return (
                <div key={d.id} className={`${card} flex items-center gap-2.5 p-2 ${locked ? "opacity-60" : ""}`}>
                  <img src={sprite(fishSpriteId(d.id))} alt="" className={`h-10 w-14 shrink-0 object-contain ${locked ? "brightness-0 opacity-40" : ""}`} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-black text-stone-800">
                      {d.name} <Rarity d={d} />
                    </p>
                    <p className="text-[11px] font-semibold text-stone-500">
                      {duration(d.growMin * 60)} · {d.yield} × <Coin n={d.price} /> · lãi +{fmt(profit)}
                      {d.kitchen && <span className="ml-1 rounded-full bg-orange-100 px-1.5 font-bold text-orange-800">bếp</span>}
                    </p>
                  </div>
                  {locked ? (
                    <span className="shrink-0 rounded-full bg-stone-200 px-2 py-1 text-[11px] font-black text-stone-600">Cấp {d.level}</span>
                  ) : (
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button type="button" disabled={busy || room <= 0} className={btnBuy} onClick={() => void act({ action: "buy_fry", kind: d.id, qty: 1 }, undefined, `Đã thả 1 ${d.name}`)}>
                        Thả 1 <Coin n={d.fry} />
                      </button>
                      {full > 1 && (
                        <button type="button" disabled={busy} className={`${btnPlain} !px-2 !py-0.5 text-[11px]`} onClick={() => void act({ action: "buy_fry", kind: d.id, qty: full }, undefined, `Đã thả ${full} ${d.name}`)}>
                          Thả {full} con · {fmt(full * d.fry)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="font-semibold text-stone-600">
            Ao đang chứa tối đa <b className="text-stone-800">{pond.cap}</b> con (rộng nhất {POND.maxCap}). Mỗi lần mở rộng thêm {POND.capStep} chỗ.
          </p>
          {pond.nextCap ? (
            <button type="button" disabled={busy || lv < pond.nextCap.level} className={`${btnBuy} w-full justify-center`} onClick={() => void act({ action: "unlock" }, undefined, `Ao rộng thêm ${POND.capStep} chỗ`)}>
              {lv < pond.nextCap.level ? `Cần cấp ${pond.nextCap.level}` : "Mở rộng"} <Coin n={pond.nextCap.cost} />
            </button>
          ) : (
            <p className="font-bold text-emerald-700">Ao đã rộng hết cỡ.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function FishSheet({ fish, pond, t, sprite, busy, onClose, onRelease }: { fish: FishView; pond: PondDTO; t: number; sprite: SpriteFn; busy: boolean; onClose: () => void; onRelease: () => void }) {
  const d = FISH[fish.kind];
  const st = fishStage(fish, pond.fedUntil, t);
  const pct = fishPct(fish, pond.fedUntil, t) * 100;
  const left = fishLeftMs(fish, pond.fedUntil, t);
  const hungry = pond.fedUntil <= t;
  const bad = activePondEvents(pond.ev, t).length;
  return (
    <Sheet title={d.name} onClose={onClose}>
      <div className="flex items-center gap-3">
        <img src={sprite(fishSpriteId(d.id))} alt="" className="h-20 w-28 shrink-0 object-contain" />
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <p className="flex items-center gap-1.5 font-black text-stone-800">
            {FISH_STAGE_LABEL[st]} <Rarity d={d} />
          </p>
          <span className="block h-2.5 overflow-hidden rounded-full bg-stone-200">
            <span className="block h-full rounded-full bg-gradient-to-r from-sky-300 to-cyan-500" style={{ width: `${pct}%` }} />
          </span>
          <p className="font-semibold text-stone-600">{st === 3 ? "Đã trưởng thành, chạm để vớt" : hungry ? "Ao đang đói: cá ngừng lớn, cho ăn để lớn tiếp" : `Trưởng thành sau ${duration(left / 1000)} nếu ao còn no`}</p>
          <p className="font-semibold text-stone-600">
            Vớt được {Math.max(1, fishGross(d, bad) - (fish.stolen ?? 0))} phần × <Coin n={d.price} />
            {fish.stolen ? ` (bạn bè đã câu ${fish.stolen})` : ""}
          </p>
          {bad > 0 && <p className="font-bold text-amber-700">Ao có {bad} chỗ bẩn: mỗi chỗ chưa dọn trừ {Math.round(POND.eventPenalty * 100)}% sản lượng</p>}
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={busy}
          className={btnCoral}
          onClick={() => {
            if (window.confirm(`Thả ${d.name} về sông? Con cá sẽ rời ao, không hoàn tiền.`)) onRelease();
          }}
        >
          Thả về sông
        </button>
      </div>
    </Sheet>
  );
}

/** Sổ sưu tập: loài đã vớt được hiện màu, loài chưa gặp chỉ là bóng đen */
export function BookSheet({ pond, sprite, onClose }: { pond: PondDTO; sprite: SpriteFn; onClose: () => void }) {
  const seen = new Set(pond.seen);
  return (
    <Sheet title={`Sổ cá ${seen.size}/${FISH_LIST.length}`} onClose={onClose}>
      <p className="mb-2 text-xs font-semibold text-stone-500">Vớt được một loài lần đầu nhận EXP ×{POND.firstCatchExp}. Chép vàng may mắn chỉ có từ lưới mỗi ngày.</p>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {FISH_LIST.map((d) => {
          const ok = seen.has(d.id);
          return (
            <div key={d.id} className={`${card} flex flex-col items-center gap-0.5 p-1.5 text-center`}>
              <img src={sprite(fishSpriteId(d.id))} alt="" className={`h-10 w-14 object-contain ${ok ? "" : "brightness-0 opacity-25"}`} />
              <p className="w-full truncate text-[11px] font-black text-stone-800">{ok ? d.name : "???"}</p>
              {ok ? <Rarity d={d} /> : <span className="text-[10px] font-bold text-stone-400">{d.netOnly ? "Lưới may mắn" : `Cấp ${d.level}`}</span>}
            </div>
          );
        })}
      </div>
      <h3 className={sectionTitle}>Mẹo</h3>
      <ul className="list-disc space-y-1 pl-5 text-xs font-semibold text-stone-600">
        <li>Một lần cho ăn giữ ao no {POND.feedHours} giờ, dồn tối đa {POND.maxFedHours} giờ. Mỗi con ăn 1 lúa hoặc ngô trong kho, hết thì {POND.feedCoins} vàng.</li>
        <li>Rêu, rác, nước đục xuất hiện sau khi cho ăn; dọn trước khi vớt để không mất sản lượng.</li>
        <li>Bạn bè câu trộm được 1 phần mỗi con, chủ ao luôn giữ ít nhất {Math.round(POND.keepPct * 100)}%. Chó giữ nhà ở nông trại canh cả ao.</li>
      </ul>
    </Sheet>
  );
}
