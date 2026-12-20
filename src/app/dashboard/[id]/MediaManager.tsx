"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deletePhoto, setCoverPhoto, setPortrait } from "@/app/actions/media";
import { setPhotoShared } from "@/app/actions/moments";
import type { ShareStatus } from "@/generated/prisma/enums";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import { Icon } from "@/components/MenuIcon";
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
                <div className="absolute right-1 top-1 flex flex-col gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                  {(["groom", "bride"] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      disabled={busy}
                      onClick={() => startTransition(() => setPortrait(weddingId, p.id, role))}
                      className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 hover:bg-white"
                      title={role === "groom" ? tr("Dùng làm ảnh chân dung chú rể", "Use as the groom's portrait") : tr("Dùng làm ảnh chân dung cô dâu", "Use as the bride's portrait")}
                    >
                      {role === "groom" ? tr("Chú rể", "Groom") : tr("Cô dâu", "Bride")}
                    </button>
                  ))}
                  {p.shareStatus !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const share = p.shareStatus === "PRIVATE";
                        if (share && !confirm(tr(SHARE_CONFIRM))) return;
                        startTransition(() => setPhotoShared(weddingId, p.id, share));
                      }}
                      className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 hover:bg-white"
                      title={tr("Trang Khoảnh khắc cưới: nơi mọi người xem ảnh cưới đẹp được chia sẻ công khai", "Wedding moments: a public wall of beautiful shared wedding photos")}
                    >
                      {p.shareStatus === "PRIVATE" ? tr("Chia sẻ", "Share") : tr("Gỡ chia sẻ", "Unshare")}
                    </button>
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/60 px-1.5 py-1 text-[11px] text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                  {i !== 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startTransition(() => setCoverPhoto(weddingId, p.id))}
                    >
                      {tr("Đặt làm bìa", "Make cover")}
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="button" disabled={busy} onClick={() => setEditing(p.id)} title={tr("Xoay, lật, chỉnh sáng, màu và bộ lọc", "Rotate, flip, light, colour and filters")}>
                    {tr("Sửa", "Edit")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="text-red-300"
                    onClick={() => {
                      if (confirm(tr("Xóa ảnh này?", "Delete this photo?"))) startTransition(() => deletePhoto(weddingId, p.id));
                    }}
                  >
                    {tr("Xóa", "Delete")}
                  </button>
                </div>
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
