import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { formatVnd, monthLabel } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { getTr } from "@/lib/site-lang-server";
import { loadStudioMoney, todayMonth } from "@/lib/studio-finance";
import { changePct, reportYears, yearReport } from "@/lib/studio-report";

export const metadata: Metadata = { title: "Báo cáo năm · Thu chi Studio" };

type Tr = Awaited<ReturnType<typeof getTr>>;

/** Số gọn cho bảng trên điện thoại: 10,3 tr / 850k (số đầy đủ ở title) */
function short(n: number, lang: "vi" | "en") {
  const a = Math.abs(n);
  const f = (v: number) => v.toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 });
  if (a >= 1e9) return `${f(n / 1e9)}${lang === "en" ? "B" : " tỷ"}`;
  if (a >= 1e6) return `${f(n / 1e6)}${lang === "en" ? "M" : " tr"}`;
  if (a >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

function Money({ n, t, dash = false }: { n: number; t: Tr; dash?: boolean }) {
  if (dash && !n) return <>–</>;
  return <span title={formatVnd(n)}>{short(n, t.lang)}</span>;
}
type Group = { key: string; label: string; en: string; amount: number; count: number };

/** Một nhóm tiền thành các thanh ngang (một màu, có số và % ngay bên cạnh: không cần chú thích màu) */
function Bars({ rows, total, t, empty }: { rows: Group[]; total: number; t: Tr; empty: string }) {
  if (!rows.length) return <p className="text-sm text-stone-500">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.amount), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-stone-700">{t(r.label, r.en)}</span>
            <span className="shrink-0 tabular-nums font-semibold text-stone-900">
              {formatVnd(r.amount)} <span className="font-normal text-stone-500">· {total ? Math.round((r.amount / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-stone-100">
            <div className="h-2 rounded-full bg-stone-700" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Delta({ cur, prev, t, invert = false }: { cur: number; prev: number; t: Tr; invert?: boolean }) {
  const pct = changePct(cur, prev);
  if (pct === null) return <span className="text-stone-400">{t("chưa có năm trước để so", "no previous year")}</span>;
  const good = invert ? pct <= 0 : pct >= 0;
  return (
    <span className={good ? "text-emerald-700" : "text-red-600"}>
      {pct > 0 ? "▲" : pct < 0 ? "▼" : "="} {Math.abs(pct)}% {t("so với năm trước", "vs last year")}
    </span>
  );
}

export default async function FinanceReportPage({ searchParams }: PageProps<"/dashboard/studio/finance/report">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  const money = await loadStudioMoney(profile.id);
  const current = Number(todayMonth().slice(0, 4));
  const years = reportYears(money.entries, current);
  const asked = Number(Array.isArray(sp.nam) ? sp.nam[0] : sp.nam);
  const year = years.includes(asked) ? asked : current;
  const r = yearReport(money.entries, year);
  const prev = yearReport(money.entries, year - 1);
  const owed = money.debts.reduce((s, d) => s + d.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio/finance" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          ← {t("Thu chi & công nợ", "Income & debts")}
        </Link>
        <h1 className="mt-2 text-3xl font-bold">
          <Icon name="chart" /> {t(`Báo cáo năm ${year}`, `${year} report`)}
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          {t("Thu theo ngày nhận tiền; chi là các khoản bạn ghi trong sổ.", "Income counts on the day money arrived; expenses are what you logged.")}
        </p>
      </div>

      {years.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label={t("Chọn năm", "Pick a year")}>
          {years.map((y) => (
            <Link key={y} href={`?nam=${y}`} aria-current={y === year ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-semibold ring-1 ${y === year ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-200 hover:ring-stone-300"}`}>
              {y}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          { l: t("Tổng thu", "Income"), v: r.total.in, d: <Delta cur={r.total.in} prev={prev.total.in} t={t} /> },
          { l: t("Tổng chi", "Expenses"), v: r.total.out, d: <Delta cur={r.total.out} prev={prev.total.out} t={t} invert /> },
          { l: t("Lãi", "Profit"), v: r.total.profit, d: <Delta cur={r.total.profit} prev={prev.total.profit} t={t} />, tone: r.total.profit < 0 ? "text-red-600" : "text-emerald-700" },
          { l: t("Còn phải thu (hiện tại)", "Owed to you (now)"), v: owed, d: <span className="text-stone-500">{money.debts.length} {t("khoản", "items")}</span>, tone: owed ? "text-amber-700" : "" },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 sm:text-[11px]">{k.l}</p>
            <p className={`mt-1 break-words text-lg font-bold tabular-nums sm:text-xl ${k.tone || "text-stone-900"}`}>{formatVnd(k.v)}</p>
            <p className="mt-0.5 text-[11px] leading-snug">{k.d}</p>
          </div>
        ))}
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{t("Theo quý và tháng", "By quarter and month")}</h2>
          <p className="text-xs text-stone-500">{t("tr = triệu đồng, k = nghìn đồng", "M = million VND, k = thousand VND")}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-stone-500">
              <tr>
                <th className="py-1.5 text-left font-semibold">{t("Kỳ", "Period")}</th>
                <th className="py-1.5 font-semibold">{t("Thu", "Income")}</th>
                <th className="py-1.5 font-semibold">{t("Chi", "Expenses")}</th>
                <th className="py-1.5 font-semibold">{t("Lãi", "Profit")}</th>
              </tr>
            </thead>
            {r.quarters.map((q) => (
              <tbody key={q.quarter} className="border-t border-stone-200">
                <tr className="font-semibold">
                  <td className="py-1.5 text-left">{t(`Quý ${q.quarter}`, `Q${q.quarter}`)}</td>
                  <td className="py-1.5 pl-3"><Money n={q.in} t={t} /></td>
                  <td className="py-1.5 pl-3"><Money n={q.out} t={t} /></td>
                  <td className={`py-1.5 pl-3 ${q.profit < 0 ? "text-red-600" : ""}`}><Money n={q.profit} t={t} /></td>
                </tr>
                {r.months.slice((q.quarter - 1) * 3, q.quarter * 3).map((m) => (
                  <tr key={m.month} className="text-xs text-stone-600">
                    <td className="whitespace-nowrap py-1 pl-3 text-left">
                      <Link href={`/dashboard/studio/finance?thang=${m.month}`} title={monthLabel(m.month, t.lang)} className="hover:text-stone-900 hover:underline">
                        {t(`Tháng ${Number(m.month.slice(5))}`, monthLabel(m.month, "en").split(" ")[0])}
                      </Link>
                    </td>
                    <td className="py-1 pl-3"><Money n={m.in} t={t} dash /></td>
                    <td className="py-1 pl-3"><Money n={m.out} t={t} dash /></td>
                    <td className={`py-1 pl-3 ${m.profit < 0 ? "text-red-600" : ""}`}>{m.in || m.out ? <Money n={m.profit} t={t} /> : "–"}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card space-y-4">
          <h2 className="text-lg font-bold">{t("Thu từ đâu", "Where income came from")}</h2>
          <Bars rows={r.incomeBy} total={r.total.in} t={t} empty={t("Năm này chưa có khoản thu.", "No income this year.")} />
        </section>
        <section className="card space-y-4">
          <h2 className="text-lg font-bold">{t("Chi vào đâu", "Where money went")}</h2>
          <Bars rows={r.expenseBy} total={r.total.out} t={t} empty={t("Năm này chưa ghi khoản chi nào.", "No expenses logged this year.")} />
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="text-lg font-bold">{t("Khách mang lại nhiều nhất", "Top clients")}</h2>
        {r.topClients.length ? (
          <ol className="divide-y divide-stone-100">
            {r.topClients.map((c, i) => (
              <li key={c.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link href={`/dashboard/studio/clients/${c.key}`} className="min-w-0 truncate hover:underline">
                  <span className="mr-2 inline-block w-5 text-right tabular-nums text-stone-400">{i + 1}.</span>
                  {c.label}
                </Link>
                <span className="shrink-0 tabular-nums font-semibold">
                  {formatVnd(c.amount)} <span className="font-normal text-stone-500">· {c.count} {t("khoản", "items")}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-stone-500">{t("Chưa có khoản thu nào gắn với khách trong năm này.", "No income linked to a client this year.")}</p>
        )}
      </section>

      <section id="xuat-file" className="card scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold">
          <Icon name="download" /> {t("Xuất file", "Export")}
        </h2>
        <p className="text-sm text-stone-500">
          {t("File CSV mở được bằng Excel, Google Sheets hoặc Numbers (tiếng Việt hiển thị đúng, số tiền là số để cộng được).", "CSV files open in Excel, Google Sheets or Numbers (Vietnamese shows correctly, amounts are numbers you can sum).")}
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            { href: `/api/studio/xuat/thu-chi?nam=${year}`, label: t(`Sổ thu chi ${year}`, `${year} ledger`) },
            { href: "/api/studio/xuat/thu-chi", label: t("Sổ thu chi (tất cả)", "Ledger (all years)") },
            { href: "/api/studio/xuat/cong-no", label: t("Công nợ hiện tại", "Current debts") },
            { href: "/api/studio/xuat/khach", label: t("Danh sách khách hàng", "Client list") },
          ].map((f) => (
            <a key={f.href} href={f.href} download className="btn-secondary px-4 py-2 text-sm">
              <Icon name="download" /> {f.label}
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
