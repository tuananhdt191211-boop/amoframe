"use client";

import { useActionState } from "react";
import { updatePlanPrices } from "@/app/actions/admin";
import { DEFAULT_PLAN_PRICES, PLANS, formatVnd } from "@/lib/plans";

const FIELDS = [
  { name: "PRICE_PREMIUM", plan: "PREMIUM" },
  { name: "PRICE_VIP", plan: "VIP" },
] as const;

type Values = Record<(typeof FIELDS)[number]["name"], string>;

/** Ô đang trống hoặc gõ dở thì giữ nguyên chữ, còn lại hiện kiểu 89.000 */
const show = (v: string) => (/^\d+$/.test(v) ? Number(v).toLocaleString("vi-VN") : v);

/** Giá gói thiệp: Premium và VIP. Ô trống = giá gốc trong DEFAULT_PLAN_PRICES */
export function PlanPricesForm({ initial }: { initial: Values }) {
  const [state, action, pending] = useActionState(updatePlanPrices, {});
  const v: Record<string, string> = { ...initial, ...state.values };
  return (
    <form key={JSON.stringify(v)} action={action} className="space-y-5 rounded-2xl bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(({ name, plan }) => {
          const error = state.errors?.[name]?.[0];
          return (
            <label key={name} className="block">
              <span className="field-label">Gói {PLANS[plan].label} (đồng)</span>
              <input
                name={name}
                defaultValue={show(v[name])}
                inputMode="numeric"
                autoComplete="off"
                maxLength={14}
                aria-invalid={!!error}
                className="field-input text-lg font-semibold tabular-nums"
              />
              {error ? (
                <span className="mt-1 block text-xs text-red-600">{error}</span>
              ) : (
                <span className="mt-1 block text-xs text-stone-500">Để trống là về giá gốc {formatVnd(DEFAULT_PLAN_PRICES[plan])}.</span>
              )}
            </label>
          );
        })}
      </div>
      <p className="text-sm text-stone-500">Khách đang ở Premium muốn lên VIP trả phần chênh giữa hai giá tại lúc nâng.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu giá"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
