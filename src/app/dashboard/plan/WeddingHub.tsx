import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { requireUser } from "@/lib/dal";
import { getTr } from "@/lib/site-lang-server";
import { loadWeddingPrep } from "@/lib/wedding-prep";

/** Số tiền đầy đủ (hiện đủ các số 0 như sổ thu chi) */
function money(lang: "vi" | "en", n: number) {
  const a = Math.abs(n).toLocaleString(lang === "en" ? "en-US" : "vi-VN");
  return `${n < 0 ? "−" : ""}${a}${lang === "en" ? " ₫" : "đ"}`;
}

function dayLabel(lang: "vi" | "en", d: string, withYear = false) {
  const [y, m, day] = d.split("-");
  if (lang === "en") return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(withYear && { year: "numeric" }), timeZone: "UTC" });
  return withYear ? `${day}/${m}/${y}` : `${day}/${m}`;
}

/**
 * Thẻ "Chuẩn bị cưới" trên /home và /dashboard: gộp Kế hoạch cưới và Thu chi trong một chỗ. Đếm ngược tới ngày cưới,
 * tiến độ việc, tiền còn trong tay / còn phải trả, và "Sắp tới": việc và khoản tiền đến hạn xếp chung theo ngày.
 * hideEmpty: cả hai sổ còn trống thì không hiện (thợ chụp chưa có thiệp trên /home).
 */
