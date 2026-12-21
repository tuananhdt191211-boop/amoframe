import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { budgetTotals, isDueSoon, isOverdue, remainingOf, toBudgetItem, todayVN } from "@/lib/budget";
import { getTr } from "@/lib/site-lang-server";

/** Gọn: 1,25 tỷ · 350 tr · 800.000đ */
function short(lang: "vi" | "en", n: number) {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  const loc = lang === "en" ? "en-US" : "vi-VN";
  if (a >= 1e9) return `${sign}${(a / 1e9).toLocaleString(loc, { maximumFractionDigits: 2 })} ${lang === "en" ? "bn" : "tỷ"}`;
  if (a >= 1e6) return `${sign}${(a / 1e6).toLocaleString(loc, { maximumFractionDigits: 1 })} ${lang === "en" ? "M" : "tr"}`;
  return `${sign}${a.toLocaleString(loc)}${lang === "en" ? " ₫" : "đ"}`;
}

/**
 * Thẻ Thu chi trên /dashboard: tiền còn trong tay, còn phải trả, dư / thiếu sau khi trả hết và khoản sắp đến hạn.
 * Sổ còn trống thì mời lập sổ (hideEmpty: không hiện gì, vd thợ chụp chưa có thiệp trên /home). Bấm vào mở /dashboard/budget.
 * compact: cho cột hẹp (cột phải của /home), số liệu luôn 2 cột.
 */
export async function BudgetSummary({ className = "mt-8", compact = false, hideEmpty = false }: { className?: string; compact?: boolean; hideEmpty?: boolean }) {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [rows, me, gifts] = await Promise.all([
    db.budgetItem.findMany({
      where: { userId: user.id },
      select: { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { budgetFunds: true } }),
    db.giftEntry.aggregate({ where: { userId: user.id }, _sum: { amount: true }, _count: true }),
  ]);
  const items = rows.map(toBudgetItem);
  const funds = me?.budgetFunds ?? null;

  if (items.length === 0 && funds == null && gifts._count === 0) {
    if (hideEmpty) return null;
    return (
      <Link
        href="/dashboard/budget"
        className={`br-lift group ${className} flex items-center gap-4 rounded-[1.25rem] bg-white p-5 shadow-[0_16px_36px_-30px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.06]`}
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-2xl text-emerald-700">
          <Icon name="wallet" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-stone-900">{t("Lập sổ thu chi đám cưới", "Start your wedding budget")}</span>
          <span className="mt-0.5 block text-sm text-stone-500">
            {t("Ghi tiền đang có, các khoản đã cọc và còn phải trả: luôn biết còn lại bao nhiêu.", "Note what you have, what's paid as deposits and what's still due: always know what's left.")}
          </span>
        </span>
        <span className="br-arrow shrink-0 text-stone-400 group-hover:text-stone-900" aria-hidden>
          →
        </span>
      </Link>
    );
  }

  const s = budgetTotals(items, funds ?? 0, gifts._sum.amount ?? 0);
  const today = todayVN();
  const due = items
    .filter((it) => it.kind === "EXPENSE" && (isOverdue(it, today) || isDueSoon(it, today)))
    .sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? ""));
  const next = due[0];
  const late = next ? isOverdue(next, today) : false;
  const ok = s.balance >= 0;
  const [y, m, d] = next?.dueOn?.split("-") ?? [];

  return (
    <Link
      href="/dashboard/budget"
      className={`br-lift group ${className} block overflow-hidden rounded-[1.25rem] p-5 text-white shadow-lg sm:p-6 ${ok ? "bg-gradient-to-br from-emerald-600 to-teal-700" : "bg-gradient-to-br from-rose-600 to-red-700"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
            <Icon name="wallet" /> {t("Thu chi đám cưới", "Wedding budget")}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums sm:text-3xl">
            {short(t.lang, s.cash)} <span className="text-sm font-medium text-white/80">{t("còn trong tay", "left now")}</span>
          </p>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/30 group-hover:bg-white/25">
          {t("Mở sổ", "Open")} <span className="br-arrow" aria-hidden>→</span>
        </span>
      </div>
      <div className={`mt-4 grid grid-cols-2 gap-2 ${compact ? "" : "sm:grid-cols-3"}`}>
        <p className="rounded-xl bg-white/12 px-3 py-2 ring-1 ring-white/20">
          <span className="block text-[11px] text-white/75">{t("Đã trả", "Paid")}</span>
          <b className="tabular-nums">{short(t.lang, s.paid)}</b>
        </p>
        <p className="rounded-xl bg-white/12 px-3 py-2 ring-1 ring-white/20">
          <span className="block text-[11px] text-white/75">{t("Còn phải trả", "Still to pay")}</span>
          <b className="tabular-nums">{short(t.lang, s.remaining)}</b>
        </p>
        <p className={`col-span-2 rounded-xl bg-white/12 px-3 py-2 ring-1 ring-white/20 ${compact ? "" : "sm:col-span-1"}`}>
          <span className="block text-[11px] text-white/75">{ok ? t("Trả hết còn dư", "Left after all") : t("Trả hết còn thiếu", "Short after all")}</span>
          <b className="tabular-nums">{short(t.lang, Math.abs(s.balance))}</b>
        </p>
      </div>
      {next && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-stone-800">
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${late ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
            {late ? t("Quá hạn", "Overdue") : t(`Hạn ${d}/${m}`, `Due ${m}/${d}/${y}`)}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{next.title}</span>
          <b className="shrink-0 tabular-nums">{short(t.lang, remainingOf(next))}</b>
        </p>
      )}
      {due.length > 1 && <p className="mt-1.5 text-xs text-white/80">{t(`và ${due.length - 1} khoản nữa sắp / quá hạn`, `and ${due.length - 1} more due soon / overdue`)}</p>}
    </Link>
  );
}
