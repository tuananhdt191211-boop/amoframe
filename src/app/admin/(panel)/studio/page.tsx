import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { ROLE_LABEL, STUDIO_LIMITS } from "@/lib/studio-tags";
import { FilterPills, PageHeader, Pagination, Pill, SearchBox, Stat, bytesLabel, dateFmt, pageParam, strParam } from "../ui";

export const metadata = { title: "Creator Studio" };

const PAGE = 30;
const FILTERS = [
  ["", "Tất cả"],
  ["nhiep-anh", "Nhiếp ảnh"],
  ["hoa-si", "Họa sĩ"],
  ["khach", "Khách tìm thợ"],
  ["rieng-tu", "Đang ẩn"],
  ["an", "Admin ẩn"],
  ["ten-mien", "Có tên miền"],
] as const;
const SORTS = [
  ["", "Mới nhất"],
  ["dung-luong", "Dung lượng"],
  ["theo-doi", "Người theo dõi"],
] as const;

/** Danh sách hồ sơ Creator Studio: tìm, lọc theo vai trò / trạng thái, sắp theo dung lượng hoặc người theo dõi */
export default async function AdminStudioPage({ searchParams }: PageProps<"/admin/studio">) {
  await requirePermission("studio:read");
  const sp = await searchParams;
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const sx = strParam(sp.sx);
  const page = pageParam(sp.trang);

  const where: Prisma.CreatorProfileWhereInput = {
    ...(q && {
      OR: [
        { username: { contains: q.toLowerCase() } },
        { displayName: { contains: q, mode: "insensitive" } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { domain: { host: { contains: q.toLowerCase() } } },
      ],
    }),
    ...(loc === "nhiep-anh" && { role: "PHOTOGRAPHER" }),
    ...(loc === "hoa-si" && { role: "ARTIST" }),
    ...(loc === "khach" && { role: "CLIENT" }),
    ...(loc === "rieng-tu" && { isPublic: false }),
    ...(loc === "an" && { adminHiddenAt: { not: null } }),
    ...(loc === "ten-mien" && { domain: { isNot: null } }),
  };
  const orderBy: Prisma.CreatorProfileOrderByWithRelationInput =
    sx === "dung-luong" ? { storageBytes: "desc" } : sx === "theo-doi" ? { followers: { _count: "desc" } } : { createdAt: "desc" };

  const [rows, total, totals] = await Promise.all([
    db.creatorProfile.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        isPublic: true,
        adminHiddenAt: true,
        storageBytes: true,
        bookingEnabled: true,
        createdAt: true,
        user: { select: { id: true, email: true, blockedAt: true } },
        domain: { select: { host: true, verifiedAt: true } },
        _count: { select: { albums: true, followers: true } },
      },
    }),
    db.creatorProfile.count({ where }),
    db.creatorProfile.aggregate({ _sum: { storageBytes: true }, _count: true }),
  ]);
  const list = rows.slice(0, PAGE);
  const limit = Number(STUDIO_LIMITS.MAX_STORAGE_BYTES);
  const base = { q, loc, sx };
  const href = (p: number) => `/admin/studio?${new URLSearchParams({ ...base, trang: String(p) })}`;

  return (
    <div className="space-y-5">
      <PageHeader title="Creator Studio" sub="Hồ sơ của thợ chụp, họa sĩ và khách tìm thợ." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Hồ sơ" value={totals._count.toLocaleString("vi-VN")} />
        <Stat label="Tổng dung lượng" value={bytesLabel(totals._sum.storageBytes ?? 0)} sub={`Giới hạn ${bytesLabel(limit)} mỗi Studio`} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Username, tên, email, tên miền…" q={q} hidden={Object.fromEntries(Object.entries({ loc, sx }).filter(([, v]) => v))} />
        <FilterPills options={FILTERS} active={loc} href={(v) => `/admin/studio?${new URLSearchParams({ ...base, loc: v })}`} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-stone-500">Sắp xếp:</span>
        <FilterPills options={SORTS} active={sx} href={(v) => `/admin/studio?${new URLSearchParams({ ...base, sx: v })}`} />
        <span className="ml-auto text-stone-500">{total.toLocaleString("vi-VN")} hồ sơ</span>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Studio</th>
              <th className="px-4 py-3">Vai trò</th>
              <th className="px-4 py-3 text-right">Album</th>
              <th className="px-4 py-3 text-right">Theo dõi</th>
              <th className="px-4 py-3">Dung lượng</th>
              <th className="px-4 py-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {list.map((p) => {
              const pct = Math.min(100, Math.round((Number(p.storageBytes) / limit) * 100));
              return (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/studio/${p.id}`} className="font-semibold hover:underline">
                      {p.displayName}
                    </Link>
                    <p className="text-xs text-stone-500">
                      @{p.username} · {p.user.email} · tạo {dateFmt.format(p.createdAt)}
                    </p>
                    {p.domain && (
                      <p className="text-xs text-stone-500">
                        {p.domain.host} {p.domain.verifiedAt ? "✓" : "(chưa xác minh)"}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">{ROLE_LABEL[p.role]}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p._count.albums}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p._count.followers}</td>
                  <td className="px-4 py-3">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-100">
                      <div className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : "bg-stone-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-stone-500">{bytesLabel(p.storageBytes)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {p.adminHiddenAt ? <Pill tone="red">Admin ẩn</Pill> : p.isPublic ? <Pill tone="green">Công khai</Pill> : <Pill tone="stone">Riêng tư</Pill>}
                      {p.user.blockedAt && <Pill tone="red">Chủ bị khóa</Pill>}
                      {p.bookingEnabled && <Pill tone="amber">Nhận lịch</Pill>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                  Không tìm thấy hồ sơ nào
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </div>
  );
}
