import Link from "next/link";
import { Icon, type MenuIconName } from "@/components/MenuIcon";

/**
 * Ba cuốn sổ chuẩn bị cưới của tài khoản trong một thanh: Việc cần làm (/dashboard/plan), Thu chi và Tiền mừng
 * (/dashboard/budget, `?so=tien-mung`). Trang Thu chi dựng cùng thanh này trong BudgetBook (hai tab sau là nút
 * đổi sổ tại chỗ), nên hai bên phải giữ cùng kiểu: sửa ở đây thì sửa cả `BookTabs` trong BudgetBook.
 */
export type PlanningTab = { key: "plan" | "budget" | "gifts"; icon: MenuIconName; label: string; sub: string; /** Nhãn ngắn cho điện thoại (ba tab chung một hàng) */ short?: string };

export const TAB_ON: Record<PlanningTab["key"], string> = { plan: "bg-rose-50 text-rose-600", budget: "bg-emerald-50 text-emerald-700", gifts: "bg-amber-50 text-amber-700" };
export const TAB_CLS = (on: boolean) => `flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition sm:px-4 ${on ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`;

export function TabBody({ tab, on }: { tab: PlanningTab; on: boolean }) {
  return (
    <>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg max-sm:hidden ${on ? TAB_ON[tab.key] : "bg-white/60"}`}>
        <Icon name={tab.icon} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">
          {tab.short ? (
            <>
              <span className="sm:hidden">{tab.short}</span>
              <span className="max-sm:hidden">{tab.label}</span>
            </>
          ) : (
            tab.label
          )}
        </span>
        <span className="block truncate text-[11px] tabular-nums text-stone-500">{tab.sub}</span>
      </span>
    </>
  );
}

const HREF: Record<PlanningTab["key"], string> = { plan: "/dashboard/plan", budget: "/dashboard/budget", gifts: "/dashboard/budget?so=tien-mung" };

/** Thanh trên trang Kế hoạch (cả ba tab là link) */
export function PlanningNav({ tabs, label, className = "" }: { tabs: PlanningTab[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={`${className} grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-100 p-1.5`}>
      {tabs.map((x) => (
        <Link key={x.key} href={HREF[x.key]} aria-current={x.key === "plan" ? "page" : undefined} className={TAB_CLS(x.key === "plan")}>
          <TabBody tab={x} on={x.key === "plan"} />
        </Link>
      ))}
    </nav>
  );
}
