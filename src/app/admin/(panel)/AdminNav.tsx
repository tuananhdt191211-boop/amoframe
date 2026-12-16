"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/MenuIcon";
import type { QueueCounts } from "@/lib/admin-queues";
import type { AdminNavGroup } from "./nav";

/** Menu khu quản trị: cột theo nhóm trên máy tính, một hàng cuộn ngang trên điện thoại. Dữ liệu từ nav.ts (đã lọc quyền). */
export function AdminNav({ groups, counts }: { groups: AdminNavGroup[]; counts: QueueCounts }) {
  const path = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-5 md:pb-6">
      {groups.map((group) => (
        <div key={group.label} className="flex shrink-0 gap-1 md:block md:space-y-0.5">
          <p className="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 md:block">{group.label}</p>
          {group.items.map((item) => {
            const active = item.href === "/admin" ? path === "/admin" : path === item.href || path.startsWith(`${item.href}/`);
            const badge = (item.queues ?? []).reduce((sum, k) => sum + (counts[k] ?? 0), 0);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                  active ? "bg-stone-800 font-semibold text-white" : "hover:bg-stone-900 hover:text-white"
                }`}
              >
                <Icon name={item.icon} />
                {item.label}
                {badge > 0 && (
                  <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-xs font-bold tabular-nums text-white">{badge > 99 ? "99+" : badge}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
