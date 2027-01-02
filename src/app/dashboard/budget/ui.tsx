"use client";

import { Icon } from "@/components/MenuIcon";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTr } from "@/components/useSiteLang";
import { groupDigits, parseMoney } from "@/lib/budget";

/** Phần giao diện dùng chung của sổ thu chi và sổ tiền mừng */

export type Lang = "vi" | "en";

export const money = (lang: Lang, n: number) => (lang === "en" ? `${n.toLocaleString("en-US")} ₫` : `${n.toLocaleString("vi-VN")}đ`);
/** Số tiền đầy đủ, có dấu âm (owner: hiện đủ các số 0 để dễ nhìn và dễ cộng trừ, không viết gọn "350 tr") */
export function short(lang: Lang, n: number) {
  return `${n < 0 ? "−" : ""}${money(lang, Math.abs(n))}`;
}
/** Gọn, chỉ cho nút chọn nhanh mức tiền: 100 tr · 1,2 tỷ */
export function compact(lang: Lang, n: number) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(a / 1e9).toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 2 })} ${lang === "en" ? "bn" : "tỷ"}`;
  if (a >= 1e6) return `${(a / 1e6).toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 })} ${lang === "en" ? "M" : "tr"}`;
  return money(lang, a);
}

/** Ô nhập tiền: nhóm chữ số khi gõ, hiểu "15tr", "500k", "1,2 tỷ" */
export function MoneyInput({ value, onChange, id, placeholder, autoFocus, onEnter }: { value: number; onChange: (v: number) => void; id?: string; placeholder?: string; autoFocus?: boolean; onEnter?: () => void }) {
  const [text, setText] = useState(groupDigits(value));
  // Giá trị đổi từ ngoài (nút gợi ý, cọc 30%…): hiện lại theo giá trị mới
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(groupDigits(value));
  }
  return (
    <div className="relative mt-1">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder ?? "0"}
        onChange={(e) => {
          const raw = e.target.value;
          if (/^[\d.\s]*$/.test(raw)) {
            const n = Number(raw.replace(/\D/g, "")) || 0;
            const v = parseMoney(String(n));
            setLast(v);
            setText(groupDigits(v));
            onChange(v);
          } else {
            // "15tr", "1,2 tỷ": giữ chữ khách gõ, nhưng giá trị đã cập nhật ngay (bấm Lưu không cần rời ô)
            const v = parseMoney(raw);
            setText(raw);
            setLast(v);
            onChange(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        onBlur={() => {
          const v = parseMoney(text);
          setText(groupDigits(v));
          // Giá trị đã báo lên khi gõ: không báo lại (tránh ghi đè giá trị vừa được đặt từ ngoài, vd xóa ô sau khi ghi)
          if (v === last) return;
          setLast(v);
          onChange(v);
        }}
        className="field-input w-full !pr-8 text-right font-semibold tabular-nums"
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">đ</span>
    </div>
  );
}

/** Bảng trượt từ đáy (điện thoại) / hộp giữa màn hình (máy tính) */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const tr = useTr();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prev;
    };
  }, [onClose]);
  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="br-theme fixed inset-0 z-[80] flex items-end justify-center bg-stone-900/45 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={tr("Đóng", "Close")} className="grid h-8 w-8 place-items-center rounded-full text-stone-500 ring-1 ring-stone-200 hover:bg-stone-50">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        <div className="flex items-center gap-2 border-t border-stone-100 bg-stone-50/70 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}
