import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/MenuIcon";
import { TIME_ZONE } from "@/lib/site";

export function PlanBadge({ plan }: { plan: "FREE" | "PREMIUM" | "VIP" }) {
  if (plan === "VIP")
    return <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white"><Icon name="crown" /> VIP</span>;
  return plan === "PREMIUM" ? (
    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800"><Icon name="star" className="fill-current" /> Premium</span>
  ) : (
    <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">Miễn phí</span>
  );
}

export function Pill({ tone, children }: { tone: "red" | "green" | "amber" | "stone"; children: ReactNode }) {
  const c = {
    red: "bg-rose-100 text-rose-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-800",
    stone: "bg-stone-100 text-stone-600",
  }[tone];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

/** Ô tìm kiếm GET (?q=...) giữ lại các tham số lọc khác qua input ẩn */
export function SearchBox({ placeholder, q, hidden = {} }: { placeholder: string; q: string; hidden?: Record<string, string> }) {
  return (
    <form className="flex gap-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input name="q" defaultValue={q} placeholder={placeholder} className="field-input max-w-sm bg-white" />
      <button className="btn-secondary px-4 py-2">Tìm</button>
    </form>
  );
}

export function Pagination({ page, hasMore, href }: { page: number; hasMore: boolean; href: (page: number) => string }) {
  if (page === 1 && !hasMore) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className="font-semibold text-brand">
          <Icon name="arrowLeft" /> Trang trước
        </Link>
      ) : (
        <span />
      )}
      <span className="text-stone-500">Trang {page}</span>
      {hasMore ? (
        <Link href={href(page + 1)} className="font-semibold text-brand">
          Trang sau <Icon name="arrowRight" />
        </Link>
      ) : (
        <span />
      )}
    </div>
  );
}

/** Đọc ?trang= an toàn */
export function pageParam(v: string | string[] | undefined) {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : 1;
}

export function strParam(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 100) ?? "";
}

export const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, dateStyle: "short" });
export const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, dateStyle: "short", timeStyle: "short" });

/** Tiêu đề trang quản trị: tên + dòng phụ + nút bên phải */
export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <p className="mt-1 text-sm text-stone-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Hàng tab dạng link (giữ trạng thái trên URL); `count` hiện số nhỏ cạnh nhãn */
export function LinkTabs({ tabs, active }: { tabs: readonly { href: string; label: string; key: string; count?: number }[]; active: string }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-stone-200 text-sm">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 ${
            active === t.key ? "border-stone-900 font-semibold text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          {t.label}
          {!!t.count && <span className="rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

/** Nhóm nút lọc dạng viên thuốc */
export function FilterPills({ options, active, href }: { options: readonly (readonly [string, string])[]; active: string; href: (v: string) => string }) {
  return (
    <div className="flex flex-wrap gap-1 whitespace-nowrap text-sm">
      {options.map(([v, label]) => (
        <Link key={v} href={href(v)} className={`rounded-full px-3 py-1 ${active === v ? "bg-stone-900 text-white" : "bg-white text-stone-600 hover:text-stone-900"}`}>
          {label}
        </Link>
      ))}
    </div>
  );
}

export function Card({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-sm ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          {title && <h2 className="font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-stone-500">{children}</p>;
}

/** Ô số liệu; có href thì bấm được */
export function Stat({ label, value, sub, href, alert }: { label: string; value: string; sub?: ReactNode; href?: string; alert?: boolean }) {
  const body = (
    <>
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {sub && <p className={`mt-1 text-xs ${alert ? "font-semibold text-rose-600" : "text-stone-500"}`}>{sub}</p>}
    </>
  );
  const cls = "block rounded-2xl bg-white p-4 shadow-sm";
  return href ? (
    <Link href={href} className={`${cls} transition hover:shadow-md`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Dung lượng dễ đọc */
export function bytesLabel(n: number | bigint) {
  const v = Number(n);
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(2)} GB`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} MB`;
  if (v >= 1024) return `${Math.round(v / 1024)} KB`;
  return `${v} B`;
}
