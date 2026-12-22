import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { daysBetween, isTaskOverdue, nextUp, planStats, toPlanTask, todayVN } from "@/lib/wedding-plan";

const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Thẻ Kế hoạch cưới trên /dashboard và /home: còn bao nhiêu ngày, tiến độ và việc nên làm ngay.
 * Chưa có việc nào thì mời lập kế hoạch (hideEmpty: không hiện gì). Bấm vào mở /dashboard/plan.
 */
/** Thiệp sắp tới gần nhất (tính cả hôm qua). Đọc ngoài lúc render: Date.now là dữ liệu của lượt request này */
function nextWedding(ownerId: string) {
  return db.wedding.findFirst({ where: { ownerId, eventDate: { gte: new Date(Date.now() - 86_400_000) } }, orderBy: { eventDate: "asc" }, select: { eventDate: true } });
}

export async function PlanSummary({ className = "mt-4", hideEmpty = false }: { className?: string; hideEmpty?: boolean }) {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [rows, me, wedding] = await Promise.all([
    db.planTask.findMany({
      where: { userId: user.id },
      select: { id: true, phase: true, title: true, done: true, dueOn: true, customDue: true, who: true, note: true, key: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { planDate: true } }),
    nextWedding(user.id),
  ]);
  const tasks = rows.map(toPlanTask);
  const today = todayVN();
  const on = me?.planDate ?? (wedding ? vnDay(wedding.eventDate) : null);
  const days = on ? daysBetween(today, on) : null;

  if (tasks.length === 0) {
    if (hideEmpty) return null;
    return (
      <Link href="/dashboard/plan" className={`br-lift group ${className} flex items-center gap-4 rounded-[1.25rem] bg-white p-5 shadow-[0_16px_36px_-30px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.06]`}>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-2xl text-rose-600">
          <Icon name="clipboard" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-stone-900">{t("Lập kế hoạch cưới", "Plan your wedding")}</span>
          <span className="mt-0.5 block text-sm text-stone-500">
            {days != null && days > 0
              ? t(`Còn ${days} ngày. Danh sách việc gợi ý từ xem ngày tới lại mặt, có hạn cho từng việc.`, `${days} days to go. A ready-made to-do list from the date to after the wedding, with due dates.`)
              : t("Danh sách việc gợi ý từ xem ngày tới lại mặt, có hạn cho từng việc.", "A ready-made to-do list from the date to after the wedding, with due dates.")}
          </span>
        </span>
        <span className="br-arrow shrink-0 text-stone-400 group-hover:text-stone-900" aria-hidden>
          →
        </span>
      </Link>
    );
  }

  const s = planStats(tasks, today);
  const next = nextUp(tasks, today).slice(0, 2);
  return (
    <Link href="/dashboard/plan" className={`br-lift group ${className} block rounded-[1.25rem] bg-white p-5 shadow-[0_16px_36px_-30px_rgb(28_25_23/0.35)] ring-1 ring-stone-900/[0.06] sm:p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-600">
            <Icon name="clipboard" /> {t("Kế hoạch cưới", "Wedding plan")}
          </p>
          <p className="mt-1.5 text-xl font-bold text-stone-900 sm:text-2xl">
            {days != null && days > 0 ? t(`Còn ${days} ngày`, `${days} days to go`) : t(`${s.done}/${s.total} việc đã xong`, `${s.done}/${s.total} tasks done`)}
          </p>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 group-hover:bg-stone-200">
          {t("Mở", "Open")} <span className="br-arrow" aria-hidden>→</span>
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
          <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${s.pct}%` }} />
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-stone-600">
          {s.pct}% · {s.done}/{s.total}
        </span>
      </div>
      {next.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {next.map((x) => {
            const late = isTaskOverdue(x, today);
            const [, m, d] = x.dueOn!.split("-");
            return (
              <li key={x.id} className="flex items-center gap-2 text-sm">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${late ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>{late ? t("Quá hạn", "Overdue") : `${d}/${m}`}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-stone-800">{x.title}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-stone-500">{s.done === s.total ? t("Đã xong hết các việc.", "Everything is done.") : t("Không có việc nào sắp đến hạn.", "Nothing due soon.")}</p>
      )}
    </Link>
  );
}
