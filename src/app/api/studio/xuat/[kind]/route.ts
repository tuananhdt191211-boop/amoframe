import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { CLIENT_SOURCES } from "@/lib/studio-finance-rules";
import { loadStudioMoney, moneyByClient } from "@/lib/studio-finance";
import { syncClients } from "@/lib/studio-clients";
import { csvDate, entryGroup, toCsv } from "@/lib/studio-report";
import { isCreatorRole } from "@/lib/studio-tags";

/**
 * Xuất file CSV cho chủ Studio (mở bằng Excel / Google Sheets / Numbers):
 * - thu-chi: sổ thu chi (?nam=2026 lọc một năm, bỏ trống = tất cả)
 * - cong-no: các khoản khách còn nợ
 * - khach: danh sách khách hàng kèm tổng đã trả / còn nợ
 * Chỉ chủ Studio, không cache.
 */
const KINDS = ["thu-chi", "cong-no", "khach"] as const;

export async function GET(req: Request, ctx: RouteContext<"/api/studio/xuat/[kind]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Cần đăng nhập", { status: 401 });
  const { kind } = await ctx.params;
  if (!(KINDS as readonly string[]).includes(kind)) return new Response("Không có loại file này", { status: 404 });
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true } });
  if (!profile || !isCreatorRole(profile.role)) return new Response("Không tìm thấy Studio", { status: 404 });

  const money = await loadStudioMoney(profile.id);
  let csv: string;
  let name: string;
  if (kind === "thu-chi") {
    const year = new URL(req.url).searchParams.get("nam");
    const y = year && /^\d{4}$/.test(year) ? year : null;
    const rows = money.entries.filter((e) => !y || e.month.startsWith(`${y}-`)).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    csv = toCsv(
      ["Ngày", "Loại", "Hạng mục", "Nội dung", "Khách", "Thu (đ)", "Chi (đ)"],
      rows.map((e) => [csvDate(e.day), e.kind === "in" ? "Thu" : "Chi", entryGroup(e).label, e.label, e.client?.name ?? "", e.kind === "in" ? e.amount : null, e.kind === "out" ? e.amount : null]),
    );
    name = `thu-chi-${profile.username}${y ? `-${y}` : ""}.csv`;
  } else if (kind === "cong-no") {
    const rows = [...money.debts].sort((a, b) => (a.due ?? "9999") < (b.due ?? "9999") ? -1 : 1);
    csv = toCsv(
      ["Khách", "Khoản", "Hạn trả", "Còn nợ (đ)", "Nguồn"],
      rows.map((d) => [d.client?.name ?? d.clientName, d.label, d.due ? csvDate(d.due) : "", d.amount, d.source === "payment" ? "Hợp đồng" : d.source === "booking" ? "Lịch chụp" : "Đơn in ảnh"]),
    );
    name = `cong-no-${profile.username}.csv`;
  } else {
    await syncClients(profile.id);
    const clients = await db.studioClient.findMany({
      where: { profileId: profile.id },
      orderBy: { name: "asc" },
      take: 5000,
      select: { id: true, name: true, phone: true, email: true, address: true, source: true, note: true, createdAt: true, _count: { select: { bookings: true, contracts: true, albums: true } } },
    });
    const totals = moneyByClient(money.entries, money.debts);
    const sourceLabel = (s: string | null) => CLIENT_SOURCES.find((x) => x.key === s)?.label ?? "";
    csv = toCsv(
      ["Tên", "Điện thoại", "Email", "Địa chỉ", "Biết qua", "Số lịch", "Số hợp đồng", "Số album", "Đã trả (đ)", "Còn nợ (đ)", "Ghi chú", "Ngày thêm"],
      clients.map((c) => {
        const t = totals.get(c.id);
        return [c.name, c.phone, c.email, c.address, sourceLabel(c.source), c._count.bookings, c._count.contracts, c._count.albums, t?.paid ?? 0, t?.owed ?? 0, c.note, csvDate(c.createdAt.toISOString().slice(0, 10))];
      }),
    );
    name = `khach-hang-${profile.username}.csv`;
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
