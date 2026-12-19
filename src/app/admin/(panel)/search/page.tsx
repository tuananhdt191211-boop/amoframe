import Link from "next/link";
import { adminSearch } from "@/lib/admin-search";
import { requirePanelUser } from "@/lib/dal";
import { Card, Empty, PageHeader, SearchBox, strParam } from "../ui";

export const metadata = { title: "Tìm kiếm" };

/** Kết quả đầy đủ của Tìm nhanh (Ctrl+K): tối đa 25 mục mỗi nhóm, nhóm nào không có quyền thì không chạy. */
export default async function AdminSearchPage({ searchParams }: PageProps<"/admin/search">) {
  const user = await requirePanelUser();
  const q = strParam((await searchParams).q);
  const groups = q.trim().length >= 2 ? await adminSearch(user, q, 25) : [];

  return (
    <div className="space-y-5">
      <PageHeader title="Tìm kiếm" sub="Email, tên cô dâu chú rể, đường dẫn thiệp, mã đơn, Studio, dịch vụ cưới, tiêu đề blog. Mở nhanh ở mọi trang bằng Ctrl+K." />
      <SearchBox placeholder="Nhập ít nhất 2 ký tự…" q={q} />
      {q.trim().length < 2 ? (
        <Empty>Nhập từ khóa để tìm.</Empty>
      ) : groups.length === 0 ? (
        <Empty>Không có kết quả cho “{q}” trong các khu bạn được xem.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <Card key={g.key} title={`${g.label} (${g.hits.length}${g.hits.length >= 25 ? "+" : ""})`}>
              <ul className="divide-y divide-stone-100">
                {g.hits.map((h, i) => (
                  <li key={`${h.href}-${i}`}>
                    <Link href={h.href} className="block py-2 hover:bg-stone-50">
                      <p className="truncate text-sm font-medium">{h.title}</p>
                      {h.sub && <p className="truncate text-xs text-stone-500">{h.sub}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
