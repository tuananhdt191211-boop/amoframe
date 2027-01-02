import Link from "next/link";
import QRCode from "qrcode";
import { cancelMyOrder, startUpgrade } from "@/app/actions/payment";
import type { Plan } from "@/generated/prisma/enums";
import { getMyWedding, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { ORDER_TTL_MS, isOrderExpired, paymentAccount } from "@/lib/payments";
import { planFeatures, planLabel } from "@/lib/plan-features";
import { getTr } from "@/lib/site-lang-server";
import { moneyIn, type SiteLang } from "@/lib/site-lang";
import { currentPlanPrices } from "@/lib/plan-prices";
import { upgradePrice, upgradesFrom } from "@/lib/plans";
import { supportZalo } from "@/lib/settings";
import { vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";
import { PaymentWatcher } from "./PaymentWatcher";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Nâng cấp gói · Upgrade" };

type Tr = Awaited<ReturnType<typeof getTr>>;

export default async function UpgradePage({ params, searchParams }: PageProps<"/dashboard/[id]/upgrade">) {
  const { id } = await params;
  const { don } = await searchParams;
  const [wedding, t, user] = await Promise.all([getMyWedding(id), getTr(), requireUser()]);
  // Admin (wedding:grant_free) nâng gói không phải trả tiền, xem startUpgrade
  const free = hasPermission(user, "wedding:grant_free");
  const back = `/dashboard/${wedding.id}`;
  const code = typeof don === "string" ? don.slice(0, 20) : null;
  const order = code
    ? await db.order.findFirst({
        where: { code, weddingId: wedding.id },
        select: { code: true, plan: true, amount: true, status: true, paidAmount: true, createdAt: true },
      })
    : null;

  const history = !code ? await db.order.findMany({
    where: {weddingId:wedding.id, userId:user.id, status:{in:["PENDING","PAID"]}},
    orderBy:{createdAt:"desc"},take:8,
    select:{code:true,createdAt:true,plan:true,amount:true,paidAmount:true,status:true},
  }) : [];
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href={back} className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> {wedding.groomName} &amp; {wedding.brideName}
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t("Nâng cấp gói", "Upgrade your plan")}</h1>
        <p className="mt-1 text-sm text-stone-500">
          {t("Đang dùng gói", "Current plan:")} <b>{planLabel(wedding.plan, t.lang)}</b>.{" "}
          {free
            ? t("Tài khoản quản trị được nâng gói miễn phí, không cần thanh toán.", "Admin accounts upgrade for free, no payment needed.")
            : t("Trả một lần cho đám cưới này, không gia hạn.", "Pay once for this wedding, no renewals.")}
        </p>
      </div>
      {history.length > 0 && <section className="card">
        <h2 className="font-semibold">{t("Đơn gần đây","Recent orders")}</h2>
        {history.map(item => <Link key={item.code} className="mt-3 flex flex-wrap justify-between gap-2 border-t border-stone-200 pt-3 text-sm hover:text-brand" href={back+"/upgrade?don="+item.code}>
          <span>{planLabel(item.plan,t.lang)} · <span className="font-mono">{item.code}</span></span>
          <span>{item.status==="PAID"? t("Đã thanh toán","Paid"):isOrderExpired(item.createdAt)?t("Đã hết hạn","Expired"):t("Còn lại","Remaining")} · {moneyIn(t.lang,item.status==="PAID"?item.amount:item.amount-(item.paidAmount??0))} <Icon name="arrowRight" /></span>
        </Link>)}
      </section>}
      {order ? <OrderView current={wedding.plan} order={order} weddingId={wedding.id} back={back} t={t} /> : <PlanPicker weddingId={wedding.id} plan={wedding.plan} free={free} t={t} />}
    </div>
  );
}

