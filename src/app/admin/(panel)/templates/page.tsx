import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { PAID_PLANS } from "@/lib/plans";
import { CATEGORY_LABEL, OPENING_LABEL, TEMPLATES, categoryOf, type Category } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";
import { Card, Empty, FilterPills, PageHeader, Pill, Stat, strParam } from "../ui";

export const metadata = { title: "Mẫu thiệp" };

/** Khoảng thời gian: số ngày tính từ hôm nay ("" = từ trước tới nay) */
const PERIODS = [
  ["", "Từ trước tới nay"],
  ["30", "30 ngày"],
  ["90", "90 ngày"],
  ["365", "12 tháng"],
] as const;

const pct = (n: number, total: number) => {
  if (!total) return "0%";
  const v = (n / total) * 100;
  return `${v.toLocaleString("vi-VN", { maximumFractionDigits: v < 10 ? 1 : 0 })}%`;
};

/**
 * Mẫu thiệp được chọn nhiều nhất: đếm thiệp theo `Wedding.templateId` (mẫu đang dùng; đổi mẫu thì tính cho mẫu mới).
 * Mặc định bỏ thiệp của nhân viên/admin (thiệp thử) để số liệu là của khách thật; `?nv=1` tính cả.
 * `?xep=tim` xếp theo lượt tim khách thả ở thư viện mẫu (TemplateLike, không cần đăng nhập, theo ngày thả tim).
 */
