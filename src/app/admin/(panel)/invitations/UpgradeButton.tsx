"use client";

import { useTransition } from "react";
import { setWeddingPlan } from "@/app/actions/admin";
import type { Plan } from "@/generated/prisma/enums";
import { PLANS, formatVnd } from "@/lib/plans";

/** Nâng gói thủ công (khách đã chuyển khoản ngoài hệ thống): hỏi ghi chú rồi ghi đơn đã thanh toán. */
export function UpgradeButton({ weddingId, label, to, amount }: { weddingId: string; label: string; to: Plan; amount: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const note = window.prompt(
          `Nâng "${label}" lên ${PLANS[to].label} và ghi nhận ${formatVnd(amount)} đã thanh toán.\nGhi chú (VD: mã giao dịch ngân hàng):`,
          "",
        );
        if (note === null) return;
        start(async () => {
          await setWeddingPlan(weddingId, to, note);
        });
      }}
      className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
    >
      {pending ? "…" : `Nâng ${PLANS[to].label}`}
    </button>
  );
}
