/* eslint-disable @next/next/no-img-element -- hình trang trí tĩnh đã nén sẵn trong public/hoa, public/thiep-tay */
import { Icon } from "@/components/MenuIcon";
import type { CSSProperties, ReactNode } from "react";
import { CORNER, GARLAND, PALETTES, artOf, assetUrl, type Asset, type CardTemplate, type LetterText } from "./catalog";
import { HANDS } from "./fonts";
import { motionOf } from "./motion";
import "./cards.css";

/**
 * Một lá thư tay. Mọi kích thước tính theo bề rộng lá thư (1em = 1cqw), nên thẻ nhỏ trong danh sách, bản xem trước
 * và lá thư người nhận mở là cùng một hình, chỉ khác cỡ. thumb: khung cố định 5:7, chữ dài mờ dần ở cuối.
 */

/** Vị trí một hình: neo theo mép (t/b, l/r), bề rộng, góc nghiêng; đơn vị % bề rộng giấy */
type Slot = { t?: number; b?: number; l?: number; r?: number; w: number; rot?: number; flip?: boolean };

/** Bốn cách bày: [hình lớn, hình phụ, ba hình nhỏ]; pt / pb: chỗ chừa cho hình ở đầu và cuối trang */
const POSES: { main: Slot; second: Slot; small: Slot[]; pt: number; pb: number }[] = [
  { main: { t: 2, r: 0, w: 32, rot: 8 }, second: { b: 2, l: 1, w: 25, rot: -9 }, small: [{ t: 8, l: 7, w: 11, rot: -12 }, { b: 5, r: 7, w: 13, rot: 10 }, { t: 17, l: 22, w: 8, rot: 14 }], pt: 32, pb: 27 },
  { main: { t: 4, l: 28, w: 34, rot: -4 }, second: { b: 2, r: 1, w: 25, rot: 8 }, small: [{ t: 14, l: 12, w: 13, rot: -14 }, { t: 12, r: 12, w: 13, rot: 12 }, { b: 6, l: 8, w: 12, rot: -8 }], pt: 38, pb: 27 },
  { main: { b: 3, l: 28, w: 34, rot: 4 }, second: { t: 2, l: 1, w: 25, rot: -8 }, small: [{ b: 6, l: 11, w: 13, rot: -10 }, { b: 6, r: 11, w: 13, rot: 12 }, { t: 7, r: 8, w: 12, rot: 10 }], pt: 27, pb: 38 },
  { main: { t: 2, l: 0, w: 32, rot: -7 }, second: { t: 3, r: 2, w: 23, rot: 9 }, small: [{ b: 5, l: 9, w: 12, rot: -10 }, { b: 5, r: 9, w: 12, rot: 10 }, { b: 3, l: 38, w: 14, rot: 3 }], pt: 33, pb: 20 },
];
/** Bưu thiếp: hình gom trong khung tranh phía trên */
const HERO = { main: { t: 7, l: 32, w: 36, rot: -3 }, second: { t: 20, l: 5, w: 25, rot: -9 }, small: [{ t: 6, l: 12, w: 11, rot: -10 }, { t: 7, r: 9, w: 13, rot: 12 }, { t: 29, r: 9, w: 17, rot: 7 }] };

/** Thư gấp có dấu sáp, thư máy bay có tem ở cuối trang: hình lớn luôn nằm phía trên */
const poseOf = (t: CardTemplate) => POSES[(t.layout === "gap" || t.layout === "may-bay") && t.pose === 2 ? 1 : t.pose];

function place(s: Slot): CSSProperties {
  return {
    ...(s.t !== undefined && { top: `${s.t}em` }),
    ...(s.b !== undefined && { bottom: `${s.b}em` }),
    ...(s.l !== undefined && { left: `${s.l}em` }),
    ...(s.r !== undefined && { right: `${s.r}em` }),
    width: `${s.w}em`,
    height: `${s.w}em`,
    transform: `rotate(${s.rot ?? 0}deg)${s.flip ? " scaleX(-1)" : ""}`,
  };
}

/** Cùng tâm, to hơn k lần */
const grow = (s: Slot, k: number): Slot => {
  const d = (s.w * (k - 1)) / 2;
  const out = (v?: number) => (v === undefined ? undefined : v - d);
  return { ...s, t: out(s.t), b: out(s.b), l: out(s.l), r: out(s.r), w: s.w * k };
};

/** order: thứ tự nhảy vào khi mở thư; data-m: cách cử động (chỉ chạy trong .is-open) */
function Img({ a, slot, kind, order }: { a: Asset; slot: Slot; kind?: "corner" | "garland"; order: number }) {
  return <img data-m={motionOf(a)} src={assetUrl(a)} alt="" loading="lazy" decoding="async" draggable={false} className={`tl-img ${kind ? `tl-${kind}` : ""}`} style={{ ...place(slot), "--o": order } as CSSProperties} />;
}

