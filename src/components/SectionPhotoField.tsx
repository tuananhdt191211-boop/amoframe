"use client";
/* eslint-disable @next/next/no-img-element */

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { setSectionPhoto } from "@/app/actions/media";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import { fitOf, type SectionPhotoSlot } from "@/lib/section-photos";
import { PhotoAdjuster, fittedStyle, slotAspect } from "@/components/PhotoAdjuster";
import { PhotoEditor } from "@/components/PhotoEditor";
import { useTr } from "@/components/useSiteLang";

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
  /** Ảnh này nằm ở đâu trên thiệp (dòng nhỏ dưới tên ô) */
  hint?: string;
  /** Chưa chọn ảnh: thiệp đang tự dùng ảnh nào (ảnh + lời giải thích), hoặc chỉ lời giải thích khi mục đang ẩn */
  auto?: { photo: PickerPhotoItem | null; text: string };
  /** Đổi số này (VD bấm vào ảnh trong khung xem trước) để mở hộp chọn ảnh */
  openRequest?: number;
  /** Vị trí trên thiệp đang xem trước: số ảnh (1, 2, 3… từ trên xuống, khớp số gắn trên ảnh ở khung xem trước) hoặc "absent" = mẫu này không hiện ô này */
  placement?: number | "absent";
  /** Chỉ ô này trên khung xem trước (rê chuột / bấm "Xem trên thiệp"; open = mở lớp xem trước trên điện thoại); null = thôi chỉ */
  onLocate?: (open: boolean | null) => void;
};

