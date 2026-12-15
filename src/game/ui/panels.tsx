import { getCustomOutfits } from "../engine/textures";
"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { EXTERIOR_ITEMS, EXTERIOR_SLOTS, EXTERIOR_SLOT_LABEL, FLOOR2_UNLOCK, FLOOR_TILE_LIST, exteriorSlotKey } from "../data/exterior";
import { FURNITURE, FURNITURE_LIST, QUALITY_LABEL, SELL_RATE, WORLD_COLLECTIONS } from "../data/furniture";
import { INGREDIENTS } from "../data/ingredients";
import { DISH_OF_DAY, MAX_PRESETS, STAFF_HIRE_COST, STAFF_ROLE_LABEL, levelDef, nextExpansion } from "../data/levels";
import { CUISINE_LABEL, recipeCategory, MAX_DISH_LEVEL, RECIPES, RECIPE_LIST, dishLevel, dishNextIn, sellPrice } from "../data/recipes";
import { THEME_LIST } from "../data/themes";
import type { CookSlotView, DailyReward, ExteriorSlot, ExteriorState, EyeStyle, FurnitureKind, HairStyle, HatStyle, InventoryItem, LayoutPreset, Outfit, PlacedItem, PlayerView, RecipeDef, ShirtStyle, StaffRole, StaffView } from "../data/types";
import { HAIRS, defaultHairStyle, staffBase } from "../engine/look";
import { exteriorCost, floorTilesCost, layoutCost, menuLimit, missingFor, type Owned, type Pantry } from "../engine/rules";
import { duration, fmt } from "./api";
import { btnBig, btnBuy, btnCoral, btnGo, btnPlain, card, cardHot, chip, pastel, sectionTitle } from "./cozy";
import { CoinIcon, DishIllustration, FurnitureIllustration, IngredientIllustration } from "./GameIcons";
import { EnergyBar, Modal, Sheet } from "./Hud";
import { ChibiPreview } from "./ChibiPreview";
import { BoxIcon, RotateIcon } from "./icons";

const primary = btnGo;
const soft = btnPlain;
const ghost = btnPlain;

