"use client";
/* eslint-disable @next/next/no-img-element -- logo PNG phát qua route riêng */

import { useActionState, useState } from "react";
import { saveWatermarkSettings } from "@/app/actions/studio-watermark";
import type { StudioActionState } from "@/app/actions/studio";
import { useTr } from "@/components/useSiteLang";
import { WM_LIMITS, WM_POSITIONS, WM_POSITION_LABEL, type WmPosition } from "@/lib/studio-watermark";

/** Toạ độ CSS của logo trong khung xem trước 3:2 (lề 3% cạnh ngắn = 2% bề ngang, 3% bề dọc), khớp wmPlacement */
function previewStyle(pos: WmPosition, scale: number, opacity: number): React.CSSProperties {
  const col = pos.endsWith("w") ? 0 : pos.endsWith("e") ? 2 : 1;
  const row = pos.startsWith("n") ? 0 : pos.startsWith("s") ? 2 : 1;
  return {
    width: `${scale}%`,
    opacity: opacity / 100,
    ...(col === 0 ? { left: "2%" } : col === 2 ? { right: "2%" } : { left: "50%" }),
    ...(row === 0 ? { top: "3%" } : row === 2 ? { bottom: "3%" } : { top: "50%" }),
    transform: `translate(${col === 1 ? "-50%" : "0"}, ${row === 1 ? "-50%" : "0"})`,
  };
}

/** Chọn vị trí (9 ô), cỡ và độ đậm logo, xem trước ngay trên một khung ảnh mẫu */
export function WatermarkSettings({ logoUrl, initial }: { logoUrl: string | null; initial: { position: WmPosition; scale: number; opacity: number } }) {
  const tr = useTr();
  const [state, action, pending] = useActionState<StudioActionState, FormData>(saveWatermarkSettings, {});
  const [pos, setPos] = useState<WmPosition>(initial.position);
  const [scale, setScale] = useState(initial.scale);
  const [opacity, setOpacity] = useState(initial.opacity);
  const dirty = pos !== initial.position || scale !== initial.scale || opacity !== initial.opacity;

  return (
    <form action={action} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4">
      <div>
        <p className="text-sm font-semibold">{tr("Cách đóng logo", "Logo placement")}</p>
        <p className="text-xs text-stone-500">
          {tr(
            "Áp dụng cho ảnh tải lên từ giờ ở các album bật “Đóng watermark ảnh xem trước”. Bản gốc khách tải về không có logo.",
            "Applies to photos uploaded from now on in albums with “Watermark previews” on. Originals clients download have no logo.",
          )}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div
          className="relative aspect-[3/2] overflow-hidden rounded-xl bg-[linear-gradient(135deg,#a8a29e_0%,#d6d3d1_35%,#78716c_70%,#44403c_100%)]"
          role="img"
          aria-label={tr("Xem trước vị trí logo trên ảnh", "Preview of the logo on a photo")}
        >
          {logoUrl ? (
            <img src={logoUrl} alt="" className="absolute h-auto max-h-[94%] object-contain" style={previewStyle(pos, scale, opacity)} />
          ) : (
            <span className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-white">{tr("Tải logo PNG ở trên để xem trước", "Upload a PNG logo above to preview")}</span>
          )}
        </div>
        <fieldset>
          <legend className="field-label">{tr("Vị trí", "Position")}</legend>
          <div className="grid w-36 grid-cols-3 gap-1.5">
            {WM_POSITIONS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPos(p)}
                aria-pressed={pos === p}
                aria-label={tr(WM_POSITION_LABEL[p].vi, WM_POSITION_LABEL[p].en)}
                title={tr(WM_POSITION_LABEL[p].vi, WM_POSITION_LABEL[p].en)}
                className={`grid aspect-square place-items-center rounded-lg ring-1 transition ${pos === p ? "bg-rose-500 ring-rose-500" : "bg-stone-50 ring-stone-200 hover:ring-rose-300"}`}
              >
                <span className={`size-2 rounded-full ${pos === p ? "bg-white" : "bg-stone-400"}`} />
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <input type="hidden" name="position" value={pos} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">
            {tr("Cỡ logo", "Logo size")} · {scale}% {tr("bề ngang ảnh", "of photo width")}
          </span>
          <input type="range" name="scale" min={WM_LIMITS.scale.min} max={WM_LIMITS.scale.max} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-rose-500" />
        </label>
        <label className="block">
          <span className="field-label">
            {tr("Độ đậm", "Opacity")} · {opacity}%
          </span>
          <input type="range" name="opacity" min={WM_LIMITS.opacity.min} max={WM_LIMITS.opacity.max} step={5} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-rose-500" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending || !dirty} className="btn-primary px-5 py-2 text-sm disabled:opacity-50">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu cách đóng logo", "Save logo placement")}
        </button>
        {state.ok && !dirty && <p className="text-sm text-emerald-700">{tr("Đã lưu.", "Saved.")}</p>}
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      </div>
    </form>
  );
}
