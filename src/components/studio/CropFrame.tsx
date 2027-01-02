"use client";

import { useRef } from "react";
import { useTr } from "@/components/useSiteLang";
import { type Geo, MIN_CROP, cropInside } from "@/lib/photo-edit";

type Box = { x: number; y: number; w: number; h: number };

const HANDLES = [
  ["nw", "left-0 top-0 cursor-nwse-resize"],
  ["ne", "left-full top-0 cursor-nesw-resize"],
  ["sw", "left-0 top-full cursor-nesw-resize"],
  ["se", "left-full top-full cursor-nwse-resize"],
  ["n", "left-1/2 top-0 cursor-ns-resize"],
  ["s", "left-1/2 top-full cursor-ns-resize"],
  ["w", "left-0 top-1/2 cursor-ew-resize"],
  ["e", "left-full top-1/2 cursor-ew-resize"],
] as const;

/** Khung cắt đặt trên ảnh W×H (đã xoay 90°, `scale` = điểm màn hình / điểm ảnh): kéo trong khung để dời, kéo góc hoặc cạnh để đổi cỡ */
export function CropFrame({ geo, W, H, scale, ratio, onChange }: { geo: Geo; W: number; H: number; scale: number; ratio: number | null; onChange: (g: Geo) => void }) {
  const tr = useTr();
  const drag = useRef<{ id: number; mode: string; x: number; y: number; from: Box; last: Box } | null>(null);
  const box: Box = { x: geo.x * W, y: geo.y * H, w: geo.w * W, h: geo.h * H };
  const min = Math.max(MIN_CROP * Math.max(W, H) * 1.2, 24 / scale);

  const put = (b: Box) => onChange({ ...geo, x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H });
  const ok = (b: Box) => cropInside(b, W, H, geo.angle);

  /** Khung mới theo quãng kéo; vượt mép ảnh thì dừng ở chỗ xa nhất còn nằm trong ảnh */
  const reach = (from: Box, to: Box): Box => {
    if (ok(to)) return to;
    const at = (t: number): Box => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t });
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (ok(at(mid))) lo = mid;
      else hi = mid;
    }
    return at(lo);
  };

  const move = (mode: string, f: Box, dx: number, dy: number): Box => {
    if (mode === "move") {
      // Trượt dọc mép: chiều này kẹt thì chiều kia vẫn đi
      const a = reach(f, { ...f, x: f.x + dx });
      return reach(a, { ...a, y: a.y + dy });
    }
    const east = mode.includes("e");
    const west = mode.includes("w");
    const south = mode.includes("s");
    const north = mode.includes("n");
    let w = Math.max(min, f.w + (east ? dx : west ? -dx : 0));
    let h = Math.max(min, f.h + (south ? dy : north ? -dy : 0));
    if (ratio) {
      if (!east && !west) w = h * ratio;
      else if (!north && !south) h = w / ratio;
      else if (w / h > ratio) h = w / ratio;
      else w = h * ratio;
    }
    return reach(f, {
      w,
      h,
      x: west ? f.x + f.w - w : east ? f.x : f.x + (f.w - w) / 2,
      y: north ? f.y + f.h - h : south ? f.y : f.y + (f.h - h) / 2,
    });
  };

  return (
    <div
      data-crop
      className="absolute cursor-move touch-none shadow-[0_0_0_9999px_rgb(12_10_9/0.72)] outline outline-1 outline-white"
      style={{ left: box.x * scale, top: box.y * scale, width: box.w * scale, height: box.h * scale }}
      role="group"
      tabIndex={0}
      aria-label={tr("Khung cắt, dùng phím mũi tên để dời", "Crop frame, use the arrow keys to move it")}
      onKeyDown={(e) => {
        const step = (e.shiftKey ? 20 : 4) / scale;
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!d) return;
        e.preventDefault();
        put(move("move", box, d[0], d[1]));
      }}
      onPointerDown={(e) => {
        if (drag.current) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, mode: (e.target as HTMLElement).dataset.h ?? "move", x: e.clientX, y: e.clientY, from: box, last: box };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        put(move(d.mode, d.from, (e.clientX - d.x) / scale, (e.clientY - d.y) / scale));
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <span aria-hidden className="pointer-events-none absolute inset-0 [background:linear-gradient(to_right,transparent_33.2%,rgb(255_255_255/.45)_33.2%,rgb(255_255_255/.45)_33.5%,transparent_33.5%,transparent_66.5%,rgb(255_255_255/.45)_66.5%,rgb(255_255_255/.45)_66.8%,transparent_66.8%),linear-gradient(to_bottom,transparent_33.2%,rgb(255_255_255/.45)_33.2%,rgb(255_255_255/.45)_33.5%,transparent_33.5%,transparent_66.5%,rgb(255_255_255/.45)_66.5%,rgb(255_255_255/.45)_66.8%,transparent_66.8%)]" />
      {HANDLES.map(([h, cls]) => (
        <span key={h} data-h={h} className={`absolute grid size-10 -translate-x-1/2 -translate-y-1/2 place-content-center ${cls}`}>
          <span aria-hidden className={`pointer-events-none block rounded-sm bg-white shadow ${h.length === 2 ? "size-3.5" : h === "n" || h === "s" ? "h-1.5 w-6" : "h-6 w-1.5"}`} />
        </span>
      ))}
    </div>
  );
}
