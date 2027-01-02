import type { Metadata } from "next";
import Link from "next/link";
import { deleteLedger } from "@/app/actions/studio-clients";
import { Icon } from "@/components/MenuIcon";
import { dayKey, formatDay, formatVnd, isMonthKey, monthLabel, shiftMonth } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { syncClients } from "@/lib/studio-clients";
import { loadStudioMoney, todayMonth } from "@/lib/studio-finance";
import { byCategory, byMonth, categoryOf } from "@/lib/studio-finance-rules";
import { CollectButton, LedgerForm } from "../clients/ClientForms";
import { PaidToggle } from "../contracts/ContractActions";
import { PrintPaidButton } from "../prints/PrintActions";

export const metadata: Metadata = { title: "Thu chi & công nợ" };

// Màu biểu đồ: xanh dương = thu, cam = chi (cặp phân biệt được cả với người mù màu đỏ – xanh lá); luôn kèm chú thích + bảng số
const IN_COLOR = "#2f5d50";
const OUT_COLOR = "#bb7440";

function short(n: number, lang: "vi" | "en") {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 })}${lang === "en" ? "B" : " tỷ"}`;
  if (a >= 1e6) return `${(n / 1e6).toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 })}${lang === "en" ? "M" : " tr"}`;
  if (a >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

export default async function FinancePage({ searchParams }: PageProps<"/dashboard/studio/finance">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  await syncClients(profile.id);
  const now = todayMonth();
  const month = isMonthKey(sp.thang) ? sp.thang : now;
  const [money, clients] = await Promise.all([
    loadStudioMoney(profile.id),
    db.studioClient.findMany({ where: { profileId: profile.id }, orderBy: { name: "asc" }, take: 1000, select: { id: true, name: true } }),
  ]);
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(month, i - 11));
  const series = byMonth(money.entries.map((e) => ({ month: e.month, kind: e.kind, amount: e.amount })), months);
  const cur = series.at(-1)!;
  const monthEntries = money.entries.filter((e) => e.month === month);
  const outCats = byCategory(monthEntries.map((e) => ({ month: e.month, kind: e.kind, amount: e.amount, category: e.category })), "out");
  const today = dayKey(new Date());
  const owed = money.debts.reduce((s, d) => s + d.amount, 0);
  const overdue = money.debts.filter((d) => d.due && d.due < today);
  const max = Math.max(1, ...series.flatMap((m) => [m.in, m.out]));
  const year = series.reduce((s, m) => ({ in: s.in + m.in, out: s.out + m.out }), { in: 0, out: 0 });
  const label = (e: (typeof monthEntries)[number]) => {
    if (e.source !== "ledger") return e.label;
    const c = categoryOf(e.kind, e.category ?? "");
    return e.note ? `${t(c.label, c.en)} · ${e.note}` : t(c.label, c.en);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
            <Icon name="arrowLeft" /> Creator Studio
          </Link>
          <h1 className="mt-2 text-3xl font-normal">
            <Icon name="wallet" /> {t("Thu chi & công nợ", "Income & debts")}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {t(
              "Tiền hợp đồng và cọc lịch đã nhận tự vào sổ; bạn ghi thêm các khoản chi (ê-kíp, đi lại, in ảnh…) để biết lãi thật mỗi tháng.",
              "Contract payments and booking deposits you received are counted automatically; add your expenses (crew, travel, prints…) to see your real monthly profit.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/studio/finance/report" className="btn-secondary !px-4 !py-2 text-sm">
            <Icon name="chart" /> {t("Báo cáo năm & xuất file", "Yearly report & export")}
          </Link>
          <Link href="/dashboard/studio/clients" className="btn-secondary !px-4 !py-2 text-sm">
            <Icon name="users" /> {t("Khách hàng", "Clients")}
          </Link>
        </div>
      </div>

      <nav className="flex items-center justify-between gap-2 rounded-2xl bg-white px-2 py-1.5 shadow-sm ring-1 ring-stone-200/70" aria-label={t("Chọn tháng", "Pick a month")}>
        <Link href={`?thang=${shiftMonth(month, -1)}`} className="rounded-md px-3 py-1.5 text-lg text-stone-600 hover:bg-stone-100" aria-label={t("Tháng trước", "Previous month")}>
          <Icon name="back" />
        </Link>
        <span className="font-semibold">{monthLabel(month, t.lang)}</span>
        {month < now ? (
          <Link href={`?thang=${shiftMonth(month, 1)}`} className="rounded-md px-3 py-1.5 text-lg text-stone-600 hover:bg-stone-100" aria-label={t("Tháng sau", "Next month")}>
            <Icon name="next" />
          </Link>
        ) : (
          <span className="px-3 py-1.5 text-lg text-stone-200" aria-hidden>
            <Icon name="next" />
          </span>
        )}
      </nav>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          [t("Thu trong tháng", "Income"), formatVnd(cur.in), ""],
          [t("Chi trong tháng", "Expenses"), formatVnd(cur.out), ""],
          [t("Lãi trong tháng", "Profit"), formatVnd(cur.profit), cur.profit < 0 ? "text-red-600" : "text-emerald-700"],
          [t("Còn phải thu", "Owed to you"), formatVnd(owed), owed ? "text-amber-700" : ""],
        ].map(([l, v, tone]) => (
          <div key={l} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
            <p className="text-xs font-semibold text-stone-500">{l}</p>
            <p className={`mt-1 break-words text-lg font-bold tabular-nums sm:text-xl ${tone || "text-stone-900"}`}>{v}</p>
          </div>
        ))}
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{t("12 tháng gần nhất", "Last 12 months")}</h2>
          <p className="flex items-center gap-3 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: IN_COLOR }} aria-hidden /> {t("Thu", "Income")} {formatVnd(year.in)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: OUT_COLOR }} aria-hidden /> {t("Chi", "Expenses")} {formatVnd(year.out)}
            </span>
          </p>
        </div>
        <div className="flex h-40 items-end gap-1 border-b border-stone-200 sm:gap-2" role="img" aria-label={t("Biểu đồ thu chi 12 tháng, số liệu ở bảng bên dưới", "12-month income and expense chart, figures in the table below")}>
          {series.map((m) => (
            <Link
              key={m.month}
              href={`?thang=${m.month}`}
              title={`${monthLabel(m.month, t.lang)}: ${t("thu", "income")} ${formatVnd(m.in)} · ${t("chi", "expenses")} ${formatVnd(m.out)} · ${t("lãi", "profit")} ${formatVnd(m.profit)}`}
              className={`group flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-t-md px-0.5 transition hover:bg-stone-100 ${m.month === month ? "bg-stone-100" : ""}`}
            >
              <span className="w-1/2 max-w-3 rounded-t" style={{ height: `${(m.in / max) * 100}%`, minHeight: m.in ? 2 : 0, background: IN_COLOR }} />
              <span className="w-1/2 max-w-3 rounded-t" style={{ height: `${(m.out / max) * 100}%`, minHeight: m.out ? 2 : 0, background: OUT_COLOR }} />
            </Link>
          ))}
        </div>
        <div className="flex gap-1 text-center text-[10px] text-stone-500 sm:gap-2">
          {series.map((m) => (
            <span key={m.month} className={`min-w-0 flex-1 ${m.month === month ? "font-bold text-stone-900" : ""}`}>
              {Number(m.month.slice(5))}
            </span>
          ))}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-stone-500">{t("Xem bảng số liệu", "Show the figures")}</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-right text-xs tabular-nums">
              <thead className="text-stone-500">
                <tr>
                  <th className="py-1 text-left font-semibold">{t("Tháng", "Month")}</th>
                  <th className="py-1 font-semibold">{t("Thu", "Income")}</th>
                  <th className="py-1 font-semibold">{t("Chi", "Expenses")}</th>
                  <th className="py-1 font-semibold">{t("Lãi", "Profit")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {[...series].reverse().map((m) => (
                  <tr key={m.month}>
                    <td className="py-1 text-left">{monthLabel(m.month, t.lang)}</td>
                    <td className="py-1">{short(m.in, t.lang)}</td>
                    <td className="py-1">{short(m.out, t.lang)}</td>
                    <td className={`py-1 font-semibold ${m.profit < 0 ? "text-red-600" : ""}`}>{short(m.profit, t.lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-6">
          <section id="cong-no" className="card scroll-mt-24 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">{t("Công nợ: khách còn phải trả", "Debts: still to collect")}</h2>
              {overdue.length > 0 && (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  {overdue.length} {t("khoản quá hạn", "overdue")} · {formatVnd(overdue.reduce((s, d) => s + d.amount, 0))}
                </span>
              )}
            </div>
            {money.debts.length === 0 ? (
              <p className="text-sm text-stone-500">{t("Không có khoản nào còn nợ.", "Nothing is owed right now.")}</p>
            ) : (
              <ul className="divide-y divide-stone-100 text-sm">
                {money.debts.map((d) => {
                  const late = d.due && d.due < today;
                  return (
                    <li key={`${d.source}:${d.id}`} className="flex items-start gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {d.client ? (
                            <Link href={`/dashboard/studio/clients/${d.client.id}`} className="hover:underline">
                              {d.clientName}
                            </Link>
                          ) : (
                            d.clientName || t("Khách", "Client")
                          )}
                        </p>
                        <Link href={d.href} className="line-clamp-2 break-words text-xs text-stone-500 hover:underline">
                          {d.source === "booking" && `${t("Lịch chưa có hợp đồng", "Booking without contract")} · `}
                          {d.label}
                        </Link>
                        {d.due && (
                          <p className={`text-xs ${late ? "font-semibold text-red-600" : "text-stone-500"}`}>
                            {late ? t("Quá hạn từ", "Overdue since") : t("Hạn", "Due")} {formatDay(d.due, t.lang)}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-semibold tabular-nums">{formatVnd(d.amount)}</span>
                        {d.source === "payment" ? <PaidToggle id={d.id} paid={false} /> : d.source === "print" ? <PrintPaidButton id={d.id} paid={false} /> : <CollectButton bookingId={d.id} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-bold">
              {t("Sổ tháng", "Entries in")} {monthLabel(month, t.lang)}
            </h2>
            {monthEntries.length === 0 ? (
              <p className="text-sm text-stone-500">{t("Tháng này chưa có khoản thu chi nào.", "No income or expenses this month.")}</p>
            ) : (
              <ul className="divide-y divide-stone-100 text-sm">
                {monthEntries.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      {e.href ? (
                        <Link href={e.href} className="block truncate hover:underline">
                          {label(e)}
                        </Link>
                      ) : (
                        <p className="truncate">{label(e)}</p>
                      )}
                      <p className="truncate text-xs text-stone-500">
                        {formatDay(e.day, t.lang)}
                        {e.client && (
                          <>
                            {" · "}
                            <Link href={`/dashboard/studio/clients/${e.client.id}`} className="hover:underline">
                              {e.client.name}
                            </Link>
                          </>
                        )}
                        {e.source !== "ledger" && ` · ${t("tự động", "automatic")}`}
                      </p>
                    </div>
                    <span className={`shrink-0 font-semibold tabular-nums ${e.kind === "in" ? "text-emerald-700" : "text-rose-700"}`}>
                      {e.kind === "in" ? "+" : "−"}
                      {formatVnd(e.amount)}
                    </span>
                    {e.source === "ledger" ? (
                      <form action={deleteLedger.bind(null, e.id.slice(2))}>
                        <button aria-label={t("Xóa khoản này", "Delete entry")} className="px-1 text-stone-400 hover:text-red-600">
                          ×
                        </button>
                      </form>
                    ) : (
                      <span className="w-4" aria-hidden />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card space-y-3">
            <h2 className="text-lg font-bold">{t("Ghi khoản thu / chi", "Record income / expense")}</h2>
            <LedgerForm clients={clients} />
          </section>

          {outCats.length > 0 && (
            <section className="card space-y-3">
              <h2 className="text-lg font-bold">{t("Chi tháng này theo hạng mục", "This month's expenses by category")}</h2>
              <ul className="space-y-2.5 text-sm">
                {outCats.map((c) => {
                  const cat = categoryOf("out", c.category);
                  return (
                    <li key={c.category}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate">
                          <Icon name={cat.icon} /> {t(cat.label, cat.en)}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">{formatVnd(c.amount)}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                        <div className="h-full rounded-full" style={{ width: `${(c.amount / cur.out) * 100}%`, background: OUT_COLOR }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
