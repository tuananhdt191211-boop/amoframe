/* eslint-disable @next/next/no-img-element -- ảnh hoa tĩnh đã nén sẵn trong public/hoa */
import type { CSSProperties } from "react";
import { FLOWERS, flowerUrl, type Flower } from "./flowers";
import type { Decor } from "./index";
import "./extras.css";

/**
 * Hoa thật trang trí thiệp (ảnh chụp đã tách nền trong public/hoa).
 * Mọi lớp đều pointer-events: none và aria-hidden: chỉ để trang trí.
 */

type Spot = {
  /** chỉ số trong decor.flowers (lặp vòng nếu ít hoa) */
  f: number;
  /** vị trí theo % khung phần mở đầu */
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
  /** bề rộng (px) trên màn hình điện thoại; màn rộng to thêm 25% */
  w: number;
  rot: number;
  /** trễ (giây) khi hoa nở ra sau lúc mở thiệp */
  d: number;
  flip?: boolean;
  /** nằm dưới nội dung (z thấp) */
  back?: boolean;
};

const LAYOUTS: Record<Decor["style"], Spot[]> = {
  corners: [
    { f: 2, top: "-1%", left: "8%", w: 120, rot: 35, d: 0.5, back: true },
    { f: 0, top: "-3%", left: "-16%", w: 200, rot: -18, d: 0.2 },
    { f: 1, top: "9%", left: "-9%", w: 110, rot: 22, d: 0.4 },
    { f: 2, bottom: "4%", right: "7%", w: 120, rot: -150, d: 0.9, back: true },
    { f: 0, bottom: "1%", right: "-16%", w: 190, rot: 160, d: 0.7, flip: true },
    { f: 1, bottom: "12%", right: "-8%", w: 100, rot: -30, d: 0.8 },
  ],
  arch: [
    { f: 1, top: "6%", left: "-12%", w: 120, rot: -40, d: 0.2 },
    { f: 0, top: "0%", left: "6%", w: 150, rot: -20, d: 0.3 },
    { f: 2, top: "-4%", left: "30%", w: 110, rot: -5, d: 0.4, back: true },
    { f: 0, top: "-6%", left: "44%", w: 140, rot: 8, d: 0.5 },
    { f: 1, top: "-2%", right: "10%", w: 120, rot: 25, d: 0.6 },
    { f: 0, top: "5%", right: "-14%", w: 150, rot: 40, d: 0.7, flip: true },
  ],
  cascade: [
    { f: 0, top: "-2%", right: "-14%", w: 210, rot: 15, d: 0.2 },
    { f: 2, top: "12%", right: "-4%", w: 120, rot: 60, d: 0.4, back: true },
    { f: 1, top: "18%", right: "-10%", w: 120, rot: -10, d: 0.5 },
    { f: 0, top: "32%", right: "-13%", w: 120, rot: 30, d: 0.7, flip: true },
    { f: 1, bottom: "3%", left: "-12%", w: 140, rot: -25, d: 0.9 },
  ],
  sides: [
    { f: 0, top: "24%", left: "-20%", w: 170, rot: -25, d: 0.2 },
    { f: 2, top: "36%", left: "-12%", w: 120, rot: 30, d: 0.4, back: true },
    { f: 1, top: "44%", left: "-14%", w: 110, rot: 10, d: 0.5 },
    { f: 0, top: "30%", right: "-20%", w: 170, rot: 25, d: 0.3, flip: true },
    { f: 1, top: "18%", right: "-12%", w: 100, rot: -15, d: 0.6 },
    { f: 2, top: "46%", right: "-10%", w: 120, rot: -140, d: 0.7, back: true },
  ],
  wreath: [
    { f: 0, top: "6%", left: "4%", w: 150, rot: -30, d: 0.2 },
    { f: 1, top: "3%", right: "10%", w: 110, rot: 20, d: 0.3 },
    { f: 2, top: "20%", right: "-4%", w: 120, rot: 80, d: 0.4, back: true },
    { f: 0, top: "38%", right: "0%", w: 140, rot: 30, d: 0.5, flip: true },
    { f: 1, top: "44%", left: "-2%", w: 110, rot: -20, d: 0.6 },
    { f: 2, top: "24%", left: "-8%", w: 120, rot: -100, d: 0.7, back: true },
  ],
  bouquet: [
    // bó hoa nằm dưới mép phần mở đầu (dưới tên và ngày), tràn nhẹ sang mục sau
    { f: 2, bottom: "-6%", left: "14%", w: 110, rot: -50, d: 0.5, back: true },
    { f: 1, bottom: "-8%", left: "6%", w: 100, rot: -20, d: 0.6 },
    { f: 0, bottom: "-10%", left: "34%", w: 140, rot: 0, d: 0.4 },
    { f: 1, bottom: "-8%", right: "8%", w: 100, rot: 25, d: 0.7, flip: true },
    { f: 2, top: "2%", right: "-8%", w: 110, rot: 140, d: 0.3, back: true },
    { f: 0, top: "1%", left: "-12%", w: 130, rot: -25, d: 0.2 },
  ],
};

