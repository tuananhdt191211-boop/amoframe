"use client";

import { useState, useTransition } from "react";
import { setRsvpUntil } from "@/app/actions/wedding";
import { useTr } from "@/components/useSiteLang";

const dmy = (key: string) => key.split("-").reverse().join("/");

/** Chủ thiệp chốt danh sách khách: đóng nhận xác nhận tham dự ngay, đặt hạn trả lời, hoặc mở lại. Ngày dạng YYYY-MM-DD, giờ Việt Nam. */
export function RsvpWindow({
  weddingId,
  until,
  closed,
  lastDay,
  today,
}: {
  weddingId: string;
  /** Hạn đang đặt; null = nhận tới hết ngày cưới */
  until: string | null;
  closed: "past" | "early" | null;
  /** Ngày của lễ muộn nhất */
  lastDay: string;
  today: string;
}) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [picking, setPicking] = useState(false);
  const [day, setDay] = useState(until && until >= today ? until : "");
  const save = (v: string | null) =>
    start(async () => {
      await setRsvpUntil(weddingId, v);
      setPicking(false);
    });

  if (closed === "past") {
    return <p className="text-sm text-stone-600">{tr("Lễ cưới đã diễn ra nên phần xác nhận tham dự đã đóng.", "The wedding has taken place, so replies are closed.")}</p>;
  }

  const status = closed
    ? tr("Đã đóng nhận trả lời", "Replies are closed")
    : tr(`Đang nhận trả lời đến hết ngày ${dmy(until ?? lastDay)}`, `Taking replies until the end of ${dmy(until ?? lastDay)}`);
  const hint = closed
    ? tr("Khách mở thiệp vẫn xem được, nhưng không gửi xác nhận được nữa.", "Guests can still open the invitation, but can no longer reply.")
    : tr("Đóng khi đã chốt bàn với nhà hàng. Bạn mở lại lúc nào cũng được.", "Close it once the table count is final. You can reopen any time.");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <span className={`size-2 shrink-0 rounded-full ${closed ? "bg-stone-400" : "bg-emerald-500"}`} aria-hidden />
            {status}
          </p>
          <p className="mt-0.5 text-xs text-stone-500">{hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {closed ? (
            <button type="button" disabled={pending} onClick={() => save(null)} className="btn-primary px-4 py-2 text-sm">
              {tr("Mở lại", "Reopen")}
            </button>
          ) : (
            <>
              <button type="button" disabled={pending} aria-expanded={picking} onClick={() => setPicking(!picking)} className="btn-secondary px-4 py-2 text-sm">
                {until ? tr("Đổi hạn", "Change the deadline") : tr("Đặt hạn trả lời", "Set a deadline")}
              </button>
              <button type="button" disabled={pending} onClick={() => save("now")} className="btn-secondary px-4 py-2 text-sm">
                {tr("Đóng ngay", "Close now")}
              </button>
            </>
          )}
        </div>
      </div>
      {picking && !closed && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (day) save(day);
          }}
          className="flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3"
        >
          <label className="block min-w-0 flex-1 basis-44">
            <span className="field-label">{tr("Nhận trả lời đến hết ngày", "Take replies until the end of")}</span>
            <input type="date" required min={today} max={lastDay} value={day} onChange={(e) => setDay(e.target.value)} className="field-input" />
          </label>
          <button disabled={pending} className="btn-primary px-4 py-2 text-sm">
            {tr("Lưu hạn", "Save")}
          </button>
          {until && (
            <button type="button" disabled={pending} onClick={() => save(null)} className="px-2 py-2 text-sm text-stone-600 hover:underline">
              {tr("Bỏ hạn", "Remove")}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
