/* eslint-disable @next/next/no-img-element -- ảnh đại diện Studio phát qua route riêng, đã đổi cỡ sẵn */
import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { T } from "@/components/T";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { REVIEW_EDIT_DAYS, REVIEW_TOKEN_RE, canEditReview } from "@/lib/studio-reviews";
import { ROLE_LABEL, ROLE_LABEL_EN, studioMediaUrl, studioProfileImageUrl } from "@/lib/studio-tags";
import { ReviewForm } from "./ReviewForm";

// Mỗi link một khóa riêng, đọc trạng thái mới nhất mỗi lần mở
export const instant = false;

export const metadata: Metadata = {
  title: "Đánh giá Studio",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Review({ token }: { token: string }) {
  if (!REVIEW_TOKEN_RE.test(token)) notFound();
  const [r, t] = await Promise.all([
    db.studioReview.findUnique({
      where: { token },
      select: {
        clientName: true,
        rating: true,
        body: true,
        submittedAt: true,
        reply: true,
        album: { select: { title: true, visibility: true, items: { where: { hiddenAt: null }, take: 1, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true } } } },
        profile: {
          select: { id: true, username: true, displayName: true, role: true, avatarKey: true, isPublic: true, user: { select: { blockedAt: true } } },
        },
      },
    }),
    getTr(),
  ]);
  if (!r || r.profile.user.blockedAt) notFound();
  const p = r.profile;
  const avatar = studioProfileImageUrl(p.id, "avatar", p.avatarKey);
  // Ảnh bìa chỉ khi album công khai: album riêng tư / có mã thì khách chưa chắc xem được ảnh (vỡ ảnh)
  const cover = r.album?.visibility === "PUBLIC" ? r.album.items[0]?.id : undefined;
  const editable = canEditReview(r.submittedAt);

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200">
      {cover && <img src={studioMediaUrl(cover, "preview")} alt="" className="h-40 w-full object-cover sm:h-56" />}
      <div className="p-5 sm:p-8">
        <div className="flex items-center gap-3">
          {avatar ? (
            <img src={avatar} alt="" className="size-12 shrink-0 rounded-full object-cover ring-1 ring-stone-200" />
          ) : (
            <span className="grid size-12 shrink-0 place-content-center rounded-full bg-rose-100 font-bold text-rose-700">{p.displayName.slice(0, 1).toUpperCase()}</span>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold text-stone-900">{p.displayName}</p>
            <p className="text-xs text-stone-500">{t(ROLE_LABEL[p.role], ROLE_LABEL_EN[p.role])}</p>
          </div>
        </div>
        <h1 className="mt-5 text-2xl font-normal text-stone-900">
          {r.submittedAt ? t("Đánh giá của bạn", "Your review") : t("Bạn thấy dịch vụ thế nào?", "How was your experience?")}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          {r.album
            ? t(`${p.displayName} mời bạn đánh giá album “${r.album.title}”.`, `${p.displayName} invites you to review the album “${r.album.title}”.`)
            : t(`${p.displayName} mời bạn đánh giá dịch vụ.`, `${p.displayName} invites you to review their service.`)}{" "}
          {t("Đánh giá hiện trên trang Studio cho các cặp đôi khác tham khảo.", "Reviews appear on the Studio page to help other couples.")}
        </p>

        {editable ? (
          <ReviewForm token={token} initial={{ clientName: r.clientName, rating: r.rating, body: r.body ?? "" }} submitted={!!r.submittedAt} editDays={REVIEW_EDIT_DAYS} />
        ) : (
          <div className="mt-6 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200">
            <p className="text-lg text-amber-500" aria-label={`${r.rating}/5`}>
              {"★".repeat(r.rating ?? 0)}
              <span className="text-stone-300">{"★".repeat(5 - (r.rating ?? 0))}</span>
            </p>
            {r.body && <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{r.body}</p>}
            <p className="mt-3 text-xs text-stone-500">{t(`Đã quá ${REVIEW_EDIT_DAYS} ngày nên không sửa được nữa.`, `It's been over ${REVIEW_EDIT_DAYS} days, so it can no longer be edited.`)}</p>
          </div>
        )}

        {r.reply && (
          <div className="mt-6 rounded-2xl bg-rose-50/60 p-4 ring-1 ring-rose-100">
            <p className="text-xs font-semibold text-rose-700">{t(`${p.displayName} trả lời`, `${p.displayName} replied`)}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{r.reply}</p>
          </div>
        )}

        {p.isPublic && (
          <Link href={`/studio/${p.username}#danh-gia`} className="mt-6 inline-block text-sm font-semibold text-rose-600 hover:underline">
            {t("Xem trang Studio", "View the Studio page")} <Icon name="arrowRight" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default async function ReviewPage({ params }: PageProps<"/review/[token]">) {
  const { token } = await params;
  return (
    <div className="br-theme relative isolate min-h-screen">
      <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-3xl bg-white/70 ring-1 ring-stone-200" />}>
          <Review token={token} />
        </Suspense>
        <p className="mt-10 text-center text-xs text-stone-400">
          <T vi="Đánh giá được gửi qua Amoframe" en="Review collected by Amoframe" />
        </p>
      </main>
    </div>
  );
}
