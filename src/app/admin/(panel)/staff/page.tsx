import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { ADMIN_PERMISSIONS, type AdminPermission, PERMISSION_PRESETS, hasPermission, isAdminPermission } from "@/lib/permissions";
import { Card, Empty, PageHeader, Pill, dateTimeFmt } from "../ui";
import { AddStaffForm } from "./AddStaffForm";

export const metadata = { title: "Nhân viên" };

/** Người vào được khu quản trị: Admin và nhân viên kèm quyền, lần thao tác gần nhất; thêm nhân viên mới bằng email */
export default async function StaffPage() {
  const actor = await requirePermission("staff:manage");
  const [people, lastActs] = await Promise.all([
    db.user.findMany({
      where: { role: { in: ["ADMIN", "STAFF"] } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, email: true, role: true, permissions: true, blockedAt: true },
    }),
    db.adminAuditLog.groupBy({ by: ["actorId"], _max: { createdAt: true }, _count: true }),
  ]);
  const acts = new Map(lastActs.map((a) => [a.actorId, a]));
  const grantable = (Object.keys(ADMIN_PERMISSIONS) as AdminPermission[]).filter((p) => hasPermission(actor, p));

  return (
    <div className="space-y-6">
      <PageHeader title="Nhân viên" sub="Admin có mọi quyền. Nhân viên chỉ thấy các mục được cấp quyền; mọi thao tác của họ được ghi ở Nhật ký." />

      <Card title={`Đang có quyền quản trị (${people.length})`}>
        <ul className="divide-y divide-stone-100">
          {people.map((p) => {
            const perms = p.permissions.filter(isAdminPermission);
            const preset = PERMISSION_PRESETS.find((x) => x.perms.length === perms.length && x.perms.every((y) => perms.includes(y)));
            const a = acts.get(p.id);
            return (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/users/${p.id}`} className="font-semibold hover:underline">
                      {p.name || p.email}
                    </Link>
                    {p.role === "ADMIN" ? <Pill tone="amber">Admin</Pill> : <Pill tone="stone">{preset ? preset.label : "Nhân viên"}</Pill>}
                    {p.blockedAt && <Pill tone="red">Bị khóa</Pill>}
                    {p.id === actor.id && <span className="text-xs text-stone-500">(bạn)</span>}
                  </div>
                  <p className="text-xs text-stone-500">{p.email}</p>
                  {p.role === "STAFF" && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {perms.map((x) => (
                        <span key={x} className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
                          {ADMIN_PERMISSIONS[x]}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="text-right text-xs text-stone-500">
                  {a?._max.createdAt ? (
                    <Link href={`/admin/audit-log?ai=${p.id}`} className="hover:underline">
                      {a._count} thao tác · gần nhất {dateTimeFmt.format(a._max.createdAt)}
                    </Link>
                  ) : (
                    "Chưa có thao tác"
                  )}
                  {(actor.role === "ADMIN" || p.role === "STAFF") && p.id !== actor.id && (
                    <Link href={`/admin/users/${p.id}#phan-quyen`} className="mt-1 block font-semibold text-brand">
                      Sửa quyền <Icon name="arrowRight" />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
          {people.length === 0 && <Empty>Chưa có ai</Empty>}
        </ul>
      </Card>

      <Card title="Thêm nhân viên">
        <AddStaffForm grantable={grantable} />
      </Card>
    </div>
  );
}
