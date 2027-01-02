"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { Icon } from "@/components/MenuIcon";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ZOOM_MAX, ZOOM_MIN, fitOf, type PhotoFit } from "@/lib/section-photos";
import { useTr } from "@/components/useSiteLang";

/** Khung của từng ô ảnh trên thiệp (rộng / cao), để trình chỉnh cắt đúng hình khách sẽ thấy */
export function slotAspect(slotKey: string): number {
  if (slotKey === "hero") return 9 / 16;
  if (slotKey === "invitation") return 4 / 5;
  if (slotKey === "groomPortrait" || slotKey === "bridePortrait") return 3 / 4;
  if (slotKey === "countdown") return 16 / 10;
  if (slotKey.startsWith("event:")) return 16 / 9;
  return 4 / 3; // couple, gift
}

/** Các khung khác mà bố cục của mẫu có thể dùng cho cùng ảnh (xem nhanh bên dưới) */
const OTHER_SHAPES: { aspect: number; vi: string; en: string }[] = [
  { aspect: 9 / 16, vi: "Toàn màn hình", en: "Full screen" },
  { aspect: 3 / 4, vi: "Khung dọc", en: "Portrait" },
  { aspect: 1, vi: "Vuông", en: "Square" },
  { aspect: 16 / 9, vi: "Khung ngang", en: "Landscape" },
];

