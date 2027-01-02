"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { Icon, type MenuIconName } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { deleteBudgetItem, saveBudgetItem, seedBudget, setBudgetFunds, setBudgetTotal, type BudgetInput } from "@/app/actions/budget";
import {
  BUDGET_CATEGORIES,
  BUDGET_PHASES,
  BUDGET_SIDES,
  INCOME_CATEGORIES,
  MAX_PAYMENTS,
  budgetTotals,
  isDueSoon,
  isOverdue,
  paidOf,
  payStatus,
  remainingOf,
  todayVN,
  type BudgetItemData,
  type BudgetKind,
  type BudgetPayment,
  type BudgetPhase,
  type BudgetSide,
  type PayStatus,
} from "@/lib/budget";
import { BOOK_PARAM, GIFTS_BOOK, type Book, type GiftData } from "@/lib/gifts";
import { GiftBook } from "./gifts/GiftBook";
import { MoneyInput, Sheet, compact, money, short, type Lang } from "./ui";
import { TAB_CLS, TabBody } from "../plan/PlanningNav";

type Filter = "all" | "todo" | "deposit" | "paid" | "unpriced";
/** flow = theo trình tự đám cưới (giai đoạn → hạng mục), due = theo hạn trả, amount = theo số tiền */
type Sort = "flow" | "due" | "amount";

function fmtDay(lang: Lang, d: string) {
  const [y, m, day] = d.split("-");
  return lang === "en" ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : `${day}/${m}/${y}`;
}

const catOf = (it: Pick<BudgetItemData, "kind" | "category">): { vi: string; en: string; icon: MenuIconName } =>
  it.kind === "INCOME"
    ? (INCOME_CATEGORIES[it.category as keyof typeof INCOME_CATEGORIES] ?? INCOME_CATEGORIES.other)
    : (BUDGET_CATEGORIES[it.category as keyof typeof BUDGET_CATEGORIES] ?? BUDGET_CATEGORIES.other);

const STATUS: Record<PayStatus, { vi: string; en: string; cls: string }> = {
  unpriced: { vi: "Chưa có giá", en: "No price yet", cls: "bg-stone-100 text-stone-500" },
  unpaid: { vi: "Chưa trả", en: "Unpaid", cls: "bg-rose-50 text-rose-700" },
  deposit: { vi: "Đã cọc", en: "Deposit paid", cls: "bg-amber-50 text-amber-800" },
  paid: { vi: "Trả đủ", en: "Paid in full", cls: "bg-emerald-50 text-emerald-700" },
};

/**
 * Sổ thu chi: thẻ tổng (thu, chi, đã trả, còn phải trả, dư / thiếu), nhắc hạn trả, khoản chi theo hạng mục với nút tick
 * trạng thái (trống = chưa trả, nửa = đã cọc, ✓ = trả đủ), khoản thu, xuất Excel. Bấm một dòng để sửa và ghi từng lần cọc / trả.
 */
