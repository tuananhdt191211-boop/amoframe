import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { cancelMyStudioPlanOrder, startStudioPlan } from "@/app/actions/studio-plan";
import { PaymentWatcher } from "@/app/dashboard/[id]/upgrade/PaymentWatcher";
import { Icon } from "@/components/MenuIcon";
import type { StudioPlanOrder } from "@/generated/prisma/client";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { isOrderExpired, paymentAccount } from "@/lib/payments";
import { hasPermission } from "@/lib/permissions";
import { currentStudioPrices } from "@/lib/plan-prices";
import { supportZalo } from "@/lib/settings";
import { moneyIn } from "@/lib/site-lang";
import { getTr } from "@/lib/site-lang-server";
import { STUDIO_PLANS, STUDIO_PLAN_KEYS, STUDIO_TERMS, activeStudioPlan, studioPlanAmount } from "@/lib/studio-plans";
import { DEFAULT_STORAGE_GB, formatBytes, isCreatorRole, storageLimitOf } from "@/lib/studio-tags";
import { vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";

export const metadata = { title: "Gói Studio · Studio plan" };

type Tr = Awaited<ReturnType<typeof getTr>>;

const dateIn = (d: Date, t: Tr) =>
  d.toLocaleDateString(t.lang === "en" ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: t.lang === "en" ? "short" : "2-digit", year: "numeric" });
const termLabel = (months: number, t: Tr) => (months === 12 ? t("1 năm", "1 year") : t("1 tháng", "1 month"));

