import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { QUEUES, type QueueKey, queueCounts, totalQueued } from "@/lib/admin-queues";
import { requirePanelUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { formatVnd } from "@/lib/plans";
import { TIME_ZONE } from "@/lib/site";
import { getTemplate } from "@/templates";
import { BarChart } from "./BarChart";
import { Card, Empty, PageHeader, PlanBadge, Stat, dateTimeFmt } from "./ui";

export const metadata = { title: "Tổng quan" };

const DAYS = 14;
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }); // YYYY-MM-DD theo giờ VN
const dayLabel = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" });

/** Chuỗi DAYS ngày gần nhất (giờ VN), cộng dồn `value` của các mốc thời gian vào đúng ngày */
function daily(now: Date, items: { at: Date | null; value?: number }[]) {
  const sums = new Map<string, number>();
  for (const it of items) if (it.at) sums.set(dayKey.format(it.at), (sums.get(dayKey.format(it.at)) ?? 0) + (it.value ?? 1));
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(now.getTime() - (DAYS - 1 - i) * 86_400_000);
    return { key: dayKey.format(d), label: dayLabel.format(d), value: sums.get(dayKey.format(d)) ?? 0 };
  });
}

/**
 * Trang đầu tiên của khu quản trị. Mọi người vào được khu quản trị đều xem được;
 * mỗi khối chỉ hiện khi người xem có quyền tương ứng (nhân viên kiểm duyệt không thấy doanh thu…).
 */
