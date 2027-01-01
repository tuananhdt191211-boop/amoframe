"use client";
/* eslint-disable @next/next/no-img-element */

import { Icon } from "@/components/MenuIcon";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { setSectionPhotoList } from "@/app/actions/media";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import type { SectionPhotoSlot } from "@/lib/section-photos";
import type { PickerPhotoItem } from "./SectionPhotoField";
import { useTr } from "./useSiteLang";

type Props = {
  weddingId: string;
  slotKey?: string;
  photos: PickerPhotoItem[];
  initialSlots: SectionPhotoSlot[] | null;
  onChange?: () => void;
};

export function SectionGalleryField({ weddingId, slotKey = "album", photos, initialSlots, onChange }: Props) {
  const router = useRouter();
  const tr = useTr();
  const fileRef = useRef<HTMLInputElement>(null);

  const [slots, setSlots] = useState<SectionPhotoSlot[] | null>(initialSlots);
  const [open, setOpen] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const photoMap = new Map(photos.map((p) => [p.id, p]));
  const isCustom = slots !== null;

  // Danh sách đang hiển thị trong Carousel: tùy chỉnh hoặc tự động toàn bộ kho ảnh
  const activeSlots: SectionPhotoSlot[] = isCustom
    ? slots.filter((s) => photoMap.has(s.photoId))
    : photos.map((p) => ({ photoId: p.id, focalX: 50, focalY: 50 }));

  function persist(next: SectionPhotoSlot[] | null) {
    setSlots(next);
    onChange?.();
    startTransition(async () => {
      await setSectionPhotoList(weddingId, slotKey, next);
      router.refresh();
    });
  }

  function moveItem(from: number, to: number) {
    if (from === to || to < 0 || to >= activeSlots.length) return;
    const copy = [...activeSlots];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    persist(copy);
  }

  function removeItem(photoId: string) {
    const next = activeSlots.filter((s) => s.photoId !== photoId);
    persist(next);
  }

  function togglePick(photoId: string) {
    const exists = activeSlots.some((s) => s.photoId === photoId);
    const next = exists
      ? activeSlots.filter((s) => s.photoId !== photoId)
      : [...activeSlots, { photoId, focalX: 50, focalY: 50 }];
    persist(next);
  }

  async function handleQuickUpload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    const added: SectionPhotoSlot[] = [];
    try {
      for (const file of [...files]) {
        const { blob, name } = await prepareImage(file);
        const body = new FormData();
        body.append("file", blob, name);
        const res = await fetch(`/api/weddings/${weddingId}/photos`, { method: "POST", body });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? uploadErrorText(res.status));
        if (data?.photo?.id) {
          added.push({ photoId: data.photo.id, focalX: 50, focalY: 50 });
        }
      }
      if (added.length > 0) {
        const merged = [...activeSlots, ...added];
        setSlots(merged);
        onChange?.();
        await setSectionPhotoList(weddingId, slotKey, merged);
      }
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-stone-900">
            {tr("Ảnh & Thứ tự hiển thị trong Album / Carousel", "Album / Carousel photos & order")}
          </p>
          <p className="text-xs text-stone-500">
            {isCustom
              ? tr(
                  `Đang chọn riêng ${activeSlots.length}/${photos.length} ảnh · Kéo thả hoặc bấm ← → để đổi thứ tự`,
                  `Showing ${activeSlots.length}/${photos.length} selected photos · Drag or use ← → to reorder`,
                )
              : tr(
                  `Tự động dùng toàn bộ ${photos.length} ảnh trong kho · Kéo thả để xếp lại hoặc bấm chọn riêng`,
                  `Auto-using all ${photos.length} photos · Drag to reorder or pick specific photos`,
                )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isCustom && (
            <button
              type="button"
              disabled={pending}
              onClick={() => persist(null)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
            >
              {tr("Dùng mặc định (tất cả)", "Reset to all photos")}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => setOpen(true)}
            className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
          >
            {tr("+ Chọn / Thêm ảnh", "+ Pick / Add photos")}
          </button>
        </div>
      </div>

      {activeSlots.length > 0 ? (
        <>
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
            {activeSlots.map((slot, idx) => {
              const photo = photoMap.get(slot.photoId);
              if (!photo) return null;
              const isDragging = dragIdx === idx;
              const isOver = overIdx === idx && dragIdx !== null && dragIdx !== idx;
              return (
                <li
                  key={slot.photoId}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (overIdx !== idx) setOverIdx(idx);
                  }}
                  onDragLeave={() => {
                    if (overIdx === idx) setOverIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null) moveItem(dragIdx, idx);
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  className={`group relative aspect-square cursor-grab overflow-hidden rounded-xl border-2 bg-white transition active:cursor-grabbing ${
                    isDragging
                      ? "scale-95 opacity-45 border-brand"
                      : isOver
                        ? "border-brand ring-2 ring-brand/40"
                        : idx === 0
                          ? "border-amber-400"
                          : "border-stone-200"
                  }`}
                >
                  <img
                    src={photoUrl(photo.storageKey, "sm")}
                    alt=""
                    loading="lazy"
                    className="pointer-events-none h-full w-full object-cover"
                  />

                  {/* Số thứ tự & nhãn ảnh mở đầu */}
                  <span
                    className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white shadow ${
                      idx === 0 ? "bg-amber-600" : "bg-stone-900/80"
                    }`}
                  >
                    #{idx + 1}
                    {idx === 0 ? ` · ${tr("Đầu", "1st")}` : ""}
                  </span>

                  {/* Nút gỡ khỏi carousel (không xóa file gốc) */}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => removeItem(slot.photoId)}
                    title={tr("Gỡ khỏi Album (vẫn giữ trong kho ảnh)", "Remove from Album")}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-xs text-white opacity-100 transition hover:bg-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    ×
                  </button>

                  {/* Thanh điều hướng 1 chạm (dùng tốt trên cả điện thoại lẫn máy tính) */}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/65 px-1 py-1 text-[11px] font-bold text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <button
                      type="button"
                      disabled={pending || idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      title={tr("Chuyển lên trước", "Move earlier")}
                      className="rounded px-1.5 py-0.5 hover:bg-white/20 disabled:opacity-30"
                    >
                      <Icon name="arrowLeft" />
                    </button>
                    {idx > 0 && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => moveItem(idx, 0)}
                        title={tr("Đưa lên vị trí #1 (mở đầu Carousel)", "Make #1 opening photo")}
                        className="rounded px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-white/20"
                      >
                        <Icon name="star" className="fill-current" /> #1
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={pending || idx === activeSlots.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      title={tr("Chuyển ra sau", "Move later")}
                      className="rounded px-1.5 py-0.5 hover:bg-white/20 disabled:opacity-30"
                    >
                      <Icon name="arrowRight" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {activeSlots.length < 2 && (
            <p className="text-xs text-amber-700">
              {tr("Album / Carousel cần ít nhất 2 ảnh để hiển thị trên thiệp.", "Select at least 2 photos for the Album / Carousel to display.")}
            </p>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white py-6 text-xs font-medium text-stone-500 hover:border-brand hover:text-brand"
        >
          {tr("+ Chọn ảnh từ kho hoặc tải ảnh mới vào Album", "+ Pick photos from library or upload new ones")}
        </button>
      )}

      {/* Modal chọn nhiều ảnh theo thứ tự click + tải ảnh mới */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setOpen(false)}>
          <div
            className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h3 className="font-semibold text-stone-900">
                  {tr("Chọn ảnh cho Album / Carousel", "Select photos for Album / Carousel")}
                </h3>
                <p className="text-xs text-stone-500">
                  {tr(
                    "Bấm vào từng ảnh theo thứ tự bạn muốn hiện (số 1, 2, 3… tự đánh dấu). Bấm lại để bỏ chọn.",
                    "Click photos in the order you want them to appear (numbered 1, 2, 3…). Click again to deselect.",
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {photos.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => persist(photos.map((p) => ({ photoId: p.id, focalX: 50, focalY: 50 })))}
                      className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                    >
                      {tr("Chọn tất cả", "Select all")}
                    </button>
                    <button
                      type="button"
                      disabled={pending || activeSlots.length === 0}
                      onClick={() => persist([])}
                      className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 disabled:opacity-40"
                    >
                      {tr("Bỏ chọn hết", "Clear")}
                    </button>
                  </>
                )}
                <label className={`btn-primary cursor-pointer text-xs ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                  {uploading ? tr("Đang tải lên…", "Uploading…") : tr("+ Tải ảnh mới", "+ Upload photos")}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => handleQuickUpload(e.target.files)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  {tr("Xong", "Done")} ({activeSlots.length})
                </button>
              </div>
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

            {photos.length > 0 ? (
              <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                {photos.map((p) => {
                  const orderIndex = activeSlots.findIndex((s) => s.photoId === p.id);
                  const selected = orderIndex >= 0;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => togglePick(p.id)}
                        className={`relative aspect-square w-full overflow-hidden rounded-xl border-2 transition ${
                          selected ? "border-brand ring-2 ring-brand/30" : "border-transparent opacity-75 hover:opacity-100 hover:border-stone-300"
                        }`}
                      >
                        <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                        <span
                          className={`absolute right-1.5 top-1.5 flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs font-bold shadow ${
                            selected ? "bg-brand text-white" : "border border-white/80 bg-black/45 text-white/80"
                          }`}
                        >
                          {selected ? orderIndex + 1 : "+"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="py-12 text-center text-sm text-stone-500">
                {tr("Thiệp chưa có ảnh nào. Bấm + Tải ảnh mới ở góc trên để thêm ảnh.", "No photos yet. Click + Upload photos above to add some.")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
