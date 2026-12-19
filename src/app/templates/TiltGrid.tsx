"use client";

import { useRef, type ReactNode } from "react";

/**
 * Bọc lưới mẫu: một trình nghe pointermove cho cả lưới (không gắn từng thẻ) đặt --rx/--ry
 * lên thẻ .lx-card đang được rê để khung điện thoại nghiêng 3D theo chuột. Chỉ chạy với chuột (pointer: fine).
 */
export function TiltGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  const last = useRef<HTMLElement | null>(null);

  const reset = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  };

  return (
    <ul
      className={className}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const card = (e.target as HTMLElement).closest<HTMLElement>(".lx-card");
        if (card !== last.current) reset(last.current);
        last.current = card;
        if (!card) return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
        card.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
      }}
      onPointerLeave={() => {
        reset(last.current);
        last.current = null;
      }}
    >
      {children}
    </ul>
  );
}
