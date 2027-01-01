import type { Metadata } from "next";
import Link from "next/link";
import { dayKey, dayStart, formatVnd } from "@/lib/booking";
import { CONTRACT_STATUS, formatDateVN, type ContractStatusKey } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Hợp đồng & thanh toán" };

const FILTERS = [
  ["", "Tất cả", "All"],
  ["cho-ky", "Chờ ký", "Awaiting signature"],
  ["da-ky", "Đã ký", "Signed"],
  ["con-no", "Còn phải thu", "Money owed"],
  ["huy", "Đã hủy", "Cancelled"],
] as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
      <p className="text-xs font-semibold text-stone-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-stone-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

export default async function ContractsPage({ searchParams }: PageProps<"/dashboard/studio/contracts">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  const loc = typeof sp.loc === "string" ? sp.loc : "";
  const contracts = await db.studioContract.findMany({
    where: { profileId: profile.id },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true,
      number: true,
      status: true,
      title: true,
      clientName: true,
      workDateText: true,
      totalVnd: true,
      viewedAt: true,
      payments: { orderBy: { sortOrder: "asc" }, select: { label: true, amountVnd: true, dueDate: true, paidAt: true } },
    },
  });
  const pkgCount = await db.studioPackage.count({ where: { profileId: profile.id } });

  const active = contracts.filter((c) => c.status !== "CANCELLED");
  const paidOf = (c: (typeof contracts)[number]) => c.payments.reduce((s, p) => s + (p.paidAt ? p.amountVnd : 0), 0);
  const owed = active.reduce((s, c) => s + c.totalVnd - paidOf(c), 0);
  const monthStart = dayStart(`${dayKey(new Date()).slice(0, 7)}-01`);
  const thisMonth = active.reduce((s, c) => s + c.payments.reduce((t, p) => t + (p.paidAt && p.paidAt >= monthStart ? p.amountVnd : 0), 0), 0);
  const today = dayStart(dayKey(new Date()));
  const soon = new Date(today.getTime() + 14 * 86_400_000);
  const due = active
    .flatMap((c) => c.payments.filter((p) => !p.paidAt && p.dueDate && p.dueDate < soon).map((p) => ({ c, p })))
    .sort((a, b) => a.p.dueDate!.getTime() - b.p.dueDate!.getTime());

  const shown = contracts.filter((c) =>
    loc === "cho-ky" ? c.status === "SENT" || c.status === "DRAFT" : loc === "da-ky" ? c.status === "SIGNED" : loc === "con-no" ? c.status !== "CANCELLED" && paidOf(c) < c.totalVnd : loc === "huy" ? c.status === "CANCELLED" : true,
  );
  const noBank = !profile.bankBin || !profile.bankAccountNo;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard/studio/calendar" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
            <Icon name="arrowLeft" /> {t("Lịch làm việc", "Calendar")}
          </Link>
          <h1 className="mt-2 text-3xl font-normal">
            <Icon name="contract" /> {t("Hợp đồng & thanh toán", "Contracts & payments")}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {t("Lập hợp đồng từ gói có sẵn, gửi khách ký online, thu tiền từng đợt bằng mã VietQR, tải PDF.", "Draft contracts from your packages, get them signed online, collect installments by VietQR, download PDFs.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/studio/contracts/settings" className="btn-secondary !px-4 !py-2 text-sm">
            <Icon name="settings" /> {t("Gói & cài đặt", "Packages & settings")}
          </Link>
          <Link href="/dashboard/studio/contracts/new" className="btn-primary !px-5 !py-2 text-sm">
            <Icon name="plus" /> {t("Hợp đồng mới", "New contract")}
          </Link>
        </div>
      </div>

      {(noBank || pkgCount === 0) && (
        <div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
          <p className="font-semibold">{t("Bắt đầu trong 2 phút:", "Get started in 2 minutes:")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {noBank && <li>{t("Nhập tài khoản ngân hàng nhận tiền để hợp đồng có mã QR thanh toán.", "Enter the bank account that receives payments so contracts get payment QR codes.")}</li>}
            {pkgCount === 0 && <li>{t("Tạo vài gói dịch vụ (giá, quyền lợi) để lập hợp đồng bằng một chạm.", "Create a few service packages (price, what is included) to draft contracts in one tap.")}</li>}
          </ul>
          <Link href="/dashboard/studio/contracts/settings" className="mt-2 inline-block font-semibold text-rose-600 hover:underline">
            {t("Mở cài đặt", "Open settings")} <Icon name="arrowRight" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t("Hợp đồng", "Contracts")} value={String(active.length)} hint={`${active.filter((c) => c.status === "SIGNED").length} ${t("đã ký", "signed")}`} />
        <Stat label={t("Chờ khách ký", "Awaiting signature")} value={String(active.filter((c) => c.status !== "SIGNED").length)} />
        <Stat label={t("Đã thu tháng này", "Received this month")} value={formatVnd(thisMonth)} />
        <Stat label={t("Còn phải thu", "Still owed")} value={formatVnd(owed)} />
      </div>

      {due.length > 0 && (
        <section className="rounded-3xl bg-amber-50/70 p-4 ring-1 ring-amber-200 sm:p-5">
          <h2 className="font-bold text-amber-900">
            <Icon name="bell" /> {t("Đợt thanh toán đến hạn trong 14 ngày", "Installments due within 14 days")}
          </h2>
          <ul className="mt-3 divide-y divide-amber-200/70 text-sm">
            {due.slice(0, 10).map(({ c, p }, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/dashboard/studio/contracts/${c.id}`} className="min-w-0 hover:underline">
                  <p className="truncate font-semibold text-stone-900">{c.clientName}</p>
                  <p className="truncate text-xs text-stone-600">
                    {p.label} · {p.dueDate! < today ? <b className="text-red-600">{t("quá hạn", "overdue")} {formatDateVN(p.dueDate!)}</b> : `${t("hạn", "due")} ${formatDateVN(p.dueDate!)}`}
                  </p>
                </Link>
                <span className="shrink-0 font-bold tabular-nums">{formatVnd(p.amountVnd)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-1.5 whitespace-nowrap text-sm">
        {FILTERS.map(([v, label, en]) => (
          <Link key={v} href={v ? `?loc=${v}` : "?"} className={`rounded-lg px-3.5 py-1.5 font-semibold ${loc === v ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}>
            {t(label, en)}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="card text-center text-sm text-stone-500">
          {contracts.length === 0 ? (
            <>
              {t("Chưa có hợp đồng nào. Tạo từ một lịch hẹn (nút “", "No contracts yet. Create one from a booking (the “")}
              <Icon name="contract" /> {t("Hợp đồng” trên thẻ lịch) hoặc", "Contract” button on a booking card) or")}{" "}
              <Link href="/dashboard/studio/contracts/new" className="font-semibold text-rose-600">
                {t("lập hợp đồng mới", "draft a new contract")}
              </Link>
              .
            </>
          ) : (
            t("Không có hợp đồng nào ở mục này.", "No contracts here.")
          )}
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((c) => {
            const paid = paidOf(c);
            const st = CONTRACT_STATUS[c.status as ContractStatusKey];
            return (
              <li key={c.id}>
                <Link href={`/dashboard/studio/contracts/${c.id}`} className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 transition hover:ring-rose-300">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                    {c.status === "SENT" && c.viewedAt && <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">{t("Khách đã xem", "Viewed by client")}</span>}
                    <span className="text-stone-500">
                      {t("Số", "No.")} {c.number}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-stone-900">{c.clientName}</p>
                  <p className="truncate text-sm text-stone-600">{c.title}</p>
                  {c.workDateText && <p className="truncate text-xs text-stone-500"><Icon name="calendar" /> {c.workDateText}</p>}
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.round((paid / Math.max(1, c.totalVnd)) * 100))}%` }} />
                  </div>
                  <p className="mt-1.5 flex justify-between text-xs tabular-nums text-stone-600">
                    <span>
                      {t("Đã thu", "Received")} {formatVnd(paid)}
                    </span>
                    <span className="font-semibold text-stone-900">{formatVnd(c.totalVnd)}</span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
