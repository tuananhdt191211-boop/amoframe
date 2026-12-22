import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { setUserBlocked } from "@/app/actions/admin";
import { requirePermission } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { db } from "@/lib/db";
import { TIME_ZONE } from "@/lib/site";
import { ActionButton } from "../ActionButton";
import { Pagination, Pill, SearchBox, pageParam, strParam } from "../ui";

export const metadata = { title: "Người dùng" };

const PAGE = 30;
const date = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, dateStyle: "short" });

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const actor = await requirePermission("user:read");
  const sp = await searchParams;
  const q = strParam(sp.q);
  const status = strParam(sp.loc); // "" | "khoa" | "admin"
  const page = pageParam(sp.trang);

  const where: Prisma.UserWhereInput = {
    ...(q && { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }),
    ...(status === "khoa" && { blockedAt: { not: null } }),
    ...(status === "staff" && { role: "STAFF" }),
    ...(status === "admin" && { role: "ADMIN" }),
    ...(status === "studio" && { creatorProfile: { isNot: null } }),
    ...(status === "tra-phi" && { orders: { some: { status: "PAID" } } }),
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        blockedAt: true,
        createdAt: true,
        creatorProfile: { select: { id: true, username: true } },
        _count: { select: { weddings: true } },
      },
    }),
    db.user.count({ where }),
  ]);
  const users = rows.slice(0, PAGE);
  const canManage = hasPermission(actor, "user:manage");
  type Row = (typeof users)[number];
  const statusPill = (u: Row) =>
    u.role === "ADMIN" ? (
      <Pill tone="amber">Admin</Pill>
    ) : u.role === "STAFF" ? (
      <Pill tone="stone">Nhân viên</Pill>
    ) : u.blockedAt ? (
      <Pill tone="red">Bị khóa</Pill>
    ) : (
      <Pill tone="green">Hoạt động</Pill>
    );
  const action = (u: Row) =>
    canManage &&
    u.role === "USER" &&
    (u.blockedAt ? (
      <ActionButton action={setUserBlocked.bind(null, u.id, false)}>Mở khóa</ActionButton>
    ) : (
      <ActionButton
        tone="danger"
        confirm={`Khóa tài khoản ${u.email}? Người này sẽ không đăng nhập được, ảnh công khai của họ bị ẩn.`}
        action={setUserBlocked.bind(null, u.id, true)}
      >
        Khóa
      </ActionButton>
    ));
  const href = (p: number) => `/admin/users?${new URLSearchParams({ q, loc: status, trang: String(p) })}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Người dùng</h1>
        <span className="text-sm text-stone-500">{total.toLocaleString("vi-VN")} tài khoản</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Email hoặc tên…" q={q} hidden={status ? { loc: status } : {}} />
        <div className="flex flex-wrap gap-1 whitespace-nowrap text-sm">
          {[
            ["", "Tất cả"],
            ["tra-phi", "Đã trả phí"],
            ["studio", "Có Studio"],
            ["khoa", "Bị khóa"],
            ["staff", "Nhân viên"],
            ["admin", "Admin"],
          ].map(([v, label]) => (
            <Link
              key={v}
              href={`/admin/users?${new URLSearchParams({ q, loc: v })}`}
              className={`rounded-full px-3 py-1 ${status === v ? "bg-stone-900 text-white" : "bg-white text-stone-600"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {/* Điện thoại: thẻ thay cho bảng 5 cột */}
      <ul className="divide-y divide-stone-100 rounded-2xl bg-white shadow-sm sm:hidden">
        {users.map((u) => (
          <li key={u.id} className="space-y-2 px-4 py-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/admin/users/${u.id}`} className="font-semibold hover:underline">
                  {u.name}
                </Link>
                <p className="truncate text-xs text-stone-500">{u.email}</p>
                {u.creatorProfile && (
                  <Link href={`/admin/studio/${u.creatorProfile.id}`} className="text-xs text-brand hover:underline">
                    Studio @{u.creatorProfile.username}
                  </Link>
                )}
              </div>
              <span className="shrink-0">{statusPill(u)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
              <span>
                <span className="tabular-nums text-stone-700">{u._count.weddings}</span> thiệp · tạo {date.format(u.createdAt)}
              </span>
              {action(u)}
            </div>
          </li>
        ))}
        {users.length === 0 && <li className="px-4 py-10 text-center text-sm text-stone-500">Không tìm thấy tài khoản nào</li>}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl bg-white shadow-sm sm:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Tài khoản</th>
              <th className="px-4 py-3">Thiệp</th>
              <th className="px-4 py-3">Ngày tạo</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${u.id}`} className="font-semibold hover:underline">
                    {u.name}
                  </Link>
                  <p className="text-xs text-stone-500">
                    {u.email}
                    {u.creatorProfile && (
                      <Link href={`/admin/studio/${u.creatorProfile.id}`} className="ml-2 text-brand hover:underline">
                        Studio @{u.creatorProfile.username}
                      </Link>
                    )}
                  </p>
                </td>
                <td className="px-4 py-3 tabular-nums">{u._count.weddings}</td>
                <td className="px-4 py-3 text-stone-600">{date.format(u.createdAt)}</td>
                <td className="px-4 py-3">
                  {statusPill(u)}
                </td>
                <td className="px-4 py-3 text-right">
                  {action(u)}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-stone-500">
                  Không tìm thấy tài khoản nào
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
