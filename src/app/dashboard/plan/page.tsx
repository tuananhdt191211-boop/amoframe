import type { Metadata } from "next";
import { display } from "@/components/site/Brand";
import { budgetTotals, toBudgetItem } from "@/lib/budget";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { toPlanTask } from "@/lib/wedding-plan";
import { PLAN_SELECT, moneyByCategory } from "@/lib/wedding-prep";
import { PlanBoard } from "./PlanBoard";
import { PlanningNav } from "./PlanningNav";

export const metadata: Metadata = { title: "Kế hoạch cưới · Wedding plan", robots: { index: false } };

const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Kế hoạch cưới của tài khoản: việc cần làm theo giai đoạn, có gợi ý theo phong tục cưới Việt và hạn tính từ ngày cưới.
 * Ngày cưới: User.planDate nếu đã đặt, không thì ngày của thiệp sắp tới gần nhất (hoặc thiệp mới nhất).
 * Việc tốn tiền hiện đã trả / còn phải trả của hạng mục chi tương ứng trong sổ thu chi. `?them=1` mở sẵn ô thêm việc.
 */
export default async function PlanPage({ searchParams }: PageProps<"/dashboard/plan">) {
  const [user, t, sp] = await Promise.all([requireUser(), getTr(), searchParams]);
  const [rows, me, weddings, budgetRows, gifts] = await Promise.all([
    db.planTask.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: PLAN_SELECT }),
    db.user.findUnique({ where: { id: user.id }, select: { planDate: true, budgetFunds: true } }),
    db.wedding.findMany({ where: { ownerId: user.id }, select: { id: true, eventDate: true, groomName: true, brideName: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.budgetItem.findMany({
      where: { userId: user.id },
      select: { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true },
    }),
    db.giftEntry.aggregate({ where: { userId: user.id }, _sum: { amount: true }, _count: true }),
  ]);
  const today = vnDay(new Date());
  const upcoming = weddings.filter((w) => vnDay(w.eventDate) >= today).sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());
  const main = upcoming[0] ?? weddings[0] ?? null;
  const items = budgetRows.map(toBudgetItem);
  const money = budgetTotals(items, me?.budgetFunds ?? 0, gifts._sum.amount ?? 0);
  const hasBudget = items.length > 0 || me?.budgetFunds != null;
  const fmt = (n: number) => `${n.toLocaleString(t.lang === "en" ? "en-US" : "vi-VN")}${t.lang === "en" ? " ₫" : "đ"}`;
  const done = rows.filter((r) => r.done).length;

  return (
    <div>
      <p className="ui-eyebrow">{t("Kế hoạch cưới", "Wedding planning")}</p>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Việc cần làm trước ngày cưới", "Your wedding to-do plan")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-500">
        {t(
          "Mọi việc từ lúc chọn ngày tới sau cưới, chia theo từng giai đoạn, có gợi ý và hạn làm tính sẵn theo ngày cưới. Việc nào tốn tiền thì thấy luôn đã trả, còn phải trả bao nhiêu trong sổ thu chi.",
          "Everything from choosing the date to after the wedding, by stage, with suggestions and due dates from your wedding day. Tasks that cost money show what is paid and still due in your budget.",
        )}
      </p>
      <PlanningNav
        className="mt-6"
        label={t("Sổ chuẩn bị cưới", "Wedding planning books")}
        tabs={[
          { key: "plan", icon: "clipboard", label: t("Việc cần làm", "To-dos"), short: t("Kế hoạch", "Plan"), sub: rows.length ? t(`${done}/${rows.length} việc xong`, `${done}/${rows.length} done`) : t("Danh sách gợi ý", "Ready-made list") },
          { key: "budget", icon: "wallet", label: t("Thu chi", "Budget"), sub: hasBudget ? t(`Còn ${fmt(money.cash)}`, `${fmt(money.cash)} left`) : t("Chi tiêu, đặt cọc", "Costs, deposits") },
          { key: "gifts", icon: "gift", label: t("Tiền mừng", "Gifts"), sub: gifts._count ? t(`${gifts._count} phong bì`, `${gifts._count} gifts`) : t("Ai mừng bao nhiêu", "Who gave what") },
        ]}
      />
      <PlanBoard
        initialTasks={rows.map(toPlanTask)}
        initialPlanDate={me?.planDate ?? null}
        wedding={main ? { id: main.id, day: vnDay(main.eventDate), names: [main.groomName, main.brideName].filter(Boolean).join(" & ") } : null}
        budget={moneyByCategory(items)}
        openNew={sp.them === "1"}
        lang={t.lang}
      />
    </div>
  );
}
