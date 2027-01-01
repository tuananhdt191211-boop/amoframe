"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/MenuIcon";
import type { SearchGroup, SearchHit } from "@/lib/admin-search";

type Page = { href: string; label: string; group: string };
type Row = SearchHit & { section: string };

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

/**
 * Tìm nhanh toàn khu quản trị: Ctrl+K / ⌘K (hoặc "/") mở bảng tìm. Gõ tên trang menu để nhảy tới,
 * hoặc email, tên cô dâu chú rể, mã đơn, tên Studio, tên dịch vụ, tiêu đề blog (gọi /api/admin/tim,
 * kết quả đã lọc theo quyền). ↑↓ chọn, Enter mở, Esc đóng.
 */
export function QuickSearch({ pages }: { pages: Page[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const term = q.trim();
  useEffect(() => {
    if (!open || term.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/tim?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { groups?: SearchGroup[] };
        setGroups(data.groups ?? []);
        setActive(0);
      } catch {
        /* bị hủy khi gõ tiếp, hoặc lỗi mạng: giữ kết quả cũ */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [term, open]);

  const rows = useMemo<Row[]>(() => {
    const f = fold(term);
    const pageRows: Row[] = (f ? pages.filter((p) => fold(p.label).includes(f) || fold(p.group).includes(f)) : pages)
      .slice(0, f ? 6 : 12)
      .map((p) => ({ title: p.label, sub: p.group, href: p.href, section: "Trang" }));
    const dataRows = term.length >= 2 ? groups.flatMap((g) => g.hits.map((h) => ({ ...h, section: g.label }))) : [];
    const all = [...pageRows, ...dataRows];
    if (term.length >= 2) all.push({ title: `Xem mọi kết quả cho “${term}”`, href: `/admin/search?q=${encodeURIComponent(term)}`, section: "" });
    return all;
  }, [pages, groups, term]);

  function close() {
    setOpen(false);
    setQ("");
    setGroups([]);
    setActive(0);
  }
  function go(row: Row | undefined) {
    if (!row) return;
    close();
    router.push(row.href);
  }
  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % Math.max(rows.length, 1);
      setActive(next);
      listRef.current?.querySelector<HTMLElement>(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(rows[active]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-3 mb-3 flex w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-left text-sm text-stone-400 ring-1 ring-stone-800 hover:text-white"
      >
        <Icon name="search" />
        <span className="flex-1">Tìm nhanh…</span>
        <kbd className="hidden rounded bg-stone-800 px-1.5 text-[11px] text-stone-400 md:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/50 px-3 pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div role="dialog" aria-modal="true" aria-label="Tìm nhanh" className="w-full max-w-xl overflow-hidden rounded-2xl bg-white text-stone-900 shadow-2xl">
            <div className="flex items-center gap-2 border-b border-stone-200 px-4">
              <Icon name="search" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKey}
                placeholder="Trang, email, mã đơn, tên cô dâu chú rể, Studio…"
                className="h-12 flex-1 bg-transparent text-sm outline-none"
                role="combobox"
                aria-expanded="true"
                aria-controls="admin-qs-list"
                aria-activedescendant={rows[active] ? `admin-qs-${active}` : undefined}
              />
              {loading && <span className="text-xs text-stone-400">Đang tìm…</span>}
              <kbd className="rounded bg-stone-100 px-1.5 text-[11px] text-stone-500">Esc</kbd>
            </div>
            <ul id="admin-qs-list" ref={listRef} role="listbox" className="max-h-[60vh] overflow-y-auto py-2">
              {rows.map((r, i) => (
                <li key={`${r.section}-${r.href}-${i}`}>
                  {r.section && r.section !== rows[i - 1]?.section && (
                    <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{r.section}</p>
                  )}
                  <button
                    type="button"
                    id={`admin-qs-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(r)}
                    className={`flex w-full items-baseline gap-2 px-4 py-2 text-left text-sm ${i === active ? "bg-stone-100" : ""} ${r.section ? "" : "mt-1 border-t border-stone-100 pt-3 text-brand"}`}
                  >
                    <span className="truncate font-medium">{r.title}</span>
                    {r.sub && <span className="truncate text-xs text-stone-500">{r.sub}</span>}
                  </button>
                </li>
              ))}
              {term.length >= 2 && !loading && groups.length === 0 && (
                <li className="px-4 py-2 text-xs text-stone-500">Không thấy dữ liệu khớp. Mã đơn, email hoặc tên cần ít nhất 2 ký tự.</li>
              )}
            </ul>
            <p className="border-t border-stone-100 px-4 py-2 text-[11px] text-stone-400"><Icon name="arrowUp" /><Icon name="arrowDown" /> chọn · Enter mở · gõ “/” ở bất kỳ đâu để mở lại</p>
          </div>
        </div>
      )}
    </>
  );
}
