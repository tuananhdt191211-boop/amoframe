import Link from "next/link";
import { notFound } from "next/navigation";
import { setUserBlocked } from "@/app/actions/admin";
import { requirePermission } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { StaffPermissionsForm } from "./StaffPermissionsForm";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { TIME_ZONE } from "@/lib/site";
import { getTemplate } from "@/templates";
import { ActionButton } from "../../ActionButton";
import { PlanBadge, Pill } from "../../ui";

export const metadata = { title: "Chi tiết người dùng" };

const dateTime = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, dateStyle: "short", timeStyle: "short" });

export default async function AdminUserPage({ params }: PageProps<"/admin/nguoi-dung/[id]">) {
  const actor = await requirePermission("user:read");
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      permissions: true,
      canBypassPayment: true,
      freeWeddingQuota: true,
      blockedAt: true,
      createdAt: true,
      weddings: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          groomName: true,
          brideName: true,
          templateId: true,
          plan: true,
          hiddenAt: true,
          eventDate: true,
          _count: { select: { photos: true, rsvps: true, wishes: true } },
        },
      },
      orders: { orderBy: { createdAt: "desc" }, select: { id: true, code: true, amount: true, status: true, createdAt: true, note: true } },
    },
  });
  if (!user) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/nguoi-dung" className="text-sm font-semibold text-brand">
        ← Người dùng
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold">{user.name}</h1>
          <p className="text-stone-600">{user.email}</p>
          <p className="mt-1 text-xs text-stone-500">Tham gia {dateTime.format(user.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          {user.role === "ADMIN" && <Pill tone="amber">Admin</Pill>}
          {user.blockedAt && <Pill tone="red">Bị khóa từ {dateTime.format(user.blockedAt)}</Pill>}
          {hasPermission(actor, "user:manage") && user.role !== "ADMIN" &&
            (user.blockedAt ? (
              <ActionButton action={setUserBlocked.bind(null, user.id, false)}>Mở khóa</ActionButton>
            ) : (
              <ActionButton tone="danger" confirm={`Khóa tài khoản ${user.email}?`} action={setUserBlocked.bind(null, user.id, true)}>
                Khóa tài khoản
              </ActionButton>
            ))}
        </div>
      </div>

      {actor.role === "ADMIN" && (
        <StaffPermissionsForm
          userId={user.id}
          initialRole={user.role}
          initialPermissions={user.permissions}
          initialBypass={user.canBypassPayment}
          initialQuota={user.freeWeddingQuota}
        />
      )}

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Thiệp cưới ({user.weddings.length})</h2>
        <ul className="divide-y divide-stone-100 text-sm">
          {user.weddings.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <a href={`/thiep/${w.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                  {w.groomName} &amp; {w.brideName}
                </a>
                <p className="text-xs text-stone-500">
                  {getTemplate(w.templateId).name} · cưới {dateTime.format(w.eventDate)} · {w._count.photos} ảnh · {w._count.rsvps} RSVP ·{" "}
                  {w._count.wishes} lời chúc
                </p>
              </div>
              <div className="flex items-center gap-2">
                {w.hiddenAt && <Pill tone="red">Đã ẩn</Pill>}
                <PlanBadge plan={w.plan} />
                <Link href={`/admin/thiep?q=${encodeURIComponent(w.slug)}`} className="text-xs font-semibold text-brand">
                  Quản lý →
                </Link>
              </div>
            </li>
          ))}
          {user.weddings.length === 0 && <li className="py-4 text-stone-500">Chưa tạo thiệp nào</li>}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Đơn hàng ({user.orders.length})</h2>
        <ul className="divide-y divide-stone-100 text-sm">
          {user.orders.map((o) => (
            <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-mono">{o.code}</span>
              <span>{formatVnd(o.amount)}</span>
              <Pill tone={o.status === "PAID" ? "green" : o.status === "PENDING" ? "amber" : "stone"}>{o.status}</Pill>
              <span className="w-full text-xs text-stone-500">
                {dateTime.format(o.createdAt)}
                {o.note && ` · ${o.note}`}
              </span>
            </li>
          ))}
          {user.orders.length === 0 && <li className="py-4 text-stone-500">Chưa có đơn hàng</li>}
        </ul>
      </section>
    </div>
  );
}
