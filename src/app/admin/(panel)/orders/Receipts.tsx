import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { Card, Empty, FilterPills, Pagination, Pill, SearchBox, dateTimeFmt, pageParam, strParam } from "../ui";

async function resolveReceipt(bankRef: string, form: FormData) {
  "use server";
  const actor = await requirePermission("order:confirm");
  const resolution = String(form.get("resolution") ?? "")
    .trim()
    .slice(0, 300);
  if (!resolution) return;
  await db.bankReceipt.updateMany({
    where: { bankRef, issue: { not: null }, reviewedAt: null },
    data: { resolution, reviewedAt: new Date(), reviewedBy: actor.id },
  });
  revalidatePath("/admin/orders");
}

export async function Receipts({ sp, canConfirm }: { sp: Record<string, string | string[] | undefined>; canConfirm: boolean }) {
  const page = pageParam(sp.trang);
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const href = (loc: string, trang = 1) => "/admin/orders?" + new URLSearchParams({ ds: "sepay", loc, q, trang: String(trang) });
  const rows = await db.bankReceipt.findMany({
    where: {
      ...(loc === "all" ? {} : loc === "done" ? { reviewedAt: { not: null } } : { issue: { not: null }, reviewedAt: null }),
      ...(q && { OR: [{ code: { contains: q.toUpperCase() } }, { bankRef: { contains: q } }] }),
    },
    orderBy: [{ createdAt: "desc" }, { bankRef: "desc" }],
    skip: (page - 1) * 30,
    take: 31,
  });
  return (
    <Card title="Đối soát SePay">
      <div className="space-y-4">
        <p className="text-sm text-stone-600">
          Đối chiếu mã giao dịch với sao kê trước khi xử lý. Ghi kết quả tại đây chỉ đóng yêu cầu đối soát. Việc hoàn tiền hoặc mở gói thực hiện
          riêng.
        </p>
        <FilterPills
          active={loc}
          href={(v) => href(v)}
          options={[
            ["", "Cần xử lý"],
            ["done", "Đã xử lý"],
            ["all", "Tất cả"],
          ]}
        />
        <SearchBox q={q} hidden={{ ds: "sepay", loc }} placeholder="Mã đơn hoặc mã giao dịch SePay" />
        {!rows.length && <Empty>Không có giao dịch trong mục này.</Empty>}
        {rows.slice(0, 30).map((r) => (
          <article key={r.bankRef} className="space-y-2 border-t border-stone-200 py-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{r.amount === null ? "Dữ liệu cũ" : formatVnd(r.amount)}</strong>
              {r.issue && <Pill tone={r.reviewedAt ? "green" : "amber"}>{r.issue}</Pill>}
              <span>{dateTimeFmt.format(r.createdAt)}</span>
            </div>
            <p className="break-all font-mono">
              {r.code ?? "Chưa ghép đơn"} · {r.bankRef}
            </p>
            {r.reviewedAt ? (
              <p className="break-words text-stone-600">
                {r.resolution} · {dateTimeFmt.format(r.reviewedAt)} · {r.reviewedBy}
              </p>
            ) : (
              canConfirm &&
              r.issue && (
                <form action={resolveReceipt.bind(null, r.bankRef)} className="flex flex-wrap gap-2">
                  <input
                    required
                    maxLength={300}
                    pattern=".*\S.*"
                    name="resolution"
                    placeholder="Ghi kết quả và mã tham chiếu"
                    aria-label="Kết quả đối soát"
                    className="min-w-0 flex-1 rounded-lg border border-stone-300 p-2"
                  />
                  <button className="btn-secondary">Đánh dấu đã xử lý</button>
                </form>
              )
            )}
          </article>
        ))}
        <Pagination page={page} hasMore={rows.length > 30} href={(n) => href(loc, n)} />
      </div>
    </Card>
  );
}
