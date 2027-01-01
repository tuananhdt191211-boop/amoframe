import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setUserBlocked } from "@/app/actions/admin";
import { listGemOrders } from "@/game/server/gem-topup";
import { actionLabel } from "@/lib/admin-audit";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { ADMIN_PERMISSIONS, type AdminPermission, hasPermission } from "@/lib/permissions";
import { formatVnd } from "@/lib/plans";
import { ROLE_LABEL } from "@/lib/studio-tags";
import { getTemplate } from "@/templates";
import { ActionButton } from "../../ActionButton";
import { Card, Empty, PlanBadge, Pill, Stat, bytesLabel, dateFmt, dateTimeFmt } from "../../ui";
import { StaffPermissionsForm } from "./StaffPermissionsForm";

export const metadata = { title: "Chi tiết người dùng" };

const ORDER_TONE = { PAID: "green", PENDING: "amber", CANCELLED: "stone" } as const;
const ORDER_LABEL = { PAID: "Đã trả", PENDING: "Chờ tiền", CANCELLED: "Đã hủy" } as const;
const BLOG_LABEL: Record<string, string> = { PENDING: "chờ duyệt", PUBLISHED: "đã đăng", REJECTED: "bị từ chối" };

/**
 * Hồ sơ đầy đủ một tài khoản: thiệp, đơn hàng, Creator Studio, bài viết, nhà cung cấp, game, lịch sử quản trị.
 * Mỗi khối theo quyền của người xem (vd đơn hàng cần order:read).
 */
