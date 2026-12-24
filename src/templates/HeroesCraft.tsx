import type { CSSProperties, ReactNode } from "react";
import { AnimatedText } from "./AnimatedText";
import { MotifCanvas } from "./Craft";
import { CRAFTS, type CraftKind } from "./craft-paint";
import { Photo, type HeroProps } from "./Heroes";
import { dateParts } from "./HeroesVN";
import type { MotifSeed } from "./motif";
import type { Template } from "./index";

/**
 * Bốn bìa "Nghề Việt" (CSS trong craft.css, lớp cr-*), cùng hoa văn với màn mở (three/craft.ts):
 * - theu: khung thêu bầu dục trên lụa, ảnh ở giữa vòng hoa thêu
 * - kham: tấm sơn mài tràn màn hình, ảnh viền vàng, hoa trai ôm mép ảnh
 * - moc: tờ tranh in mộc bản viền mực đôi, triện đỏ khắc chữ cái đầu của hai bạn
 * - lam: đĩa sứ vẽ men lam, ảnh tròn trong lòng đĩa
 */

export const craftOf = (t: Template): CraftKind | undefined => CRAFTS.find((c) => c === t.layout);

/** Hoa văn riêng làm hoa văn ngăn các mục */
export function CraftDivider({ template: t, seed }: { template: Template; seed: MotifSeed }) {
  const kind = craftOf(t);
  if (!kind) return null;
  return <MotifCanvas kind={kind} colors={t.craft} seed={seed} shape="spray" className="mx-auto w-56 max-w-full" />;
}

function Rise({ delay, children, className = "" }: { delay: number; children: ReactNode; className?: string }) {
  return (
    <div className={`fade-up ${className}`} style={{ animationDelay: `${delay}s` }}>
      {children}
    </div>
  );
}

const initial = (name: string) => [...(name.trim().split(/\s+/).pop() ?? "")][0]?.toUpperCase() ?? "";

export function CraftHero(props: HeroProps) {
  switch (props.template.layout) {
    case "kham":
      return <KhamHero {...props} />;
    case "moc":
      return <MocHero {...props} />;
    case "lam":
      return <LamHero {...props} />;
    default:
      return <TheuHero {...props} />;
  }
}

const seedOf = ({ groomName, brideName, shortDate, template }: HeroProps): MotifSeed => ({ groom: groomName, bride: brideName, date: shortDate, salt: template.id });

/** Tên ngắn giữ trên một dòng; tên đầy đủ dài thì được xuống dòng để không tràn màn hình hẹp */
const keep = (name: string) => (name.length <= 14 ? "whitespace-nowrap" : "");

function Names({ template: t, groomName, brideName, className = "", delay = 1.2 }: HeroProps & { className?: string; delay?: number }) {
  return (
    <h1 className={`${t.nameFont} text-[clamp(2.4rem,11.5vw,3.4rem)] leading-[1.15] ${className}`}>
      <span className={keep(groomName)}>
        <AnimatedText text={groomName} delay={delay} />
      </span>{" "}
      <span className="text-[0.7em] text-[var(--accent)]">&amp;</span>{" "}
      <span className={keep(brideName)}>
        <AnimatedText text={brideName} delay={delay + 0.5} />
      </span>
    </h1>
  );
}

function OwnMotif({ tx, groomName, brideName, template: t, className = "" }: HeroProps & { className?: string }) {
  return (
    <Rise delay={2.6} className={`${t.headingFont} text-xs italic ${className}`}>
      {tx.ownMotif(groomName, brideName)}
    </Rise>
  );
}

function TheuHero(props: HeroProps) {
  const { template: t, shortDate, images, tx, lang } = props;
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cr-silk relative left-1/2 w-screen -translate-x-1/2 text-center">
      <div className="mx-auto flex min-h-[100svh] max-w-xl flex-col items-center justify-center px-4 py-10">
        <Rise delay={0.1} className={`${t.headingFont} text-[11px] font-semibold uppercase tracking-[0.42em]`}>
          {tx.invitation}
        </Rise>
        <div className="relative mt-4 w-[min(100%,23rem)]" style={{ aspectRatio: "100 / 142" }}>
          <div className="cr-oval absolute" style={{ left: "21%", right: "21%", top: "18%", bottom: "24%" }}>
            <Photo src={images[0]} className="h-full w-full rounded-[50%]" />
          </div>
          <MotifCanvas kind="theu" colors={t.craft} seed={seedOf(props)} shape="frame" live className="absolute inset-0 h-full w-full" />
        </div>
        <Names {...props} className="mt-3" />
        <Rise delay={2} className={`${t.headingFont} mt-4 flex items-center gap-3 text-sm font-semibold tracking-[0.2em]`}>
          <span>{wd}</span>
          <span className="cr-stitch w-8" />
          <span>
            {d}.{m}.{y}
          </span>
        </Rise>
        <OwnMotif {...props} className="mt-5 text-[var(--muted)]" />
      </div>
    </header>
  );
}

