import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { ACTION_LABEL, AUDIT_TARGETS, type AuditTarget, actionLabel } from "@/lib/admin-audit";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { Card, Empty, PageHeader, Pagination, dateTimeFmt, pageParam, strParam } from "../ui";

export const metadata = { title: "Nhật ký thao tác" };

const PAGE = 50;

/** Nhật ký thao tác của admin và nhân viên (AdminAuditLog), lọc theo người làm, loại đối tượng, hành động */
export default async function AuditLogPage({ searchParams }: PageProps<"/admin/audit-log">) {
  await requirePermission("audit:read");
  const sp = await searchParams;
  const actor = strParam(sp.ai);
  const type = strParam(sp.loai);
  const action = strParam(sp.hd);
  const target = strParam(sp.dt);
  const page = pageParam(sp.trang);

  const where: Prisma.AdminAuditLogWhereInput = {
    ...(actor && { actorId: actor }),
    ...(type && type in AUDIT_TARGETS && { targetType: type }),
    ...(action && { action }),
    ...(target && { targetId: target }),
  };
  const [rows, staff] = await Promise.all([
    db.adminAuditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: { id: true, action: true, targetType: true, targetId: true, note: true, metadata: true, createdAt: true, actor: { select: { id: true, name: true, email: true } } },
    }),
    db.user.findMany({ where: { OR: [{ role: { in: ["ADMIN", "STAFF"] } }, { adminLogs: { some: {} } }] }, select: { id: true, name: true, email: true }, orderBy: { email: "asc" } }),
  ]);
  const logs = rows.slice(0, PAGE);
  const names = await targetNames(logs);
  const params = { ai: actor, loai: type, hd: action, dt: target };
  const href = (p: number) => `/admin/audit-log?${new URLSearchParams({ ...params, trang: String(p) })}`;

  return (
    <div className="space-y-5">
      <PageHeader title="Nhật ký thao tác" sub="Ai đã làm gì, lúc nào. Chỉ ghi thao tác thay đổi dữ liệu; khóa bí mật trong Cài đặt chỉ ghi tên ô, không ghi giá trị." />

      <form className="flex flex-wrap items-end gap-2 text-sm">
        <Select name="ai" label="Người làm" value={actor} options={staff.map((u) => [u.id, u.name ? `${u.name} (${u.email})` : u.email])} />
        <Select name="loai" label="Đối tượng" value={type} options={Object.entries(AUDIT_TARGETS)} />
        <Select name="hd" label="Hành động" value={action} options={Object.entries(ACTION_LABEL)} />
        {target && <input type="hidden" name="dt" value={target} />}
        <button className="btn-secondary px-4 py-2">Lọc</button>
        {(actor || type || action || target) && (
          <Link href="/admin/audit-log" className="px-2 py-2 text-brand">
            Bỏ lọc
          </Link>
        )}
      </form>
      {target && <p className="text-sm text-stone-600">Đang xem lịch sử của một đối tượng ({names.get(target) ?? target}).</p>}

      <Card>
        <ul className="divide-y divide-stone-100 text-sm">
          {logs.map((l) => (
            <li key={l.id} className="grid gap-1 py-3 sm:grid-cols-[9rem_1fr]">
              <span className="text-xs text-stone-500 tabular-nums">{dateTimeFmt.format(l.createdAt)}</span>
              <div className="min-w-0">
                <p>
                  <Link href={`/admin/audit-log?${new URLSearchParams({ ...params, ai: l.actor.id })}`} className="font-semibold hover:underline">
                    {l.actor.name || l.actor.email}
                  </Link>{" "}
                  · {actionLabel(l.action)} ·{" "}
                  <TargetLink type={l.targetType} id={l.targetId} name={names.get(l.targetId)} />
                </p>
                {l.note && <p className="text-xs text-stone-600">“{l.note}”</p>}
                {l.metadata != null && (
                  <details className="text-xs text-stone-500">
                    <summary className="cursor-pointer">Chi tiết</summary>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-stone-50 p-2">{JSON.stringify(l.metadata, null, 2)}</pre>
                  </details>
                )}
              </div>
            </li>
          ))}
          {logs.length === 0 && <Empty>Chưa có thao tác nào khớp bộ lọc.</Empty>}
        </ul>
      </Card>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </div>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-stone-500">{label}</span>
      <select name={name} defaultValue={value} className="field-input max-w-56 bg-white">
        <option value="">Tất cả</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Tên dễ đọc của các đối tượng trên trang (một truy vấn cho mỗi loại) */
async function targetNames(logs: { targetType: string; targetId: string }[]) {
  const ids = (t: string) => [...new Set(logs.filter((l) => l.targetType === t).map((l) => l.targetId))];
  const [users, weddings, studios, blogs, vendors] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids("USER") } }, select: { id: true, email: true } }),
    db.wedding.findMany({ where: { id: { in: ids("WEDDING") } }, select: { id: true, groomName: true, brideName: true } }),
    db.creatorProfile.findMany({ where: { id: { in: ids("STUDIO") } }, select: { id: true, displayName: true } }),
    db.blogPost.findMany({ where: { id: { in: ids("BLOG") } }, select: { id: true, title: true } }),
    db.vendor.findMany({ where: { id: { in: ids("VENDOR") } }, select: { id: true, name: true } }),
  ]);
  return new Map<string, string>([
    ...users.map((u) => [u.id, u.email] as [string, string]),
    ...weddings.map((w) => [w.id, `${w.groomName} & ${w.brideName}`] as [string, string]),
    ...studios.map((s) => [s.id, s.displayName] as [string, string]),
    ...blogs.map((b) => [b.id, b.title] as [string, string]),
    ...vendors.map((v) => [v.id, v.name] as [string, string]),
  ]);
}

function TargetLink({ type, id, name }: { type: string; id: string; name?: string }) {
  const label = `${AUDIT_TARGETS[type as AuditTarget] ?? type}${name ? `: ${name}` : ""}`;
  const href = type === "USER" ? `/admin/users/${id}` : type === "STUDIO" ? `/admin/studio/${id}` : type === "WEDDING" ? `/admin/invitations?q=${id}` : null;
  return href ? (
    <Link href={href} className="text-brand hover:underline">
      {label}
    </Link>
  ) : (
    <span className="text-stone-700">{label}</span>
  );
}
