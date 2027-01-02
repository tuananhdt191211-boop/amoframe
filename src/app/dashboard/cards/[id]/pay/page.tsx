import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { startLetterPayment } from "@/app/actions/letter-cards";
import { PaymentWatcher } from "@/app/dashboard/[id]/upgrade/PaymentWatcher";
import { CARD_TEMPLATES, getCardTemplate } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { Icon } from "@/components/MenuIcon";
import type { LetterOrder } from "@/generated/prisma/client";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { LETTER_TEXT, letterUrl } from "@/lib/letter-cards";
import { isOrderExpired, paymentAccount } from "@/lib/payments";
import { currentLetterPrice } from "@/lib/plan-prices";
import { supportZalo } from "@/lib/settings";
import { moneyIn } from "@/lib/site-lang";
import { getTr } from "@/lib/site-lang-server";
import { vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";
import { ShareLetter } from "../../ShareLetter";

export const metadata: Metadata = { title: "Lấy link gửi thư" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/new)
export const instant = false;

type Tr = Awaited<ReturnType<typeof getTr>>;

/** Trả tiền một lần để mở link gửi của lá thư; ?don=<mã> là màn hình chuyển khoản. Đã trả thì hiện link. */
export default async function LetterPayPage({ params, searchParams }: PageProps<"/dashboard/cards/[id]/pay">) {
  const [{ id }, { don }, user, t] = await Promise.all([params, searchParams, requireUser(), getTr()]);
  const card = await db.letterCard.findFirst({ where: { id, userId: user.id }, select: { slug: true, templateId: true, paidAt: true, ...LETTER_TEXT } });
  if (!card) notFound();
  const { slug, templateId, paidAt, ...text } = card;
  const order = !paidAt && typeof don === "string" ? await db.letterOrder.findFirst({ where: { code: don.slice(0, 20), letterId: id, userId: user.id } }) : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/dashboard/cards/${id}`} className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> {t("Sửa thư", "Edit letter")}
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t(`Thư gửi ${text.toName}`, `Letter to ${text.toName}`)}</h1>
      </div>
      <div className="grid items-start gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8">
        <div className="mx-auto w-40 overflow-hidden rounded-xl shadow-md md:w-full" aria-hidden>
          <LetterCard template={getCardTemplate(templateId) ?? CARD_TEMPLATES[0]} text={text} thumb />
        </div>
        {paidAt ? (
          <section className="card" role="status">
            <h2 className="text-xl font-bold">{t("Thư đã sẵn sàng để gửi", "Your letter is ready to send")}</h2>
            <p className="mt-1 text-sm text-stone-600">
              {t("Ai có link này đều đọc được thư, nên chỉ gửi cho người nhận. Sửa thư sau này không mất thêm tiền.", "Anyone with this link can read the letter, so only send it to the recipient. Editing it later costs nothing.")}
            </p>
            <ShareLetter url={letterUrl(slug)} />
          </section>
        ) : order ? (
          <OrderView order={order} letterId={id} t={t} />
        ) : (
          <Offer letterId={id} t={t} />
        )}
      </div>
    </div>
  );
}

async function Offer({ letterId, t }: { letterId: string; t: Tr }) {
  const [price, account, zalo] = await Promise.all([currentLetterPrice(), paymentAccount(), supportZalo()]);
  return (
    <section className="card">
      <p className="text-3xl font-bold">{price ? moneyIn(t.lang, price) : t("Miễn phí", "Free")}</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-600">
        <li>{t("Trả một lần cho lá thư này, link không có hạn dùng.", "Pay once for this letter, the link does not expire.")}</li>
        <li>{t("Có intro 3D và nhạc nền, không có quảng cáo.", "With the 3D intro and music, no ads.")}</li>
        <li>{t("Sửa lời thư, đổi mẫu, đổi nhạc sau khi gửi không mất thêm tiền.", "Change the words, design or music later at no extra cost.")}</li>
      </ul>
      {!account && price > 0 && (
        <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {t("Thanh toán trực tuyến đang tạm dừng để bảo trì. Thư của bạn đã được lưu.", "Online payment is paused for maintenance. Your letter is saved.")}{" "}
          {zalo ? t(`Vui lòng nhắn Zalo ${zalo.phone} để được mở link.`, `Message ${zalo.phone} on Zalo to unlock the link.`) : t("Vui lòng quay lại sau.", "Please come back later.")}
        </p>
      )}
      <form action={startLetterPayment.bind(null, letterId)} className="mt-5">
        <button disabled={!account && price > 0} className="btn-primary w-full justify-center disabled:opacity-50 sm:w-auto">
          {price ? t("Thanh toán và lấy link", "Pay and get the link") : t("Lấy link gửi", "Get the link")}
        </button>
      </form>
      <p className="mt-4 text-xs text-stone-500">
        {t("Trước khi thanh toán, xem", "Before paying, see the")}{" "}
        <Link href="/refund-policy" className="underline underline-offset-2 hover:text-stone-700">
          {t("Chính sách hoàn tiền", "refund policy")}
        </Link>
        .
      </p>
    </section>
  );
}

async function OrderView({ order, letterId, t }: { order: LetterOrder; letterId: string; t: Tr }) {
  const [account, zalo] = await Promise.all([paymentAccount(), supportZalo()]);
  if (order.status !== "PENDING" || isOrderExpired(order.createdAt) || !account)
    return (
      <section className="card">
        <p className="font-semibold">{order.status === "CANCELLED" ? t("Đơn này đã hủy.", "This order was cancelled.") : t("Đơn này đã hết hạn.", "This order has expired.")}</p>
        <p className="mt-1 text-sm text-stone-600">
          {t("Nếu bạn đã chuyển khoản cho mã", "If you already transferred money for code")} <b>{order.code}</b>,{" "}
          {zalo ? t(`nhắn Zalo ${zalo.phone} kèm ảnh biên lai để được mở link.`, `message ${zalo.phone} on Zalo with the receipt.`) : t("liên hệ hỗ trợ kèm ảnh biên lai để được mở link.", "contact support with the receipt.")}
        </p>
        <form action={startLetterPayment.bind(null, letterId)} className="mt-5">
          <button className="btn-secondary">{t("Tạo mã mới", "Get a new code")}</button>
        </form>
      </section>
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
    <section className="card grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div className="text-center">
        <div
          className="mx-auto w-60 rounded-xl border border-stone-200 bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
          // SVG do thư viện qrcode sinh từ nội dung VietQR
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <p className="mt-2 text-xs text-stone-500">{t("Mở app ngân hàng, quét mã QR", "Open your banking app and scan the QR")}</p>
      </div>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">{t(`Chuyển ${moneyIn(t.lang, remaining)} để lấy link gửi`, `Transfer ${moneyIn(t.lang, remaining)} to get the link`)}</h2>
        <dl className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
          {rows.map(([k, v, copy]) => (
            <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="shrink-0 text-stone-500">{k}</dt>
              <dd className="flex min-w-0 items-center gap-2 text-right font-semibold">
                <span className={v === order.code ? "font-mono text-base text-brand" : ""}>{v}</span>
                {copy && <CopyButton text={v} label={t("Chép", "Copy")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 shrink-0 px-2.5 !py-0.5 text-stone-500" />}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-amber-800">
          <Icon name="warning" /> {t("Giữ nguyên nội dung", "Keep the description")} <b>{order.code}</b> {t("để hệ thống nhận ra khoản chuyển của bạn.", "so we can match your transfer.")}
        </p>
        <div className="mt-5">
          <PaymentWatcher code={order.code} initialPaid={order.paidAmount ?? 0} statusUrl={`/api/thu-tay/don/${order.code}`} />
        </div>
        {zalo && (
          <a href={zalo.url} target="_blank" rel="noreferrer" className="mt-5 inline-block text-sm font-semibold text-brand">
            {t("Cần hỗ trợ? Nhắn Zalo", "Need help? Message on Zalo")} {zalo.phone}
          </a>
        )}
      </div>
    </section>
  );
}
