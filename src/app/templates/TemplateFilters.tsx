"use client";
/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/thiep-mau */

import { Icon } from "@/components/MenuIcon";
import { useLikes } from "./TemplateHeart";
import { useEffect, useState } from "react";
import { PAGE_SIZE, setPaging, usePaging } from "./paging";
import { searchKey } from "./search";

type Option = { value: string; label: string; count: number };
type StyleOption = Option & { /** Địa chỉ ảnh của một mẫu trong phong cách */ cover: string };

/**
 * Bộ lọc mẫu thiệp. Lưới thẻ do server render sẵn (data-cat / data-open / data-plan / data-q trên mỗi <li>);
 * component này chỉ sinh một luật CSS ẩn các thẻ không khớp, nên trang vẫn tĩnh và không phải gửi dữ liệu mẫu xuống client.
 * Tìm kiếm không phân biệt dấu: data-q và từ khóa đều qua searchKey.
 */
type Text = { liked: string; reset: string; matches: string; empty: string; searchLabel: string; openingLabel: string; free: string };

export function TemplateFilters({ categories, openings, total, text, lang }: { lang: "vi" | "en"; categories: StyleOption[]; openings: Option[]; total: number; text: Text }) {
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState("");
  const [plan, setPlan] = useState("");
  const [q, setQ] = useState("");

  const [liked, setLiked] = useState(false);
  const { shown } = usePaging();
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
        // Quay lại từ trang xem mẫu: giữ số thẻ đã mở để trang về đúng chỗ cũ
        if (Number.isInteger(saved.shown) && saved.shown > PAGE_SIZE) setPaging({ shown: saved.shown });
      } catch { /* Trình duyệt không cho lưu trong phiên riêng tư. */ }
      setRestored(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [categories, openings]);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem("amoframe.gallery", JSON.stringify({ cat, open, plan, q, liked, shown }));
    } catch { /* Bộ lọc vẫn dùng được nếu không có lưu trữ. */ }
  }, [cat, open, plan, q, liked, shown, restored]);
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
  // Ẩn thẻ không khớp, rồi ẩn tiếp các thẻ khớp sau `shown` thẻ đầu (nút "Xem thêm mẫu" tăng dần)
  const rest = rules.length ? ` of li:not(:is(${rules.join(",")}))` : "";
  const css = `${selector ? `${selector}{display:none}` : ""}.tpl-grid > li:nth-child(n+${shown + 1}${rest}){display:none}`;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const hidden = selector ? document.querySelectorAll(selector).length : 0;
      setMatches(total - hidden);
      setPaging({ matches: total - hidden });
    });
    return () => cancelAnimationFrame(frame);
  }, [selector, total, likes.mine]);

  /** Đổi bộ lọc thì bắt đầu lại từ trang đầu */
  const back = () => setPaging({ shown: PAGE_SIZE });

  function reset() {
    back();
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
    <>
    {/* Chọn phong cách bằng hình: một hàng vuốt ngang được */}
    <div className="lx-styles" role="group" aria-label={categoryLabel}>
      <ul data-mo="off">
        {categories.map((c) => (
          <li key={c.value}>
            <button type="button" aria-pressed={cat === c.value} onClick={() => { setCat(cat === c.value ? "" : c.value); back(); }}>
              <img src={c.cover} alt="" width={450} height={800} loading="lazy" decoding="async" />
              <span>{c.label}</span>
              <small>{c.count} {vi ? "mẫu" : "designs"}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
    <div className="lx-filters under-header sticky top-[68px] z-30">
      <style>{css}</style>
      {/* Không có JavaScript thì không có nút xem thêm: hiện cả lưới */}
      <noscript>
        <style>{".tpl-grid > li{display:list-item!important}"}</style>
      </noscript>
      <div className="lx-tools">
        <div className="lx-search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
            <circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>
          </svg>
          <input type="search" maxLength={100} value={q} onChange={e => { setQ(e.target.value); back(); }} placeholder={text.searchLabel} aria-label={text.searchLabel} className="lx-field" />
        </div>
        <button type="button" className="lx-chip" aria-pressed={liked} onClick={() => { setLiked(!liked); back(); }}>
          <span aria-hidden><Icon name="heart" className="fill-current" /></span> {text.liked}{likes.loaded && likes.mine.size > 0 ? " " + likes.mine.size : ""}
        </button>
        <div className="lx-selects">
          <select value={cat} onChange={e => { setCat(e.target.value); back(); }} className="lx-field" aria-label={categoryLabel}>
            <option value="">{categoryLabel}</option>
            {categories.map(c => <option value={c.value} key={c.value}>{c.label} ({c.count})</option>)}
          </select>
          <select value={open} onChange={e => { setOpen(e.target.value); back(); }} aria-label={text.openingLabel} className="lx-field">
            <option value="">{text.openingLabel}</option>
            {openings.map(o => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>)}
          </select>
          <select value={plan} onChange={e => { setPlan(e.target.value); back(); }} aria-label={priceLabel} className="lx-field">
            <option value="">{priceLabel}</option>
            <option value="free">{text.free}</option>
            <option value="premium">Premium</option>
          </select>
        </div>
        {selector && <div className="lx-results">
          <span role="status">{matches ? matches+" "+text.matches : liked && !likes.mine.size && likes.loaded ? (vi ? "Thả tim để lưu mẫu tại đây." : "Tap a heart to save a design here.") : text.empty}</span>
          <button type="button" onClick={reset}>{text.reset}</button>
        </div>}
      </div>
    </div>
    </>
  );
}
