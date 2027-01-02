/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { Icon } from "@/components/MenuIcon";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { GallerySkeleton, zaloLink } from "@/components/studio/StudioServer";
import { formatDateTimeVN } from "@/lib/contracts";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { getTr } from "@/lib/site-lang-server";
import { albumAccess, readVisitorId } from "@/lib/studio-access";
import { PRINT_FLOW, PRINT_STATUS, PRINT_TOKEN_RE, printKindOf, printStatusOf, type PrintStatus } from "@/lib/studio-prints";
import { getAlbumMetaBySlug, getCachedPublicAlbumItems } from "@/lib/studio-public";
import { studioMediaUrl } from "@/lib/studio-tags";
import { bankName, vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";
import { CancelOrderButton, PrintShop } from "./PrintShop";

// Bảng giá, ảnh và đơn theo từng khách: đọc mỗi lần mở
export const instant = false;

export const metadata: Metadata = { title: "Đặt in ảnh", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Album = NonNullable<Awaited<ReturnType<typeof getAlbumMetaBySlug>>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PrintPage({ params, searchParams }: PageProps<"/studio/[username]/[slug]/print">) {
  const { username, slug } = await params;
  const album = await getAlbumMetaBySlug(username, slug);
  if (!album || !album.allowPrints) notFound();
  const back = `/studio/${username}/${slug}`;
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="kham-pha" />
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 pb-16 pt-8 sm:px-5">
        <Link href={back} className="text-sm font-semibold text-rose-600 hover:underline">
          <Icon name="arrowLeft" /> {album.title}
        </Link>
        <Suspense fallback={<GallerySkeleton />}>
          <Body album={album} searchParams={searchParams} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

async function Body({ album, searchParams }: { album: Album; searchParams: PageProps<"/studio/[username]/[slug]/print">["searchParams"] }) {
  const sp = await searchParams;
  const token = one(sp.don);
  const [user, vid, t] = await Promise.all([getCurrentUser(), readVisitorId(), getTr()]);
  const access = await albumAccess({ id: album.id, visibility: album.visibility, expiresAt: album.expiresAt, profile: { userId: album.profile.userId, isPublic: album.profile.isPublic, user: { blockedAt: null } } }, user);

  // Link xem đơn: khóa trong link là đủ (khách vẫn xem được đơn khi mã PIN album đã hết hạn)
  if (token && PRINT_TOKEN_RE.test(token)) {
    const order = await db.studioPrintOrder.findFirst({ where: { token, albumId: album.id }, include: { items: { orderBy: { sortOrder: "asc" } } } });
    if (order) return <OrderView album={album} order={order} mine={!!vid && vid === order.visitorId} thumbs={access.canView} t={t} />;
  }

  if (!access.canView) {
    if (access.expired) {
      return (
        <p className="mx-auto max-w-md py-16 text-center text-stone-600">
          {t("Album đã hết hạn xem nên không đặt in mới được. Bạn liên hệ Studio để được mở lại.", "This album has expired, so new print orders are closed. Contact the Studio to reopen it.")}
        </p>
      );
    }
    if (album.visibility === "PASSCODE") {
      return (
        <div className="py-10">
          <PasscodeGate albumId={album.id} title={album.title} studioName={album.profile.displayName} />
        </div>
      );
    }
    notFound();
  }

  const [products, settings, items, mine] = await Promise.all([
    db.studioPrintProduct.findMany({ where: { profileId: album.profile.id, active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.creatorProfile.findUnique({ where: { id: album.profile.id }, select: { printShipVnd: true, printPickup: true, printNote: true } }),
    getCachedPublicAlbumItems(album.id),
    vid ? db.studioPrintOrder.findMany({ where: { albumId: album.id, visitorId: vid }, orderBy: { createdAt: "desc" }, take: 10, select: { token: true, code: true, status: true, totalVnd: true, paidAt: true, createdAt: true } }) : [],
  ]);

  return (
    <>
      <header className="mb-6 mt-3">
        <p className="text-xs font-semibold text-rose-600">{album.profile.displayName}</p>
        <h1 className="mt-1 text-2xl font-normal sm:text-3xl">
          <Icon name="printer" /> {t("Đặt in ảnh", "Order prints")}
        </h1>
        <p className="mt-1 text-sm text-stone-600">{t(`In ảnh lẻ, khung, album từ ảnh trong “${album.title}”.`, `Prints, frames and photo books from the photos in “${album.title}”.`)}</p>
        {settings?.printNote && <p className="mt-3 whitespace-pre-line rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">{settings.printNote}</p>}
      </header>

      {mine.length > 0 && (
        <section className="mb-6">
          <h2 className="text-sm font-semibold text-stone-500">{t("Đơn của bạn", "Your orders")}</h2>
          <ul className="mt-2 divide-y divide-stone-200 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
            {mine.map((o) => {
              const st = printStatusOf(o.status);
              return (
                <li key={o.code}>
                  <Link href={`?don=${o.token}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-stone-50">
                    <span className="min-w-0">
                      <span className="font-mono font-semibold">{o.code}</span>
                      <span className="block text-xs text-stone-500">{formatDateTimeVN(o.createdAt)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                      <span className="font-semibold tabular-nums">{formatVnd(o.totalVnd)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {products.length === 0 || items.length === 0 ? (
        <p className="card !p-6 text-center text-sm text-stone-500">{t("Studio chưa mở bảng giá in cho album này.", "The studio has not opened print ordering for this album yet.")}</p>
      ) : (
        <PrintShop
          albumId={album.id}
          products={products.map((p) => ({ id: p.id, kind: p.kind, name: p.name, size: p.size, priceVnd: p.priceVnd, minPhotos: p.minPhotos, maxPhotos: p.maxPhotos, active: p.active, note: p.note }))}
          photos={items.map((m) => ({ id: m.id, width: m.width, height: m.height }))}
          ship={settings?.printShipVnd ?? null}
          pickup={settings?.printPickup ?? true}
          initialPhoto={one(sp.anh) || undefined}
        />
      )}
    </>
  );
}

type Order = Awaited<ReturnType<typeof db.studioPrintOrder.findFirst<{ include: { items: true } }>>> & {};

async function OrderView({ album, order: o, mine, thumbs, t }: { album: Album; order: Order; mine: boolean; thumbs: boolean; t: Awaited<ReturnType<typeof getTr>> }) {
  const status = (o.status in PRINT_STATUS ? o.status : "NEW") as PrintStatus;
  const st = printStatusOf(status);
  const step = PRINT_FLOW.indexOf(status);
  const bankRow = await db.creatorProfile.findUnique({ where: { id: album.profile.id }, select: { bankBin: true, bankAccountNo: true, bankAccountName: true, contractPhone: true, contactZalo: true } });
  const bank = bankRow?.bankBin && bankRow.bankAccountNo ? { bin: bankRow.bankBin, account: bankRow.bankAccountNo, holder: bankRow.bankAccountName } : null;
  const payable = !o.paidAt && status !== "CANCELLED";
  const qr = bank && payable ? await QRCode.toString(vietQrPayload(bank.bin, bank.account, o.code, o.totalVnd), { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "M" }) : null;
  const phone = bankRow?.contactZalo ?? bankRow?.contractPhone;
  const NOTE = t("Nội dung", "Transfer note");

  return (
    <div className="mt-4 space-y-5">
      <section className="card !p-4 sm:!p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-rose-600">{album.profile.displayName}</p>
            <h1 className="mt-1 text-2xl font-normal">
              {t("Đơn in", "Print order")} <span className="font-mono">{o.code}</span>
            </h1>
            <p className="mt-0.5 text-sm text-stone-500">{formatDateTimeVN(o.createdAt)}</p>
          </div>
          <span className={`rounded-md px-3 py-1 text-xs font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
        </div>
        {status === "NEW" && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("Đã gửi đơn. Studio sẽ xác nhận và báo bạn sớm.", "Order sent. The studio will confirm it soon.")}</p>}
        {status !== "CANCELLED" && (
          <ol className="mt-4 grid grid-cols-5 gap-1 text-center text-[10px] font-semibold sm:text-[11px]">
            {PRINT_FLOW.map((s, i) => (
              <li key={s} className={`rounded-lg px-0.5 py-1.5 ${i <= step ? "bg-rose-600 text-white" : "bg-stone-100 text-stone-500"}`}>
                {t(PRINT_STATUS[s].label, PRINT_STATUS[s].en).split(" · ")[0]}
              </li>
            ))}
          </ol>
        )}
        <ul className="mt-5 space-y-3">
          {o.items.map((i) => (
            <li key={i.id} className="flex items-start gap-3">
              <div className="relative size-14 shrink-0">
                {thumbs ? (
                  <img src={studioMediaUrl(i.mediaIds[0])} alt="" className="size-14 rounded-lg bg-stone-100 object-cover" />
                ) : (
                  <span className="grid size-14 place-items-center rounded-lg bg-stone-100 text-stone-400">
                    <Icon name={printKindOf(i.kind).icon} />
                  </span>
                )}
                {i.mediaIds.length > 1 && <span className="absolute -bottom-1 -right-1 rounded-full bg-stone-900 px-1.5 text-[11px] font-semibold text-white">+{i.mediaIds.length - 1}</span>}
              </div>
              <p className="min-w-0 flex-1 text-sm">
                <span className="block break-words font-semibold">{i.name}</span>
                <span className="text-xs text-stone-500">
                  {formatVnd(i.unitPriceVnd)} × {i.qty}
                  {i.kind === "album" && ` · ${i.mediaIds.length} ${t("ảnh", "photos")}`}
                </span>
              </p>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatVnd(i.unitPriceVnd * i.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-stone-200 pt-3 text-sm">
          {o.delivery === "ship" && (
            <div className="flex justify-between">
              <dt className="text-stone-500">{t("Phí giao", "Delivery")}</dt>
              <dd className="tabular-nums">{o.shipVnd ? formatVnd(o.shipVnd) : t("Miễn phí", "Free")}</dd>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <dt>{t("Tổng", "Total")}</dt>
            <dd className="tabular-nums text-rose-600">{formatVnd(o.totalVnd)}</dd>
          </div>
          {o.paidAt && <p className="text-right text-xs font-semibold text-emerald-700"><Icon name="check" /> {t("Studio đã nhận tiền", "Paid")}</p>}
        </dl>
        <p className="mt-3 text-sm text-stone-600">
          {o.delivery === "ship" ? t("Giao tới", "Deliver to") : t("Nhận tại studio", "Pick up at the studio")}
          {o.address && `: ${o.address}`} · {o.customerName} · {o.phone}
        </p>
        {mine && status === "NEW" && (
          <div className="mt-3">
            <CancelOrderButton token={o.token} />
          </div>
        )}
      </section>

      {payable && (
        <section className="card !p-4 sm:!p-6">
          <h2 className="text-lg font-bold">
            <Icon name="card" /> {t("Thanh toán", "Payment")}
          </h2>
          {bank && qr ? (
            <>
              <p className="mt-1 text-sm text-stone-600">
                {t(`Quét mã bằng app ngân hàng: số tiền và nội dung đã điền sẵn. Tiền chuyển thẳng vào tài khoản của ${album.profile.displayName}.`, `Scan with your banking app: the amount and note are filled in. The money goes straight to ${album.profile.displayName}'s account.`)}
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
                {/* SVG do thư viện qrcode sinh từ nội dung VietQR */}
                <div className="mx-auto w-52 rounded-xl bg-white p-2 ring-1 ring-stone-200 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                <dl className="divide-y divide-stone-200 self-start rounded-xl bg-white text-sm ring-1 ring-stone-200">
                  {(
                    [
                      [t("Ngân hàng", "Bank"), bankName(bank.bin), false],
                      [t("Số tài khoản", "Account number"), bank.account, true],
                      [t("Chủ tài khoản", "Account holder"), bank.holder ?? "", false],
                      [t("Số tiền", "Amount"), formatVnd(o.totalVnd), false],
                      [NOTE, o.code, true],
                    ] as const
                  )
                    .filter(([, v]) => v)
                    .map(([k, v, copy]) => (
                      <div key={k} className="flex items-center justify-between gap-3 px-3.5 py-2">
                        <dt className="text-stone-500">{k}</dt>
                        <dd className="flex items-center gap-2 text-right font-semibold">
                          <span className={k === NOTE ? "whitespace-nowrap font-mono text-rose-600" : ""}>{v}</span>
                          {copy && <CopyButton text={v} label={t("Chép", "Copy")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 px-2.5 !py-0.5 text-stone-500" />}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
              {status === "NEW" && <p className="mt-3 text-xs text-stone-500">{t("Bạn có thể chờ studio xác nhận đơn rồi mới chuyển khoản.", "You can wait for the studio to confirm before paying.")}</p>}
            </>
          ) : (
            <p className="mt-1 text-sm text-stone-600">{t("Studio sẽ liên hệ báo cách thanh toán.", "The studio will contact you about payment.")}</p>
          )}
          {phone && (
            <p className="mt-3 text-xs text-stone-500">
              {t("Chuyển xong, bạn nhắn", "Once paid, message")}{" "}
              <a href={zaloLink(phone)} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 hover:underline">
                Zalo {phone}
              </a>{" "}
              {t("kèm ảnh biên lai.", "with a photo of the receipt.")}
            </p>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href="?" className="btn-secondary !px-4 !py-2 text-sm">
          <Icon name="plus" /> {t("Đặt thêm ảnh", "Order more")}
        </Link>
        <Link href={`/studio/${album.profile.username}/${album.slug}`} className="btn-secondary !px-4 !py-2 text-sm">
          {t("Về album", "Back to album")}
        </Link>
      </div>
    </div>
  );
}