function FlowerImg({ name, spot, eager }: { name: Flower; spot: Spot; eager?: boolean }) {
  const { w, h } = FLOWERS[name];
  const style = {
    top: spot.top,
    bottom: spot.bottom,
    left: spot.left,
    right: spot.right,
    "--w": `${spot.w}px`,
    "--r": `${spot.rot}deg`,
    "--fx-flip": spot.flip ? "-1" : "1",
    animationDelay: `${spot.d}s, ${spot.d + 1.3}s`,
  } as CSSProperties;
  return (
    <img
      src={flowerUrl(name)}
      width={w}
      height={h}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`decor-flower ${spot.back ? "opacity-85" : ""}`}
      style={style}
    />
  );
}

const pick = (flowers: Flower[], i: number) => flowers[i % flowers.length];

/**
 * Hoa quanh phần mở đầu: đặt trong khung relative bao quanh <Hero>, NẰM DƯỚI chữ
 * (Hero được bọc trong lớp z-[1]): hoa đặt theo % khung nên trên điện thoại hay
 * rơi trúng tên, năm, lời mời; nằm dưới thì chữ luôn đọc được.
 */
export function DecorHero({ decor }: { decor: Decor }) {
  return (
    <div className="await-open pointer-events-none absolute inset-0 z-0" aria-hidden>
      {LAYOUTS[decor.style].map((s, i) => (
        <FlowerImg key={i} name={pick(decor.flowers, s.f)} spot={s} eager />
      ))}
    </div>
  );
}

/** Hoa văn ngăn cách các mục: một bông chính và hai nhánh nhỏ hai bên */
export function DecorDivider({ decor }: { decor: Decor }) {
  const [a, b] = [pick(decor.flowers, 0), pick(decor.flowers, 1)];
  return (
    <div className="decor-divider mx-auto flex items-center justify-center gap-1" aria-hidden>
      <span className="h-px w-14 bg-gradient-to-r from-transparent to-[var(--accent)] opacity-60" />
      <img src={flowerUrl(b)} alt="" loading="lazy" decoding="async" className="h-9 w-auto -rotate-[30deg] object-contain" />
      <img src={flowerUrl(a)} alt="" loading="lazy" decoding="async" className="h-14 w-auto object-contain" />
      <img src={flowerUrl(b)} alt="" loading="lazy" decoding="async" className="h-9 w-auto -scale-x-100 rotate-[30deg] object-contain" />
      <span className="h-px w-14 bg-gradient-to-l from-transparent to-[var(--accent)] opacity-60" />
    </div>
  );
}

/** Hai cụm hoa nhỏ cố định ở góc màn hình (hiện sau khi mở thiệp); nằm trên nội dung nên chỉ ló mép vào, không che chữ khi cuộn */
export function DecorFrame({ decor }: { decor: Decor }) {
  const [a, b] = [pick(decor.flowers, 0), pick(decor.flowers, 1)];
  return (
    <div className="decor-frame pointer-events-none fixed inset-0 z-20" aria-hidden>
      <img src={flowerUrl(a)} alt="" loading="lazy" className="absolute -left-10 -top-9 w-20 -rotate-[25deg] sm:-left-12 sm:-top-10 sm:w-32" />
      <img src={flowerUrl(b)} alt="" loading="lazy" className="absolute -left-6 top-6 w-10 rotate-12 sm:w-16" />
      <img src={flowerUrl(a)} alt="" loading="lazy" className="absolute -bottom-9 -right-10 w-20 rotate-[155deg] -scale-x-100 sm:-bottom-10 sm:-right-12 sm:w-32" />
      <img src={flowerUrl(b)} alt="" loading="lazy" className="absolute -right-6 bottom-6 w-10 -rotate-[20deg] sm:w-16" />
    </div>
  );
}

/** Bông hoa đơn lẻ (dùng ở màn mở đầu, ảnh thu nhỏ của mẫu) */
export function FlowerPic({ name, className = "", style }: { name: Flower; className?: string; style?: CSSProperties }) {
  const { w, h } = FLOWERS[name];
  return <img src={flowerUrl(name)} width={w} height={h} alt="" loading="lazy" decoding="async" className={className} style={style} aria-hidden />;
}
