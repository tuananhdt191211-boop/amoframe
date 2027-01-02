import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import QRCode from "qrcode";
import { Suspense } from "react";
import { ContractDocument } from "@/components/studio/ContractDocument";
import { CONTRACT_STATUS, formatDateTimeVN, formatDateVN, formatVnd, paymentNote, type ContractStatusKey } from "@/lib/contracts";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { ROLE_LABEL, ROLE_LABEL_EN } from "@/lib/studio-tags";
import { bankName, vietQrPayload } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";
import { SignForm } from "./SignForm";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { getTr } from "@/lib/site-lang-server";

// Mỗi hợp đồng một khóa riêng, đọc trạng thái mới nhất mỗi lần mở
export const instant = false;

export const metadata: Metadata = {
  title: "Hợp đồng dịch vụ",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;

async function Contract({ token }: { token: string }) {
  if (!TOKEN_RE.test(token)) notFound();
  const c = await db.studioContract.findUnique({
    where: { token },
    include: {
      payments: { orderBy: { sortOrder: "asc" } },
      profile: {
        select: {
          userId: true,
          displayName: true,
          role: true,
          contactZalo: true,
          contractPhone: true,
          contractAddress: true,
          bankBin: true,
          bankAccountNo: true,
          bankAccountName: true,
          user: { select: { blockedAt: true } },
        },
      },
    },
  });
  if (!c || c.profile.user.blockedAt) notFound();
  const status = c.status as ContractStatusKey;
  const [viewer, t] = await Promise.all([getCurrentUser(), getTr()]);
  const isOwner = viewer?.id === c.profile.userId;

  // Khách mở lần đầu: ghi "đã xem" (nháp thì coi như đã gửi). Chạy sau khi trả trang, không làm chậm khách
  if (!isOwner && !c.viewedAt && status !== "CANCELLED") {
    after(() =>
      db.studioContract.updateMany({
        where: { id: c.id, viewedAt: null },
        data: { viewedAt: new Date(), ...(status === "DRAFT" && { status: "SENT", sentAt: new Date() }) },
      }),
    );
  }

  const p = c.profile;
  const phone = p.contractPhone ?? p.contactZalo;
  const bank = p.bankBin && p.bankAccountNo ? { bin: p.bankBin, account: p.bankAccountNo, holder: p.bankAccountName } : null;
  const unpaid = c.payments.map((pay, i) => ({ pay, i })).filter(({ pay }) => !pay.paidAt);
  const qrs = bank
    ? await Promise.all(
        unpaid.map(({ pay, i }) =>
          QRCode.toString(vietQrPayload(bank.bin, bank.account, paymentNote(c.number, i), pay.amountVnd), { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "M" }),
        ),
      )
    : [];
  const canSign = status === "SENT" || status === "DRAFT";
  const NOTE = t("Nội dung", "Transfer note");
  const zalo = phone?.replace(/[^\d]/g, "").replace(/^84/, "0");

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-rose-600">{t(ROLE_LABEL[p.role], ROLE_LABEL_EN[p.role])}</p>
          <p className="text-xl font-bold text-stone-900">{p.displayName}</p>
        </div>
        <span className={`rounded-md px-3 py-1 text-xs font-semibold ${CONTRACT_STATUS[status].chip}`}>{t(CONTRACT_STATUS[status].label, CONTRACT_STATUS[status].en)}</span>
      </div>

      {isOwner && (
        <p className="mb-4 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800 ring-1 ring-sky-200">
          {t("Bạn đang xem như khách. Khách mở link này để đọc, ký và quét mã thanh toán.", "You are viewing this as the client. Clients open this link to read, sign and scan the payment codes.")}{" "}
          <a href={`/dashboard/studio/contracts/${c.id}`} className="font-semibold underline">
            <Icon name="back" /> {t("Về trang quản lý", "Back to dashboard")}
          </a>
        </p>
      )}
      {status === "SIGNED" && (
        <p className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <Icon name="check" />{" "}
          {t(
            `${c.signedName} đã ký hợp đồng lúc ${formatDateTimeVN(c.signedAt!)}. Bạn có thể tải bản PDF để lưu.`,
            `${c.signedName} signed the contract at ${formatDateTimeVN(c.signedAt!)}. You can download the PDF to keep.`,
          )}
        </p>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {canSign && (
          <a href="#ky" className="btn-primary !px-5 !py-2.5 text-sm">
            <Icon name="pen" /> {t("Ký hợp đồng", "Sign contract")}
          </a>
        )}
        {bank && unpaid.length > 0 && status !== "CANCELLED" && (
          <a href="#thanh-toan" className="btn-secondary !px-4 !py-2.5 text-sm">
            <Icon name="card" /> {t("Thanh toán", "Pay")}
          </a>
        )}
        <a href={`/api/hop-dong/${token}/pdf`} className="btn-secondary !px-4 !py-2.5 text-sm">
          <Icon name="download" /> {t("Tải PDF", "Download PDF")}
        </a>
      </div>

      <ContractDocument
        c={{ ...c, status }}
        party={{ displayName: p.displayName, roleLabel: ROLE_LABEL[p.role], phone, address: p.contractAddress, bankBin: p.bankBin, bankAccountNo: p.bankAccountNo, bankAccountName: p.bankAccountName }}
      />

      {bank && unpaid.length > 0 && status !== "CANCELLED" && (
        <section id="thanh-toan" className="card mt-6 scroll-mt-6 !p-4 sm:!p-6">
          <h2 className="text-lg font-bold">
            <Icon name="card" /> {t("Thanh toán", "Payment")}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {t(
              `Mở app ngân hàng, quét mã của đợt cần trả: số tiền và nội dung được điền sẵn. Tiền chuyển thẳng vào tài khoản của ${p.displayName}.`,
              `Open your banking app and scan the code of the installment due: the amount and note are filled in. The money goes straight to ${p.displayName}'s account.`,
            )}
          </p>
          <div className="mt-4 space-y-3">
            {unpaid.map(({ pay, i }, n) => (
              <details key={pay.id} open={n === 0} className="group rounded-2xl bg-stone-50 ring-1 ring-stone-200">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-stone-900">
                      {t("Đợt", "Installment")} {i + 1}: {pay.label}
                    </span>
                    {pay.dueDate && (
                      <span className="text-xs text-stone-500">
                        {t("Hạn", "Due")} {formatDateVN(pay.dueDate)}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-rose-600">{formatVnd(pay.amountVnd)}</span>
                </summary>
                <div className="grid gap-4 border-t border-stone-200 p-4 sm:grid-cols-[auto_1fr]">
                  <div
                    className="mx-auto w-52 rounded-xl bg-white p-2 ring-1 ring-stone-200 [&_svg]:h-auto [&_svg]:w-full"
                    // SVG do thư viện qrcode sinh từ nội dung VietQR
                    dangerouslySetInnerHTML={{ __html: qrs[n] }}
                  />
                  <dl className="divide-y divide-stone-200 self-start rounded-xl bg-white text-sm ring-1 ring-stone-200">
                    {(
                      [
                        [t("Ngân hàng", "Bank"), bankName(bank.bin), false],
                        [t("Số tài khoản", "Account number"), bank.account, true],
                        [t("Chủ tài khoản", "Account holder"), bank.holder ?? "", false],
                        [t("Số tiền", "Amount"), formatVnd(pay.amountVnd), false],
                        [NOTE, paymentNote(c.number, i), true],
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
              </details>
            ))}
          </div>
          <p className="mt-3 text-xs text-stone-500">
            {t("Chuyển xong", "Once paid")}
            {zalo ? (
              <>
                {t(", bạn nhắn", ", message")}{" "}
                <a href={`https://zalo.me/${zalo}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 hover:underline">
                  Zalo {phone}
                </a>{" "}
                {t("kèm ảnh biên lai", "with a photo of the receipt")}
              </>
            ) : (
              t(", gửi ảnh biên lai cho bên cung cấp dịch vụ", ", send a photo of the receipt to the provider")
            )}
            {t(". Đợt đã nhận sẽ hiện “✓ Đã thanh toán” trên hợp đồng.", ". Received installments show “✓ Đã thanh toán” (paid) on the contract.")}
          </p>
        </section>
      )}

      {canSign && (
        <section id="ky" className="card mt-6 scroll-mt-6 !p-4 sm:!p-6">
          <h2 className="text-lg font-bold">
            <Icon name="pen" /> {t("Ký hợp đồng", "Sign the contract")}
          </h2>
          <p className="mb-4 mt-1 text-sm text-stone-600">{t(`Đọc kỹ nội dung ở trên. Có gì cần sửa, hãy nhắn ${p.displayName} trước khi ký.`, `Read the contract above carefully. If anything needs changing, message ${p.displayName} before signing.`)}
          </p>
          {isOwner ? <p className="text-sm text-stone-500">{t("(Khung ký chỉ dành cho khách.)", "(Only the client signs here.)")}</p> : <SignForm token={token} clientName={c.clientName} />}
        </section>
      )}
    </>
  );
}

export default async function ContractPublicPage({ params }: PageProps<"/contract/[token]">) {
  const { token } = await params;
  return (
    <div className="br-theme relative isolate min-h-screen">
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-2xl bg-white/70 ring-1 ring-stone-200" />}>
          <Contract token={token} />
        </Suspense>
        <p className="mt-10 text-center text-xs text-stone-400">
          <T vi="Hợp đồng lập và ký online trên Amoframe" en="Contract drafted and signed online on Amoframe" />
        </p>
      </main>
    </div>
  );
}
