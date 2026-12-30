import { categoryOf, type LedgerKind } from "./studio-finance-rules";

/**
 * Báo cáo năm của Studio (trang Thu chi → Báo cáo năm) và xuất file CSV mở bằng Excel / Google Sheets.
 * Thuần: nhận các dòng tiền đã tính sẵn (loadStudioMoney), không đụng db.
 */

export type ReportEntry = {
  source: "payment" | "deposit" | "ledger" | "print";
  kind: LedgerKind;
  amount: number;
  day: string;
  month: string;
  label: string;
  category?: string;
  note?: string | null;
  client: { id: string; name: string } | null;
};

/** Nguồn thu tự động (không phải khoản ghi tay) */
export const SOURCE_LABEL = {
  payment: { label: "Hợp đồng", en: "Contracts" },
  deposit: { label: "Cọc lịch chụp", en: "Booking deposits" },
  print: { label: "Đơn in ảnh", en: "Print orders" },
} as const;

/** Tên một dòng theo nguồn / hạng mục (dùng cho báo cáo và cột "Hạng mục" của CSV) */
export function entryGroup(e: Pick<ReportEntry, "source" | "kind" | "category">): { key: string; label: string; en: string } {
  if (e.source !== "ledger") return { key: e.source, ...SOURCE_LABEL[e.source] };
  const c = categoryOf(e.kind, e.category ?? "");
  return { key: `${e.kind}:${c.key}`, label: c.label, en: c.en };
}

const sumBy = <T,>(rows: T[], key: (r: T) => string, meta: (r: T) => { label: string; en: string }, amount: (r: T) => number) => {
  const out = new Map<string, { key: string; label: string; en: string; amount: number; count: number }>();
  for (const r of rows) {
    const k = key(r);
    const cur = out.get(k) ?? { key: k, ...meta(r), amount: 0, count: 0 };
    cur.amount += amount(r);
    cur.count++;
    out.set(k, cur);
  }
  return [...out.values()].sort((a, b) => b.amount - a.amount);
};

/** Tổng thu / chi / lãi của năm, theo quý, theo tháng, theo nguồn thu, hạng mục chi và khách mang lại nhiều nhất */
export function yearReport(entries: ReportEntry[], year: number) {
  const y = String(year);
  const rows = entries.filter((e) => e.month.startsWith(`${y}-`));
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${y}-${String(i + 1).padStart(2, "0")}`, in: 0, out: 0, profit: 0 }));
  for (const e of rows) months[Number(e.month.slice(5)) - 1][e.kind] += e.amount;
  for (const m of months) m.profit = m.in - m.out;
  const quarters = [0, 1, 2, 3].map((q) => {
    const ms = months.slice(q * 3, q * 3 + 3);
    const inn = ms.reduce((s, m) => s + m.in, 0);
    const out = ms.reduce((s, m) => s + m.out, 0);
    return { quarter: q + 1, in: inn, out, profit: inn - out };
  });
  const total = { in: quarters.reduce((s, q) => s + q.in, 0), out: quarters.reduce((s, q) => s + q.out, 0), profit: 0 };
  total.profit = total.in - total.out;
  const income = rows.filter((e) => e.kind === "in");
  return {
    year,
    total,
    quarters,
    months,
    incomeBy: sumBy(income, (e) => entryGroup(e).key, entryGroup, (e) => e.amount),
    expenseBy: sumBy(rows.filter((e) => e.kind === "out"), (e) => entryGroup(e).key, entryGroup, (e) => e.amount),
    topClients: sumBy(
      income.filter((e) => e.client),
      (e) => e.client!.id,
      (e) => ({ label: e.client!.name, en: e.client!.name }),
      (e) => e.amount,
    ).slice(0, 10),
    count: rows.length,
  };
}

/** % thay đổi so với năm trước (null khi năm trước bằng 0) */
export const changePct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / Math.abs(prev)) * 100) : null);

/** Các năm có dữ liệu (mới trước), luôn có năm hiện tại */
export function reportYears(entries: Pick<ReportEntry, "month">[], current: number) {
  const ys = new Set([current, ...entries.map((e) => Number(e.month.slice(0, 4))).filter((n) => n > 2000 && n <= current)]);
  return [...ys].sort((a, b) => b - a);
}

// ============ CSV ============

/**
 * Một ô CSV: bọc ngoặc kép khi cần, nhân đôi dấu ngoặc kép; chữ bắt đầu bằng = + - @ (công thức Excel)
 * thì thêm dấu ' phía trước để Excel không chạy (trừ khi chỉ là số / số điện thoại). Số giữ nguyên để Excel cộng được.
 */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = v.replace(/\r\n?/g, "\n");
  // Chỉ là số / số điện thoại ("+84 912…", "-5") thì không phải công thức: giữ nguyên để không lộ dấu '
  if (/^[=+\-@\t]/.test(s) && !/^[+-]?[\d\s().]+$/.test(s)) s = `'${s}`;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Bảng → CSV: có BOM UTF-8 để Excel đọc đúng tiếng Việt, xuống dòng CRLF */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** "2026-03-05" → "05/03/2026" (Excel ở VN hiểu là ngày) */
export const csvDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
