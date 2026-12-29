"use client";

import { useTransition } from "react";
import { deleteStudioMedia } from "@/app/actions/studio";
import { useTr } from "@/components/useSiteLang";

/** Xóa một ảnh trong album (có hỏi lại, vì file bị xóa hẳn) */
export function DeletePhotoButton({ id }: { id: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(tr("Xóa hẳn ảnh này khỏi album? Ảnh (cả bản gốc) sẽ không lấy lại được.", "Delete this photo from the album for good? It (and its original) cannot be recovered."))) return;
        start(() => deleteStudioMedia(id));
      }}
      className="rounded-full bg-black/40 px-2.5 py-1 backdrop-blur transition hover:bg-red-600 disabled:opacity-60"
      aria-label={tr("Xóa ảnh", "Delete photo")}
    >
      {pending ? "…" : tr("Xóa", "Delete")}
    </button>
  );
}
