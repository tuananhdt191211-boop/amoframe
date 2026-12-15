"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "@/lib/media";
import { detectAndCropQr } from "@/lib/qr-crop";
import { useTr } from "./useSiteLang";

type Props = {
  side: "groom" | "bride";
  defaultKey?: string;
  onDetected?: (info: { bankBin?: string; bankAccount?: string; bankHolder?: string }) => void;
  onChange?: () => void;
};

export function QrCropUploader({ side, defaultKey = "", onDetected, onChange }: Props) {
  const tr = useTr();
  const inputRef = useRef<HTMLInputElement>(null);
  const [qrKey, setQrKey] = useState(defaultKey);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const displayUrl = localPreview || (qrKey ? mediaUrl(qrKey) : null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const cropped = await detectAndCropQr(file);
      if (localPreview) URL.revokeObjectURL(localPreview);
      setLocalPreview(cropped.previewUrl);

      if (cropped.bankBin || cropped.bankAccount || cropped.bankHolder) {
        onDetected?.({
          bankBin: cropped.bankBin,
          bankAccount: cropped.bankAccount,
          bankHolder: cropped.bankHolder,
        });
      }

      const body = new FormData();
      body.append("file", cropped.blob, `${side}-qr.png`);
      const res = await fetch("/api/qr/upload", { method: "POST", body });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.key) {
        throw new Error(data?.error ?? tr("Tải ảnh QR lên thất bại", "Failed to upload cropped QR"));
      }

      setQrKey(data.key);
      setStatus({
        text: cropped.bankAccount
          ? tr("✓ Đã tự cắt mã QR & điền sẵn thông tin ngân hàng!", "✓ Cropped QR code & auto-filled bank details!")
          : tr("✓ Đã tự động cắt gọn mã QR!", "✓ QR code automatically cropped!"),
      });
      setTimeout(() => onChange?.(), 0);
    } catch (err) {
      setStatus({
        text: err instanceof Error ? err.message : tr("Không nhận diện được mã QR trong ảnh.", "Could not detect a QR code in this image."),
        error: true,
      });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function clearQr() {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(null);
    setQrKey("");
    setStatus(null);
    setTimeout(() => onChange?.(), 0);
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <input type="hidden" name={`${side}QrKey`} value={qrKey} />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-700">
          {tr("Ảnh QR ngân hàng (tự động cắt mã QR)", "Bank QR image (auto-crops QR code)")}
        </span>
        {displayUrl && (
          <button type="button" onClick={clearQr} className="text-xs font-medium text-rose-600 hover:underline">
            {tr("Xóa QR", "Remove")}
          </button>
        )}
      </div>

      {displayUrl ? (
        <div className="mt-2.5 flex items-center gap-3">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-stone-300 bg-white p-1 shadow-xs">
            <img src={displayUrl} alt="QR đã cắt" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs text-stone-500">
              {tr("Mã QR đã được cắt vuông gọn gàng để khách quét nhanh.", "Cropped to a clean square so guests can scan easily.")}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
            >
              {busy ? tr("Đang cắt QR…", "Cropping…") : tr("Đổi ảnh QR khác", "Replace QR image")}
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!busy) void handleFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => !busy && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !busy) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-3 py-4 text-center transition ${
            dragOver ? "border-brand bg-brand/10 text-brand" : "border-stone-300 bg-white text-stone-600 hover:border-brand"
          } ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <span className="text-xs font-semibold text-stone-800">
            {busy
              ? tr("Đang tìm & cắt mã QR…", "Detecting & cropping QR…")
              : tr("Tải ảnh chụp màn hình mã QR ngân hàng", "Upload bank QR screenshot")}
          </span>
          <span className="mt-0.5 text-[11px] text-stone-500">
            {tr("Tự động cắt đúng khung QR & điền số tài khoản", "Auto-crops QR frame & fills account info")}
          </span>
        </div>
      )}

      {status && (
        <p className={`mt-2 text-xs ${status.error ? "text-red-600" : "text-emerald-700"}`}>{status.text}</p>
      )}
    </div>
  );
}