export default async function AdminDashboard() {
  const user = await requirePanelUser();
  const can = {
    users: hasPermission(user, "user:read"),
    weddings: hasPermission(user, "wedding:read"),
    money: hasPermission(user, "report:read"),
    orders: hasPermission(user, "order:read"),
    studio: hasPermission(user, "studio:read"),
  };
  const now = new Date();
  const since = new Date(now.getTime() - DAYS * 86_400_000);
  const week = new Date(now.getTime() - 7 * 86_400_000);
  const monthStart = new Date(`${dayKey.format(now).slice(0, 7)}-01T00:00:00+07:00`);
  const none = Promise.resolve(null);

  const [counts, users, newUsers, weddings, paidWeddings, newWeddings, recent, monthWedding, monthStudio, monthPlan, monthLetter, paidSeries, studioSeries, planSeries, letterSeries, payments, studios] =
    await Promise.all([
      queueCounts(user),
      can.users ? db.user.count({ where: { role: "USER" } }) : none,
      can.users ? db.user.count({ where: { role: "USER", createdAt: { gte: week } } }) : none,
      can.weddings ? db.wedding.count() : none,
      can.weddings ? db.wedding.count({ where: { plan: { not: "FREE" } } }) : none,
      can.weddings ? db.wedding.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }) : none,
      can.weddings
        ? db.wedding.findMany({
            orderBy: { createdAt: "desc" },
            take: 8,
            select: { id: true, slug: true, groomName: true, brideName: true, templateId: true, plan: true, createdAt: true, owner: { select: { id: true, email: true } } },
          })
        : none,
      can.money ? db.order.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true } }) : none,
      can.money ? db.studioOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true } }) : none,
      can.money ? db.studioPlanOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true } }) : none,
      can.money ? db.letterOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true } }) : none,
      can.money ? db.order.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { paidAt: true, amount: true } }) : none,
      can.money ? db.studioOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { paidAt: true, amount: true } }) : none,
      can.money ? db.studioPlanOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { paidAt: true, amount: true } }) : none,
      can.money ? db.letterOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { paidAt: true, amount: true } }) : none,
      can.orders
        ? db.order.findMany({
            where: { status: "PAID" },
            orderBy: { paidAt: "desc" },
            take: 6,
            select: { id: true, amount: true, paidAt: true, note: true, wedding: { select: { groomName: true, brideName: true } } },
          })
        : none,
      can.studio
        ? Promise.all([db.creatorProfile.count({ where: { role: { not: "CLIENT" } } }), db.creatorProfile.count({ where: { createdAt: { gte: week } } })])
        : none,
    ]);

  const queued = totalQueued(counts);
  const revenueSeries =
    paidSeries && studioSeries && planSeries && letterSeries
      ? daily(now, [...paidSeries, ...studioSeries, ...planSeries, ...letterSeries].map((o) => ({ at: o.paidAt, value: o.amount })))
      : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan" sub={`Xin chào ${user.name || user.email}.`} />

      {Object.keys(counts).length > 0 && (
        <Link href="/admin/inbox" className={`block rounded-2xl p-4 shadow-sm transition hover:shadow-md ${queued ? "bg-rose-50" : "bg-white"}`}>
          <p className={`font-semibold ${queued ? "text-rose-700" : "text-stone-700"}`}>{queued ? `${queued} việc cần xử lý →` : "✓ Không có việc nào đang chờ"}</p>
          {queued > 0 && (
            <p className="mt-1 text-sm text-stone-600">
              {(Object.keys(counts) as QueueKey[])
                .filter((k) => counts[k])
                .map((k) => `${QUEUES[k].label}: ${counts[k]}`)
                .join(" · ")}
            </p>
          )}
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {users !== null && <Stat label="Người dùng" value={users.toLocaleString("vi-VN")} sub={`+${newUsers} trong 7 ngày`} href="/admin/users" />}
        {weddings !== null && (
          <Stat
            label="Thiệp cưới"
            value={weddings.toLocaleString("vi-VN")}
            sub={`${paidWeddings} trả phí (${weddings ? Math.round(((paidWeddings ?? 0) / weddings) * 100) : 0}%)`}
            href="/admin/invitations"
          />
        )}
        {monthWedding && monthStudio && monthPlan && monthLetter && (
          <Stat
            label="Doanh thu tháng này"
            value={formatVnd((monthWedding._sum.amount ?? 0) + (monthStudio._sum.amount ?? 0) + (monthPlan._sum.amount ?? 0) + (monthLetter._sum.amount ?? 0))}
            sub={`Thiệp ${formatVnd(monthWedding._sum.amount ?? 0)} · Ảnh Studio ${formatVnd(monthStudio._sum.amount ?? 0)} · Gói Studio ${formatVnd(monthPlan._sum.amount ?? 0)} · Thư tay ${formatVnd(monthLetter._sum.amount ?? 0)}`}
            href="/admin/revenue"
          />
        )}
        {studios && <Stat label="Creator Studio" value={studios[0].toLocaleString("vi-VN")} sub={`+${studios[1]} hồ sơ trong 7 ngày`} href="/admin/studio" />}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {newWeddings && (
          <Card title={`Thiệp mới tạo · ${DAYS} ngày`} action={<span className="text-sm text-stone-500">Tổng {newWeddings.length}</span>}>
            <BarChart caption="Số thiệp mới tạo theo ngày" series={daily(now, newWeddings.map((w) => ({ at: w.createdAt })))} />
          </Card>
        )}
        {revenueSeries && (
          <Card
            title={`Tiền về · ${DAYS} ngày`}
            action={
              <Link href="/admin/revenue" className="text-xs font-semibold text-brand hover:underline">
                Báo cáo <Icon name="arrowRight" />
              </Link>
            }
          >
            <BarChart caption="Tiền thanh toán theo ngày (thiệp + ảnh Studio + gói Studio)" series={revenueSeries} format={formatVnd} />
          </Card>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
        {recent && (
          <Card
            title="Thiệp mới nhất"
            action={
              <Link href="/admin/invitations" className="text-xs font-semibold text-brand hover:underline">
                Tất cả <Icon name="arrowRight" />
              </Link>
            }
          >
            <ul className="divide-y divide-stone-100 text-sm">
              {recent.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <a href={`/invite/${w.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                      {w.groomName} &amp; {w.brideName}
                    </a>
                    <p className="truncate text-xs text-stone-500">
                      {w.owner.email} · {getTemplate(w.templateId).name} · {dateTimeFmt.format(w.createdAt)}
                    </p>
                  </div>
                  <PlanBadge plan={w.plan} />
                </li>
              ))}
              {recent.length === 0 && <Empty>Chưa có thiệp nào</Empty>}
            </ul>
          </Card>
        )}
        {payments && (
          <Card
            title="Thanh toán gần đây"
            action={
              <Link href="/admin/orders?loc=da-tra" className="text-xs font-semibold text-brand hover:underline">
                Tất cả đơn <Icon name="arrowRight" />
              </Link>
            }
          >
            <ul className="divide-y divide-stone-100 text-sm">
              {payments.map((o) => (
                <li key={o.id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">
                      {o.wedding.groomName} &amp; {o.wedding.brideName}
                    </span>
                    <span className="tabular-nums">{formatVnd(o.amount)}</span>
                  </div>
                  <p className="truncate text-xs text-stone-500">
                    {o.paidAt && dateTimeFmt.format(o.paidAt)}
                    {o.note && ` · ${o.note}`}
                  </p>
                </li>
              ))}
              {payments.length === 0 && <Empty>Chưa có thanh toán</Empty>}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