function Decor({ t }: { t: CardTemplate }) {
  const art = artOf(t);
  const hero = t.layout === "buu-thiep";
  const pose = hero ? HERO : poseOf(t);
  const right = t.pose % 2 === 1;
  const big = CORNER.has(art.main) || GARLAND.has(art.main);
  const small: Slot[] = big && !hero ? [right ? { b: 6, l: 8, w: 13, rot: -9 } : { b: 6, r: 6, w: 13, rot: 9 }, { b: 4, l: 39, w: 12, rot: -6 }] : pose.small;
  const second: Slot = big && !hero ? { b: 2, ...(right ? { r: 2 } : { l: 2 }), w: 25, rot: right ? 7 : -7 } : pose.second;
  // Khung vòm: hai góc trên bị cắt cong nên hình dời vào trong; dấu sáp (gap) và con tem (may-bay) cần chỗ trống của mình
  const fit = (x: Slot): Slot => (t.layout === "vom" && x.t !== undefined ? { ...x, t: x.t + 8, ...(x.l !== undefined && x.l < 30 && { l: x.l + 11 }), ...(x.r !== undefined && { r: x.r + 11 }) } : x);
  const free = (x: Slot) => {
    if (x.b === undefined) return true;
    const center = x.l !== undefined ? x.l + x.w / 2 : 90 - (x.r ?? 0) - x.w / 2;
    if (t.layout === "gap") return Math.abs(center - 45) > 14;
    return t.layout !== "may-bay" || center < 56;
  };
  // Vệt màu loang sau hình lớn, như người vẽ lót màu trước
  const wash = !big && free(pose.main) ? grow(fit(pose.main), 1.55) : null;
  return (
    <div className="tl-decor" aria-hidden>
      {wash && <span className="tl-wash" style={place(wash)} />}
      {CORNER.has(art.main) ? (
        <Img order={0} a={art.main} kind="corner" slot={{ t: 0, ...(right ? { r: 0 } : { l: 0 }), w: hero ? 70 : 54, flip: right }} />
      ) : GARLAND.has(art.main) ? (
        <Img order={0} a={art.main} kind="garland" slot={{ t: 0, l: 0, w: 100 }} />
      ) : (
        free(pose.main) && <Img order={0} a={art.main} slot={fit(pose.main)} />
      )}
      {/* Cành dùng làm hình phụ: vẫn bám góc trên, phía đối diện hình lớn */}
      {CORNER.has(art.second) ? <Img order={1} a={art.second} kind="corner" slot={{ t: 0, ...(t.pose === 0 ? { l: 0 } : { r: 0 }), w: 44, flip: t.pose !== 0 }} /> : free(second) && <Img order={1} a={art.second} slot={fit(second)} />}
      {small.map((s, i) => free(s) && <Img key={i} order={i + 2} a={art.small[i]} slot={fit(s)} />)}
    </div>
  );
}

/** Chữ hiện dần từng từ như đang viết (write), hoặc in thẳng */
function words(text: string, write: boolean, from: { n: number }): ReactNode {
  if (!write) return text;
  return text.split(/(\s+)/).map((w, i) =>
    /^\s*$/.test(w) ? (
      w
    ) : (
      <span key={i} className="tl-w" style={{ "--i": from.n++ } as CSSProperties}>
        {w}
      </span>
    ),
  );
}

export function LetterCard({ template: t, text, thumb = false, write = false, className = "" }: { template: CardTemplate; text: LetterText; thumb?: boolean; write?: boolean; className?: string }) {
  const p = PALETTES[t.palette];
  const hand = HANDS[t.hand];
  const art = artOf(t);
  const big = CORNER.has(art.main) || GARLAND.has(art.main);
  const pose = poseOf(t);
  const n = { n: 0 };
  // Tên người nhận nằm ngay trong câu chào; tiêu đề dài thì chữ nhỏ lại
  const titleSize = 10.5 * hand.ts * (text.title.length > 34 ? 0.72 : text.title.length > 22 ? 0.84 : 1);
  const vars = {
    "--paper": p.paper,
    "--ink": p.ink,
    "--accent": p.accent,
    "--desk": p.desk,
    "--deep": p.deep,
    "--pt": big ? (GARLAND.has(art.main) ? 34 : 44) : pose.pt,
    "--pb": big ? 28 : pose.pb,
    "--bs": hand.bs,
    // Font nét mảnh được phóng to nên giãn dòng phải hẹp lại
    "--tl": Math.min(1.32, 1.28 / hand.ts).toFixed(2),
    "--ts": `${titleSize.toFixed(2)}em`,
  } as CSSProperties;
  const paras = text.body.split(/\n{2,}/).filter((x) => x.trim());
  return (
    <div className={`tl ${thumb ? "is-thumb" : ""} ${write ? "is-writing" : ""} ${className}`} data-l={t.layout} style={vars}>
      <div className="tl-page">
        <div className="tl-paper">
          <Decor t={t} />
          {t.layout === "may-bay" && <span className="tl-stamp" aria-hidden><img src={assetUrl(art.small[0])} alt="" loading="lazy" /></span>}
          <div className={`tl-text ${hand.body}`}>
            <p className={`tl-title ${hand.title}`}>{words(text.title, write, n)}</p>
            <div className="tl-body">
              {text.toName && <p className="tl-hi">{words(`Gửi ${text.toName},`, write, n)}</p>}
              {paras.map((x, i) => (
                <p key={i}>{words(x, write, n)}</p>
              ))}
              <div className="tl-sign">
                {text.closing && <p>{words(/[.,!?…]$/.test(text.closing) ? text.closing : `${text.closing},`, write, n)}</p>}
                <p className={`tl-name ${hand.title}`}>{words(text.fromName, write, n)}</p>
              </div>
            </div>
          </div>
          {t.layout === "gap" && <span className="tl-seal" aria-hidden><b><Icon name="heart" className="fill-current" /></b></span>}
        </div>
      </div>
    </div>
  );
}
