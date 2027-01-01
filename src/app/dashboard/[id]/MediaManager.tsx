"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { deletePhoto, setCoverPhoto, setPortrait } from "@/app/actions/media";
import { setPhotoShared } from "@/app/actions/moments";
import type { ShareStatus } from "@/generated/prisma/enums";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import { Icon, type IconName } from "@/components/MenuIcon";
import { PhotoEditor } from "@/components/PhotoEditor";
import { useTr } from "@/components/useSiteLang";

const SHARE_BADGE: Record<ShareStatus, { vi: string; en: string } | null> = {
  PRIVATE: null,
  PENDING: { vi: "Chờ duyệt", en: "Pending" },
  APPROVED: { vi: "Công khai", en: "Public" },
  REJECTED: { vi: "Không được duyệt", en: "Rejected" },
};

type Props = {
  weddingId: string;
  photos: { id: string; storageKey: string; shareStatus: ShareStatus }[];
  maxPhotos: number;
  groomPhotoId: string | null;
  bridePhotoId: string | null;
  upgradeHint?: string;
};

const SHARE_CONFIRM = {
  vi:
    "Chia sẻ ảnh này lên trang Khoảnh khắc cưới?\n\n" +
    "• Ảnh hiện công khai (kèm tên hai bạn) sau khi được duyệt.\n" +
    "• Chỉ chia sẻ ảnh bạn có quyền đăng và mọi người trong ảnh đều đồng ý.\n" +
    "• Bạn có thể gỡ bất cứ lúc nào.",
  en:
    "Share this photo on the Wedding moments wall?\n\n" +
    "• It becomes public (with your names) once approved.\n" +
    "• Only share photos you may publish and everyone in them agrees to.\n" +
    "• You can remove it at any time.",
};

/** Gửi một ảnh; ảnh lớn/HEIC được thu nhỏ trên máy trước. Lỗi mạng hoặc máy chủ bận được thử lại một lần. */
async function upload(url: string, file: File) {
  const { blob, name } = await prepareImage(file);
  for (let attempt = 0; ; attempt++) {
    const body = new FormData();
    body.append("file", blob, name);
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", body });
    } catch {
      if (attempt === 0) continue;
      throw new Error(document.documentElement.dataset.lang === "en" ? "Connection lost, check your network and try again" : "Mất kết nối mạng, kiểm tra mạng rồi thử lại");
    }
    if (res.ok) return;
    if (res.status >= 500 && attempt === 0) continue;
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? uploadErrorText(res.status));
  }
}

