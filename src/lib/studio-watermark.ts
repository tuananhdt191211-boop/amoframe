/**
 * Cách đóng logo (watermark) lên ảnh xem trước của Studio: vị trí, cỡ, độ đậm.
 * Thuần (không đụng sharp / db) để dùng chung cho server, form xem trước và test.
 */

/** 9 ô: hàng trên (nw n ne), giữa (w c e), dưới (sw s se) */
export const WM_POSITIONS = ["nw", "n", "ne", "w", "c", "e", "sw", "s", "se"] as const;
export type WmPosition = (typeof WM_POSITIONS)[number];

export const WM_LIMITS = {
  scale: { min: 8, max: 40, def: 22 },
  opacity: { min: 20, max: 100, def: 100 },
  /** Khoảng cách tới mép, % cạnh ngắn của ảnh */
  marginPct: 3,
  /** Logo không nhỏ hơn (px) dù ảnh nhỏ */
  minWidthPx: 120,
} as const;

export const WM_POSITION_LABEL: Record<WmPosition, { vi: string; en: string }> = {
  nw: { vi: "Trên trái", en: "Top left" },
  n: { vi: "Trên giữa", en: "Top center" },
  ne: { vi: "Trên phải", en: "Top right" },
  w: { vi: "Giữa trái", en: "Middle left" },
  c: { vi: "Chính giữa", en: "Center" },
  e: { vi: "Giữa phải", en: "Middle right" },
  sw: { vi: "Dưới trái", en: "Bottom left" },
  s: { vi: "Dưới giữa", en: "Bottom center" },
  se: { vi: "Dưới phải", en: "Bottom right" },
};

export const isWmPosition = (v: unknown): v is WmPosition => typeof v === "string" && (WM_POSITIONS as readonly string[]).includes(v);

const clampInt = (v: unknown, min: number, max: number, def: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** Cài đặt đã lưu (có thể là dữ liệu cũ / sai) → giá trị hợp lệ */
export function wmSettings(p: { watermarkPosition?: string | null; watermarkScale?: number | null; watermarkOpacity?: number | null }) {
  const { scale, opacity } = WM_LIMITS;
  return {
    position: isWmPosition(p.watermarkPosition) ? p.watermarkPosition : ("se" as WmPosition),
    scale: clampInt(p.watermarkScale ?? scale.def, scale.min, scale.max, scale.def),
    opacity: clampInt(p.watermarkOpacity ?? opacity.def, opacity.min, opacity.max, opacity.def),
  };
}

/** Bề rộng logo (px) cho ảnh rộng `imgW`, không vượt quá chính ảnh */
export const wmWidth = (imgW: number, scale: number) => Math.min(imgW, Math.max(WM_LIMITS.minWidthPx, Math.round((imgW * scale) / 100)));

/** Toạ độ góc trên trái của logo (wmW × wmH) trên ảnh imgW × imgH, cách mép marginPct cạnh ngắn */
export function wmPlacement(imgW: number, imgH: number, wmW: number, wmH: number, pos: WmPosition) {
  const m = Math.round((Math.min(imgW, imgH) * WM_LIMITS.marginPct) / 100);
  const col = pos.endsWith("w") ? 0 : pos.endsWith("e") ? 2 : 1;
  const row = pos.startsWith("n") ? 0 : pos.startsWith("s") ? 2 : 1;
  const x = [m, Math.round((imgW - wmW) / 2), imgW - wmW - m][col];
  const y = [m, Math.round((imgH - wmH) / 2), imgH - wmH - m][row];
  return { left: Math.max(0, Math.min(imgW - wmW, x)), top: Math.max(0, Math.min(imgH - wmH, y)) };
}
