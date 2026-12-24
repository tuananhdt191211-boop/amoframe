import { splitAdSource } from "@/lib/ad-source";
import { dayRange, statsFor } from "@/lib/analytics";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { siteUrl } from "@/lib/site";
import { BarChart } from "../BarChart";
import { Card, FilterPills, PageHeader, Stat, strParam } from "../ui";

export const metadata = { title: "Truy cập" };

const RANGES = [
  ["7", "7 ngày"],
  ["", "30 ngày"],
  ["90", "90 ngày"],
] as const;

/** Tên dễ đọc của nhóm trang (src/lib/analytics.ts pathGroup) */
const PAGE_LABEL: Record<string, string> = {
  "/": "Trang chủ",
  "/home": "Trang chủ cá nhân",
  "/about": "Giới thiệu & bảng giá",
  "/templates": "Thư viện mẫu thiệp",
  "/templates/*": "Xem một mẫu thiệp",
  "/invite/*": "Thiệp khách mở",
  "/dashboard": "Khu quản lý",
  "/signup": "Đăng ký",
  "/login": "Đăng nhập",
  "/moments": "Khoảnh khắc cưới",
  "/explore": "Khám phá Studio",
  "/studio/*": "Trang / album Studio",
  "/photobook": "Photobook cặp đôi",
  "/photobook/*": "Làm photobook",
  "/book/*": "Photobook người nhận mở",
  "/vendors": "Danh bạ dịch vụ cưới",
  "/vendors/*": "Một dịch vụ cưới",
  "/blog": "Blog",
  "/blog/*": "Bài blog",
  "/community": "Cộng đồng",
  "/community/*": "Bài Cộng đồng",
  "/slideshow/*": "Slideshow tiệc cưới",
  "/contract/*": "Hợp đồng khách ký",
  "/preview": "Xem trước trong form",
};

const fmtDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const n = (v: number) => v.toLocaleString("vi-VN");

/**
 * Thống kê truy cập tự lưu (không cookie): người xem, lượt xem, trang được xem nhiều và phễu
 * người xem → xem mẫu → đăng ký → tạo thiệp → trả tiền. Người xem đếm theo từng ngày (một người quay lại
 * ngày khác được tính thêm một lần), nên tổng của kỳ là "lượt người xem theo ngày".
 */
