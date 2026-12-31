"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import Stack from "@/components/react-bits/Stack";

type Card = { id: string; name: string; href: string; cover: ReactNode };

/** Chồng thiệp ở đầu trang chủ: kéo tấm trên cùng hoặc bấm nút để xem mẫu tiếp theo */
export function HeroStack({ cards, label, next, view }: { cards: Card[]; label: string; next: string; view: string }) {
  const [top, setTop] = useState(0);
  const flip = useRef<(() => void) | null>(null);
  const card = cards[top];

  return (
    <div className="hm-stack">
      <div className="aspect-[3/4]">
        <Stack label={label} controlRef={flip} cards={cards.map((c) => c.cover)} layout="pile" spread={0.55} depth={0.25} visible={3} radius={4} tilt={10} onChange={setTop} />
      </div>
      <div className="hm-stack-bar">
        <Link href={card.href} prefetch={false} className="min-w-0 flex-1 underline-offset-4 hover:underline" aria-live="polite">
          <span className="block truncate font-medium">
            {card.name}
          </span>
          <span className="block text-[13px] text-[var(--lx-dim)]">{view}</span>
        </Link>
        <button type="button" onClick={() => flip.current?.()} className="hm-stack-next" aria-label={next} title={next}>
          <span aria-hidden>→</span>
        </button>
      </div>
    </div>
  );
}
