/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/MenuIcon";
import { formatDateTimeVN } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { lightroomFilter } from "@/lib/proofing";
import { siteUrl } from "@/lib/site";
import { getTr } from "@/lib/site-lang-server";
import { PRINT_FLOW, PRINT_STATUS, labList, printKindOf, printStatusOf, type PrintStatus } from "@/lib/studio-print-rules";
import { printPath } from "@/lib/studio-prints";
import { studioMediaUrl } from "@/lib/studio-tags";
import { CopyButton } from "@/templates/CopyButton";
import { PrintPaidButton, PrintStatusActions, PrintStatusSelect } from "../PrintActions";

export const metadata: Metadata = { title: "Đơn in ảnh" };

export default async function PrintOrderPage({ params }: PageProps<"/dashboard/studio/prints/[id]">) {
  const [{ id }, profile, t] = await Promise.all([params, myContractProfile(), getTr()]);
  const o = await db.studioPrintOrder.findFirst({
    where: { id, profileId: profile.id },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      album: { select: { id: true, title: true, slug: true } },
      client: { select: { id: true, name: true } },
    },
  });
  if (!o) notFound();
  const ids = [...new Set(o.items.flatMap((i) => i.mediaIds))];
  const media = new Map(
    (await db.studioMedia.findMany({ where: { id: { in: ids } }, select: { id: true, originalKey: true, fileName: true } })).map((m) => [m.id, m]),
  );
  const status = (o.status in PRINT_STATUS ? o.status : "NEW") as PrintStatus;
  const st = printStatusOf(status);
  const zalo = o.phone.replace(/\D/g, "").replace(/^84/, "0");
  const files = o.items.flatMap((i) => i.mediaIds.map((m, n) => ({ fileName: i.fileNames[n] ?? null, fallback: m })));
  const uniqueFiles = [...new Map(files.map((f) => [f.fileName ?? f.fallback, f])).values()];
  const customerLink = o.album ? `${siteUrl()}${printPath(profile.username, o.album.slug, o.token)}` : null;
  const step = PRINT_FLOW.indexOf(status);
  const confirmText = [
    `${profile.displayName} xác nhận đơn in ${o.code}:`,
    ...o.items.map((i) => `• ${i.name} × ${i.qty}${i.kind === "album" ? ` (${i.mediaIds.length} ảnh)` : ""}: ${formatVnd(i.unitPriceVnd * i.qty)}`),
    ...(o.shipVnd ? [`• Phí giao: ${formatVnd(o.shipVnd)}`] : []),
    `Tổng: ${formatVnd(o.totalVnd)}${o.paidAt ? " (đã thanh toán)" : ""}`,
    ...(customerLink && !o.paidAt ? [`Thanh toán & xem đơn: ${customerLink}`] : []),
  ].join("\n");

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio/prints" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          ← {t("Đơn in ảnh", "Print orders")}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-bold">{o.customerName}</h1>
            <p className="mt-1 text-sm text-stone-500">
              <span className="font-mono">{o.code}</span> · {formatDateTimeVN(o.createdAt)}
              {o.album && (
                <>
                  {" · "}
                  <Link href={`/dashboard/studio/${o.album.id}`} className="hover:underline">
                    {o.album.title}
                  </Link>
                </>
              )}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
        </div>
      </div>

      {status !== "CANCELLED" && (
        <ol className="grid grid-cols-5 gap-1 text-center text-[11px] font-semibold">
          {PRINT_FLOW.map((s, i) => (
            <li key={s} className={`rounded-lg px-1 py-1.5 ${i <= step ? "bg-rose-600 text-white" : "bg-stone-100 text-stone-500"}`}>
              {t(PRINT_STATUS[s].label, PRINT_STATUS[s].en).split(" · ")[0]}
            </li>
          ))}
        </ol>
      )}

      <section className="card flex flex-wrap items-center justify-between gap-3 !p-4">
        <PrintStatusActions id={o.id} status={status} />
        <div className="flex flex-wrap items-center gap-3">
          {status !== "CANCELLED" && <PrintPaidButton id={o.id} paid={!!o.paidAt} />}
          <PrintStatusSelect id={o.id} status={status} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="card !p-4 sm:!p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t("Ảnh khách đặt in", "Photos to print")}</h2>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={labList(o.items)} label={t("Chép danh sách gửi lab", "Copy list for the lab")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 px-3 !py-1 text-xs" />
              <CopyButton text={lightroomFilter(uniqueFiles)} label={t("Chép tên để lọc Lightroom", "Copy names for Lightroom")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 px-3 !py-1 text-xs" />
            </div>
          </div>
          <ul className="mt-3 space-y-5">
            {o.items.map((i) => {
              const kind = printKindOf(i.kind);
              return (
                <li key={i.id}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-semibold">
                      <Icon name={kind.icon} /> {i.name}
                      <span className="block text-xs font-normal text-stone-500">
                        {formatVnd(i.unitPriceVnd)} × {i.qty}
                        {i.kind === "album" && ` · ${i.mediaIds.length} ${t("ảnh trong cuốn", "photos in the book")}`}
                      </span>
                    </p>
                    <span className="shrink-0 font-semibold tabular-nums">{formatVnd(i.unitPriceVnd * i.qty)}</span>
                  </div>
                  <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {i.mediaIds.map((m, n) => {
                      const row = media.get(m);
                      const name = i.fileNames[n] ?? row?.fileName ?? "";
                      return (
                        <li key={`${m}-${n}`} className="min-w-0">
                          {row ? (
                            <a href={studioMediaUrl(m, row.originalKey ? "original" : "preview")} target="_blank" rel="noopener noreferrer" className="block" title={t("Mở bản lớn nhất để in", "Open the largest file to print")}>
                              <img src={studioMediaUrl(m)} alt={name} loading="lazy" className="aspect-square w-full rounded-lg bg-stone-100 object-cover" />
                            </a>
                          ) : (
                            <div className="grid aspect-square place-items-center rounded-lg bg-stone-100 text-[11px] text-stone-400">{t("Ảnh đã xóa", "Deleted")}</div>
                          )}
                          <p className="mt-0.5 truncate text-[11px] text-stone-500">{name}</p>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
          <dl className="mt-5 space-y-1 border-t border-stone-200 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-stone-500">{t("Tiền in", "Prints")}</dt>
              <dd className="tabular-nums">{formatVnd(o.subtotalVnd)}</dd>
            </div>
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
            {o.paidAt && <p className="text-right text-xs text-emerald-700">✓ {t("Đã nhận tiền", "Paid")} {formatDateTimeVN(o.paidAt)}</p>}
          </dl>
        </section>

        <aside className="space-y-4">
          <section className="card !p-4">
            <h2 className="font-bold">{t("Người nhận", "Recipient")}</h2>
            <p className="mt-2 text-sm">
              {o.customerName}
              <span className="block text-stone-500">{o.phone}</span>
            </p>
            <p className="mt-2 text-sm">
              <b>{o.delivery === "ship" ? t("Giao tận nơi", "Delivery") : t("Nhận tại studio", "Pick-up at the studio")}</b>
              {o.address && <span className="block whitespace-pre-line text-stone-600">{o.address}</span>}
            </p>
            {o.note && <p className="mt-2 whitespace-pre-line rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200">{o.note}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className="btn-secondary !px-4 !py-2 text-sm">
                <Icon name="call" /> {t("Gọi", "Call")}
              </a>
              {zalo && (
                <a href={`https://zalo.me/${zalo}`} target="_blank" rel="noopener noreferrer" className="btn-secondary !px-4 !py-2 text-sm">
                  Zalo
                </a>
              )}
            </div>
            {o.client && (
              <Link href={`/dashboard/studio/clients/${o.client.id}`} className="mt-3 block text-sm font-semibold text-rose-600 hover:underline">
                {t("Hồ sơ khách", "Client record")} →
              </Link>
            )}
          </section>
          <section className="card space-y-2 !p-4">
            <h2 className="font-bold">{t("Gửi khách", "Send to the client")}</h2>
            <CopyButton text={confirmText} label={t("Chép tin nhắn xác nhận", "Copy confirmation message")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 w-full px-3 !py-2 text-sm" />
            {customerLink && <CopyButton text={customerLink} label={t("Chép link xem đơn", "Copy order link")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 w-full px-3 !py-2 text-sm" />}
            <p className="text-xs text-stone-500">{t("Khách mở link để xem trạng thái đơn và quét mã chuyển khoản.", "The client opens the link to follow the order and scan the payment code.")}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
