"use client";

import { useTransition } from "react";
import { grantFreeWeddingPlan, revokeFreeWeddingPlan } from "@/app/actions/admin";
import type { Plan } from "@/generated/prisma/enums";
import { PLANS } from "@/lib/plans";

export function GrantFreeButton({
  weddingId,
  label,
  to,
}: {
  weddingId: string;
  label: string;
  to: Extract<Plan, "PREMIUM" | "VIP">;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const note = window.prompt(
          `Mở Public miễn phí gói ${PLANS[to].label} cho "${label}" (không tính doanh thu).\nNhập lý do (VD: Tặng bạn bè, Thiệp mẫu Studio, Khách VIP):`,
          "",
        );
        if (!note || !note.trim()) return;
        start(async () => {
          await grantFreeWeddingPlan(weddingId, to, note);
        });
      }}
      className="rounded-lg border border-emerald-400 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
    >
      {pending ? "…" : `Mở Free ${PLANS[to].label}`}
    </button>
  );
}

export function RevokeFreeButton({ weddingId }: { weddingId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Thu hồi gói miễn phí của thiệp này về gói Miễn phí?")) return;
        start(async () => {
          await revokeFreeWeddingPlan(weddingId);
        });
      }}
      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
    >
      {pending ? "…" : "Thu hồi Free"}
    </button>
  );
}
