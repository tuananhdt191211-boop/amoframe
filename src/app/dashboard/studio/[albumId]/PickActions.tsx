"use client";

import { useTransition } from "react";
import { clearStudioPicks, reopenStudioPicks } from "@/app/actions/studio";
import { useTr } from "@/components/useSiteLang";

/** Chủ album: mở lại cho khách sửa lựa chọn đã chốt, hoặc xóa hẳn lựa chọn của khách đó */
export function PickGuestActions({ albumId, visitorId, submitted, name }: { albumId: string; visitorId: string; submitted: boolean; name: string }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
      {submitted && (
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(tr(`Mở lại để ${name} chọn/sửa ảnh? Khách sẽ phải bấm Gửi lựa chọn lần nữa.`, `Reopen so ${name} can change their picks? They will need to send them again.`)) && start(() => reopenStudioPicks(albumId, visitorId))}
          className="text-sky-700 hover:underline"
        >
          ↺ {tr("Mở lại cho khách sửa", "Reopen for the client")}
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => confirm(tr(`Xóa toàn bộ ảnh ${name} đã chọn? Không khôi phục được.`, `Clear all of ${name}'s picks? This cannot be undone.`)) && start(() => clearStudioPicks(albumId, visitorId))}
        className="text-stone-500 hover:text-red-600"
      >
        {tr("Xóa lựa chọn", "Clear picks")}
      </button>
    </div>
  );
}
