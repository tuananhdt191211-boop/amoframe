"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { deleteGift, saveGift, setGiftReturned, type GiftInput } from "@/app/actions/gifts";
import { BUDGET_SIDES, todayVN, type BudgetSide } from "@/lib/budget";
import { GIFT_GROUPS, GIFT_METHODS, GIFT_PRESETS, GOLD_PRESETS, foldName, formatChi, giftStats, type GiftData, type GiftMethod } from "@/lib/gifts";
import { MoneyInput, Sheet, money, short, type Lang } from "../ui";

type Suggestion = { name: string; side: BudgetSide; group: string | null };
type SideFilter = "all" | BudgetSide;
type Sort = "new" | "amount" | "name";
type View = "list" | "stats";

const SIDE_ORDER: BudgetSide[] = ["groom", "bride", "both"];
const SIDE_BAR: Record<BudgetSide, string> = { groom: "bg-sky-500", bride: "bg-rose-400", both: "bg-stone-400" };
/** Mức mừng gọn cho nút: 500k · 1tr · 1,5tr */
function chip(lang: Lang, n: number) {
  if (n >= 1e6) return `${(n / 1e6).toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 })}${lang === "en" ? "M" : "tr"}`;
  return `${Math.round(n / 1000)}k`;
}

/** Giá trị hiện trên một dòng: tiền, hoặc số chỉ vàng, hoặc tên món quà */
function valueOf(lang: Lang, g: Pick<GiftData, "amount" | "method" | "goldChi" | "item">) {
  if (g.method === "gold" && g.goldChi) return formatChi(g.goldChi, lang);
  if (g.amount) return money(lang, g.amount);
  if (g.method === "gift") return g.item || "—";
  return "—";
}

