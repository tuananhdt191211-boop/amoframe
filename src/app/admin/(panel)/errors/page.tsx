import { resolveError } from "@/app/actions/admin-errors";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { Card, Empty, FilterPills, PageHeader, Pill, dateTimeFmt, strParam } from "../ui";

export const metadata = { title: "Lỗi hệ thống" };

const SOURCES = [
  ["", "Tất cả"],
  ["server", "Máy chủ"],
  ["client", "Trình duyệt"],
] as const;

const KIND_LABEL: Record<string, string> = {
  render: "Lúc dựng trang",
  route: "Route API",
  action: "Server action",
  proxy: "Proxy",
  window: "Lỗi JavaScript",
  promise: "Promise bị từ chối",
  boundary: "Màn báo lỗi",
  global: "Lỗi toàn trang",
};

/** Đọc ngoài lúc render (Date.now là dữ liệu của lượt request này) */
function load(source: string) {
  const where = source ? { source } : {};
  return Promise.all([
    db.errorLog.findMany({ where, orderBy: { lastAt: "desc" }, take: 200 }),
    db.errorLog.count({ where: { ...where, lastAt: { gte: new Date(Date.now() - 24 * 3600_000) } } }),
  ]);
}

/**
 * Lỗi gom theo dấu vân tay (nguồn + loại + thông điệp đã bỏ số + đường dẫn), mới nhất trước. Lỗi máy chủ đến từ
 * `onRequestError` (src/instrumentation.ts), lỗi trình duyệt từ /api/loi. Dòng không lặp lại trong 30 ngày bị cron xóa.
 */
export default async function AdminErrorsPage({ searchParams }: PageProps<"/admin/errors">) {
  await requirePermission("settings:manage");
  const nguon = strParam((await searchParams).nguon);
  const source = nguon === "server" || nguon === "client" ? nguon : "";
  const [rows, recent] = await load(source);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lỗi hệ thống"
        sub={`${rows.length} loại lỗi được ghi, ${recent} loại xảy ra trong 24 giờ qua. Lỗi giống nhau gộp một dòng và đếm số lần.`}
      >
        <FilterPills options={SOURCES} active={source} href={(v) => (v ? `/admin/errors?nguon=${v}` : "/admin/errors")} />
      </PageHeader>

      {rows.length === 0 ? (
        <Empty>Chưa ghi nhận lỗi nào. Lỗi máy chủ và lỗi trên trình duyệt của khách sẽ hiện ở đây.</Empty>
      ) : (
        <Card
          title="Mới nhất trước"
          action={
            <form action={resolveError}>
              <input type="hidden" name="id" value="all" />
              <input type="hidden" name="source" value={source} />
              <button className="text-sm font-semibold text-stone-500 hover:text-brand">Xóa tất cả</button>
            </form>
          }
        >
          <ul className="divide-y divide-stone-100">
            {rows.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={r.source === "server" ? "red" : "amber"}>{r.source === "server" ? "Máy chủ" : "Trình duyệt"}</Pill>
                  {r.kind && <span className="text-xs text-stone-500">{KIND_LABEL[r.kind] ?? r.kind}</span>}
                  <span className="ml-auto text-xs font-semibold tabular-nums text-stone-700">{r.count.toLocaleString("vi-VN")} lần</span>
                </div>
                <p className="mt-1.5 break-words font-mono text-sm text-stone-900">{r.message}</p>
                <p className="mt-1 text-xs text-stone-500">
                  {r.path && <span className="mr-3 break-all font-mono">{r.path}</span>}
                  Gần nhất {dateTimeFmt.format(r.lastAt)} · lần đầu {dateTimeFmt.format(r.firstAt)}
                  {r.digest && <span className="ml-3 font-mono">digest {r.digest}</span>}
                </p>
                <div className="mt-2 flex flex-wrap items-start gap-3">
                  {(r.stack || r.userAgent) && (
                    <details className="min-w-0 flex-1">
                      <summary className="cursor-pointer text-xs font-semibold text-brand">Chi tiết</summary>
                      {r.userAgent && <p className="mt-2 break-all text-xs text-stone-500">{r.userAgent}</p>}
                      {r.stack && <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-stone-50 p-3 text-[11px] leading-relaxed text-stone-700">{r.stack}</pre>}
                    </details>
                  )}
                  <form action={resolveError} className="ml-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <button className="rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-stone-600 hover:border-brand hover:text-brand">Đã xử lý</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
