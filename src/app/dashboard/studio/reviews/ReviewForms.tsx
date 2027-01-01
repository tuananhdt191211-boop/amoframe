"use client";

import { useActionState, useState } from "react";
import { createReviewInvite, replyReview } from "@/app/actions/reviews";
import type { InviteState } from "@/lib/review-save";
import { useTr } from "@/components/useSiteLang";
import { REVIEW_LIMITS, reviewPath } from "@/lib/studio-review-rules";
import type { FormState } from "@/lib/validation";
import { CopyButton } from "@/templates/CopyButton";

/** Tạo link mời đánh giá: tên khách + album đã giao (tùy chọn); tạo xong hiện link để chép gửi khách */
export function InviteForm({
  albums,
  base,
  albumId,
  client,
}: {
  albums: { id: string; title: string }[];
  base: string;
  albumId?: string;
  /** Mời từ trang khách hàng: điền sẵn tên, gắn đánh giá vào khách */
  client?: { id: string; name: string };
}) {
  const tr = useTr();
  const [state, action, pending] = useActionState<InviteState, FormData>(createReviewInvite, null);
  const link = state?.token ? `${base}${reviewPath(state.token)}` : null;

  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1">
          <span className="field-label">{tr("Tên khách", "Client name")}</span>
          <input name="clientName" required defaultValue={client?.name} maxLength={REVIEW_LIMITS.nameMax} placeholder={tr("vd Anh Tuấn & Chị Mai", "e.g. Tuan & Mai")} className="field-input" />
        </label>
        {client && <input type="hidden" name="clientId" value={client.id} />}
        {albumId ? (
          <input type="hidden" name="albumId" value={albumId} />
        ) : (
          albums.length > 0 && (
            <label className="min-w-0 sm:w-56">
              <span className="field-label">{tr("Album đã giao", "Delivered album")}</span>
              <select name="albumId" defaultValue="" className="field-input">
                <option value="">{tr("Không gắn album", "No album")}</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
        <button type="submit" disabled={pending} className="btn-primary shrink-0 !px-5 !py-2.5 text-sm">
          {pending ? tr("Đang tạo…", "Creating…") : tr("Tạo link mời", "Create link")}
        </button>
      </form>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {link && (
        <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
          <p className="text-xs font-semibold text-emerald-800">{tr("Đã tạo. Chép link gửi khách qua Zalo / Messenger:", "Created. Copy the link and send it to your client:")}</p>
          <div className="mt-2 flex items-center gap-2">
            <input readOnly value={link} aria-label={tr("Link mời đánh giá", "Review link")} className="field-input min-w-0 flex-1 bg-white font-mono text-xs" />
            <CopyButton text={link} label={tr("Chép link", "Copy link")} copiedLabel={tr("Đã chép", "Copied")} className="!mt-0 shrink-0 whitespace-nowrap bg-white text-stone-700" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Trả lời công khai một đánh giá (để trống rồi lưu = xóa câu trả lời) */
export function ReplyForm({ id, reply }: { id: string; reply: string | null }) {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(replyReview.bind(null, id), {});
  // Lưu xong thì đóng khung (đổi state ngay lúc render khi có kết quả mới)
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setOpen(false);
  }

  if (!open) {
    return (
      <div className="mt-3">
        {reply && (
          <div className="rounded-xl bg-rose-50/60 px-3 py-2 text-sm ring-1 ring-rose-100">
            <p className="text-xs font-semibold text-rose-700">{tr("Bạn đã trả lời", "Your reply")}</p>
            <p className="mt-0.5 whitespace-pre-line text-stone-700">{reply}</p>
          </div>
        )}
        <button type="button" onClick={() => setOpen(true)} className="mt-2 text-xs font-semibold text-rose-600 hover:underline">
          {reply ? tr("Sửa câu trả lời", "Edit reply") : tr("Trả lời", "Reply")}
        </button>
        {state?.ok && state.message && <span className="ml-2 text-xs text-emerald-700">{state.message}</span>}
      </div>
    );
  }
  return (
    <form action={action} className="mt-3 space-y-2">
      <textarea
        name="reply"
        rows={3}
        defaultValue={reply ?? ""}
        maxLength={REVIEW_LIMITS.replyMax}
        aria-label={tr("Cảm ơn bạn đã tin tưởng Studio…", "Thank you for trusting us…")} placeholder={tr("Cảm ơn bạn đã tin tưởng Studio…", "Thank you for trusting us…")}
        className="field-input text-sm"
        autoFocus
      />
      {state?.message && !state.ok && <p className="text-xs text-red-600">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary !px-4 !py-1.5 text-xs">
          {tr("Lưu trả lời", "Save reply")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-1.5 text-xs font-semibold text-stone-500 hover:bg-stone-100">
          {tr("Hủy", "Cancel")}
        </button>
      </div>
    </form>
  );
}