/** Vẽ ảnh đúng công thức của FittedPhoto (src/templates/Heroes.tsx): object-position + phóng quanh cùng điểm */
export function fittedStyle(fit: PhotoFit): CSSProperties {
  const pos = `${fit.focalX}% ${fit.focalY}%`;
  return { objectPosition: pos, transformOrigin: pos, transform: fit.zoom !== 1 ? `scale(${fit.zoom})` : undefined };
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Trình chỉnh khung ảnh cho một mục của thiệp: kéo ảnh để chọn phần giữ lại, thanh trượt để phóng to,
 * phím mũi tên để dịch từng chút. Khung chính có đúng tỉ lệ của mục đó; hàng khung nhỏ cho thấy cùng ảnh
 * trong các tỉ lệ khác (mẫu khác nhau cắt ảnh bìa khác nhau).
 *
 * Kéo: với object-position p (0–1) và phóng z quanh cùng điểm, mép trái ảnh nằm ở p·(khung − z·rộngẢnh),
 * nên dịch ngón tay dx px ứng với dp = dx / (khung − z·rộngẢnh). Ảnh vừa khít theo chiều nào thì chiều đó không kéo được.
 */
export function PhotoAdjuster({
  src,
  aspect,
  label,
  initial,
  saving,
  onSave,
  onClose,
}: {
  src: string;
  aspect: number;
  label: string;
  initial: Partial<PhotoFit> | null;
  saving?: boolean;
  onSave: (fit: PhotoFit) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [fit, setFit] = useState<PhotoFit>(() => fitOf(initial));
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const natural = useRef<{ w: number; h: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function pan(dx: number, dy: number) {
    const box = frame.current;
    const n = natural.current;
    if (!box || !n) return;
    const fw = box.clientWidth;
    const fh = box.clientHeight;
    const s = Math.max(fw / n.w, fh / n.h);
    setFit((f) => {
      const dX = fw - f.zoom * n.w * s;
      const dY = fh - f.zoom * n.h * s;
      const next = { ...f };
      if (Math.abs(dX) > 1) next.focalX = Math.min(100, Math.max(0, f.focalX + (dx / dX) * 100));
      if (Math.abs(dY) > 1) next.focalY = Math.min(100, Math.max(0, f.focalY + (dy / dY) * 100));
      return next;
    });
  }

  function onDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  }
  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (!last.current) return;
    pan(e.clientX - last.current.x, e.clientY - last.current.y);
    last.current = { x: e.clientX, y: e.clientY };
  }
  function onUp() {
    last.current = null;
    setDragging(false);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 5 : 1;
    const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = map[e.key];
    if (!d) return;
    e.preventDefault();
    // Phím: dịch thẳng điểm giữ lại (ngược chiều kéo: → là xem phần bên phải ảnh)
    setFit((f) => ({ ...f, focalX: Math.min(100, Math.max(0, f.focalX + d[0])), focalY: Math.min(100, Math.max(0, f.focalY + d[1])) }));
  }

  const style = fittedStyle(fit);
  const wide = aspect >= 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr(`Chỉnh khung ảnh: ${label}`, `Adjust photo: ${label}`)}
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-3">
          <div className="min-w-0">
            <h3 className="font-semibold text-stone-900">{tr("Chỉnh khung ảnh", "Adjust photo")}</h3>
            <p className="truncate text-xs text-stone-500">{label}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100" aria-label={tr("Đóng", "Close")}>
            <Icon name="close" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="flex flex-col items-center justify-center rounded-xl bg-[repeating-conic-gradient(#f5f5f4_0_25%,#e7e5e4_0_50%)] bg-[length:16px_16px] p-4">
            <div
              ref={frame}
              tabIndex={0}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              style={{ aspectRatio: String(aspect), width: wide ? "min(100%, 30rem)" : undefined, height: wide ? undefined : "min(58dvh, 30rem)" }}
              className={`relative max-w-full touch-none select-none overflow-hidden rounded-xl bg-stone-900 shadow-lg outline-none ring-brand focus-visible:ring-2 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            >
              <img
                src={src}
                alt=""
                draggable={false}
                onLoad={(e) => (natural.current = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                style={style}
              />
              {/* Lưới một phần ba: đặt mắt / khuôn mặt gần các giao điểm cho bố cục đẹp */}
              <div
                aria-hidden
                className={`pointer-events-none absolute inset-0 transition-opacity ${dragging ? "opacity-100" : "opacity-40"}`}
                style={{
                  backgroundImage:
                    "linear-gradient(to right, transparent calc(33.33% - 0.5px), rgb(255 255 255 / 0.7) calc(33.33% - 0.5px) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px) calc(66.66% - 0.5px), rgb(255 255 255 / 0.7) calc(66.66% - 0.5px) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)), linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgb(255 255 255 / 0.7) calc(33.33% - 0.5px) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px) calc(66.66% - 0.5px), rgb(255 255 255 / 0.7) calc(66.66% - 0.5px) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))",
                }}
              />
            </div>
            <p className="mt-3 text-center text-xs text-stone-500">{tr("Kéo ảnh để chọn phần hiện trên thiệp · phím mũi tên để dịch từng chút", "Drag the photo to choose what shows · arrow keys to nudge")}</p>
          </div>

          <div className="space-y-5">
            <div>
              <label className="flex items-center justify-between text-sm font-medium text-stone-800">
                {tr("Phóng to", "Zoom")}
                <span className="tabular-nums text-xs text-stone-500">{fit.zoom.toFixed(2)}×</span>
              </label>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFit((f) => ({ ...f, zoom: Math.max(ZOOM_MIN, round(f.zoom - 0.1)) }))}
                  className="h-8 w-8 shrink-0 rounded-lg border border-stone-200 text-lg leading-none hover:bg-stone-50"
                  aria-label={tr("Thu nhỏ", "Zoom out")}
                >
                  −
                </button>
                <input
                  type="range"
                  min={ZOOM_MIN}
                  max={ZOOM_MAX}
                  step={0.01}
                  value={fit.zoom}
                  onChange={(e) => setFit((f) => ({ ...f, zoom: Number(e.target.value) }))}
                  className="w-full accent-brand"
                  aria-label={tr("Độ phóng", "Zoom level")}
                />
                <button
                  type="button"
                  onClick={() => setFit((f) => ({ ...f, zoom: Math.min(ZOOM_MAX, round(f.zoom + 0.1)) }))}
                  className="h-8 w-8 shrink-0 rounded-lg border border-stone-200 text-lg leading-none hover:bg-stone-50"
                  aria-label={tr("Phóng to", "Zoom in")}
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFit({ focalX: 50, focalY: 28, zoom: 1 })} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium hover:border-brand hover:text-brand">
                {tr("Ưu tiên khuôn mặt", "Keep faces")}
              </button>
              <button type="button" onClick={() => setFit({ focalX: 50, focalY: 50, zoom: 1 })} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium hover:border-brand hover:text-brand">
                {tr("Căn giữa", "Center")}
              </button>
            </div>

            <div>
              <p className="text-xs font-medium text-stone-500">{tr("Trong các khung khác", "In other frames")}</p>
              <div className="mt-2 flex items-end gap-2">
                {OTHER_SHAPES.map((o) => (
                  <figure key={o.vi} className="min-w-0 flex-1">
                    <div className="relative w-full overflow-hidden rounded-md bg-stone-200" style={{ aspectRatio: String(o.aspect) }}>
                      <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" style={style} />
                    </div>
                    <figcaption className="mt-1 truncate text-center text-[10px] text-stone-500">{tr(o.vi, o.en)}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-100 px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" disabled={saving} onClick={() => onSave({ focalX: Math.round(fit.focalX), focalY: Math.round(fit.focalY), zoom: Math.round(fit.zoom * 100) / 100 })} className="btn-primary text-sm disabled:opacity-60">
            {saving ? tr("Đang lưu…", "Saving…") : tr("Lưu khung ảnh", "Save")}
          </button>
        </div>
      </div>
    </div>
  );
}
