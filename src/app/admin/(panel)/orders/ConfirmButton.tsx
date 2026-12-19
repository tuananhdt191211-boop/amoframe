"use client";

import { useTransition } from "react";
import { confirmOrder } from "@/app/actions/admin";

/** Xác nhận đã nhận tiền (đối chiếu sao kê): hỏi ghi chú rồi nâng gói cho thiệp. */
export function ConfirmButton({ orderId, code, amount }: { orderId: string; code: string; amount: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const note = window.prompt(
          `Xác nhận đã nhận ${amount} cho đơn ${code}? Thiệp sẽ được nâng gói ngay.\nGhi chú (VD: mã giao dịch trên sao kê):`,
          "",
        );
        if (note === null) return;
        start(async () => {
          await confirmOrder(orderId, note);
        });
      }}
      className="rounded-lg border border-emerald-500 bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
    >
      {pending ? "…" : "✓ Đã nhận tiền"}
    </button>
  );
}
