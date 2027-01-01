import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { setWeddingHidden, setWeddingPlan } from "@/app/actions/admin";
import { requirePermission } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { GrantFreeButton, RevokeFreeButton } from "./GrantFreeButton";
import { db } from "@/lib/db";
import { currentPlanPrices } from "@/lib/plan-prices";
import { upgradePrice, upgradesFrom } from "@/lib/plans";
import { TIME_ZONE } from "@/lib/site";
import { getTemplate, isTemplateId } from "@/templates";
import { ActionButton } from "../ActionButton";
import { Pagination, PlanBadge, Pill, SearchBox, pageParam, strParam } from "../ui";
import { UpgradeButton } from "./UpgradeButton";

export const metadata = { title: "Thiệp cưới" };

const PAGE = 25;
const date = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, dateStyle: "short" });

export default async function AdminWeddingsPage({ searchParams }: PageProps<"/admin/invitations">) {
  const actor = await requirePermission("wedding:read");
  const sp = await searchParams;
  const q = strParam(sp.q);
  const filter = strParam(sp.loc); // "" | "premium" | "free" | "an"
  // Lọc theo mẫu (từ trang Mẫu thiệp); id không có trong danh sách mẫu thì bỏ qua
  const mau = isTemplateId(strParam(sp.mau)) ? strParam(sp.mau) : "";
  const page = pageParam(sp.trang);

  const where: Prisma.WeddingWhereInput = {
    ...(q && {
      OR: [
        { id: q },
        { slug: { contains: q, mode: "insensitive" } },
        { groomName: { contains: q, mode: "insensitive" } },
        { brideName: { contains: q, mode: "insensitive" } },
        { owner: { email: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(filter === "premium" && { plan: "PREMIUM" }),
    ...(filter === "vip" && { plan: "VIP" }),
    ...(filter === "free" && { plan: "FREE" }),
    ...(filter === "an" && { hiddenAt: { not: null } }),
    ...(mau && { templateId: mau }),
  };
  const [rows, total, prices] = await Promise.all([
    db.wedding.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true,
        slug: true,
        groomName: true,
        brideName: true,
        templateId: true,
        plan: true,
        publicBypassPayment: true,
        planGrantNote: true,
        hiddenAt: true,
        eventDate: true,
        createdAt: true,
        owner: { select: { id: true, email: true } },
        _count: { select: { photos: true, rsvps: true } },
      },
    }),
    db.wedding.count({ where }),
    currentPlanPrices(),
  ]);
  const weddings = rows.slice(0, PAGE);
  const href = (p: number) => `/admin/invitations?${new URLSearchParams({ q, loc: filter, mau, trang: String(p) })}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Thiệp cưới</h1>
        <span className="text-sm text-stone-500">{total.toLocaleString("vi-VN")} thiệp</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Tên cô dâu/chú rể, slug, email chủ thiệp…" q={q} hidden={{ ...(filter && { loc: filter }), ...(mau && { mau }) }} />
        <div className="flex flex-wrap gap-1 whitespace-nowrap text-sm">
          {[
            ["", "Tất cả"],
            ["premium", "Premium"],
            ["vip", "VIP"],
            ["free", "Miễn phí"],
            ["an", "Đã ẩn"],
          ].map(([v, label]) => (
            <Link
              key={v}
              href={`/admin/invitations?${new URLSearchParams({ q, loc: v, mau })}`}
              className={`rounded-full px-3 py-1 ${filter === v ? "bg-stone-900 text-white" : "bg-white text-stone-600"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        {mau && (
          <Link
            href={`/admin/invitations?${new URLSearchParams({ q, loc: filter })}`}
            className="rounded-full bg-stone-900 px-3 py-1 text-sm text-white"
            title="Bỏ lọc theo mẫu"
          >
            Mẫu: {getTemplate(mau).name} <Icon name="close" />
          </Link>
        )}
      </div>

      <ul className="space-y-3">
        {weddings.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <a href={`/invite/${w.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                  {w.groomName} &amp; {w.brideName}
                </a>
                <PlanBadge plan={w.plan} />
                {w.publicBypassPayment && <Pill tone="green">{w.planGrantNote ? `Miễn phí: ${w.planGrantNote}` : "Cấp miễn phí"}</Pill>}
                {w.hiddenAt && <Pill tone="red">Đã ẩn</Pill>}
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                /{w.slug} ·{" "}
                <Link href={`/admin/invitations?mau=${w.templateId}`} className="hover:underline" title="Các thiệp dùng mẫu này">
                  {getTemplate(w.templateId).name}
                </Link>{" "}
                · cưới {date.format(w.eventDate)} · {w._count.photos} ảnh · {w._count.rsvps}{" "}
                RSVP · tạo {date.format(w.createdAt)}
              </p>
              <Link href={`/admin/users/${w.owner.id}`} className="text-xs text-brand hover:underline">
                {w.owner.email}
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasPermission(actor, "wedding:edit_any") && (
                <Link
                  href={`/dashboard/${w.id}`}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Sửa thiệp
                </Link>
              )}
              {hasPermission(actor, "wedding:grant_free") && (
                <>
                  {(w.plan === "FREE" || !w.publicBypassPayment) && (
                    <GrantFreeButton weddingId={w.id} to="PREMIUM" label={`${w.groomName} & ${w.brideName}`} />
                  )}
                  {(w.plan !== "VIP" || !w.publicBypassPayment) && (
                    <GrantFreeButton weddingId={w.id} to="VIP" label={`${w.groomName} & ${w.brideName}`} />
                  )}
                  {w.publicBypassPayment && <RevokeFreeButton weddingId={w.id} />}
                </>
              )}
              {hasPermission(actor, "order:confirm") && (
                <>
                  {upgradesFrom(w.plan).map((p) => (
                    <UpgradeButton key={p} weddingId={w.id} to={p} amount={upgradePrice(prices, w.plan, p)} label={`${w.groomName} & ${w.brideName}`} />
                  ))}
                  {w.plan !== "FREE" && !w.publicBypassPayment && (
                    <ActionButton
                      confirm="Hạ thiệp này về gói Miễn phí? (Đơn đã thanh toán vẫn được giữ trong lịch sử)"
                      action={setWeddingPlan.bind(null, w.id, "FREE", "")}
                    >
                      Hạ về Miễn phí
                    </ActionButton>
                  )}
                </>
              )}
              {hasPermission(actor, "wedding:hide") &&
                (w.hiddenAt ? (
                  <ActionButton action={setWeddingHidden.bind(null, w.id, false)}>Hiện lại</ActionButton>
                ) : (
                  <ActionButton
                    tone="danger"
                    confirm="Ẩn thiệp này? Khách mở link sẽ thấy trang không tồn tại."
                    action={setWeddingHidden.bind(null, w.id, true)}
                  >
                    Ẩn thiệp
                  </ActionButton>
                ))}
            </div>
          </li>
        ))}
        {weddings.length === 0 && <li className="rounded-2xl bg-white p-10 text-center text-stone-500">Không tìm thấy thiệp nào</li>}
      </ul>
      <Pagination page={page} hasMore={rows.length > PAGE} href={href} />
    </div>
  );
}