/** Ô số chỉ vàng: gõ "1,5" hay "1.5" đều được */
function ChiInput({ value, onChange, onEnter }: { value: number | null; onChange: (v: number | null) => void; onEnter?: () => void }) {
  const [text, setText] = useState(value ? String(value).replace(".", ",") : "");
  const [last, setLast] = useState(value);
  const tr = useTr();
  if (value !== last) {
    setLast(value);
    setText(value ? String(value).replace(".", ",") : "");
  }
  return (
    <div className="relative mt-1">
      <input
        type="text"
        aria-label={tr("Số chỉ vàng", "Gold in chỉ")}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder="0"
        onChange={(e) => {
          const raw = e.target.value;
          if (!/^[\d.,]*$/.test(raw)) return;
          setText(raw);
          const n = Number(raw.replace(",", "."));
          const v = Number.isFinite(n) && n > 0 ? n : null;
          setLast(v);
          onChange(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        className="field-input w-full pr-12 tabular-nums"
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-stone-400">chỉ</span>
    </div>
  );
}

/**
 * Ô theo hình thức: tiền (số tiền + mức nhanh), vàng (số chỉ, loại vàng, giá trị ước tính), quà (tên món, giá trị ước tính).
 * Dùng chung cho ô ghi nhanh và bảng sửa.
 */
function MethodFields({ g, set, lang, onEnter }: { g: GiftInput; set: (patch: Partial<GiftInput>) => void; lang: Lang; onEnter?: () => void }) {
  const tr = useTr();
  const label = "block text-xs font-semibold text-stone-600";
  const chipCls = (on: boolean) => `whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ring-1 ${on ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-200 hover:ring-stone-400"}`;
  if (g.method === "gold")
    return (
      <div data-fields className="grid gap-3 sm:grid-cols-3">
        <div>
          <span className={label}>{tr("Số chỉ vàng", "Gold (chỉ)")}</span>
          <ChiInput value={g.goldChi} onChange={(goldChi) => set({ goldChi })} onEnter={onEnter} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {GOLD_PRESETS.map((n) => (
              <button key={n} type="button" onClick={() => set({ goldChi: n })} className={chipCls(g.goldChi === n)}>
                {n === 10 ? tr("1 cây", "10 chỉ") : `${String(n).replace(".", ",")}`}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={label}>{tr("Loại vàng (không bắt buộc)", "Kind (optional)")}</span>
          <input value={g.item ?? ""} onChange={(e) => set({ item: e.target.value || null })} onKeyDown={(e) => e.key === "Enter" && onEnter && (e.preventDefault(), onEnter())} maxLength={80} placeholder={tr("VD: Nhẫn tròn 9999, kiềng", "e.g. 24k ring, necklace")} className="field-input mt-1 w-full" />
        </label>
        <label className="block">
          <span className={label}>{tr("Giá trị ước tính (không bắt buộc)", "Estimated value (optional)")}</span>
          <MoneyInput value={g.amount} onChange={(amount) => set({ amount })} onEnter={onEnter} />
        </label>
      </div>
    );
  if (g.method === "gift")
    return (
      <div data-fields className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>{tr("Món quà", "Gift")}</span>
          <input value={g.item ?? ""} onChange={(e) => set({ item: e.target.value || null })} onKeyDown={(e) => e.key === "Enter" && onEnter && (e.preventDefault(), onEnter())} maxLength={80} placeholder={tr("VD: Bộ nồi, tủ lạnh, bộ chăn ga", "e.g. Cookware, fridge")} className="field-input mt-1 w-full" />
        </label>
        <label className="block">
          <span className={label}>{tr("Giá trị ước tính (không bắt buộc)", "Estimated value (optional)")}</span>
          <MoneyInput value={g.amount} onChange={(amount) => set({ amount })} onEnter={onEnter} />
        </label>
      </div>
    );
  return (
    <div data-fields>
      <span className={label}>{tr("Số tiền", "Amount")}</span>
      <MoneyInput value={g.amount} onChange={(amount) => set({ amount })} onEnter={onEnter} />
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {GIFT_PRESETS.map((n) => (
          <button key={n} type="button" onClick={() => set({ amount: n })} className={chipCls(g.amount === n)}>
            {chip(lang, n)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Chọn hình thức: tiền mặt / chuyển khoản / vàng / quà */
function MethodPicker({ value, onChange }: { value: GiftMethod; onChange: (m: GiftMethod) => void }) {
  const tr = useTr();
  return (
    <div className="mt-1 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
      {(Object.keys(GIFT_METHODS) as GiftMethod[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ring-1 sm:py-1.5 ${value === k ? "bg-rose-50 text-rose-700 ring-rose-300" : "bg-white text-stone-600 ring-stone-200"}`}
        >
          <Icon name={GIFT_METHODS[k].icon} /> {tr(GIFT_METHODS[k].vi, GIFT_METHODS[k].en)}
        </button>
      ))}
    </div>
  );
}

/**
 * Sổ tiền mừng: ô ghi nhanh (tên → số tiền → Enter, giữ lại bên / quan hệ / hình thức cho phong bì tiếp theo),
 * danh sách tìm theo tên không dấu, lọc theo bên, sắp xếp, đánh dấu đã đi lại; tab Thống kê; xuất Excel.
 */
export function GiftBook({
  initial,
  suggestions,
  lang,
  onTotals,
}: {
  initial: GiftData[];
  suggestions: Suggestion[];
  lang: Lang;
  /** Báo tổng tiền mừng / số phong bì cho sổ thu chi (tính vào khoản thu) */
  onTotals?: (total: number, count: number) => void;
}) {
  const tr = useTr();
  const [list, setList] = useState(initial);
  const [view, setView] = useState<View>("list");
  const [q, setQ] = useState("");
  const [side, setSide] = useState<SideFilter>("all");
  const [sort, setSort] = useState<Sort>("new");
  const [editing, setEditing] = useState<GiftData | null>(null);
  const [toast, setToast] = useState<GiftData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Ô ghi nhanh: bên / quan hệ / hình thức giữ nguyên giữa các phong bì (thường ghi theo từng nhóm)
  const [form, setForm] = useState<GiftInput>({ name: "", amount: 0, side: "both", group: null, method: "cash", goldChi: null, item: null, note: null, returned: false });
  const nameRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLElement>(null);

  // Thông báo "đã ghi" tự tắt sau vài giây
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  const s = useMemo(() => giftStats(list), [list]);
  useEffect(() => onTotals?.(s.total, s.count), [s.total, s.count, onTotals]);
  const usedGroups = useMemo(() => [...new Set([...GIFT_GROUPS.map((g) => tr(g.vi, g.en)), ...list.map((g) => g.group).filter((g): g is string => !!g)])], [list, tr]);
  const byName = useMemo(() => {
    const m = new Map<string, Suggestion>();
    for (const g of suggestions) m.set(foldName(g.name), g);
    return m;
  }, [suggestions]);
  const dup = form.name.trim() ? list.find((g) => foldName(g.name) === foldName(form.name)) : undefined;

  const setName = (name: string) => {
    const hit = byName.get(foldName(name));
    setForm((f) => ({ ...f, name, ...(hit ? { side: hit.side, group: hit.group ?? f.group } : {}) }));
  };

  const add = () => {
    if (!form.name.trim()) return nameRef.current?.focus();
    start(async () => {
      setError(null);
      const r = await saveGift(form);
      if (r.error) return setError(r.error);
      if (r.gift) {
        setList((l) => [r.gift!, ...l]);
        setToast(r.gift);
        setForm((f) => ({ ...f, name: "", amount: 0, goldChi: null, item: null, note: null }));
        // Chờ ô đã xóa xong mới chuyển con trỏ về ô tên
        requestAnimationFrame(() => nameRef.current?.focus());
      }
    });
  };

  const undo = (g: GiftData) =>
    start(async () => {
      const r = await deleteGift(g.id);
      if (r.ok) setList((l) => l.filter((x) => x.id !== g.id));
      setToast(null);
    });

  const toggleReturned = (g: GiftData) => {
    const next = !g.returned;
    setList((l) => l.map((x) => (x.id === g.id ? { ...x, returned: next } : x)));
    start(async () => {
      const r = await setGiftReturned(g.id, next);
      if (!r.ok) setList((l) => l.map((x) => (x.id === g.id ? { ...x, returned: g.returned } : x)));
    });
  };

  const needle = foldName(q);
  const shown = list
    .filter((g) => (side === "all" || g.side === side) && (!needle || foldName(`${g.name} ${g.group ?? ""} ${g.item ?? ""} ${g.note ?? ""}`).includes(needle)))
    .sort((a, b) => (sort === "amount" ? b.amount - a.amount : sort === "name" ? a.name.localeCompare(b.name, "vi") : b.createdAt.localeCompare(a.createdAt)));
  const shownTotal = shown.reduce((n, g) => n + g.amount, 0);

  const exportCsv = () => {
    const head = [tr("Tên", "Name"), tr("Số tiền", "Amount"), tr("Bên", "Side"), tr("Quan hệ", "Relationship"), tr("Hình thức", "Method"), tr("Số chỉ vàng", "Gold (chỉ)"), tr("Món / loại vàng", "Item"), tr("Đã đi lại", "Returned"), tr("Ghi chú", "Note")];
    const rows = [...list]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((g) => [g.name, String(g.amount), tr(BUDGET_SIDES[g.side].vi, BUDGET_SIDES[g.side].en), g.group ?? "", tr(GIFT_METHODS[g.method].vi, GIFT_METHODS[g.method].en), g.goldChi ? String(g.goldChi).replace(".", ",") : "", g.item ?? "", g.returned ? "x" : "", g.note ?? ""]);
    const sum = [
      [],
      [tr("Tổng", "Total"), String(s.total), tr(`${s.count} phong bì`, `${s.count} gifts`)],
      [tr("Tiền mặt + chuyển khoản", "Cash + transfer"), String(s.money)],
      ...(s.goldChi ? [[tr("Vàng (chỉ)", "Gold (chỉ)"), String(s.goldChi).replace(".", ",")]] : []),
      ...SIDE_ORDER.map((k) => [tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en), String(s.bySide[k].amount), String(s.bySide[k].count)]),
    ];
    const csv = [head, ...rows, ...sum].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${tr("so-tien-mung", "gift-book")}-${todayVN()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Tổng quan */}
      <section className="overflow-hidden rounded-3xl bg-rose-600 p-5 text-white shadow-lg sm:p-7">
        <p className="text-xs font-semibold text-white/80">{tr("Tổng tiền mừng", "Total gifts")}</p>
        <p className="mt-1.5 text-3xl font-bold tabular-nums sm:text-4xl">{money(lang, s.total)}</p>
        <div className="mt-4 grid grid-cols-3 divide-x divide-white/20 rounded-2xl bg-white/12 py-2.5 text-center ring-1 ring-white/20">
          <p className="min-w-0 px-1">
            <span className="block text-[11px] text-white/80">{tr("Phong bì", "Gifts")}</span>
            <b className="tabular-nums">{s.count}</b>
          </p>
          <p className="min-w-0 px-1">
            <span className="block text-[11px] text-white/80">{tr("Trung bình", "Average")}</span>
            <b className="block text-sm tabular-nums [overflow-wrap:anywhere] sm:text-base">{s.average ? short(lang, s.average) : "—"}</b>
          </p>
          <p className="min-w-0 px-1">
            <span className="block text-[11px] text-white/80">{tr("Đã đi lại", "Returned")}</span>
            <b className="tabular-nums">
              {s.returned}/{s.count}
            </b>
          </p>
        </div>
        {(s.goldChi > 0 || s.byMethod.gift.count > 0) && (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/90">
            <span>
              {tr("Tiền", "Money")} <b className="tabular-nums text-white">{money(lang, s.money)}</b>
            </span>
            {s.goldChi > 0 && (
              <span>
                {tr("Vàng", "Gold")} <b className="tabular-nums text-white">{formatChi(s.goldChi, lang)}</b>
              </span>
            )}
            {s.byMethod.gift.count > 0 && (
              <span>
                {tr("Quà", "Gifts")} <b className="tabular-nums text-white">{tr(`${s.byMethod.gift.count} món`, `${s.byMethod.gift.count}`)}</b>
              </span>
            )}
          </p>
        )}
        {s.total > 0 && (
          <div className="mt-4">
            <div className="flex h-2 overflow-hidden rounded-full bg-white/20">
              {SIDE_ORDER.map((k) => (s.bySide[k].amount ? <div key={k} className={k === "groom" ? "bg-sky-300" : k === "bride" ? "bg-white" : "bg-white/50"} style={{ width: `${(s.bySide[k].amount / s.total) * 100}%` }} /> : null))}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
              {SIDE_ORDER.map((k) =>
                s.bySide[k].count ? (
                  <span key={k}>
                    {tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)} <b className="tabular-nums text-white">{short(lang, s.bySide[k].amount)}</b> · {s.bySide[k].count}
                  </span>
                ) : null,
              )}
            </p>
          </div>
        )}
      </section>

      {/* Ghi nhanh */}
      <section ref={formRef} className="card scroll-mt-24 border p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon name="plus" /> {tr("Ghi phong bì", "Add a gift")}
        </h2>
        <label className="mt-3 block">
          <span className="block text-xs font-semibold text-stone-600">{tr("Người mừng", "From")}</span>
          <input
            ref={nameRef}
            value={form.name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.currentTarget.closest("section")?.querySelector("[data-fields] input") as HTMLInputElement | null)?.focus();
              }
            }}
            list="gift-names"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={120}
            placeholder={tr("VD: Cô Lan (hàng xóm)", "e.g. Aunt Lan")}
            className="field-input mt-1 w-full"
          />
          <datalist id="gift-names">
            {suggestions.map((g) => (
              <option key={g.name} value={g.name} />
            ))}
          </datalist>
        </label>
        {dup && (
          <p className="mt-2 text-xs font-semibold text-amber-700">
            <Icon name="warning" /> {tr(`Sổ đã có "${dup.name}" (${valueOf(lang, dup)}). Vẫn ghi thêm được nếu là người khác.`, `"${dup.name}" is already in the book (${valueOf(lang, dup)}).`)}
          </p>
        )}
        <div className="mt-3">
          <span className="block text-xs font-semibold text-stone-600">{tr("Mừng bằng", "Given as")}</span>
          <MethodPicker value={form.method} onChange={(method) => setForm((f) => ({ ...f, method }))} />
        </div>
        <div className="mt-3">
          <MethodFields g={form} set={(patch) => setForm((f) => ({ ...f, ...patch }))} lang={lang} onEnter={add} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <span className="block text-xs font-semibold text-stone-600">{tr("Khách bên", "Side")}</span>
            <div className="mt-1 flex rounded-lg bg-stone-100 p-0.5">
              {SIDE_ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={form.side === k}
                  onClick={() => setForm((f) => ({ ...f, side: k }))}
                  className={`flex-1 whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-semibold transition ${form.side === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}
                >
                  {tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-xs font-semibold text-stone-600">{tr("Quan hệ", "Relationship")}</span>
            <GroupPicker value={form.group} options={usedGroups} onChange={(group) => setForm((f) => ({ ...f, group }))} />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
        <button type="button" disabled={pending} onClick={add} className="btn-primary mt-4 w-full !py-2.5 sm:w-auto sm:!px-8">
          <Icon name="check" /> {tr("Ghi vào sổ", "Add to the book")}
        </button>
      </section>

      {toast && (
        <div className="above-tabbar fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6" role="status">
          <p className="flex max-w-md items-center gap-3 rounded-full bg-stone-900 py-2 pl-4 pr-2 text-sm text-white shadow-xl">
            <span className="min-w-0 truncate">
              <Icon name="check" /> {toast.name} · <b className="tabular-nums">{valueOf(lang, toast)}</b>
            </span>
            <button type="button" onClick={() => undo(toast)} className="shrink-0 rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25">
              {tr("Hoàn tác", "Undo")}
            </button>
            <button type="button" onClick={() => setToast(null)} aria-label={tr("Đóng", "Close")} className="shrink-0 px-1 text-white/60 hover:text-white">
              <Icon name="close" />
            </button>
          </p>
        </div>
      )}

      {/* Danh sách / thống kê */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-stone-100 p-1" role="tablist">
          {(
            [
              ["list", tr(`Danh sách · ${s.count}`, `List · ${s.count}`)],
              ["stats", tr("Thống kê", "Stats")],
            ] as [View, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => setView(k)}
              className={`whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-semibold transition ${view === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <button type="button" onClick={exportCsv} className="btn-secondary ml-auto !px-4 !py-2 text-sm">
            <Icon name="download" /> <span className="max-sm:hidden">{tr("Xuất Excel", "Export")}</span>
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="card border border-dashed p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-2xl text-rose-600">
            <Icon name="gift" />
          </span>
          <h3 className="mt-3 font-semibold">{tr("Sổ còn trống", "No gifts yet")}</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-stone-500">
            {tr(
              "Gõ tên rồi số tiền, bấm Enter là ghi xong một phong bì. Tên khách mời trong các thiệp của bạn sẽ được gợi ý.",
              "Type a name, then the amount, press Enter. Guest names from your invitations are suggested.",
            )}
          </p>
        </div>
      ) : view === "list" ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={tr("Tìm tên, quan hệ…", "Search name, relationship…")} placeholder={tr("Tìm tên, quan hệ…", "Search name, relationship…")}
              className="field-input w-full sm:max-w-xs"
            />
            <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
              {(["all", ...SIDE_ORDER] as SideFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={side === k}
                  onClick={() => setSide(k)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold ring-1 ${side === k ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200"}`}
                >
                  {k === "all" ? tr("Tất cả", "All") : tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)}{" "}
                  <span className="opacity-60">{k === "all" ? s.count : s.bySide[k].count}</span>
                </button>
              ))}
            </div>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={tr("Sắp xếp", "Sort")} className="field-input !w-auto !py-1.5 text-sm sm:ml-auto">
              <option value="new">{tr("Mới ghi trước", "Newest first")}</option>
              <option value="amount">{tr("Số tiền lớn trước", "Largest first")}</option>
              <option value="name">{tr("Tên A → Z", "Name A → Z")}</option>
            </select>
          </div>
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500">{tr("Không tìm thấy ai.", "No match.")}</p>
          ) : (
            <section className="card overflow-hidden border">
              <ul className="divide-y divide-stone-100">
                {shown.map((g) => (
                  <li key={g.id} className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
                    <button type="button" onClick={() => setEditing(g)} className="min-w-0 flex-1 text-left">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-semibold">{g.name}</span>
                        <span className={`shrink-0 text-sm font-bold tabular-nums ${g.method === "gold" ? "text-amber-700" : g.method === "gift" ? "text-violet-700" : "text-emerald-700"}`}>{valueOf(lang, g)}</span>
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                        {g.side !== "both" && <span className={`rounded-full px-2 py-0.5 font-semibold ${g.side === "groom" ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`}>{tr(BUDGET_SIDES[g.side].vi, BUDGET_SIDES[g.side].en)}</span>}
                        {g.group && <span className="rounded-full bg-stone-100 px-2 py-0.5">{g.group}</span>}
                        {g.method !== "cash" && (
                          <span>
                            <Icon name={GIFT_METHODS[g.method].icon} /> {tr(GIFT_METHODS[g.method].vi, GIFT_METHODS[g.method].en)}
                          </span>
                        )}
                        {g.item && (g.method === "gold" || g.amount > 0) && <span className="truncate font-medium text-stone-700">{g.item}</span>}
                        {g.method === "gold" && g.amount > 0 && <span className="tabular-nums">≈ {money(lang, g.amount)}</span>}
                        {g.note && <span className="truncate">{g.note}</span>}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReturned(g)}
                      aria-pressed={g.returned}
                      title={tr("Đã đi lại (trả lễ)", "Returned the favour")}
                      className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${g.returned ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-400 ring-stone-200 hover:text-stone-700"}`}
                    >
                      {g.returned ? "✓ " : ""}
                      {tr("Đã đi lại", "Returned")}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t border-stone-100 bg-stone-50/60 px-4 py-3 text-sm font-semibold">
                <span>{shown.length === list.length ? tr(`Tổng ${shown.length} phong bì`, `${shown.length} gifts`) : tr(`${shown.length} / ${list.length} phong bì`, `${shown.length} of ${list.length}`)}</span>
                <span className="tabular-nums text-emerald-700">{money(lang, shownTotal)}</span>
              </p>
            </section>
          )}
        </>
      ) : (
        <Stats s={s} list={list} lang={lang} />
      )}

      {/* Điện thoại: cuộn xa thì vẫn ghi tiếp được */}
      {list.length > 6 && (
        <div className="above-tabbar sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 sm:hidden">
          <button
            type="button"
            onClick={() => {
              formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 350);
            }}
            className="btn-primary w-full !py-3 text-sm shadow-lg"
          >
            <Icon name="plus" /> {tr("Ghi phong bì", "Add a gift")}
          </button>
        </div>
      )}

      {editing && (
        <GiftEditor
          key={editing.id}
          gift={editing}
          groups={usedGroups}
          lang={lang}
          busy={pending}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            start(async () => {
              const r = await saveGift(input);
              if (r.error) return setError(r.error);
              if (r.gift) {
                setList((l) => l.map((x) => (x.id === r.gift!.id ? r.gift! : x)));
                setEditing(null);
              }
            })
          }
          onDelete={() => {
            if (!confirm(tr(`Xóa "${editing.name}" khỏi sổ?`, `Remove "${editing.name}"?`))) return;
            start(async () => {
              const r = await deleteGift(editing.id);
              if (r.ok) {
                setList((l) => l.filter((x) => x.id !== editing.id));
                setEditing(null);
              }
            });
          }}
        />
      )}
    </div>
  );
}

/** Chọn quan hệ: các nhóm hay gặp + nhóm khách đã dùng, hoặc tự gõ */
function GroupPicker({ value, options, onChange }: { value: string | null; options: string[]; onChange: (v: string | null) => void }) {
  const tr = useTr();
  const [custom, setCustom] = useState(!!value && !options.includes(value));
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {options.slice(0, 12).map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => {
            setCustom(false);
            onChange(value === o ? null : o);
          }}
          className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold ring-1 ${value === o ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200 hover:ring-stone-400"}`}
        >
          {o}
        </button>
      ))}
      {custom ? (
        <input autoFocus value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} maxLength={40} aria-label={tr("Nhóm khác", "Other group")} placeholder={tr("Nhóm khác", "Other group")} className="field-input !w-40 !py-1 text-sm" />
      ) : (
        <button type="button" onClick={() => setCustom(true)} className="whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50">
          + {tr("Nhóm khác", "Other")}
        </button>
      )}
    </div>
  );
}

function Bar({ label, amount, count, max, lang, cls = "bg-rose-400" }: { label: string; amount: number; count: number; max: number; lang: Lang; cls?: string }) {
  const tr = useTr();
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span className="shrink-0 tabular-nums">
          <b>{short(lang, amount)}</b> <span className="text-xs text-stone-500">· {tr(`${count} người`, `${count}`)}</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div className={`h-full rounded-full ${cls}`} style={{ width: `${max ? Math.max(2, (amount / max) * 100) : 0}%` }} />
      </div>
    </li>
  );
}

function Stats({ s, list, lang }: { s: ReturnType<typeof giftStats>; list: GiftData[]; lang: Lang }) {
  const tr = useTr();
  const top = list.filter((g) => g.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 10);
  const maxSide = Math.max(...SIDE_ORDER.map((k) => s.bySide[k].amount));
  const maxGroup = s.byGroup[0]?.amount ?? 0;
  const maxLevel = s.levels[0]?.count ?? 0;
  const methods = (Object.keys(GIFT_METHODS) as GiftMethod[]).filter((k) => s.byMethod[k].count);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card border p-4 sm:p-5">
        <h3 className="text-sm font-semibold">{tr("Theo bên", "By side")}</h3>
        <ul className="mt-3 space-y-3">
          {SIDE_ORDER.filter((k) => s.bySide[k].count).map((k) => (
            <Bar key={k} label={tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)} amount={s.bySide[k].amount} count={s.bySide[k].count} max={maxSide} lang={lang} cls={SIDE_BAR[k]} />
          ))}
        </ul>
      </section>
      <section className="card border p-4 sm:p-5">
        <h3 className="text-sm font-semibold">{tr("Theo quan hệ", "By relationship")}</h3>
        <ul className="mt-3 space-y-3">
          {s.byGroup.slice(0, 10).map((g) => (
            <Bar key={g.group || "-"} label={g.group || tr("Chưa ghi quan hệ", "Not set")} amount={g.amount} count={g.count} max={maxGroup} lang={lang} cls="bg-amber-400" />
          ))}
        </ul>
      </section>
      <section className="card border p-4 sm:p-5">
        <h3 className="text-sm font-semibold">{tr("Mức mừng phổ biến", "Most common amounts")}</h3>
        <ul className="mt-3 space-y-2">
          {s.levels.slice(0, 8).map((l) => (
            <li key={l.amount} className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0 font-semibold tabular-nums">{money(lang, l.amount)}</span>
              <span className="h-5 min-w-0 flex-1 overflow-hidden rounded-md bg-stone-100">
                <span className="block h-full rounded-md bg-emerald-500/80" style={{ width: `${(l.count / maxLevel) * 100}%` }} />
              </span>
              <span className="w-16 shrink-0 text-right text-xs text-stone-500 tabular-nums">{tr(`${l.count} người`, `× ${l.count}`)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card border p-4 sm:p-5">
        <h3 className="text-sm font-semibold">{tr("Mừng nhiều nhất", "Largest gifts")}</h3>
        <ol className="mt-3 space-y-1.5">
          {top.map((g, i) => (
            <li key={g.id} className="flex items-center gap-3 text-sm">
              <span className="w-5 shrink-0 text-right text-xs font-bold text-stone-400">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              <b className="shrink-0 tabular-nums">{money(lang, g.amount)}</b>
            </li>
          ))}
        </ol>
      </section>
      {s.items.length > 0 && (
        <section className="card border p-4 sm:p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold">{tr("Vàng & quà đã nhận", "Gold & gifts received")}</h3>
          <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {s.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className={`shrink-0 ${it.method === "gold" ? "text-amber-600" : "text-violet-600"}`}>
                  <Icon name={GIFT_METHODS[it.method].icon} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {[it.goldChi ? formatChi(it.goldChi, lang) : null, it.item].filter(Boolean).join(" · ")}
                </span>
                <span className="max-w-[45%] shrink-0 truncate text-xs text-stone-500">{it.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card border p-4 sm:p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold">{tr("Hình thức & đi lại", "Method & returned")}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {methods.map((k) => (
            <span key={k} className="rounded-2xl bg-stone-50 px-3 py-2 text-sm ring-1 ring-stone-200">
              <Icon name={GIFT_METHODS[k].icon} /> {tr(GIFT_METHODS[k].vi, GIFT_METHODS[k].en)}{" "}
              <b className="tabular-nums">{k === "gold" && s.goldChi ? formatChi(s.goldChi, lang) : k === "gift" && !s.byMethod.gift.amount ? tr(`${s.byMethod.gift.count} món`, `${s.byMethod.gift.count}`) : short(lang, s.byMethod[k].amount)}</b>{" "}
              <span className="text-xs text-stone-500">· {s.byMethod[k].count}</span>
            </span>
          ))}
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-stone-500">
            <span>{tr("Đã đi lại", "Returned")}</span>
            <span className="tabular-nums">
              {s.returned} / {s.count}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${s.count ? (s.returned / s.count) * 100 : 0}%` }} />
          </div>
        </div>
      </section>
    </div>
  );
}

function GiftEditor({
  gift,
  groups,
  lang,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  gift: GiftData;
  groups: string[];
  lang: Lang;
  busy: boolean;
  onClose: () => void;
  onSave: (g: GiftInput) => void;
  onDelete: () => void;
}) {
  const tr = useTr();
  const [g, setG] = useState<GiftInput>({ ...gift });
  return (
    <Sheet
      title={tr("Sửa phong bì", "Edit gift")}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onDelete} disabled={busy} className="rounded-md px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
            {tr("Xóa", "Delete")}
          </button>
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary !px-4 !py-2 text-sm">
              {tr("Hủy", "Cancel")}
            </button>
            <button type="button" disabled={busy} onClick={() => onSave(g)} className="btn-primary !px-5 !py-2 text-sm">
              {tr("Lưu", "Save")}
            </button>
          </span>
        </>
      }
    >
      <label className="block">
        <span className="block text-xs font-semibold text-stone-600">{tr("Người mừng", "From")}</span>
        <input value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} maxLength={120} className="field-input mt-1 w-full" />
      </label>
      <div>
        <span className="block text-xs font-semibold text-stone-600">{tr("Mừng bằng", "Given as")}</span>
        <MethodPicker value={g.method} onChange={(method) => setG((x) => ({ ...x, method }))} />
      </div>
      <MethodFields g={g} set={(patch) => setG((x) => ({ ...x, ...patch }))} lang={lang} />
      <div>
        <span className="block text-xs font-semibold text-stone-600">{tr("Khách bên", "Side")}</span>
        <div className="mt-1 flex rounded-lg bg-stone-100 p-0.5">
          {SIDE_ORDER.map((k) => (
            <button key={k} type="button" onClick={() => setG({ ...g, side: k })} className={`flex-1 whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-semibold ${g.side === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}>
              {tr(BUDGET_SIDES[k].vi, BUDGET_SIDES[k].en)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="block text-xs font-semibold text-stone-600">{tr("Quan hệ", "Relationship")}</span>
        <GroupPicker value={g.group} options={groups} onChange={(group) => setG((x) => ({ ...x, group }))} />
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-stone-600">{tr("Ghi chú", "Note")}</span>
        <input value={g.note ?? ""} onChange={(e) => setG({ ...g, note: e.target.value || null })} maxLength={300} className="field-input mt-1 w-full" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={g.returned} onChange={(e) => setG({ ...g, returned: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
        {tr("Đã đi lại (đã trả lễ nhà này)", "Returned the favour")}
      </label>
    </Sheet>
  );
}
