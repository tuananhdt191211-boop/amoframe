import type { Metadata } from "next";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { toBudgetItem } from "@/lib/budget";
import { getTr } from "@/lib/site-lang-server";
import { BudgetBook } from "./BudgetBook";

export const metadata: Metadata = { title: "Thu chi đám cưới · Wedding budget", robots: { index: false } };

/** Sổ thu chi đám cưới của tài khoản (không gắn với từng thiệp): ngân sách, khoản chi có đặt cọc / trả đủ, khoản thu */
export default async function BudgetPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [rows, me, gifts] = await Promise.all([
    db.budgetItem.findMany({
      where: { userId: user.id },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { budgetTotal: true, budgetFunds: true } }),
    db.giftEntry.aggregate({ where: { userId: user.id }, _sum: { amount: true }, _count: true }),
  ]);

  return (
    <div>
      <p className="ui-eyebrow">{t("Kế hoạch cưới", "Wedding planning")}</p>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Thu chi đám cưới", "Wedding budget")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-500">
        {t(
          "Ghi mọi khoản chi và khoản thu ở một chỗ: đã cọc bao nhiêu, còn phải trả bao nhiêu, hạn trả khi nào, sau cùng dư hay thiếu.",
          "Every cost and every income in one place: what you've paid as deposits, what's still due and when, and whether you end up over or under.",
        )}
      </p>
      <BudgetBook initialItems={rows.map(toBudgetItem)} initialTotal={me?.budgetTotal ?? null} initialFunds={me?.budgetFunds ?? null} gifts={{ total: gifts._sum.amount ?? 0, count: gifts._count }} lang={t.lang} />
    </div>
  );
}
