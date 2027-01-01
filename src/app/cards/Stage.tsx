import Link from "next/link";
import type { ReactNode } from "react";
import { cardName, type CardTemplate } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { sampleOf } from "@/cards/letters";
import { display } from "@/components/site/Brand";
import "./cards-page.css";

/** Mảng đỏ rượu đầu trang thiệp thư tay: chữ bên trái, ba lá thư dựng bên phải (lá giữa nổi nhất) */
export function Stage({ back, title, cards, children }: { back?: ReactNode; title: ReactNode; cards: CardTemplate[]; children: ReactNode }) {
  return (
    <section className="lc-stage">
      <div className="lc-stage-text">
        {back && <div className="mb-2 text-sm font-semibold text-white/80">{back}</div>}
        <h1 className={display.className}>{title}</h1>
        {children}
      </div>
      <ul className="lc-fan" data-mo="off">
        {cards.map((t) => (
          <li key={t.id}>
            <Link href={`/cards/write/${t.id}`} prefetch={false} aria-label={cardName(t)}>
              <LetterCard template={t} text={sampleOf(t)} thumb />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
