import { Icon } from "@/components/MenuIcon";
import { Receipts } from "./Receipts";
import Link from "next/link";
import QRCode from "qrcode";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { cancelOrder } from "@/app/actions/admin";
import { cancelGemOrder, cancelLetterOrder, cancelStudioOrder, cancelStudioPlanOrder, confirmGemOrder, confirmLetterOrder, confirmStudioOrder, confirmStudioPlanOrder, markStudioPayout } from "@/app/actions/admin-studio";
import { listGemOrders } from "@/game/server/gem-topup";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { orderCutoff, paymentAccount, sepayKey } from "@/lib/payments";
import { type AuthUserLike, hasPermission } from "@/lib/permissions";
import { PLANS, formatVnd } from "@/lib/plans";
import { STUDIO_PLANS } from "@/lib/studio-plans";
import { bankName, vietQrPayload } from "@/lib/vietqr";
import { bulkCancelOrders } from "@/app/actions/admin-bulk";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { PromptButton } from "../PromptButton";
import { Card, Empty, FilterPills, LinkTabs, PageHeader, Pagination, PlanBadge, Pill, SearchBox, dateTimeFmt, pageParam, strParam } from "../ui";
import { ConfirmButton } from "./ConfirmButton";

export const metadata = { title: "Đơn hàng" };

const PAGE = 30;
const FILTERS: [string, string, OrderStatus | null][] = [
  ["", "Chờ thanh toán", "PENDING"],
  ["da-tra", "Đã thanh toán", "PAID"],
  ["da-huy", "Đã hủy", "CANCELLED"],
  ["tat-ca", "Tất cả", null],
];
const STATUS: Record<OrderStatus, [string, "amber" | "green" | "stone"]> = {
  PENDING: ["Chờ thanh toán", "amber"],
  PAID: ["Đã thanh toán", "green"],
  CANCELLED: ["Đã hủy", "stone"],
};

type Sp = Record<string, string | string[] | undefined>;

/**
 * Mọi nguồn tiền về tài khoản của trang, mỗi nguồn một tab:
 * đơn nâng gói thiệp, đơn mở khóa ảnh gốc Studio, đơn gói dung lượng Studio, đơn thư tay, tiền phải chuyển lại cho thợ, đơn nạp Gems của mini game.
 */
export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const actor = await requirePermission("order:read");
  const sp = await searchParams;
  const canPayout = hasPermission(actor, "payout:manage");
  const ds = (["sepay", "studio", "goi-studio", "thu-tay", "tra-tho", "game"] as const).find((v) => v === strParam(sp.ds)) ?? "thiep";
  const tab = ds === "tra-tho" && !canPayout ? "thiep" : ds;

  const cutoff = orderCutoff();
  const [pendingWedding, pendingStudio, pendingPlan, pendingLetter, owed, unresolved] = await Promise.all([
    db.order.count({ where: { status: "PENDING", createdAt: { gt: cutoff } } }),
    db.studioOrder.count({ where: { status: "PENDING", createdAt: { gt: cutoff } } }),
    db.studioPlanOrder.count({ where: { status: "PENDING", createdAt: { gt: cutoff } } }),
    db.letterOrder.count({ where: { status: "PENDING", createdAt: { gt: cutoff } } }),
    canPayout ? db.studioOrder.count({ where: { status: "PAID", payoutAt: null } }) : Promise.resolve(0),
    db.bankReceipt.count({where:{issue:{not:null},reviewedAt:null}}),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader title="Đơn hàng" sub="Mọi khoản tiền khách chuyển vào tài khoản của trang." />
      <LinkTabs
        active={tab}
        tabs={[
          { key: "thiep", label: "Nâng gói thiệp", href: "/admin/orders", count: pendingWedding },
          { key: "sepay", label: "Đối soát SePay", href: "/admin/orders?ds=sepay", count: unresolved },
          { key: "studio", label: "Mở khóa ảnh Studio", href: "/admin/orders?ds=studio", count: pendingStudio },
          { key: "goi-studio", label: "Gói Studio", href: "/admin/orders?ds=goi-studio", count: pendingPlan },
          { key: "thu-tay", label: "Thư tay", href: "/admin/orders?ds=thu-tay", count: pendingLetter },
          ...(canPayout ? [{ key: "tra-tho", label: "Trả tiền cho thợ", href: "/admin/orders?ds=tra-tho", count: owed }] : []),
          { key: "game", label: "Nạp Gems (game)", href: "/admin/orders?ds=game" },
        ]}
      />
      {tab === "sepay" && <Receipts sp={sp} canConfirm={hasPermission(actor,"order:confirm")} />}
      {tab === "thiep" && <WeddingOrders sp={sp} actor={actor} />}
      {tab === "studio" && <StudioOrders sp={sp} actor={actor} />}
      {tab === "goi-studio" && <StudioPlanOrders sp={sp} actor={actor} />}
      {tab === "thu-tay" && <LetterOrders sp={sp} actor={actor} />}
      {tab === "tra-tho" && <Payouts />}
      {tab === "game" && <GemOrders sp={sp} actor={actor} />}
    </div>
  );
}

