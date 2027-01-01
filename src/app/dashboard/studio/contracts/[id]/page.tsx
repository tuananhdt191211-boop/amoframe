import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dayKey } from "@/lib/booking";
import { CONTRACT_STATUS, contractMessage, formatDateTimeVN, formatDateVN, formatVnd, type ContractStatusKey } from "@/lib/contracts";
import { contractLink, myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/studio-tags";
import { ContractDocument } from "@/components/studio/ContractDocument";
import { DangerActions, PaidToggle, ShareContract } from "../ContractActions";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Hợp đồng" };

export default async function ContractDetailPage({ params, searchParams }: PageProps<"/dashboard/studio/contracts/[id]">) {
  const [profile, { id }, sp, t] = await Promise.all([myContractProfile(), params, searchParams, getTr()]);
  const c = await db.studioContract.findFirst({
    where: { id, profileId: profile.id },
    include: { payments: { orderBy: { sortOrder: "asc" } }, booking: { select: { id: true, startAt: true } } },
  });
  if (!c) notFound();
  const status = c.status as ContractStatusKey;
  const st = CONTRACT_STATUS[status];
  const link = contractLink(c.token);
  const paid = c.payments.reduce((s, p) => s + (p.paidAt ? p.amountVnd : 0), 0);
  const saved = typeof sp["da-luu"] === "string" ? sp["da-luu"] : "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/studio/contracts" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> {t("Hợp đồng & thanh toán", "Contracts & payments")}
        </Link>
        <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-normal sm:text-3xl">
          {c.clientName}
          <span className={`rounded-md px-3 py-1 text-xs font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          {t("Số", "No.")} {c.number} · {c.title}
          {c.booking && (
            <>
              {" · "}
              <Link href={`/dashboard/studio/calendar?thang=${dayKey(c.booking.startAt).slice(0, 7)}&ngay=${dayKey(c.booking.startAt)}#chi-tiet`} className="font-semibold text-rose-600 hover:underline">
                {t("Xem lịch hẹn", "View booking")}
              </Link>
            </>
          )}
        </p>
      </div>

      {saved && (
        <p className={`rounded-2xl px-4 py-3 text-sm ring-1 ${saved === "ky-lai" ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`}>
          {saved === "ky-lai"
            ? t("✓ Đã lưu. Nội dung đã đổi nên chữ ký cũ được gỡ: gửi lại link để khách ký bản mới.", "✓ Saved. The content changed, so the old signature was removed: send the link again for the client to sign the new version.")
            : t("✓ Đã lưu hợp đồng. Gửi link cho khách để xem và ký online.", "✓ Contract saved. Send the link so the client can read and sign it online.")}
        </p>
      )}

      {status !== "CANCELLED" && (
        <section className="card space-y-3 !p-4 sm:!p-6">
          <h2 className="font-bold">{status === "SIGNED" ? t("Khách đã ký", "Signed by the client") : t("Gửi khách xem & ký", "Send to the client to sign")}</h2>
          <p className="text-sm text-stone-600">
            {status === "SIGNED"
              ? t(
                  `${c.signedName} đã ký lúc ${formatDateTimeVN(c.signedAt!)}. Khách vẫn mở link để xem lại và quét mã QR các đợt còn lại.`,
                  `${c.signedName} signed at ${formatDateTimeVN(c.signedAt!)}. The client can still open the link to review it and scan the QR codes for the remaining installments.`,
                )
              : c.viewedAt
                ? t(`Khách đã mở xem lúc ${formatDateTimeVN(c.viewedAt)}, chưa ký.`, `The client opened it at ${formatDateTimeVN(c.viewedAt)} but has not signed yet.`)
                : t(
                    "Khách mở link trên điện thoại, đọc hợp đồng, ký tên bằng ngón tay và quét mã QR để chuyển cọc.",
                    "The client opens the link on their phone, reads the contract, signs with a finger and scans the QR code to pay the deposit.",
                  )}
          </p>
          <ShareContract id={c.id} link={link} message={contractMessage(c, profile.displayName, link)} />
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <a href={`/contract/${c.token}`} target="_blank" rel="noopener noreferrer" className="text-sky-700 hover:underline">
              <Icon name="eye" /> {t("Xem như khách", "View as client")}
            </a>
            <a href={`/api/hop-dong/${c.token}/pdf`} className="text-sky-700 hover:underline">
              <Icon name="download" /> {t("Tải PDF", "Download PDF")}
            </a>
            <Link href={`/dashboard/studio/contracts/${c.id}/edit`} className="text-stone-700 hover:underline">
              <Icon name="edit" /> {t("Sửa hợp đồng", "Edit contract")}
            </Link>
          </div>
        </section>
      )}

      <section className="card !p-4 sm:!p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">
            <Icon name="wallet" /> {t("Thanh toán", "Payments")}
          </h2>
          <p className="text-sm tabular-nums text-stone-600">
            {t("Đã thu", "Received")} <b className="text-emerald-700">{formatVnd(paid)}</b> / {formatVnd(c.totalVnd)}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.round((paid / Math.max(1, c.totalVnd)) * 100))}%` }} />
        </div>
        <ul className="mt-4 space-y-2">
          {c.payments.map((p, i) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3.5 py-3 ring-1 ring-stone-200/70">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900">
                  {t("Đợt", "Installment")} {i + 1}: {p.label}
                </p>
                <p className="text-xs text-stone-500">
                  <b className="tabular-nums text-stone-800">{formatVnd(p.amountVnd)}</b>
                  {p.paidAt ? ` · ${t("nhận", "received")} ${formatDateVN(p.paidAt)}` : p.dueDate ? ` · ${t("hạn", "due")} ${formatDateVN(p.dueDate)}` : ""}
                </p>
              </div>
              <PaidToggle id={p.id} paid={!!p.paidAt} />
            </li>
          ))}
        </ul>
        {!profile.bankAccountNo && (
          <p className="mt-3 text-xs text-amber-800">
            {t("Chưa có tài khoản nhận tiền nên khách chưa thấy mã QR.", "No receiving account yet, so the client sees no QR code.")}{" "}
            <Link href="/dashboard/studio/contracts/settings" className="font-semibold text-rose-600 hover:underline">
              {t("Nhập tài khoản", "Add account")} <Icon name="arrowRight" />
            </Link>
          </p>
        )}
      </section>

      <ContractDocument
        c={{ ...c, status }}
        party={{
          displayName: profile.displayName,
          roleLabel: ROLE_LABEL[profile.role],
          phone: profile.contractPhone ?? profile.contactZalo,
          address: profile.contractAddress,
          bankBin: profile.bankBin,
          bankAccountNo: profile.bankAccountNo,
          bankAccountName: profile.bankAccountName,
        }}
      />

      <DangerActions id={c.id} cancelled={status === "CANCELLED"} />
    </div>
  );
}
