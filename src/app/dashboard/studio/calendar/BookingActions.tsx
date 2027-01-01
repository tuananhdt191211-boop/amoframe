"use client";

import { Icon } from "@/components/MenuIcon";
import { useState, useTransition } from "react";
import { deleteBooking, setBookingStatus, setDepositPaid } from "@/app/actions/booking";
import type { BookingStatusKey } from "@/lib/booking";
import { useTr } from "@/components/useSiteLang";

const btn = "rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50";

/**
 * Nút theo trạng thái: xác nhận (báo trùng lịch), xong, hủy kèm lý do, mở lại, xóa;
 * thêm "Đã nhận cọc" một chạm và sao chép tin nhắn xác nhận để dán vào Zalo.
 */
export function BookingActions({
  id,
  status,
  isBlock,
  deposit,
  message,
}: {
  id: string;
  status: BookingStatusKey;
  isBlock: boolean;
  /** null = lịch không có tiền cọc */
  deposit?: { paid: boolean } | null;
  /** Tin nhắn xác nhận soạn sẵn cho khách */
  message?: string | null;
}) {
  const [pending, start] = useTransition();
  const tr = useTr();
  const [msg, setMsg] = useState<{ text: string; conflict?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      prompt(tr("Sao chép tin nhắn này:", "Copy this message:"), message);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const run = (s: "CONFIRMED" | "DONE" | "CANCELLED", opts: { force?: boolean; reason?: string } = {}) =>
    start(async () => {
      const r = await setBookingStatus(id, s, opts);
      setMsg(r.ok ? null : { text: r.message ?? tr("Có lỗi, thử lại.", "Something went wrong, try again."), conflict: r.conflict });
    });

  const cancel = (label: string) => {
    const reason = prompt(`${label} — ${tr("lý do (không bắt buộc):", "reason (optional):")}`, "");
    if (reason !== null) run("CANCELLED", { reason });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {!isBlock && status === "REQUEST" && (
          <>
            <button disabled={pending} onClick={() => run("CONFIRMED")} className={`${btn} border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700`}>
              <Icon name="check" /> {tr("Xác nhận", "Confirm")}
            </button>
            <button disabled={pending} onClick={() => cancel(tr("Từ chối", "Decline"))} className={`${btn} border-rose-300 text-rose-700 hover:bg-rose-50`}>
              {tr("Từ chối", "Decline")}
            </button>
          </>
        )}
        {!isBlock && status === "CONFIRMED" && (
          <>
            <button disabled={pending} onClick={() => run("DONE")} className={`${btn} border-sky-300 text-sky-800 hover:bg-sky-50`}>
              {tr("Đã xong", "Done")}
            </button>
            <button disabled={pending} onClick={() => cancel(tr("Hủy lịch", "Cancel booking"))} className={`${btn} border-rose-300 text-rose-700 hover:bg-rose-50`}>
              {tr("Hủy lịch", "Cancel booking")}
            </button>
          </>
        )}
        {!isBlock && (status === "DONE" || status === "CANCELLED") && (
          <button disabled={pending} onClick={() => run("CONFIRMED")} className={`${btn} border-stone-300 text-stone-700 hover:border-stone-500`}>
            {tr("Mở lại", "Reopen")}
          </button>
        )}
        {deposit && status !== "CANCELLED" && (
          <button
            disabled={pending}
            onClick={() => start(() => setDepositPaid(id, !deposit.paid))}
            className={`${btn} ${deposit.paid ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 text-amber-800 hover:bg-amber-50"}`}
          >
            {deposit.paid ? tr("✓ Đã nhận cọc", "✓ Deposit received") : tr("Đánh dấu đã nhận cọc", "Mark deposit received")}
          </button>
        )}
        {message && (status === "CONFIRMED" || status === "REQUEST") && (
          <button onClick={copy} className={`${btn} border-sky-300 text-sky-800 hover:bg-sky-50`}>
            {copied ? tr("✓ Đã chép", "✓ Copied") : tr("Chép tin nhắn cho khách", "Copy message for client")}
          </button>
        )}
        <button disabled={pending} onClick={() => confirm(tr("Xóa hẳn lịch này?", "Delete this booking for good?")) && start(() => deleteBooking(id))} className={`${btn} border-stone-200 text-stone-500 hover:text-red-600`}>
          {tr("Xóa", "Delete")}
        </button>
      </div>
      {msg && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          {msg.text}
          {msg.conflict && (
            <button disabled={pending} onClick={() => run("CONFIRMED", { force: true })} className="ml-2 font-semibold underline">
              {tr("Vẫn xác nhận", "Confirm anyway")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