/* ---------------- Đơn nâng gói thiệp ---------------- */

async function WeddingOrders({ sp, actor }: { sp: Sp; actor: AuthUserLike }) {
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const status = (FILTERS.find(([v]) => v === loc) ?? FILTERS[0])[2];
  const page = pageParam(sp.trang);
  const canConfirm = hasPermission(actor, "order:confirm");

  const where: Prisma.OrderWhereInput = {
    ...(status && { status }),
    ...(q && {
      OR: [
        { code: { contains: q.toUpperCase() } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { wedding: { groomName: { contains: q, mode: "insensitive" } } },
        { wedding: { brideName: { contains: q, mode: "insensitive" } } },
      ],
    }),
  };
  const [rows, total, account, webhook] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        code: true,
        plan: true,
        amount: true,
        paidAmount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        note: true,
        user: { select: { id: true, email: true } },
        wedding: { select: { id: true, slug: true, groomName: true, brideName: true, plan: true } },
      },
    }),
    db.order.count({ where }),
    paymentAccount(),
    sepayKey().then(Boolean),
  ]);
  const orders = rows.slice(0, PAGE);
  const href = (p: number) => `/admin/orders?${new URLSearchParams({ q, loc, trang: String(p) })}`;
  const canSettings = hasPermission(actor, "settings:manage");

  return (
    <>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className={`rounded-xl p-3 ${account ? "bg-white" : "bg-rose-50 text-rose-800"}`}>
          <b>Tài khoản nhận tiền:</b> {account ? `${account.bank} · ${account.account} · ${account.holder}` : "chưa nhập, khách chưa thanh toán được."}{" "}
          {canSettings && (
            <Link href="/admin/settings" className="font-semibold underline">
              {account ? "Sửa" : "Nhập ngay →"}
            </Link>
          )}
        </div>
        <div className={`rounded-xl p-3 ${webhook ? "bg-white" : "bg-amber-50 text-amber-900"}`}>
          <b>Tự động đối soát (SePay):</b> {webhook ? "đang bật. Tiền về là thiệp được nâng gói ngay." : "chưa bật. Đơn phải xác nhận tay ở đây."}{" "}
          {canSettings && (
            <Link href="/admin/settings" className="font-semibold underline">
              Cài đặt
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Mã đơn, email, tên cô dâu/chú rể…" q={q} hidden={loc ? { loc } : {}} />
        <FilterPills options={FILTERS.map(([v, l]) => [v, l] as const)} active={loc} href={(v) => `/admin/orders?${new URLSearchParams({ q, loc: v })}`} />
        <span className="ml-auto text-sm text-stone-500">{total.toLocaleString("vi-VN")} đơn</span>
      </div>

      <BulkForm
        enabled={status === "PENDING" && canConfirm}
        actions={[{ label: "Hủy các đơn đã chọn", action: bulkCancelOrders, tone: "danger", confirm: "Hủy {n} đơn chờ thanh toán?" }]}
      >
      <ul className="space-y-3">
        {orders.map((o) => {
          const [label, tone] = STATUS[o.status];
          const partial = o.status === "PENDING" && o.paidAmount ? o.paidAmount : 0;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {status === "PENDING" && canConfirm && o.status === "PENDING" && <BulkCheck value={o.id} />}
                  <span className="font-mono font-semibold">{o.code}</span>
                  <Pill tone={tone}>{label}</Pill>
                  <span className="text-sm">
                    {PLANS[o.plan].label} · <b className="tabular-nums">{formatVnd(o.amount)}</b>
                  </span>
                  {partial > 0 && <Pill tone="red">Mới nhận {formatVnd(partial)}</Pill>}
                </div>
                <p className="mt-0.5 text-sm">
                  <a href={`/invite/${o.wedding.slug}`} target="_blank" rel="noopener" className="hover:underline">
                    {o.wedding.groomName} &amp; {o.wedding.brideName}
                  </a>{" "}
                  <PlanBadge plan={o.wedding.plan} />
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  <Link href={`/admin/users/${o.user.id}`} className="text-brand hover:underline">
                    {o.user.email}
                  </Link>{" "}
                  · tạo {dateTimeFmt.format(o.createdAt)}
                  {o.paidAt && ` · trả ${dateTimeFmt.format(o.paidAt)}`}
                </p>
                {o.note && <p className="mt-0.5 text-xs text-stone-500">{o.note}</p>}
              </div>
              {o.status === "PENDING" && canConfirm && (
                <div className="flex flex-wrap gap-2">
                  <ConfirmButton orderId={o.id} code={o.code} amount={formatVnd(o.amount - partial)} />
                  <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelOrder.bind(null, o.id)}>
                    Hủy
                  </ActionButton>
                </div>
              )}
            </li>
          );
        })}
        {orders.length === 0 && <li className="rounded-2xl bg-white p-8 text-center text-stone-500">Không có đơn nào</li>}
      </ul>
      </BulkForm>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </>
  );
}