export function SectionPhotoField({ weddingId, slotKey, label, photos, value, onChange, onCustomSave, hideFocal, hint, auto, openRequest, placement, onLocate }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** Ảnh đang mở trong trình chỉnh khung (vừa chọn hoặc bấm "Chỉnh khung") */
  const [adjusting, setAdjusting] = useState<string | null>(null);
  /** Ảnh đang mở trong trình sửa ảnh (xoay, màu, bộ lọc) */
  const [editing, setEditing] = useState(false);
  const tr = useTr();
  // Có yêu cầu mở mới từ ngoài (bấm ảnh trong khung xem trước): mở hộp chọn ảnh, chỉnh state ngay khi render
  const [seenRequest, setSeenRequest] = useState(openRequest);
  if (openRequest !== seenRequest) {
    setSeenRequest(openRequest);
    if (openRequest) setOpen(true);
  }

  const selectedPhoto = value?.photoId ? photos.find((p) => p.id === value.photoId) ?? null : null;
  const fit = fitOf(value);
  const aspect = slotAspect(slotKey);
  const adjustPhoto = adjusting ? photos.find((p) => p.id === adjusting) ?? null : null;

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
        // Ảnh mới chưa có trong danh sách cho tới khi trang làm mới; chỉnh khung sau bằng nút "Chỉnh khung"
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
    <div
      className={`rounded-xl border p-3 transition ${placement === "absent" ? "border-dashed border-stone-300 bg-stone-50/40" : "border-stone-200 bg-stone-50/70 hover:border-rose-300"}`}
      onMouseEnter={placement !== undefined && placement !== "absent" ? () => onLocate?.(false) : undefined}
      onMouseLeave={onLocate ? () => onLocate(null) : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-start gap-2">
          {placement !== undefined && (
            <span
              title={placement === "absent" ? tr("Mẫu đang chọn không hiện ảnh này", "Not shown by the current template") : tr(`Ảnh số ${placement} trên khung xem trước`, `Photo ${placement} in the preview`)}
              className={`mt-px grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold ${placement === "absent" ? "bg-stone-200 text-stone-500" : "bg-rose-600 text-white"}`}
            >
              {placement === "absent" ? "–" : placement}
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-sm font-medium text-stone-800">{label}</span>
            {hint && <span className="mt-0.5 block text-[11px] leading-snug text-stone-500">{hint}</span>}
            {placement === "absent" ? (
              <span className="mt-0.5 block text-[11px] font-semibold leading-snug text-stone-500">
                {auto && !auto.photo && !selectedPhoto
                  ? tr("Chưa hiện trên thiệp vì chưa có ảnh.", "Not on the invitation yet: no photo.")
                  : tr("Mẫu đang chọn không dùng chỗ ảnh này (hoặc mục đang ẩn); chọn sẵn ảnh vẫn được, đổi mẫu khác sẽ hiện.", "The current template does not use this spot (or the section is hidden); you can still pick a photo for other templates.")}
              </span>
            ) : (
              placement !== undefined &&
              onLocate && (
                <button type="button" onClick={() => onLocate(true)} className="mt-0.5 text-[11px] font-semibold text-rose-600 hover:underline">
                  {tr(`Xem ảnh số ${placement} trên thiệp`, `Show photo ${placement} on the invitation`)}
                </button>
              )
            )}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-2">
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
          <button
            type="button"
            disabled={hideFocal}
            onClick={() => setAdjusting(selectedPhoto.id)}
            title={hideFocal ? undefined : "Chỉnh khung ảnh"}
            style={{ aspectRatio: String(aspect) }}
            className={`relative shrink-0 overflow-hidden rounded-lg border border-stone-300 bg-stone-200 ${aspect >= 1 ? "w-32" : "h-24"} ${hideFocal ? "" : "cursor-pointer hover:ring-2 hover:ring-brand/40"}`}
          >
            <img src={photoUrl(selectedPhoto.storageKey, "sm")} alt="" style={fittedStyle(fit)} className="absolute inset-0 h-full w-full object-cover" />
          </button>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {!hideFocal && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setAdjusting(selectedPhoto.id)}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-brand hover:text-brand"
                >
                  {tr("Chỉnh khung ảnh", "Adjust framing")}
                </button>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => setEditing(true)}
                title={tr("Xoay, lật, chỉnh sáng, màu và bộ lọc", "Rotate, flip, light, colour and filters")}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-brand hover:text-brand"
              >
                {tr("Sửa ảnh", "Edit photo")}
              </button>
            </div>
            {hideFocal ? (
              <p className="text-xs text-stone-500">{tr("Ảnh đã được gắn vào khung này.", "This photo is set for this frame.")}</p>
            ) : (
              <p className="text-[11px] leading-snug text-stone-500">
                {fit.focalX === 50 && fit.focalY === 50 && fit.zoom === 1 ? "Kéo, phóng to để chọn phần ảnh đẹp nhất cho mục này." : `Đã chỉnh${fit.zoom !== 1 ? ` · phóng ${fit.zoom}×` : ""}`}
              </p>
            )}
          </div>
        </div>
      ) : auto ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2.5 flex w-full items-center gap-3 rounded-lg border border-dashed border-stone-300 bg-white p-2 text-left hover:border-brand"
        >
          {auto.photo ? (
            <img src={photoUrl(auto.photo.storageKey, "sm")} alt="" style={{ aspectRatio: String(aspect) }} className={`shrink-0 rounded-md object-cover opacity-70 ${aspect >= 1 ? "w-20" : "h-16"}`} />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-stone-100 text-lg text-stone-400">+</span>
          )}
          <span className="min-w-0 text-xs leading-snug">
            <span className="block font-semibold text-amber-700">{tr("Chưa chọn ảnh riêng", "No photo picked yet")}</span>
            <span className="block text-stone-500">{auto.text}</span>
            <span className="mt-0.5 block font-semibold text-brand">{tr("Bấm để chọn ảnh", "Tap to pick a photo")}</span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2 flex w-full items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white py-4 text-xs text-stone-500 hover:border-brand hover:text-brand"
        >
          {tr("+ Chọn từ thư viện ảnh của thiệp hoặc tải ảnh lên", "+ Pick from the invitation's photos or upload one")}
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
                          if (!hideFocal) setAdjusting(p.id);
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

      {editing && selectedPhoto && (
        <PhotoEditor
          weddingId={weddingId}
          photoId={selectedPhoto.id}
          src={photoUrl(selectedPhoto.storageKey, "lg")}
          label={label}
          onClose={() => setEditing(false)}
          onSaved={(photo, { added }) => {
            setEditing(false);
            // Lưu thành ảnh mới (đổi nền, giữ ảnh gốc): ô này dùng ảnh mới, giữ nguyên khung đã chỉnh
            if (added && value) {
              applySlot({ ...value, photoId: photo.id });
              return;
            }
            // Cùng id ảnh, file mới: làm mới để danh sách ảnh có khóa mới, và báo xem trước vẽ lại
            onChange?.(value);
            router.refresh();
          }}
        />
      )}

      {adjustPhoto && (
        <PhotoAdjuster
          src={photoUrl(adjustPhoto.storageKey, "lg")}
          aspect={aspect}
          label={label}
          initial={value?.photoId === adjustPhoto.id ? value : null}
          saving={pending}
          onClose={() => setAdjusting(null)}
          onSave={(f) => {
            applySlot({ ...(value?.photoId === adjustPhoto.id ? value : {}), photoId: adjustPhoto.id, ...f });
            setAdjusting(null);
          }}
        />
      )}
    </div>
  );
}
