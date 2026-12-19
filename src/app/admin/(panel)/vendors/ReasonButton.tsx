"use client";

import { useTransition } from "react";
import { rejectVendorClaim } from "@/app/actions/vendor-claims";
import { moderateVendor } from "@/app/actions/vendors";

/** Từ chối / ẩn trang dịch vụ kèm lý do (chủ trang thấy lý do ở Dịch vụ của tôi) */
export function ReasonButton({ id, mode }: { id: string; mode: "reject" | "hide" }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const reason = prompt(mode === "reject" ? "Lý do từ chối (chủ trang sẽ thấy):" : "Lý do ẩn trang (chủ trang sẽ thấy):", "");
        if (reason === null) return;
        start(() => moderateVendor(id, mode, reason));
      }}
      className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
    >
      {pending ? "…" : mode === "reject" ? "Từ chối" : "Ẩn"}
    </button>
  );
}

/** Từ chối yêu cầu nhận trang kèm lý do (người gửi thấy ở Dịch vụ của tôi) */
export function ClaimRejectButton({ id, suggestion }: { id: string; /** Lý do AI gợi ý, điền sẵn */ suggestion?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const reason = prompt("Lý do từ chối (người gửi sẽ thấy):", suggestion || "Chưa đủ thông tin để xác nhận");
        if (reason === null) return;
        start(() => rejectVendorClaim(id, reason));
      }}
      className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
    >
      {pending ? "…" : "Từ chối"}
    </button>
  );
}
