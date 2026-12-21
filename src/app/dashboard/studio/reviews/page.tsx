import type { Metadata } from "next";
import Link from "next/link";
import { deleteReviewInvite, setReviewHidden } from "@/app/actions/reviews";
import { Icon } from "@/components/MenuIcon";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/site";
import { getTr } from "@/lib/site-lang-server";
import { REVIEW_EDIT_DAYS, reviewPath, summarize } from "@/lib/studio-reviews";
import { CopyButton } from "@/templates/CopyButton";
import { InviteForm, ReplyForm } from "./ReviewForms";

export const metadata: Metadata = { title: "Đánh giá từ khách" };

function Stars({ n, size = "text-base" }: { n: number; size?: string }) {
  return (
    <span className={`${size} leading-none tracking-tight`} aria-label={`${n}/5`}>
      <span className="text-amber-400">{"★".repeat(n)}</span>
      <span className="text-stone-300">{"★".repeat(5 - n)}</span>
    </span>
  );
}

export default async function ReviewsPage() {
  const [profile, t] = await Promise.all([myContractProfile(), getTr()]);
  const [rows, albums] = await Promise.all([
    db.studioReview.findMany({
      where: { profileId: profile.id },
      orderBy: [{ submittedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
      take: 500,
      select: { id: true, token: true, clientName: true, rating: true, body: true, submittedAt: true, hiddenAt: true, reply: true, createdAt: true, album: { select: { id: true, title: true } } },
    }),
    db.studioAlbum.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, title: true } }),
  ]);
  const invites = rows.filter((r) => !r.submittedAt);
  const reviews = rows.filter((r) => r.submittedAt);
  const visible = reviews.filter((r) => !r.hiddenAt && r.rating);
  const sum = summarize(visible.map((r) => r.rating!));
  const base = siteUrl();
  const date = (d: Date) => d.toLocaleDateString(t("vi-VN", "en-US"), { timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          ← Creator Studio
        </Link>
        <h1 className="mt-2 text-3xl font-bold">
          <Icon name="star" /> {t("Đánh giá từ khách", "Client reviews")}
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          {t(
            "Gửi mỗi khách một link riêng sau khi giao ảnh. Khách chấm sao, viết cảm nhận không cần đăng nhập; đánh giá hiện trên trang Studio của bạn.",
            "Send each client their own link after delivery. They rate and write a few words without logging in; reviews show on your Studio page.",
          )}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-stone-500 sm:text-[11px]">{t("Điểm trung bình", "Average")}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xl font-bold tabular-nums">
            {sum.count ? sum.average.toLocaleString(t("vi-VN", "en-US")) : "–"}
            {sum.count > 0 && <Stars n={Math.round(sum.average)} />}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-stone-500 sm:text-[11px]">{t("Đang hiện công khai", "Shown publicly")}</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{sum.count}</p>
          {reviews.length > sum.count && <p className="mt-0.5 text-xs text-stone-500">{t(`${reviews.length - sum.count} đã ẩn`, `${reviews.length - sum.count} hidden`)}</p>}
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-stone-500 sm:text-[11px]">{t("Chờ khách đánh giá", "Awaiting reply")}</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{invites.length}</p>
        </div>
      </div>

      <section className="card space-y-3">
        <h2 className="text-lg font-bold">{t("Mời khách đánh giá", "Invite a client")}</h2>
        <InviteForm albums={albums} base={base} />
      </section>

      {invites.length > 0 && (
        <section>
          <h2 className="text-lg font-bold">{t("Link đã gửi, chờ khách trả lời", "Sent, awaiting a reply")}</h2>
          <ul className="mt-3 space-y-2">
            {invites.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-stone-200/70">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.clientName}</p>
                  <p className="truncate text-xs text-stone-500">
                    {t("Tạo", "Created")} {date(r.createdAt)}
                    {r.album && ` · ${r.album.title}`}
                  </p>
                </div>
                <CopyButton text={`${base}${reviewPath(r.token)}`} label={t("Chép link", "Copy link")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 shrink-0 text-stone-700" />
                <form action={deleteReviewInvite.bind(null, r.id)}>
                  <button className="rounded-full px-3 py-1.5 text-xs font-semibold text-stone-500 hover:bg-red-50 hover:text-red-600">{t("Xóa", "Delete")}</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="text-lg font-bold">{t("Đánh giá đã nhận", "Reviews received")}</h2>
        {reviews.length === 0 ? (
          <p className="card mt-3 text-center text-sm text-stone-500">{t("Chưa có đánh giá nào. Tạo link mời ở trên và gửi cho khách qua Zalo.", "No reviews yet. Create an invite link above and send it to your client.")}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {reviews.map((r) => (
              <li key={r.id} id={`r-${r.id}`} className={`scroll-mt-24 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 sm:p-5 ${r.hiddenAt ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Stars n={r.rating ?? 0} size="text-lg" />
                      <span className="font-semibold">{r.clientName}</span>
                      {r.hiddenAt && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-600">{t("Đã ẩn", "Hidden")}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {date(r.submittedAt!)}
                      {r.album && ` · ${r.album.title}`}
                    </p>
                  </div>
                  <form action={setReviewHidden.bind(null, r.id, !r.hiddenAt)}>
                    <button className="rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-600 hover:border-stone-400">
                      {r.hiddenAt ? t("Hiện lại", "Show") : t("Ẩn khỏi trang Studio", "Hide from Studio page")}
                    </button>
                  </form>
                </div>
                {r.body && <p className="mt-3 whitespace-pre-line text-sm text-stone-700">{r.body}</p>}
                <ReplyForm id={r.id} reply={r.reply} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-stone-500">
          {t(
            `Đánh giá khách đã gửi không sửa hay xóa được, chỉ ẩn được; khách tự sửa được trong ${REVIEW_EDIT_DAYS} ngày. Điểm trung bình chỉ tính đánh giá đang hiện.`,
            `Sent reviews can't be edited or deleted, only hidden; clients can edit theirs for ${REVIEW_EDIT_DAYS} days. The average only counts reviews that are shown.`,
          )}
        </p>
      </section>
    </div>
  );
}
