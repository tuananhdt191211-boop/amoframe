"use client";
/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type React from "react";
import { Vignette, adjustStyle } from "@/app/slideshow/SlideView";
import { useTr } from "@/components/useSiteLang";
import { PHOTO_FILTERS, readAdjust, type PhotoAdjust, type PhotoFilter } from "@/lib/slideshow-slides";

/** Một ảnh cần chỉnh: `aspect` = rộng / cao của khung ảnh trên slide, để khung xem đúng phần ảnh bị cắt */
export type AdjustCell = { src: string; aspect: number; adj?: PhotoAdjust };

/**
 * Chỉnh ảnh trên slideshow (không đụng ảnh gốc): kéo ảnh trong khung để chọn phần hiện ra, phóng to, bộ lọc màu,
 * sáng / tương phản / độ rực, lật ngang, viền tối. Slide nhiều ảnh: các thẻ "Ô 1, Ô 2…" để chỉnh từng ô.
 */
export function PhotoAdjustDialog({
  cells,
  start = 0,
  onDone,
  onClose,
}: {
  cells: AdjustCell[];
  start?: number;
  onDone: (adjs: (PhotoAdjust | undefined)[]) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [adjs, setAdjs] = useState<(PhotoAdjust | undefined)[]>(() => cells.map((c) => c.adj));
  const [at, setAt] = useState(Math.min(start, cells.length - 1));
  const [panning, setPanning] = useState(false);
  const frame = useRef<HTMLDivElement | null>(null);
  const cell = cells[at];
  const adj = adjs[at] ?? {};

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const set = (p: Partial<PhotoAdjust>) => setAdjs((list) => list.map((a, k) => (k === at ? readAdjust({ ...a, ...p }) : a)));

  // Kéo ảnh trong khung: điểm lấy nét đi ngược hướng kéo (kéo ảnh sang phải = thấy phần bên trái)
  const pan = (e: React.PointerEvent) => {
    if (e.button !== 0 || !frame.current) return;
    e.preventDefault();
    const rect = frame.current.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const p0 = { x: adj.px ?? 50, y: adj.py ?? 50 };
    const k = 1.6 / (adj.zoom ?? 1);
    setPanning(true);
    const move = (ev: PointerEvent) => {
      const x = p0.x - ((ev.clientX - sx) / rect.width) * 100 * k;
      const y = p0.y - ((ev.clientY - sy) / rect.height) * 100 * k;
      set({ px: Math.max(0, Math.min(100, x)), py: Math.max(0, Math.min(100, y)) });
    };
    const up = () => {
      setPanning(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const slider = (key: "bright" | "contrast" | "sat", vi: string, en: string) => (
    <label className="block">
      <span className="flex justify-between text-xs font-semibold text-stone-600">
        <span>{tr(vi, en)}</span>
        <span className="tabular-nums text-stone-400">{adj[key] ?? 0}</span>
      </span>
      <input type="range" min={-50} max={50} step={1} value={adj[key] ?? 0} onChange={(e) => set({ [key]: Number(e.target.value) })} className="mt-1 w-full accent-rose-600" />
    </label>
  );
  const toggle = (key: "flip" | "vignette", vi: string, en: string) => (
    <button
      type="button"
      aria-pressed={!!adj[key]}
      onClick={() => set({ [key]: !adj[key] })}
      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${adj[key] ? "border-rose-500 bg-rose-50 text-rose-700" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
    >
      {tr(vi, en)}
    </button>
  );

  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-3 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3">
          <div>
            <h3 className="font-semibold">{tr("Chỉnh ảnh", "Edit photo")}</h3>
            <p className="text-xs text-stone-500">{tr("Chỉ đổi cách ảnh hiện trên slideshow, ảnh gốc trong thư viện giữ nguyên.", "Only changes how the photo shows in the slideshow; the original stays untouched.")}</p>
          </div>
          {cells.length > 1 && (
            <div className="flex gap-1">
              {cells.map((_, n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAt(n)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${n === at ? "bg-rose-600 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
                >
                  {tr(`Ô ${n + 1}`, `Box ${n + 1}`)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,1fr)_19rem]">
          {/* Khung xem: đúng tỉ lệ ô ảnh trên slide, kéo để chọn phần ảnh */}
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-stone-900 p-3">
            <div
              ref={frame}
              onPointerDown={pan}
              className={`relative w-full touch-none overflow-hidden rounded-md bg-stone-800 ${panning ? "cursor-grabbing" : "cursor-grab"}`}
              style={{ aspectRatio: String(cell.aspect), maxWidth: `calc(58vh * ${cell.aspect})` }}
            >
              <img src={cell.src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" style={adjustStyle(adjs[at])} />
              <Vignette on={adj.vignette} />
              {panning && (
                <span className="pointer-events-none absolute inset-0 z-[2]" aria-hidden>
                  <span className="absolute inset-y-0 left-1/3 w-px bg-white/50" />
                  <span className="absolute inset-y-0 left-2/3 w-px bg-white/50" />
                  <span className="absolute inset-x-0 top-1/3 h-px bg-white/50" />
                  <span className="absolute inset-x-0 top-2/3 h-px bg-white/50" />
                </span>
              )}
            </div>
            <p className="text-center text-[11px] text-stone-300">{tr("Kéo ảnh để chọn phần hiện trong khung. Phóng to để cắt sát hơn.", "Drag the photo to choose what shows in the frame. Zoom in to crop tighter.")}</p>
          </div>

          <div className="space-y-4">
            <label className="block">
              <span className="flex justify-between text-xs font-semibold text-stone-600">
                <span>{tr("Phóng to", "Zoom")}</span>
                <span className="tabular-nums text-stone-400">{(adj.zoom ?? 1).toFixed(2)}×</span>
              </span>
              <input type="range" min={1} max={3} step={0.05} value={adj.zoom ?? 1} onChange={(e) => set({ zoom: Number(e.target.value) })} className="mt-1 w-full accent-rose-600" />
            </label>

            <div>
              <p className="text-xs font-semibold text-stone-600">{tr("Bộ lọc màu", "Filter")}</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {(Object.keys(PHOTO_FILTERS) as PhotoFilter[]).map((k) => {
                  const on = (adj.filter ?? "none") === k;
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => set({ filter: k })} className="text-center">
                      <span className={`block aspect-square overflow-hidden rounded-md ring-2 ${on ? "ring-rose-500" : "ring-transparent hover:ring-stone-300"}`}>
                        <img src={cell.src} alt="" className="h-full w-full object-cover" style={{ filter: PHOTO_FILTERS[k].css || undefined }} />
                      </span>
                      <span className={`mt-0.5 block truncate text-[10px] ${on ? "font-semibold text-rose-700" : "text-stone-600"}`}>{tr(PHOTO_FILTERS[k].vi, PHOTO_FILTERS[k].en)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {slider("bright", "Độ sáng", "Brightness")}
            {slider("contrast", "Tương phản", "Contrast")}
            {slider("sat", "Độ rực màu", "Saturation")}

            <div className="flex flex-wrap gap-1.5">
              {toggle("flip", "Lật ngang", "Flip")}
              {toggle("vignette", "Viền tối", "Vignette")}
              <button type="button" onClick={() => setAdjs((list) => list.map((a, k) => (k === at ? undefined : a)))} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-stone-500 hover:text-red-600">
                {tr("Về ảnh gốc", "Reset")}
              </button>
            </div>
            {cells.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  // Chép màu (lọc, sáng, tương phản, độ rực, viền tối) sang mọi ô, giữ phần cắt riêng của từng ô
                  setAdjs((list) =>
                    list.map((a, k) =>
                      k === at ? a : readAdjust({ zoom: a?.zoom, px: a?.px, py: a?.py, flip: a?.flip, filter: adj.filter, bright: adj.bright, contrast: adj.contrast, sat: adj.sat, vignette: adj.vignette }),
                    ),
                  )
                }
                className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-rose-400"
              >
                {tr("Dùng màu này cho mọi ô", "Use these colors on every box")}
              </button>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-stone-100 px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm font-semibold text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" onClick={() => onDone(adjs)} className="btn-primary !px-5 !py-2 text-sm">
            {tr("Áp dụng", "Apply")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
