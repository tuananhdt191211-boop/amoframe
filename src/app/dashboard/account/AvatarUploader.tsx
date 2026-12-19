"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { UserAvatar } from "@/components/UserAvatar";
import { useTr } from "@/components/useSiteLang";

/** Thu nhỏ ảnh lớn ngay trên trình duyệt (giới hạn ~4.5MB mỗi request trên Vercel) */
async function shrink(file: File): Promise<Blob> {
  if (file.size <= 4 * 1024 * 1024) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("shrink"))), "image/jpeg", 0.9));
}

export function AvatarUploader({ url, name }: { url: string | null; name: string }) {
  const router = useRouter();
  const tr = useTr();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function send(method: "POST" | "DELETE", file?: File) {
    setBusy(true);
    setError(null);
    try {
      let body: FormData | undefined;
      if (file) {
        body = new FormData();
        body.append("file", await shrink(file), file.name);
      }
      const res = await fetch("/api/tai-khoan/anh-dai-dien", { method, body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? tr("Không lưu được ảnh, vui lòng thử lại", "Could not save the photo, please try again"));
      setPreview(data.url ?? null);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Không lưu được ảnh", "Could not save the photo"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="group relative rounded-full ring-4 ring-white shadow-lg transition disabled:opacity-60"
        aria-label={tr("Đổi ảnh đại diện", "Change profile photo")}
      >
        <UserAvatar url={preview} name={name} size={112} />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
          {busy ? tr("Đang tải…", "Uploading…") : tr("Đổi ảnh", "Change")}
        </span>
      </button>
      <div className="flex flex-col items-center gap-2 sm:items-start">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn-primary px-4 py-2 text-sm">
            {busy ? tr("Đang tải ảnh…", "Uploading…") : preview ? tr("Đổi ảnh khác", "Choose another photo") : tr("Tải ảnh đại diện", "Upload a profile photo")}
          </button>
          {preview && (
            <button
              type="button"
              onClick={() => send("DELETE")}
              disabled={busy}
              className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50"
            >
              {tr("Gỡ ảnh", "Remove photo")}
            </button>
          )}
        </div>
        <p className="text-xs text-stone-500">{tr("JPG, PNG hoặc HEIC, tối đa 10MB. Ảnh được cắt vuông, giữ khuôn mặt ở giữa.", "JPG, PNG or HEIC, up to 10MB. Cropped square with the face kept in the middle.")}</p>
        {error && <p className="text-sm font-medium text-rose-600">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) send("POST", f);
        }}
      />
    </div>
  );
}
