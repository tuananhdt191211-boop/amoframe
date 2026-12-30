"use client";
/* eslint-disable @next/next/no-img-element -- ảnh hồ sơ đã được xử lý sẵn ở server */

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProfileImageKind } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

type Slot = { kind: ProfileImageKind; label: string; hint: string; accept: string; url: string | null };

/** Tải / gỡ avatar, ảnh bìa và logo watermark PNG của Studio (route /api/studio/profile/images) */
export function ProfileImages({
  avatarUrl,
  coverUrl,
  watermarkUrl,
  watermark = true,
}: {
  avatarUrl: string | null;
  coverUrl: string | null;
  watermarkUrl: string | null;
  /** Khách hàng không có album nên không cần logo watermark */
  watermark?: boolean;
}) {
  const router = useRouter();
  const tr = useTr();
  const [busy, setBusy] = useState<ProfileImageKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const slots: Slot[] = [
    { kind: "avatar", label: tr("Ảnh đại diện", "Profile photo"), hint: tr("Ảnh vuông 400×400, dùng chung với ảnh tài khoản", "Square 400×400, shared with your account photo"), accept: "image/jpeg,image/png,image/webp,image/avif", url: avatarUrl },
    { kind: "cover", label: tr("Ảnh bìa", "Cover photo"), hint: tr("Ảnh ngang, cắt tự động 1800×600", "Landscape, cropped to 1800×600"), accept: "image/jpeg,image/png,image/webp,image/avif", url: coverUrl },
    { kind: "watermark", label: tr("Logo watermark", "Watermark logo"), hint: tr("PNG nền trong suốt, đóng lên ảnh xem trước theo cách chọn bên dưới", "Transparent PNG, stamped on previews as set below"), accept: "image/png", url: watermarkUrl },
  ].filter((s) => watermark || s.kind !== "watermark") as Slot[];

  async function upload(kind: ProfileImageKind, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    const body = new FormData();
    body.append("kind", kind);
    body.append("file", file);
    try {
      const res = await fetch("/api/studio/profile/images", { method: "POST", body });
      if (res.status === 413) throw new Error(tr("Ảnh quá lớn: máy chủ hiện chỉ nhận tối đa ~4,5MB mỗi ảnh", "Photo too large: the server accepts up to ~4.5MB per photo"));
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? tr("Tải lên thất bại", "Upload failed"));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Tải lên thất bại", "Upload failed"));
    } finally {
      setBusy(null);
    }
  }

  async function remove(kind: ProfileImageKind) {
    setBusy(kind);
    setError(null);
    const res = await fetch(`/api/studio/profile/images?kind=${kind}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setError(tr("Chưa gỡ được ảnh, thử lại", "Could not remove the photo, try again"));
    else router.refresh();
    setBusy(null);
  }

  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${watermark ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {slots.map((s) => (
          <div key={s.kind} className="rounded-2xl border border-stone-200 bg-white p-3">
            <div
              className={`flex items-center justify-center overflow-hidden bg-[repeating-conic-gradient(#f5f5f4_0_25%,#fff_0_50%)] [background-size:16px_16px] ${
                s.kind === "avatar" ? "mx-auto h-20 w-20 rounded-full" : "h-20 rounded-xl"
              }`}
            >
              {s.url ? (
                <img src={s.url} alt="" className={`h-full w-full ${s.kind === "watermark" ? "object-contain p-2" : "object-cover"}`} />
              ) : (
                <span className="text-2xl opacity-40" aria-hidden>
                  {s.kind === "watermark" ? "©" : <Icon name="image" />}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm font-semibold">{s.label}</p>
            <p className="text-xs text-stone-500">{s.hint}</p>
            <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
              <label className={`cursor-pointer rounded-full bg-stone-100 px-3 py-1 hover:bg-stone-200 ${busy ? "pointer-events-none opacity-60" : ""}`}>
                {busy === s.kind ? tr("Đang tải…", "Uploading…") : s.url ? tr("Đổi ảnh", "Change") : tr("Tải lên", "Upload")}
                <input type="file" accept={s.accept} className="sr-only" disabled={!!busy} onChange={(e) => (upload(s.kind, e.target.files?.[0]), (e.target.value = ""))} />
              </label>
              {s.url && (
                <button type="button" disabled={!!busy} onClick={() => remove(s.kind)} className="text-stone-500 hover:text-red-600">
                  {tr("Gỡ", "Remove")}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