export async function WeddingHub({ className = "", hideEmpty = false }: { className?: string; hideEmpty?: boolean }) {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const p = await loadWeddingPrep(user.id);
  const lang = t.lang;
  const hasPlan = p.plan.total > 0;
  if (!hasPlan && !p.hasBudget && hideEmpty) return null;

  const soon = p.upcoming.slice(0, 4);
  const more = p.upcoming.length - soon.length;
  const ok = p.money.balance >= 0;
  const r = 22;
  const c = 2 * Math.PI * r;

  return (
    <section className={`${className} overflow-hidden rounded-[1.25rem] bg-white shadow-[0_16px_36px_-30px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.06]`}>
      {/* Đếm ngược */}
      <Link href="/dashboard/plan" className="group flex items-center justify-between gap-4 bg-gradient-to-br from-rose-500 via-rose-600 to-[#9f3a4c] px-5 py-4 text-white sm:px-6">
        <span className="min-w-0">
          <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
            <Icon name="heart" /> {p.names || t("Chuẩn bị cưới", "Wedding prep")}
          </span>
          <span className="mt-1 block text-2xl font-bold tabular-nums">
            {p.daysLeft == null
              ? t("Chọn ngày cưới", "Set your date")
              : p.daysLeft > 0
                ? t(`Còn ${p.daysLeft} ngày`, `${p.daysLeft} days to go`)
                : p.daysLeft === 0
                  ? t("Hôm nay là ngày cưới", "It's the day")
                  : t(`Đã cưới ${-p.daysLeft} ngày`, `Married ${-p.daysLeft} days`)}
          </span>
          <span className="block text-xs text-white/80">{p.day ? dayLabel(lang, p.day, true) : t("để mỗi việc có sẵn hạn làm", "so every task gets a due date")}</span>
        </span>
        {hasPlan ? (
          <span className="relative grid h-14 w-14 shrink-0 place-items-center" title={t("Việc đã xong", "Tasks done")}>
            <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="26" cy="26" r={r} fill="none" stroke="rgb(255 255 255 / 0.22)" strokeWidth="5" />
              {p.plan.pct > 0 && <circle cx="26" cy="26" r={r} fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(p.plan.pct / 100) * c} ${c}`} />}
            </svg>
            <b className="text-sm tabular-nums">{p.plan.pct}%</b>
          </span>
        ) : (
          <span className="br-arrow shrink-0 text-white/80" aria-hidden>
            →
          </span>
        )}
      </Link>

      {/* Hai sổ */}
      <div className="grid grid-cols-2 divide-x divide-stone-100 border-b border-stone-100">
        <Link href="/dashboard/plan" className="group min-w-0 px-4 py-3.5 hover:bg-stone-50 sm:px-5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
            <Icon name="clipboard" /> {t("Việc chuẩn bị", "To-dos")}
          </span>
          {hasPlan ? (
            <>
              <b className="mt-1 block text-lg tabular-nums text-stone-900">
                {p.plan.done}
                <span className="text-sm font-medium text-stone-400">/{p.plan.total}</span>
              </b>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-100">
                <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${p.plan.pct}%` }} />
              </span>
              <span className={`mt-1.5 block truncate text-[11px] font-semibold ${p.plan.overdue ? "text-red-600" : "text-stone-500"}`}>
                {p.plan.overdue ? t(`${p.plan.overdue} việc quá hạn`, `${p.plan.overdue} overdue`) : p.plan.done === p.plan.total ? t("Đã xong hết", "All done") : t(`${p.plan.total - p.plan.done} việc còn lại`, `${p.plan.total - p.plan.done} left`)}
              </span>
            </>
          ) : (
            <span className="mt-1 block text-sm font-semibold text-rose-600">
              {t("Tạo kế hoạch gợi ý", "Get a ready-made plan")} <span className="br-arrow" aria-hidden>→</span>
            </span>
          )}
        </Link>
        <Link href="/dashboard/budget" className="group min-w-0 px-4 py-3.5 hover:bg-stone-50 sm:px-5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
            <Icon name="wallet" /> {t("Còn trong tay", "Money left")}
          </span>
          {p.hasBudget ? (
            <>
              <b className={`mt-1 block text-lg tabular-nums [overflow-wrap:anywhere] ${p.money.cash < 0 ? "text-red-600" : "text-stone-900"}`}>{money(lang, p.money.cash)}</b>
              <span className="mt-1 block text-[11px] text-stone-500 [overflow-wrap:anywhere]">
                {t("Còn phải trả", "Still to pay")} <b className="tabular-nums text-stone-700">{money(lang, p.money.remaining)}</b>
              </span>
              <span className={`mt-0.5 block text-[11px] font-semibold [overflow-wrap:anywhere] ${ok ? "text-emerald-700" : "text-red-600"}`}>
                {ok ? t("Trả hết còn dư ", "Left after all ") : t("Trả hết còn thiếu ", "Short after all ")}
                <span className="tabular-nums">{money(lang, Math.abs(p.money.balance))}</span>
              </span>
            </>
          ) : (
            <span className="mt-1 block text-sm font-semibold text-rose-600">
              {t("Lập sổ thu chi", "Start the budget")} <span className="br-arrow" aria-hidden>→</span>
            </span>
          )}
        </Link>
      </div>

      {/* Sắp tới: việc và khoản tiền đến hạn, chung một danh sách */}
      {soon.length > 0 && (
        <div className="px-4 py-3 sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-500">{t("Sắp tới", "Coming up")}</p>
          <ul className="mt-1.5 divide-y divide-stone-100">
            {soon.map((x) => (
              <li key={`${x.kind}:${x.id}`}>
                <Link href={x.kind === "task" ? "/dashboard/plan" : "/dashboard/budget"} className="flex items-center gap-2.5 py-2 text-sm hover:text-rose-700">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${x.kind === "task" ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-700"}`} aria-hidden>
                    <Icon name={x.kind === "task" ? "clipboard" : "wallet"} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-stone-800">{x.title}</span>
                    {x.kind === "pay" && x.amount != null && x.amount > 0 && (
                      <span className="block text-[11px] tabular-nums text-stone-500">
                        {t("Cần trả", "To pay")} {money(lang, x.amount)}
                      </span>
                    )}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${x.late ? "bg-red-100 text-red-700" : x.dueOn === p.today ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-600"}`}>
                    {x.late ? t("Quá hạn", "Overdue") : x.dueOn === p.today ? t("Hôm nay", "Today") : dayLabel(lang, x.dueOn)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="pb-1 text-[11px] text-stone-500">{t(`và ${more} việc / khoản nữa trong 2 tuần tới`, `and ${more} more in the next 2 weeks`)}</p>}
        </div>
      )}

      {/* Ghi nhanh */}
      <div className={`flex flex-wrap gap-1.5 bg-stone-50/70 px-4 py-3 sm:px-5 ${soon.length ? "border-t border-stone-100" : ""}`}>
        <Link href="/dashboard/plan?them=1" className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300">
          <Icon name="plus" /> {t("Việc", "Task")}
        </Link>
        <Link href="/dashboard/budget?them=chi" className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300">
          <Icon name="plus" /> {t("Khoản chi", "Cost")}
        </Link>
        <Link href="/dashboard/budget?so=tien-mung" className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300">
          <Icon name="gift" /> {t("Tiền mừng", "Gifts")}
        </Link>
      </div>
    </section>
  );
}
