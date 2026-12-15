"use client";
/* eslint-disable @next/next/no-img-element */

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { setSectionPhoto } from "@/app/actions/media";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import type { SectionPhotoSlot } from "@/lib/section-photos";

export type PickerPhotoItem = {
  id: string;
  storageKey: string;
};

type Props = {
  weddingId: string;
  slotKey: string;
  label: string;
  photos: PickerPhotoItem[];
  value: SectionPhotoSlot | null;
  onChange?: (next: SectionPhotoSlot | null) => void;
  onCustomSave?: (next: SectionPhotoSlot | null) => Promise<void>;
  hideFocal?: boolean;
};

export function SectionPhotoField({ weddingId, slotKey, label, photos, value, onChange, onCustomSave, hideFocal }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedPhoto = value?.photoId ? photos.find((p) => p.id === value.photoId) ?? null : null;
  const focalX = value?.focalX ?? 50;
  const focalY = value?.focalY ?? 50;

  function applySlot(next: SectionPhotoSlot | null) {
    onChange?.(next);
    startTransition(async () => {
      if (onCustomSave) await onCustomSave(next);
      else await setSectionPhoto(weddingId, slotKey, next);
      router.refresh();
    });
  }

  async function handleQuickUpload(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const { blob, name } = await prepareImage(file);
      const body = new FormData();
      body.append("file", blob, name);
      const res = await fetch(`/api/weddings/${weddingId}/photos`, { method: "POST", body });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? uploadErrorText(res.status));

      if (data?.photo?.id) {
        applySlot({ photoId: data.photo.id, focalX: 50, focalY: 50 });
        setOpen(false);
      } else {
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-stone-800">{label}</span>
        <div className="flex items-center gap-2">
          {selectedPhoto && (
            <button
              type="button"
              disabled={pending}
              onClick={() => applySlot(null)}
              className="text-xs font-medium text-rose-600 hover:underline"
            >
              Gỡ ảnh
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => setOpen(true)}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            {selectedPhoto ? "Đổi ảnh" : "Chọn ảnh"}
          </button>
        </div>
      </div>

      {selectedPhoto ? (
        <div className="mt-2.5 flex items-center gap-3">
          <div
            onClick={(e) => {
              if (hideFocal) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
              const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
              applySlot({ ...value!, photoId: selectedPhoto.id, focalX: x, focalY: y });
            }}
            title={hideFocal ? undefined : "Bấm vào vị trí khuôn mặt để căn điểm lấy nét"}
            className={`relative h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-stone-300 bg-stone-200 ${hideFocal ? "" : "cursor-crosshair"}`}
          >
            <img
              src={photoUrl(selectedPhoto.storageKey, "sm")}
              alt=""
              style={{ objectPosition: `${focalX}% ${focalY}%` }}
              className="h-full w-full object-cover"
            />
            {!hideFocal && (
              <span
                style={{ left: `${focalX}%`, top: `${focalY}%` }}
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow"
              />
            )}
          </div>
          <p className="text-xs text-stone-500">
            {hideFocal
              ? "Ảnh đã được gắn vào khung này."
              : `Bấm trực tiếp lên khung ảnh bên trái để chỉnh điểm lấy nét (${focalX}%, ${focalY}%).`}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2 flex w-full items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white py-4 text-xs text-stone-500 hover:border-brand hover:text-brand"
        >
          + Chọn từ thư viện ảnh của thiệp hoặc tải ảnh lên
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h3 className="font-semibold text-stone-900">Chọn ảnh cho: {label}</h3>
                <p className="text-xs text-stone-500">Chọn từ {photos.length} ảnh có sẵn của thiệp hoặc tải ảnh mới</p>
              </div>
              <div className="flex items-center gap-2">
                <label className={`btn-primary cursor-pointer text-xs ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                  {uploading ? "Đang tải lên…" : "+ Tải ảnh mới"}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleQuickUpload(e.target.files)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100"
                >
                  Đóng
                </button>
              </div>
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

            {photos.length > 0 ? (
              <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {photos.map((p) => {
                  const active = p.id === selectedPhoto?.id;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          applySlot({ photoId: p.id, focalX: 50, focalY: 50 });
                          setOpen(false);
                        }}
                        className={`group relative aspect-square w-full overflow-hidden rounded-xl border-2 transition ${
                          active ? "border-brand ring-2 ring-brand/30" : "border-transparent hover:border-stone-400"
                        }`}
                      >
                        <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                        {active && (
                          <span className="absolute right-1.5 top-1.5 rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Đang dùng
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="py-12 text-center text-sm text-stone-500">
                Thiệp chưa có ảnh nào. Bấm <b>+ Tải ảnh mới</b> ở góc trên để thêm ảnh đầu tiên.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