function KhamHero(props: HeroProps) {
  const { template: t, shortDate, images, tx, lang } = props;
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cr-lacquer relative left-1/2 w-screen -translate-x-1/2 text-center">
      <div className="mx-auto flex min-h-[100svh] max-w-xl flex-col items-center justify-center px-3 py-10">
        <div className="relative w-[min(100%,25rem)]" style={{ aspectRatio: "100 / 142" }}>
          <div className="cr-gilt absolute" style={{ left: "13%", right: "13%", top: "16%", bottom: "13%" }}>
            <Photo src={images[0]} className="h-full w-full" />
          </div>
          <MotifCanvas kind="kham" colors={t.craft} seed={seedOf(props)} shape="frame" live className="cr-sheen absolute inset-0 h-full w-full" />
        </div>
        <Names {...props} className="cr-gold mt-3" />
        <Rise delay={2} className={`${t.headingFont} mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-xs font-semibold uppercase tracking-[0.24em]`}>
          <span className="border-y border-[var(--accent)]/45 py-2">{wd}</span>
          <span className="text-4xl font-normal leading-none text-[var(--accent)]">{d}</span>
          <span className="border-y border-[var(--accent)]/45 py-2">
            {m} · {y}
          </span>
        </Rise>
        <OwnMotif {...props} className="mt-6 text-[var(--muted)]" />
      </div>
      <span className="sr-only">{tx.invitation}</span>
    </header>
  );
}

function MocHero(props: HeroProps) {
  const { template: t, groomName, brideName, shortDate, images, tx, lang } = props;
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cr-diep relative left-1/2 w-screen -translate-x-1/2 text-center">
      <div className="mx-auto flex min-h-[100svh] max-w-xl flex-col justify-center px-4 py-6">
        <div className="cr-print relative px-4 pb-6 pt-5">
          <div className={`${t.headingFont} flex items-end justify-between text-left text-[11px] font-semibold uppercase leading-tight tracking-[0.18em]`}>
            <span>{tx.invitation}</span>
            <span className="text-right">
              {wd}
              <br />
              {d}.{m}.{y}
            </span>
          </div>
          <Rise delay={0.2} className="cr-ink mt-3">
            <Photo src={images[0]} className="aspect-[5/6] w-full" />
          </Rise>
          <MotifCanvas kind="moc" colors={t.craft} seed={seedOf(props)} shape="band" live className="relative z-[1] -mx-[6%] -mt-[25%] w-[112%] max-w-none" />
          <div className="relative flex items-center justify-between gap-3 text-left">
            <h1 className={`${t.nameFont} min-w-0 text-[clamp(1.9rem,9.2vw,2.9rem)] leading-[1.14]`}>
              <AnimatedText text={groomName} delay={1.2} className={`block ${keep(groomName)}`} />
              <AnimatedText text={brideName} delay={1.6} className={`block ${keep(brideName)}`} />
            </h1>
            {/* Triện son: chữ cái đầu của hai bạn */}
            <span className={`${t.headingFont} cr-seal grid h-14 w-14 shrink-0 grid-cols-2 place-items-center p-1.5 text-xl font-bold leading-none`} aria-hidden>
              <span>{initial(groomName)}</span>
              <span>{initial(brideName)}</span>
            </span>
          </div>
        </div>
        <OwnMotif {...props} className="mt-4 text-[var(--muted)]" />
      </div>
    </header>
  );
}

function LamHero(props: HeroProps) {
  const { template: t, shortDate, images, tx, lang } = props;
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cr-glaze relative left-1/2 w-screen -translate-x-1/2 overflow-hidden text-center">
      <div className="mx-auto flex min-h-[100svh] max-w-xl flex-col items-center justify-center py-10">
        <Rise delay={0.1} className={`${t.headingFont} px-6 text-[11px] font-semibold uppercase tracking-[0.42em] text-[var(--accent)]`}>
          {tx.invitation}
        </Rise>
        <div className="cr-plate relative mt-7 aspect-square w-[min(94vw,27rem)]" style={{ "--plate": t.craft?.ground ?? "#f6f7f5" } as CSSProperties}>
          <svg viewBox="-50 -50 100 100" className="absolute inset-0 h-full w-full text-[var(--accent)]" aria-hidden>
            <g fill="none" stroke="currentColor">
              <circle r="48.6" strokeWidth="1.1" />
              <circle r="46.9" strokeWidth="0.3" />
              <circle r="40.4" strokeWidth="0.3" />
              <circle r="39.5" strokeWidth="0.5" />
              {Array.from({ length: 40 }, (_, i) => (
                <g key={i} transform={`rotate(${i * 9})`}>
                  <path d="M-3.3 -41.1A3.3 3.6 0 0 1 3.3 -41.1M-2.1 -41.1A2.1 2.4 0 0 1 2.1 -41.1M-1 -41.1A1 1.2 0 0 1 1 -41.1" strokeWidth="0.32" />
                </g>
              ))}
            </g>
          </svg>
          <div className="absolute inset-[24.5%_27%_29.5%] overflow-hidden rounded-full ring-1 ring-[var(--accent)]/60 ring-offset-2 ring-offset-[var(--plate)]">
            <Photo src={images[0]} className="h-full w-full" />
          </div>
          <MotifCanvas kind="lam" colors={t.craft} seed={seedOf(props)} shape="round" live className="absolute inset-[10%] h-[80%] w-[80%]" />
          <span className="cr-gloss absolute inset-0 rounded-full" aria-hidden />
        </div>
        <Names {...props} className="mt-8 px-4" />
        <Rise delay={2} className={`${t.headingFont} mt-4 text-sm font-semibold uppercase tracking-[0.24em]`}>
          {wd} · {d}.{m}.{y}
        </Rise>
        <OwnMotif {...props} className="mt-5 px-6 text-[var(--muted)]" />
      </div>
    </header>
  );
}
