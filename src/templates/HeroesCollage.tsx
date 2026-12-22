import type { CSSProperties, ReactNode } from "react";
import { AnimatedText } from "./AnimatedText";
import { Photo, type HeroProps } from "./Heroes";
import { dateParts } from "./HeroesVN";

/**
 * Năm bố cục bìa nhiều ảnh (CSS trong collage.css, lớp cl-*), dùng tới 6 ảnh đầu thiệp (`images[0..5]`,
 * ô hero … hero6 ở bước Album):
 * - mosaic: lưới bento, một ảnh lớn + năm ảnh nhỏ, thẻ tên và ngày cưới nằm giữa lưới
 * - triptych: ba khung vòm cạnh nhau (khung giữa cao hơn), dải ba ảnh tròn nhỏ bên dưới
 * - clothesline: hai sợi dây võng kẹp sáu tấm polaroid bằng kẹp gỗ, đung đưa vài nhịp rồi đứng yên
 * - grid6: lưới 6 ô vuông kiểu tạp chí, dải tên + ngày cắt ngang giữa lưới
 * - layered: ảnh lớn tràn màn hình, hai ảnh viền trắng nghiêng đè lên mép dưới
 * Thư viện ít ảnh thì `fillPhotos` lặp lại các ảnh đã có (khớp `autoPhotoIndex` trong section-photos.ts).
 * Gốc mỗi hero có "await-open": animation chỉ chạy sau khi khách mở thiệp.
 */

/** Lấy đủ `n` ảnh: ô trống dùng lại ảnh đã có theo vòng; chưa có ảnh nào thì giữ ô minh họa (null) */
export function fillPhotos(images: (string | null)[], n: number): (string | null)[] {
  const real = images.filter((u): u is string => !!u);
  if (real.length === 0) return Array(n).fill(null);
  return Array.from({ length: n }, (_, i) => images[i] ?? real[i % real.length]);
}

function Rise({ delay, children, className = "", style }: { delay: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`fade-up ${className}`} style={{ animationDelay: `${delay}s`, ...style }}>
      {children}
    </div>
  );
}

function ScrollCue({ className = "", label }: { className?: string; label: string }) {
  return (
    <div className={`md-cue flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.4em] ${className}`} aria-hidden>
      {label}
      <span className="md-cue-line h-10 w-px bg-current" />
    </div>
  );
}

/** Ô ảnh hiện ra bằng một đường cắt mở dần (cl-tile), lần lượt theo `delay` */
function Tile({ src, delay, className = "" }: { src: string | null; delay: number; className?: string }) {
  return (
    <div className={`cl-tile overflow-hidden ${className}`} style={{ animationDelay: `${delay}s` }}>
      <Photo src={src} className="h-full w-full" />
    </div>
  );
}

/** THỨ | ngày | tháng · năm, dùng chung cho các bìa */
function DateBand({ t, shortDate, lang, className = "" }: Pick<HeroProps, "shortDate" | "lang"> & { t: HeroProps["template"]; className?: string }) {
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <div className={`${t.headingFont} grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.25em] ${className}`}>
      <span className="border-y border-current/30 py-2">{wd}</span>
      <span className="text-4xl font-normal leading-none text-[var(--accent)]">{d}</span>
      <span className="border-y border-current/30 py-2">
        {m} · {y}
      </span>
    </div>
  );
}

/* ───────────── Lưới bento ───────────── */

function MosaicHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const p = fillPhotos(images, 6);
  const { y } = dateParts(shortDate, lang);
  return (
    <header className="await-open cl-mosaic flex min-h-[100svh] flex-col items-center justify-center py-10 text-center">
      <Rise delay={0.1} className={`${t.headingFont} flex w-full max-w-md items-center justify-between text-[10px] font-semibold uppercase tracking-[0.45em] text-[var(--accent)]`}>
        <span>The wedding of</span>
        <span>{y}</span>
      </Rise>

      <div className="mt-4 grid w-full max-w-md grid-cols-3 grid-rows-2 gap-1.5" style={{ aspectRatio: "3 / 2.2" }}>
        <Tile src={p[0]} delay={0.2} className="col-span-2 row-span-2 rounded-tl-[1.6rem]" />
        <Tile src={p[1]} delay={0.45} className="rounded-tr-[1.6rem]" />
        <Tile src={p[2]} delay={0.65} />
      </div>

      <div className="cl-card relative my-1.5 w-full max-w-md bg-[var(--surface)] px-5 py-6 shadow-[0_18px_40px_-28px_rgba(0,0,0,0.45)]">
        <h1 className={`${t.nameFont} text-[2.6rem] leading-[1.12] sm:text-5xl`}>
          <span className="inline-block whitespace-nowrap">
            <AnimatedText text={groomName} delay={1} />
          </span>
          <span className="mx-2.5 text-[0.6em] text-[var(--accent)]">&amp;</span>
          <span className="inline-block whitespace-nowrap">
            <AnimatedText text={brideName} delay={1.3} />
          </span>
        </h1>
        <Rise delay={1.7}>
          <DateBand t={t} shortDate={shortDate} lang={lang} className="mx-auto mt-4 max-w-xs" />
        </Rise>
      </div>

      <div className="grid w-full max-w-md grid-cols-3 gap-1.5" style={{ aspectRatio: "3 / 1.15" }}>
        <Tile src={p[3]} delay={0.85} className="rounded-bl-[1.6rem]" />
        <Tile src={p[4]} delay={1.05} />
        <Tile src={p[5]} delay={1.25} className="rounded-br-[1.6rem]" />
      </div>
      <ScrollCue label={tx.scrollDown} className="mt-9 text-[var(--muted)]" />
    </header>
  );
}

/* ───────────── Ba khung vòm ───────────── */

function TriptychHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const p = fillPhotos(images, 6);
  return (
    <header className="await-open cl-triptych flex min-h-[100svh] flex-col items-center justify-center py-12 text-center">
      <Rise delay={0.1}>
        <p className={`${t.nameFont} text-3xl text-[var(--accent)]`}>Save the date</p>
      </Rise>

      <div className="mt-7 grid w-full max-w-md grid-cols-[1fr_1.25fr_1fr] items-end gap-2">
        <div className="cl-rise-photo mb-6 rounded-t-full border border-[var(--accent)]/40 p-1" style={{ animationDelay: "0.55s" }}>
          <Photo src={p[1]} className="aspect-[2/3.3] w-full rounded-t-full" />
        </div>
        <div className="cl-rise-photo rounded-t-full border border-[var(--accent)]/60 p-1.5" style={{ animationDelay: "0.2s" }}>
          <Photo src={p[0]} className="aspect-[2/3.3] w-full rounded-t-full" />
        </div>
        <div className="cl-rise-photo mb-6 rounded-t-full border border-[var(--accent)]/40 p-1" style={{ animationDelay: "0.8s" }}>
          <Photo src={p[2]} className="aspect-[2/3.3] w-full rounded-t-full" />
        </div>
      </div>

      <h1 className={`${t.nameFont} mt-8 text-5xl leading-[1.15] sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1.1} className="block" />
        <span className="my-1 block text-2xl text-[var(--accent)]">&amp;</span>
        <AnimatedText text={brideName} delay={1.5} className="block" />
      </h1>
      <Rise delay={2} className="mt-6 w-full max-w-xs">
        <DateBand t={t} shortDate={shortDate} lang={lang} />
      </Rise>

      {/* dải ba ảnh tròn nhỏ: thêm khoảnh khắc mà không lấn phần chính */}
      <Rise delay={2.4} className="mt-8 flex items-center justify-center gap-3">
        {[p[3], p[4], p[5]].map((src, i) => (
          <span key={i} className="rounded-full border border-[var(--accent)]/45 p-[3px]">
            <Photo src={src} className="h-16 w-16 rounded-full sm:h-20 sm:w-20" />
          </span>
        ))}
      </Rise>
      <ScrollCue label={tx.scrollDown} className="mt-9 text-[var(--muted)]" />
    </header>
  );
}

/* ───────────── Dây kẹp ảnh ───────────── */

/** Sợi dây võng giữa, vẽ tay; ảnh treo theo đúng độ võng (`SAG`) */
const SAG = [0, 1.1, 0] as const;
const TILT = [
  [-6, 4, -3],
  [3, -5, 5],
] as const;

function Clothesline({ photos, row, startDelay }: { photos: (string | null)[]; row: 0 | 1; startDelay: number }) {
  return (
    <div className="relative w-full">
      <svg viewBox="0 0 100 14" preserveAspectRatio="none" className="absolute inset-x-[-4%] top-0 h-6 w-[108%] text-[var(--muted)]" aria-hidden>
        <path className="cl-string" d="M0 2 Q 50 18 100 2" pathLength={1} fill="none" stroke="currentColor" strokeWidth="0.6" vectorEffect="non-scaling-stroke" style={{ animationDelay: `${startDelay}s` }} />
      </svg>
      <div className="relative grid grid-cols-3 gap-3 px-1 pt-1.5">
        {photos.map((src, i) => (
          <div key={i} style={{ marginTop: `${SAG[i]}rem` }}>
            <div className="cl-hang" style={{ "--d": `${startDelay + 0.3 + i * 0.25}s`, rotate: `${TILT[row][i]}deg` } as CSSProperties}>
              {/* kẹp gỗ */}
              <span className="absolute left-1/2 top-[-0.55rem] z-10 h-5 w-2 -translate-x-1/2 rounded-[2px] bg-[linear-gradient(90deg,#b98a5a,#d9b285_50%,#a97b4d)] shadow-[0_1px_2px_rgba(0,0,0,0.35)]" aria-hidden />
              <div className="bg-white p-1.5 pb-5 shadow-[0_10px_18px_-10px_rgba(0,0,0,0.5)]">
                <Photo src={src} className="aspect-square w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ClotheslineHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const p = fillPhotos(images, 6);
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cl-line flex min-h-[100svh] flex-col items-center justify-center py-10 text-center">
      <Rise delay={0.1}>
        <p className={`${t.nameFont} text-3xl text-[var(--accent)]`}>Our little moments</p>
      </Rise>

      <div className="mt-6 w-full max-w-md space-y-6">
        <Clothesline photos={p.slice(0, 3)} row={0} startDelay={0.2} />
        <Clothesline photos={p.slice(3, 6)} row={1} startDelay={0.7} />
      </div>

      <h1 className={`${t.nameFont} mt-9 text-[2.75rem] leading-[1.15] sm:text-6xl`}>
        <span className="inline-block whitespace-nowrap">
          <AnimatedText text={groomName} delay={1.6} />
        </span>
        <span className="mx-2.5 text-[0.65em] text-[var(--accent)]">&amp;</span>
        <span className="inline-block whitespace-nowrap">
          <AnimatedText text={brideName} delay={1.9} />
        </span>
      </h1>
      <Rise delay={2.3} className={`${t.headingFont} mt-4 inline-flex items-center gap-3 text-sm font-semibold tracking-[0.25em]`}>
        <span className="text-[var(--accent)]">♥</span>
        {wd} · {d}.{m}.{y}
        <span className="text-[var(--accent)]">♥</span>
      </Rise>
      <ScrollCue label={tx.scrollDown} className="mt-9 text-[var(--muted)]" />
    </header>
  );
}

/* ───────────── Lưới 6 ô ───────────── */

function Grid6Hero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const p = fillPhotos(images, 6);
  const { d, m, y, wd } = dateParts(shortDate, lang);
  return (
    <header className="await-open cl-grid6 flex min-h-[100svh] flex-col items-center justify-center py-10 text-center">
      <Rise delay={0.1} className={`${t.headingFont} text-[10px] font-semibold uppercase tracking-[0.55em] text-[var(--muted)]`}>
        — Save the date —
      </Rise>

      <div className="mt-5 grid w-full max-w-md grid-cols-3 gap-[3px]">
        {p.slice(0, 3).map((src, i) => (
          <Tile key={i} src={src} delay={0.2 + i * 0.18} className="aspect-square" />
        ))}
      </div>

      <div className="w-full max-w-md py-7">
        <h1 className={`${t.nameFont} text-[2.5rem] leading-[1.15] sm:text-5xl`}>
          <span className="inline-block whitespace-nowrap">
            <AnimatedText text={groomName} delay={1.1} />
          </span>
          <span className="mx-2 text-[0.6em] text-[var(--accent)]">&amp;</span>
          <span className="inline-block whitespace-nowrap">
            <AnimatedText text={brideName} delay={1.4} />
          </span>
        </h1>
        <Rise delay={1.8} className={`${t.headingFont} mt-3 flex items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.35em]`}>
          <span className="h-px w-8 bg-current opacity-40" />
          {wd} · {d}.{m}.{y}
          <span className="h-px w-8 bg-current opacity-40" />
        </Rise>
      </div>

      <div className="grid w-full max-w-md grid-cols-3 gap-[3px]">
        {p.slice(3, 6).map((src, i) => (
          <Tile key={i} src={src} delay={0.75 + i * 0.18} className="aspect-square" />
        ))}
      </div>
      <ScrollCue label={tx.scrollDown} className="mt-9 text-[var(--muted)]" />
    </header>
  );
}

/* ───────────── Ảnh chồng lớp ───────────── */

function LayeredHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const p = fillPhotos(images, 3);
  const { y } = dateParts(shortDate, lang);
  return (
    <header className="await-open cl-layered text-center">
      <div className="relative left-1/2 h-[66svh] w-screen -translate-x-1/2 overflow-hidden">
        <Photo src={p[0]} className="cl-slowzoom absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-transparent" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[var(--bg)] to-transparent" aria-hidden />
        <Rise delay={0.4} className="absolute inset-x-0 top-0 mx-auto flex max-w-xl justify-between px-6 pt-8 text-white">
          <span className={`${t.headingFont} op-on-dark text-[10px] font-semibold uppercase tracking-[0.45em]`}>The wedding of</span>
          <span className={`${t.headingFont} op-on-dark text-[10px] font-semibold uppercase tracking-[0.45em]`}>{y}</span>
        </Rise>
      </div>

      <div className="relative z-10 mx-auto -mt-28 flex w-full max-w-md items-start justify-between px-1">
        <div className="cl-in-left w-[42%] rotate-[-5deg] border-[5px] border-[var(--surface)] bg-[var(--surface)] shadow-[0_16px_30px_-14px_rgba(0,0,0,0.5)]">
          <Photo src={p[1]} className="aspect-[3/4] w-full" />
        </div>
        <div className="cl-in-right mt-12 w-[42%] rotate-[4deg] border-[5px] border-[var(--surface)] bg-[var(--surface)] shadow-[0_16px_30px_-14px_rgba(0,0,0,0.5)]">
          <Photo src={p[2]} className="aspect-[3/4] w-full" />
        </div>
      </div>

      <h1 className={`${t.nameFont} mt-8 text-5xl leading-[1.12] sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1.2} className="block" />
        <span className="my-1 block text-2xl text-[var(--accent)]">&amp;</span>
        <AnimatedText text={brideName} delay={1.6} className="block" />
      </h1>
      <Rise delay={2} className="mx-auto mt-6 w-full max-w-xs">
        <DateBand t={t} shortDate={shortDate} lang={lang} />
      </Rise>
      <ScrollCue label={tx.scrollDown} className="mt-10 pb-6 text-[var(--muted)]" />
    </header>
  );
}

export { ClotheslineHero, Grid6Hero, LayeredHero, MosaicHero, TriptychHero };
