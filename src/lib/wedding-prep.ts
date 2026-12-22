import "server-only";
import { db } from "./db";
import { budgetTotals, isDueSoon, isOverdue, remainingOf, toBudgetItem, todayVN, type BudgetItemData } from "./budget";
import { daysBetween, isTaskDueSoon, isTaskOverdue, planStats, toPlanTask, type CategoryMoney, type PlanTaskData } from "./wedding-plan";

/**
 * Dữ liệu chuẩn bị cưới của một tài khoản cho thẻ chung trên /home và /dashboard (WeddingHub): ngày cưới,
 * Kế hoạch cưới (PlanTask) và sổ thu chi (BudgetItem + tiền có sẵn + tiền mừng). Cả hai sổ đều của tài khoản.
 */

const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const PLAN_SELECT = { id: true, phase: true, title: true, done: true, dueOn: true, customDue: true, who: true, note: true, key: true, sortOrder: true } as const;
const BUDGET_SELECT = { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true } as const;

/** Ngày cưới của kế hoạch: User.planDate, không thì ngày của thiệp sắp tới gần nhất, không nữa thì thiệp mới nhất */
export function weddingDayOf(planDate: string | null, weddings: { eventDate: Date }[], today = todayVN()) {
  if (planDate) return planDate;
  const days = weddings.map((w) => vnDay(w.eventDate));
  return days.filter((d) => d >= today).sort()[0] ?? days[0] ?? null;
}

/** Một dòng "Sắp tới": việc kế hoạch hoặc khoản chi đến hạn */
export type UpcomingRow = { kind: "task" | "pay"; id: string; title: string; dueOn: string; late: boolean; amount?: number };

export async function loadWeddingPrep(userId: string) {
  const today = todayVN();
  const [taskRows, budgetRows, me, gifts, weddings] = await Promise.all([
    db.planTask.findMany({ where: { userId }, select: PLAN_SELECT }),
    db.budgetItem.findMany({ where: { userId }, select: BUDGET_SELECT }),
    db.user.findUnique({ where: { id: userId }, select: { planDate: true, budgetFunds: true } }),
    db.giftEntry.aggregate({ where: { userId }, _sum: { amount: true }, _count: true }),
    db.wedding.findMany({ where: { ownerId: userId }, select: { eventDate: true, groomName: true, brideName: true }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const tasks = taskRows.map(toPlanTask);
  const items = budgetRows.map(toBudgetItem);
  const funds = me?.budgetFunds ?? null;
  const day = weddingDayOf(me?.planDate ?? null, weddings, today);
  const main = weddings.find((w) => vnDay(w.eventDate) === day) ?? null;

  const upcoming: UpcomingRow[] = [
    ...tasks
      .filter((t) => isTaskOverdue(t, today) || isTaskDueSoon(t, today, 14))
      .map((t): UpcomingRow => ({ kind: "task", id: t.id, title: t.title, dueOn: t.dueOn!, late: isTaskOverdue(t, today) })),
    ...items
      .filter((it) => it.kind === "EXPENSE" && it.dueOn && (isOverdue(it, today) || isDueSoon(it, today)))
      .map((it): UpcomingRow => ({ kind: "pay", id: it.id, title: it.title, dueOn: it.dueOn!, late: isOverdue(it, today), amount: remainingOf(it) })),
  ].sort((a, b) => Number(b.late) - Number(a.late) || a.dueOn.localeCompare(b.dueOn));

  return {
    today,
    day,
    daysLeft: day ? daysBetween(today, day) : null,
    names: main ? [main.groomName, main.brideName].filter(Boolean).join(" & ") : "",
    plan: planStats(tasks, today),
    money: budgetTotals(items, funds ?? 0, gifts._sum.amount ?? 0),
    hasBudget: items.length > 0 || funds != null || gifts._count > 0,
    upcoming,
  };
}

/** Tiền theo hạng mục chi, cho Kế hoạch cưới (việc tốn tiền hiện đã trả / còn phải trả) */
export function moneyByCategory(items: BudgetItemData[]): Record<string, CategoryMoney> {
  const out: Record<string, CategoryMoney> = {};
  for (const it of items) {
    if (it.kind !== "EXPENSE") continue;
    const c = (out[it.category] ??= { count: 0, expense: 0, paid: 0, remaining: 0 });
    const t = budgetTotals([it]);
    c.count += 1;
    c.expense += t.expense;
    c.paid += t.paid;
    c.remaining += t.remaining;
  }
  return out;
}

/** Việc kế hoạch theo hạng mục chi, cho sổ thu chi (hiện trên đầu hạng mục) */
export type CategoryTask = Pick<PlanTaskData, "id" | "title" | "done" | "dueOn" | "phase">;
