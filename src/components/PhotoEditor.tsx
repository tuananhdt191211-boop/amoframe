"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadErrorText } from "@/lib/client-image";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/**
 * Trình sửa ảnh của thiệp: xoay, lật, độ sáng, tương phản, độ rực màu, nhiệt độ màu, làm mờ đen (phim) và bộ lọc có sẵn.
 * Xử lý từng điểm ảnh trên canvas (không dùng ctx.filter vì Safari cũ chưa có), xem trước trên bản thu nhỏ,
 * khi lưu thì vẽ lại ở cỡ đầy đủ và gửi JPEG lên PUT /api/weddings/[id]/photos/[photoId]: id ảnh giữ nguyên
 * nên mọi mục đang dùng ảnh này trên thiệp đổi theo.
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

/** Vẽ ảnh đã xoay / lật vào canvas mới, cạnh dài tối đa `maxSide` */
function drawOriented(img: HTMLImageElement, e: PhotoEdits, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const side = e.rotate % 180 !== 0;
  const canvas = document.createElement("canvas");
  canvas.width = side ? h : w;
  canvas.height = side ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((e.rotate * Math.PI) / 180);
  if (e.flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/** Ảnh cuối cùng (cỡ đầy đủ) dưới dạng JPEG */
async function renderEdited(img: HTMLImageElement, e: PhotoEdits): Promise<Blob> {
  const canvas = drawOriented(img, e, 2400);
  if (!isOriginalTone(e)) {
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyTone(data.data, e);
    ctx.putImageData(data, 0, 0);
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.92));
}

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
  onSaved: (photo: { id: string; storageKey: string }) => void;
}) {
  const tr = useTr();
  const [edits, setEdits] = useState<PhotoEdits>(ORIGINAL);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  /** Bản thu nhỏ đã xoay / lật (chưa chỉnh màu), dựng lại khi đổi xoay / lật */
  const base = useRef<{ key: string; data: ImageData } | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    const el = new Image();
    el.decoding = "async";
    el.onload = () => setImg(el);
    el.onerror = () => setLoadError(true);
    el.src = src;
  }, [src]);

  const busy = saving;
  const close = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  // Vẽ bản xem trước (gộp các lần kéo thanh trượt vào một khung hình)
  useEffect(() => {
    if (!img) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const out = view.current;
      if (!out) return;
      const key = `${edits.rotate}|${edits.flip}`;
      if (base.current?.key !== key) {
        const c = drawOriented(img, edits, 1000);
        base.current = { key, data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height) };
      }
      const src0 = base.current.data;
      out.width = src0.width;
      out.height = src0.height;
      const copy = new ImageData(new Uint8ClampedArray(src0.data), src0.width, src0.height);
      if (!comparing) applyTone(copy.data, edits);
      out.getContext("2d")!.putImageData(copy, 0, 0);
    });
    return () => cancelAnimationFrame(frame.current);
  }, [img, edits, comparing]);

  const changed = edits.rotate !== 0 || edits.flip || !isOriginalTone(edits);

  async function save() {
    if (!img || !changed) return;
    setSaving(true);
    setError(null);
    try {
      const blob = await renderEdited(img, edits);
      const body = new FormData();
      body.append("file", blob, "edited.jpg");
      const res = await fetch(`/api/weddings/${weddingId}/photos/${photoId}`, { method: "PUT", body });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.photo) throw new Error(data?.error ?? uploadErrorText(res.status));
      onSaved(data.photo);
    } catch (e) {
      setError((e as Error).message || tr("Không lưu được ảnh, vui lòng thử lại", "Could not save the photo, please try again"));
      setSaving(false);
    }
  }

  const setTone = (key: keyof Tone, value: number) => setEdits((e) => ({ ...e, [key]: value }));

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
              {tr("Lưu sẽ thay ảnh này ở mọi chỗ trên thiệp", "Saving replaces this photo everywhere on the invitation")}
            </p>
          </div>
          <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100" aria-label={tr("Đóng", "Close")}>
            <Icon name="close" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="flex min-h-[14rem] flex-col items-center justify-center rounded-xl bg-stone-900 p-3">
            {loadError ? (
              <p className="text-sm text-stone-300">{tr("Không tải được ảnh.", "Could not load the photo.")}</p>
            ) : !img ? (
              <p className="text-sm text-stone-400">{tr("Đang tải ảnh…", "Loading photo…")}</p>
            ) : (
              <canvas ref={view} className="max-h-[52dvh] max-w-full rounded-md object-contain md:max-h-[60dvh]" />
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
                disabled={isOriginalTone(edits)}
                className="mt-3 select-none rounded-md border border-white/25 px-3 py-1 text-xs text-white/85 hover:bg-white/10 disabled:opacity-40"
              >
                {comparing ? tr("Đang xem màu gốc", "Showing original colours") : tr("Giữ để so với màu gốc", "Hold to compare")}
              </button>
            )}
          </div>

          <div className="space-y-5">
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
                <label key={s.key} className="block">
                  <span className="flex items-center justify-between text-xs font-medium text-stone-700">
                    {tr(s.vi, s.en)}
                    <span className="tabular-nums text-stone-500">{edits[s.key] > 0 ? `+${edits[s.key]}` : edits[s.key]}</span>
                  </span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={1}
                    value={edits[s.key]}
                    onChange={(e) => setTone(s.key, Number(e.target.value))}
                    onDoubleClick={() => setTone(s.key, 0)}
                    className="mt-1 w-full accent-brand"
                  />
                </label>
              ))}
            </div>

            <button type="button" disabled={!changed} onClick={() => setEdits(ORIGINAL)} className="text-xs font-medium text-stone-500 hover:text-brand disabled:opacity-40">
              {tr("Đặt lại như ảnh gốc", "Reset all")}
            </button>
          </div>
        </div>

        {error && <p className="mx-5 mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="flex items-center justify-end gap-2 border-t border-stone-100 px-5 py-3">
          <button type="button" onClick={close} disabled={busy} className="rounded-lg px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-50">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" disabled={!img || !changed || busy} onClick={save} className="btn-primary inline-flex items-center gap-1.5 text-sm disabled:opacity-60">
            <Icon name="save" />
            {saving ? tr("Đang lưu…", "Saving…") : tr("Lưu ảnh", "Save photo")}
          </button>
        </div>
      </div>
    </div>
  );
}