export default async function AnalyticsPage({ searchParams }: PageProps<"/admin/analytics">) {
  await requirePermission("report:read");
  const ky = strParam((await searchParams).ky);
  const len = ky === "7" ? 7 : ky === "90" ? 90 : 30;
  const days = dayRange(len);
  const since = new Date(`${days[0]}T00:00:00+07:00`);

  const bought = { status: "PAID", paidAt: { gte: since } } as const;
  const [stats, users, weddings, paid, adUsers, adOrders, adLetterOrders, adPlanOrders] = await Promise.all([
    statsFor(days),
    db.user.count({ where: { createdAt: { gte: since }, role: "USER" } }),
    db.wedding.count({ where: { createdAt: { gte: since } } }),
    db.order.count({ where: { status: "PAID", paidAt: { gte: since } } }),
    db.user.findMany({ where: { createdAt: { gte: since }, adSource: { not: null } }, select: { adSource: true, _count: { select: { weddings: true } } } }),
    db.order.findMany({ where: { ...bought, user: { adSource: { not: null } } }, select: { amount: true, userId: true, user: { select: { adSource: true } } } }),
    db.letterOrder.findMany({ where: { ...bought, user: { adSource: { not: null } } }, select: { amount: true, userId: true, user: { select: { adSource: true } } } }),
    db.studioPlanOrder.findMany({
      where: { ...bought, profile: { user: { adSource: { not: null } } } },
      select: { amount: true, profile: { select: { userId: true, user: { select: { adSource: true } } } } },
    }),
  ]);
  const total = (key: string) => [...(stats.get(key)?.values() ?? [])].reduce((a, b) => a + b, 0);
  const uv = total("uv");
  const pv = total("pv");
  const tpl = total("p:/templates") + total("p:/templates/*");
  const invites = total("p:/invite/*");

  const pages = [...stats.keys()]
    .filter((k) => k.startsWith("p:"))
    .map((k) => ({ key: k.slice(2), views: total(k) }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 15);
  const maxViews = Math.max(1, ...pages.map((p) => p.views));

  // Mỗi nguồn quảng cáo: lượt bấm, người đăng ký và người trả tiền trong kỳ
  const ads = new Map<string, { clicks: number; signups: number; made: number; buyers: Set<string>; revenue: number }>();
  const ad = (label: string) => {
    if (!ads.has(label)) ads.set(label, { clicks: 0, signups: 0, made: 0, buyers: new Set(), revenue: 0 });
    return ads.get(label)!;
  };
  for (const k of stats.keys()) if (k.startsWith("ad:")) ad(k.slice(3)).clicks = total(k);
  for (const u of adUsers) {
    const row = ad(u.adSource!);
    row.signups++;
    if (u._count.weddings) row.made++;
  }
  const buy = (label: string, userId: string, amount: number) => {
    const row = ad(label);
    row.buyers.add(userId);
    row.revenue += amount;
  };
  for (const o of [...adOrders, ...adLetterOrders]) buy(o.user.adSource!, o.userId, o.amount);
  for (const o of adPlanOrders) buy(o.profile.user.adSource!, o.profile.userId, o.amount);
  const adRows = [...ads].sort(([, a], [, b]) => b.revenue - a.revenue || b.signups - a.signups || b.clicks - a.clicks);

  const funnel = [
    { label: "Người xem (theo ngày)", value: uv },
    { label: "Lượt xem mẫu thiệp", value: tpl },
    { label: "Tài khoản mới", value: users },
    { label: "Thiệp mới tạo", value: weddings },
    { label: "Đơn nâng gói đã trả", value: paid },
  ];
  const funnelMax = Math.max(1, ...funnel.map((f) => f.value));
  const labelEvery = len <= 7 ? 1 : len <= 30 ? 5 : 15;

  return (
    <div className="space-y-6">
      <PageHeader title="Truy cập" sub="Đếm trên chính máy chủ, không dùng dịch vụ theo dõi ngoài, không lưu IP. Bot và trang admin không được tính.">
        <FilterPills options={RANGES} active={ky === "7" || ky === "90" ? ky : ""} href={(v) => (v ? `/admin/analytics?ky=${v}` : "/admin/analytics")} />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Người xem" value={n(uv)} sub={`trung bình ${n(Math.round(uv / len))} mỗi ngày`} />
        <Stat label="Lượt xem trang" value={n(pv)} sub={uv ? `${(pv / uv).toFixed(1)} trang mỗi người` : "chưa có số liệu"} />
        <Stat label="Lượt mở thiệp" value={n(invites)} sub="khách mở link thiệp cưới" />
        <Stat label="Tài khoản mới" value={n(users)} sub={`${n(weddings)} thiệp mới · ${n(paid)} đơn trả tiền`} />
      </div>

      <Card title="Người xem theo ngày">
        <BarChart caption="Người xem mỗi ngày" series={days.map((d) => ({ key: d, label: fmtDay(d), value: stats.get("uv")?.get(d) ?? 0 }))} height="h-52" labelEvery={labelEvery} />
      </Card>

      <Card title="Khách đến từ quảng cáo">
        {adRows.length === 0 ? (
          <p className="text-sm text-stone-500">Chưa có ai mở trang từ link quảng cáo trong kỳ này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-2">Nguồn</th>
                  <th className="py-2 text-right">Lượt bấm</th>
                  <th className="py-2 text-right">Đăng ký</th>
                  <th className="py-2 text-right">Đã tạo thiệp</th>
                  <th className="py-2 text-right">Người mua</th>
                  <th className="py-2 text-right">Doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {adRows.map(([label, r]) => {
                  const { source, campaign } = splitAdSource(label);
                  return (
                    <tr key={label}>
                      <td className="py-2 pr-3">
                        <span className="font-medium text-stone-800">{source}</span>
                        <span className="block text-xs text-stone-500">{campaign ?? "không ghi tên chiến dịch"}</span>
                      </td>
                      <td className="py-2 text-right tabular-nums">{n(r.clicks)}</td>
                      <td className="py-2 text-right tabular-nums">{n(r.signups)}</td>
                      <td className="py-2 text-right tabular-nums">{n(r.made)}</td>
                      <td className="py-2 text-right tabular-nums">{n(r.buyers.size)}</td>
                      <td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums">{formatVnd(r.revenue)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 space-y-1 text-xs text-stone-500">
          <p>Dán link dạng này vào quảng cáo, đổi nguồn và tên chiến dịch cho từng mẫu quảng cáo:</p>
          <p className="select-all break-all rounded-lg bg-stone-50 px-3 py-2 font-mono text-stone-700">{siteUrl()}/?utm_source=facebook&amp;utm_campaign=tet-2027</p>
          <p>
            Tính cho người tạo tài khoản mới trong 30 ngày kể từ lần bấm cuối, trên cùng trình duyệt. Link Facebook không gắn thẻ vẫn hiện là
            &quot;facebook&quot;, kể cả bài đăng thường.
          </p>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Từ người xem tới đơn trả tiền">
          <ol className="space-y-3">
            {funnel.map((f, i) => {
              const prev = i ? funnel[i - 1].value : 0;
              return (
                <li key={f.label}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-stone-700">{f.label}</span>
                    <span className="whitespace-nowrap font-semibold tabular-nums">
                      {n(f.value)}
                      {i > 0 && prev > 0 && <span className="ml-2 text-xs font-normal text-stone-500">{Math.round((f.value / prev) * 1000) / 10}% bước trước</span>}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-stone-100">
                    <div className="h-2 rounded-full bg-brand" style={{ width: f.value ? `max(${(f.value / funnelMax) * 100}%, 4px)` : 0 }} />
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-4 text-xs text-stone-500">Hai bước đầu đếm lượt, ba bước sau đếm từ dữ liệu tài khoản, thiệp và đơn hàng trong cùng kỳ.</p>
        </Card>

        <Card title="Trang được xem nhiều">
          {pages.length === 0 ? (
            <p className="text-sm text-stone-500">Chưa có lượt xem nào trong kỳ này.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-2">Trang</th>
                  <th className="py-2 text-right">Lượt xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {pages.map((p) => (
                  <tr key={p.key}>
                    <td className="py-2 pr-3">
                      <span className="block text-stone-800">{PAGE_LABEL[p.key] ?? p.key}</span>
                      <span className="mt-1 block h-1 rounded-full bg-rose-100">
                        <span className="block h-1 rounded-full bg-brand" style={{ width: `${(p.views / maxViews) * 100}%` }} />
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{n(p.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
