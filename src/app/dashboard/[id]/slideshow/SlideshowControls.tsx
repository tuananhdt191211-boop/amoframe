"use client";

import { useState, useTransition } from "react";
import { createSlideshowLink, disableSlideshow, saveSlideshowSettings } from "@/app/actions/slideshow";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { msgIn } from "@/lib/site-messages";

const SECONDS = [4, 5, 7, 10, 15];

/** Bật / tắt, đổi link mới và cài đặt màn chiếu (lưu ngay khi đổi) */
export function SlideshowControls({ weddingId, enabled, initial }: { weddingId: string; enabled: boolean; initial: { seconds: number; wishes: boolean; qr: boolean } }) {
  const tr = useTr();
  const lang = useSiteLang();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const r = await fn().catch(() => ({ ok: false, message: tr("Không lưu được, thử lại sau", "Could not save, try again") }));
      setError(r.ok ? null : r.message ? msgIn(lang, r.message) : null);
    });

  const save = (next: typeof v) => {
    setV(next);
    run(() => saveSlideshowSettings(weddingId, next));
  };

  if (!enabled) {
    return (
      <div>
        <button type="button" disabled={pending} onClick={() => run(() => createSlideshowLink(weddingId))} className="btn-primary !px-5 !py-2.5 text-sm">
          {pending ? tr("Đang bật…", "Turning on…") : tr("Bật slideshow", "Turn on the slideshow")}
        </button>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4 border-t border-stone-100 pt-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-stone-600">{tr("Mỗi ảnh", "Each photo")}</span>
          <select value={v.seconds} onChange={(e) => save({ ...v, seconds: Number(e.target.value) })} disabled={pending} className="field-input !w-auto !py-1.5">
            {SECONDS.map((s) => (
              <option key={s} value={s}>
                {s} {tr("giây", "seconds")}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={v.wishes} onChange={(e) => save({ ...v, wishes: e.target.checked })} disabled={pending} className="h-4 w-4 accent-rose-500" />
          {tr("Hiện lời chúc trực tiếp", "Show live wishes")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={v.qr} onChange={(e) => save({ ...v, qr: e.target.checked })} disabled={pending} className="h-4 w-4 accent-rose-500" />
          {tr("Hiện mã QR gửi lời chúc", "Show the wishes QR code")}
        </label>
      </div>
      <p className="text-xs text-stone-500">{tr("Đổi cài đặt thì tải lại trang slideshow đang chiếu để áp dụng.", "After changing settings, reload the slideshow page that is playing.")}</p>
      <div className="flex flex-wrap gap-3 text-sm">
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(tr("Tạo link mới? Link cũ (kể cả đang mở trên máy chiếu) sẽ ngừng hoạt động.", "Create a new link? The old one (even if open on the projector) stops working.")) && run(() => createSlideshowLink(weddingId))}
          className="rounded-full px-4 py-1.5 font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"
        >
          {tr("Đổi link mới", "New link")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(tr("Tắt slideshow? Link hiện tại ngừng hoạt động.", "Turn off the slideshow? The current link stops working.")) && run(() => disableSlideshow(weddingId))}
          className="rounded-full px-4 py-1.5 font-semibold text-red-600 hover:bg-red-50"
        >
          {tr("Tắt slideshow", "Turn off")}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
