"use client";

import { useActionState } from "react";
import { updateLetterPrice, updatePlanPrices, updateStudioPrices } from "@/app/actions/admin";
import { DEFAULT_LETTER_PRICE } from "@/lib/letter-price";
import { DEFAULT_PLAN_PRICES, PLANS, formatVnd } from "@/lib/plans";
import { DEFAULT_STUDIO_PRICES, STUDIO_PLANS } from "@/lib/studio-plans";
import type { FormState } from "@/lib/validation";

type Field = { name: string; label: string; base: number };

const WEDDING_FIELDS: Field[] = [
  { name: "PRICE_PREMIUM", label: `Gói ${PLANS.PREMIUM.label} (đồng)`, base: DEFAULT_PLAN_PRICES.PREMIUM },
  { name: "PRICE_VIP", label: `Gói ${PLANS.VIP.label} (đồng)`, base: DEFAULT_PLAN_PRICES.VIP },
];
const STUDIO_FIELDS: Field[] = [
  { name: "STUDIO_PRICE_PRO", label: `${STUDIO_PLANS.PRO.label} ${STUDIO_PLANS.PRO.gb}GB (đồng / tháng)`, base: DEFAULT_STUDIO_PRICES.PRO },
  { name: "STUDIO_PRICE_MAX", label: `${STUDIO_PLANS.MAX.label} ${STUDIO_PLANS.MAX.gb}GB (đồng / tháng)`, base: DEFAULT_STUDIO_PRICES.MAX },
];

const LETTER_FIELDS: Field[] = [{ name: "PRICE_LETTER", label: "Một lá thư tay (đồng)", base: DEFAULT_LETTER_PRICE }];

type Initial = Record<string, string>;

/** Ô đang trống hoặc gõ dở thì giữ nguyên chữ, còn lại hiện kiểu 89.000 */
const show = (v: string) => (/^\d+$/.test(v) ? Number(v).toLocaleString("vi-VN") : v);

/** Giá gói thiệp: Premium và VIP. Ô trống = giá gốc trong DEFAULT_PLAN_PRICES */
export function PlanPricesForm({ initial }: { initial: Initial }) {
  return <PricesForm fields={WEDDING_FIELDS} save={updatePlanPrices} initial={initial} hint="Khách đang ở Premium muốn lên VIP trả phần chênh giữa hai giá tại lúc nâng." />;
}

/** Giá tháng của gói dung lượng Studio. Ô trống = giá gốc trong DEFAULT_STUDIO_PRICES */
export function StudioPricesForm({ initial }: { initial: Initial }) {
  return <PricesForm fields={STUDIO_FIELDS} save={updateStudioPrices} initial={initial} hint="Trả theo năm được tự tính bằng 10 tháng." />;
}

/** Giá mở link một lá thư tay. Ô trống = DEFAULT_LETTER_PRICE, 0 = miễn phí */
export function LetterPriceForm({ initial }: { initial: Initial }) {
  return <PricesForm fields={LETTER_FIELDS} save={updateLetterPrice} initial={initial} hint="Nhập 0 để thư tay miễn phí. Viết và xem thử lúc nào cũng miễn phí, khách chỉ trả khi lấy link gửi." />;
}

function PricesForm({ fields, save, initial, hint }: { fields: Field[]; save: (prev: FormState, data: FormData) => Promise<FormState>; initial: Initial; hint: string }) {
  const [state, action, pending] = useActionState(save, {});
  const v: Record<string, string> = { ...initial, ...state.values };
  return (
    <form key={JSON.stringify(v)} action={action} className="space-y-5 rounded-2xl bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, label, base }) => {
          const error = state.errors?.[name]?.[0];
          return (
            <label key={name} className="block">
              <span className="field-label">{label}</span>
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
                <span className="mt-1 block text-xs text-stone-500">Để trống là về giá gốc {formatVnd(base)}.</span>
              )}
            </label>
          );
        })}
      </div>
      <p className="text-sm text-stone-500">{hint}</p>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu giá"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
