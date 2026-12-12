"use client";

import { useState } from "react";
import { DISH_FEED_ENERGY, DRINK_LIST } from "../data/drinks";
import { FURNITURE } from "../data/furniture";
import { ACHIEVEMENT_BY_ID, DAILY_QUESTS, DIAMOND_CHEST } from "../data/quests";
import { RECIPES } from "../data/recipes";
import type { DailyReward, QuestsDTO, StaffView } from "../data/types";
import { drinkSvg, svgDataUrl } from "../art/svg";
import { fmt } from "./api";
import { btnBuy, btnGo, btnPlain, card, chip, sectionTitle } from "./cozy";
import { CoinIcon, DishIllustration, EnergyBoltIcon, FurnitureIllustration, GiftBoxIcon, IngredientIllustration } from "./GameIcons";
import { EnergyBar, Modal, Sheet } from "./Hud";
import { TrophyIcon } from "./icons";

function Bar({ value, goal }: { value: number; goal: number }) {
  const pct = goal ? Math.min(100, (value / goal) * 100) : 100;
  return (
    <span className="mt-1 block h-2 overflow-hidden rounded-full border border-[#3f2e21]/20 bg-stone-200">
      <span className="block h-full rounded-full bg-gradient-to-b from-amber-300 to-amber-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Bảng nhiệm vụ ngày + Rương Kim Cương + 12 thành tựu (đồ độc quyền vào kho) */
export function QuestsPanel({ quests, busy, onClose, onClaim }: { quests: QuestsDTO; busy: boolean; onClose: () => void; onClaim: (body: Record<string, unknown>) => void }) {
  const [tab, setTab] = useState<"daily" | "ach">("daily");
  const dailyLeft = quests.daily.filter((q) => q.progress >= q.goal && !q.claimed).length + (quests.chestReady && !quests.chestClaimed ? 1 : 0);
  const achLeft = quests.achievements.filter((a) => a.unlocked && !a.claimed).length;
  return (
    <Sheet title="Nhiệm vụ & Thành tựu" onClose={onClose}>
      <div className="mb-3 flex gap-1.5">
        <button type="button" className={chip(tab === "daily")} onClick={() => setTab("daily")}>
          Nhiệm vụ hôm nay{dailyLeft ? ` (${dailyLeft})` : ""}
        </button>
        <button type="button" className={chip(tab === "ach")} onClick={() => setTab("ach")}>
          Thành tựu{achLeft ? ` (${achLeft})` : ""}
        </button>
      </div>
      {tab === "daily" ? (
        <>
          <ul className="space-y-2">
            {DAILY_QUESTS.map((def) => {
              const q = quests.daily.find((d) => d.id === def.id) ?? { progress: 0, goal: def.goal, claimed: false };
              const done = q.progress >= q.goal;
              return (
                <li key={def.id} className={`${card} flex items-center gap-3 p-2.5`}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-black text-stone-800">{def.title}</span>
                    <span className="flex items-center gap-1 text-[11px] font-bold text-stone-500">
                      {fmt(Math.min(q.progress, q.goal))}/{fmt(q.goal)} · +{def.coins} <CoinIcon className="size-3.5" /> +{def.exp} EXP · 💎 +{def.gems}
                    </span>
                    <Bar value={q.progress} goal={q.goal} />
                  </span>
                  {q.claimed ? (
                    <span className="text-xs font-black text-emerald-600">Đã nhận</span>
                  ) : (
                    <button type="button" disabled={!done || busy} onClick={() => onClaim({ action: "quest", questId: def.id })} className={btnGo}>
                      Nhận
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className={`mt-3 flex items-center gap-3 rounded-2xl border-2 p-3 ${quests.chestReady && !quests.chestClaimed ? "gm-chest-ready border-sky-300 bg-sky-50" : "border-[#e7d5c0] bg-[#fffbf5]"}`}>
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-sky-200 to-indigo-300 ring-2 ring-white">
              <GiftBoxIcon className="size-11" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-black text-indigo-900">{DIAMOND_CHEST.title}</span>
              <span className="block text-xs font-semibold text-stone-500">
                Xong cả 5 nhiệm vụ: +{DIAMOND_CHEST.coins} · 💎 +{DIAMOND_CHEST.gems} vàng và {DIAMOND_CHEST.rare} nguyên liệu hiếm
              </span>
            </span>
            {quests.chestClaimed ? (
              <span className="text-xs font-black text-emerald-600">Đã mở</span>
            ) : (
              <button type="button" disabled={!quests.chestReady || busy} onClick={() => onClaim({ action: "chest" })} className={btnBuy}>
                Mở rương
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] font-semibold text-stone-400">Nhiệm vụ đổi mới lúc 0 giờ (giờ Việt Nam)</p>
        </>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {quests.achievements.map((a) => {
            const def = ACHIEVEMENT_BY_ID[a.id];
            if (!def) return null;
            const item = def.item ? FURNITURE[def.item] : null;
            return (
              <li key={a.id} className={`${card} flex items-center gap-2.5 p-2.5 ${a.unlocked ? "" : "opacity-90"}`}>
                <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${a.unlocked ? "bg-gradient-to-b from-amber-100 to-amber-300" : "bg-stone-100 grayscale"}`}>
                  {item ? <FurnitureIllustration def={item} className="size-11" /> : <TrophyIcon className="size-7 text-amber-700" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-black text-stone-800">{def.title}</span>
                  <span className="block text-[11px] font-semibold leading-snug text-stone-500">{def.description}</span>
                  <span className="block text-[11px] font-bold text-amber-800">{item ? `Thưởng: ${item.name} (độc quyền)` : `Thưởng: +${fmt(def.coins ?? 0)} vàng`}</span>
                  {!a.unlocked && <Bar value={a.progress} goal={a.goal} />}
                </span>
                {a.claimed ? (
                  <span className="text-xs font-black text-emerald-600">Đã nhận</span>
                ) : a.unlocked ? (
                  <button type="button" disabled={busy} onClick={() => onClaim({ action: "achievement", id: a.id })} className={btnGo}>
                    Nhận
                  </button>
                ) : (
                  <span className="text-[11px] font-black text-stone-400">
                    {fmt(Math.min(a.progress, a.goal))}/{fmt(a.goal)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}

function RewardLine({ r }: { r: DailyReward & { item?: string } }) {
  const item = r.item ? FURNITURE[r.item] : null;
  return (
    <span className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-black text-stone-700">
      {r.coins > 0 && (
        <span className="flex items-center gap-0.5">
          +{fmt(r.coins)} <CoinIcon className="size-4" />
        </span>
      )}
      {r.exp > 0 && <span>+{r.exp} EXP</span>}
      {r.ingredients.map((i) => (
        <span key={i.id} className="flex items-center gap-0.5">
          <IngredientIllustration id={i.id} className="size-5" />
          {i.qty}
        </span>
      ))}
      {item && <span>{item.name}</span>}
    </span>
  );
}

/** Ba hộp quà bí mật: chọn một, hộp đã chọn lật mở, hai hộp còn lại lật theo để xem mình bỏ lỡ gì */
export function MysteryGiftModal(props: { boxes: DailyReward[] | null; picked: number | null; busy: boolean; onPick: (i: 0 | 1 | 2) => void; onClose: () => void }) {
  const open = props.boxes !== null && props.picked !== null;
  return (
    <Modal onClose={open ? props.onClose : () => {}}>
      <div className="text-center">
        <h2 className="text-lg font-black text-rose-700">Hộp quà bí mật hôm nay</h2>
        <p className="mt-0.5 text-xs font-semibold text-stone-500">{open ? "Mai quay lại chọn tiếp nhé" : "Chọn 1 trong 3 hộp: vàng, đồ hiếm hay cân bằng?"}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {([0, 1, 2] as const).map((i) => {
            const flipped = open;
            const mine = props.picked === i;
            const r = props.boxes?.[i];
            return (
              <button
                key={i}
                type="button"
                disabled={open || props.busy}
                onClick={() => props.onPick(i)}
                className={`gm-flip relative h-36 [perspective:600px] ${flipped ? "is-flipped" : ""}`}
                style={{ ["--flip-delay" as string]: mine ? "0ms" : "450ms" }}
                aria-label={`Hộp quà ${i + 1}`}
              >
                <span className={`relative block size-full ${flipped ? "" : "gm-box-idle"}`} style={{ animationDelay: `${i * 0.25}s` }}>
                <span className="gm-flip-inner relative block size-full [transform-style:preserve-3d]">
                  <span className="absolute inset-0 grid place-items-center rounded-2xl border-b-4 border-rose-700 bg-gradient-to-b from-rose-300 to-pink-500 shadow-md [backface-visibility:hidden]">
                    <GiftBoxIcon className="size-16" />
                    <span className="absolute bottom-2 text-[11px] font-black text-white">Hộp {i + 1}</span>
                  </span>
                  <span
                    className={`absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl border-2 p-1.5 [backface-visibility:hidden] [transform:rotateY(180deg)] ${
                      mine ? "border-emerald-400 bg-emerald-50" : "border-[#e7d5c0] bg-stone-50 opacity-80"
                    }`}
                  >
                    <span className={`text-[10px] font-black uppercase ${mine ? "text-emerald-700" : "text-stone-400"}`}>{mine ? "Của bạn" : "Bỏ lỡ"}</span>
                    {r && <RewardLine r={r} />}
                  </span>
                </span>
                </span>
              </button>
            );
          })}
        </div>
        {open && (
          <button type="button" onClick={props.onClose} className={`${btnGo} mt-4 px-6 py-2 text-sm`}>
            Tuyệt vời
          </button>
        )}
      </div>
    </Modal>
  );
}

/** Thông báo nhận thưởng nhiệm vụ / thành tựu */
export function RewardModal({ title, reward, onClose }: { title: string; reward: DailyReward & { item?: string }; onClose: () => void }) {
  const item = reward.item ? FURNITURE[reward.item] : null;
  return (
    <Modal onClose={onClose}>
      <div className="text-center">
        <h2 className="text-lg font-black text-amber-800">{title}</h2>
        {item && (
          <div className="mx-auto mt-3 grid size-28 place-items-center rounded-3xl bg-gradient-to-b from-amber-100 to-amber-300 ring-4 ring-white">
            <FurnitureIllustration def={item} className="gm-pop size-24" />
          </div>
        )}
        {item && <p className="mt-2 text-sm font-black text-stone-800">{item.name} đã vào kho đồ</p>}
        <div className="mt-3">
          <RewardLine r={item ? { ...reward, item: undefined } : reward} />
        </div>
        <button type="button" onClick={onClose} className={`${btnGo} mt-4 px-6 py-2 text-sm`}>
          Nhận
        </button>
      </div>
    </Modal>
  );
}

function DrinkArt({ id, color, className = "size-9" }: { id: string; color: string; className?: string }) {
  return (
    <img
      key={id}
      src={`/game/sprites/dishes/${id}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      onError={(e) => {
        const el = e.currentTarget;
        if (el.dataset.fb) return;
        el.dataset.fb = "1";
        el.src = svgDataUrl(drinkSvg(color, 96));
      }}
      className={`inline-block shrink-0 object-contain ${className}`}
    />
  );
}

/** Popover cho nhân viên mệt: mua đồ uống hoặc cho ăn một suất trên quầy */
export function FeedPopover(props: {
  staff: StaffView;
  coins: number;
  piles: { recipeId: string; left: number }[];
  busy: boolean;
  onDrink: (drinkId: string) => void;
  onDish: (recipeId: string) => void;
  onRest: () => void;
  onClose: () => void;
}) {
  const s = props.staff;
  return (
    <Modal onClose={props.onClose}>
      <div>
        <h2 className="text-base font-black text-stone-800">{s.name} mệt rồi</h2>
        <div className="mt-1 flex items-center gap-2">
          <EnergyBoltIcon className="size-5" />
          <span className="flex-1">
            <EnergyBar value={s.energy} />
          </span>
          <span className="text-xs font-black text-stone-600">{Math.round(s.energy)}/100</span>
        </div>
        <p className={sectionTitle}>Đồ uống</p>
        <ul className="grid grid-cols-2 gap-1.5">
          {DRINK_LIST.map((d) => (
            <li key={d.id}>
              <button type="button" disabled={props.busy || props.coins < d.price} onClick={() => props.onDrink(d.id)} className={`${card} flex w-full items-center gap-2 p-2 text-left transition active:scale-[.98] disabled:opacity-50`}>
                <DrinkArt id={d.id} color={d.color} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-black text-stone-800">{d.name}</span>
                  <span className="flex items-center gap-1 text-[11px] font-bold text-stone-500">
                    +{d.energy} sức · {d.price} <CoinIcon className="size-3.5" />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className={sectionTitle}>Ăn món trên quầy (+{DISH_FEED_ENERGY} sức, mất 1 suất)</p>
        {props.piles.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {props.piles.map((p) => (
              <li key={p.recipeId}>
                <button type="button" disabled={props.busy} onClick={() => props.onDish(p.recipeId)} className={`${btnPlain} gap-1.5 py-1`}>
                  <DishIllustration id={p.recipeId} className="size-7" />
                  {RECIPES[p.recipeId]?.name ?? p.recipeId}
                  <span className="text-stone-400">×{p.left}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs font-semibold text-stone-500">Quầy đang trống.</p>
        )}
        <div className="mt-4 flex justify-between gap-2">
          <button type="button" disabled={props.busy} onClick={props.onRest} className={btnPlain}>
            {s.status === "RESTING" ? "Cho đi làm lại" : "Cho nghỉ ca"}
          </button>
          <button type="button" onClick={props.onClose} className={btnPlain}>
            Đóng
          </button>
        </div>
      </div>
    </Modal>
  );
}
