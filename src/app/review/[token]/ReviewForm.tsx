"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState, useState } from "react";
import { submitReview } from "@/app/actions/reviews";
import { useTr } from "@/components/useSiteLang";
import { REVIEW_LIMITS } from "@/lib/studio-review-rules";
import type { FormState } from "@/lib/validation";

const STAR_TEXT: [string, string][] = [
  ["Chưa hài lòng", "Disappointed"],
  ["Tạm được", "Fair"],
  ["Ổn", "Good"],
  ["Rất tốt", "Very good"],
  ["Tuyệt vời", "Excellent"],
];

/** Form khách chấm sao + viết cảm nhận (gửi lần đầu hoặc sửa trong hạn) */
export function ReviewForm({
  token,
  initial,
  submitted,
  editDays,
}: {
  token: string;
  initial: { clientName: string; rating: number | null; body: string };
  submitted: boolean;
  editDays: number;
}) {
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(submitReview.bind(null, token), {});
  const v = state?.values ?? {};
  const [rating, setRating] = useState<number>(Number(v.rating) || initial.rating || 0);
  const [hover, setHover] = useState(0);
  const shown = hover || rating;
  const err = (k: string) => state?.errors?.[k]?.[0];

  return (
    <form action={action} className="mt-6 space-y-5">
      <fieldset>
        <legend className="field-label">{tr("Chấm điểm", "Your rating")}</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer" onMouseEnter={() => setHover(n)}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" />
              <span
                className={`block text-4xl leading-none transition peer-focus-visible:outline-2 peer-focus-visible:outline-rose-400 ${n <= shown ? "text-amber-400" : "text-stone-300"}`}
                aria-hidden
              >
                <Icon name="star" className="fill-current" />
              </span>
              <span className="sr-only">
                {n} {tr("sao", n > 1 ? "stars" : "star")}
              </span>
            </label>
          ))}
          <span className="ml-2 text-sm font-semibold text-stone-600">{shown ? tr(...STAR_TEXT[shown - 1]) : ""}</span>
        </div>
        {err("rating") && <p className="mt-1 text-xs text-red-600">{err("rating")}</p>}
      </fieldset>

      <div>
        <label htmlFor="rv-name" className="field-label">
          {tr("Tên hiển thị", "Display name")}
        </label>
        <input id="rv-name" name="clientName" defaultValue={v.clientName ?? initial.clientName} maxLength={REVIEW_LIMITS.nameMax} className="field-input" />
        {err("clientName") && <p className="mt-1 text-xs text-red-600">{err("clientName")}</p>}
      </div>

      <div>
        <label htmlFor="rv-body" className="field-label">
          {tr("Cảm nhận của bạn", "Your words")} <span className="font-normal text-stone-400">({tr("không bắt buộc", "optional")})</span>
        </label>
        <textarea
          id="rv-body"
          name="body"
          rows={5}
          defaultValue={v.body ?? initial.body}
          maxLength={REVIEW_LIMITS.bodyMax}
          placeholder={tr("Ảnh đẹp không, làm việc có dễ chịu, giao ảnh có đúng hẹn…", "How were the photos, was it easy to work together, were they on time…")}
          className="field-input"
        />
        {err("body") && <p className="mt-1 text-xs text-red-600">{err("body")}</p>}
      </div>

      {state?.message && <p className={`rounded-xl px-4 py-3 text-sm font-semibold ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? tr("Đang gửi…", "Sending…") : submitted || state?.ok ? tr("Lưu thay đổi", "Save changes") : tr("Gửi đánh giá", "Send review")}
        </button>
        <span className="text-xs text-stone-500">{tr(`Bạn sửa được trong ${editDays} ngày sau khi gửi.`, `You can edit it for ${editDays} days after sending.`)}</span>
      </div>
    </form>
  );
}
