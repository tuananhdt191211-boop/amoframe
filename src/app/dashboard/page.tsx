/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã nén sẵn (webp) qua /media */
import Link from "next/link";
import { Suspense } from "react";
import { getMyWeddings } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { daysUntil } from "@/lib/home";
import { photoUrl } from "@/lib/media";
import { planLabel } from "@/lib/plan-features";
import { isPaid } from "@/lib/plans";
import { getTr } from "@/lib/site-lang-server";
import { getTemplate } from "@/templates";
import { Icon } from "@/components/MenuIcon";
import { BudgetSummary } from "./budget/BudgetSummary";
import { PlanSummary } from "./plan/PlanSummary";

export const metadata = { title: "Thiệp của tôi · My invitations" };

export default async function DashboardPage() {
  const [weddings, t] = await Promise.all([getMyWeddings(), getTr()]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-stone-500">{t("Khu quản lý", "Dashboard")}</p>
          <h1 className="mt-2 text-[2rem] text-stone-900 sm:text-[2.6rem]">{t("Thiệp của tôi", "My invitations")}</h1>
        </div>
        <Link href="/dashboard/new" className="btn-primary">
          + {t("Tạo thiệp mới", "New invitation")}
        </Link>
      </div>
      <span className="br-rule mt-6 max-w-md" aria-hidden />
      <Suspense fallback={<div className="mt-8 h-[156px] animate-pulse rounded-[1.25rem] bg-stone-100" aria-hidden />}>
        <BudgetSummary />
      </Suspense>
      <Suspense fallback={<div className="mt-4 h-[124px] animate-pulse rounded-[1.25rem] bg-stone-100" aria-hidden />}>
        <PlanSummary />
      </Suspense>

      {weddings.length === 0 ? (
        <div className="br-noir mt-8 rounded-[1.25rem] px-7 py-12 text-center sm:py-16">
          <span className="mx-auto grid h-14 w-14 place-content-center rounded-full border border-white/20 text-2xl text-white/90">
            <Icon name="invite" />
          </span>
          <h2 className="mt-5 font-display text-[1.7rem] font-normal sm:text-3xl">{t("Tấm thiệp đầu tiên của bạn", "Your first invitation")}</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/70">
            {t("Bạn chưa có thiệp nào. Chọn một mẫu, điền tên và ngày cưới: chỉ mất vài phút.", "No invitations yet. Pick a template, add your names and date: it takes a few minutes.")}
          </p>
          <Link href="/dashboard/new" className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-medium text-stone-900 transition hover:-translate-y-px hover:bg-rose-50">
            {t("Tạo thiệp ngay", "Create it now")} <span className="br-arrow" aria-hidden>→</span>
          </Link>
        </div>
      ) : (
        <ul className="ui-reveal-grid mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {weddings.map((w) => {
            const cover = w.photos[0]?.storageKey;
            const days = daysUntil(w.eventDate);
            return (
              <li key={w.id}>
                <Link
                  href={`/dashboard/${w.id}`}
                  className="br-lift br-zoom group block overflow-hidden rounded-[1.25rem] bg-white shadow-[0_16px_36px_-30px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.06]"
                >
                  <div className="br-noir relative aspect-[4/3] overflow-hidden">
                    {cover ? (
                      <img src={photoUrl(cover, "sm")} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_22%]" />
                    ) : (
                      <span className="absolute inset-0 grid place-content-center text-4xl text-white/25" aria-hidden>
                        <Icon name="invite" />
                      </span>
                    )}
                    <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-transparent" aria-hidden />
                    <span className="absolute left-4 top-4 rounded-full border border-white/25 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm">
                      {planLabel(w.plan, t.lang)}
                    </span>
                    {days >= 0 && (
                      <span className="absolute right-4 top-4 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-stone-900">
                        {days === 0 ? t("Hôm nay", "Today") : t(`Còn ${days} ngày`, `${days} day${days === 1 ? "" : "s"} to go`)}
                      </span>
                    )}
                    <div className="absolute inset-x-4 bottom-4 text-white">
                      <h2 className="line-clamp-2 text-balance font-display text-[1.45rem] leading-[1.12]">
                        {w.groomName} <span className="italic text-rose-200">&amp;</span> {w.brideName}
                      </h2>
                      <p className="mt-1.5 text-xs text-white/75 first-letter:uppercase">{formatWeddingDate(w.eventDate, t.lang)}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-5 py-4 text-xs text-stone-500">
                    <span className="min-w-0 truncate">
                      {getTemplate(w.templateId).name} · {w._count.rsvps} {t("phản hồi", "RSVPs")} · {w._count.photos} {t("ảnh", "photos")}
                    </span>
                    <span className={`shrink-0 font-medium ${isPaid(w.plan) ? "text-rose-700" : "text-stone-400"} group-hover:text-stone-900`}>
                      {t("Quản lý", "Manage")} <span className="br-arrow" aria-hidden>→</span>
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
