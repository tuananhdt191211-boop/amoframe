"use client";

import { useEffect, useState } from "react";
import { dishSvg, ingredientSvg, svgDataUrl } from "../art/svg";
import type { DeliveryOrder, DeliveryTier } from "../data/delivery";
import { DELIVERY_REFRESH_COST } from "../data/delivery";
import { INGREDIENTS } from "../data/ingredients";
import { RECIPES } from "../data/recipes";

const TIER_META: Record<DeliveryTier, { label: string; badge: string; border: string }> = {
  normal: {
    label: "Đơn Thường",
    badge: "bg-amber-100 text-amber-900",
    border: "border-[#e7d5c0]",
  },
  express: {
    label: "⚡ Hỏa Tốc",
    badge: "bg-orange-500 text-white",
    border: "border-orange-300",
  },
  vip: {
    label: "👑 Tiệc VIP",
    badge: "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white",
    border: "border-purple-300",
  },
};

function fmtLeft(ms: number) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function DeliveryPanel(props: {
  orders: DeliveryOrder[];
  completedTotal: number;
  servings: Record<string, number>;
  coins: number;
  busy: boolean;
  onFulfill: (orderId: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-stone-950/45 backdrop-blur-[2px] sm:items-center sm:p-4">
      <section className="flex max-h-[86dvh] w-full flex-col rounded-t-3xl border-x border-t-[3px] border-[#e7d5c0] bg-[#fffbf5] shadow-2xl sm:max-w-lg sm:rounded-3xl sm:border-[3px]">
        <header className="flex items-center justify-between gap-2 rounded-t-[1.3rem] border-b-2 border-[#e7d5c0] bg-gradient-to-b from-amber-100 to-amber-50 px-4 py-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-base font-black text-amber-950">
              <span>🛵</span>
              <span>Đơn Giao Hàng (Shipper)</span>
            </h2>
            <p className="text-[11px] font-semibold text-amber-800/80">
              Dùng suất ăn đang có trên quầy · Đã giao: {props.completedTotal} đơn
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-black text-stone-600 ring-1 ring-[#e7d5c0] active:scale-95"
            aria-label="Đóng"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3">
          {props.orders.length === 0 ? (
            <p className="py-8 text-center text-xs font-bold text-stone-500">Đang tải danh sách đơn giao hàng...</p>
          ) : (
            props.orders.map((order) => {
              const meta = TIER_META[order.tier];
              const expired = order.expiresAt <= now;
              const canFulfill =
                !expired &&
                !order.completed &&
                order.items.every((it) => (props.servings[it.recipeId] ?? 0) >= it.qty);

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border-2 ${meta.border} bg-white p-3 shadow-[0_3px_0_rgba(217,195,168,.55)]`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="truncate text-xs font-black text-stone-800">{order.customerName}</span>
                    </div>
                    <span className={`shrink-0 text-[11px] font-black tabular-nums ${expired ? "text-rose-600" : "text-stone-500"}`}>
                      {expired ? "Hết hạn" : `⏱ ${fmtLeft(order.expiresAt - now)}`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-stone-500">📍 {order.district}</p>

                  {/* Danh sách món cần giao */}
                  <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {order.items.map((it) => {
                      const rec = RECIPES[it.recipeId];
                      const have = props.servings[it.recipeId] ?? 0;
                      const ok = have >= it.qty;
                      return (
                        <li
                          key={it.recipeId}
                          className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 ${
                            ok ? "border-emerald-200 bg-emerald-50/70" : "border-stone-200 bg-stone-50"
                          }`}
                        >
                          <img
                            key={it.recipeId}
                            src={`/game/sprites/dishes/${it.recipeId}.webp`}
                            alt={rec?.name ?? it.recipeId}
                            draggable={false}
                            onError={(e) => {
                              const el = e.currentTarget;
                              if (el.dataset.fb) return;
                              el.dataset.fb = "1";
                              el.src = svgDataUrl(dishSvg(it.recipeId, 48));
                            }}
                            className="size-8 shrink-0 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-black text-stone-800">{rec?.name ?? it.recipeId}</p>
                            <p className={`text-[10.5px] font-black tabular-nums ${ok ? "text-emerald-700" : "text-rose-600"}`}>
                              Quầy: {have}/{it.qty} suất
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Phần thưởng & Nút giao */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
                        🪙 +{order.rewardCoins.toLocaleString("vi-VN")}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                        ⭐ +{order.rewardExp} EXP
                      </span>
                      {order.rewardGems > 0 && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">
                          💎 +{order.rewardGems}
                        </span>
                      )}
                      {Object.entries(order.rewardIngredients).map(([ingId, qty]) => {
                        const ing = INGREDIENTS[ingId];
                        return (
                          <span
                            key={ingId}
                            className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-purple-900"
                          >
                            <img src={svgDataUrl(ingredientSvg(ingId, ing?.rarity === "rare"))} alt="" className="size-3.5" />
                            <span>
                              +{qty} {ing?.name ?? ingId}
                            </span>
                          </span>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={props.busy || !canFulfill}
                      onClick={() => props.onFulfill(order.id)}
                      className={`rounded-xl border-b-[3px] px-3.5 py-1.5 text-xs font-black transition-all active:translate-y-[2px] active:border-b-0 ${
                        canFulfill
                          ? "border-emerald-700 bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-sm"
                          : "border-stone-300 bg-stone-200 text-stone-500"
                      }`}
                    >
                      {canFulfill ? "🛵 Giao ngay" : "Thiếu suất"}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t-2 border-[#e7d5c0] px-4 py-2.5 pb-[max(env(safe-area-inset-bottom),0.65rem)]">
          <p className="text-[11px] font-semibold text-stone-500">Hết giờ đơn tự đổi miễn phí</p>
          <button
            type="button"
            disabled={props.busy || props.coins < DELIVERY_REFRESH_COST}
            onClick={props.onRefresh}
            className="rounded-xl border-b-[3px] border-amber-700 bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-1.5 text-xs font-black text-amber-950 shadow-sm active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
          >
            🔄 Đổi 3 đơn mới ({DELIVERY_REFRESH_COST} vàng)
          </button>
        </footer>
      </section>
    </div>
  );
}
