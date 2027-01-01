"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadErrorText } from "@/lib/client-image";
import {
  BG_DEFAULT,
  blurredBackdrop,
  combineAlpha,
  composite,
  coverage,
  guidedFilter,
  hexColor,
  luminance,
  paintStroke,
  resizeFloat,
  shapeAlpha,
  type BgEdits,
  type BgMode,
} from "@/lib/photo-background";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/**
 * Trình sửa ảnh của thiệp: xoay, lật, độ sáng, tương phản, độ rực màu, nhiệt độ màu, làm mờ đen (phim) và bộ lọc có sẵn.
 * Xử lý từng điểm ảnh trên canvas (không dùng ctx.filter vì Safari cũ chưa có), xem trước trên bản thu nhỏ,
 * khi lưu thì vẽ lại ở cỡ đầy đủ và gửi JPEG lên PUT /api/weddings/[id]/photos/[photoId]: id ảnh giữ nguyên
 * nên mọi mục đang dùng ảnh này trên thiệp đổi theo.
 *
 * Nền ảnh (kiểu Photoshop): tách người / vật chính bằng mô hình chạy trong trình duyệt (photo-segment.ts), rồi
 * xoá phông (làm mờ nền), xoá nền (trong suốt, lưu PNG) hoặc thay nền một màu; chỉnh viền và cọ sửa tay.
 * Mặt nạ giữ ở hướng gốc của ảnh, nên xoay / lật sau khi tách nền vẫn đúng. Khi có đổi nền, mặc định lưu thành
 * ảnh mới (POST /api/weddings/[id]/photos) để giữ ảnh gốc.
 */

export type PhotoEdits = {
  /** Độ xoay theo chiều kim đồng hồ: 0, 90, 180, 270 */
  rotate: number;
  flip: boolean;
  /** -50..50 */
  brightness: number;
  /** -50..50 */
  contrast: number;
  /** -100..50 (-100 = đen trắng) */
  saturation: number;
  /** -50..50 (âm = lạnh, dương = ấm) */
  warmth: number;
  /** 0..50: nâng vùng tối lên cho cảm giác phim */
  fade: number;
};

const ORIGINAL: PhotoEdits = { rotate: 0, flip: false, brightness: 0, contrast: 0, saturation: 0, warmth: 0, fade: 0 };

type Tone = Omit<PhotoEdits, "rotate" | "flip">;
const PRESETS: { id: string; vi: string; en: string; tone: Tone }[] = [
  { id: "none", vi: "Gốc", en: "Original", tone: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, fade: 0 } },
  { id: "warm", vi: "Ấm áp", en: "Warm", tone: { brightness: 5, contrast: 5, saturation: 10, warmth: 22, fade: 0 } },
  { id: "bright", vi: "Trong trẻo", en: "Airy", tone: { brightness: 12, contrast: -6, saturation: 4, warmth: -6, fade: 6 } },
  { id: "film", vi: "Phim", en: "Film", tone: { brightness: 0, contrast: 12, saturation: -14, warmth: 10, fade: 18 } },
  { id: "vintage", vi: "Cổ điển", en: "Vintage", tone: { brightness: 4, contrast: -10, saturation: -35, warmth: 24, fade: 24 } },
  { id: "vivid", vi: "Rực rỡ", en: "Vivid", tone: { brightness: 2, contrast: 14, saturation: 30, warmth: 4, fade: 0 } },
  { id: "cool", vi: "Mát lạnh", en: "Cool", tone: { brightness: 4, contrast: 6, saturation: -6, warmth: -22, fade: 4 } },
  { id: "bw", vi: "Đen trắng", en: "B&W", tone: { brightness: 0, contrast: 14, saturation: -100, warmth: 0, fade: 4 } },
];

const SLIDERS: { key: keyof Tone; vi: string; en: string; min: number; max: number }[] = [
  { key: "brightness", vi: "Độ sáng", en: "Brightness", min: -50, max: 50 },
  { key: "contrast", vi: "Tương phản", en: "Contrast", min: -50, max: 50 },
  { key: "saturation", vi: "Độ rực màu", en: "Saturation", min: -100, max: 50 },
  { key: "warmth", vi: "Nhiệt độ màu", en: "Warmth", min: -50, max: 50 },
  { key: "fade", vi: "Màu phim", en: "Fade", min: 0, max: 50 },
];

