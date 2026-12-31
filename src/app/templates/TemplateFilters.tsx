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
type Text = { liked: string; reset: string; matches: string; empty: string; searchLabel: string; openingLabel: string; free: string };

export function TemplateFilters({ categories, openings, total, text, lang }: { lang: "vi" | "en"; categories: Option[]; openings: Option[]; total: number; text: Text }) {
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState("");
  const [plan, setPlan] = useState("");
  const [q, setQ] = useState("");

  const [liked, setLiked] = useState(false);
  // Chỉ nhớ lựa chọn trong tab hiện tại khi quay lại từ trang xem mẫu.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem("amoframe.gallery") || "{}");
        if (categories.some(c => c.value === saved.cat)) setCat(saved.cat);
        if (openings.some(o => o.value === saved.open)) setOpen(saved.open);
        if (saved.plan === "free" || saved.plan === "premium") setPlan(saved.plan);
        if (typeof saved.q === "string") setQ(saved.q.slice(0, 100));
        setLiked(saved.liked === true);
      } catch { /* Trình duyệt không cho lưu trong phiên riêng tư. */ }
      setRestored(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [categories, openings]);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem("amoframe.gallery", JSON.stringify({ cat, open, plan, q, liked }));
    } catch { /* Bộ lọc vẫn dùng được nếu không có lưu trữ. */ }
  }, [cat, open, plan, q, liked, restored]);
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

  const vi = lang === "vi";
  const categoryLabel = vi ? "Phong cách" : "Style";
  const priceLabel = vi ? "Mức giá" : "Price";
  return (
    <div className="lx-filters under-header sticky top-[64px] z-30">
      {css && <style>{css}</style>}
      <div className="lx-tools">
        <div className="lx-search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
            <circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>
          </svg>
          <input type="search" maxLength={100} value={q} onChange={e => setQ(e.target.value)} placeholder={text.searchLabel} aria-label={text.searchLabel} className="lx-field" />
        </div>
        <button type="button" className="lx-chip" aria-pressed={liked} onClick={() => setLiked(!liked)}>
          <span aria-hidden>♥</span> {text.liked}{likes.loaded && likes.mine.size > 0 ? " " + likes.mine.size : ""}
        </button>
        <div className="lx-selects">
          <select value={cat} onChange={e => setCat(e.target.value)} className="lx-field" aria-label={categoryLabel}>
            <option value="">{categoryLabel}</option>
            {categories.map(c => <option value={c.value} key={c.value}>{c.label} ({c.count})</option>)}
          </select>
          <select value={open} onChange={e => setOpen(e.target.value)} aria-label={text.openingLabel} className="lx-field">
            <option value="">{text.openingLabel}</option>
            {openings.map(o => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>)}
          </select>
          <select value={plan} onChange={e => setPlan(e.target.value)} aria-label={priceLabel} className="lx-field">
            <option value="">{priceLabel}</option>
            <option value="free">{text.free}</option>
            <option value="premium">Premium</option>
          </select>
        </div>
        {css && <div className="lx-results">
          <span role="status">{matches ? matches+" "+text.matches : liked && !likes.mine.size && likes.loaded ? (vi ? "Thả tim để lưu mẫu tại đây." : "Tap a heart to save a design here.") : text.empty}</span>
          <button type="button" onClick={reset}>{text.reset}</button>
        </div>}
      </div>
    </div>
  );
}