/* ---------------- Đơn mở khóa ảnh gốc Studio ---------------- */

async function StudioOrders({ sp, actor }: { sp: Sp; actor: AuthUserLike }) {
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const status = (FILTERS.find(([v]) => v === loc) ?? FILTERS[0])[2];
  const page = pageParam(sp.trang);
  const canConfirm = hasPermission(actor, "order:confirm");

  const where: Prisma.StudioOrderWhereInput = {
    ...(status && { status }),
    ...(q && {
      OR: [
        { code: { contains: q.toUpperCase() } },
        { album: { title: { contains: q, mode: "insensitive" } } },
        { album: { profile: { username: { contains: q.toLowerCase() } } } },
        { album: { profile: { displayName: { contains: q, mode: "insensitive" } } } },
      ],
    }),
  };
  const [rows, total] = await Promise.all([
    db.studioOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        code: true,
        amount: true,
        paidAmount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        payoutAt: true,
        note: true,
        album: { select: { title: true, slug: true, profile: { select: { id: true, username: true, displayName: true } } } },
      },
    }),
    db.studioOrder.count({ where }),
  ]);
  const orders = rows.slice(0, PAGE);
  const href = (p: number) => `/admin/orders?${new URLSearchParams({ ds: "studio", q, loc, trang: String(p) })}`;

  return (
    <>
      <p className="max-w-3xl text-sm text-stone-600">
        Khách mua quyền tải ảnh gốc của một album. Tiền về tài khoản của trang; sau đó chuyển lại cho thợ ở tab <b>Trả tiền cho thợ</b>.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Mã đơn, tên album, Studio…" q={q} hidden={{ ds: "studio", ...(loc ? { loc } : {}) }} />
        <FilterPills
          options={FILTERS.map(([v, l]) => [v, l] as const)}
          active={loc}
          href={(v) => `/admin/orders?${new URLSearchParams({ ds: "studio", q, loc: v })}`}
        />
        <span className="ml-auto text-sm text-stone-500">{total.toLocaleString("vi-VN")} đơn</span>
      </div>
      <ul className="space-y-3">
        {orders.map((o) => {
          const [label, tone] = STATUS[o.status];
          const partial = o.status === "PENDING" && o.paidAmount ? o.paidAmount : 0;
          const p = o.album.profile;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{o.code}</span>
                  <Pill tone={tone}>{label}</Pill>
                  <b className="text-sm tabular-nums">{formatVnd(o.amount)}</b>
                  {partial > 0 && <Pill tone="red">Mới nhận {formatVnd(partial)}</Pill>}
                  {o.status === "PAID" && (o.payoutAt ? <Pill tone="stone">Đã trả thợ</Pill> : <Pill tone="amber">Chưa trả thợ</Pill>)}
                </div>
                <p className="mt-0.5 text-sm">
                  Album{" "}
                  <a href={`/studio/${p.username}/${o.album.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                    {o.album.title}
                  </a>{" "}
                  ·{" "}
                  <Link href={`/admin/studio/${p.id}`} className="text-brand hover:underline">
                    {p.displayName}
                  </Link>
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  tạo {dateTimeFmt.format(o.createdAt)}
                  {o.paidAt && ` · trả ${dateTimeFmt.format(o.paidAt)}`}
                  {o.note && ` · ${o.note}`}
                </p>
              </div>
              {o.status === "PENDING" && canConfirm && (
                <div className="flex flex-wrap gap-2">
                  <PromptButton
                    tone="primary"
                    question={`Xác nhận đã nhận ${formatVnd(o.amount - partial)} cho đơn ${o.code}? Khách tải được ảnh gốc ngay.\nGhi chú (VD: mã giao dịch trên sao kê):`}
                    action={confirmStudioOrder.bind(null, o.id)}
                  >
                    <Icon name="check" /> Đã nhận tiền
                  </PromptButton>
                  <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelStudioOrder.bind(null, o.id)}>
                    Hủy
                  </ActionButton>
                </div>
              )}
            </li>
          );
        })}
        {orders.length === 0 && <li className="rounded-2xl bg-white p-8 text-center text-stone-500">Không có đơn nào</li>}
      </ul>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </>
  );
}

/* ---------------- Đơn gói dung lượng Studio ---------------- */

async function StudioPlanOrders({ sp, actor }: { sp: Sp; actor: AuthUserLike }) {
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const status = (FILTERS.find(([v]) => v === loc) ?? FILTERS[0])[2];
  const page = pageParam(sp.trang);
  const canConfirm = hasPermission(actor, "order:confirm");

  const where: Prisma.StudioPlanOrderWhereInput = {
    ...(status && { status }),
    ...(q && {
      OR: [
        { code: { contains: q.toUpperCase() } },
        { profile: { username: { contains: q.toLowerCase() } } },
        { profile: { displayName: { contains: q, mode: "insensitive" } } },
        { profile: { user: { email: { contains: q, mode: "insensitive" } } } },
      ],
    }),
  };
  const [rows, total] = await Promise.all([
    db.studioPlanOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        code: true,
        amount: true,
        paidAmount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        plan: true,
        months: true,
        note: true,
        profile: { select: { id: true, displayName: true, user: { select: { id: true, email: true } } } },
      },
    }),
    db.studioPlanOrder.count({ where }),
  ]);
  const orders = rows.slice(0, PAGE);
  const href = (p: number) => `/admin/orders?${new URLSearchParams({ ds: "goi-studio", q, loc, trang: String(p) })}`;

  return (
    <>
      <p className="max-w-3xl text-sm text-stone-600">
        Chủ Studio mua hoặc gia hạn gói dung lượng. Đây là doanh thu của trang, không phải trả lại cho thợ. Đủ tiền là gói được mở hoặc cộng thêm hạn.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Mã đơn, Studio, email…" q={q} hidden={{ ds: "goi-studio", ...(loc ? { loc } : {}) }} />
        <FilterPills
          options={FILTERS.map(([v, l]) => [v, l] as const)}
          active={loc}
          href={(v) => `/admin/orders?${new URLSearchParams({ ds: "goi-studio", q, loc: v })}`}
        />
        <span className="ml-auto text-sm text-stone-500">{total.toLocaleString("vi-VN")} đơn</span>
      </div>
      <ul className="space-y-3">
        {orders.map((o) => {
          const [label, tone] = STATUS[o.status];
          const partial = o.status === "PENDING" && o.paidAmount ? o.paidAmount : 0;
          const p = o.profile;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{o.code}</span>
                  <Pill tone={tone}>{label}</Pill>
                  <span className="text-sm">
                    {STUDIO_PLANS[o.plan].label} · {o.months} tháng · <b className="tabular-nums">{formatVnd(o.amount)}</b>
                  </span>
                  {partial > 0 && <Pill tone="red">Mới nhận {formatVnd(partial)}</Pill>}
                </div>
                <p className="mt-0.5 text-sm">
                  <Link href={`/admin/studio/${p.id}`} className="text-brand hover:underline">
                    {p.displayName}
                  </Link>{" "}
                  ·{" "}
                  <Link href={`/admin/users/${p.user.id}`} className="text-stone-500 hover:underline">
                    {p.user.email}
                  </Link>
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  tạo {dateTimeFmt.format(o.createdAt)}
                  {o.paidAt && ` · trả ${dateTimeFmt.format(o.paidAt)}`}
                  {o.note && ` · ${o.note}`}
                </p>
              </div>
              {o.status === "PENDING" && canConfirm && (
                <div className="flex flex-wrap gap-2">
                  <PromptButton
                    tone="primary"
                    question={`Xác nhận đã nhận ${formatVnd(o.amount - partial)} cho đơn ${o.code}? Gói được mở ngay.\nGhi chú (VD: mã giao dịch trên sao kê):`}
                    action={confirmStudioPlanOrder.bind(null, o.id)}
                  >
                    <Icon name="check" /> Đã nhận tiền
                  </PromptButton>
                  <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelStudioPlanOrder.bind(null, o.id)}>
                    Hủy
                  </ActionButton>
                </div>
              )}
            </li>
          );
        })}
        {orders.length === 0 && <li className="rounded-2xl bg-white p-8 text-center text-stone-500">Không có đơn nào</li>}
      </ul>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </>
  );
}

/* ---------------- Đơn mở link thư tay ---------------- */

async function LetterOrders({ sp, actor }: { sp: Sp; actor: AuthUserLike }) {
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const status = (FILTERS.find(([v]) => v === loc) ?? FILTERS[0])[2];
  const page = pageParam(sp.trang);
  const canConfirm = hasPermission(actor, "order:confirm");

  const where: Prisma.LetterOrderWhereInput = {
    ...(status && { status }),
    ...(q && {
      OR: [
        { code: { contains: q.toUpperCase() } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { letter: { toName: { contains: q, mode: "insensitive" } } },
      ],
    }),
  };
  const [rows, total] = await Promise.all([
    db.letterOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        code: true,
        amount: true,
        paidAmount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        note: true,
        user: { select: { id: true, email: true } },
        letter: { select: { toName: true } },
      },
    }),
    db.letterOrder.count({ where }),
  ]);
  const orders = rows.slice(0, PAGE);
  const href = (p: number) => `/admin/orders?${new URLSearchParams({ ds: "thu-tay", q, loc, trang: String(p) })}`;

  return (
    <>
      <p className="max-w-3xl text-sm text-stone-600">
        Khách trả một lần để lấy link gửi một lá thư tay. Đủ tiền là link mở được ngay.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Mã đơn, email, người nhận…" q={q} hidden={{ ds: "thu-tay", ...(loc ? { loc } : {}) }} />
        <FilterPills
          options={FILTERS.map(([v, l]) => [v, l] as const)}
          active={loc}
          href={(v) => `/admin/orders?${new URLSearchParams({ ds: "thu-tay", q, loc: v })}`}
        />
        <span className="ml-auto text-sm text-stone-500">{total.toLocaleString("vi-VN")} đơn</span>
      </div>
      <ul className="space-y-3">
        {orders.map((o) => {
          const [label, tone] = STATUS[o.status];
          const partial = o.status === "PENDING" && o.paidAmount ? o.paidAmount : 0;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{o.code}</span>
                  <Pill tone={tone}>{label}</Pill>
                  <b className="text-sm tabular-nums">{formatVnd(o.amount)}</b>
                  {partial > 0 && <Pill tone="red">Mới nhận {formatVnd(partial)}</Pill>}
                </div>
                <p className="mt-0.5 text-sm">
                  {o.letter ? `Thư gửi ${o.letter.toName}` : "Thư đã bị xóa"} ·{" "}
                  <Link href={`/admin/users/${o.user.id}`} className="text-brand hover:underline">
                    {o.user.email}
                  </Link>
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  tạo {dateTimeFmt.format(o.createdAt)}
                  {o.paidAt && ` · trả ${dateTimeFmt.format(o.paidAt)}`}
                  {o.note && ` · ${o.note}`}
                </p>
              </div>
              {o.status === "PENDING" && canConfirm && (
                <div className="flex flex-wrap gap-2">
                  <PromptButton
                    tone="primary"
                    question={`Xác nhận đã nhận ${formatVnd(o.amount - partial)} cho đơn ${o.code}? Link thư mở được ngay.\nGhi chú (VD: mã giao dịch trên sao kê):`}
                    action={confirmLetterOrder.bind(null, o.id)}
                  >
                    <Icon name="check" /> Đã nhận tiền
                  </PromptButton>
                  <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelLetterOrder.bind(null, o.id)}>
                    Hủy
                  </ActionButton>
                </div>
              )}
            </li>
          );
        })}
        {orders.length === 0 && <li className="rounded-2xl bg-white p-8 text-center text-stone-500">Không có đơn nào</li>}
      </ul>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </>
  );
}

/* ---------------- Trả tiền bán ảnh cho thợ ---------------- */

/** Nội dung chuyển khoản không dấu, ngắn (VietQR giới hạn 25 ký tự) */
const payoutNote = (username: string) => `TRA ANH ${username}`.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 25);

async function Payouts() {
  const [due, recent] = await Promise.all([
    db.studioOrder.findMany({
      where: { status: "PAID", payoutAt: null },
      orderBy: { paidAt: "asc" },
      select: {
        id: true,
        code: true,
        amount: true,
        paidAt: true,
        album: {
          select: {
            title: true,
            profile: {
              select: {
                id: true,
                username: true,
                displayName: true,
                bankBin: true,
                bankAccountNo: true,
                bankAccountName: true,
                contactZalo: true,
                user: { select: { email: true } },
              },
            },
          },
        },
      },
    }),
    db.studioOrder.findMany({
      where: { payoutAt: { not: null } },
      orderBy: { payoutAt: "desc" },
      take: 30,
      select: { id: true, code: true, amount: true, payoutAt: true, payoutNote: true, album: { select: { profile: { select: { id: true, displayName: true } } } } },
    }),
  ]);

  type Group = { profile: (typeof due)[number]["album"]["profile"]; orders: typeof due; total: number };
  const groups = new Map<string, Group>();
  for (const o of due) {
    const p = o.album.profile;
    const g = groups.get(p.id) ?? { profile: p, orders: [], total: 0 };
    g.orders.push(o);
    g.total += o.amount;
    groups.set(p.id, g);
  }
  const list = [...groups.values()].sort((a, b) => b.total - a.total);
  const qrs = await Promise.all(
    list.map((g) =>
      g.profile.bankBin && g.profile.bankAccountNo
        ? QRCode.toString(vietQrPayload(g.profile.bankBin, g.profile.bankAccountNo, payoutNote(g.profile.username), g.total), {
            type: "svg",
            margin: 1,
            width: 160,
            errorCorrectionLevel: "M",
          })
        : Promise.resolve(null),
    ),
  );
  const grand = list.reduce((s, g) => s + g.total, 0);

  return (
    <>
      <p className="max-w-3xl text-sm text-stone-600">
        Tiền khách mua ảnh gốc đã về tài khoản của trang. Chuyển lại cho từng thợ (quét mã QR bằng app ngân hàng), rồi bấm <b>Đã chuyển</b>. Chỉ các đơn
        đang hiện trên màn hình được đánh dấu; đơn mới phát sinh sau đó chờ lần trả sau.
      </p>
      <div className="rounded-2xl bg-white p-4 text-sm shadow-sm">
        Tổng còn phải trả: <b className="tabular-nums">{formatVnd(grand)}</b> cho {list.length} thợ ({due.length} đơn)
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((g, i) => {
          const p = g.profile;
          return (
            <Card
              key={p.id}
              title={
                <Link href={`/admin/studio/${p.id}`} className="hover:underline">
                  {p.displayName} <span className="text-sm font-normal text-stone-500">@{p.username}</span>
                </Link>
              }
              action={<b className="tabular-nums">{formatVnd(g.total)}</b>}
            >
              <div className="flex flex-wrap gap-4">
                {qrs[i] ? (
                  <div className="w-40 shrink-0 rounded-lg border border-stone-200 p-1" dangerouslySetInnerHTML={{ __html: qrs[i]! }} />
                ) : (
                  <p className="w-40 shrink-0 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    Thợ chưa nhập tài khoản ngân hàng (mục Hợp đồng › Cài đặt). Liên hệ {p.contactZalo ? `Zalo ${p.contactZalo}` : p.user.email}.
                  </p>
                )}
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  {p.bankBin && (
                    <p>
                      {bankName(p.bankBin)} · <span className="font-mono">{p.bankAccountNo}</span>
                      <br />
                      {p.bankAccountName}
                    </p>
                  )}
                  <p className="text-xs text-stone-500">Nội dung: {payoutNote(p.username)}</p>
                  <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto text-xs text-stone-600">
                    {g.orders.map((o) => (
                      <li key={o.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          <span className="font-mono">{o.code}</span> · {o.album.title}
                        </span>
                        <span className="tabular-nums">{formatVnd(o.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <PromptButton
                  tone="primary"
                  question={`Đã chuyển ${formatVnd(g.total)} cho ${p.displayName}?\nGhi chú (VD: mã giao dịch):`}
                  action={markStudioPayout.bind(null, p.id, g.orders.map((o) => o.id))}
                >
                  <Icon name="check" /> Đã chuyển {formatVnd(g.total)}
                </PromptButton>
              </div>
            </Card>
          );
        })}
      </div>
      {list.length === 0 && (
        <Card>
          <Empty>Không còn khoản nào phải trả cho thợ.</Empty>
        </Card>
      )}

      <Card title="Đã trả gần đây">
        <ul className="divide-y divide-stone-100 text-sm">
          {recent.map((o) => (
            <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <span className="font-mono">{o.code}</span> ·{" "}
                <Link href={`/admin/studio/${o.album.profile.id}`} className="hover:underline">
                  {o.album.profile.displayName}
                </Link>
              </span>
              <span className="text-xs text-stone-500">
                {o.payoutAt && dateTimeFmt.format(o.payoutAt)}
                {o.payoutNote && ` · ${o.payoutNote}`}
              </span>
              <span className="tabular-nums">{formatVnd(o.amount)}</span>
            </li>
          ))}
          {recent.length === 0 && <Empty>Chưa trả khoản nào.</Empty>}
        </ul>
      </Card>
    </>
  );
}

/* ---------------- Đơn nạp Gems (mini game) ---------------- */

const GEM_FILTERS = [
  ["", "Chờ thanh toán"],
  ["da-tra", "Đã thanh toán"],
  ["da-huy", "Đã hủy"],
  ["tat-ca", "Tất cả"],
] as const;

async function GemOrders({ sp, actor }: { sp: Sp; actor: AuthUserLike }) {
  const loc = strParam(sp.loc);
  const q = strParam(sp.q).toLowerCase();
  const want = loc === "da-tra" ? "PAID" : loc === "da-huy" ? "CANCELLED" : loc === "tat-ca" ? null : "PENDING";
  const canConfirm = hasPermission(actor, "order:confirm");
  const all = await listGemOrders({ limit: 2000 });
  const cutoff = orderCutoff().toISOString();
  const orders = all
    .filter((o) => !want || o.status === want)
    .filter((o) => !q || [o.code, o.userEmail, o.userName, o.restaurantName].some((v) => v?.toLowerCase().includes(q)))
    .slice(0, 100);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Mã đơn, email, tên quán…" q={q} hidden={{ ds: "game", ...(loc ? { loc } : {}) }} />
        <FilterPills options={GEM_FILTERS} active={loc} href={(v) => `/admin/orders?${new URLSearchParams({ ds: "game", q, loc: v })}`} />
      </div>
      <ul className="space-y-3">
        {orders.map((o) => (
          <li key={o.code} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{o.code}</span>
                <Pill tone={STATUS[o.status][1]}>{STATUS[o.status][0]}</Pill>
                <span className="text-sm">
                  {o.packName} · <b className="tabular-nums">{formatVnd(o.amount)}</b>
                </span>
                {o.status === "PENDING" && o.createdAt < cutoff && <Pill tone="stone">Quá 3 ngày</Pill>}
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                <Link href={`/admin/users/${o.userId}`} className="text-brand hover:underline">
                  {o.userEmail}
                </Link>{" "}
                · quán {o.restaurantName} · tạo {dateTimeFmt.format(new Date(o.createdAt))}
                {o.paidAt && ` · trả ${dateTimeFmt.format(new Date(o.paidAt))}`}
                {o.note && ` · ${o.note}`}
              </p>
            </div>
            {o.status === "PENDING" && canConfirm && (
              <div className="flex flex-wrap gap-2">
                <ActionButton tone="primary" confirm={`Xác nhận đã nhận ${formatVnd(o.amount)} cho đơn ${o.code}?`} action={confirmGemOrder.bind(null, o.code)}>
                  <Icon name="check" /> Đã nhận tiền
                </ActionButton>
                <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelGemOrder.bind(null, o.code)}>
                  Hủy
                </ActionButton>
              </div>
            )}
          </li>
        ))}
        {orders.length === 0 && <li className="rounded-2xl bg-white p-8 text-center text-stone-500">Không có đơn nào</li>}
      </ul>
    </>
  );
}