export function MediaManager({
  weddingId,
  photos,
  maxPhotos,
  groomPhotoId,
  bridePhotoId,
  upgradeHint,
}: Props) {
  const router = useRouter();
  const tr = useTr();
  const photoInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  // Ảnh đang mở bảng thao tác (một nút "⋯" mỗi ảnh thay cho cụm nút đè lên ảnh)
  const [menu, setMenu] = useState<string | null>(null);
  const menuIndex = menu ? photos.findIndex((p) => p.id === menu) : -1;
  /** Ảnh đang mở trong trình sửa ảnh */
  const [editing, setEditing] = useState<string | null>(null);
  const editPhoto = editing ? photos.find((p) => p.id === editing) ?? null : null;
  const [pending, startTransition] = useTransition();
  const remaining = maxPhotos - photos.length;

  async function onPhotos(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, Math.max(0, remaining));
    const errs: string[] = [];
    if (files.length > list.length) errs.push(tr(`Chỉ còn chỗ cho ${remaining} ảnh, đã bỏ qua ${files.length - list.length} ảnh.`, `Room for only ${remaining} more photos, skipped ${files.length - list.length}.`));
    // Gửi lần lượt từng ảnh: có tiến độ, và mỗi request nhỏ
    for (let i = 0; i < list.length; i++) {
      setProgress(tr(`Đang tải ảnh ${i + 1}/${list.length}…`, `Uploading photo ${i + 1}/${list.length}…`));
      try {
        await upload(`/api/weddings/${weddingId}/photos`, list[i]);
      } catch (e) {
        errs.push(`${list[i].name}: ${(e as Error).message}`);
        if (/tối đa|giới hạn|allows|limit/.test((e as Error).message)) break;
      }
    }
    setProgress(null);
    setErrors(errs);
    if (photoInput.current) photoInput.current.value = "";
    router.refresh();
  }

  const busy = progress !== null || pending;

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-600">
            {photos.length}/{maxPhotos} {tr("ảnh", "photos")} · {tr("Ảnh đầu tiên là", "The first photo is the")} <b>{tr("ảnh bìa", "cover")}</b> ·{" "}
            {tr("Chọn ảnh chân dung cô dâu, chú rể", "Pick the bride and groom portraits")}
          </p>
          <label className={`btn-primary cursor-pointer ${busy || remaining <= 0 ? "pointer-events-none opacity-50" : ""}`}>
            + {tr("Thêm ảnh", "Add photos")}
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => onPhotos(e.target.files)}
            />
          </label>
        </div>
        {remaining <= 0 && upgradeHint && <p className="mt-2 text-sm text-amber-700">{upgradeHint}</p>}

        {photos.length > 0 ? (
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {photos.map((p, i) => (
              <li key={p.id} className="group relative aspect-square overflow-hidden rounded-lg bg-stone-100">
                <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                <div className="absolute left-1 top-1 flex flex-wrap gap-1">
                  {i === 0 && <Badge>{tr("Ảnh bìa", "Cover")}</Badge>}
                  {p.id === groomPhotoId && <Badge>{tr("Chú rể", "Groom")}</Badge>}
                  {p.id === bridePhotoId && <Badge>{tr("Cô dâu", "Bride")}</Badge>}
                  {SHARE_BADGE[p.shareStatus] && <Badge>{tr(SHARE_BADGE[p.shareStatus]!)}</Badge>}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setMenu(p.id)}
                  aria-label={tr("Thao tác với ảnh", "Photo actions")}
                  aria-haspopup="dialog"
                  className="absolute bottom-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.8" />
                    <circle cx="12" cy="12" r="1.8" />
                    <circle cx="19" cy="12" r="1.8" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            className="mt-4 flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 py-10 text-stone-500 hover:border-brand hover:text-brand"
          >
            <span className="text-3xl"><Icon name="camera" /></span>
            <span className="mt-2 text-sm">{tr("Thêm ảnh cưới để thiệp sinh động hơn", "Add wedding photos to bring the invitation to life")}</span>
          </button>
        )}
      </div>

      {(progress || pending) && <p className="text-sm text-brand">{progress ?? tr("Đang cập nhật…", "Updating…")}</p>}
      {errors.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {menuIndex >= 0 && (
        <PhotoActions
          photo={photos[menuIndex]}
          isCover={menuIndex === 0}
          isGroom={photos[menuIndex].id === groomPhotoId}
          isBride={photos[menuIndex].id === bridePhotoId}
          onClose={() => setMenu(null)}
          onCover={() => startTransition(() => setCoverPhoto(weddingId, photos[menuIndex].id))}
          onPortrait={(role) => startTransition(() => setPortrait(weddingId, photos[menuIndex].id, role))}
          onEdit={() => setEditing(photos[menuIndex].id)}
          onShare={(share) => startTransition(() => setPhotoShared(weddingId, photos[menuIndex].id, share))}
          onDelete={() => startTransition(() => deletePhoto(weddingId, photos[menuIndex].id))}
        />
      )}

      {editPhoto && (
        <PhotoEditor
          weddingId={weddingId}
          photoId={editPhoto.id}
          src={photoUrl(editPhoto.storageKey, "lg")}
          onClose={() => setEditing(null)}
          onSaved={() => {
            // Ảnh đang công khai chuyển về "Chờ duyệt" (huy hiệu hiện sau khi làm mới)
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">{children}</span>;
}

type ActionPhoto = Props["photos"][number];

/** Bảng thao tác của một ảnh: trượt từ đáy lên trên điện thoại, hộp nhỏ giữa màn hình trên máy tính */
function PhotoActions({
  photo,
  isCover,
  isGroom,
  isBride,
  onClose,
  onCover,
  onPortrait,
  onEdit,
  onShare,
  onDelete,
}: {
  photo: ActionPhoto;
  isCover: boolean;
  isGroom: boolean;
  isBride: boolean;
  onClose: () => void;
  onCover: () => void;
  onPortrait: (role: "groom" | "bride") => void;
  onEdit: () => void;
  onShare: (share: boolean) => void;
  onDelete: () => void;
}) {
  const tr = useTr();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const items: { icon: IconName; label: string; hint?: string; on?: boolean; danger?: boolean; act: () => void }[] = [
    ...(isCover ? [] : [{ icon: "image" as const, label: tr("Đặt làm ảnh bìa", "Make cover photo"), act: run(onCover) }]),
    { icon: "user", label: tr("Ảnh chân dung chú rể", "Groom's portrait"), on: isGroom, act: run(() => onPortrait("groom")) },
    { icon: "user", label: tr("Ảnh chân dung cô dâu", "Bride's portrait"), on: isBride, act: run(() => onPortrait("bride")) },
    { icon: "edit", label: tr("Sửa ảnh", "Edit photo"), hint: tr("Xoay, lật, sáng, màu, bộ lọc", "Rotate, flip, light, colour, filters"), act: run(onEdit) },
    ...(photo.shareStatus === "REJECTED"
      ? []
      : [
          {
            icon: "share" as const,
            label: photo.shareStatus === "PRIVATE" ? tr("Chia sẻ lên Khoảnh khắc cưới", "Share to Wedding moments") : tr("Gỡ chia sẻ", "Unshare"),
            hint: photo.shareStatus === "PRIVATE" ? tr("Bức tường ảnh cưới công khai", "The public wedding photo wall") : undefined,
            act: () => {
              const share = photo.shareStatus === "PRIVATE";
              if (share && !confirm(tr(SHARE_CONFIRM))) return;
              onClose();
              onShare(share);
            },
          },
        ]),
    {
      icon: "trash",
      label: tr("Xóa ảnh", "Delete photo"),
      danger: true,
      act: () => {
        if (!confirm(tr("Xóa ảnh này?", "Delete this photo?"))) return;
        onClose();
        onDelete();
      },
    },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Thao tác với ảnh", "Photo actions")}
        className="w-full max-w-sm overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-stone-100 p-4">
          <img src={photoUrl(photo.storageKey, "sm")} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{tr("Ảnh cưới", "Wedding photo")}</p>
            <p className="text-xs text-stone-500">
              {[isCover && tr("Ảnh bìa", "Cover"), isGroom && tr("Chú rể", "Groom"), isBride && tr("Cô dâu", "Bride")].filter(Boolean).join(" · ") ||
                tr("Chọn việc cần làm với ảnh này", "Choose what to do with this photo")}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Đóng", "Close")} className="grid size-9 place-items-center rounded-full text-stone-500 hover:bg-stone-100">
            <Icon name="close" />
          </button>
        </div>
        <ul className="p-2">
          {items.map((it) => (
            <li key={it.label}>
              <button
                type="button"
                onClick={it.act}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm transition hover:bg-stone-50 ${it.danger ? "text-red-600" : "text-stone-800"}`}
              >
                <span className={`grid size-9 shrink-0 place-items-center rounded-full ${it.danger ? "bg-red-50" : "bg-stone-100"}`}>
                  <Icon name={it.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{it.label}</span>
                  {it.hint && <span className="block text-xs text-stone-500">{it.hint}</span>}
                </span>
                {it.on && <span className="text-brand"><Icon name="check" /></span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
