import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { cancelStudioUnlock } from "@/app/actions/studio";
import { PaymentWatcher } from "@/app/dashboard/[id]/upgrade/PaymentWatcher";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { GallerySkeleton } from "@/components/studio/StudioServer";
import { db } from "@/lib/db";
import { isOrderExpired, paymentAccount } from "@/lib/payments";
import { supportZalo } from "@/lib/settings";
import { formatVnd } from "@/lib/plans";
import { readVisitorId } from "@/lib/studio-access";
import { vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { getTr } from "@/lib/site-lang-server";

// Mã QR theo từng đơn của từng trình duyệt: không prerender
export const instant = false;

export const metadata: Metadata = { title: "Mở khóa tải bản gốc", robots: { index: false, follow: false } };

/** Đơn của chính trình duyệt này (cookie `vid`); trong Suspense vì đọc cookie */
async function Checkout({ code, back }: { code: string; back: string }) {
  const [vid, t] = await Promise.all([readVisitorId(), getTr()]);
  const order = vid
    ? await db.studioOrder.findFirst({
        where: { code, visitorId: vid },
        select: { code: true, amount: true, paidAmount: true, status: true, createdAt: true, album: { select: { title: true } } },
      })
    : null;
  if (!order) notFound();

  if (order.status === "PAID") {
    return (
      <div className="card text-center">
        <p className="text-4xl"><Icon name="sparkle" /></p>
        <h1 className="mt-3 text-xl font-normal">{t("Đã mở khóa tải bản gốc", "Original downloads unlocked")}</h1>
        <p className="mt-1 text-sm text-stone-600">{t(`Mở từng ảnh trong album ${order.album.title} và bấm`, `Open each photo in the album ${order.album.title} and tap`)} “<Icon name="download" /> {t("Tải bản gốc", "Download original")}”.</p>
        <Link href={back} className="btn-primary mt-5">
          {t("Về album", "Back to album")}
        </Link>
      </div>
    );
  }

  const [account, zalo] = await Promise.all([paymentAccount(), supportZalo()]);
  if (order.status === "CANCELLED" || isOrderExpired(order.createdAt) || !account) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{order.status === "CANCELLED" ? t("Đơn này đã hủy.", "This order was cancelled.") : t("Đơn này đã hết hạn.", "This order has expired.")}</p>
        <p className="mt-1 text-sm text-stone-600">
          {t("Nếu bạn đã chuyển khoản cho mã", "If you already paid for code")} <b>{order.code}</b>,{" "}
          {zalo ? t(`nhắn Zalo ${zalo.phone} kèm ảnh biên lai`, `message ${zalo.phone} on Zalo with a photo of the receipt`) : t("liên hệ hỗ trợ kèm ảnh biên lai", "contact support with a photo of the receipt")}.
        </p>
        <Link href={back} className="btn-secondary mt-5">
          {t("Về album", "Back to album")}
        </Link>
      </div>
    );
  }

  const remaining = order.amount - (order.paidAmount ?? 0);
  const qr = await QRCode.toString(vietQrPayload(account.bin, account.account, order.code, remaining), {
    type: "svg",
    margin: 1,
    width: 240,
    errorCorrectionLevel: "M",
  });
  const NOTE = t("Nội dung", "Transfer note");
  const rows: [string, string, boolean][] = [
    [t("Ngân hàng", "Bank"), account.bank, false],
    [t("Số tài khoản", "Account number"), account.account, true],
    [t("Chủ tài khoản", "Account holder"), account.holder, false],
    [t("Số tiền", "Amount"), formatVnd(remaining), false],
    [NOTE, order.code, true],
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
        <h1 className="text-lg font-normal">
          {t("Mở khóa tải bản gốc", "Unlock original downloads")} · {formatVnd(order.amount)}
        </h1>
        <p className="mt-1 text-sm text-stone-500">{t(`Album ${order.album.title}. Quét mã để app tự điền, chuyển tay thì nhập đúng nội dung.`, `Album ${order.album.title}. Scan to fill in automatically; if you type it by hand, use the exact transfer note.`)}</p>
        <dl className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
          {rows.map(([k, v, copy]) => (
            <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-stone-500">{k}</dt>
              <dd className="flex items-center gap-2 text-right font-semibold">
                <span className={k === NOTE ? "font-mono text-base text-brand" : ""}>{v}</span>
                {copy && <CopyButton text={v} label={t("Chép", "Copy")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 px-2.5 !py-0.5 text-stone-500" />}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-amber-800">
          <Icon name="warning" /> {t("Giữ nguyên nội dung", "Keep the note exactly")} <b>{order.code}</b>.{" "}
          {t("Quyền tải gắn với trình duyệt này, hãy mở album bằng chính trình duyệt đang dùng.", "The download right belongs to this browser, so open the album in this same browser.")}
        </p>
        <div className="mt-5">
          <PaymentWatcher code={order.code} initialPaid={order.paidAmount ?? 0} statusUrl={`/api/studio/don/${order.code}`} />
        </div>
        <form action={cancelStudioUnlock.bind(null, order.code)} className="mt-6 border-t border-stone-100 pt-4 text-right text-sm">
          <button className="text-stone-500 hover:text-red-600">{t("Hủy đơn", "Cancel order")}</button>
        </form>
      </div>
    </div>
  );
}

export default async function StudioUnlockPage({ params, searchParams }: PageProps<"/studio/[username]/[slug]/unlock">) {
  const [{ username, slug }, sp] = await Promise.all([params, searchParams]);
  const code = typeof sp.don === "string" && /^WDS[A-Z0-9]{6}$/.test(sp.don) ? sp.don : null;
  if (!code) notFound();
  const back = `/studio/${username}/${slug}`;
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="kham-pha" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16 pt-10">
        <Link href={back} className="text-sm font-semibold text-rose-600 hover:underline">
          <Icon name="arrowLeft" /> <T vi="Về album" en="Back to album" />
        </Link>
        <div className="mt-4">
          <Suspense fallback={<GallerySkeleton />}>
            <Checkout code={code} back={back} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