const isOriginalTone = (e: PhotoEdits) => e.brightness === 0 && e.contrast === 0 && e.saturation === 0 && e.warmth === 0 && e.fade === 0;
const sameTone = (a: Tone, b: PhotoEdits) => SLIDERS.every((s) => a[s.key] === b[s.key]);

/** Áp chỉnh màu lên mảng RGBA tại chỗ. Sáng / tương phản / phim gộp vào một bảng tra 256 giá trị. */
export function applyTone(px: Uint8ClampedArray, e: Tone) {
  if (e.brightness === 0 && e.contrast === 0 && e.saturation === 0 && e.warmth === 0 && e.fade === 0) return;
  const c = e.contrast * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const b = e.brightness * 2.55;
  const fade = e.fade / 100;
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    let x = cf * (v - 128) + 128 + b;
    x = x + fade * (110 - x) * (1 - x / 255); // nâng vùng tối, giữ vùng sáng
    lut[v] = x;
  }
  const sat = 1 + e.saturation / 100;
  const w = e.warmth * 0.6;
  for (let i = 0; i < px.length; i += 4) {
    let r = lut[px[i]];
    let g = lut[px[i + 1]];
    let bl = lut[px[i + 2]];
    if (sat !== 1) {
      const l = 0.299 * r + 0.587 * g + 0.114 * bl;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      bl = l + (bl - l) * sat;
    }
    if (w !== 0) {
      r += w;
      g += w * 0.15;
      bl -= w;
    }
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = bl;
  }
}

/** Vẽ `src` (cỡ w×h) đã xoay / lật vào `canvas` (đặt lại cỡ canvas) */
function paintOriented(canvas: HTMLCanvasElement, src: CanvasImageSource, w: number, h: number, e: PhotoEdits) {
  const side = e.rotate % 180 !== 0;
  canvas.width = side ? h : w;
  canvas.height = side ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((e.rotate * Math.PI) / 180);
  if (e.flip) ctx.scale(-1, 1);
  ctx.drawImage(src, -w / 2, -h / 2, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

/** Ảnh gốc (chưa xoay) thu về cạnh dài tối đa `maxSide`, dạng điểm ảnh */
function scaledPixels(img: HTMLImageElement, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, data: ctx.getImageData(0, 0, w, h) };
}

/** Bản làm việc: ảnh ≤ 1000px chưa xoay, mặt nạ và lớp cọ cùng cỡ với nó */
type Work = { w: number; h: number; data: ImageData };

/** Nền ảnh đang chỉnh: mặt nạ cuối (cỡ bản làm việc) + kiểu nền */
type BgRender = { alpha: Float32Array; bg: BgEdits; work: Work };

/** Ảnh cuối cùng (cỡ đầy đủ): JPEG, hoặc PNG khi nền trong suốt */
async function renderEdited(img: HTMLImageElement, e: PhotoEdits, bgr: BgRender | null): Promise<{ blob: Blob; png: boolean }> {
  const full = scaledPixels(img, 2400);
  const { width: W, height: H } = full.data;
  const px = full.data.data;
  applyTone(px, e);
  const mode = bgr?.bg.mode ?? "keep";
  if (bgr && mode !== "keep") {
    const { work } = bgr;
    const alpha = resizeFloat(bgr.alpha, work.w, work.h, W, H);
    let backdrop: Uint8ClampedArray | null = null;
    if (mode === "blur") {
      backdrop = blurredBackdrop(work.data.data, bgr.alpha, work.w, work.h, bgr.bg.blur, W, H);
      applyTone(backdrop, e);
    }
    composite(px, alpha, mode, { bg: backdrop, color: hexColor(bgr.bg.color) });
  }
  full.canvas.getContext("2d")!.putImageData(full.data, 0, 0);
  const out = paintOriented(document.createElement("canvas"), full.canvas, W, H, e);
  const png = mode === "remove";
  const blob = await new Promise<Blob>((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), png ? "image/png" : "image/jpeg", 0.92),
  );
  return { blob, png };
}

