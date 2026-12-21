"use client";

import { useState, useTransition } from "react";
import { setStudioStorageLimit } from "@/app/actions/admin-studio";
import { DEFAULT_STORAGE_GB, STORAGE_GB_MAX, STORAGE_GB_PRESETS } from "@/lib/studio-tags";

/**
 * Admin mở / thu dung lượng của một Studio: chọn nhanh 20 / 50 / 100 / 200 / 500 / 1000 GB hoặc gõ số khác.
 * Cảnh báo khi đặt thấp hơn phần thợ đang dùng (thợ sẽ không tải thêm được tới khi xóa bớt).
 */
export function StorageLimitForm({ profileId, currentGb, usedBytes }: { profileId: string; currentGb: number; usedBytes: number }) {
  const [gb, setGb] = useState(String(currentGb));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const n = Math.trunc(Number(gb));
  const valid = Number.isFinite(n) && n >= 1 && n <= STORAGE_GB_MAX;
  const usedGb = usedBytes / 1024 ** 3;
  const below = valid && n < usedGb;

  const save = (value: number | null) =>
    start(async () => {
      if (below && !confirm(`Studio đang dùng ${usedGb.toFixed(1)} GB, nhiều hơn ${n} GB. Thợ sẽ không tải thêm được tới khi xóa bớt. Vẫn đặt?`)) return;
      const r = await setStudioStorageLimit(profileId, value);
      setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: `Đã đặt ${value ?? DEFAULT_STORAGE_GB} GB` });
    });

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-1.5">
        {STORAGE_GB_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setGb(String(p))}
            className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${n === p ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"}`}
          >
            {p >= 1000 ? `${p / 1000} TB` : `${p} GB`}
            {p === DEFAULT_STORAGE_GB && " (mặc định)"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <input type="number" min={1} max={STORAGE_GB_MAX} step={1} value={gb} onChange={(e) => setGb(e.target.value)} className="w-28 rounded-lg border border-stone-300 px-3 py-1.5 text-right tabular-nums" />
          <span className="text-stone-500">GB</span>
        </label>
        <button type="button" disabled={pending || !valid} onClick={() => save(n)} className="rounded-lg bg-stone-900 px-4 py-1.5 font-semibold text-white disabled:opacity-50">
          Lưu
        </button>
        {currentGb !== DEFAULT_STORAGE_GB && (
          <button type="button" disabled={pending} onClick={() => save(null)} className="rounded-lg px-3 py-1.5 font-semibold text-stone-600 hover:bg-stone-100">
            Về mặc định {DEFAULT_STORAGE_GB} GB
          </button>
        )}
      </div>
      {below && <p className="text-xs font-semibold text-amber-700">Thấp hơn phần đang dùng ({usedGb.toFixed(1)} GB).</p>}
      {msg && <p className={`text-xs font-semibold ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <p className="text-xs text-stone-500">Tính cả ảnh và video của Studio. Mỗi ảnh tối đa 100MB, mỗi video tối đa 1GB.</p>
    </div>
  );
}
