"use client";

import { useLikes } from "./TemplateHeart";
import { useEffect, useState } from "react";
import { searchKey } from "./search";

type Option = { value: string; label: string; count: number };

/**
 * Bộ lọc mẫu thiệp. Lưới thẻ do server render sẵn (data-cat / data-open / data-plan / data-q trên mỗi <li>);
 * component này chỉ sinh một luật CSS ẩn các thẻ không khớp, nên trang vẫn tĩnh và không phải gửi dữ liệu mẫu xuống client.
 * Tìm kiếm không phân biệt dấu: data-q và từ khóa đều qua searchKey.
 */
type Text = { liked: string; reset: string; matches: string; empty: string; all: string; search: string; searchLabel: string; openingLabel: string; anyOpening: string; free: string };

export function TemplateFilters({ categories, openings, total, text }: { categories: Option[]; openings: Option[]; total: number; text: Text }) {
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState("");
  const [plan, setPlan] = useState("");
  const [q, setQ] = useState("");

  const [liked, setLiked] = useState(false);
  const likes = useLikes();
  const [matches, setMatches] = useState(total);
  const words = searchKey(q).split(" ").filter(Boolean);
  const rules = [
    liked && "li:not(:has(.tpl-heart.is-on))",
    cat && `[data-cat]:not([data-cat="${cat}"])`,
    open && `[data-open]:not([data-open="${open}"])`,
    plan && `[data-plan]:not([data-plan="${plan}"])`,
    ...words.map((w) => `[data-q]:not([data-q*="${w}"])`),
  ].filter(Boolean);
  const selector = rules.length ? `.tpl-grid > :is(${rules.join(",")})` : "";
  const css = selector ? selector + "{display:none}" : "";

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const hidden = selector ? document.querySelectorAll(selector).length : 0;
      setMatches(total - hidden);
    });
    return () => cancelAnimationFrame(frame);
  }, [selector, total, likes.mine]);

  function reset() {
    setLiked(false);
    setCat("");
    setQ("");
    setOpen("");
    setPlan("");
  }

  const chip = (active: boolean, label: string, count: number | null, onClick: () => void, key?: string) => (
    <button key={key} type="button" onClick={onClick} aria-pressed={active} className="lx-chip">
      {label}
      {count !== null && <span className="lx-count">{count}</span>}
    </button>
  );

  return (
    <div className="lx-filters under-header sticky top-[64px] z-30 py-2.5 sm:py-3.5">
      {css && <style>{css}</style>}
      <div className="mx-auto max-w-7xl px-5">
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {chip(!css, text.all, total, reset)}
          {chip(liked, "♥ " + text.liked, likes.loaded ? likes.mine.size : null, () => setLiked(!liked))}
          {categories.map((c) => chip(cat === c.value, c.label, c.count, () => setCat(c.value), c.value))}
        </div>
        {/* Điện thoại: một hàng cuộn ngang để thanh lọc không chiếm nửa màn hình */}
        <div className="mt-2 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] sm:mt-2.5 sm:flex-wrap sm:overflow-visible">
          <input
            type="search" maxLength={100}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={text.search}
            aria-label={text.searchLabel}
            className="lx-field w-[12.5rem] shrink-0 sm:w-72"
          />
          <select value={open} onChange={(e) => setOpen(e.target.value)} aria-label={text.openingLabel} className="lx-field max-w-[11rem] shrink-0 sm:max-w-none">
            <option value="">{text.anyOpening}</option>
            {openings.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label} ({o.count})
              </option>
            ))}
          </select>
          {chip(plan === "free", text.free, null, () => setPlan(plan === "free" ? "" : "free"))}
          {chip(plan === "premium", "Premium", null, () => setPlan(plan === "premium" ? "" : "premium"))}
        </div>
        {css && <div className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span role="status">{matches ? matches+" "+text.matches : text.empty}</span>
          <button type="button" onClick={reset} className="shrink-0 font-semibold underline underline-offset-4">{text.reset}</button>
        </div>}
      </div>
    </div>
  );
}