export function BudgetBook({
  initialItems,
  initialTotal,
  initialFunds,
  giftBook,
  initialBook,
  initialNew = null,
  planTasks = {},
  planSub,
  lang,
}: {
  initialItems: BudgetItemData[];
  initialTotal: number | null;
  initialFunds: number | null;
  /** Sổ tiền mừng: các phong bì và tên gợi ý từ danh sách khách mời; tổng tiền tính vào khoản thu */
  giftBook: { initial: GiftData[]; suggestions: { name: string; side: BudgetSide; group: string | null }[] };
  initialBook: Book;
  /** ?them=<hạng mục>&ten=… (từ Kế hoạch cưới hoặc thẻ Chuẩn bị cưới): mở sẵn ô thêm khoản chi */
  initialNew?: { category: string; title: string } | null;
  /** Việc trong Kế hoạch cưới theo hạng mục chi, hiện trên đầu hạng mục */
  planTasks?: Record<string, { title: string; done: boolean; dueOn: string | null }[]>;
  /** Dòng phụ của tab "Việc cần làm" (Kế hoạch cưới) */
  planSub?: string;
  lang: Lang;
}) {
  const tr = useTr();
  const [items, setItems] = useState(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [tab, setTab] = useState<BudgetKind>("EXPENSE");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("flow");
  const [editing, setEditing] = useState<BudgetInput | null>(() =>
    initialNew
      ? { kind: "EXPENSE", category: initialNew.category, title: initialNew.title, amount: 0, planned: null, payments: [], dueOn: null, side: "both", vendor: null, note: null }
      : null,
  );
  // Bỏ ?them / ?ten khỏi địa chỉ để tải lại trang không mở lại ô thêm khoản chi
  useEffect(() => {
    if (!initialNew) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("them");
    url.searchParams.delete("ten");
    window.history.replaceState(window.history.state, "", url);
  }, [initialNew]);
  const [funds, setFunds] = useState(initialFunds);
  const [editBudget, setEditBudget] = useState(false);
  const [editFunds, setEditFunds] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const today = todayVN();
  const [book, setBook] = useState<Book>(initialBook);
  const [gifts, setGifts] = useState(() => ({ total: giftBook.initial.reduce((n, g) => n + g.amount, 0), count: giftBook.initial.length }));
  const onGiftTotals = useCallback((total: number, count: number) => setGifts((g) => (g.total === total && g.count === count ? g : { total, count })), []);
  /** Đổi sổ, giữ trên địa chỉ để tải lại trang vẫn ở đúng sổ */
  const openBook = (b: Book) => {
    setBook(b);
    const url = new URL(window.location.href);
    if (b === "gifts") url.searchParams.set(BOOK_PARAM, GIFTS_BOOK);
    else url.searchParams.delete(BOOK_PARAM);
    window.history.replaceState(window.history.state, "", url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const t = useMemo(() => budgetTotals(items, funds ?? 0, gifts.total), [items, funds, gifts.total]);
  const expenses = items.filter((i) => i.kind === "EXPENSE");
  const incomes = items.filter((i) => i.kind === "INCOME");
  const alerts = expenses.filter((i) => isOverdue(i, today) || isDueSoon(i, today)).sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? ""));

  const upsert = (it: BudgetItemData) => setItems((list) => (list.some((x) => x.id === it.id) ? list.map((x) => (x.id === it.id ? it : x)) : [...list, it]));
  const save = (input: BudgetInput, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await saveBudgetItem(input);
      if (r.error) setError(r.error);
      if (r.item) {
        upsert(r.item);
        after?.();
      }
    });

  /** Nút tick: chưa đủ → trả nốt phần còn lại hôm nay; đã đủ → bỏ lần trả cuối */
  const toggleDone = (it: BudgetItemData) => {
    if (it.amount <= 0 && paidOf(it) === 0) return setEditing(it);
    const st = payStatus(it);
    if (st === "paid") {
      if (!it.payments.length) return;
      const last = it.payments[it.payments.length - 1];
      if (!confirm(tr(`Bỏ lần trả ${money(lang, last.a)} ngày ${fmtDay(lang, last.d)}?`, `Remove the ${money(lang, last.a)} payment of ${fmtDay(lang, last.d)}?`))) return;
      save({ ...it, payments: it.payments.slice(0, -1) });
    } else {
      if (it.payments.length >= MAX_PAYMENTS) return setEditing(it);
      save({ ...it, payments: [...it.payments, { a: remainingOf(it), d: today, n: tr("Trả nốt", "Final payment") }] });
    }
  };

  const newItem = (kind: BudgetKind, category?: string): BudgetInput => ({
    kind,
    category: category ?? (kind === "INCOME" ? "gifts" : "venue"),
    title: "",
    amount: 0,
    planned: null,
    payments: [],
    dueOn: null,
    side: "both",
    vendor: null,
    note: null,
  });

  const exportCsv = () => {
    const head = [tr("Loại", "Type"), tr("Hạng mục", "Category"), tr("Tên khoản", "Item"), tr("Bên", "Side"), tr("Dịch vụ / người gửi", "Vendor / from"), tr("Tổng tiền", "Amount"), tr("Đã trả", "Paid"), tr("Còn lại", "Remaining"), tr("Trạng thái", "Status"), tr("Hạn / ngày", "Due / date"), tr("Ghi chú", "Note")];
    const rows = [...expenses, ...incomes].map((it) => {
      const c = catOf(it);
      const exp = it.kind === "EXPENSE";
      return [
        exp ? tr("Chi", "Cost") : tr("Thu", "Income"),
        tr(c.vi, c.en),
        it.title,
        tr(BUDGET_SIDES[it.side].vi, BUDGET_SIDES[it.side].en),
        it.vendor ?? "",
        String(it.amount),
        exp ? String(paidOf(it)) : "",
        exp ? String(remainingOf(it)) : "",
        exp ? tr(STATUS[payStatus(it)].vi, STATUS[payStatus(it)].en) : "",
        it.dueOn ?? "",
        [it.note ?? "", ...(exp ? it.payments.map((p) => `${p.d}: ${p.a}${p.n ? ` (${p.n})` : ""}`) : [])].filter(Boolean).join(" | "),
      ];
    });
    const sum = [
      [],
      [tr("Tiền có sẵn", "Money on hand"), "", "", "", "", String(t.funds)],
      [tr("Sổ tiền mừng", "Gift book"), "", "", "", "", String(t.gifts)],
      [tr("Tổng thu", "Total income"), "", "", "", "", String(t.income)],
      [tr("Tổng chi", "Total costs"), "", "", "", "", String(t.expense), String(t.paid), String(t.remaining)],
      [tr("Tiền còn trong tay", "Money left now"), "", "", "", "", String(t.cash)],
      [t.balance >= 0 ? tr("Trả hết còn dư", "Left over after paying all") : tr("Trả hết còn thiếu", "Short after paying all"), "", "", "", "", String(Math.abs(t.balance))],
    ];
    const csv = [head, ...rows, ...sum].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${tr("thu-chi-dam-cuoi", "wedding-budget")}-${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const shown = expenses.filter((it) => {
    const st = payStatus(it);
    return filter === "all" || (filter === "todo" ? st === "unpaid" || st === "deposit" : st === filter);
  });
  const catKey = (it: BudgetItemData) => (BUDGET_CATEGORIES[it.category as keyof typeof BUDGET_CATEGORIES] ? (it.category as keyof typeof BUDGET_CATEGORIES) : "other");
  // Trong một hạng mục: giữ thứ tự khách thêm (sortOrder), không nhảy chỗ khi tick
  const phases = (Object.keys(BUDGET_PHASES) as BudgetPhase[])
    .map((ph) => ({
      key: ph,
      groups: (Object.keys(BUDGET_CATEGORIES) as (keyof typeof BUDGET_CATEGORIES)[])
        .filter((k) => BUDGET_CATEGORIES[k].phase === ph)
        .map((k) => ({ key: k, items: shown.filter((it) => catKey(it) === k) }))
        .filter((g) => g.items.length > 0),
    }))
    .filter((p) => p.groups.length > 0);
  /** Theo hạn trả: còn nợ có hạn (sớm nhất trước) → còn nợ chưa hẹn → chưa có giá → đã trả đủ */
  const rank = (it: BudgetItemData) => {
    const st = payStatus(it);
    return st === "paid" ? 3 : st === "unpriced" ? 2 : it.dueOn ? 0 : 1;
  };
  const flat =
    sort === "due"
      ? [...shown].sort((a, b) => rank(a) - rank(b) || (a.dueOn ?? "").localeCompare(b.dueOn ?? "") || remainingOf(b) - remainingOf(a))
      : [...shown].sort((a, b) => Math.max(b.amount, paidOf(b)) - Math.max(a.amount, paidOf(a)) || a.sortOrder - b.sortOrder);
  const used = total ? Math.min(100, (t.expense / total) * 100) : 0;
  const over = !!total && t.expense > total;

  return (
    <div className="mt-6">
      {/* Ba sổ chuẩn bị cưới (cùng kiểu PlanningNav trên trang Kế hoạch): việc cần làm là link, thu chi / tiền mừng đổi tại chỗ */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-100 p-1.5" role="tablist" aria-label={tr("Sổ chuẩn bị cưới", "Wedding planning books")}>
        <Link href="/dashboard/plan" className={TAB_CLS(false)}>
          <TabBody tab={{ key: "plan", icon: "clipboard", label: tr("Việc cần làm", "To-dos"), short: tr("Kế hoạch", "Plan"), sub: planSub ?? tr("Danh sách gợi ý", "Ready-made list") }} on={false} />
        </Link>
        {(
          [
            ["budget", "wallet", tr("Thu chi", "Budget"), tr(`Chi ${short(lang, t.expense)}`, `Costs ${short(lang, t.expense)}`)],
            ["gifts", "gift", tr("Tiền mừng", "Gifts"), gifts.count ? tr(`${gifts.count} phong bì · ${short(lang, gifts.total)}`, `${gifts.count} · ${short(lang, gifts.total)}`) : tr("Ai mừng bao nhiêu", "Who gave what")],
          ] as [Book, MenuIconName, string, string][]
        ).map(([k, icon, label, sub]) => (
          <button key={k} type="button" role="tab" aria-selected={book === k} onClick={() => openBook(k)} className={TAB_CLS(book === k)}>
            <TabBody tab={{ key: k, icon, label, sub }} on={book === k} />
          </button>
        ))}
      </div>

      <div className={book === "gifts" ? "mt-6" : "hidden"}>
        <GiftBook initial={giftBook.initial} suggestions={giftBook.suggestions} lang={lang} onTotals={onGiftTotals} />
      </div>

    <div className={book === "budget" ? "mt-6 space-y-6" : "hidden"}>
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}

      {/* Ví: tiền có sẵn + khoản thu − đã trả; bên dưới là còn phải trả và dư / thiếu sau khi trả hết */}
      <section className={`overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-7 ${t.balance >= 0 ? "bg-emerald-800" : "bg-rose-600"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white/75">{tr("Tiền còn trong tay", "Money left now")}</p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums sm:text-4xl">
              {t.cash < 0 ? "−" : ""}
              {money(lang, Math.abs(t.cash))}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditFunds(true)}
            className="shrink-0 whitespace-nowrap rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/30 transition hover:bg-white/25"
          >
            <Icon name="wallet" /> {funds ? tr("Sửa tiền có sẵn", "Edit savings") : tr("Nhập tiền đang có", "Add your money")}
          </button>
        </div>

        {funds == null && t.income === 0 ? (
          <button
            type="button"
            onClick={() => setEditFunds(true)}
            className="mt-4 block w-full rounded-2xl bg-white px-4 py-3.5 text-left text-stone-800 shadow-sm transition hover:bg-stone-50"
          >
            <span className="block text-sm font-bold">{tr("Hai bạn đang có bao nhiêu tiền cho đám cưới?", "How much money do you have for the wedding?")}</span>
            <span className="mt-0.5 block text-xs text-stone-500">
              {tr("Nhập số tiền đang có, mỗi lần đặt cọc / thanh toán sổ sẽ tự trừ đi và cho biết còn lại bao nhiêu.", "Enter what you have; every deposit or payment is taken off and you see what's left.")}
            </span>
          </button>
        ) : (
          <div className="mt-4 grid divide-y divide-white/20 rounded-2xl bg-white/12 ring-1 ring-white/20 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:py-2.5 sm:text-center">
            <button type="button" onClick={() => setEditFunds(true)} className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-2 text-left hover:bg-white/5 sm:block sm:px-1 sm:py-0 sm:text-center">
              <span className="block text-xs text-white/75 sm:text-[11px]">{tr("Có sẵn", "Savings")}</span>
              <span className="block font-bold tabular-nums sm:mt-0.5 sm:text-base">{short(lang, t.funds)}</span>
            </button>
            <div className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-2 sm:block sm:px-1 sm:py-0">
              <span className="block text-xs text-white/75 sm:text-[11px]">+ {tr("Đã thu", "Received")}</span>
              <span className="block font-bold tabular-nums sm:mt-0.5 sm:text-base">{short(lang, t.income)}</span>
            </div>
            <div className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-2 sm:block sm:px-1 sm:py-0">
              <span className="block text-xs text-white/75 sm:text-[11px]">− {tr("Đã trả", "Paid")}</span>
              <span className="block font-bold tabular-nums sm:mt-0.5 sm:text-base">{short(lang, t.paid)}</span>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-white/20 pt-3 text-sm">
          <span className="text-white/85">
            {tr("Còn phải trả", "Still to pay")} <b className="tabular-nums text-white">{short(lang, t.remaining)}</b>
          </span>
          <span className="text-white/85">
            {t.balance >= 0 ? tr("Trả hết còn dư", "After paying all, left") : tr("Trả hết còn thiếu", "After paying all, short")}{" "}
            <b className="tabular-nums text-white">{short(lang, Math.abs(t.balance))}</b>
          </span>
        </div>
      </section>

      {/* Thẻ tổng */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tr("Tổng thu", "Income")} value={short(lang, t.income)} tone="emerald" icon="wallet" sub={tr(`${incomes.length} khoản · ${gifts.count} phong bì`, `${incomes.length} entries · ${gifts.count} gifts`)} />
        <Stat
          label={tr("Tổng chi", "Total costs")}
          value={short(lang, t.expense)}
          tone="stone"
          icon="chart"
          sub={
            <button type="button" onClick={() => setEditBudget(true)} className="font-semibold text-rose-600 underline-offset-2 hover:underline">
              {total ? tr(`Ngân sách ${short(lang, total)}`, `Budget ${short(lang, total)}`) : tr("Đặt ngân sách", "Set a budget")}
            </button>
          }
        >
          {total ? (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" title={`${Math.round((t.expense / total) * 100)}%`}>
              <div className={`h-full rounded-full ${over ? "bg-red-500" : used > 85 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${used}%` }} />
            </div>
          ) : null}
        </Stat>
        <Stat label={tr("Đã trả", "Paid")} value={short(lang, t.paid)} tone="sky" icon="checkCircle" sub={tr(`${t.counts.paid} trả đủ · ${t.counts.deposit} đã cọc`, `${t.counts.paid} paid · ${t.counts.deposit} deposits`)} />
        <Stat
          label={tr("Còn phải trả", "Still due")}
          value={short(lang, t.remaining)}
          tone="rose"
          icon="card"
          sub={alerts.length ? <span className="font-semibold text-red-600">{tr(`${alerts.length} khoản sắp / quá hạn`, `${alerts.length} due soon / overdue`)}</span> : tr(`${t.counts.unpaid + t.counts.deposit} khoản chưa xong`, `${t.counts.unpaid + t.counts.deposit} open`)}
        />
      </section>
      {over && (
        <p className="-mt-3 text-sm font-semibold text-red-600">
          <Icon name="warning" /> {tr(`Vượt ngân sách ${money(lang, t.expense - total!)}`, `Over budget by ${money(lang, t.expense - total!)}`)}
        </p>
      )}

      {/* Nhắc hạn trả */}
      {alerts.length > 0 && (
        <section className="card border p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="bell" /> {tr("Sắp đến hạn thanh toán", "Payments due soon")}
          </h2>
          <ul className="mt-3 divide-y divide-stone-100">
            {alerts.map((it) => {
              const late = isOverdue(it, today);
              return (
                <li key={it.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${late ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                      {late ? tr("Quá hạn", "Overdue") : fmtDay(lang, it.dueOn!)}
                    </span>
                    <button type="button" onClick={() => setEditing(it)} className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-rose-600">
                      {it.title}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-semibold tabular-nums">
                      <span className="mr-1 text-xs font-normal text-stone-500 sm:hidden">{tr("Còn", "Left")}</span>
                      {money(lang, remainingOf(it))}
                    </span>
                    <button type="button" disabled={pending} onClick={() => toggleDone(it)} className="shrink-0 rounded-md bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-700 disabled:opacity-50">
                      <Icon name="check" /> {tr("Đã trả nốt", "Mark paid")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Thanh công cụ */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-stone-100 p-1" role="tablist">
          {(["EXPENSE", "INCOME"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${tab === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
            >
              {k === "EXPENSE" ? tr(`Khoản chi · ${expenses.length}`, `Costs · ${expenses.length}`) : tr(`Khoản thu · ${incomes.length}`, `Income · ${incomes.length}`)}
            </button>
          ))}
        </div>
        <span className="ml-auto flex gap-2">
          {items.length > 0 && (
            <button type="button" onClick={exportCsv} className="btn-secondary !px-4 !py-2 text-sm">
              <Icon name="download" /> <span className="max-sm:hidden">{tr("Xuất Excel", "Export")}</span>
            </button>
          )}
          <button type="button" onClick={() => setEditing(newItem(tab))} className="btn-primary !px-4 !py-2 text-sm max-sm:hidden">
            <Icon name="plus" /> {tab === "EXPENSE" ? tr("Thêm khoản chi", "Add a cost") : tr("Thêm khoản thu", "Add income")}
          </button>
        </span>
      </div>

      {tab === "EXPENSE" ? (
        expenses.length === 0 ? (
          <Empty
            title={tr("Chưa có khoản chi nào", "No costs yet")}
            text={tr("Bắt đầu nhanh với danh sách các khoản thường gặp của một đám cưới, rồi điền giá và tick khi đã cọc / trả.", "Start with the usual wedding costs, then fill in prices and tick them off as you pay.")}
          >
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await seedBudget(lang);
                  setItems((l) => [...l, ...r.items.filter((x) => !l.some((y) => y.id === x.id))]);
                })
              }
              className="btn-primary"
            >
              {tr("Tạo danh sách gợi ý", "Use the starter list")}
            </button>
            <button type="button" onClick={() => setEditing(newItem("EXPENSE"))} className="btn-secondary">
              {tr("Tự thêm từng khoản", "Add my own")}
            </button>
          </Empty>
        ) : (
          <>
            <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none]">
              {(
                [
                  ["all", tr("Tất cả", "All"), expenses.length],
                  ["todo", tr("Chưa xong", "Open"), t.counts.unpaid + t.counts.deposit],
                  ["deposit", tr("Đã cọc", "Deposit paid"), t.counts.deposit],
                  ["paid", tr("Trả đủ", "Paid"), t.counts.paid],
                  ["unpriced", tr("Chưa có giá", "No price"), t.counts.unpriced],
                ] as [Filter, string, number][]
              ).map(([k, label, n]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={filter === k}
                  onClick={() => setFilter(k)}
                  className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold ring-1 ${filter === k ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200 hover:ring-stone-400"}`}
                >
                  {label} <span className="opacity-60">{n}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="shrink-0 font-semibold text-stone-500">{tr("Sắp xếp", "Sort")}</span>
              <div className="flex min-w-0 rounded-lg bg-stone-100 p-0.5" role="radiogroup" aria-label={tr("Sắp xếp", "Sort")}>
                {(
                  [
                    ["flow", tr("Trình tự cưới", "Wedding order")],
                    ["due", tr("Hạn trả", "Due date")],
                    ["amount", tr("Số tiền", "Amount")],
                  ] as [Sort, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={sort === k}
                    onClick={() => setSort(k)}
                    className={`whitespace-nowrap rounded-md px-3 py-1 font-semibold transition ${sort === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {shown.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">{tr("Không có khoản nào ở mục này.", "Nothing here.")}</p>
            ) : sort === "flow" ? (
              <div className="space-y-7">
                {phases.map((ph, i) => {
                  const P = BUDGET_PHASES[ph.key];
                  const pt = budgetTotals(ph.groups.flatMap((g) => g.items));
                  return (
                    <div key={ph.key}>
                      <div className="mb-3 flex items-end justify-between gap-3 px-1">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-stone-900 text-xs font-bold text-white">{ph.key === "other" ? "+" : i + 1}</span>
                          <div className="min-w-0">
                            <h3 className="text-base font-bold leading-tight">{tr(P.vi, P.en)}</h3>
                            {P.hint.vi && <p className="truncate text-xs text-stone-500">{tr(P.hint.vi, P.hint.en)}</p>}
                          </div>
                        </div>
                        <p className="shrink-0 text-right text-xs tabular-nums text-stone-500">
                          <b className="block text-sm text-stone-800">{short(lang, pt.expense)}</b>
                          {pt.remaining > 0 ? tr(`còn ${short(lang, pt.remaining)}`, `${short(lang, pt.remaining)} left`) : pt.expense > 0 ? tr("đã trả xong", "all paid") : ""}
                        </p>
                      </div>
                      <div className="space-y-3">
                        {ph.groups.map((g) => {
                          const c = BUDGET_CATEGORIES[g.key];
                          const gt = budgetTotals(g.items);
                          const pt = planTasks[g.key] ?? [];
                          const task = pt.find((x) => !x.done) ?? pt[0];
                          return (
                            <section key={g.key} id={`hm-${g.key}`} className="card scroll-mt-28 overflow-hidden border">
                              <header className="flex items-center gap-3 border-b border-stone-100 bg-stone-50/60 px-4 py-3">
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-lg text-rose-600 ring-1 ring-stone-200">
                                  <Icon name={c.icon} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <h4 className="truncate text-sm font-semibold">{tr(c.vi, c.en)}</h4>
                                  <p className="text-xs text-stone-500 tabular-nums">
                                    {tr("Đã trả", "Paid")} {short(lang, gt.paid)} / {short(lang, gt.expense)}
                                  </p>
                                  {task && (
                                    <Link href="/dashboard/plan" className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${task.done ? "bg-emerald-50 text-emerald-700" : task.dueOn && task.dueOn < today ? "bg-red-50 text-red-600" : "bg-rose-50 text-rose-700"}`}>
                                      <Icon name="clipboard" />
                                      <span className="truncate">
                                        {task.done ? "✓ " : ""}
                                        {task.title}
                                        {!task.done && task.dueOn ? ` · ${fmtDay(lang, task.dueOn).slice(0, lang === "en" ? 99 : 5)}` : ""}
                                      </span>
                                    </Link>
                                  )}
                                </div>
                                <button type="button" onClick={() => setEditing(newItem("EXPENSE", g.key))} className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50" aria-label={tr(`Thêm vào ${c.vi}`, `Add to ${c.en}`)}>
                                  <Icon name="plus" /> <span className="max-sm:hidden">{tr("Thêm", "Add")}</span>
                                </button>
                              </header>
                              <ul className="divide-y divide-stone-100">
                                {g.items.map((it) => (
                                  <ExpenseRow key={it.id} it={it} lang={lang} today={today} busy={pending} onToggle={() => toggleDone(it)} onOpen={() => setEditing(it)} />
                                ))}
                              </ul>
                            </section>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <section className="card overflow-hidden border">
                <ul className="divide-y divide-stone-100">
                  {flat.map((it) => (
                    <ExpenseRow key={it.id} it={it} lang={lang} today={today} busy={pending} showCategory onToggle={() => toggleDone(it)} onOpen={() => setEditing(it)} />
                  ))}
                </ul>
              </section>
            )}
            <SideSplit lang={lang} t={t} />
          </>
        )
      ) : (
        <div className="space-y-4">
          <button type="button" onClick={() => openBook("gifts")} className="br-lift group flex w-full items-center gap-3 rounded-2xl bg-rose-50 p-4 text-left ring-1 ring-rose-100">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-xl text-rose-600 ring-1 ring-rose-100">
              <Icon name="gift" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{tr("Sổ tiền mừng cưới", "Wedding gift book")}</span>
              <span className="block text-xs text-stone-500">
                {gifts.count
                  ? tr(`${gifts.count} phong bì · đã tính vào tổng thu`, `${gifts.count} gifts · counted in income`)
                  : tr("Ghi ai mừng bao nhiêu, thống kê và nhớ để đi lại", "Note who gave what, see stats, remember to return the favour")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              {gifts.count > 0 && <b className="block text-sm tabular-nums text-emerald-700">+{short(lang, gifts.total)}</b>}
              <span className="text-xs font-semibold text-rose-600">
                {gifts.count ? tr("Mở sổ", "Open") : tr("Bắt đầu ghi", "Start")} <span className="br-arrow" aria-hidden><Icon name="arrowRight" /></span>
              </span>
            </span>
          </button>
      {incomes.length === 0 ? (
        <Empty
          title={tr("Chưa có khoản thu nào", "No income yet")}
          text={tr("Tiền mừng ghi ở sổ Tiền mừng (bấm thẻ bên trên). Ở đây ghi các khoản khác: gia đình hai bên hỗ trợ, tiền bán vàng cưới…", "Gifts go in the gift book above. Log anything else here: family support, other income…")}
        >
          <button type="button" onClick={() => setEditing(newItem("INCOME"))} className="btn-primary">
            {tr("Thêm khoản thu", "Add income")}
          </button>
        </Empty>
      ) : (
        <section className="card overflow-hidden border">
          <ul className="divide-y divide-stone-100">
            {[...incomes]
              .sort((a, b) => (b.dueOn ?? "").localeCompare(a.dueOn ?? "") || a.sortOrder - b.sortOrder)
              .map((it) => {
                const c = catOf(it);
                return (
                  <li key={it.id}>
                    <button type="button" onClick={() => setEditing(it)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-lg text-emerald-700">
                        <Icon name={c.icon} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{it.title}</span>
                        <span className="block truncate text-xs text-stone-500">
                          {[tr(c.vi, c.en), it.side !== "both" ? tr(BUDGET_SIDES[it.side].vi, BUDGET_SIDES[it.side].en) : null, it.vendor, it.dueOn ? fmtDay(lang, it.dueOn) : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-emerald-700 tabular-nums">+{money(lang, it.amount)}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
          <p className="flex justify-between border-t border-stone-100 bg-stone-50/60 px-4 py-3 text-sm font-semibold">
            <span>{gifts.count ? tr("Tổng thu (gồm tiền mừng)", "Total income (incl. gifts)") : tr("Tổng thu", "Total income")}</span>
            <span className="tabular-nums text-emerald-700">{money(lang, t.income)}</span>
          </p>
        </section>
      )}
        </div>
      )}

      {editing && (
        <ItemEditor
          key={editing.id ?? "new"}
          initial={editing}
          lang={lang}
          today={today}
          busy={pending}
          onClose={() => setEditing(null)}
          onSave={(input) => save(input, () => setEditing(null))}
          onDelete={
            editing.id
              ? () => {
                  if (!confirm(tr(`Xóa "${editing.title}"?`, `Delete "${editing.title}"?`))) return;
                  const id = editing.id!;
                  start(async () => {
                    const r = await deleteBudgetItem(id);
                    if (r.ok) {
                      setItems((l) => l.filter((x) => x.id !== id));
                      setEditing(null);
                    }
                  });
                }
              : undefined
          }
        />
      )}
      {/* Điện thoại: thêm nhanh khoản chi / thu, dính đáy màn hình (trên app nằm trên thanh tab) */}
      <div className="above-tabbar sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 flex gap-2 rounded-lg bg-white/95 p-1.5 shadow-lg ring-1 ring-stone-200 backdrop-blur sm:hidden">
        <button type="button" onClick={() => setEditing(newItem("EXPENSE"))} className="btn-primary flex-1 whitespace-nowrap !px-3 !py-2.5 text-sm">
          <Icon name="plus" /> {tr("Khoản chi", "Cost")}
        </button>
        <button type="button" onClick={() => setEditing(newItem("INCOME"))} className="btn-secondary flex-1 whitespace-nowrap !px-3 !py-2.5 text-sm">
          <Icon name="plus" /> {tr("Khoản thu", "Income")}
        </button>
      </div>

      {editFunds && (
        <AmountDialog
          title={tr("Số tiền đang có", "Money you have")}
          text={tr(
            "Tổng số tiền hai bạn đang có sẵn để lo đám cưới (tiết kiệm, tiền gia đình đã đưa…). Mỗi khoản đặt cọc / thanh toán sẽ được trừ dần từ số này. Tiền mừng nhận sau thì ghi ở Khoản thu.",
            "What you have set aside for the wedding (savings, money family already gave…). Every deposit or payment is taken off this. Gifts you receive later go under Income.",
          )}
          label={tr("Tiền đang có", "Money you have")}
          clearLabel={tr("Xóa số này", "Clear")}
          presets={[50e6, 100e6, 200e6, 300e6, 500e6]}
          value={funds}
          lang={lang}
          onClose={() => setEditFunds(false)}
          onSave={(v) =>
            start(async () => {
              const r = await setBudgetFunds(v);
              setFunds(r.funds);
              setEditFunds(false);
            })
          }
        />
      )}
      {editBudget && (
        <AmountDialog
          title={tr("Ngân sách đám cưới", "Wedding budget")}
          text={tr("Tổng số tiền hai bạn định chi cho cả đám cưới. Sổ sẽ báo khi tổng chi gần chạm hoặc vượt mức này.", "The total you plan to spend on the whole wedding. You'll see a warning when costs get close to it or go over.")}
          label={tr("Ngân sách", "Budget")}
          clearLabel={tr("Bỏ ngân sách", "Clear")}
          presets={[100e6, 200e6, 300e6, 500e6, 800e6]}
          value={total}
          lang={lang}
          onClose={() => setEditBudget(false)}
          onSave={(v) =>
            start(async () => {
              const r = await setBudgetTotal(v);
              setTotal(r.total);
              setEditBudget(false);
            })
          }
        />
      )}
    </div>
    </div>
  );
}

function Stat({ label, value, sub, tone, icon, children }: { label: string; value: string; sub?: ReactNode; tone: "emerald" | "stone" | "sky" | "rose"; icon: MenuIconName; children?: ReactNode }) {
  const tones = { emerald: "bg-emerald-50 text-emerald-700", stone: "bg-stone-100 text-stone-700", sky: "bg-sky-50 text-sky-700", rose: "bg-rose-50 text-rose-700" };
  return (
    <div className="card border p-4">
      <div className="flex items-center gap-2">
        <span className={`grid h-7 w-7 place-items-center rounded-lg text-sm ${tones[tone]}`}>
          <Icon name={icon} />
        </span>
        <p className="text-xs font-semibold text-stone-500">{label}</p>
      </div>
      <p className="mt-2 text-base font-bold tabular-nums [overflow-wrap:anywhere] min-[400px]:text-lg sm:text-2xl">{value}</p>
      {children}
      {sub && <p className="mt-1 text-xs text-stone-500">{sub}</p>}
    </div>
  );
}

/** Nút tick trạng thái: vòng trống = chưa trả, nửa vòng = đã cọc, tròn đầy có ✓ = trả đủ */
function StatusCheck({ status, pct, onClick, busy, label }: { status: PayStatus; pct: number; onClick: () => void; busy: boolean; label: string }) {
  const r = 11;
  const c = 2 * Math.PI * r;
  return (
    <button type="button" onClick={onClick} disabled={busy} aria-label={label} title={label} className="group relative grid h-9 w-9 shrink-0 place-items-center rounded-full disabled:opacity-60">
      <svg viewBox="0 0 28 28" className="h-8 w-8 -rotate-90" aria-hidden>
        <circle cx="14" cy="14" r={r} fill={status === "paid" ? "#059669" : "white"} stroke={status === "paid" ? "#059669" : "#d6d3d1"} strokeWidth="2" />
        {status === "deposit" && <circle cx="14" cy="14" r={r} fill="none" stroke="#f59e0b" strokeWidth="3" strokeDasharray={`${(pct / 100) * c} ${c}`} strokeLinecap="round" />}
      </svg>
      <span className={`absolute text-sm font-bold ${status === "paid" ? "text-white" : "text-transparent group-hover:text-stone-300"}`}><Icon name="check" /></span>
    </button>
  );
}

function ExpenseRow({ it, lang, today, busy, showCategory, onToggle, onOpen }: { it: BudgetItemData; lang: Lang; today: string; busy: boolean; showCategory?: boolean; onToggle: () => void; onOpen: () => void }) {
  const tr = useTr();
  const st = payStatus(it);
  const paid = paidOf(it);
  const rest = remainingOf(it);
  const pct = it.amount > 0 ? Math.min(100, (paid / it.amount) * 100) : st === "paid" ? 100 : 0;
  const late = isOverdue(it, today);
  const soon = isDueSoon(it, today);
  const label = st === "paid" ? tr("Bỏ đánh dấu đã trả", "Unmark paid") : it.amount > 0 ? tr(`Đánh dấu đã trả nốt ${money(lang, rest)}`, `Mark ${money(lang, rest)} paid`) : tr("Nhập giá trước", "Enter a price first");
  return (
    <li className="flex items-start gap-2 px-3 py-3 sm:gap-3 sm:px-4">
      <StatusCheck status={st} pct={pct} onClick={onToggle} busy={busy} label={label} />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${st === "paid" ? "text-stone-400 line-through decoration-stone-300" : ""}`}>{it.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[st].cls}`}>{tr(STATUS[st].vi, STATUS[st].en)}</span>
              {showCategory && (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">
                  <Icon name={catOf(it).icon} /> {tr(catOf(it).vi, catOf(it).en)}
                </span>
              )}
              {it.side !== "both" && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{tr(BUDGET_SIDES[it.side].vi, BUDGET_SIDES[it.side].en)}</span>}
              {it.vendor && <span className="truncate text-stone-500">{it.vendor}</span>}
              {it.dueOn && rest > 0 && (
                <span className={`font-semibold ${late ? "text-red-600" : soon ? "text-amber-700" : "text-stone-500"}`}>
                  <Icon name="calendar" /> {late ? tr("Quá hạn ", "Overdue ") : ""}
                  {fmtDay(lang, it.dueOn)}
                </span>
              )}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-sm font-bold tabular-nums">{it.amount > 0 ? money(lang, it.amount) : "—"}</span>
            {st === "deposit" && <span className="block text-[11px] font-semibold text-rose-600 tabular-nums">{tr(`còn ${money(lang, rest)}`, `${money(lang, rest)} left`)}</span>}
            {it.planned && it.amount > 0 && it.amount !== it.planned && (
              <span className={`block text-[11px] tabular-nums ${it.amount > it.planned ? "text-red-500" : "text-emerald-600"}`}>
                {it.amount > it.planned ? "+" : "−"}
                {short(lang, Math.abs(it.amount - it.planned))} {tr("so dự kiến", "vs plan")}
              </span>
            )}
          </span>
        </span>
        {it.amount > 0 && st !== "unpaid" && (
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-stone-100">
            <span className={`block h-full rounded-full ${st === "paid" ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${pct}%` }} />
          </span>
        )}
      </button>
    </li>
  );
}

function SideSplit({ lang, t }: { lang: Lang; t: ReturnType<typeof budgetTotals> }) {
  const tr = useTr();
  if (t.bySide.groom === 0 && t.bySide.bride === 0) return null;
  const sum = t.bySide.both + t.bySide.groom + t.bySide.bride || 1;
  const parts: [BudgetSide, string][] = [
    ["groom", "bg-sky-500"],
    ["bride", "bg-rose-400"],
    ["both", "bg-stone-400"],
  ];
  return (
    <section className="card border p-4">
      <h3 className="text-sm font-semibold">{tr("Chi theo bên", "Costs by side")}</h3>
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-stone-100">
        {parts.map(([k, cls]) => (t.bySide[k] ? <span key={k} className={cls} style={{ width: `${(t.bySide[k] / sum) * 100}%` }} /> : null))}
      </div>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        {parts.map(([k, cls]) => (
          <li key={k} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${cls}`} />
            <span className="text-stone-600">{tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)}</span>
            <span className="ml-auto font-semibold tabular-nums">{short(lang, t.bySide[k])}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="card border px-6 py-10 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-2xl text-rose-600">
        <Icon name="wallet" />
      </span>
      <p className="mt-4 text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">{text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

/** Ô nhập tiền: gõ số tự chia nhóm "15.000.000"; gõ tắt "15tr", "1,2 tỷ", "500k" đổi khi rời ô */


function ItemEditor({
  initial,
  lang,
  today,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  initial: BudgetInput;
  lang: Lang;
  today: string;
  busy: boolean;
  onClose: () => void;
  onSave: (input: BudgetInput) => void;
  onDelete?: () => void;
}) {
  const tr = useTr();
  const [f, setF] = useState<BudgetInput>(initial);
  const [pay, setPay] = useState<{ a: number; d: string; n: string }>({ a: 0, d: today, n: "" });
  const set = (p: Partial<BudgetInput>) => setF((x) => ({ ...x, ...p }));
  const exp = f.kind === "EXPENSE";
  const cats = exp ? BUDGET_CATEGORIES : INCOME_CATEGORIES;
  const paid = paidOf(f);
  const rest = Math.max(0, f.amount - paid);
  const st = payStatus(f);
  const addPayment = (p: BudgetPayment) => {
    if (p.a <= 0 || f.payments.length >= MAX_PAYMENTS) return;
    set({ payments: [...f.payments, p].sort((x, y) => x.d.localeCompare(y.d)) });
    setPay({ a: 0, d: today, n: "" });
  };
  const label = "block text-xs font-semibold text-stone-600";
  const chip = (on: boolean) => `rounded-md px-3 py-1.5 text-xs font-semibold ring-1 ${on ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200 hover:ring-stone-400"}`;

  return (
    <Sheet
      title={f.id ? (exp ? tr("Sửa khoản chi", "Edit cost") : tr("Sửa khoản thu", "Edit income")) : exp ? tr("Thêm khoản chi", "Add a cost") : tr("Thêm khoản thu", "Add income")}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button type="button" onClick={onDelete} disabled={busy} className="rounded-md px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
              <Icon name="trash" /> {tr("Xóa", "Delete")}
            </button>
          )}
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary !px-4 !py-2 text-sm">
              {tr("Hủy", "Cancel")}
            </button>
            <button
              type="button"
              disabled={busy || !f.title.trim()}
              onClick={() => onSave({ ...f, ...(pay.a > 0 && exp && f.payments.length < MAX_PAYMENTS && { payments: [...f.payments, { a: pay.a, d: pay.d, ...(pay.n.trim() && { n: pay.n.trim() }) }] }) })}
              className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50"
            >
              {busy ? tr("Đang lưu…", "Saving…") : tr("Lưu", "Save")}
            </button>
          </span>
        </>
      }
    >
      <label className="block">
        <span className={label}>{exp ? tr("Tên khoản chi", "Cost") : tr("Tên khoản thu", "Income")}</span>
        <input
          value={f.title}
          onChange={(e) => set({ title: e.target.value })}
          maxLength={120}
          autoFocus={!f.id}
          placeholder={exp ? tr("VD: Đặt tiệc nhà hàng Hoa Sen", "e.g. Reception at Lotus Hall") : tr("VD: Tiền mừng họ nhà gái", "e.g. Gifts from the bride's family")}
          className="field-input mt-1 w-full"
        />
      </label>

      <div>
        <span className={label}>{tr("Hạng mục", "Category")}</span>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {Object.entries(cats).map(([k, c]) => (
            <button
              key={k}
              type="button"
              aria-pressed={f.category === k}
              onClick={() => set({ category: k })}
              className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs ring-1 ${f.category === k ? "bg-rose-50 font-semibold text-rose-700 ring-rose-300" : "text-stone-600 ring-stone-200 hover:ring-stone-400"}`}
            >
              <Icon name={c.icon} />
              <span className="min-w-0 leading-tight">{tr(c.vi, c.en)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>{exp ? tr("Tổng tiền (giá chốt)", "Total price") : tr("Số tiền", "Amount")}</span>
          <MoneyInput value={f.amount} onChange={(v) => set({ amount: v })} />
        </label>
        {exp ? (
          <label className="block">
            <span className={label}>{tr("Dự kiến ban đầu", "Planned")}</span>
            <MoneyInput value={f.planned ?? 0} onChange={(v) => set({ planned: v || null })} placeholder={tr("không bắt buộc", "optional")} />
          </label>
        ) : (
          <label className="block">
            <span className={label}>{tr("Ngày nhận", "Received on")}</span>
            <input type="date" value={f.dueOn ?? ""} onChange={(e) => set({ dueOn: e.target.value || null })} className="field-input mt-1 w-full" />
          </label>
        )}
      </div>
      <p className="-mt-2 text-[11px] text-stone-400">{tr("Gõ tắt được: 15tr, 1,2 tỷ, 500k", "Shorthand works: 15tr, 1,2 tỷ, 500k")}</p>

      <div>
        <span className={label}>{exp ? tr("Bên chi", "Paid by") : tr("Bên nhận", "Received by")}</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {(Object.keys(BUDGET_SIDES) as BudgetSide[]).map((k) => (
            <button key={k} type="button" aria-pressed={f.side === k} onClick={() => set({ side: k })} className={chip(f.side === k)}>
              {tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)}
            </button>
          ))}
        </div>
      </div>

      {exp && (
        <section className="rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200/70">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">{tr("Đặt cọc & thanh toán", "Deposits & payments")}</h3>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[st].cls}`}>{tr(STATUS[st].vi, STATUS[st].en)}</span>
          </div>
          {f.amount > 0 && (
            <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white ring-1 ring-stone-200">
                <div className={`h-full rounded-full ${st === "paid" ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${Math.min(100, (paid / f.amount) * 100)}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between text-xs tabular-nums">
                <span className="text-stone-600">
                  {tr("Đã trả", "Paid")} <b>{money(lang, paid)}</b>
                </span>
                <span className={rest > 0 ? "font-semibold text-rose-600" : "text-emerald-700"}>{rest > 0 ? tr(`Còn ${money(lang, rest)}`, `${money(lang, rest)} left`) : tr("Đã trả đủ", "Fully paid")}</span>
              </p>
            </>
          )}

          {f.payments.length > 0 && (
            <ul className="mt-3 divide-y divide-stone-200/70 rounded-xl bg-white ring-1 ring-stone-200">
              {f.payments.map((p, i) => (
                <li key={`${p.d}-${i}`} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <Icon name="checkCircle" />
                  <span className="text-stone-500 tabular-nums">{fmtDay(lang, p.d)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-stone-500">{p.n}</span>
                  <span className="font-semibold tabular-nums">{money(lang, p.a)}</span>
                  <button type="button" onClick={() => set({ payments: f.payments.filter((_, k) => k !== i) })} aria-label={tr("Xóa lần trả này", "Remove this payment")} className="grid h-7 w-7 place-items-center rounded-full text-stone-400 hover:bg-red-50 hover:text-red-600">
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {f.payments.length < MAX_PAYMENTS && (st !== "paid" || f.amount <= 0) && (
            <div className="mt-3 space-y-2">
              {f.amount > 0 && rest > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {paid === 0 &&
                    [30, 50].map((pc) => (
                      <button key={pc} type="button" onClick={() => setPay((x) => ({ ...x, a: Math.round((f.amount * pc) / 100 / 1000) * 1000, n: tr(`Đặt cọc ${pc}%`, `${pc}% deposit`) }))} className={chip(false)}>
                        {tr(`Cọc ${pc}%`, `${pc}% deposit`)}
                      </button>
                    ))}
                  <button type="button" onClick={() => addPayment({ a: rest, d: today, n: tr("Trả nốt", "Final payment") })} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                    <Icon name="check" /> {tr(`Trả nốt ${money(lang, rest)}`, `Pay the remaining ${money(lang, rest)}`)}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_9.5rem_auto]">
                <MoneyInput value={pay.a} onChange={(a) => setPay((x) => ({ ...x, a }))} placeholder={paid === 0 ? tr("Số tiền cọc", "Deposit") : tr("Số tiền trả", "Amount paid")} />
                <input type="date" value={pay.d} max="2100-12-31" onChange={(e) => setPay((x) => ({ ...x, d: e.target.value || today }))} className="field-input mt-1 w-full max-sm:col-span-2 max-sm:row-start-2" aria-label={tr("Ngày trả", "Date paid")} />
                <button type="button" disabled={pay.a <= 0} onClick={() => addPayment({ a: pay.a, d: pay.d, ...(pay.n.trim() && { n: pay.n.trim() }) })} className="mt-1 rounded-xl bg-stone-900 px-3 text-sm font-semibold text-white hover:bg-stone-700 disabled:opacity-40 max-sm:row-start-1 max-sm:col-start-2">
                  {tr("Ghi", "Add")}
                </button>
              </div>
              <input value={pay.n} onChange={(e) => setPay((x) => ({ ...x, n: e.target.value }))} maxLength={80} aria-label={tr("Ghi chú lần trả (không bắt buộc)", "Note (optional)")} placeholder={tr("Ghi chú lần trả (không bắt buộc)", "Note (optional)")} className="field-input w-full !py-2 text-sm" />
            </div>
          )}

          <label className="mt-3 block">
            <span className={label}>{tr("Hạn trả phần còn lại", "Balance due on")}</span>
            <input type="date" value={f.dueOn ?? ""} onChange={(e) => set({ dueOn: e.target.value || null })} className="field-input mt-1 w-full" />
          </label>
        </section>
      )}

      <label className="block">
        <span className={label}>{exp ? tr("Dịch vụ / liên hệ", "Vendor / contact") : tr("Người gửi", "From")}</span>
        <input
          value={f.vendor ?? ""}
          onChange={(e) => set({ vendor: e.target.value || null })}
          maxLength={120}
          placeholder={exp ? tr("VD: Studio An Nhiên · 0901 234 567", "e.g. An Nhien Studio · 0901 234 567") : tr("VD: Bố mẹ nhà trai", "e.g. Groom's parents")}
          className="field-input mt-1 w-full"
        />
      </label>
      <label className="block">
        <span className={label}>{tr("Ghi chú", "Note")}</span>
        <textarea value={f.note ?? ""} onChange={(e) => set({ note: e.target.value || null })} maxLength={500} rows={2} className="field-input mt-1 w-full" />
      </label>
    </Sheet>
  );
}

function AmountDialog({
  title,
  text,
  label,
  clearLabel,
  presets,
  value,
  lang,
  onClose,
  onSave,
}: {
  title: string;
  text: string;
  label: string;
  clearLabel: string;
  presets: number[];
  value: number | null;
  lang: Lang;
  onClose: () => void;
  onSave: (v: number | null) => void;
}) {
  const tr = useTr();
  const [v, setV] = useState(value ?? 0);
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          {value ? (
            <button type="button" onClick={() => onSave(null)} className="rounded-md px-3 py-2 text-sm font-semibold text-stone-500 hover:bg-stone-100">
              {clearLabel}
            </button>
          ) : null}
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary !px-4 !py-2 text-sm">
              {tr("Hủy", "Cancel")}
            </button>
            <button type="button" onClick={() => onSave(v || null)} className="btn-primary !px-5 !py-2 text-sm">
              {tr("Lưu", "Save")}
            </button>
          </span>
        </>
      }
    >
      <p className="text-sm text-stone-500">{text}</p>
      <label className="block">
        <span className="block text-xs font-semibold text-stone-600">{label}</span>
        <MoneyInput value={v} onChange={setV} autoFocus />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((n) => (
          <button key={n} type="button" onClick={() => setV(n)} className="whitespace-nowrap rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 ring-1 ring-stone-200 hover:ring-stone-400">
            {compact(lang, n)}
          </button>
        ))}
      </div>
      <p className="text-xs text-stone-400">{tr("Gõ nhanh: 150tr, 500k, 1,2 tỷ", "Shortcuts: 150tr, 500k, 1,2 tỷ")}</p>
    </Sheet>
  );
}
