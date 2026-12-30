"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Stack from "@/components/react-bits/Stack";

type Card = { id: string; name: string; href: string; cover: ReactNode };

/** Chồng thiệp ở đầu trang chủ: tự lật hết một vòng rồi dừng; kéo tấm trên cùng hoặc bấm nút để xem mẫu tiếp theo */
export function HeroStack({ cards, label, next, view }: { cards: Card[]; label: string; next: string; view: string }) {
  const [top, setTop] = useState(0);
  const flip = useRef<(() => void) | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const card = cards[top];

  // Lật mẫu cho khách thấy có nhiều tấm: đúng một vòng, dừng hẳn ngay khi khách chạm vào
  useEffect(() => {
    const el = box.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let left = cards.length;
    let hover = false;
    const timer = window.setInterval(() => {
      const r = el.getBoundingClientRect();
      if (hover || document.hidden || r.bottom < 0 || r.top > window.innerHeight) return;
      flip.current?.();
      if (--left <= 0) window.clearInterval(timer);
    }, 3200);
    const stop = () => window.clearInterval(timer);
    const enter = () => (hover = true);
    const leave = () => (hover = false);
    el.addEventListener("pointerdown", stop);
    el.addEventListener("focusin", stop);
    el.addEventListener("mouseenter", enter);
    el.addEventListener("mouseleave", leave);
    return () => {
      stop();
      el.removeEventListener("pointerdown", stop);
      el.removeEventListener("focusin", stop);
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mouseleave", leave);
    };
  }, [cards.length]);

  return (
    <div ref={box} className="hm-stack">
      <div className="aspect-[3/4]">
        <Stack label={label} controlRef={flip} cards={cards.map((c) => c.cover)} layout="pile" spread={0.55} depth={0.25} visible={3} radius={4} tilt={10} onChange={setTop} />
      </div>
      <div className="hm-stack-bar">
        <Link href={card.href} prefetch={false} className="min-w-0 flex-1 underline-offset-4 hover:underline">
          <span className="block truncate font-medium">
            {card.name}
          </span>
          <span className="block text-[13px] text-[var(--lx-dim)]">{view}</span>
        </Link>
        <button type="button" onClick={() => flip.current?.()} className="hm-stack-next">
          {next}
        </button>
      </div>
    </div>
  );
}