async function PlanPicker({ weddingId, plan, free, t }: { weddingId: string; plan: Plan; free: boolean; t: Tr }) {
  const L: SiteLang = t.lang;
  const options = upgradesFrom(plan);
  const account = await paymentAccount();
  const prices = await currentPlanPrices();
  const zalo = await supportZalo();
  if (!options.length)
    return (
      <div className="card text-center">
        <p className="text-lg font-semibold">{t("Bạn đang dùng gói cao nhất", "You are on the top plan")} <Icon name="star" className="fill-current" /></p>
        {zalo && (
          <p className="mt-2 text-sm text-stone-600">
            {t("Cần chỉnh thiệp theo ý? Nhắn Zalo hỗ trợ:", "Want changes to your invitation? Message support on Zalo:")}{" "}
            <a href={zalo.url} target="_blank" rel="noreferrer" className="font-semibold text-brand">
              {zalo.phone}
            </a>
          </p>
        )}
      </div>
    );

  return (
    <>
      {!account && !free && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {t("Thanh toán trực tuyến đang tạm dừng để bảo trì.", "Online payment is paused for maintenance.")}{" "}
          {zalo ? t(`Vui lòng nhắn Zalo ${zalo.phone} để được nâng cấp.`, `Message ${zalo.phone} on Zalo to upgrade.`) : t("Vui lòng quay lại sau.", "Please come back later.")}
        </p>
      )}
      <div className={`grid gap-5 ${options.length > 1 ? "md:grid-cols-2" : ""}`}>
        {options.map((target) => {
          const price = free ? 0 : upgradePrice(prices, plan, target);
          const full = prices[target];
          return (
            <form
              key={target}
              action={startUpgrade.bind(null, weddingId, target)}
              className={`card flex flex-col ${target === "VIP" ? "border-amber-300 bg-white" : ""}`}
            >
              <h2 className="text-xl font-bold">
                <Icon name={target === "VIP" ? "crown" : "star"} />{" "}
                {planLabel(target, L)}
              </h2>
              <p className="mt-2">
                <span className="text-3xl font-bold">{moneyIn(L, price)}</span>
                {price < full && <span className="ml-2 text-sm text-stone-400 line-through">{moneyIn(L, full)}</span>}
              </p>
              {!free && price < full && <p className="text-xs text-stone-500">{t("Chỉ trả phần chênh lệch so với gói hiện tại", "You only pay the difference from your current plan")}</p>}
              <ul className="mt-4 flex-1 space-y-2 text-sm text-stone-700">
                {planFeatures(target, L).map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-emerald-600"><Icon name="check" /></span>
                    {f}
                  </li>
                ))}
              </ul>
              <button disabled={!account && !free} className="btn-primary mt-6 w-full disabled:opacity-50">
                {free ? t("Mở miễn phí", "Unlock for free") : `${t("Thanh toán", "Pay")} ${moneyIn(L, price)}`}
              </button>
            </form>
          );
        })}
      </div>
      {!free && (
        <p className="mt-4 text-center text-xs text-stone-500">
          {t("Trả một lần cho thiệp này, không gia hạn. Trước khi thanh toán, xem", "One payment for this invitation, no renewal. Before paying, see the")}{" "}
          <Link href="/refund-policy" className="underline underline-offset-2 hover:text-stone-700">
            {t("Chính sách hoàn tiền", "refund policy")}
          </Link>{" "}
          {t("và", "and")}{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-stone-700">
            {t("Điều khoản sử dụng", "terms of use")}
          </Link>
          .
        </p>
      )}
    </>
  );
}

type OrderInfo = { code: string; plan: Plan; amount: number; status: string; paidAmount: number | null; createdAt: Date };