const BG_MODES: { id: BgMode; vi: string; en: string }[] = [
  { id: "keep", vi: "Giữ nền", en: "Keep" },
  { id: "blur", vi: "Xoá phông", en: "Blur" },
  { id: "remove", vi: "Xoá nền", en: "Remove" },
  { id: "color", vi: "Nền màu", en: "Colour" },
];

const BG_COLORS = ["#ffffff", "#f7f1e8", "#f3dcd8", "#e2e8da", "#dde6ee", "#1f1b18"];

const CHECKER = "repeating-conic-gradient(#d6d3d1 0% 25%, #fafaf9 0% 50%) 0 0 / 18px 18px";

type Tool = "off" | "keep" | "erase";

export function PhotoEditor({
  weddingId,
  photoId,
  src,
  label,
  onClose,
  onSaved,
}: {
  weddingId: string;
  photoId: string;
  /** URL ảnh cỡ lớn (cùng nguồn, nên canvas đọc được điểm ảnh) */
  src: string;
  label?: string;
  onClose: () => void;
  /** `added` = đã lưu thành ảnh mới (ảnh gốc giữ nguyên), `photo` là ảnh mới đó */
  onSaved: (photo: { id: string; storageKey: string }, info: { added: boolean }) => void;
}) {
  const tr = useTr();
  const [edits, setEdits] = useState<PhotoEdits>(ORIGINAL);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);

  /* ── Nền ảnh ── */
  const [bg, setBg] = useState<BgEdits>(BG_DEFAULT);
  const [seg, setSeg] = useState<{ status: "idle" | "loading" | "ready" | "error"; kind?: "person" | "object"; weak?: boolean }>({ status: "idle" });
  const [tool, setTool] = useState<Tool>("off");
  const [brushSize, setBrushSize] = useState(35);
  /** Tăng mỗi nét cọ (vẽ lại xem trước) / mỗi lần nhả cọ (làm mờ nền lại) */
  const [brushVersion, setBrushVersion] = useState(0);
  const [brushCommit, setBrushCommit] = useState(0);
  const [keepOriginal, setKeepOriginal] = useState(true);
  const [ring, setRing] = useState<{ x: number; y: number; d: number } | null>(null);
  const work = useRef<Work | null>(null);
  /** Mặt nạ mềm từ mô hình, đã bám viền (cỡ bản làm việc) */
  const soft = useRef<Float32Array | null>(null);
  /** Lớp cọ sửa tay -1..1 (cỡ bản làm việc) */
  const brush = useRef<Float32Array | null>(null);
  const alphaCache = useRef<{ key: string; alpha: Float32Array } | null>(null);
  const blurCache = useRef<{ key: string; px: Uint8ClampedArray } | null>(null);
  const temp = useRef<HTMLCanvasElement | null>(null);
  const stroke = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const el = new Image();
    el.decoding = "async";
    el.onload = () => {
      const { data } = scaledPixels(el, 1000);
      work.current = { w: data.width, h: data.height, data };
      setImg(el);
    };
    el.onerror = () => setLoadError(true);
    el.src = src;
  }, [src]);

  const bgActive = bg.mode !== "keep" && seg.status === "ready";

  /** Mặt nạ cuối hiện tại (đệm theo độ mịn viền, thu / nới viền và nét cọ) */
  const currentAlpha = useCallback((): Float32Array | null => {
    if (!soft.current) return null;
    const key = `${bg.feather}|${bg.shift}|${brushVersion}`;
    if (alphaCache.current?.key !== key) {
      alphaCache.current = { key, alpha: combineAlpha(shapeAlpha(soft.current, bg.feather, bg.shift), brush.current) };
    }
    return alphaCache.current.alpha;
  }, [bg.feather, bg.shift, brushVersion]);

  const busy = saving || seg.status === "loading";
  const close = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  // Vẽ bản xem trước (gộp các lần kéo thanh trượt / nét cọ vào một khung hình)
  useEffect(() => {
    if (!img) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const out = view.current;
      const wk = work.current;
      if (!out || !wk) return;
      const copy = new ImageData(new Uint8ClampedArray(wk.data.data), wk.w, wk.h);
      if (!comparing) {
        applyTone(copy.data, edits);
        const alpha = bgActive ? currentAlpha() : null;
        if (alpha) {
          let backdrop: Uint8ClampedArray | null = null;
          if (bg.mode === "blur") {
            // Nét cọ đang kéo dở: dùng nền mờ cũ, nhả cọ mới làm mờ lại (làm mờ tốn thời gian nhất)
            const key = `${bg.blur}|${bg.feather}|${bg.shift}|${brushCommit}`;
            if (blurCache.current?.key !== key) blurCache.current = { key, px: blurredBackdrop(wk.data.data, alpha, wk.w, wk.h, bg.blur, wk.w, wk.h) };
            backdrop = new Uint8ClampedArray(blurCache.current.px);
            applyTone(backdrop, edits);
          }
          composite(copy.data, alpha, bg.mode, { bg: backdrop, color: hexColor(bg.color) });
        }
      }
      const t = (temp.current ??= document.createElement("canvas"));
      t.width = wk.w;
      t.height = wk.h;
      t.getContext("2d")!.putImageData(copy, 0, 0);
      paintOriented(out, t, wk.w, wk.h, edits);
    });
    return () => cancelAnimationFrame(frame.current);
  }, [img, edits, comparing, bg, bgActive, currentAlpha, brushCommit]);

  /** Chạy mô hình tách người / vật chính (tải lần đầu), rồi đổi sang kiểu nền `mode` */
  async function chooseMode(mode: BgMode) {
    setBg((b) => ({ ...b, mode }));
    if (mode === "keep" || soft.current || seg.status === "loading") return;
    const wk = work.current;
    if (!wk) return;
    setSeg({ status: "loading" });
    try {
      const { segmentSubject } = await import("@/lib/photo-segment");
      const c = document.createElement("canvas");
      c.width = wk.w;
      c.height = wk.h;
      c.getContext("2d")!.putImageData(wk.data, 0, 0);
      const { mask, kind } = await segmentSubject(c);
      const r = Math.max(3, Math.round(Math.max(wk.w, wk.h) / 110));
      soft.current = guidedFilter(luminance(wk.data.data, wk.w, wk.h), mask, wk.w, wk.h, r, 1e-3);
      brush.current = new Float32Array(wk.w * wk.h);
      alphaCache.current = null;
      blurCache.current = null;
      setSeg({ status: "ready", kind, weak: coverage(soft.current) < 0.015 });
    } catch (e) {
      console.error("segment", e);
      setSeg({ status: "error" });
      setBg((b) => ({ ...b, mode: "keep" }));
    }
  }

  /** Điểm trên canvas xem trước (đã xoay / lật) -> điểm trên bản làm việc (hướng gốc) */
  function toWork(clientX: number, clientY: number) {
    const out = view.current;
    const wk = work.current;
    if (!out || !wk) return null;
    const rect = out.getBoundingClientRect();
    const cx = ((clientX - rect.left) / rect.width) * out.width - out.width / 2;
    const cy = ((clientY - rect.top) / rect.height) * out.height - out.height / 2;
    const th = (edits.rotate * Math.PI) / 180;
    const su = cx * Math.cos(th) + cy * Math.sin(th);
    const v = -cx * Math.sin(th) + cy * Math.cos(th);
    const u = edits.flip ? -su : su;
    return { x: u + wk.w / 2, y: v + wk.h / 2, scale: rect.width / out.width };
  }

  const brushRadius = () => {
    const wk = work.current;
    return wk ? Math.max(2, (brushSize / 100) * 0.08 * Math.max(wk.w, wk.h)) : 10;
  };

  const brushing = bgActive && tool !== "off" && !comparing;

  function paintAt(clientX: number, clientY: number, from: { x: number; y: number } | null) {
    const wk = work.current;
    const p = toWork(clientX, clientY);
    if (!wk || !p || !brush.current) return null;
    const a = from ?? p;
    paintStroke(brush.current, wk.w, wk.h, a.x, a.y, p.x, p.y, brushRadius(), tool === "keep" ? 1 : -1);
    setBrushVersion((v) => v + 1);
    return p;
  }

  function moveRing(e: React.PointerEvent<HTMLCanvasElement>) {
    const out = view.current;
    if (!out) return;
    const rect = out.getBoundingClientRect();
    setRing({ x: e.clientX - rect.left, y: e.clientY - rect.top, d: 2 * brushRadius() * (rect.width / out.width) });
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!brushing) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = paintAt(e.clientX, e.clientY, null);
    if (p) stroke.current = { x: p.x, y: p.y, id: e.pointerId };
    moveRing(e);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!brushing) return;
    moveRing(e);
    const last = stroke.current;
    if (!last || last.id !== e.pointerId) return;
    const p = paintAt(e.clientX, e.clientY, last);
    if (p) stroke.current = { x: p.x, y: p.y, id: e.pointerId };
  }

  function endStroke(e: React.PointerEvent<HTMLCanvasElement>) {
    if (stroke.current?.id !== e.pointerId) return;
    stroke.current = null;
    setBrushCommit((v) => v + 1);
  }

  function clearBrush() {
    brush.current?.fill(0);
    setBrushVersion((v) => v + 1);
    setBrushCommit((v) => v + 1);
  }

  const changed = edits.rotate !== 0 || edits.flip || !isOriginalTone(edits) || bgActive;
  const lookChanged = !isOriginalTone(edits) || bgActive;
  const saveAsNew = bgActive && keepOriginal;

  async function save() {
    if (!img || !changed) return;
    setSaving(true);
    setError(null);
    try {
      const alpha = bgActive ? currentAlpha() : null;
      const bgr = alpha && work.current ? { alpha, bg, work: work.current } : null;
      const { blob, png } = await renderEdited(img, edits, bgr);
      const body = new FormData();
      body.append("file", blob, png ? "edited.png" : "edited.jpg");
      const url = saveAsNew ? `/api/weddings/${weddingId}/photos` : `/api/weddings/${weddingId}/photos/${photoId}`;
      const res = await fetch(url, { method: saveAsNew ? "POST" : "PUT", body });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.photo) throw new Error(data?.error ?? uploadErrorText(res.status));
      onSaved(data.photo, { added: saveAsNew });
    } catch (e) {
      setError((e as Error).message || tr("Không lưu được ảnh, vui lòng thử lại", "Could not save the photo, please try again"));
      setSaving(false);
    }
  }

  const setTone = (key: keyof Tone, value: number) => setEdits((e) => ({ ...e, [key]: value }));

  function resetAll() {
    setEdits(ORIGINAL);
    setBg(BG_DEFAULT);
    setTool("off");
    clearBrush();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 sm:p-6" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Sửa ảnh", "Edit photo")}
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-3">
          <div className="min-w-0">
            <h3 className="font-semibold text-stone-900">{tr("Sửa ảnh", "Edit photo")}</h3>
            <p className="truncate text-xs text-stone-500">
              {label ? `${label} · ` : ""}
              {saveAsNew
                ? tr("Lưu thành ảnh mới, ảnh gốc vẫn giữ trong album", "Saved as a new photo, the original stays in the album")
                : tr("Lưu sẽ thay ảnh này ở mọi chỗ trên thiệp", "Saving replaces this photo everywhere on the invitation")}
            </p>
          </div>
          <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100" aria-label={tr("Đóng", "Close")}>
            ✕
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="flex min-h-[14rem] flex-col items-center justify-center rounded-xl bg-stone-900 p-3">
            {loadError ? (
              <p className="text-sm text-stone-300">{tr("Không tải được ảnh.", "Could not load the photo.")}</p>
            ) : !img ? (
              <p className="text-sm text-stone-400">{tr("Đang tải ảnh…", "Loading photo…")}</p>
            ) : (
              <div className="relative max-w-full">
                <canvas
                  ref={view}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={endStroke}
                  onPointerCancel={endStroke}
                  onPointerLeave={() => setRing(null)}
                  style={{
                    background: bgActive && bg.mode === "remove" && !comparing ? CHECKER : undefined,
                    touchAction: brushing ? "none" : undefined,
                    cursor: brushing ? "none" : undefined,
                  }}
                  className="block max-h-[52dvh] max-w-full rounded-md md:max-h-[60dvh]"
                />
                {brushing && ring && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
                    style={{ left: ring.x - ring.d / 2, top: ring.y - ring.d / 2, width: ring.d, height: ring.d }}
                  />
                )}
                {seg.status === "loading" && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/45 p-4 text-center text-xs text-white">
                    {tr("Đang tách nền… Lần đầu cần tải công cụ khoảng 16MB, lần sau nhanh hơn.", "Finding the subject… The first time downloads about 16MB, later it is quicker.")}
                  </div>
                )}
              </div>
            )}
            {img && (
              <button
                type="button"
                onPointerDown={() => setComparing(true)}
                onPointerUp={() => setComparing(false)}
                onPointerLeave={() => setComparing(false)}
                onPointerCancel={() => setComparing(false)}
                onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setComparing(true)}
                onKeyUp={() => setComparing(false)}
                disabled={!lookChanged}
                className="mt-3 select-none rounded-md border border-white/25 px-3 py-1 text-xs text-white/85 hover:bg-white/10 disabled:opacity-40"
              >
                {comparing ? tr("Đang xem ảnh gốc", "Showing the original") : tr("Giữ để so với ảnh gốc", "Hold to compare")}
              </button>
            )}
          </div>

          <div className="space-y-5">
            <div>
              <p className="text-sm font-medium text-stone-800">{tr("Nền ảnh", "Background")}</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {BG_MODES.map((m) => {
                  const active = bg.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      disabled={!img || seg.status === "loading"}
                      onClick={() => chooseMode(m.id)}
                      className={`rounded-lg border px-1 py-1.5 text-[11px] font-medium disabled:opacity-50 ${active ? "border-brand bg-brand/5 text-brand" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
                    >
                      {tr(m.vi, m.en)}
                    </button>
                  );
                })}
              </div>
              {seg.status === "error" && (
                <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                  {tr("Không tách được nền. Kiểm tra mạng rồi bấm lại, hoặc thử trình duyệt khác.", "Could not separate the background. Check your connection and try again, or use another browser.")}
                </p>
              )}
              {bgActive && seg.weak && (
                <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  {tr("Chưa thấy rõ người hay vật chính. Dùng cọ \"Giữ lại\" tô lên phần muốn giữ.", "No clear subject found. Paint over what you want to keep with the \"Keep\" brush.")}
                </p>
              )}

              {bgActive && (
                <div className="mt-3 space-y-3">
                  {bg.mode === "blur" && (
                    <Slider label={tr("Độ mờ phông", "Blur amount")} min={1} max={100} value={bg.blur} onChange={(v) => setBg((b) => ({ ...b, blur: v }))} />
                  )}
                  {bg.mode === "color" && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={c}
                          aria-pressed={bg.color === c}
                          onClick={() => setBg((b) => ({ ...b, color: c }))}
                          className={`h-7 w-7 rounded-full border ${bg.color === c ? "ring-2 ring-brand ring-offset-1" : "border-stone-300"}`}
                          style={{ background: c }}
                        />
                      ))}
                      <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-stone-300" title={tr("Màu khác", "Other colour")}>
                        <span className="absolute inset-0" style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }} />
                        <input
                          type="color"
                          value={bg.color}
                          onChange={(e) => setBg((b) => ({ ...b, color: e.target.value }))}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          aria-label={tr("Màu khác", "Other colour")}
                        />
                      </label>
                    </div>
                  )}
                  <Slider label={tr("Độ mịn viền", "Edge softness")} min={0} max={100} value={bg.feather} onChange={(v) => setBg((b) => ({ ...b, feather: v }))} reset={BG_DEFAULT.feather} />
                  <Slider label={tr("Thu / nới viền", "Shrink / grow edge")} min={-50} max={50} value={bg.shift} onChange={(v) => setBg((b) => ({ ...b, shift: v }))} signed reset={0} />

                  <div>
                    <p className="text-xs font-medium text-stone-700">{tr("Cọ sửa viền", "Touch-up brush")}</p>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ["off", tr("Tắt cọ", "Off")],
                          ["keep", tr("Giữ lại", "Keep")],
                          ["erase", tr("Xoá bớt", "Erase")],
                        ] as [Tool, string][]
                      ).map(([id, text]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={tool === id}
                          onClick={() => setTool(id)}
                          className={`rounded-lg border px-1 py-1.5 text-[11px] font-medium ${tool === id ? "border-brand bg-brand/5 text-brand" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                    {tool !== "off" && (
                      <div className="mt-2 space-y-2">
                        <Slider label={tr("Cỡ cọ", "Brush size")} min={5} max={100} value={brushSize} onChange={setBrushSize} />
                        <p className="text-[11px] text-stone-500">
                          {tool === "keep"
                            ? tr("Tô lên phần bị mất (tóc, tay, váy) để giữ lại.", "Paint over missing parts (hair, hands, dress) to keep them.")
                            : tr("Tô lên phần nền còn sót để xoá đi.", "Paint over leftover background to remove it.")}
                        </p>
                      </div>
                    )}
                    <button type="button" onClick={clearBrush} className="mt-1.5 text-[11px] font-medium text-stone-500 hover:text-brand">
                      {tr("Bỏ các nét cọ", "Clear brush strokes")}
                    </button>
                  </div>

                  <label className="flex items-start gap-2 text-[11px] text-stone-600">
                    <input type="checkbox" checked={keepOriginal} onChange={(e) => setKeepOriginal(e.target.checked)} className="mt-0.5 accent-brand" />
                    <span>{tr("Giữ ảnh gốc, lưu bản đổi nền thành ảnh mới", "Keep the original, save this as a new photo")}</span>
                  </label>
                  {bg.mode === "remove" && (
                    <p className="text-[11px] text-stone-500">{tr("Nền trong suốt được lưu dạng PNG, hợp để đặt lên khung thiệp.", "A transparent background is saved as PNG, good for placing on a card.")}</p>
                  )}
                </div>
              )}
            </div>

            <div>
              <p className="text-sm font-medium text-stone-800">{tr("Xoay và lật", "Rotate & flip")}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <button type="button" onClick={() => setEdits((e) => ({ ...e, rotate: (e.rotate + 270) % 360 }))} className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs font-medium hover:border-brand hover:text-brand">
                  {tr("Xoay trái", "Rotate left")}
                </button>
                <button type="button" onClick={() => setEdits((e) => ({ ...e, rotate: (e.rotate + 90) % 360 }))} className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs font-medium hover:border-brand hover:text-brand">
                  {tr("Xoay phải", "Rotate right")}
                </button>
                <button type="button" aria-pressed={edits.flip} onClick={() => setEdits((e) => ({ ...e, flip: !e.flip }))} className={`rounded-lg border px-2 py-1.5 text-xs font-medium hover:border-brand hover:text-brand ${edits.flip ? "border-brand text-brand" : "border-stone-200"}`}>
                  {tr("Lật ngang", "Flip")}
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-stone-800">{tr("Bộ lọc", "Filters")}</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {PRESETS.map((p) => {
                  const active = sameTone(p.tone, edits);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setEdits((e) => ({ ...e, ...p.tone }))}
                      className={`rounded-lg border px-1 py-1.5 text-[11px] font-medium ${active ? "border-brand bg-brand/5 text-brand" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
                    >
                      {tr(p.vi, p.en)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              {SLIDERS.map((s) => (
                <Slider key={s.key} label={tr(s.vi, s.en)} min={s.min} max={s.max} value={edits[s.key]} onChange={(v) => setTone(s.key, v)} signed reset={0} />
              ))}
            </div>

            <button type="button" disabled={!changed && bg.mode === "keep"} onClick={resetAll} className="text-xs font-medium text-stone-500 hover:text-brand disabled:opacity-40">
              {tr("Đặt lại như ảnh gốc", "Reset all")}
            </button>
          </div>
        </div>

        {error && <p className="mx-5 mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="flex items-center justify-end gap-2 border-t border-stone-100 px-5 py-3">
          <button type="button" onClick={close} disabled={saving} className="rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-50">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" disabled={!img || !changed || busy} onClick={save} className="btn-primary inline-flex items-center gap-1.5 text-sm disabled:opacity-60">
            <Icon name="save" />
            {saving ? tr("Đang lưu…", "Saving…") : saveAsNew ? tr("Lưu ảnh mới", "Save new photo") : tr("Lưu ảnh", "Save photo")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Thanh trượt có nhãn và số; bấm đúp để về `reset` */
function Slider({
  label,
  min,
  max,
  value,
  onChange,
  signed,
  reset,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
  signed?: boolean;
  reset?: number;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-xs font-medium text-stone-700">
        {label}
        <span className="tabular-nums text-stone-500">{signed && value > 0 ? `+${value}` : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={reset === undefined ? undefined : () => onChange(reset)}
        className="mt-1 w-full accent-brand"
      />
    </label>
  );
}