function Price({ n, sign = "" }: { n: number; sign?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {sign}
      {fmt(n)}
      <CoinIcon className="size-3.5" />
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className={sectionTitle}>{children}</h3>;
}

/* ───────── Thực đơn & Bếp ───────── */

export function MenuPanel(props: {
  level: number;
  coins: number;
  pantry: Pantry;
  mastery: Record<string, number>;
  onGoPantry: () => void;
  menuIds: string[];
  layout: PlacedItem[];
  slots: CookSlotView[];
  piles: { recipeId: string; left: number }[];
  now: number;
  focusStove: string | null;
  busy: boolean;
  onClose: () => void;
  onSaveMenu: (ids: string[]) => void;
  onCook: (stoveUid: string, recipeId: string) => void;
  onQueue: (stoveUid: string, recipeId: string) => void;
  onUnqueue: (stoveUid: string) => void;
  onCollect: (stoveUid: string) => void;
  onCollectAll?: () => void;
  onDiscard: (recipeId: string) => void;
  /** Món đặc biệt hôm nay (giá x1.8, EXP và độ thuần thục +50%) */
  dishOfDay: string | null;
}) {
  const [dishSearch, setDishSearch] = useState("");
  const [dishCuisine, setDishCuisine] = useState<string>("all");
  const filteredRecipes = RECIPE_LIST.filter((r) => {
    if (dishCuisine !== "all" && recipeCategory(r) !== dishCuisine) return false;
    if (dishSearch.trim() && !r.name.toLowerCase().includes(dishSearch.trim().toLowerCase())) return false;
    return true;
  });

  const [menu, setMenu] = useState(props.menuIds);
  const [open, setOpen] = useState<string | null>(props.focusStove);
  const max = menuLimit(props.level);
  const changed = menu.join() !== props.menuIds.join();
  const unlocked = filteredRecipes.filter((r) => r.unlockLevel <= props.level);
  const stoves = props.layout.filter((i) => FURNITURE[i.itemId]?.kind === "stove");
  const toggle = (id: string) => setMenu((m) => (m.includes(id) ? m.filter((x) => x !== id) : m.length >= max ? m : [...m, id]));
  const cookList = [...unlocked].sort((a, b) => Number(menu.includes(b.id)) - Number(menu.includes(a.id)));

  return (
    <Sheet title="Thực đơn & Bếp" onClose={props.onClose}>
      {props.dishOfDay && RECIPES[props.dishOfDay] && (
        <div className="mb-3 flex items-center gap-2.5 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-100 p-2.5">
          <span className="relative">
            <DishIllustration id={props.dishOfDay} className="size-12" />
            <CrownBadge className="absolute -right-2 -top-2 size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-black uppercase tracking-wider text-amber-700">Món đặc biệt hôm nay</span>
            <span className="block text-sm font-black text-stone-800">{RECIPES[props.dishOfDay].name}</span>
            <span className="block text-[11px] font-semibold text-stone-600">
              Giá x{DISH_OF_DAY.coins}, EXP và độ thuần thục +{Math.round((DISH_OF_DAY.exp - 1) * 100)}%
              {!menu.includes(props.dishOfDay) && props.level >= RECIPES[props.dishOfDay].unlockLevel ? " · chưa có trong thực đơn" : ""}
            </span>
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>Bếp ({stoves.length})</SectionTitle>
        {props.onCollectAll && stoves.some((s) => { const sl = props.slots.find((x) => x.stoveUid === s.uid); return sl && (sl.status === "READY" || sl.finishAt <= props.now); }) && (
          <button type="button" className={primary} disabled={props.busy} onClick={props.onCollectAll}>
            Bưng hết ra quầy
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {stoves.map((s, i) => {
          const def = FURNITURE[s.itemId]!;
          const slot = props.slots.find((x) => x.stoveUid === s.uid);
          const r = slot ? RECIPES[slot.recipeId] : undefined;
          const ready = slot && (slot.status === "READY" || slot.finishAt <= props.now);
          return (
            <li key={s.uid} className={`${slot ? cardHot : card} p-3`}>
              <div className="flex items-center gap-2">
                <p className="flex-1 text-sm font-black text-stone-800">
                  Bếp {i + 1} <span className="font-semibold text-stone-500">· {def.name}</span>
                </p>
                {(!slot || !slot.queuedRecipeId) && (
                  <button type="button" className={soft} onClick={() => setOpen(open === s.uid ? null : s.uid)}>
                    {open === s.uid ? "Đóng" : slot ? "Xếp hàng nấu tiếp" : "Chọn món nấu"}
                  </button>
                )}
              </div>
              {slot && r && (
                <div className="mt-2 flex items-center gap-3">
                  <DishIllustration id={r.id} className="gm-float size-14 drop-shadow-[0_3px_2px_rgba(63,46,33,.25)]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-stone-800">{r.name}</p>
                    {ready ? (
                      <p className="text-xs font-bold text-emerald-600">Đã chín · đầu bếp sẽ bưng ra quầy</p>
                    ) : (
                      <>
                        <span className="mt-1 block h-2.5 overflow-hidden rounded-full border border-[#3f2e21]/25 bg-stone-200">
                          <span className="block h-full rounded-full bg-gradient-to-b from-amber-300 to-orange-500" style={{ width: `${Math.min(100, ((props.now - slot.startedAt) / Math.max(1, slot.finishAt - slot.startedAt)) * 100)}%` }} />
                        </span>
                        <p className="mt-0.5 text-xs font-semibold text-stone-500">Còn {duration(Math.max(0, (slot.finishAt - props.now) / 1000))}</p>
                      </>
                    )}
                  </div>
                  {ready && (
                    <button type="button" className={primary} disabled={props.busy} onClick={() => props.onCollect(s.uid)}>
                      Bưng ra quầy
                    </button>
                  )}
                </div>
              )}
              {slot?.queuedRecipeId && RECIPES[slot.queuedRecipeId] && (
                <div className="mt-2 flex items-center gap-2 rounded-xl bg-teal-50 px-2 py-1.5 ring-1 ring-teal-200">
                  <DishIllustration id={slot.queuedRecipeId} className="size-8" />
                  <p className="min-w-0 flex-1 text-xs font-bold text-teal-900">
                    Nấu tiếp: {RECIPES[slot.queuedRecipeId].name}
                    <span className="block text-[11px] font-semibold text-teal-700">Tự bắt đầu khi mẻ này được bưng ra quầy</span>
                  </p>
                  <button type="button" className={ghost} disabled={props.busy} onClick={() => props.onUnqueue(s.uid)}>
                    Huỷ
                  </button>
                </div>
              )}
              {(!slot || !slot.queuedRecipeId) && open === s.uid && (
                <ul className="mt-2 grid grid-cols-2 gap-2">
                  {cookList.map((rc) => {
                    const missing = missingFor(props.pantry, rc.ingredientsReq);
                    return (
                      <RecipeRow key={rc.id} r={rc} speed={def.cookSpeed ?? 1} inMenu={menu.includes(rc.id)} special={rc.id === props.dishOfDay} cooked={props.mastery[rc.id] ?? 0} pantry={props.pantry}>
                        {missing.length ? (
                          <button type="button" className={`${btnBuy} ${btnBig}`} onClick={props.onGoPantry}>
                            Thiếu đồ
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`${btnGo} ${btnBig}`}
                            disabled={props.busy || props.coins < rc.costCoins}
                            onClick={() => {
                              if (slot) props.onQueue(s.uid, rc.id);
                              else props.onCook(s.uid, rc.id);
                              setOpen(null);
                            }}
                          >
                            {slot ? "Xếp hàng" : "Nấu"} <Price n={rc.costCoins} sign="-" />
                          </button>
                        )}
                      </RecipeRow>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <SectionTitle>Trên quầy ra món</SectionTitle>
      {props.piles.length ? (
        <ul className="space-y-1.5">
          {props.piles.map((p) => {
            const r = RECIPES[p.recipeId];
            if (!r) return null;
            return (
              <li key={p.recipeId} className={`${card} flex items-center gap-2 p-2`}>
                <DishIllustration id={r.id} className="size-11" />
                <p className="flex-1 text-sm font-bold text-stone-800">
                  {r.name} <span className="text-stone-500">· còn {p.left} suất</span>
                  {!menu.includes(r.id) && <span className="block text-[11px] font-semibold text-rose-600">Chưa có trong thực đơn, khách sẽ không gọi</span>}
                </p>
                <button
                  type="button"
                  className={ghost}
                  disabled={props.busy}
                  onClick={() => {
                    if (window.confirm(`Bỏ ${p.left} suất ${r.name} khỏi quầy?`)) props.onDiscard(r.id);
                  }}
                >
                  Bỏ
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-stone-500">Quầy trống. Nấu món, đầu bếp sẽ bưng ra đây.</p>
      )}

      <SectionTitle>
        Thực đơn hôm nay ({menu.length}/{max})
      </SectionTitle>

      <div className="space-y-1.5 rounded-2xl border border-[#e7d5c0] bg-amber-50/80 p-2">
        <div className="flex items-center gap-1.5">
          <input
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder="Tìm trong 108 món Á - Âu (phở, sushi, pizza...)"
            className="min-w-0 flex-1 rounded-xl border border-[#e7d5c0] bg-white px-2.5 py-1.5 text-xs font-bold text-stone-800 outline-none focus:border-amber-400"
          />
          <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[11px] font-black text-amber-900 ring-1 ring-[#e7d5c0]">
            {filteredRecipes.length} món
          </span>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setDishCuisine("all")}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black transition-all ${dishCuisine === "all" ? "bg-amber-500 text-white shadow-sm" : "bg-white text-stone-700 ring-1 ring-[#e7d5c0]"}`}
          >
            Tất cả
          </button>
          {(Object.entries(CUISINE_LABEL) as [string, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDishCuisine(id)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black transition-all ${dishCuisine === id ? "bg-amber-500 text-white shadow-sm" : "bg-white text-stone-700 ring-1 ring-[#e7d5c0]"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-2">
        {filteredRecipes.map((r) => {
          const locked = r.unlockLevel > props.level;
          const on = menu.includes(r.id);
          return (
            <RecipeRow key={r.id} r={r} speed={1} inMenu={on} locked={locked} special={r.id === props.dishOfDay} cooked={props.mastery[r.id] ?? 0}>
              {locked ? (
                <span className="block rounded-xl bg-stone-200 py-2 text-center text-xs font-black text-stone-500">Mở ở cấp {r.unlockLevel}</span>
              ) : (
                <button type="button" className={`${on ? btnCoral : btnPlain} ${btnBig}`} onClick={() => toggle(r.id)} disabled={!on && menu.length >= max}>
                  {on ? "Bỏ khỏi menu" : "Thêm vào menu"}
                </button>
              )}
            </RecipeRow>
          );
        })}
      </ul>
      {changed && (
        <div className="sticky bottom-0 -mx-3.5 mt-3 flex justify-end gap-2 border-t border-[#e7d5c0] bg-[#fffbf5] px-3.5 py-2">
          <button type="button" className={ghost} onClick={() => setMenu(props.menuIds)}>
            Hoàn tác
          </button>
          <button type="button" className={`${btnGo} ${btnBig}`} disabled={props.busy || !menu.length} onClick={() => props.onSaveMenu(menu)}>
            Lưu thực đơn
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** Thẻ sưu tầm của món: nửa trên minh họa trên nền phấn + cấp món, nửa dưới nguyên liệu, giá và nút lớn */
function RecipeRow(props: { r: RecipeDef; speed: number; inMenu: boolean; locked?: boolean; special?: boolean; cooked: number; pantry?: Pantry; children: React.ReactNode }) {
  const { r, speed, inMenu, locked, cooked, pantry, special } = props;
  const lv = dishLevel(cooked);
  const next = dishNextIn(cooked);
  return (
    <li
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 bg-[#fffbf5] ${locked ? "border-stone-200 opacity-60 grayscale" : inMenu ? "border-[#f9a8d4] shadow-[0_3px_0_#fbcfe8]" : "border-[#e7d5c0] shadow-[0_3px_0_#e7d5c0]"}`}
    >
      <div className="relative grid h-24 place-items-center border-b border-[#e7d5c0]" style={pastel(r.color)}>
        <DishIllustration id={r.id} className="size-[5.2rem] drop-shadow-[0_3px_2px_rgba(63,46,33,.25)]" label={r.name} />
        {!locked && (
          <span className="absolute left-1.5 top-1.5 rounded-md border-b-2 border-violet-800 bg-gradient-to-b from-violet-400 to-violet-600 px-1.5 text-[10px] font-black leading-4 text-white">
            Lv.{lv}
          </span>
        )}
        <span className="absolute right-1.5 top-1.5 rounded-full bg-stone-900/70 px-1.5 text-[10px] font-bold leading-4 text-white">{duration(r.cookSeconds * speed)}</span>
        {inMenu && !locked && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-rose-500 px-1.5 text-[9.5px] font-black leading-4 text-white">Đang bán</span>}
        {special && !locked && (
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full border-b-2 border-amber-700 bg-gradient-to-b from-yellow-300 to-amber-400 py-px pl-0.5 pr-1.5 text-[9.5px] font-black leading-4 text-amber-950">
            <CrownBadge className="size-3.5" />
            Món đặc biệt x{DISH_OF_DAY.coins}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-2">
        <p className="text-[13px] font-black leading-tight text-stone-800">{r.name}</p>
        <p className="flex flex-wrap items-center gap-x-1 text-[11px] font-bold text-stone-600">
          <span className="inline-flex items-center gap-0.5 text-amber-700">
            {fmt(Math.round(sellPrice(r, cooked) * (special ? DISH_OF_DAY.coins : 1)))}
            <CoinIcon className="size-3.5" />
          </span>
          /suất · {r.servings} suất
        </p>
        <ul className="flex flex-wrap gap-1">
          {Object.entries(r.ingredientsReq).map(([id, q]) => {
            const ing = INGREDIENTS[id];
            const have = pantry?.[id] ?? 0;
            const short = pantry && have < q;
            return (
              <li
                key={id}
                title={ing?.name ?? id}
                className={`inline-flex items-center gap-0.5 rounded-full py-px pl-px pr-1.5 text-[10px] font-black ring-1 ${short ? "bg-rose-50 text-rose-600 ring-rose-200" : "bg-white text-stone-600 ring-[#e7d5c0]"}`}
              >
                <IngredientIllustration id={id} className="size-[1.15rem]" />
                <span className="max-w-[4.5rem] truncate">{ing?.name ?? id}</span>
                {pantry ? `${have}/${q}` : `×${q}`}
              </li>
            );
          })}
        </ul>
        {!locked && <p className="text-[10px] font-bold text-violet-600">{lv >= MAX_DISH_LEVEL ? "Cấp tối đa" : `${next} mẻ nữa lên Lv.${lv + 1}`}</p>}
        <div className="mt-auto pt-1 [&>*]:w-full">{props.children}</div>
      </div>
    </li>
  );
}

/** Vương miện vàng nhỏ (món đặc biệt) */
function CrownBadge({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 20" className={className} aria-hidden>
      <path d="M2 17 L1 5 L7 10 L12 2 L17 10 L23 5 L22 17 Z" fill="#facc15" stroke="#a16207" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="12" cy="12.5" r="2" fill="#e11d48" />
    </svg>
  );
}

/* ───────── Trang trí & Kho ───────── */

export interface Draft extends Owned {
  layout: PlacedItem[];
  layoutFloor2: PlacedItem[];
  inventory: InventoryItem[];
  floorTiles: Record<string, string>;
  floorTilesFloor2: Record<string, string>;
  exterior: ExteriorState;
  activeFloor: 1 | 2;
  paintTileId: string | null;
  selected: string | null;
  ghost: PlacedItem | null;
  dragging: string | null;
}

export type PrevFull = Owned & {
  layoutFloor2: PlacedItem[];
  floorTiles: Record<string, string>;
  floorTilesFloor2: Record<string, string>;
  exterior: ExteriorState;
};

const KIND_LABEL: Record<FurnitureKind, string> = {
  door: "Cửa",
  stove: "Bếp",
  counter: "Quầy ra món",
  table: "Bàn",
  chair: "Ghế",
  trash: "Bồn rửa",
  rest: "Chỗ nghỉ nhân viên",
  stage: "Hoạt náo",
  decor: "Trang trí & Chia khu",
};

function buffs(f: (typeof FURNITURE_LIST)[number]) {
  const out: string[] = [];
  if (f.decorBonus) out.push(`+${f.decorBonus} Điểm đẹp`);
  if (f.patienceBonus) out.push(`+${f.patienceBonus}s Kiên nhẫn`);
  if (f.restEnergy) out.push(`+${f.restEnergy} Hồi sức`);
  if (f.cookSpeed && f.cookSpeed < 1) out.push(`Nấu nhanh ${Math.round((1 - f.cookSpeed) * 100)}%`);
  if (f.capacity && f.capacity > 1) out.push(`Bày ${f.capacity} món`);
  return out;
}

const TIER_BADGE: Record<string, string> = {
  common: "bg-stone-100 text-stone-600",
  fine: "bg-emerald-100 text-emerald-800",
  luxury: "bg-amber-100 text-amber-900",
  royal: "bg-purple-100 text-purple-900",
};

const SHOP_GROUPS = [
  ["all", "Tất cả"],
  ["kitchen", "Bếp & Quầy"],
  ["seating", "Bàn & Ghế"],
  ["decor", "Trang trí"],
  ["fun", "Giải trí & Nghỉ"],
] as const;

const strokeText: React.CSSProperties = {
  paintOrder: "stroke fill",
  WebkitTextStroke: "3px #2d2015",
  textShadow: "0 2px 0 rgba(45,32,21,0.45)",
};

const strokeTextGreen: React.CSSProperties = {
  paintOrder: "stroke fill",
  WebkitTextStroke: "3px #14532d",
  textShadow: "0 2px 0 rgba(20,83,45,0.45)",
};

const strokeTextAmber: React.CSSProperties = {
  paintOrder: "stroke fill",
  WebkitTextStroke: "3px #78350f",
  textShadow: "0 2px 0 rgba(120,53,15,0.45)",
};

function CartoonLockIcon({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <path
        d="M11 16v-4.5a7 7 0 0 1 14 0V16"
        fill="none"
        stroke="#2d2015"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M11 16v-4.5a7 7 0 0 1 14 0V16"
        fill="none"
        stroke="#94a3b8"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect
        x="7"
        y="15"
        width="22"
        height="17"
        rx="4"
        fill="url(#lockGrad)"
        stroke="#2d2015"
        strokeWidth="2.6"
      />
      <rect x="9.5" y="17" width="17" height="3.5" rx="1.5" fill="#fef08a" opacity="0.65" />
      <circle cx="18" cy="22.5" r="2.3" fill="#2d2015" />
      <path d="M18 24v3.5" stroke="#2d2015" strokeWidth="2.4" strokeLinecap="round" />
      <defs>
        <linearGradient id="lockGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function ShopGroupIcon({ id }: { id: string }) {
  switch (id) {
    case "kitchen":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <rect x="4" y="8" width="20" height="15" rx="3" fill="#f87171" stroke="#2d2015" strokeWidth="2.2" />
          <rect x="7" y="13" width="14" height="7" rx="1.5" fill="#fef3c7" stroke="#2d2015" strokeWidth="1.8" />
          <circle cx="9" cy="10.5" r="1.2" fill="#2d2015" />
          <circle cx="14" cy="10.5" r="1.2" fill="#2d2015" />
          <circle cx="19" cy="10.5" r="1.2" fill="#2d2015" />
          <path d="M9 5h10" stroke="#2d2015" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "seating":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <rect x="5" y="10" width="18" height="4.5" rx="2" fill="#f59e0b" stroke="#2d2015" strokeWidth="2.2" />
          <path d="M8 14.5V23M20 14.5V23M14 14.5V22" stroke="#2d2015" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M9 7h10" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "decor":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <path d="M14 21v-7" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M14 15c-5 0-7-3.5-6-7 3.5-1 6 1.5 6 7Z" fill="#4ade80" stroke="#2d2015" strokeWidth="2" />
          <path d="M14 14c5 0 7-3.5 6-7-3.5-1-6 1.5-6 7Z" fill="#22c55e" stroke="#2d2015" strokeWidth="2" />
          <path d="M9 19h10l-1.5 5h-7L9 19Z" fill="#fb923c" stroke="#2d2015" strokeWidth="2" />
        </svg>
      );
    case "fun":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <path
            d="M14 4l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L14 18.8 8.2 21.9l1.1-6.5-4.7-4.6 6.5-.9L14 4Z"
            fill="#facc15"
            stroke="#2d2015"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <rect x="4" y="4" width="8.5" height="8.5" rx="2" fill="#38bdf8" stroke="#2d2015" strokeWidth="2" />
          <rect x="15.5" y="4" width="8.5" height="8.5" rx="2" fill="#fb7185" stroke="#2d2015" strokeWidth="2" />
          <rect x="4" y="15.5" width="8.5" height="8.5" rx="2" fill="#4ade80" stroke="#2d2015" strokeWidth="2" />
          <rect x="15.5" y="15.5" width="8.5" height="8.5" rx="2" fill="#facc15" stroke="#2d2015" strokeWidth="2" />
        </svg>
      );
  }
}

function MainTabIcon({ id }: { id: "shop" | "exterior" | "tiles" | "inv" | "theme" | "plan" }) {
  switch (id) {
    case "shop":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <path d="M4 11l2-6h16l2 6H4Z" fill="#38bdf8" stroke="#2d2015" strokeWidth="2" strokeLinejoin="round" />
          <rect x="5.5" y="11" width="17" height="12" rx="1.5" fill="#fef3c7" stroke="#2d2015" strokeWidth="2" />
          <rect x="11" y="15" width="6" height="8" fill="#60a5fa" stroke="#2d2015" strokeWidth="1.8" />
        </svg>
      );
    case "exterior":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <path d="M3 13l11-8 11 8H3Z" fill="#f97316" stroke="#2d2015" strokeWidth="2" strokeLinejoin="round" />
          <rect x="6" y="13" width="16" height="10" fill="#fde68a" stroke="#2d2015" strokeWidth="2" />
          <rect x="11.5" y="16" width="5" height="7" fill="#92400e" stroke="#2d2015" strokeWidth="1.6" />
        </svg>
      );
    case "tiles":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <path d="M14 4l10 6-10 6L4 10l10-6Z" fill="#a78bfa" stroke="#2d2015" strokeWidth="2" strokeLinejoin="round" />
          <path d="M4 15l10 6 10-6" fill="none" stroke="#2d2015" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "inv":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <path d="M4 11l10-6 10 6v12H4V11Z" fill="#cbd5e1" stroke="#2d2015" strokeWidth="2" strokeLinejoin="round" />
          <rect x="8.5" y="14" width="11" height="9" fill="#64748b" stroke="#2d2015" strokeWidth="1.8" />
          <rect x="11" y="17" width="6" height="6" fill="#e2e8f0" stroke="#2d2015" strokeWidth="1.5" />
        </svg>
      );
    case "theme":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <circle cx="14" cy="14" r="9.5" fill="#fde68a" stroke="#2d2015" strokeWidth="2" />
          <circle cx="10.5" cy="11" r="2" fill="#ef4444" />
          <circle cx="15.5" cy="9.5" r="2" fill="#3b82f6" />
          <circle cx="18.5" cy="14" r="2" fill="#22c55e" />
          <circle cx="13" cy="17.5" r="2" fill="#a855f7" />
        </svg>
      );
    case "plan":
      return (
        <svg viewBox="0 0 28 28" className="size-5 shrink-0" aria-hidden>
          <rect x="4.5" y="5.5" width="19" height="17" rx="2.5" fill="#60a5fa" stroke="#2d2015" strokeWidth="2" />
          <path d="M9 10h10M9 14h6M9 18h10" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function BuildPanel(props: {
  draft: Draft;
  prev: PrevFull;
  level: number;
  coins: number;
  gems: number;
  floors: number;
  errors: string[];
  busy: boolean;
  onBuy: (itemId: string) => void;
  onPlace: (uid: string) => void;
  onTheme: (kind: "floor" | "wall" | "both", id: string) => void;
  onExterior: (slot: ExteriorSlot, id: string) => void;
  onPaintMode: (tileId: string | null) => void;
  onSwitchFloor: (f: 1 | 2) => void;
  onUnlockFloor2: () => void;
  onDeselect: () => void;
  onSave: () => void;
  onCancel: () => void;
  gridSize: number;
  presets: LayoutPreset[];
  friendCount: number | null;
  onStoreAll: () => void;
  onApplyPreset: (slot: number) => void;
  onSavePreset: (slot: number, name: string) => void;
  onDeletePreset: (slot: number) => void;
  onExpand: (currency: "coins" | "gems") => void;
}) {
  void TIER_BADGE;
  const [showFilters, setShowFilters] = useState(false);
  const [tab, setTab] = useState<"shop" | "exterior" | "tiles" | "inv" | "theme" | "plan">("shop");
  const [extSlot, setExtSlot] = useState<ExteriorSlot>("roof");
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [colFilter, setColFilter] = useState<string>("all");
  const [groupFilter, setGroupFilter] = useState<(typeof SHOP_GROUPS)[number][0]>("all");
  const [currFilter, setCurrFilter] = useState<"all" | "coins" | "gems">("all");
  const [pageSize, setPageSize] = useState(32);
  const { draft } = props;

  const itemCost = layoutCost(
    { layout: [...props.prev.layout, ...props.prev.layoutFloor2], inventory: props.prev.inventory, wallTheme: props.prev.wallTheme, floorTheme: props.prev.floorTheme },
    { layout: [...draft.layout, ...draft.layoutFloor2], inventory: draft.inventory, wallTheme: draft.wallTheme, floorTheme: draft.floorTheme },
    props.level,
  );
  const tCost1 = floorTilesCost(props.prev.floorTiles, draft.floorTiles, props.level, props.gridSize);
  const tCost2 = props.floors >= 2 ? floorTilesCost(props.prev.floorTilesFloor2, draft.floorTilesFloor2, props.level, props.gridSize) : { ok: true, errors: [], cost: 0 };
  const extCost = exteriorCost(props.prev.exterior, draft.exterior, props.level);
  const totalDelta = itemCost.delta - tCost1.cost - tCost2.cost - extCost.cost;
  const totalDeltaGems = (itemCost.deltaGems ?? 0) - (extCost.gemCost ?? 0);
  const costOk = itemCost.ok && tCost1.ok && tCost2.ok && extCost.ok;
  const firstCostErr = itemCost.errors[0] ?? tCost1.errors[0] ?? tCost2.errors[0] ?? extCost.errors[0];
  const after = props.coins + totalDelta;
  const afterGems = props.gems + totalDeltaGems;

  const activeLayout = draft.activeFloor === 2 ? draft.layoutFloor2 : draft.layout;
  const sel = draft.selected ? activeLayout.find((i) => i.uid === draft.selected) : null;
  const selDef = sel ? FURNITURE[sel.itemId] : null;
  const hasActiveFilter = Boolean(search.trim() || colFilter !== "all" || currFilter !== "all");
  const errorMsg =
    props.errors[0] ??
    (!costOk ? firstCostErr : undefined) ??
    (afterGems < 0 ? `Không đủ Kim Cương (cần ${-totalDeltaGems} 💎, đang có ${props.gems} 💎).` : undefined);
  const saveDisabled = props.busy || after < 0 || afterGems < 0 || !costOk || props.errors.length > 0;

  const switchTab = (next: typeof tab) => {
    setTab(next);
    setCollapsed(false);
    if (next !== "tiles" && draft.paintTileId !== null) props.onPaintMode(null);
  };

  const scrollStrip = (btn: HTMLButtonElement, delta: number) => {
    const ul = btn.parentElement?.querySelector("ul");
    if (ul) ul.scrollBy({ left: delta, behavior: "smooth" });
  };

  const q = search.trim().toLowerCase();
  const filteredShop = FURNITURE_LIST.filter((f) => {
    if (!f.buyable || f.kind === "door") return false;
    if (draft.activeFloor === 2 && (f.kind === "stove" || f.kind === "counter" || f.kind === "trash")) return false;
    if (colFilter === "base" && f.collection) return false;
    if (colFilter !== "all" && colFilter !== "base" && f.collection !== colFilter) return false;
    if (groupFilter === "kitchen" && f.kind !== "stove" && f.kind !== "counter" && f.kind !== "trash") return false;
    if (groupFilter === "seating" && f.kind !== "table" && f.kind !== "chair") return false;
    if (groupFilter === "decor" && f.kind !== "decor") return false;
    if (groupFilter === "fun" && f.kind !== "stage" && f.kind !== "rest") return false;
    const isGem = !!(f.gemPrice && f.gemPrice > 0);
    if (currFilter === "gems" && !isGem) return false;
    if (currFilter === "coins" && isGem) return false;
    if (q && !f.name.toLowerCase().includes(q) && !f.description.toLowerCase().includes(q)) return false;
    return true;
  });

  const mainTabs: readonly [typeof tab, string][] = [
    ["shop", "Cửa hàng"],
    ["exterior", "Mặt tiền"],
    ["tiles", "Lát sàn"],
    ["inv", `Kho (${draft.inventory.length})`],
    ["theme", "Chủ đề"],
    ["plan", "Tầng"],
  ];

  return (
    <section className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[940px] flex-col px-1.5 pb-[max(env(safe-area-inset-bottom),0.45rem)] sm:bottom-2 sm:px-3">
      {errorMsg && (
        <div className="pointer-events-auto mx-auto mb-1.5 rounded-full border-2 border-[#7f1d1d] bg-gradient-to-b from-rose-500 to-rose-600 px-3.5 py-1 text-xs font-black text-white shadow-md">
          ⚠ {errorMsg}
        </div>
      )}

      {/* Tầng 1: Tab nhô mép trên + cụm nút Lưu (tích xanh) / Huỷ nổi góc phải */}
      <div className="flex items-end justify-between gap-2 px-1.5 sm:px-3">
        <div className="pointer-events-auto flex items-end gap-1 overflow-x-auto pt-1">
          {!sel &&
            mainTabs.map(([id, label]) => {
              const active = tab === id && !collapsed;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchTab(id)}
                  className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 rounded-t-2xl border-[3px] px-2.5 transition-all sm:px-3 ${
                    active
                      ? "-mb-[3px] z-20 border-[#c9b396] border-b-0 bg-[#fffcf7] pb-2 pt-1.5 text-amber-950 shadow-[0_-3px_8px_rgba(63,46,33,0.12)]"
                      : "mb-0.5 border-[#5c4838] bg-gradient-to-b from-[#f8efe2] to-[#dfd0bc] py-1 text-stone-700 shadow-[0_2px_0_#5c4838] hover:brightness-105"
                  }`}
                >
                  <MainTabIcon id={id} />
                  <span className="hidden text-[11px] font-black sm:inline">{label}</span>
                  {id === "inv" && draft.inventory.length > 0 && (
                    <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-black text-white sm:hidden">
                      {draft.inventory.length}
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        <div className="pointer-events-auto mb-1.5 flex shrink-0 items-center gap-1.5">
          {props.floors >= 2 && (
            <div className="flex items-center gap-1 rounded-xl border-2 border-[#5c4838] bg-[#fff9ee]/95 p-0.5 shadow-sm">
              {([1, 2] as const).map((fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => props.onSwitchFloor(fl)}
                  className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-black transition ${
                    draft.activeFloor === fl
                      ? "bg-amber-500 text-white shadow-inner"
                      : "text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  T{fl}
                </button>
              ))}
            </div>
          )}

          {/* Viên hiển thị chi phí thay đổi */}
          <div className="hidden items-center gap-1.5 rounded-xl border-2 border-[#5c4838] bg-[#fff9ee]/95 px-2.5 py-1 text-[11px] font-black text-stone-700 shadow-sm md:flex">
            {totalDelta === 0 && totalDeltaGems === 0 ? (
              <span className="text-emerald-700">Miễn phí</span>
            ) : (
              <>
                {totalDelta !== 0 && (
                  <span className={totalDelta < 0 ? "text-amber-800" : "text-emerald-700"}>
                    {totalDelta < 0 ? "−" : "+"}
                    <Price n={Math.abs(totalDelta)} />
                  </span>
                )}
                {totalDeltaGems < 0 && (
                  <span className={afterGems < 0 ? "text-rose-600" : "text-sky-700"}>
                    −{Math.abs(totalDeltaGems)}💎
                  </span>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Mở bảng trang trí" : "Thu gọn bảng"}
            className="grid size-9 cursor-pointer place-items-center rounded-xl border-[3px] border-[#5c4838] bg-gradient-to-b from-[#fffbeb] to-[#fde68a] text-xs font-black text-amber-950 shadow-[0_3px_0_#5c4838] active:translate-y-0.5 active:shadow-none"
          >
            {collapsed ? "▲" : "▼"}
          </button>

          <button
            type="button"
            onClick={props.onCancel}
            disabled={props.busy}
            title="Huỷ thay đổi"
            className="grid size-9 cursor-pointer place-items-center rounded-xl border-[3px] border-[#7f1d1d] bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-sm font-black text-white shadow-[0_3px_0_#7f1d1d] hover:brightness-105 active:translate-y-0.5 active:shadow-none disabled:opacity-50"
          >
            ✕
          </button>

          {/* Nút Tích Xanh 3D Lưu quán giống ảnh mẫu */}
          <button
            type="button"
            onClick={props.onSave}
            disabled={saveDisabled}
            title="Lưu quán"
            className="grid h-10 w-12 cursor-pointer place-items-center rounded-2xl border-[3px] border-[#14532d] bg-gradient-to-b from-[#4ade80] via-[#22c55e] to-[#16a34a] text-white shadow-[0_4px_0_#14532d,inset_0_2px_0_rgba(255,255,255,0.55)] hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#14532d] disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale"
          >
            <svg viewBox="0 0 28 28" className="size-7 drop-shadow-[0_1.5px_0_rgba(20,83,45,0.7)]" aria-hidden>
              <path
                d="M6 14.5l5.5 5.5L22.5 8.5"
                fill="none"
                stroke="#ffffff"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Tầng 2 & 3: Khung Dock Trắng Kem bo tròn kiểu Game 2D */}
      {!collapsed && (
        <div className="pointer-events-auto relative z-10 flex max-h-[46dvh] flex-col overflow-hidden rounded-3xl border-[3px] border-[#c9b396] bg-[#fffcf7] shadow-[0_10px_28px_rgba(45,32,21,0.28),inset_0_3px_0_#ffffff] sm:max-h-[42vh]">
          {sel && selDef ? (
            <div className="flex items-center gap-3 px-4 py-2.5">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-[#c9b396] bg-amber-50">
                <FurnitureIllustration def={selDef} className="size-10" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-stone-800">{selDef.name}</p>
                <p className="truncate text-xs font-bold text-stone-500">Kéo để di chuyển · Xoay, cất kho, bán ở thanh nổi</p>
              </div>
              <button type="button" className={ghost} onClick={props.onDeselect}>
                Xong
              </button>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 sm:px-3">
              {tab === "shop" && (
                <div className="space-y-1.5">
                  {/* Hàng Icon Danh mục con + Nút Lọc mép trái */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowFilters((v) => !v)}
                      title="Tìm kiếm & Lọc theo vùng"
                      className={`relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-2xl border-[2.5px] transition active:scale-95 ${
                        showFilters || hasActiveFilter
                          ? "border-[#92400e] bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow-[0_2px_0_#92400e]"
                          : "border-[#8b7355] bg-gradient-to-b from-[#f8f3eb] to-[#e5d9c8] text-stone-700 shadow-[0_2px_0_#8b7355]"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
                        <circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
                        <path d="M15 15l4.5 4.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                      </svg>
                      {hasActiveFilter && (
                        <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-rose-500" />
                      )}
                    </button>

                    <div className="flex flex-1 items-center gap-2 overflow-x-auto px-1 py-1">
                      {SHOP_GROUPS.map(([id, label]) => {
                        const active = groupFilter === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            title={label}
                            onClick={() => {
                              setGroupFilter(id);
                              setPageSize(32);
                            }}
                            className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[2.5px] px-2.5 py-1 transition-all ${
                              active
                                ? "scale-105 border-[#b45309] bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f59e0b] text-amber-950 shadow-[0_0_0_3px_rgba(250,204,21,0.45),0_2px_0_#b45309]"
                                : "border-[#b8a388] bg-gradient-to-b from-[#ffffff] to-[#f3eadb] text-stone-700 hover:border-amber-400"
                            }`}
                          >
                            <ShopGroupIcon id={id} />
                            <span className="hidden text-[11px] font-black md:inline">{label}</span>
                          </button>
                        );
                      })}
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
                            setColFilter("all");
                            setCurrFilter("all");
                            setPageSize(32);
                          }}
                          className="ml-auto shrink-0 cursor-pointer rounded-full border-2 border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100"
                        >
                          Xoá lọc
                        </button>
                      )}
                    </div>

                    <div className="hidden shrink-0 items-center gap-1 rounded-xl border-2 border-[#e2d4c0] bg-amber-50/80 px-2 py-1 text-[11px] font-black text-amber-900 sm:flex">
                      <span>{filteredShop.length} món</span>
                    </div>
                  </div>

                  {/* Thanh lọc mở rộng khi bấm kính lúp */}
                  {showFilters && (
                    <div className="space-y-1.5 rounded-2xl border-2 border-[#e2d4c0] bg-amber-50/75 p-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          value={search}
                          onChange={(e) => {
                            setSearch(e.target.value);
                            setPageSize(32);
                          }}
                          placeholder="Tìm nội thất, phong cách (Nhật, VIP, bếp...)"
                          className="min-w-0 flex-1 rounded-xl border-2 border-[#d8c4a8] bg-white px-2.5 py-1 text-xs font-bold text-stone-800 outline-none focus:border-amber-500"
                        />
                        <select
                          value={currFilter}
                          onChange={(e) => {
                            setCurrFilter(e.target.value as "all" | "coins" | "gems");
                            setPageSize(32);
                          }}
                          className="rounded-xl border-2 border-[#d8c4a8] bg-white px-2 py-1 text-xs font-black text-stone-700 outline-none"
                        >
                          <option value="all">Vàng & 💎</option>
                          <option value="coins">Chỉ Vàng</option>
                          <option value="gems">Chỉ 💎</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        <button type="button" onClick={() => { setColFilter("all"); setPageSize(32); }} className={`${chip(colFilter === "all")} shrink-0`}>
                          Mọi vùng
                        </button>
                        <button type="button" onClick={() => { setColFilter("base"); setPageSize(32); }} className={`${chip(colFilter === "base")} shrink-0`}>
                          Cơ bản
                        </button>
                        {WORLD_COLLECTIONS.map((c) => (
                          <button key={c.id} type="button" onClick={() => { setColFilter(c.id); setPageSize(32); }} className={`${chip(colFilter === c.id)} shrink-0`}>
                            {c.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Dải ô vật phẩm vuông 2D + 2 mũi tên cam */}
                  {filteredShop.length === 0 ? (
                    <p className="py-6 text-center text-xs font-bold text-stone-500">Không tìm thấy món phù hợp bộ lọc hiện tại.</p>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Cuộn trái"
                        onClick={(e) => scrollStrip(e.currentTarget, -320)}
                        className="hidden size-9 shrink-0 cursor-pointer place-items-center transition hover:scale-110 active:scale-95 sm:grid"
                      >
                        <svg viewBox="0 0 28 32" className="size-7 drop-shadow-sm" aria-hidden>
                          <path
                            d="M21 5L6 16l15 11V5Z"
                            fill="url(#arrowOrangeL)"
                            stroke="#7c2d12"
                            strokeWidth="2.8"
                            strokeLinejoin="round"
                          />
                          <defs>
                            <linearGradient id="arrowOrangeL" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#fde047" />
                              <stop offset="100%" stopColor="#f97316" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </button>

                      <ul className="flex flex-1 flex-nowrap items-center gap-2.5 overflow-x-auto px-1 pb-2 pt-3 snap-x">
                        {filteredShop.slice(0, pageSize).map((f) => {
                          const locked = f.unlockLevel > props.level;
                          const isGem = !!(f.gemPrice && f.gemPrice > 0);
                          const isFree = !isGem && f.price === 0;
                          const statHint = [f.tier ? QUALITY_LABEL[f.tier] : "", ...buffs(f)].filter(Boolean).join(" · ");
                          const tip = `${f.name}${statHint ? ` (${statHint})` : ""} — ${f.description}`;
                          return (
                            <li key={f.id} className="shrink-0 snap-start">
                              <button
                                type="button"
                                title={tip}
                                disabled={locked}
                                onClick={() => !locked && props.onBuy(f.id)}
                                className={`group relative flex h-[92px] w-[92px] flex-col items-center justify-center rounded-2xl border-[3px] transition-all sm:h-[98px] sm:w-[98px] ${
                                  locked
                                    ? "cursor-not-allowed border-[#64748b] bg-gradient-to-b from-[#e2e8f0] via-[#cbd5e1] to-[#b8c4d4]"
                                    : isGem
                                      ? "cursor-pointer border-[#0284c7] bg-gradient-to-b from-[#e0f2fe] via-[#bae6fd] to-[#7dd3fc] shadow-[0_3px_0_#0369a1,inset_0_3px_0_rgba(255,255,255,0.85)] hover:-translate-y-0.5 active:translate-y-0.5"
                                      : "cursor-pointer border-[#64748b] bg-gradient-to-b from-[#f8fafc] via-[#e2e8f0] to-[#cbd5e1] shadow-[0_3px_0_#475569,inset_0_3px_0_rgba(255,255,255,0.9)] hover:-translate-y-0.5 hover:border-[#f59e0b] active:translate-y-0.5"
                                }`}
                              >
                                {/* Vệt sáng bóng kiểu ô game 2D */}
                                <span
                                  className="pointer-events-none absolute inset-1 overflow-hidden rounded-xl"
                                  aria-hidden
                                >
                                  <span
                                    className="absolute -left-3 -top-3 h-10 w-24 -rotate-12 opacity-40"
                                    style={pastel(f.colors.main)}
                                  />
                                  <span className="absolute bottom-1 right-1.5 h-3 w-6 rounded-full bg-white/60 blur-[1px]" />
                                </span>

                                {/* Nhãn giá tiền / Free nổi góc trên phải */}
                                <span
                                  style={isFree ? strokeTextGreen : strokeText}
                                  className={`pointer-events-none absolute -right-1.5 -top-3 z-20 flex items-center gap-0.5 text-[13px] font-black tracking-tight ${
                                    isFree ? "text-[#4ade80]" : isGem ? "text-[#7dd3fc]" : "text-white"
                                  }`}
                                >
                                  {isFree ? (
                                    "Free"
                                  ) : isGem ? (
                                    <>💎{f.gemPrice}</>
                                  ) : (
                                    <>
                                      <span className="inline-block size-3.5 rounded-full border border-[#78350f] bg-gradient-to-b from-yellow-300 to-amber-500 shadow-xs" />
                                      {fmt(f.price)}
                                    </>
                                  )}
                                </span>

                                {/* Hình minh họa món đồ rõ nét ở giữa */}
                                <FurnitureIllustration
                                  def={f}
                                  className={`relative z-10 size-14 transition-transform duration-150 sm:size-15 ${
                                    locked ? "opacity-55 grayscale" : "group-hover:scale-110"
                                  }`}
                                />

                                {/* Tên gọn 1 dòng ở mép đáy */}
                                <span className="relative z-10 -mt-0.5 w-full truncate px-1.5 text-center text-[10px] font-black text-stone-800/90">
                                  {f.name}
                                </span>

                                {/* Ổ khóa vàng + cấp độ nếu chưa mở */}
                                {locked && (
                                  <>
                                    <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 z-20">
                                      <CartoonLockIcon className="size-8 drop-shadow-sm" />
                                    </span>
                                    <span
                                      style={strokeTextAmber}
                                      className="pointer-events-none absolute -bottom-2 -right-1 z-20 text-[11px] font-black text-[#fde047]"
                                    >
                                      Lv.{f.unlockLevel}
                                    </span>
                                  </>
                                )}
                              </button>
                            </li>
                          );
                        })}

                        {filteredShop.length > pageSize && (
                          <li className="shrink-0 snap-start">
                            <button
                              type="button"
                              onClick={() => setPageSize((n) => n + 32)}
                              className="flex h-[92px] w-[92px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] border-dashed border-amber-400 bg-amber-50 text-center text-xs font-black text-amber-900 hover:bg-amber-100 sm:h-[98px] sm:w-[98px]"
                            >
                              <span className="text-xl leading-none">+</span>
                              <span>Xem thêm</span>
                              <span className="text-[10px] font-bold text-amber-700">({filteredShop.length - pageSize})</span>
                            </button>
                          </li>
                        )}
                      </ul>

                      <button
                        type="button"
                        aria-label="Cuộn phải"
                        onClick={(e) => scrollStrip(e.currentTarget, 320)}
                        className="hidden size-9 shrink-0 cursor-pointer place-items-center transition hover:scale-110 active:scale-95 sm:grid"
                      >
                        <svg viewBox="0 0 28 32" className="size-7 drop-shadow-sm" aria-hidden>
                          <path
                            d="M7 5l15 11L7 27V5Z"
                            fill="url(#arrowOrangeR)"
                            stroke="#7c2d12"
                            strokeWidth="2.8"
                            strokeLinejoin="round"
                          />
                          <defs>
                            <linearGradient id="arrowOrangeR" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#fde047" />
                              <stop offset="100%" stopColor="#f97316" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {tab === "exterior" && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {(["door", ...EXTERIOR_SLOTS.filter((s) => s !== "door")] as ExteriorSlot[]).map((s) => (
                      <button key={s} type="button" onClick={() => setExtSlot(s)} className={`${chip(extSlot === s)} shrink-0`}>
                        {s === "door" ? "Cửa chính (Trang trí)" : EXTERIOR_SLOT_LABEL[s]}
                      </button>
                    ))}
                  </div>
                  <ul className="flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 pb-2 pt-3 snap-x">
                    {Object.values(EXTERIOR_ITEMS)
                      .filter((x) => x.slot === extSlot)
                      .map((x) => {
                        const locked = x.unlockLevel > props.level;
                        const equipped = draft.exterior[exteriorSlotKey(extSlot)] === x.id;
                        const owned = props.prev.exterior.owned.includes(x.id);
                        return (
                          <li key={x.id} className="shrink-0 snap-start">
                            <button
                              type="button"
                              title={x.description}
                              disabled={locked}
                              onClick={() => !locked && props.onExterior(extSlot, x.id)}
                              className={`relative flex h-[92px] w-[104px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[3px] p-1.5 transition-all ${
                                locked
                                  ? "cursor-not-allowed border-[#64748b] bg-slate-200"
                                  : equipped
                                    ? "cursor-pointer border-[#16a34a] bg-emerald-50 shadow-[0_3px_0_#15803d]"
                                    : "cursor-pointer border-[#64748b] bg-gradient-to-b from-white to-slate-200 shadow-[0_3px_0_#475569] hover:-translate-y-0.5"
                              }`}
                            >
                              {equipped && (
                                <span className="absolute -left-1.5 -top-2 z-20 grid size-6 place-items-center rounded-lg border-2 border-[#14532d] bg-[#22c55e] text-[11px] font-black text-white">
                                  ✓
                                </span>
                              )}
                              <span
                                style={owned ? strokeTextGreen : strokeText}
                                className={`absolute -right-1 -top-3 z-20 text-[12px] font-black ${
                                  owned ? "text-[#4ade80]" : x.gemPrice ? "text-[#7dd3fc]" : "text-white"
                                }`}
                              >
                                {owned ? "Đã có" : x.gemPrice ? `💎${x.gemPrice}` : fmt(x.price)}
                              </span>
                              <span className={`grid h-10 w-16 grid-cols-3 overflow-hidden rounded-xl border-2 border-[#2d2015] ${locked ? "opacity-50 grayscale" : ""}`} aria-hidden>
                                <span style={{ background: x.colors.main }} />
                                <span style={{ background: x.colors.top }} />
                                <span style={{ background: x.colors.accent }} />
                              </span>
                              <span className="w-full truncate text-center text-[10.5px] font-black text-stone-800">{x.name}</span>
                              {locked && (
                                <>
                                  <span className="absolute -bottom-1.5 -left-1.5 z-20">
                                    <CartoonLockIcon className="size-7" />
                                  </span>
                                  <span style={strokeTextAmber} className="absolute -bottom-2 -right-1 z-20 text-[11px] font-black text-[#fde047]">
                                    Lv.{x.unlockLevel}
                                  </span>
                                </>
                              )}
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              )}

              {tab === "tiles" && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                    <span>{draft.paintTileId !== null ? "Chạm hoặc kéo trên sàn quán để lát gạch từng ô!" : "Chọn mẫu gạch rồi chạm lên từng ô sàn."}</span>
                    <div className="flex items-center gap-1">
                      {draft.paintTileId !== null && (
                        <button type="button" className={`${ghost} !py-0.5 !text-[11px]`} onClick={() => props.onPaintMode(null)}>
                          Tắt cọ
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${draft.paintTileId === "" ? btnCoral : soft} !py-0.5 !text-[11px]`}
                        onClick={() => props.onPaintMode(draft.paintTileId === "" ? null : "")}
                      >
                        {draft.paintTileId === "" ? "Đang tẩy gạch" : "Tẩy mặc định"}
                      </button>
                    </div>
                  </div>
                  <ul className="flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 pb-2 pt-3 snap-x">
                    {FLOOR_TILE_LIST.map((t) => {
                      const locked = t.unlockLevel > props.level;
                      const active = draft.paintTileId === t.id;
                      return (
                        <li key={t.id} className="shrink-0 snap-start">
                          <button
                            type="button"
                            title={t.description}
                            disabled={locked}
                            onClick={() => !locked && props.onPaintMode(active ? null : t.id)}
                            className={`relative flex h-[88px] w-[94px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] p-1.5 transition-all ${
                              locked
                                ? "cursor-not-allowed border-[#64748b] bg-slate-200"
                                : active
                                  ? "cursor-pointer border-[#16a34a] bg-emerald-50 shadow-[0_3px_0_#15803d]"
                                  : "cursor-pointer border-[#64748b] bg-gradient-to-b from-white to-slate-200 shadow-[0_3px_0_#475569] hover:-translate-y-0.5"
                            }`}
                          >
                            {active && (
                              <span className="absolute -left-1.5 -top-2 z-20 grid size-6 place-items-center rounded-lg border-2 border-[#14532d] bg-[#22c55e] text-[11px] font-black text-white">
                                ✓
                              </span>
                            )}
                            <span style={strokeText} className="absolute -right-1 -top-3 z-20 text-[12px] font-black text-white">
                              {fmt(t.price)}/ô
                            </span>
                            <span className={`grid size-11 grid-cols-2 overflow-hidden rounded-xl border-2 border-[#2d2015] ${locked ? "opacity-50 grayscale" : ""}`}>
                              <span style={{ background: t.colors.a }} />
                              <span style={{ background: t.colors.b }} />
                              <span style={{ background: t.colors.b }} />
                              <span style={{ background: t.colors.a }} />
                            </span>
                            <span className="w-full truncate text-center text-[10px] font-black text-stone-800">{t.name}</span>
                            {locked && (
                              <>
                                <span className="absolute -bottom-1.5 -left-1.5 z-20">
                                  <CartoonLockIcon className="size-7" />
                                </span>
                                <span style={strokeTextAmber} className="absolute -bottom-2 -right-1 z-20 text-[11px] font-black text-[#fde047]">
                                  Lv.{t.unlockLevel}
                                </span>
                              </>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {tab === "inv" &&
                (draft.inventory.length ? (
                  <ul className="flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 pb-2 pt-3 snap-x">
                    {draft.inventory.map((i) => {
                      const f = FURNITURE[i.itemId];
                      if (!f) return null;
                      return (
                        <li key={i.uid} className="shrink-0 snap-start">
                          <button
                            type="button"
                            onClick={() => props.onPlace(i.uid)}
                            className={`relative flex h-[92px] w-[92px] cursor-pointer flex-col items-center justify-center rounded-2xl border-[3px] p-1.5 transition-all hover:-translate-y-0.5 ${
                              f.exclusive
                                ? "border-amber-500 bg-gradient-to-b from-amber-50 to-yellow-200 shadow-[0_3px_0_#b45309]"
                                : "border-[#64748b] bg-gradient-to-b from-white to-slate-200 shadow-[0_3px_0_#475569]"
                            }`}
                          >
                            <span style={strokeTextGreen} className="absolute -right-1 -top-3 z-20 text-[12px] font-black text-[#4ade80]">
                              Đặt
                            </span>
                            <FurnitureIllustration def={f} className="size-14" />
                            <span className="w-full truncate text-center text-[10px] font-black text-stone-800">{f.name}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-xs font-bold text-stone-500">Kho trống. Chọn một món trong quán rồi bấm “Cất kho”.</p>
                ))}

              {tab === "theme" && (
                <ul className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto px-1 pb-2 pt-3 snap-x">
                  {THEME_LIST.map((t) => {
                    const locked = t.unlockLevel > props.level;
                    const owned = props.prev.wallTheme === t.id || props.prev.floorTheme === t.id;
                    const onWall = draft.wallTheme === t.id;
                    const onFloor = draft.floorTheme === t.id;
                    return (
                      <li
                        key={t.id}
                        title={t.description}
                        className={`relative flex w-[176px] shrink-0 snap-start flex-col justify-between gap-2 rounded-2xl border-[3px] p-2 ${
                          onWall || onFloor
                            ? "border-[#16a34a] bg-emerald-50 shadow-[0_3px_0_#15803d]"
                            : "border-[#64748b] bg-gradient-to-b from-white to-slate-100 shadow-[0_3px_0_#475569]"
                        } ${locked ? "opacity-65" : ""}`}
                      >
                        <span
                          style={owned || !t.price ? strokeTextGreen : strokeText}
                          className={`absolute -right-1 -top-3 z-20 text-[12px] font-black ${
                            owned || !t.price ? "text-[#4ade80]" : "text-white"
                          }`}
                        >
                          {owned ? "Đã có" : t.price ? fmt(t.price) : "Free"}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="grid size-10 shrink-0 grid-rows-2 overflow-hidden rounded-xl border-2 border-[#2d2015]" aria-hidden>
                            <span className="grid grid-cols-2">
                              <span style={{ background: t.wall.a }} />
                              <span style={{ background: t.wall.b }} />
                            </span>
                            <span className="grid grid-cols-2">
                              <span style={{ background: t.floor.a }} />
                              <span style={{ background: t.floor.b }} />
                            </span>
                          </span>
                          <span className="truncate text-xs font-black text-stone-800">{t.name}</span>
                        </div>
                        {locked ? (
                          <div className="flex items-center justify-between text-[11px] font-black text-amber-800">
                            <span>🔒 Mở ở cấp {t.unlockLevel}</span>
                          </div>
                        ) : (
                          <div className="flex gap-1">
                            <button type="button" className={`${onWall && onFloor ? primary : soft} flex-1 !px-1.5 !py-1 !text-[10.5px]`} onClick={() => props.onTheme("both", t.id)}>
                              Cả bộ
                            </button>
                            <button type="button" className={`${onWall ? primary : ghost} !px-2 !py-1 !text-[10.5px]`} onClick={() => props.onTheme("wall", t.id)}>
                              Tường
                            </button>
                            <button type="button" className={`${onFloor ? primary : ghost} !px-2 !py-1 !text-[10.5px]`} onClick={() => props.onTheme("floor", t.id)}>
                              Sàn
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {tab === "plan" && (
                <LayoutTools
                  unsaved={
                    JSON.stringify(draft.layout) !== JSON.stringify(props.prev.layout) ||
                    JSON.stringify(draft.layoutFloor2) !== JSON.stringify(props.prev.layoutFloor2) ||
                    draft.wallTheme !== props.prev.wallTheme ||
                    draft.floorTheme !== props.prev.floorTheme
                  }
                  level={props.level}
                  coins={props.coins}
                  floors={props.floors}
                  onUnlockFloor2={props.onUnlockFloor2}
                  gridSize={props.gridSize}
                  presets={props.presets}
                  friendCount={props.friendCount}
                  busy={props.busy}
                  onStoreAll={props.onStoreAll}
                  gems={props.gems}
                  onApply={props.onApplyPreset}
                  onSave={props.onSavePreset}
                  onDelete={props.onDeletePreset}
                  onExpand={props.onExpand}
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function LayoutTools(props: {
  unsaved: boolean;
  level: number;
  coins: number;
  gems: number;
  floors: number;
  onUnlockFloor2: () => void;
  gridSize: number;
  presets: LayoutPreset[];
  friendCount: number | null;
  busy: boolean;
  onStoreAll: () => void;
  onApply: (slot: number) => void;
  onSave: (slot: number, name: string) => void;
  onDelete: (slot: number) => void;
  onExpand: (currency: "coins" | "gems") => void;
}) {
  const [names, setNames] = useState<string[]>(() => Array.from({ length: MAX_PRESETS }, (_, i) => props.presets[i]?.name ?? `Bố cục ${i + 1}`));
  const ex = nextExpansion(props.gridSize);
  const canBuyWithCoins = !!ex && props.level >= ex.earlyLevel;
  return (
    <div className="space-y-2 pb-1">
      <SectionTitle>Xây Tầng 2 (Không gian VIP & Ban công)</SectionTitle>
      {props.floors >= 2 ? (
        <div className={`${cardHot} p-2.5 text-xs font-bold text-emerald-800`}>
          Quán đã có 2 tầng! Chọn nút <strong>T2</strong> ở thanh trên cùng của bảng Trang trí để bày bàn ghế VIP và lát sàn gỗ lên lầu.
        </div>
      ) : (
        <div className={`${card} p-2.5`}>
          <p className="text-sm font-black text-stone-800">Mở rộng thêm Tầng 2 + Tặng 1 Cầu thang gỗ</p>
          <p className="mt-0.5 text-[11px] font-semibold text-stone-600">
            Yêu cầu đạt cấp {FLOOR2_UNLOCK.minLevel} (đang cấp {props.level}) và phí xây dựng <Price n={FLOOR2_UNLOCK.coins} />.
          </p>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className={btnBuy}
              disabled={props.busy || props.unsaved || props.level < FLOOR2_UNLOCK.minLevel || props.coins < FLOOR2_UNLOCK.coins}
              onClick={() => {
                if (window.confirm(`Xây Tầng 2 với chi phí ${fmt(FLOOR2_UNLOCK.coins)} vàng?`)) props.onUnlockFloor2();
              }}
            >
              Mở Tầng 2 <Price n={FLOOR2_UNLOCK.coins} sign="-" />
            </button>
          </div>
          {props.unsaved && <p className="mt-1 text-right text-[11px] font-bold text-amber-700">Lưu quán trước khi xây tầng</p>}
        </div>
      )}

      <SectionTitle>Dọn nhanh</SectionTitle>
      <div className={`${card} flex items-center gap-2 p-2.5`}>
        <BoxIcon className="size-6 shrink-0 text-amber-800" />
        <p className="min-w-0 flex-1 text-xs font-semibold text-stone-600">Cất mọi đồ vào kho (giữ cửa và bếp đang nấu) để bày lại từ đầu. Chưa lưu cho tới khi bấm Lưu quán.</p>
        <button
          type="button"
          className={btnPlain}
          onClick={() => {
            if (window.confirm("Cất tất cả đồ trong quán vào kho?")) props.onStoreAll();
          }}
        >
          Cất tất cả vào kho
        </button>
      </div>

      <SectionTitle>Mẫu bố cục ({props.presets.length}/{MAX_PRESETS})</SectionTitle>
      {props.unsaved && <p className="mb-2 rounded-xl bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">Mẫu lưu bố cục đã lưu gần nhất: bấm Lưu quán trước nếu muốn giữ thay đổi đang làm.</p>}
      <ul className="space-y-2">
        {Array.from({ length: MAX_PRESETS }, (_, i) => {
          const p = props.presets[i];
          const canSave = i <= props.presets.length;
          return (
            <li key={i} className={`${card} p-2.5`}>
              <div className="flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-black text-amber-800">{i + 1}</span>
                <input
                  value={names[i]}
                  maxLength={24}
                  onChange={(e) => setNames((n) => n.map((x, k) => (k === i ? e.target.value : x)))}
                  aria-label={`Tên mẫu ${i + 1}`}
                  className="min-w-0 flex-1 rounded-lg border border-[#e7d5c0] bg-white px-2 py-1 text-sm font-bold text-stone-800 outline-none focus:border-amber-400"
                />
                {p && <span className="text-[10px] font-bold text-stone-400">{p.layout.length} đồ</span>}
              </div>
              <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                {p && (
                  <button type="button" className={btnPlain} disabled={props.busy} onClick={() => window.confirm(`Xoá mẫu "${p.name}"?`) && props.onDelete(i)}>
                    Xoá
                  </button>
                )}
                <button type="button" className={btnPlain} disabled={props.busy || !canSave} onClick={() => props.onSave(i, names[i])}>
                  {p ? "Ghi đè" : "Lưu bố cục hiện tại"}
                </button>
                {p && (
                  <button type="button" className={btnGo} disabled={props.busy} onClick={() => props.onApply(i)}>
                    Áp dụng
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Mở rộng sàn</SectionTitle>
      {ex ? (
        <div className={`${card} p-2.5`}>
          <p className="text-sm font-black text-stone-800">
            Sàn {props.gridSize}×{props.gridSize} → {ex.size}×{ex.size}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-stone-600">
            Mua bằng Vàng (yêu cầu cấp {ex.earlyLevel}, đang cấp {props.level}): <Price n={ex.coins} />
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-sky-700">
            Hoặc mở ngay bằng Kim Cương: <strong>{fmt(ex.gems)} 💎</strong> (đang có {fmt(props.gems)} 💎)
          </p>
          <div className="mt-2.5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={btnBuy}
              disabled={props.busy || props.unsaved || !canBuyWithCoins || props.coins < ex.coins}
              onClick={() => {
                if (window.confirm(`Trả ${fmt(ex.coins)} vàng để mở rộng sàn ${ex.size}×${ex.size}?`)) {
                  props.onExpand("coins");
                }
              }}
            >
              Mở rộng <Price n={ex.coins} sign="-" />
            </button>
            <button
              type="button"
              className={btnGo}
              disabled={props.busy || props.unsaved || props.gems < ex.gems}
              onClick={() => {
                if (window.confirm(`Trả ${fmt(ex.gems)} Kim Cương 💎 để mở rộng sàn ${ex.size}×${ex.size}?`)) {
                  props.onExpand("gems");
                }
              }}
            >
              Mở rộng -{fmt(ex.gems)} 💎
            </button>
          </div>
          {props.unsaved && <p className="mt-1 text-right text-[11px] font-bold text-amber-700">Lưu quán trước khi mở rộng</p>}
        </div>
      ) : (
        <p className="text-sm text-stone-500">Sàn đã rộng tối đa.</p>
      )}
    </div>
  );
}


export function BuildToolbar(props: { draft: Draft; prev: PrevFull | null; anchor: () => { x: number; y: number } | null; onRotate: () => void; onStore: () => void; onSell: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { anchor } = props;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const el = ref.current;
      const a = anchor();
      if (el) {
        if (a) {
          el.style.visibility = "visible";
          el.style.left = `${Math.max(90, Math.min(window.innerWidth - 90, a.x))}px`;
          el.style.top = `${Math.max(96, a.y)}px`;
        } else el.style.visibility = "hidden";
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  const activeLayout = props.draft.activeFloor === 2 ? props.draft.layoutFloor2 : props.draft.layout;
  const sel = activeLayout.find((i) => i.uid === props.draft.selected);
  const def = sel ? FURNITURE[sel.itemId] : null;
  if (!sel || !def) return null;
  const isNew = props.prev
    ? !props.prev.layout.some((i) => i.uid === sel.uid) && !props.prev.layoutFloor2.some((i) => i.uid === sel.uid) && !props.prev.inventory.some((i) => i.uid === sel.uid)
    : false;
  return (
    <div ref={ref} className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full" style={{ visibility: "hidden" }}>
      <div className="gm-toolbar pointer-events-auto flex items-center gap-1 rounded-2xl border-2 border-[#e7d5c0] bg-[#fffbf5]/95 p-1 shadow-[0_6px_16px_rgba(63,46,33,.3)]">
        <button type="button" className={btnGo} onClick={props.onRotate}>
          <RotateIcon className="size-4" /> Xoay
        </button>
        {def.kind !== "door" && (
          <button type="button" className={btnPlain} onClick={props.onStore}>
            <BoxIcon className="size-4" /> Cất kho
          </button>
        )}
        {def.sellable && (
          <button type="button" className={btnBuy} onClick={props.onSell}>
            {isNew ? "Huỷ mua" : <>Bán <Price n={Math.floor(def.price * SELL_RATE)} sign="+" /></>}
          </button>
        )}
      </div>
      <span className="mx-auto block size-0 border-x-8 border-t-8 border-x-transparent border-t-[#e7d5c0]" />
    </div>
  );
}

/* ───────── Nhân viên ───────── */

const ROLES: readonly StaffRole[] = ["CHEF", "WAITER", "CLEANER", "ENTERTAINER"];
const ROLE_HINT: Record<StaffRole, string> = {
  CHEF: "Bưng mẻ chín từ bếp ra quầy",
  WAITER: "Bưng món ra bàn; dọn đĩa khi không có tạp vụ",
  CLEANER: "Dọn đĩa bẩn để ghế đón khách mới",
  ENTERTAINER: "Đứng thảm hoặc trước cửa vẫy khách vào",
};
const HAT_LABEL: Record<HatStyle, string> = { none: "Không mũ", chef: "Mũ bếp", cap: "Lưỡi trai", bandana: "Khăn", beret: "Bê-rê", nonla: "Nón lá" };
const SHIRT_LABEL: Record<ShirtStyle, string> = { tee: "Áo thun", apron: "Tạp dề", vest: "Gi-lê", aodai: "Áo dài" };
const COLORS = ["#f43f5e", "#f97316", "#0ea5e9", "#22c55e", "#a855f7", "#eab308", "#14b8a6", "#1e293b"];

export function StaffPanel(props: {
  staff: StaffView[];
  level: number;
  coins: number;
  friends: PlayerView[] | null;
  busy: boolean;
  focus: string | null;
  onClose: () => void;
  onToggle: (id: string) => void;
  onFeed: (id: string) => void;
  onFire: (id: string) => void;
  onRole: (id: string, role: StaffRole) => void;
  onCustomize: (id: string, name: string, outfit: Outfit) => void;
  onHire: (role: StaffRole, friendUserId?: string) => void;
  onFindFriends: () => void;
}) {
  const max = levelDef(props.level).maxStaff;
  const full = props.staff.length >= max;
  const [edit, setEdit] = useState<string | null>(props.focus);
  const [custom, setCustom] = useState<string | null>(null);
  const customStaff = custom ? props.staff.find((s) => s.id === custom) : null;
  const [friendRole, setFriendRole] = useState<StaffRole>("WAITER");
  const hired = new Set(props.staff.map((s) => s.friendUserId).filter(Boolean));
  const friends = (props.friends ?? []).filter((f) => !hired.has(f.userId));
  return (
    <Sheet title={`Nhân viên (${props.staff.length}/${max})`} onClose={props.onClose}>
      <ul className="space-y-2">
        {props.staff.map((s) => {
          const e = Math.round(s.energy);
          const open = edit === s.id;
          return (
            <li key={s.id} className={`${props.focus === s.id ? cardHot : card} p-3`}>
              <div className="flex items-center gap-2">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-full border-b-[3px] border-black/20 shadow ring-2 ring-white" style={{ background: `${s.outfit.color}33` }}>
                  <ChibiPreview id={s.id} role={s.role} outfit={s.outfit} className="absolute left-1/2 top-[3px] size-16 -translate-x-1/2" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black text-stone-800">
                    {s.name} <span className="font-semibold text-stone-500">· {STAFF_ROLE_LABEL[s.role]}</span>
                    {s.friend && <span className="ml-1 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">bạn chơi</span>}
                  </p>
                  <p className="text-[11px] font-semibold text-stone-500">
                    {s.status === "RESTING" ? "Đang nghỉ, hồi sức dần" : e <= 0 ? "Ngủ gật vì kiệt sức" : e < 20 ? "Mệt, sẽ tự vào WC / ghế nghỉ" : "Đang làm"} · năng lượng {e}
                  </p>
                </div>
              </div>
              <div className="mt-2">
                <EnergyBar value={e} />
              </div>
              <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                <button type="button" className={ghost} onClick={() => setEdit(open ? null : s.id)}>
                  {open ? "Thu gọn" : "Vai trò"}
                </button>
                <button type="button" className={ghost} onClick={() => setCustom(s.id)}>
                  Tuỳ chỉnh
                </button>
                <button type="button" className={soft} disabled={props.busy} onClick={() => props.onToggle(s.id)}>
                  {s.status === "RESTING" ? "Cho làm tiếp" : "Cho nghỉ"}
                </button>
                <button type="button" className={btnBuy} disabled={props.busy || e >= 100} onClick={() => props.onFeed(s.id)}>
                  Cho ăn / uống
                </button>
              </div>
              {open && <StaffEditor s={s} busy={props.busy} canFire={props.staff.length > 1} onRole={props.onRole} onFire={props.onFire} />}
            </li>
          );
        })}
      </ul>
      <SectionTitle>Thuê thêm</SectionTitle>
      {full ? (
        <p className="text-sm text-stone-500">Đủ người cho cấp {props.level}. Lên cấp để thuê thêm.</p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <li key={r} className={`${card} flex flex-col gap-1 p-2`}>
                <span className="text-xs font-black text-stone-800">{STAFF_ROLE_LABEL[r]}</span>
                <span className="text-[10.5px] font-semibold leading-snug text-stone-500">{ROLE_HINT[r]}</span>
                <button type="button" className={`${btnBuy} mt-auto`} disabled={props.busy || props.coins < STAFF_HIRE_COST[r]} onClick={() => props.onHire(r)}>
                  Thuê <Price n={STAFF_HIRE_COST[r]} sign="-" />
                </button>
              </li>
            ))}
          </ul>
          <SectionTitle>Mời bạn bè về làm</SectionTitle>
          {props.friends === null ? (
            <p className="text-sm text-stone-500">Đang tải danh sách bạn…</p>
          ) : friends.length ? (
            <>
              <div className="mb-2 flex flex-wrap gap-1">
                {ROLES.map((r) => (
                  <button key={r} type="button" onClick={() => setFriendRole(r)} className={chip(friendRole === r)}>
                    {STAFF_ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
              <ul className="space-y-1.5">
                {friends.map((f) => (
                  <li key={f.userId} className={`${card} flex items-center gap-1.5 p-2`}>
                    <p className="min-w-0 flex-1 truncate text-sm font-bold text-stone-800">
                      {f.owner} <span className="font-semibold text-stone-500">· {f.name}</span>
                    </p>
                    <button type="button" className={btnCoral} disabled={props.busy || props.coins < STAFF_HIRE_COST[friendRole]} onClick={() => props.onHire(friendRole, f.userId)}>
                      Mời <Price n={STAFF_HIRE_COST[friendRole]} sign="-" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-stone-500">
              Chưa có bạn để mời.{" "}
              <button type="button" className="font-bold text-rose-600 underline" onClick={props.onFindFriends}>
                Tìm bạn ở Hàng xóm
              </button>
            </p>
          )}
        </>
      )}
      {customStaff && (
        <StaffCustomizeModal
          key={customStaff.id}
          s={customStaff}
          busy={props.busy}
          onClose={() => setCustom(null)}
          onSave={(name, outfit) => {
            props.onCustomize(customStaff.id, name, outfit);
            setCustom(null);
          }}
        />
      )}
    </Sheet>
  );
}

function StaffEditor(props: { s: StaffView; busy: boolean; canFire: boolean; onRole: (id: string, role: StaffRole) => void; onFire: (id: string) => void }) {
  const { s } = props;
  return (
    <div className="mt-3 space-y-2 rounded-2xl border border-[#e7d5c0] bg-white p-2.5">
      <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">Vai trò</p>
      <div className="flex flex-wrap gap-1">
        {ROLES.map((r) => (
          <button key={r} type="button" disabled={props.busy || r === s.role} className={chip(r === s.role)} onClick={() => props.onRole(s.id, r)}>
            {STAFF_ROLE_LABEL[r]}
          </button>
        ))}
      </div>
      {props.canFire && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            className={ghost}
            disabled={props.busy}
            onClick={() => {
              if (window.confirm(`Cho ${s.name} nghỉ việc?`)) props.onFire(s.id);
            }}
          >
            Cho nghỉ việc
          </button>
        </div>
      )}
    </div>
  );
}

const HAIR_LABEL: Record<HairStyle, string> = { short: "Ngắn", bob: "Bob", pony: "Đuôi ngựa", spiky: "Dựng", bun: "Búi", curly: "Xoăn" };
const EYE_LABEL: Record<EyeStyle, string> = { dot: "Tròn", happy: "Cười híp", wink: "Nháy mắt", lash: "Mi cong" };
const HAIR_COLORS = ["#1c1917", "#3f2a1d", "#5b3a29", "#7c2d12", "#b45309", "#facc15", "#e11d48", "#6366f1"];
const SKIN_TONES = ["#fbe0c8", "#f6d3b3", "#f1c29b", "#e8b48a", "#d39b72", "#a86b47"];
const APRON_COLORS = ["#ffffff", "#fde68a", "#fecdd3", "#bae6fd", "#bbf7d0", "#1e293b"];

const WARDROBE_STROKE_WHITE: React.CSSProperties = {
  paintOrder: "stroke fill",
  WebkitTextStroke: "3px #2d2015",
  textShadow: "0 2px 0 rgba(45,32,21,0.45)",
};

const WARDROBE_STROKE_GREEN: React.CSSProperties = {
  paintOrder: "stroke fill",
  WebkitTextStroke: "3px #14532d",
  textShadow: "0 2px 0 rgba(20,83,45,0.45)",
};

const SKIN_PALETTE = Array.from(
  new Set([
    ...SKIN_TONES,
    "#ffebe0", "#f5cba7", "#c68642", "#8d5524",
    "#a7f3d0", "#f9a8d4", "#86efac", "#cbd5e1",
    "#c7d2fe", "#fef08a",
  ]),
).slice(0, 16);

const HAIR_PALETTE = Array.from(
  new Set([
    ...HAIR_COLORS,
    "#fef3c7", "#d6c7b2", "#9ca3af", "#475569",
    "#0f172a", "#dc2626", "#9333ea", "#ec4899",
  ]),
).slice(0, 16);

function WardrobeCatIcon({ id }: { id: "eyes" | "hair" | "hat" | "shirt" | "costume" }) {
  switch (id) {
    case "eyes":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <circle cx="14" cy="14" r="9.5" fill="#fde0c8" stroke="#2d2015" strokeWidth="2.2" />
          <path d="M9.5 13.5c1-1.6 2.5-1.6 3.5 0M15 13.5c1-1.6 2.5-1.6 3.5 0" fill="none" stroke="#2d2015" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M11 18c1.6 1.5 4.4 1.5 6 0" fill="none" stroke="#2d2015" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "hair":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <circle cx="14" cy="15.5" r="8" fill="#fde0c8" stroke="#2d2015" strokeWidth="2.1" />
          <path d="M5.5 14.5C5.5 8.5 9.5 5 14.5 5c4.8 0 8 3 8 9.2-2.5-2.2-5.5-2.8-8.5-2-3.2.8-5.5 1.8-8.5 2.3Z" fill="#6b3f23" stroke="#2d2015" strokeWidth="2.1" strokeLinejoin="round" />
        </svg>
      );
    case "hat":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <path d="M8.5 17V9.5c0-2 2.2-3.5 5.5-3.5s5.5 1.5 5.5 3.5V17" fill="#3b82f6" stroke="#2d2015" strokeWidth="2.2" />
          <ellipse cx="14" cy="18.5" rx="9.5" ry="3.2" fill="#60a5fa" stroke="#2d2015" strokeWidth="2.2" />
        </svg>
      );
    case "shirt":
      return (
        <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
          <path d="M9.5 6.5h9l4.5 4-2.8 3.5-2.2-1.5V22h-8v-9.5L7.8 14 5 10.5l4.5-4Z" fill="#ffffff" stroke="#2d2015" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
      );
  }
}

/** Tuỳ chỉnh nhân viên phong cách Game 2D: sân khấu giữa, 2 bảng màu 4×4 hai bên, thanh dock chọn đồ phía dưới */
function StaffCustomizeModal(props: { s: StaffView; busy: boolean; onClose: () => void; onSave: (name: string, outfit: Outfit) => void }) {
  const { s } = props;
  const base = staffBase(s.id);
  const initialOutfit: Outfit = {
    ...s.outfit,
    hairStyle: s.outfit.hairStyle ?? defaultHairStyle(s.id, s.role),
    hairColor: s.outfit.hairColor ?? base.hair,
    eyeStyle: s.outfit.eyeStyle ?? "dot",
    skinTone: s.outfit.skinTone ?? base.skin,
    apronColor: s.outfit.apronColor ?? (s.outfit.shirt === "apron" ? s.outfit.color : "#ffffff"),
  };

  const [name, setName] = useState(s.name);
  const [o, setO] = useState<Outfit>(initialOutfit);
  const [cat, setCat] = useState<"eyes" | "hair" | "hat" | "shirt" | "costume">("eyes");
  const [colorTab, setColorTab] = useState<"hair" | "shirt" | "apron">("hair");
  const [flipped, setFlipped] = useState(false);

  const set = (p: Partial<Outfit>) => setO((x) => ({ ...x, ...p }));

  const scrollStrip = (btn: HTMLButtonElement, delta: number) => {
    const ul = btn.parentElement?.querySelector("ul");
    if (ul) ul.scrollBy({ left: delta, behavior: "smooth" });
  };

  const randomize = () => {
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const eyes = Object.keys(EYE_LABEL) as EyeStyle[];
    const hats = Object.keys(HAT_LABEL) as HatStyle[];
    const shirts = Object.keys(SHIRT_LABEL) as ShirtStyle[];
    set({
      hairStyle: pick(HAIRS),
      hairColor: pick(HAIR_PALETTE),
      eyeStyle: pick(eyes),
      skinTone: pick(SKIN_PALETTE.slice(0, 10)),
      hat: pick(hats),
      shirt: pick(shirts),
      color: pick(COLORS),
      apronColor: pick(APRON_COLORS),
    });
  };

  const cycleColorTab = () => {
    setColorTab((prev) => (prev === "hair" ? "shirt" : prev === "shirt" ? "apron" : "hair"));
  };

  const rightPalette =
    colorTab === "hair" ? HAIR_PALETTE : colorTab === "shirt" ? COLORS : APRON_COLORS;
  const rightValue =
    colorTab === "hair" ? (o.hairColor ?? "") : colorTab === "shirt" ? o.color : (o.apronColor ?? "");
  const rightTitle =
    colorTab === "hair" ? "Màu tóc" : colorTab === "shirt" ? "Màu áo" : "Màu tạp dề";
  const onPickRight = (c: string) => {
    if (colorTab === "hair") set({ hairColor: c });
    else if (colorTab === "shirt") set({ color: c });
    else set({ apronColor: c });
  };

  const customOutfits = getCustomOutfits();
  const categories: readonly ["eyes" | "hair" | "hat" | "shirt" | "costume", string][] = [
    ["eyes", "Mắt"],
    ["hair", "Kiểu tóc"],
    ["hat", "Mũ"],
    ["shirt", "Áo"],
    ...(customOutfits.length > 0 ? ([["costume", "Trang phục"]] as ["costume", string][]) : []),
  ];

  const items: { key: string; label: string; active: boolean; preview: Outfit; onPick: () => void }[] =
    cat === "eyes"
      ? (Object.keys(EYE_LABEL) as EyeStyle[]).map((e) => ({
          key: e,
          label: EYE_LABEL[e],
          active: o.eyeStyle === e,
          preview: { ...o, eyeStyle: e },
          onPick: () => set({ eyeStyle: e }),
        }))
      : cat === "hair"
        ? HAIRS.map((h) => ({
            key: h,
            label: HAIR_LABEL[h],
            active: o.hairStyle === h,
            preview: { ...o, hairStyle: h },
            onPick: () => set({ hairStyle: h }),
          }))
        : cat === "hat"
          ? (Object.keys(HAT_LABEL) as HatStyle[]).map((h) => ({
              key: h,
              label: HAT_LABEL[h],
              active: o.hat === h,
              preview: { ...o, hat: h },
              onPick: () => set({ hat: h }),
            }))
          : cat === "shirt"
            ? (Object.keys(SHIRT_LABEL) as ShirtStyle[]).map((sh) => ({
                key: sh,
                label: SHIRT_LABEL[sh],
                active: o.shirt === sh && !o.customOutfitId,
                preview: { ...o, shirt: sh, customOutfitId: undefined },
                onPick: () => set({ shirt: sh, customOutfitId: undefined }),
              }))
            : [
                {
                  key: "__default__",
                  label: "Mặc định",
                  active: !o.customOutfitId,
                  preview: { ...o, customOutfitId: undefined },
                  onPick: () => set({ customOutfitId: undefined }),
                },
                ...customOutfits.map((co) => ({
                  key: co.id,
                  label: co.name,
                  active: o.customOutfitId === co.id,
                  preview: { ...o, color: co.color, customOutfitId: co.id },
                  onPick: () => set({ customOutfitId: co.id, color: co.color }),
                })),
              ];

  const content = (
    <div className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-gradient-to-b from-[#96aee8] via-[#a7b9e6] to-[#98aac4] p-2 select-none sm:p-4">
      {/* Thanh trên cùng: Tên nhân viên + nút Đóng */}
      <div className="mx-auto flex w-full max-w-[960px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 rounded-2xl border-[3px] border-[#2d2015] bg-[#fffcf7]/95 px-2.5 py-1 shadow-[0_3px_0_rgba(45,32,21,0.35)]">
          <span className="shrink-0 rounded-xl bg-amber-400 px-2 py-0.5 text-[11px] font-black text-amber-950">
            {STAFF_ROLE_LABEL[s.role]}
          </span>
          <input
            value={name}
            maxLength={20}
            disabled={!!s.friend}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên nhân viên"
            className="w-32 min-w-0 bg-transparent text-sm font-black text-stone-800 outline-none disabled:text-stone-500 sm:w-48"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={randomize}
            title="Phối đồ ngẫu nhiên"
            className="cursor-pointer rounded-xl border-[3px] border-[#78350f] bg-gradient-to-b from-[#fde047] to-[#f59e0b] px-2.5 py-1.5 text-xs font-black text-amber-950 shadow-[0_3px_0_#78350f] hover:brightness-105 active:translate-y-0.5 active:shadow-none"
          >
            🎲 Ngẫu nhiên
          </button>
          <button
            type="button"
            onClick={props.onClose}
            title="Đóng"
            className="grid size-9 cursor-pointer place-items-center rounded-xl border-[3px] border-[#7c2d12] bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-sm font-black text-white shadow-[0_3px_0_#7c2d12] hover:brightness-105 active:translate-y-0.5 active:shadow-none"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Sân khấu giữa: Bảng màu da | Nhân vật + mũi tên xoay | Bảng màu tóc/áo/tạp dề */}
      <div className="mx-auto flex min-h-0 w-full max-w-[960px] flex-1 items-center justify-center gap-2 py-2 sm:gap-6">
        {/* Bảng Màu Da (trái) */}
        <div className="rounded-2xl bg-[#5a6c8e]/45 p-2 shadow-inner backdrop-blur-xs sm:p-3.5">
          <p style={WARDROBE_STROKE_WHITE} className="mb-1.5 text-xs font-black tracking-wide text-white sm:mb-2 sm:text-sm">
            Màu da
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
            {SKIN_PALETTE.map((c) => {
              const active = (o.skinTone ?? "").toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => set({ skinTone: c })}
                  aria-label={`Màu da ${c}`}
                  aria-pressed={active}
                  style={{ background: c }}
                  className={`size-6 cursor-pointer rounded-md border-[2.5px] transition-transform sm:size-8 ${
                    active
                      ? "z-10 scale-115 border-[#2d2015] ring-[3px] ring-[#fef08a] shadow-md"
                      : "border-[#2d2015] hover:scale-105"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Nhân vật đứng giữa + 2 mũi tên xoay xanh 3D */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center">
            <span
              className="pointer-events-none absolute bottom-2 h-5 w-24 rounded-full bg-black/20 blur-[1px] sm:h-6 sm:w-32"
              aria-hidden
            />
            <div className={`transition-transform duration-200 ${flipped ? "-scale-x-100" : ""}`}>
              <ChibiPreview id={s.id} role={s.role} outfit={o} className="size-36 drop-shadow-[0_6px_8px_rgba(30,41,59,0.28)] sm:size-52" />
            </div>
          </div>
          <div className="-mt-1 flex items-center gap-8 sm:gap-14">
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              title="Xoay nhân vật"
              className="cursor-pointer transition hover:scale-110 active:scale-95"
            >
              <svg viewBox="0 0 44 30" className="h-7 w-10 drop-shadow-sm sm:h-8 sm:w-12" aria-hidden>
                <path
                  d="M40 12c-5 8-15 11-24 9v5L4 14 16 4v5c9 2 18 0 24 3Z"
                  fill="url(#turnArrowL)"
                  stroke="#14532d"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                />
                <defs>
                  <linearGradient id="turnArrowL" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#86efac" />
                    <stop offset="100%" stopColor="#16a34a" />
                  </linearGradient>
                </defs>
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              title="Xoay nhân vật"
              className="cursor-pointer transition hover:scale-110 active:scale-95"
            >
              <svg viewBox="0 0 44 30" className="h-7 w-10 drop-shadow-sm sm:h-8 sm:w-12" aria-hidden>
                <path
                  d="M4 12c5 8 15 11 24 9v5l12-12L28 4v5c-9 2-18 0-24 3Z"
                  fill="url(#turnArrowR)"
                  stroke="#14532d"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                />
                <defs>
                  <linearGradient id="turnArrowR" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#86efac" />
                    <stop offset="100%" stopColor="#16a34a" />
                  </linearGradient>
                </defs>
              </svg>
            </button>
          </div>
        </div>

        {/* Bảng Màu Tóc / Áo / Tạp dề (phải) + nút áo xanh dương nổi */}
        <div className="relative rounded-2xl bg-[#5a6c8e]/45 p-2 shadow-inner backdrop-blur-xs sm:p-3.5">
          <button
            type="button"
            onClick={cycleColorTab}
            title="Chuyển bảng màu (Tóc / Áo / Tạp dề)"
            className="absolute -left-3 -top-3 grid size-9 cursor-pointer place-items-center rounded-xl border-[2.5px] border-[#1e3a8a] bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white shadow-[0_3px_0_#1e3a8a] hover:brightness-110 active:translate-y-0.5 sm:-left-11 sm:top-0 sm:size-10"
          >
            <svg viewBox="0 0 28 28" className="size-6" aria-hidden>
              <path d="M9.5 7.5h9l4 3.5-2.5 3-2-1.2V21h-8v-8.2L8 14l-2.5-3 4-3.5Z" fill="#ffffff" />
            </svg>
          </button>

          <div className="mb-1.5 flex items-center justify-between gap-1 sm:mb-2">
            <p style={WARDROBE_STROKE_WHITE} className="pl-5 text-xs font-black tracking-wide text-white sm:pl-0 sm:text-sm">
              {rightTitle}
            </p>
            <div className="hidden gap-1 sm:flex">
              {(
                [
                  ["hair", "Tóc"],
                  ["shirt", "Áo"],
                  ["apron", "Dề"],
                ] as const
              ).map(([id, lb]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setColorTab(id)}
                  className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-black transition ${
                    colorTab === id ? "bg-amber-400 text-amber-950" : "bg-white/25 text-white hover:bg-white/40"
                  }`}
                >
                  {lb}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
            {rightPalette.map((c) => {
              const active = rightValue.toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => onPickRight(c)}
                  aria-label={`${rightTitle} ${c}`}
                  aria-pressed={active}
                  style={{ background: c }}
                  className={`size-6 cursor-pointer rounded-md border-[2.5px] transition-transform sm:size-8 ${
                    active
                      ? "z-10 scale-115 border-[#2d2015] ring-[3px] ring-[#fef08a] shadow-md"
                      : "border-[#2d2015] hover:scale-105"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Thanh Dock dưới 3 tầng giống hệt BuildPanel */}
      <div className="mx-auto flex w-full max-w-[900px] flex-col">
        {/* Tầng 1: Tab nhô mép trên + Nút Tích Xanh Lưu */}
        <div className="flex items-end justify-between gap-2 px-2 sm:px-4">
          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={() => setO(initialOutfit)}
              title="Khôi phục trang phục ban đầu"
              className="mb-1 flex cursor-pointer items-center gap-1 rounded-t-2xl border-[3px] border-dashed border-[#475569] bg-white/80 px-2.5 py-1 text-[11px] font-black text-stone-700 hover:bg-white"
            >
              ↺ <span className="hidden sm:inline">Mặc định</span>
            </button>
            <div className="relative z-20 -mb-[3px] flex items-center gap-1.5 rounded-t-2xl border-[3px] border-b-0 border-[#c9b396] bg-[#fffcf7] px-3.5 pb-2 pt-1.5 text-xs font-black text-amber-950 shadow-[0_-3px_8px_rgba(45,32,21,0.12)]">
              <span>👕</span>
              <span>Tủ đồ</span>
            </div>
          </div>

          <div className="mb-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={props.onClose}
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-2xl border-[3px] border-[#7f1d1d] bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-sm font-black text-white shadow-[0_3px_0_#7f1d1d] hover:brightness-105 active:translate-y-0.5 active:shadow-none"
              title="Huỷ"
            >
              ✕
            </button>
            <button
              type="button"
              disabled={props.busy || name.trim().length < 1}
              onClick={() => props.onSave(name.trim(), o)}
              title="Lưu ngoại hình"
              className="grid h-11 w-14 cursor-pointer place-items-center rounded-2xl border-[3px] border-[#14532d] bg-gradient-to-b from-[#4ade80] via-[#22c55e] to-[#16a34a] text-white shadow-[0_4px_0_#14532d,inset_0_2px_0_rgba(255,255,255,0.55)] hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#14532d] disabled:opacity-50"
            >
              <svg viewBox="0 0 28 28" className="size-7 drop-shadow-[0_1.5px_0_rgba(20,83,45,0.7)]" aria-hidden>
                <path
                  d="M6 14.5l5.5 5.5L22.5 8.5"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Tầng 2 & 3: Thân Dock trắng kem bo tròn */}
        <div className="relative z-10 rounded-3xl border-[3px] border-[#c9b396] bg-[#fffcf7] px-2.5 py-2 shadow-[0_10px_28px_rgba(45,32,21,0.3),inset_0_3px_0_#ffffff] sm:px-3.5">
          {/* Hàng Icon danh mục (Mắt / Tóc / Mũ / Áo) */}
          <div className="flex items-center justify-center gap-2.5 pb-1 sm:gap-3">
            {categories.map(([id, label]) => {
              const active = cat === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setCat(id);
                    if (id === "hair") setColorTab("hair");
                    if (id === "shirt") setColorTab("shirt");
                  }}
                  title={label}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-full border-[2.5px] px-2.5 py-1 transition-all ${
                    active
                      ? "scale-105 border-[#b45309] bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f59e0b] text-amber-950 shadow-[0_0_0_3px_rgba(250,204,21,0.5),0_2px_0_#b45309]"
                      : "border-[#b8a388] bg-gradient-to-b from-[#ffffff] to-[#f3eadb] text-stone-700 hover:border-amber-400"
                  }`}
                >
                  <WardrobeCatIcon id={id} />
                  <span className="hidden text-xs font-black sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Dải ô vuông bóng bẩy + 2 mũi tên cam */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Cuộn trái"
              onClick={(e) => scrollStrip(e.currentTarget, -280)}
              className="hidden size-9 shrink-0 cursor-pointer place-items-center transition hover:scale-110 active:scale-95 sm:grid"
            >
              <svg viewBox="0 0 28 32" className="size-7 drop-shadow-sm" aria-hidden>
                <path d="M21 5L6 16l15 11V5Z" fill="#fb923c" stroke="#7c2d12" strokeWidth="2.8" strokeLinejoin="round" />
              </svg>
            </button>

            <ul className="flex flex-1 flex-nowrap items-center gap-2.5 overflow-x-auto px-1 pb-1.5 pt-3 snap-x">
              {items.map((it) => (
                <li key={it.key} className="shrink-0 snap-start">
                  <button
                    type="button"
                    onClick={it.onPick}
                    className={`group relative flex h-[88px] w-[88px] cursor-pointer flex-col items-center justify-end overflow-visible rounded-2xl border-[3px] pb-1 transition-all sm:h-[96px] sm:w-[96px] ${
                      it.active
                        ? "border-[#16a34a] bg-gradient-to-b from-[#f0fdf4] via-[#dcfce7] to-[#bbf7d0] shadow-[0_3px_0_#15803d,inset_0_3px_0_rgba(255,255,255,0.9)]"
                        : "border-[#64748b] bg-gradient-to-b from-[#f8fafc] via-[#e2e8f0] to-[#cbd5e1] shadow-[0_3px_0_#475569,inset_0_3px_0_rgba(255,255,255,0.9)] hover:-translate-y-0.5 hover:border-[#f59e0b]"
                    }`}
                  >
                    {/* Huy hiệu đang mặc góc trên trái */}
                    {it.active && (
                      <span className="pointer-events-none absolute -left-1.5 -top-2 z-20 grid size-6 place-items-center rounded-lg border-2 border-[#14532d] bg-[#22c55e] text-[11px] font-black text-white shadow-xs">
                        ✓
                      </span>
                    )}

                    {/* Nhãn Free viền xanh góc trên phải */}
                    <span
                      style={WARDROBE_STROKE_GREEN}
                      className="pointer-events-none absolute -right-1 -top-3 z-20 text-[12px] font-black text-[#4ade80]"
                    >
                      Free
                    </span>

                    {/* Khung xem trước trực tiếp Chibi */}
                    <div className="pointer-events-none flex h-[64px] w-full items-center justify-center overflow-hidden rounded-t-xl">
                      <ChibiPreview
                        id={s.id}
                        role={s.role}
                        outfit={it.preview}
                        className={
                          cat === "eyes" || cat === "hair" || cat === "hat"
                            ? "size-20 translate-y-2.5 transition-transform group-hover:scale-105"
                            : "size-16 transition-transform group-hover:scale-105"
                        }
                      />
                    </div>

                    <span className="relative z-10 w-full truncate px-1 text-center text-[10px] font-black text-stone-800">
                      {it.label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              aria-label="Cuộn phải"
              onClick={(e) => scrollStrip(e.currentTarget, 280)}
              className="hidden size-9 shrink-0 cursor-pointer place-items-center transition hover:scale-110 active:scale-95 sm:grid"
            >
              <svg viewBox="0 0 28 32" className="size-7 drop-shadow-sm" aria-hidden>
                <path d="M7 5l15 11L7 27V5Z" fill="#fb923c" stroke="#7c2d12" strokeWidth="2.8" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}


/* ───────── Hộp thoại nhỏ ───────── */

export function RewardIngredients({ list }: { list: DailyReward["ingredients"] }) {
  if (!list.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
      {list.map((i) => (
        <li key={i.id} className="inline-flex items-center gap-1 rounded-full bg-white py-0.5 pl-0.5 pr-2.5 text-xs font-black text-stone-700 ring-1 ring-amber-200">
          <IngredientIllustration id={i.id} className="size-7" />+{i.qty} {i.name}
          {INGREDIENTS[i.id]?.rarity === "rare" && <span className="text-[10px] font-black text-violet-600">hiếm</span>}
        </li>
      ))}
    </ul>
  );
}
