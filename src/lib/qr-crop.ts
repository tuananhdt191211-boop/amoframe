"use client";

import jsQR from "jsqr";
import { isBankBin } from "./vietqr";

export type CroppedQrResult = {
  blob: Blob;
  previewUrl: string;
  rawText: string;
  bankBin?: string;
  bankAccount?: string;
  bankHolder?: string;
};

type TlvMap = Record<string, string>;

function parseTlv(input: string): TlvMap {
  const out: TlvMap = {};
  let i = 0;
  while (i + 4 <= input.length) {
    const id = input.slice(i, i + 2);
    const len = Number(input.slice(i + 2, i + 4));
    if (!Number.isFinite(len) || len < 0 || i + 4 + len > input.length) break;
    out[id] = input.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

/** Giải mã chuẩn VietQR (EMVCo NAPAS) để tự điền ngân hàng & số tài khoản nếu có */
export function parseVietQrData(raw: string): { bankBin?: string; bankAccount?: string; bankHolder?: string } {
  if (!raw.startsWith("000201")) return {};
  const root = parseTlv(raw);
  let bankBin: string | undefined;
  let bankAccount: string | undefined;

  for (let tag = 26; tag <= 51; tag++) {
    const key = String(tag).padStart(2, "0");
    if (!root[key]) continue;
    const merchant = parseTlv(root[key]);
    if (merchant["00"] === "A000000727" && merchant["01"]) {
      const bankInfo = parseTlv(merchant["01"]);
      if (bankInfo["00"] && isBankBin(bankInfo["00"])) bankBin = bankInfo["00"];
      if (bankInfo["01"] && /^[0-9]{6,19}$/.test(bankInfo["01"])) bankAccount = bankInfo["01"];
      break;
    }
  }

  const rawHolder = root["59"]?.trim();
  const bankHolder =
    rawHolder && rawHolder.toUpperCase() !== "NA" && rawHolder.length >= 2 ? rawHolder.toUpperCase() : undefined;

  return { bankBin, bankAccount, bankHolder };
}

function loadImageElement(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được file ảnh này."));
    };
    img.src = url;
  });
}

/**
 * Tự động tìm mã QR trong ảnh chụp màn hình ngân hàng, cắt vuông gọn gàng kèm viền trắng chuẩn
 * và trích xuất thông tin tài khoản VietQR (nếu có).
 */
export async function detectAndCropQr(file: File): Promise<CroppedQrResult> {
  const { source, width, height, cleanup } = await loadImageElement(file);
  try {
    if (!width || !height) throw new Error("Kích thước ảnh không hợp lệ.");

    // Quét ở nhiều tỷ lệ khung hình để bắt chính xác cả ảnh màn hình iPhone Retina lẫn ảnh độ phân giải thấp
    const scales = [...new Set([1, Math.min(1, 1200 / Math.max(width, height)), Math.min(1, 750 / Math.max(width, height))])];

    let found: ReturnType<typeof jsQR> = null;
    let foundScale = 1;

    const scanCanvas = document.createElement("canvas");
    const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });
    if (!scanCtx) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh Canvas.");

    for (const scale of scales) {
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      scanCanvas.width = w;
      scanCanvas.height = h;
      scanCtx.fillStyle = "#ffffff";
      scanCtx.fillRect(0, 0, w, h);
      scanCtx.drawImage(source, 0, 0, w, h);

      const imgData = scanCtx.getImageData(0, 0, w, h);
      const res = jsQR(imgData.data, w, h, { inversionAttempts: "attemptBoth" });
      if (res) {
        found = res;
        foundScale = scale;
        break;
      }
    }

    if (!found) {
      throw new Error("Không tìm thấy mã QR trong ảnh này. Hãy chọn ảnh có mã QR rõ nét.");
    }

    // Quy đổi tọa độ 4 góc về kích thước ảnh gốc & ước lượng góc dưới-phải thực tế của ma trận QR
    const loc = found.location;
    const inv = 1 / foundScale;
    const tl = { x: loc.topLeftCorner.x * inv, y: loc.topLeftCorner.y * inv };
    const tr = { x: loc.topRightCorner.x * inv, y: loc.topRightCorner.y * inv };
    const bl = { x: loc.bottomLeftCorner.x * inv, y: loc.bottomLeftCorner.y * inv };
    const brRaw = { x: loc.bottomRightCorner.x * inv, y: loc.bottomRightCorner.y * inv };
    const brEst = { x: tr.x + (bl.x - tl.x), y: tr.y + (bl.y - tl.y) };

    const pts = [tl, tr, bl, brRaw, brEst];
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));

    const qrW = Math.max(1, maxX - minX);
    const qrH = Math.max(1, maxY - minY);
    const side = Math.max(qrW, qrH);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    // Thêm 10% viền trắng xung quanh (quiet zone) để mọi app ngân hàng đều quét được ngay
    const pad = side * 0.1;
    const cropSize = side + pad * 2;
    const sx = cx - cropSize / 2;
    const sy = cy - cropSize / 2;

    const OUT_SIZE = 512;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = OUT_SIZE;
    outCanvas.height = OUT_SIZE;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) throw new Error("Không tạo được ảnh QR đã cắt.");

    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, OUT_SIZE, OUT_SIZE);
    outCtx.imageSmoothingEnabled = false;
    outCtx.drawImage(source, sx, sy, cropSize, cropSize, 0, 0, OUT_SIZE, OUT_SIZE);

    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Không xuất được file ảnh QR."))), "image/png");
    });

    const parsed = parseVietQrData(found.data);
    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      rawText: found.data,
      ...parsed,
    };
  } finally {
    cleanup();
  }
}