export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const actor = await requirePermission("user:read");
  const { id } = await params;
  const can = {
    orders: hasPermission(actor, "order:read"),
    audit: hasPermission(actor, "audit:read"),
    manage: hasPermission(actor, "user:manage"),
    staff: hasPermission(actor, "staff:manage"),
    editWedding: hasPermission(actor, "wedding:edit_any"),
  };
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      permissions: true,
      canBypassPayment: true,
      freeWeddingQuota: true,
      blockedAt: true,
      createdAt: true,
      adSource: true,
      passwordHash: true,
      oauthAccounts: { select: { provider: true } },
      weddings: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          groomName: true,
          brideName: true,
          templateId: true,
          plan: true,
          hiddenAt: true,
          eventDate: true,
          _count: { select: { photos: true, rsvps: true, wishes: true, guests: true } },
        },
      },
      orders: { orderBy: { createdAt: "desc" }, select: { id: true, code: true, amount: true, status: true, createdAt: true, note: true } },
      creatorProfile: {
        select: {
          id: true,
          username: true,
          displayName: true,
          role: true,
          isPublic: true,
          adminHiddenAt: true,
          storageBytes: true,
          _count: { select: { albums: true, followers: true, bookings: true, contracts: true } },
        },
      },
      blogPosts: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, title: true, slug: true, status: true, createdAt: true } },
      vendors: { select: { id: true, name: true, slug: true, status: true, hiddenAt: true } },
      gameRestaurant: { select: { name: true, level: true, coins: true, gems: true } },
      _count: { select: { feedPosts: true, blogComments: true, feedComments: true, studioComments: true, pushSubs: true } },
    },
  });
  if (!user) notFound();

  const [paid, gemOrders, about, byThem] = await Promise.all([
    can.orders ? db.order.aggregate({ where: { userId: id, status: "PAID" }, _sum: { amount: true } }) : null,
    can.orders && user.gameRestaurant ? listGemOrders({ userId: id, limit: 10 }) : [],
    can.audit
      ? db.adminAuditLog.findMany({
          where: { targetId: id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { id: true, action: true, note: true, createdAt: true, actor: { select: { name: true, email: true } } },
        })
      : [],
    can.audit && user.role !== "USER" ? db.adminAuditLog.count({ where: { actorId: id } }) : 0,
  ]);
  const editPerms = can.staff && (actor.role === "ADMIN" || (user.role !== "ADMIN" && user.id !== actor.id));
  const grantable = (Object.keys(ADMIN_PERMISSIONS) as AdminPermission[]).filter((p) => hasPermission(actor, p));
  const logins = [user.passwordHash && "Mật khẩu", ...user.oauthAccounts.map((o) => (o.provider === "google" ? "Google" : o.provider === "facebook" ? "Facebook" : o.provider))].filter(Boolean);
  const studio = user.creatorProfile;
  const comments = user._count.blogComments + user._count.feedComments + user._count.studioComments;

  return (
    <div className="space-y-6">
      <Link href="/admin/users" className="text-sm font-semibold text-brand">
        <Icon name="arrowLeft" /> Người dùng
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{user.name || user.email}</h1>
            {user.role === "ADMIN" && <Pill tone="amber">Admin</Pill>}
            {user.role === "STAFF" && <Pill tone="stone">Nhân viên</Pill>}
            {user.blockedAt && <Pill tone="red">Bị khóa từ {dateTimeFmt.format(user.blockedAt)}</Pill>}
          </div>
          <p className="text-stone-600">{user.email}</p>
          <p className="mt-1 text-xs text-stone-500">
            Tham gia {dateTimeFmt.format(user.createdAt)} · đăng nhập bằng {logins.join(", ") || "không rõ"} · {user.adSource ? `đến từ quảng cáo ${user.adSource} · ` : ""} {user._count.pushSubs} thiết bị nhận thông báo
          </p>
        </div>
        {can.manage && user.role === "USER" && (
          <div className="flex items-center gap-2">
            {user.blockedAt ? (
              <ActionButton action={setUserBlocked.bind(null, user.id, false)}>Mở khóa</ActionButton>
            ) : (
              <ActionButton
                tone="danger"
                confirm={`Khóa tài khoản ${user.email}? Người này sẽ không đăng nhập được; ảnh công khai, trang Studio và trang dịch vụ của họ bị ẩn.`}
                action={setUserBlocked.bind(null, user.id, true)}
              >
                Khóa tài khoản
              </ActionButton>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Thiệp cưới" value={String(user.weddings.length)} sub={`${user.weddings.filter((w) => w.plan !== "FREE").length} trả phí`} />
        {paid && <Stat label="Đã thanh toán" value={formatVnd(paid._sum.amount ?? 0)} sub={`${user.orders.length} đơn`} />}
        <Stat label="Bài viết" value={String(user.blogPosts.length + user._count.feedPosts)} sub={`${comments} bình luận`} />
        <Stat label="Creator Studio" value={studio ? ROLE_LABEL[studio.role] : "—"} sub={studio ? `@${studio.username}` : "Chưa tạo"} href={studio ? `/admin/studio/${studio.id}` : undefined} />
      </div>

      {editPerms && (
        <div id="phan-quyen" className="scroll-mt-4">
          <StaffPermissionsForm
            userId={user.id}
            initialRole={user.role}
            initialPermissions={user.permissions}
            initialBypass={user.canBypassPayment}
            initialQuota={user.freeWeddingQuota}
            actorIsAdmin={actor.role === "ADMIN"}
            grantable={grantable}
          />
        </div>
      )}

      <Card title={`Thiệp cưới (${user.weddings.length})`}>
        <ul className="divide-y divide-stone-100 text-sm">
          {user.weddings.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <a href={`/invite/${w.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                  {w.groomName} &amp; {w.brideName}
                </a>
                <p className="text-xs text-stone-500">
                  {getTemplate(w.templateId).name} · cưới {dateFmt.format(w.eventDate)} · {w._count.guests} khách mời · {w._count.photos} ảnh · {w._count.rsvps} RSVP ·{" "}
                  {w._count.wishes} lời chúc
                </p>
              </div>
              <div className="flex items-center gap-2">
                {w.hiddenAt && <Pill tone="red">Đã ẩn</Pill>}
                <PlanBadge plan={w.plan} />
                {can.editWedding && (
                  <Link href={`/dashboard/${w.id}`} className="text-xs font-semibold text-stone-600 hover:underline">
                    Sửa
                  </Link>
                )}
                <Link href={`/admin/invitations?q=${w.id}`} className="text-xs font-semibold text-brand">
                  Quản lý <Icon name="arrowRight" />
                </Link>
              </div>
            </li>
          ))}
          {user.weddings.length === 0 && <Empty>Chưa tạo thiệp nào</Empty>}
        </ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {can.orders && (
          <Card title={`Đơn nâng gói (${user.orders.length})`}>
            <ul className="divide-y divide-stone-100 text-sm">
              {user.orders.map((o) => (
                <li key={o.id} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono">{o.code}</span>
                    <span className="tabular-nums">{formatVnd(o.amount)}</span>
                    <Pill tone={ORDER_TONE[o.status]}>{ORDER_LABEL[o.status]}</Pill>
                  </div>
                  <p className="text-xs text-stone-500">
                    {dateTimeFmt.format(o.createdAt)}
                    {o.note && ` · ${o.note}`}
                  </p>
                </li>
              ))}
              {user.orders.length === 0 && <Empty>Chưa có đơn hàng</Empty>}
            </ul>
          </Card>
        )}

        {studio && (
          <Card
            title="Creator Studio"
            action={
              <Link href={`/admin/studio/${studio.id}`} className="text-xs font-semibold text-brand hover:underline">
                Chi tiết <Icon name="arrowRight" />
              </Link>
            }
          >
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-stone-500">Trang</dt>
              <dd>
                <a href={`/studio/${studio.username}`} target="_blank" rel="noopener" className="hover:underline">
                  @{studio.username}
                </a>{" "}
                {studio.adminHiddenAt ? <Pill tone="red">Admin ẩn</Pill> : studio.isPublic ? <Pill tone="green">Công khai</Pill> : <Pill tone="stone">Riêng tư</Pill>}
              </dd>
              <dt className="text-stone-500">Album</dt>
              <dd>{studio._count.albums}</dd>
              <dt className="text-stone-500">Dung lượng</dt>
              <dd>{bytesLabel(studio.storageBytes)}</dd>
              <dt className="text-stone-500">Người theo dõi</dt>
              <dd>{studio._count.followers}</dd>
              <dt className="text-stone-500">Lịch · Hợp đồng</dt>
              <dd>
                {studio._count.bookings} · {studio._count.contracts}
              </dd>
            </dl>
          </Card>
        )}

        {(user.blogPosts.length > 0 || user._count.feedPosts > 0) && (
          <Card title="Bài viết">
            <p className="mb-2 text-sm text-stone-600">{user._count.feedPosts} bài Cộng đồng</p>
            <ul className="divide-y divide-stone-100 text-sm">
              {user.blogPosts.map((b) => (
                <li key={b.id} className="flex justify-between gap-2 py-2">
                  <span className="truncate">{b.title}</span>
                  <span className="shrink-0 text-xs text-stone-500">
                    {BLOG_LABEL[b.status] ?? b.status} · {dateFmt.format(b.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {user.vendors.length > 0 && (
          <Card title="Trang Studio cưới">
            <ul className="divide-y divide-stone-100 text-sm">
              {user.vendors.map((v) => (
                <li key={v.id} className="flex justify-between gap-2 py-2">
                  <a href={`/vendors/${v.slug}`} target="_blank" rel="noopener" className="truncate hover:underline">
                    {v.name}
                  </a>
                  <span className="shrink-0 text-xs text-stone-500">
                    {v.status}
                    {v.hiddenAt && " · đã ẩn"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {user.gameRestaurant && (
          <Card title="Mini game">
            <p className="text-sm">
              Quán <b>{user.gameRestaurant.name}</b> · cấp {user.gameRestaurant.level} · {user.gameRestaurant.coins.toLocaleString("vi-VN")} xu ·{" "}
              {user.gameRestaurant.gems.toLocaleString("vi-VN")} Gems
            </p>
            {gemOrders.length > 0 && (
              <ul className="mt-2 divide-y divide-stone-100 text-sm">
                {gemOrders.map((o) => (
                  <li key={o.code} className="flex justify-between gap-2 py-1.5">
                    <span className="font-mono">{o.code}</span>
                    <span>{o.packName}</span>
                    <span className="tabular-nums">{formatVnd(o.amount)}</span>
                    <Pill tone={ORDER_TONE[o.status]}>{ORDER_LABEL[o.status]}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {can.audit && (
          <Card
            title="Lịch sử quản trị"
            action={
              <Link href={`/admin/audit-log?dt=${user.id}`} className="text-xs font-semibold text-brand hover:underline">
                Tất cả <Icon name="arrowRight" />
              </Link>
            }
          >
            <ul className="divide-y divide-stone-100 text-sm">
              {about.map((l) => (
                <li key={l.id} className="py-2">
                  {actionLabel(l.action)} <span className="text-stone-500">bởi {l.actor.name || l.actor.email}</span>
                  <p className="text-xs text-stone-500">
                    {dateTimeFmt.format(l.createdAt)}
                    {l.note && ` · ${l.note}`}
                  </p>
                </li>
              ))}
              {about.length === 0 && <Empty>Chưa có thao tác quản trị nào với tài khoản này</Empty>}
            </ul>
            {byThem > 0 && (
              <Link href={`/admin/audit-log?ai=${user.id}`} className="mt-2 block text-sm font-semibold text-brand">
                Người này đã thực hiện {byThem} thao tác quản trị <Icon name="arrowRight" />
              </Link>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
