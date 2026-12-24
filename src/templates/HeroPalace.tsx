import type { CSSProperties } from "react";
import { AnimatedText } from "./AnimatedText";
import { isLight } from "./craft-paint";
import { FLOWERS, flowerUrl, type Flower } from "./flowers";
import { Photo, type HeroProps } from "./Heroes";
import { dateParts } from "./HeroesVN";
import { garland, PALACE_DEFAULT, PALACE_FLOWERS, type PalaceSeed } from "./palace";

/** Tỉ lệ ảnh khung (scripts/gen-palace-frame.mjs): bề ngang, bề cao và lòng khung, theo đơn vị của cảnh 3D */
const FRAME = { w: 9.4, h: 12.2, cy: 0.55, iw: 6, ih: 8.4 };
const pct = (n: number) => `${Math.round(n * 1e4) / 100}%`;

/** Khung vòm dát vàng (chụp từ chính vật 3D của màn mở) kết hoa thật; `children` nằm trong lòng khung */
export function GildedArch({ seed, flowers, className = "", children }: { seed: PalaceSeed; flowers?: readonly Flower[]; className?: string; children: React.ReactNode }) {
  const fl = flowers?.length ? flowers : PALACE_FLOWERS;
  const inner: CSSProperties = {
    left: pct((FRAME.w - FRAME.iw) / 2 / FRAME.w),
    width: pct(FRAME.iw / FRAME.w),
    top: pct((FRAME.h / 2 + FRAME.cy - FRAME.ih / 2) / FRAME.h),
    height: pct(FRAME.ih / FRAME.h),
  };
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      <div className="pl-arch absolute overflow-hidden" style={inner}>
        {children}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nền trong tĩnh, đã đúng cỡ */}
      <img src="/khung/vom-vang.webp" alt="" width={940} height={1220} className="pl-frame pointer-events-none absolute inset-0 h-full w-full" />
      {garland(seed, fl.length).map((b, i) => {
        const name = fl[b.f];
        const { w, h } = FLOWERS[name];
        // Chân khung vuông góc: đẩy hoa nửa dưới ra sát hai góc
        const x = b.y < 0 ? Math.sign(b.x) * Math.pow(Math.abs(b.x), 0.72) : b.x;
        const size = b.size * 0.84;
        const wide = w >= h ? size : (size * w) / h;
        return (
          // eslint-disable-next-line @next/next/no-img-element -- hoa thật nhỏ, dùng chung với Decor
          <img
            key={i}
            src={flowerUrl(name)}
            alt=""
            width={w}
            height={h}
            className="pl-bloom pointer-events-none absolute h-auto"
            style={
              {
                left: pct(0.5 + (x * (FRAME.iw / 2 + 0.42)) / FRAME.w),
                top: pct(0.5 + (FRAME.cy - b.y * (FRAME.ih / 2 + 0.42)) / FRAME.h),
                width: pct(wide),
                zIndex: Math.round(b.z * 10),
                "--r": `${Math.round(b.rot * 57)}deg`,
                animationDelay: `${Math.round((0.5 + (2.6 - b.z) * 0.45) * 100) / 100}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

export function PalaceHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const { d, m, y, wd } = dateParts(shortDate, lang);
  const { wall, gold } = t.palace ?? PALACE_DEFAULT;
  const light = isLight(wall);
  const keep = (name: string) => (name.length <= 14 ? "whitespace-nowrap" : "");
  return (
    <header
      className={`await-open pl-wall relative left-1/2 w-screen -translate-x-1/2 overflow-hidden text-center ${light ? "" : "pl-dark"}`}
      style={{ "--wall": wall, "--gilt": gold } as CSSProperties}
    >
      <span className="pl-sun absolute inset-0" aria-hidden />
      <div className="relative mx-auto flex min-h-[100svh] max-w-xl flex-col items-center justify-center px-3 py-8">
        <p className={`${t.headingFont} fade-up text-[11px] font-semibold uppercase tracking-[0.42em]`}>{tx.invitation}</p>
        <GildedArch seed={{ groom: groomName, bride: brideName, date: shortDate, salt: t.id }} flowers={t.decor?.flowers} className="mt-1 w-[min(100%,26rem,47svh)]">
          <Photo src={images[0]} className="h-full w-full" />
        </GildedArch>
        <h1 className={`${t.nameFont} relative mt-6 text-[clamp(2.4rem,11.5vw,3.5rem)] leading-[1.15]`}>
          <span className={keep(groomName)}>
            <AnimatedText text={groomName} delay={1.2} />
          </span>{" "}
          <span className="pl-amp text-[0.7em]">&amp;</span>{" "}
          <span className={keep(brideName)}>
            <AnimatedText text={brideName} delay={1.7} />
          </span>
        </h1>
        <div className={`${t.headingFont} fade-up mt-3 flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.24em]`} style={{ animationDelay: "2s" }}>
          <span>{wd}</span>
          <span className="pl-day px-4 text-3xl font-normal leading-none tracking-normal">{d}</span>
          <span>
            {m} · {y}
          </span>
        </div>
      </div>
    </header>
  );
}