/** Chủ Studio xem dung lượng đang dùng, mua hoặc gia hạn gói; ?don=<mã> là màn hình chuyển khoản */
export default async function StudioPlanPage({ searchParams }: PageProps<"/dashboard/studio/plan">) {
  const [user, { don }, t] = await Promise.all([requireUser(), searchParams, getTr()]);
  const profile = await db.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, role: true, storageBytes: true, storageLimitGb: true, studioPlan: true, studioPlanUntil: true },
  });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  const order = typeof don === "string" ? await db.studioPlanOrder.findFirst({ where: { code: don.slice(0, 20), profileId: profile.id } }) : null;

  const active = activeStudioPlan(profile);
  const limit = storageLimitOf(profile);
  const pct = Math.min(100, (Number(profile.storageBytes) / Number(limit)) * 100);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio" className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> Creator Studio
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t("Gói dung lượng Studio", "Studio storage plan")}</h1>
        <p className="mt-1 text-sm text-stone-500">
          {active ? (
            <>
              {t("Đang dùng", "You are on")} <b>{STUDIO_PLANS[active].label}</b> {t("đến", "until")} <b>{dateIn(profile.studioPlanUntil!, t)}</b>.
            </>
          ) : (
            t("Đang dùng mức miễn phí. Mọi công cụ Studio đều miễn phí, gói trả phí chỉ thêm chỗ chứa ảnh và video.", "You are on the free tier. Every Studio tool is free; a paid plan only adds room for photos and videos.")
          )}
        </p>
      </div>

      {order ? (
        <OrderView order={order} until={profile.studioPlanUntil} t={t} />
      ) : (
        <>
          <section className="card">
            <p className="text-sm">
              <b className="text-lg tabular-nums">{formatBytes(profile.storageBytes)}</b> {t("trên", "of")} {formatBytes(limit)}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-label={t("Dung lượng đã dùng", "Storage used")} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full ${pct > 90 ? "bg-red-500" : "bg-rose-500"}`} style={{ width: `${Math.max(pct, 1)}%` }} />
            </div>
            {hasPermission(user, "studio:manage") && (
              <p className="mt-3 text-sm text-stone-600">
                {t("Tài khoản quản trị mở dung lượng miễn phí ở", "Admin accounts can open storage for free in")}{" "}
                <Link href={`/admin/studio/${profile.id}`} className="font-semibold text-brand hover:underline">
                  {t("trang quản trị Studio", "the Studio admin page")}
                </Link>
                .
              </p>
            )}
          </section>
          <PlanPicker active={active} t={t} />
        </>
      )}
    </div>
  );
}

async function PlanPicker({ active, t }: { active: ReturnType<typeof activeStudioPlan>; t: Tr }) {
  const [prices, account, zalo] = await Promise.all([currentStudioPrices(), paymentAccount(), supportZalo()]);
  const options = STUDIO_PLAN_KEYS.filter((k) => !active || STUDIO_PLANS[k].rank >= STUDIO_PLANS[active].rank);
  return (
    <>
      {!account && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {t("Thanh toán trực tuyến đang tạm dừng để bảo trì.", "Online payment is paused for maintenance.")}{" "}
          {zalo ? t(`Vui lòng nhắn Zalo ${zalo.phone} để được nâng cấp.`, `Message ${zalo.phone} on Zalo to upgrade.`) : t("Vui lòng quay lại sau.", "Please come back later.")}
        </p>
      )}
      <div className={`grid gap-5 ${options.length > 1 ? "md:grid-cols-2" : ""}`}>
        {options.map((plan) => (
          <section key={plan} className="card flex flex-col">
            <h2 className="text-xl font-bold">{STUDIO_PLANS[plan].label}</h2>
            <p className="mt-1 text-sm text-stone-600">
              {t(`${STUDIO_PLANS[plan].gb}GB cho ảnh và video`, `${STUDIO_PLANS[plan].gb}GB for photos and videos`)}
              {active === plan && ` · ${t("gói hiện tại", "current plan")}`}
            </p>
            <p className="mt-3">
              <span className="text-3xl font-bold">{moneyIn(t.lang, prices[plan])}</span> <span className="text-sm text-stone-500">/ {t("tháng", "month")}</span>
            </p>
            <div className="mt-5 grid gap-2">
              {STUDIO_TERMS.map(({ months, pay }) => (
                <form key={months} action={startStudioPlan.bind(null, plan, months)}>
                  <button disabled={!account} className={`${months === 12 ? "btn-primary" : "btn-secondary"} w-full justify-center disabled:opacity-50`}>
                    {active === plan ? t("Gia hạn", "Renew") : t("Mua", "Buy")} {termLabel(months, t)} · {moneyIn(t.lang, studioPlanAmount(prices, plan, months))}
                  </button>
                  {months > pay && <p className="mt-1 text-center text-xs text-stone-500">{t(`Chỉ tính tiền ${pay} tháng`, `Pay for ${pay} months only`)}</p>}
                </form>
              ))}
            </div>
          </section>
        ))}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone-600">
        <li>{t("Trả trước bằng chuyển khoản, không tự động gia hạn.", "Prepaid by bank transfer, no automatic renewal.")}</li>
        <li>{t("Gia hạn sớm thì thời gian mới cộng tiếp vào hạn đang có.", "Renew early and the new time is added to your current end date.")}</li>
        {active === "PRO" && <li>{t("Lên Studio Max: số ngày Pro còn lại được quy đổi theo giá và cộng vào hạn Max.", "Moving to Studio Max: your remaining Pro days are converted by price and added to Max.")}</li>}
        <li>
          {t(
            `Hết hạn, Studio về ${DEFAULT_STORAGE_GB}GB: ảnh và album cũ vẫn giữ, chỉ tạm không tải thêm được nếu đang dùng quá mức này.`,
            `When it ends, your Studio goes back to ${DEFAULT_STORAGE_GB}GB: photos and albums stay, you just cannot upload more while over that.`,
          )}
        </li>
      </ul>
      <p className="text-xs text-stone-500">
        {t("Trước khi thanh toán, xem", "Before paying, see the")}{" "}
        <Link href="/terms#goi-tra-phi" className="underline underline-offset-2 hover:text-stone-700">
          {t("Điều khoản sử dụng", "terms of use")}
        </Link>{" "}
        {t("và", "and")}{" "}
        <Link href="/refund-policy" className="underline underline-offset-2 hover:text-stone-700">
          {t("Chính sách hoàn tiền", "refund policy")}
        </Link>
        .
      </p>
    </>
  );
}

async function OrderView({ order, until, t }: { order: StudioPlanOrder; until: Date | null; t: Tr }) {
  const [account, zalo] = await Promise.all([paymentAccount(), supportZalo()]);
  const again = (
    <Link href="/dashboard/studio/plan" className="btn-secondary mt-5 inline-block">
      {t("Chọn lại gói", "Choose a plan again")}
    </Link>
  );
  if (order.status === "PAID")
    return (
      <div className="card text-center">
        <h2 className="text-xl font-bold">{t("Đã nhận thanh toán", "Payment received")}</h2>
        <p className="mt-1 text-sm text-stone-600">
          {STUDIO_PLANS[order.plan].label} · {termLabel(order.months, t)}.{until && ` ${t("Gói của bạn dùng được đến", "Your plan runs until")} ${dateIn(until, t)}.`}
        </p>
        <Link href="/dashboard/studio" className="btn-primary mt-6 inline-block">
          {t("Về Studio", "Back to Studio")}
        </Link>
      </div>
    );
  if (order.status === "CANCELLED" || isOrderExpired(order.createdAt) || !account)
    return (
      <div className="card text-center">
        <p className="font-semibold">{order.status === "CANCELLED" ? t("Đơn này đã hủy.", "This order was cancelled.") : t("Đơn này đã hết hạn.", "This order has expired.")}</p>
        <p className="mt-1 text-sm text-stone-600">
          {t("Nếu bạn đã chuyển khoản cho mã", "If you already transferred money for code")} <b>{order.code}</b>,{" "}
          {zalo
            ? t(`nhắn Zalo ${zalo.phone} kèm ảnh biên lai để được kích hoạt.`, `message ${zalo.phone} on Zalo with the receipt and we will activate it.`)
            : t("liên hệ hỗ trợ kèm ảnh biên lai để được kích hoạt.", "contact support with the receipt and we will activate it.")}
        </p>
        {again}
      </div>
    );

  const remaining = order.amount - (order.paidAmount ?? 0);
  const qr = await QRCode.toString(vietQrPayload(account.bin, account.account, order.code, remaining), { type: "svg", margin: 1, width: 240, errorCorrectionLevel: "M" });
  const rows: [string, string, boolean][] = [
    [t("Ngân hàng", "Bank"), account.bank, false],
    [t("Số tài khoản", "Account number"), account.account, true],
    [t("Chủ tài khoản", "Account holder"), account.holder, false],
    [t("Số tiền", "Amount"), moneyIn(t.lang, remaining), false],
    [t("Nội dung", "Description"), order.code, true],
  ];
  return (
    <div className="card grid gap-8 md:grid-cols-[auto_1fr]">
      <div className="text-center">
        <div
          className="mx-auto w-60 rounded-xl border border-stone-200 bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
          // SVG do thư viện qrcode sinh từ nội dung VietQR
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <p className="mt-2 text-xs text-stone-500">{t("Mở app ngân hàng → Quét mã QR", "Open your banking app → Scan QR")}</p>
      </div>
      <div>
        <h2 className="text-lg font-semibold">
          {STUDIO_PLANS[order.plan].label} · {termLabel(order.months, t)} · {moneyIn(t.lang, order.amount)}
        </h2>
        <dl className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
          {rows.map(([k, v, copy]) => (
            <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-stone-500">{k}</dt>
              <dd className="flex items-center gap-2 text-right font-semibold">
                <span className={v === order.code ? "font-mono text-base text-brand" : ""}>{v}</span>
                {copy && <CopyButton text={v} label={t("Chép", "Copy")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 px-2.5 !py-0.5 text-stone-500" />}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-amber-800">
          <Icon name="warning" /> {t("Giữ nguyên nội dung", "Keep the description")} <b>{order.code}</b> {t("để hệ thống nhận ra khoản chuyển của bạn.", "so we can match your transfer.")}
        </p>
        <div className="mt-5">
          <PaymentWatcher code={order.code} initialPaid={order.paidAmount ?? 0} statusUrl={`/api/studio/goi/${order.code}`} />
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4 text-sm">
          {zalo && (
            <a href={zalo.url} target="_blank" rel="noreferrer" className="font-semibold text-brand">
              {t("Cần hỗ trợ? Nhắn Zalo", "Need help? Message on Zalo")} {zalo.phone}
            </a>
          )}
          <form action={cancelMyStudioPlanOrder.bind(null, order.code)}>
            <button className="text-stone-500 hover:text-red-600">{t("Hủy, chọn gói khác", "Cancel, pick another plan")}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
