"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useTr } from "@/components/useSiteLang";

/** Thu ảnh về cạnh dài ≤ 2400px JPEG trên trình duyệt: ảnh trước khi chỉnh thường là file lớn, gửi bản nhỏ cho nhanh và lọt giới hạn 4MB */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  for (const q of [0.9, 0.8, 0.7]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size < 3.8 * 1024 * 1024) return blob;
  }
  throw new Error("too-big");
}

/**
 * Gắn ảnh "trước khi chỉnh" cho một ảnh trong album: khách kéo thanh so sánh trước / sau khi xem ảnh.
 * Đã có thì hiện nhãn "Trước/Sau" cùng nút đổi / bỏ.
 */
export function BeforeButton({ id, has }: { id: string; has: boolean }) {
  const tr = useTr();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", await shrink(file), "before.jpg");
      const res = await fetch(`/api/studio/media/${id}/before`, { method: "POST", body: fd });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? tr("Tải ảnh lỗi, thử lại", "Upload failed, try again"));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message !== "too-big" ? e.message : tr("Không đọc được ảnh này", "Could not read this photo"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(tr("Bỏ ảnh trước khi chỉnh của ảnh này?", "Remove the before photo from this picture?"))) return;
    setBusy(true);
    await fetch(`/api/studio/media/${id}/before`, { method: "DELETE" }).catch(() => undefined);
    setBusy(false);
    router.refresh();
  };

  return (
    <span className="absolute right-2 top-2 flex flex-col items-end gap-1 text-[10px] font-semibold">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {busy ? (
        <span className="rounded-full bg-black/60 px-2 py-0.5 text-white">{tr("Đang lưu…", "Saving…")}</span>
      ) : has ? (
        <span className="flex gap-1">
          <button type="button" onClick={() => input.current?.click()} className="rounded-full bg-violet-600/90 px-2 py-0.5 text-white hover:bg-violet-700" title={tr("Đổi ảnh trước khi chỉnh", "Change the before photo")}>
            {tr("Trước/Sau", "Before/After")}
          </button>
          <button type="button" onClick={remove} aria-label={tr("Bỏ ảnh trước", "Remove before photo")} className="rounded-full bg-black/50 px-1.5 py-0.5 text-white hover:bg-red-600">
            ×
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="rounded-full bg-black/40 px-2 py-0.5 text-white opacity-90 backdrop-blur transition hover:bg-black/70 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
          title={tr("Thêm ảnh gốc chưa chỉnh để khách so sánh trước / sau", "Add the unedited shot so clients can compare before / after")}
        >
          + {tr("Ảnh trước", "Before")}
        </button>
      )}
      {error && <span className="max-w-40 rounded-lg bg-red-600 px-2 py-1 text-white">{error}</span>}
    </span>
  );
}