async function OrderView({ current, order, weddingId, back, t }: { current: Plan; order: OrderInfo; weddingId: string; back: string; t: Tr }) {
  const L: SiteLang = t.lang;
  const zalo = await supportZalo();
  if (order.status === "PAID")
    return (
      <div className="card text-center">
        <p className="text-4xl"><Icon name="sparkle" /></p>
        <h2 className="mt-2 text-xl font-bold">{t("Đã nâng cấp lên", "Upgraded to")} {planLabel(order.plan, L)}</h2>
        <p className="mt-1 text-sm text-stone-600">{t("Cảm ơn bạn! Mọi quyền lợi của gói đã được mở cho thiệp này.", "Thank you! Every feature of the plan is now unlocked for this invitation.")}</p>
        <Link href={back} className="btn-primary mt-6 inline-block">
          {t("Quay lại sửa thiệp", "Back to your invitation")}
        </Link>
      </div>
    );

  const account = await paymentAccount();
  const expired = isOrderExpired(order.createdAt);
  const obsolete = !upgradesFrom(current).includes(order.plan) || (current !== "FREE" && order.amount !== upgradePrice(await currentPlanPrices(),current,order.plan));
  if (order.status === "CANCELLED" || expired || !account || obsolete)
    return (
      <div className="card text-center">
        <p className="font-semibold">{order.status === "CANCELLED" ? t("Đơn này đã hủy.", "This order was cancelled.") : expired ? t("Đơn này đã hết hạn.", "This order has expired.") : obsolete ? t("Gói hiện tại hoặc giá đã thay đổi. Vui lòng chọn lại gói.", "Your plan or price has changed. Please select a plan again.") : t("Thanh toán đang tạm dừng.", "Payments are paused.")}</p>
        <p className="mt-1 text-sm text-stone-600">
          {t("Nếu bạn đã chuyển khoản cho mã", "If you already transferred money for code")} <b>{order.code}</b>,{" "}
          {zalo
            ? t(`đừng lo: nhắn Zalo ${zalo.phone} kèm ảnh biên lai để được kích hoạt.`, `don't worry: message ${zalo.phone} on Zalo with the receipt and we will activate it.`)
            : t("đừng lo: liên hệ hỗ trợ kèm ảnh biên lai để được kích hoạt.", "don't worry: contact support with the receipt and we will activate it.")}
        </p>
        <Link href={`${back}/upgrade`} className="btn-secondary mt-5 inline-block">
          {t("Chọn lại gói", "Choose a plan again")}
        </Link>
      </div>
    );

  const remaining = order.amount - (order.paidAmount ?? 0);
  const qr = await QRCode.toString(vietQrPayload(account.bin, account.account, order.code, remaining), {
    type: "svg",
    margin: 1,
    width: 240,
    errorCorrectionLevel: "M",
  });
  const rows: [string, string, boolean][] = [
    [t("Ngân hàng", "Bank"), account.bank, false],
    [t("Số tài khoản", "Account number"), account.account, true],
    [t("Chủ tài khoản", "Account holder"), account.holder, false],
    [t("Số tiền", "Amount"), moneyIn(L, remaining), false],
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
          {t("Nâng cấp", "Upgrade to")} {planLabel(order.plan, L)} · {moneyIn(L, order.amount)}
        </h2>
        <p className="mt-1 text-sm text-stone-500">{t("Quét mã để app tự điền. Chuyển tay thì nhập đúng nội dung bên dưới.", "Scan to fill everything in. If you type it by hand, use exactly the description below.")}</p>
        <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>{t("Còn phải chuyển","Balance due")}</span>
            <strong className="text-xl">{moneyIn(L,remaining)}</strong>
          </div>
          <progress className="my-2 block h-1.5 w-full accent-emerald-700" aria-label={t("Đã nhận","Received")} max={order.amount} value={order.paidAmount??0}/>
          <p>{t("Đã nhận","Received")} {moneyIn(L,order.paidAmount??0)} · {t("Hạn chuyển","Due by")} {new Intl.DateTimeFormat(L==="vi"?"vi-VN":"en-GB",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(order.createdAt.getTime()+ORDER_TTL_MS)} (GMT+7)</p>
        </div>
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
          <Icon name="warning" /> {t("Giữ nguyên nội dung", "Keep the description")} <b>{order.code}</b>{" "}
          {t("để hệ thống nhận ra khoản chuyển của bạn.", "so we can match your transfer.")}
        </p>
        <div className="mt-5">
          <PaymentWatcher code={order.code} initialPaid={order.paidAmount ?? 0} />
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4 text-sm">
          <p className="text-stone-500">
            {t("Quá 10 phút chưa cập nhật?", "Not updated after 10 minutes?")}{" "}
            {zalo ? (
              <a href={zalo.url} target="_blank" rel="noreferrer" className="font-semibold text-brand">
                {t("Nhắn Zalo", "Message on Zalo")} {zalo.phone}
              </a>
            ) : (
              t("Chúng tôi sẽ đối soát và kích hoạt trong ngày.", "We will check and activate it within the day.")
            )}
          </p>
          {!order.paidAmount && <form action={cancelMyOrder.bind(null, weddingId, order.code)}>
            <button className="text-stone-500 hover:text-red-600">{t("Hủy, chọn gói khác", "Cancel, pick another plan")}</button>
          </form>}
        </div>
      </div>
    </div>
  );
}
