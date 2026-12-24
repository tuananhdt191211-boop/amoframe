import "server-only";
import { db } from "@/lib/db";
import { type AuthUserLike, hasPermission } from "@/lib/permissions";
import { PLANS, formatVnd } from "@/lib/plans";
import { STUDIO_PLANS } from "@/lib/studio-plans";

/**
 * Tìm nhanh toàn khu quản trị (Ctrl+K và trang /admin/search). Mỗi nhóm chỉ chạy khi người xem có quyền
 * đọc khu đó, nên nhân viên không thấy kết quả ngoài phạm vi được giao. Kết quả trỏ tới trang quản trị
 * tương ứng (không trỏ ra trang public) để thao tác tiếp được ngay.
 */
export type SearchHit = { title: string; sub?: string; href: string };
export type SearchGroup = { key: string; label: string; hits: SearchHit[] };

const ORDER_STATUS = { PENDING: "Chờ thanh toán", PAID: "Đã thanh toán", CANCELLED: "Đã hủy" } as const;
const VENDOR_TAB = { PENDING: "", APPROVED: "dang-hien", REJECTED: "tu-choi" } as const;
const BLOG_TAB = { PENDING: "", PUBLISHED: "da-dang", REJECTED: "tu-choi" } as const;

export async function adminSearch(user: AuthUserLike, raw: string, take = 5): Promise<SearchGroup[]> {
  const q = raw.trim().slice(0, 100);
  if (q.length < 2) return [];
  const ci = { contains: q, mode: "insensitive" as const };
  const code = q.toUpperCase().replace(/\s+/g, "");
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(user, p);

  const jobs: Promise<SearchGroup>[] = [];

  if (can("user:read")) {
    jobs.push(
      db.user
        .findMany({
          where: { OR: [{ email: ci }, { name: ci }, { id: q }] },
          select: { id: true, email: true, name: true, role: true, blockedAt: true },
          orderBy: { createdAt: "desc" },
          take,
        })
        .then((rows) => ({
          key: "users",
          label: "Người dùng",
          hits: rows.map((u) => ({
            title: u.email,
            sub: [u.name, u.role !== "USER" && u.role, u.blockedAt && "đã khóa"].filter(Boolean).join(" · "),
            href: `/admin/users/${u.id}`,
          })),
        })),
    );
  }

  if (can("wedding:read")) {
    jobs.push(
      db.wedding
        .findMany({
          where: { OR: [{ slug: ci }, { groomName: ci }, { brideName: ci }, { id: q }] },
          select: { id: true, slug: true, groomName: true, brideName: true, plan: true, hiddenAt: true },
          orderBy: { createdAt: "desc" },
          take,
        })
        .then((rows) => ({
          key: "weddings",
          label: "Thiệp cưới",
          hits: rows.map((w) => ({
            title: `${w.groomName} & ${w.brideName}`,
            sub: [`/invite/${w.slug}`, PLANS[w.plan].label, w.hiddenAt && "đang ẩn"].filter(Boolean).join(" · "),
            href: `/admin/invitations?q=${encodeURIComponent(w.id)}`,
          })),
        })),
    );
  }

  if (can("order:read")) {
    jobs.push(
      Promise.all([
        db.order.findMany({
          where: { OR: [{ code: { contains: code } }, { user: { email: ci } }] },
          select: { code: true, amount: true, status: true, plan: true },
          orderBy: { createdAt: "desc" },
          take,
        }),
        db.studioOrder.findMany({
          where: { code: { contains: code } },
          select: { code: true, amount: true, status: true },
          orderBy: { createdAt: "desc" },
          take,
        }),
        db.studioPlanOrder.findMany({
          where: { OR: [{ code: { contains: code } }, { profile: { user: { email: ci } } }] },
          select: { code: true, amount: true, status: true, plan: true },
          orderBy: { createdAt: "desc" },
          take,
        }),
        db.letterOrder.findMany({
          where: { OR: [{ code: { contains: code } }, { user: { email: ci } }] },
          select: { code: true, amount: true, status: true },
          orderBy: { createdAt: "desc" },
          take,
        }),
      ]).then(([orders, studio, plans, letters]) => ({
        key: "orders",
        label: "Đơn hàng",
        hits: [
          ...orders.map((o) => ({
            title: o.code,
            sub: `Thiệp ${PLANS[o.plan].label} · ${formatVnd(o.amount)} · ${ORDER_STATUS[o.status]}`,
            href: `/admin/orders?${new URLSearchParams({ q: o.code, loc: "tat-ca" })}`,
          })),
          ...studio.map((o) => ({
            title: o.code,
            sub: `Ảnh gốc Studio · ${formatVnd(o.amount)} · ${ORDER_STATUS[o.status]}`,
            href: `/admin/orders?${new URLSearchParams({ ds: "studio", q: o.code, loc: "tat-ca" })}`,
          })),
          ...plans.map((o) => ({
            title: o.code,
            sub: `Gói ${STUDIO_PLANS[o.plan].label} · ${formatVnd(o.amount)} · ${ORDER_STATUS[o.status]}`,
            href: `/admin/orders?${new URLSearchParams({ ds: "goi-studio", q: o.code, loc: "tat-ca" })}`,
          })),
          ...letters.map((o) => ({
            title: o.code,
            sub: `Thư tay · ${formatVnd(o.amount)} · ${ORDER_STATUS[o.status]}`,
            href: `/admin/orders?${new URLSearchParams({ ds: "thu-tay", q: o.code, loc: "tat-ca" })}`,
          })),
        ].slice(0, take),
      })),
    );
  }

  if (can("studio:read")) {
    jobs.push(
      db.creatorProfile
        .findMany({
          where: { OR: [{ username: ci }, { displayName: ci }, { user: { email: ci } }] },
          select: { id: true, username: true, displayName: true, adminHiddenAt: true },
          orderBy: { createdAt: "desc" },
          take,
        })
        .then((rows) => ({
          key: "studios",
          label: "Creator Studio",
          hits: rows.map((p) => ({
            title: p.displayName,
            sub: [`@${p.username}`, p.adminHiddenAt && "admin đã ẩn"].filter(Boolean).join(" · "),
            href: `/admin/studio/${p.id}`,
          })),
        })),
    );
  }

  if (can("vendor:moderate")) {
    jobs.push(
      db.vendor
        .findMany({
          where: { OR: [{ name: ci }, { slug: ci }, { phone: { contains: q } }] },
          select: { id: true, name: true, slug: true, status: true, hiddenAt: true },
          orderBy: { createdAt: "desc" },
          take,
        })
        .then((rows) => ({
          key: "vendors",
          label: "Studio / Dịch vụ cưới",
          hits: rows.map((v) => {
            const tab = v.hiddenAt ? "da-an" : VENDOR_TAB[v.status];
            return {
              title: v.name,
              sub: v.hiddenAt ? "Đã ẩn" : v.status === "PENDING" ? "Chờ duyệt" : v.status === "REJECTED" ? "Bị từ chối" : "Đang hiện",
              href: `/admin/vendors${tab ? `?tab=${tab}` : ""}`,
            };
          }),
        })),
    );
  }

  if (can("blog:moderate")) {
    jobs.push(
      db.blogPost
        .findMany({
          where: { OR: [{ title: ci }, { slug: ci }] },
          select: { id: true, title: true, status: true },
          orderBy: { createdAt: "desc" },
          take,
        })
        .then((rows) => ({
          key: "blog",
          label: "Bài Blog",
          hits: rows.map((p) => {
            const tab = BLOG_TAB[p.status];
            return {
              title: p.title,
              sub: p.status === "PENDING" ? "Chờ duyệt" : p.status === "PUBLISHED" ? "Đã đăng" : "Bị từ chối",
              href: `/admin/blog${tab ? `?tab=${tab}` : ""}#bai-${p.id}`,
            };
          }),
        })),
    );
  }

  const groups = await Promise.all(jobs);
  return groups.filter((g) => g.hits.length > 0);
}