export default async function AdminTemplatesPage({ searchParams }: PageProps<"/admin/templates">) {
  await requirePermission("wedding:read");
  const sp = await searchParams;
  const ky = strParam(sp.ky);
  const days = PERIODS.some(([v]) => v === ky) && ky ? Number(ky) : 0;
  const nhom = strParam(sp.nhom) as Category | "";
  const withStaff = strParam(sp.nv) === "1";
  const byLikes = strParam(sp.xep) === "tim";

  const now = new Date();
  const since = days ? new Date(now.getTime() - days * 86_400_000) : null;
  const base: Prisma.WeddingWhereInput = {
    ...(!withStaff && { owner: { role: "USER" } }),
  };
  const inPeriod: Prisma.WeddingWhereInput = { ...base, ...(since && { createdAt: { gte: since } }) };

  const [byTemplate, paidByTemplate, allTime, likeRows] = await Promise.all([
    db.wedding.groupBy({ by: ["templateId"], where: inPeriod, _count: { _all: true } }),
    db.wedding.groupBy({ by: ["templateId"], where: { ...inPeriod, plan: { in: [...PAID_PLANS] } }, _count: { _all: true } }),
    since ? db.wedding.groupBy({ by: ["templateId"], where: base, _count: { _all: true } }) : null,
    db.templateLike.groupBy({ by: ["templateId"], where: since ? { createdAt: { gte: since } } : {}, _count: { _all: true } }),
  ]);
  const likes = new Map(likeRows.map((r) => [r.templateId, r._count._all]));
  const likeTotal = likeRows.reduce((a, r) => a + r._count._all, 0);

  const count = new Map(byTemplate.map((r) => [r.templateId, r._count._all]));
  const paid = new Map(paidByTemplate.map((r) => [r.templateId, r._count._all]));
  const ever = new Map((allTime ?? byTemplate).map((r) => [r.templateId, r._count._all]));
  const total = byTemplate.reduce((a, r) => a + r._count._all, 0);
  const paidTotal = paidByTemplate.reduce((a, r) => a + r._count._all, 0);

  // Theo nhóm phong cách (cả kỳ, không lọc theo nhóm đang chọn)
  const byCategory = new Map<Category, number>();
  for (const t of TEMPLATES) byCategory.set(categoryOf(t), (byCategory.get(categoryOf(t)) ?? 0) + (count.get(t.id) ?? 0));
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const catMax = Math.max(1, ...categories.map(([, n]) => n));

  const list = TEMPLATES.filter((t) => !nhom || categoryOf(t) === nhom)
    .map((t) => ({ t, n: count.get(t.id) ?? 0, paid: paid.get(t.id) ?? 0, ever: ever.get(t.id) ?? 0, hearts: likes.get(t.id) ?? 0 }))
    .map((r) => ({ ...r, metric: byLikes ? r.hearts : r.n }))
    .sort((a, b) => b.metric - a.metric || (byLikes ? b.n - a.n : b.hearts - a.hearts) || b.ever - a.ever || a.t.name.localeCompare(b.t.name, "vi"));
  const used = list.filter((r) => r.metric > 0);
  const unused = list.filter((r) => r.metric === 0);
  const max = Math.max(1, ...used.map((r) => r.metric));
  const metricTotal = byLikes ? likeTotal : total;
  const usedTemplates = TEMPLATES.filter((t) => (count.get(t.id) ?? 0) > 0).length;
  const premiumShare = TEMPLATES.filter((t) => t.premium).reduce((a, t) => a + (count.get(t.id) ?? 0), 0);
  // id còn trong DB nhưng đã không còn trong code (không nên có, vì id mẫu không bao giờ đổi)
  const orphan = byTemplate.filter((r) => !TEMPLATES.some((t) => t.id === r.templateId));

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ky, nhom, nv: withStaff ? "1" : "", xep: byLikes ? "tim" : "", ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return `/admin/templates${s ? `?${s}` : ""}`;
  };
  const periodLabel = PERIODS.find(([v]) => v === (days ? String(days) : ""))?.[1] ?? "";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mẫu thiệp"
        sub={`Mẫu nào được khách chọn nhiều nhất, tính theo số thiệp đang dùng mẫu (${periodLabel.toLowerCase()}, theo ngày tạo thiệp).`}
      />

      <div className="flex flex-wrap items-center gap-3">
        <FilterPills options={PERIODS} active={days ? String(days) : ""} href={(v) => href({ ky: v })} />
        <Link
          href={href({ nv: withStaff ? "" : "1" })}
          className={`rounded-full px-3 py-1 text-sm ${withStaff ? "bg-stone-900 text-white" : "bg-white text-stone-600 hover:text-stone-900"}`}
        >
          {withStaff ? "Đang tính cả thiệp của nhân viên" : "Tính cả thiệp của nhân viên"}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Thiệp đã tạo" value={total.toLocaleString("vi-VN")} sub={withStaff ? "gồm cả thiệp của nhân viên" : "không tính thiệp của nhân viên"} />
        <Stat label="Mẫu đã có người chọn" value={`${usedTemplates} / ${TEMPLATES.length}`} sub={`${TEMPLATES.length - usedTemplates} mẫu chưa ai chọn`} />
        <Stat label="Chọn mẫu Premium" value={pct(premiumShare, total)} sub={`${premiumShare.toLocaleString("vi-VN")} thiệp`} />
        <Stat label="Thiệp đã nâng cấp" value={pct(paidTotal, total)} sub={`${paidTotal.toLocaleString("vi-VN")} thiệp Premium / VIP`} />
        <Stat
          label="Lượt tim ở thư viện mẫu"
          value={likeTotal.toLocaleString("vi-VN")}
          sub={`${likeRows.length} mẫu được thả tim`}
          href={href({ xep: byLikes ? "" : "tim" })}
        />
      </div>

      <Card title="Theo phong cách">
        {total === 0 ? (
          <Empty>Chưa có thiệp nào trong khoảng này</Empty>
        ) : (
          <ul className="space-y-2">
            {categories.map(([c, n]) => (
              <li key={c}>
                <Link href={href({ nhom: nhom === c ? "" : c })} className="group grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                  <span className={`truncate ${nhom === c ? "font-semibold text-stone-900" : "text-stone-600 group-hover:text-stone-900"}`}>{CATEGORY_LABEL[c]}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                    <span className={`block h-full rounded-full ${nhom === c ? "bg-stone-900" : "bg-brand"}`} style={{ width: `${(n / catMax) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-stone-600">
                    {n.toLocaleString("vi-VN")} <span className="text-xs text-stone-400">{pct(n, total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title={nhom ? `Xếp hạng mẫu · ${CATEGORY_LABEL[nhom]}` : "Xếp hạng mẫu"}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <FilterPills
              options={[
                ["", "Theo số thiệp"],
                ["tim", "Theo lượt tim"],
              ]}
              active={byLikes ? "tim" : ""}
              href={(v) => href({ xep: v })}
            />
            {nhom && (
              <Link href={href({ nhom: "" })} className="text-sm text-brand hover:underline">
                Bỏ lọc phong cách <Icon name="close" />
              </Link>
            )}
          </div>
        }
      >
        {used.length === 0 ? (
          <Empty>{byLikes ? "Chưa có mẫu nào được thả tim trong khoảng này" : "Chưa có mẫu nào được chọn trong khoảng này"}</Empty>
        ) : (
          <ol className="divide-y divide-stone-100">
            {used.map(({ t, n, paid: p, ever: e, hearts, metric }, i) => (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <span className={`w-7 shrink-0 text-center text-sm font-bold tabular-nums ${i < 3 ? "text-brand" : "text-stone-400"}`}>{i + 1}</span>
                <Link href={`/templates/${t.id}`} target="_blank" className="block w-12 shrink-0 overflow-hidden rounded-lg shadow-sm" title="Xem mẫu">
                  <TemplateCover template={t} />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold">{t.name}</span>
                    {t.premium ? <Pill tone="amber">Premium</Pill> : <Pill tone="stone">Miễn phí</Pill>}
                    {t.photoOpening && <Pill tone="green">Mở bằng ảnh thật</Pill>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-stone-500">
                    {CATEGORY_LABEL[categoryOf(t)]} · {OPENING_LABEL[t.opening]} · <span className="font-mono">{t.id}</span>
                  </p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                    <div className={`h-full rounded-full ${byLikes ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${(metric / max) * 100}%` }} />
                  </div>
                </div>
                <div className="w-20 shrink-0 text-right sm:w-28">
                  {byLikes ? (
                    <>
                      <p className="text-lg font-bold tabular-nums text-rose-600"><Icon name="heart" className="fill-current" /> {hearts.toLocaleString("vi-VN")}</p>
                      <p className="text-xs text-stone-500">{pct(hearts, metricTotal)}</p>
                      <Link href={`/admin/invitations?mau=${t.id}`} className="text-xs text-stone-500 hover:underline" title="Xem các thiệp dùng mẫu này">
                        {n.toLocaleString("vi-VN")} thiệp
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link href={`/admin/invitations?mau=${t.id}`} className="text-lg font-bold tabular-nums hover:underline" title="Xem các thiệp dùng mẫu này">
                        {n.toLocaleString("vi-VN")}
                      </Link>
                      <p className="text-xs text-stone-500">{pct(n, total)}</p>
                      <p className="text-xs text-stone-500">{p.toLocaleString("vi-VN")} nâng cấp</p>
                      {hearts > 0 && <p className="text-xs text-rose-600"><Icon name="heart" className="fill-current" /> {hearts.toLocaleString("vi-VN")}</p>}
                      {since && <p className="text-xs text-stone-400">tổng {e.toLocaleString("vi-VN")}</p>}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {unused.length > 0 && (
        <Card title={`${byLikes ? "Chưa có tim" : "Chưa ai chọn"} (${unused.length})`}>
          <p className="mb-3 text-sm text-stone-500">
            {byLikes
              ? "Các mẫu chưa được thả tim trong khoảng này."
              : "Các mẫu chưa có thiệp nào trong khoảng này: nên xem lại ảnh minh họa, vị trí trong thư viện mẫu hoặc màn mở."}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {unused.map(({ t, ever: e }) => (
              <Link
                key={t.id}
                href={`/templates/${t.id}`}
                target="_blank"
                className="rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-200 hover:text-stone-900"
              >
                {t.name}
                {since && e > 0 && <span className="text-stone-400"> · tổng {e}</span>}
              </Link>
            ))}
          </div>
        </Card>
      )}

      {orphan.length > 0 && (
        <Card title="Mã mẫu không còn trong code">
          <p className="text-sm text-stone-500">
            {orphan.map((r) => `${r.templateId} (${r._count._all})`).join(", ")}: các thiệp này đang hiện bằng mẫu đầu tiên trong danh sách. Id mẫu đã phát hành không được đổi hay xóa.
          </p>
        </Card>
      )}
    </div>
  );
}
