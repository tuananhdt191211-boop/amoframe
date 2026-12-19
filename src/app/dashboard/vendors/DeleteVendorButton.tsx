"use client";

import { useTransition } from "react";
import { deleteVendor } from "@/app/actions/vendors";
import { useTr } from "@/components/useSiteLang";

export function DeleteVendorButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(tr("Xóa hẳn trang dịch vụ này cùng ảnh? Không khôi phục được.", "Delete this listing and its photos for good? This cannot be undone."))) return;
        start(() => deleteVendor(id));
      }}
      className="text-sm font-semibold text-stone-500 transition hover:text-red-600 disabled:opacity-50"
    >
      {pending ? tr("Đang xóa…", "Deleting…") : tr("Xóa", "Delete")}
    </button>
  );
}
