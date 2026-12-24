import { listGemOrders } from "@/game/server/gem-topup";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { PLANS, formatVnd } from "@/lib/plans";
import { TIME_ZONE } from "@/lib/site";
import { BarChart } from "../BarChart";
import { Card, FilterPills, PageHeader, Stat, strParam } from "../ui";

export const metadata = { title: "Doanh thu" };

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }); // YYYY-MM-DD giờ VN
const dayLabel = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" });

const RANGES = [
  ["", "12 tháng"],
  ["30", "30 ngày"],
] as const;

type Bucket = { key: string; label: string; wedding: number; studio: number; plan: number; letter: number; gems: number; orders: number; newWeddings: number; newUsers: number };

/**
 * Báo cáo doanh thu: tiền thực nhận (đơn PAID theo ngày trả) từ bốn nguồn: nâng gói thiệp, mở khóa ảnh Studio, gói dung lượng Studio, nạp Gems game.
 * 12 tháng (theo tháng) hoặc 30 ngày (theo ngày), giờ Việt Nam.
 */
export default async function RevenuePage({ searchParams }: PageProps<"/admin/revenue">) {
  await requirePermission("report:read");
  const ky = strParam((await searchParams).ky) === "30" ? "30" : "";
  const now = new Date();
  const todayKey = dayKey.format(now);

  // Các mốc (khóa ngày hoặc tháng) của kỳ, cũ → mới
  let keys: { key: string; label: string }[];
  let since: Date;
  if (ky === "30") {
    keys = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(now.getTime() - (29 - i) * 86_400_000);
      return { key: dayKey.format(d), label: dayLabel.format(d) };
    });
    since = new Date(`${keys[0].key}T00:00:00+07:00`);
  } else {
    const [y, m] = todayKey.split("-").map(Number);
    keys = Array.from({ length: 12 }, (_, i) => {
      const t = new Date(Date.UTC(y, m - 1 - (11 - i), 1));
      const k = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
      return { key: k, label: `${t.getUTCMonth() + 1}/${String(t.getUTCFullYear()).slice(2)}` };
    });
    since = new Date(`${keys[0].key}-01T00:00:00+07:00`);
  }
  const bucketOf = (d: Date) => (ky === "30" ? dayKey.format(d) : dayKey.format(d).slice(0, 7));

  const [weddingOrders, studioOrders, planOrders, letterOrders, gemOrders, weddingsMade, usersMade, paidWeddingsMade, owed, paidOut] = await Promise.all([
    db.order.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { amount: true, paidAt: true, plan: true, bankRef: true, code: true } }),
    db.studioOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { amount: true, paidAt: true, bankRef: true } }),
    db.studioPlanOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { amount: true, paidAt: true, bankRef: true } }),
    db.letterOrder.findMany({ where: { status: "PAID", paidAt: { gte: since } }, select: { amount: true, paidAt: true, bankRef: true } }),
    listGemOrders({ limit: 100_000 }),
    db.wedding.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    db.user.findMany({ where: { createdAt: { gte: since }, role: "USER" }, select: { createdAt: true } }),
    db.wedding.count({ where: { createdAt: { gte: since }, plan: { not: "FREE" } } }),
    db.studioOrder.aggregate({ where: { status: "PAID", payoutAt: null }, _sum: { amount: true } }),
    db.studioOrder.aggregate({ where: { status: "PAID", payoutAt: { gte: since } }, _sum: { amount: true } }),
  ]);
  const gems = gemOrders.filter((o) => o.status === "PAID" && o.paidAt && new Date(o.paidAt) >= since);

  const buckets = new Map<string, Bucket>(keys.map((k) => [k.key, { ...k, wedding: 0, studio: 0, plan: 0, letter: 0, gems: 0, orders: 0, newWeddings: 0, newUsers: 0 }]));
  const add = (d: Date | null | undefined, f: (b: Bucket) => void) => {
    const b = d && buckets.get(bucketOf(d));
    if (b) f(b);
  };
  for (const o of weddingOrders) add(o.paidAt, (b) => ((b.wedding += o.amount), b.orders++));
  for (const o of studioOrders) add(o.paidAt, (b) => ((b.studio += o.amount), b.orders++));
  for (const o of planOrders) add(o.paidAt, (b) => ((b.plan += o.amount), b.orders++));
  for (const o of letterOrders) add(o.paidAt, (b) => ((b.letter += o.amount), b.orders++));
  for (const o of gems) add(new Date(o.paidAt!), (b) => ((b.gems += o.amount), b.orders++));
  for (const w of weddingsMade) add(w.createdAt, (b) => b.newWeddings++);
  for (const u of usersMade) add(u.createdAt, (b) => b.newUsers++);
  const rows = [...buckets.values()];

  const sum = (f: (b: Bucket) => number) => rows.reduce((s, b) => s + f(b), 0);
  const tWedding = sum((b) => b.wedding);
  const tStudio = sum((b) => b.studio);
  const tPlan = sum((b) => b.plan);
  const tLetter = sum((b) => b.letter);
  const tGems = sum((b) => b.gems);
  const total = tWedding + tStudio + tPlan + tLetter + tGems;

  // Theo gói (đơn thiệp) và theo cách ghi nhận
  const byPlan = new Map<string, { count: number; amount: number }>();
  for (const o of weddingOrders) {
    const r = byPlan.get(o.plan) ?? { count: 0, amount: 0 };
    r.count++;
    r.amount += o.amount;
    byPlan.set(o.plan, r);
  }
  const all = [...weddingOrders, ...studioOrders, ...planOrders, ...letterOrders];
  const auto = all.filter((o) => o.bankRef).reduce((s, o) => s + o.amount, 0);
  const manualUpgrade = weddingOrders.filter((o) => o.code.startsWith("AD")).reduce((s, o) => s + o.amount, 0);
  const confirmed = all.reduce((s, o) => s + o.amount, 0) - auto - manualUpgrade;
  const conversion = weddingsMade.length ? Math.round((paidWeddingsMade / weddingsMade.length) * 1000) / 10 : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Doanh thu" sub="Tiền thực nhận theo ngày thanh toán, giờ Việt Nam.">
        <FilterPills options={RANGES} active={ky} href={(v) => (v ? `/admin/revenue?ky=${v}` : "/admin/revenue")} />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Tổng tiền về" value={formatVnd(total)} sub={`${sum((b) => b.orders)} đơn đã thanh toán`} />
        <Stat label="Nâng gói thiệp" value={formatVnd(tWedding)} sub={`${weddingOrders.length} đơn · ${conversion}% thiệp mới trả phí`} />
        <Stat
          label="Ảnh gốc Studio"
          value={formatVnd(tStudio)}
          sub={
            owed._sum.amount
              ? `Còn phải trả thợ ${formatVnd(owed._sum.amount)} · đã trả ${formatVnd(paidOut._sum.amount ?? 0)}`
              : `Đã trả thợ ${formatVnd(paidOut._sum.amount ?? 0)}`
          }
          alert={!!owed._sum.amount}
          href={owed._sum.amount ? "/admin/orders?ds=tra-tho" : undefined}
        />
        <Stat label="Gói Studio" value={formatVnd(tPlan)} sub={`${planOrders.length} đơn`} href="/admin/orders?ds=goi-studio&loc=da-tra" />
        <Stat label="Thư tay" value={formatVnd(tLetter)} sub={`${letterOrders.length} đơn`} href="/admin/orders?ds=thu-tay&loc=da-tra" />
        <Stat label="Nạp Gems (game)" value={formatVnd(tGems)} sub={`${gems.length} đơn`} />
      </div>

      <Card title={ky === "30" ? "Tiền về theo ngày" : "Tiền về theo tháng"}>
        <BarChart
          caption="Tổng tiền về theo kỳ"
          series={rows.map((b) => ({ key: b.key, label: b.label, value: b.wedding + b.studio + b.plan + b.letter + b.gems }))}
          format={formatVnd}
          height="h-56"
          labelEvery={ky === "30" ? 3 : 1}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Đơn thiệp theo gói">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2">Gói</th>
                <th className="py-2 text-right">Số đơn</th>
                <th className="py-2 text-right">Tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {[...byPlan.entries()].map(([plan, r]) => (
                <tr key={plan}>
                  <td className="py-2">{PLANS[plan as keyof typeof PLANS]?.label ?? plan}</td>
                  <td className="py-2 text-right tabular-nums">{r.count}</td>
                  <td className="py-2 text-right tabular-nums">{formatVnd(r.amount)}</td>
                </tr>
              ))}
              {byPlan.size === 0 && (
                <tr>
                  <td colSpan={3} className="py-4 text-center text-stone-500">
                    Chưa có đơn trong kỳ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card title="Cách ghi nhận (thiệp + Studio)">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt>Tự động qua SePay</dt>
              <dd className="tabular-nums">{formatVnd(auto)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Admin xác nhận tay theo sao kê</dt>
              <dd className="tabular-nums">{formatVnd(confirmed)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Admin nâng gói thủ công (chuyển ngoài hệ thống)</dt>
              <dd className="tabular-nums">{formatVnd(manualUpgrade)}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="Chi tiết theo kỳ">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2">{ky === "30" ? "Ngày" : "Tháng"}</th>
                <th className="py-2 text-right">Thiệp</th>
                <th className="py-2 text-right">Ảnh Studio</th>
                <th className="py-2 text-right">Gói Studio</th>
                <th className="py-2 text-right">Gems</th>
                <th className="py-2 text-right">Tổng</th>
                <th className="py-2 text-right">Đơn</th>
                <th className="py-2 text-right">Thiệp mới</th>
                <th className="py-2 text-right">Người dùng mới</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {[...rows].reverse().map((b) => (
                <tr key={b.key}>
                  <td className="py-2">{b.label}</td>
                  <td className="py-2 text-right">{formatVnd(b.wedding)}</td>
                  <td className="py-2 text-right">{formatVnd(b.studio)}</td>
                  <td className="py-2 text-right">{formatVnd(b.plan)}</td>
                  <td className="py-2 text-right">{formatVnd(b.gems)}</td>
                  <td className="py-2 text-right font-semibold">{formatVnd(b.wedding + b.studio + b.plan + b.gems)}</td>
                  <td className="py-2 text-right">{b.orders}</td>
                  <td className="py-2 text-right">{b.newWeddings}</td>
                  <td className="py-2 text-right">{b.newUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
