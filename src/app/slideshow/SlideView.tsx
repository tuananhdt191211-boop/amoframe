/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn (-lg.webp), chiếu toàn màn hình */
import type React from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Box } from "@/lib/collage";
import type { ShowEl, ShowSlide } from "@/lib/slideshow-show";
import { decorUrl } from "@/lib/slideshow-decor";
import { SLIDE_BGS, adjustFilter, type PhotoAdjust, type SlideBg, type SlideFx, type SlideMotion, type SlideParticles } from "@/lib/slideshow-slides";
import { SLIDE_FONT_FAMILY } from "./fonts";

/** Màn tên cô dâu chú rể (slide 0) */
export type IntroSlide = { kind: "intro"; kicker: string; names: [string, string]; date: string; cover: string | null; note?: string };
export type AnySlide = ShowSlide | IntroSlide;

const DRIFTS = ["a", "b", "c", "d"] as const;

/** Lớp chuyển động chậm của ảnh: "auto" (hoặc bỏ trống) = mỗi ảnh trôi một hướng theo số thứ tự, "none" = đứng yên */
export function motionClass(motion: SlideMotion | undefined, n: number): string {
  if (motion === "none") return "";
  if (!motion || motion === "auto") return `ss-kb ss-kb-${DRIFTS[n % 4]}`;
  return `ss-kb ss-mo-${motion}`;
}

/**
 * Kiểu CSS của ảnh đã chỉnh (PhotoAdjust): điểm lấy nét bằng object-position, phóng to / lật bằng thuộc tính `scale`
 * (tách khỏi `transform` nên không đè chuyển động Ken Burns), màu bằng filter. `extraFilter`: filter sẵn có của lớp ảnh.
 */
export function adjustStyle(a: PhotoAdjust | undefined, base?: CSSProperties, extraFilter?: string): CSSProperties {
  if (!a) return base ?? {};
  const zoom = a.zoom ?? 1;
  const pos = `${a.px ?? 50}% ${a.py ?? 50}%`;
  const filter = [adjustFilter(a), extraFilter].filter(Boolean).join(" ");
  return {
    ...base,
    objectPosition: pos,
    transformOrigin: pos,
    ...((zoom !== 1 || a.flip) && { scale: a.flip ? `${-zoom} ${zoom}` : `${zoom}` }),
    ...(filter && { filter }),
  };
}

/** Ô của bố cục "smart" đặt bằng style (vị trí tính theo ảnh); bố cục có sẵn để CSS .ss-grid-* lo */
export const boxStyle = (b: Box | undefined): CSSProperties | undefined =>
  b && ({ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%`, "--ss-rot": `${b[4]}deg` } as CSSProperties);

/** Viền tối quanh ảnh (chỉnh ảnh "Viền tối") */
export const Vignette = ({ on }: { on?: boolean }) => (on ? <span className="ss-vig" aria-hidden /> : null);

/** Nền thật của slide: nền ảnh mà không có ảnh thì về nền tối ấm */
export function resolveBg(bg: SlideBg | undefined, src: string | undefined, fallback: SlideBg): SlideBg {
  const key = bg ?? fallback;
  return SLIDE_BGS[key].css === null && !src ? "gold" : key;
}

/** Lớp nền của slide: ảnh làm mờ, ảnh rõ (tối nhẹ, trôi chậm), màu trơn, chuyển màu hoặc họa tiết */
export function SlideBackdrop({ bg, src, style, motion }: { bg: SlideBg; src?: string; style?: CSSProperties; motion?: SlideMotion }) {
  if (bg === "blur" && src) return <img src={src} alt="" className="ss-backdrop" />;
  if (bg === "photo" && src) return <img src={src} alt="" className={`ss-bgphoto ${motionClass(motion ?? "zoomIn", 0)}`} style={style} />;
  return <div className="ss-bgfill" style={{ background: SLIDE_BGS[bg].css ?? SLIDE_BGS.gold.css }} />;
}

/** Số hạt mỗi kiểu; vị trí, cỡ, tốc độ tính từ số thứ tự (không ngẫu nhiên, để hai lần vẽ giống nhau) */
const PARTICLE_COUNT: Record<Exclude<SlideParticles, "none">, number> = { hearts: 14, petals: 16, sparkles: 22, snow: 34, bokeh: 12, confetti: 30 };
const CONFETTI = ["#f9a8d4", "#fcd34d", "#a5f3fc", "#c4b5fd", "#fda4af", "#bbf7d0"];

/** Hạt bay trên slide (tim, cánh hoa, lấp lánh…): chỉ trang trí, tắt khi giảm chuyển động và trên màn cảm ứng */
export function SlideParticlesLayer({ kind }: { kind?: SlideParticles }) {
  if (!kind || kind === "none") return null;
  const n = PARTICLE_COUNT[kind];
  return (
    <div className={`ss-pt ss-pt-${kind}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const r = (k: number) => {
          const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
          return v - Math.floor(v);
        };
        const style = {
          "--x": `${(i / n) * 100 + r(1) * (100 / n)}%`,
          "--y": `${r(2) * 100}%`,
          "--s": (0.6 + r(3) * 0.9).toFixed(2),
          "--d": `${(kind === "sparkles" ? 2.2 : kind === "bokeh" ? 9 : 7) + r(4) * 6}s`,
          "--w": `${-r(5) * 12}s`,
          "--c": CONFETTI[i % CONFETTI.length],
          "--sway": `${(r(6) - 0.5) * 16}%`,
        } as CSSProperties;
        return (
          <i key={i} style={style}>
            {kind === "hearts" ? "♥" : kind === "sparkles" ? "✦" : null}
          </i>
        );
      })}
    </div>
  );
}

/**
 * Một phần tử của slide thiết kế (ảnh hoặc chữ), đặt theo % của slide. Lớp ngoài giữ vị trí + độ xoay (thuộc tính `rotate`,
 * không đụng `transform`), lớp trong chạy hiệu ứng hiện ra. `still`: không chạy hiệu ứng (khung sửa kéo thả).
 * `edit`: trình sửa gắn thêm lớp, sự kiện chuột và tay nắm.
 */
export function DesignElView({
  el,
  n,
  seconds,
  paused,
  still,
  edit,
  placeholder,
}: {
  el: ShowEl;
  n: number;
  seconds: number;
  paused?: boolean;
  still?: boolean;
  edit?: { className?: string; onPointerDown?: (e: React.PointerEvent) => void; onDoubleClick?: () => void; children?: ReactNode };
  /** Ảnh chưa chọn: chữ hiện trong ô trống (chỉ trình sửa) */
  placeholder?: string;
}) {
  const pos: CSSProperties = {
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: `${el.w}%`,
    ...(el.t === "photo" && { height: `${el.h}%` }),
    ...(el.rot && { rotate: `${el.rot}deg` }),
    zIndex: n + 1,
  };
  const anim = still ? "" : `ss-an ss-an-${el.anim ?? "fade"}`;
  const inner = { "--ss-delay": `${el.delay ?? 0.2 + n * 0.15}s`, animationPlayState: paused ? "paused" : undefined } as CSSProperties;

  if (el.t === "photo") {
    if (!el.src && !placeholder) return null;
    const kb = { "--ss-dur": `${seconds}s`, animationPlayState: paused ? "paused" : undefined } as CSSProperties;
    return (
      <div className={`ss-el ss-el-photo ${edit?.className ?? ""}`} style={pos} onPointerDown={edit?.onPointerDown} onDoubleClick={edit?.onDoubleClick}>
        <div className={`ss-el-in ${anim}`} style={inner}>
          <div className={`ss-ph ss-fr-${el.frame ?? "none"}`}>
            <div className="ss-ph-img">
              {el.src ? <img src={el.src} alt="" draggable={false} className={`ss-cover ${still ? "" : motionClass(el.motion, n)}`} style={adjustStyle(el.adj, kb)} /> : <span className="ss-ph-empty">{placeholder}</span>}
              <Vignette on={el.adj?.vignette} />
            </div>
          </div>
        </div>
        {edit?.children}
      </div>
    );
  }

  if (el.t === "deco") {
    // filter (bóng) nằm ở ảnh: lớp hiện ra "blur" chạy filter trên .ss-el-in
    const img: CSSProperties = {
      opacity: el.opacity ? el.opacity / 100 : undefined,
      filter: el.shadow ? "drop-shadow(0 0.6cqh 1.2cqh rgb(0 0 0 / 0.35))" : undefined,
      scale: el.flip ? "-1 1" : undefined,
    };
    return (
      <div className={`ss-el ss-el-deco ${edit?.className ?? ""}`} style={pos} onPointerDown={edit?.onPointerDown} onDoubleClick={edit?.onDoubleClick}>
        <div className={`ss-el-in ${anim}`} style={inner}>
          <img src={decorUrl(el.deco)} alt="" draggable={false} style={img} />
        </div>
        {edit?.children}
      </div>
    );
  }

  const text: CSSProperties = {
    fontFamily: SLIDE_FONT_FAMILY[el.font],
    fontSize: `${el.size}cqh`,
    color: el.color,
    textAlign: el.align ?? "center",
    fontWeight: el.bold ? 700 : undefined,
    fontStyle: el.italic ? "italic" : undefined,
    textTransform: el.upper ? "uppercase" : undefined,
    letterSpacing: el.spacing ? `${el.spacing / 100}em` : undefined,
    textShadow: el.shadow ? "0 0.04em 0.3em rgb(0 0 0 / 0.55)" : undefined,
  };
  return (
    <div className={`ss-el ss-el-text ${edit?.className ?? ""}`} style={pos} onPointerDown={edit?.onPointerDown} onDoubleClick={edit?.onDoubleClick}>
      <div className={`ss-el-in ${anim}`} style={{ ...inner, ...text }}>
        {el.text}
      </div>
      {edit?.children}
    </div>
  );
}

/**
 * Vẽ một slide của màn chiếu. Dùng chung cho SlideshowPlayer và khung xem thử trong trình sắp xếp slide
 * (bọc trong `.ss-mini` để chữ nhỏ lại). `fx` là hiệu ứng chuyển cảnh của slide đang VÀO: slide đang rời đi
 * cũng nhận fx của slide mới để hai lớp khớp nhau (VD trượt ngang: cũ trượt ra, mới trượt vào).
 */
export function SlideView({
  slide,
  i,
  fx,
  leaving,
  seconds,
  paused,
  numbered,
  onCell,
  soloCell,
}: {
  slide: AnySlide;
  /** Số thứ tự slide, để mỗi ảnh trôi một hướng */
  i: number;
  fx: SlideFx;
  leaving: boolean;
  /** Thời gian trôi chậm (Ken Burns) */
  seconds: number;
  paused?: boolean;
  /** Trình sắp xếp: hiện số ô (1, 2, 3…) trên từng ảnh, khớp số ở hàng của slide trong danh sách */
  numbered?: boolean;
  /** Trình sắp xếp: bấm vào một ô ảnh để đổi ảnh ô đó */
  onCell?: (cell: number) => void;
  /** Trình sắp xếp: chỉ chạy hiệu ứng hiện ra của ô này (các ô khác mờ, đứng yên), để xem riêng từng ảnh */
  soloCell?: number;
}) {
  const base = `ss-slide ${leaving ? "ss-out" : "ss-in"} fx-${fx}`;
  const style = { "--ss-dur": `${seconds}s`, animationPlayState: paused ? "paused" : undefined } as CSSProperties;

  if (slide.kind === "intro") {
    return (
      <div className={base}>
        {slide.cover && <img src={slide.cover} alt="" className="ss-backdrop" />}
        <div className="ss-intro">
          <p className="ss-kicker">{slide.kicker}</p>
          <p className="ss-names ss-serif">
            {slide.names[0]}
            <span>&amp;</span>
            {slide.names[1]}
          </p>
          <p className="ss-date">{slide.date}</p>
          {slide.note && <p className="ss-hint">{slide.note}</p>}
        </div>
      </div>
    );
  }

  // Nền + hạt bay chung cho mọi loại slide
  const ownSrc = slide.kind === "photo" ? slide.src : slide.kind === "group" ? slide.photos[0]?.src : undefined;
  const bgSrc = slide.bgSrc ?? ownSrc;
  // Trang chữ cũ có ảnh nền mà chưa chọn kiểu nền: giữ cách cũ (ảnh rõ, trôi chậm)
  const bg = resolveBg(slide.bg, bgSrc, slide.kind === "photo" || slide.kind === "group" ? "blur" : slide.kind === "text" && slide.bgSrc ? "photo" : "gold");
  const light = !SLIDE_BGS[bg].dark;
  // Nền rực rỡ (nhóm "Tươi trẻ"): lớp phủ tối của trang chữ nhẹ hơn để màu không bị xỉn
  const cls = `${base} ${light ? "ss-light" : ""} ${SLIDE_BGS[bg].group === "fresh" ? "ss-vivid" : ""}`;
  const backdrop = <SlideBackdrop bg={bg} src={bgSrc} style={style} motion={slide.kind === "text" || slide.kind === "design" ? slide.motion : undefined} />;
  const particles = <SlideParticlesLayer kind={slide.particles} />;

  if (slide.kind === "design") {
    return (
      <div className={cls}>
        {backdrop}
        <div className="ss-design">
          {slide.els.map((el, n) => (
            <DesignElView key={n} el={el} n={n} seconds={seconds} paused={paused} />
          ))}
        </div>
        {particles}
      </div>
    );
  }

  if (slide.kind === "text") {
    return (
      <div className={cls}>
        {backdrop}
        <div className="ss-intro ss-textcard">
          <span className="ss-rule" aria-hidden />
          <p className="ss-text-title ss-serif">{slide.title}</p>
          {slide.subtitle && <p className="ss-text-sub">{slide.subtitle}</p>}
          <span className="ss-rule" aria-hidden />
        </div>
        {particles}
      </div>
    );
  }

  const badge = (n: number) =>
    numbered ? (
      <span className="ss-cell-num" aria-hidden>
        {n}
      </span>
    ) : null;
  const cellProps = (n: number) =>
    onCell ? { role: "button" as const, tabIndex: 0, onClick: () => onCell(n), onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onCell(n), "data-cell": n } : {};

  if (slide.kind === "group") {
    // Nhiều ảnh trên một slide: các ô theo bố cục (.ss-grid-<layout>, độ nghiêng polaroid cũng ở CSS)
    return (
      <div className={cls}>
        {backdrop}
        <div className={`ss-grid ss-grid-${slide.layout} ${slide.card ? `ss-smart-${slide.card}` : ""}`}>
          {slide.photos.map((p, n) => (
            <figure
              key={n}
              className={`ss-cell ss-cell-${n + 1} ${p.anim ? `ss-an ss-an-${p.anim}` : ""} ${soloCell !== undefined && soloCell !== n ? "ss-cell-still" : ""} ${onCell ? "ss-cell-edit" : ""}`}
              style={{ ...boxStyle(slide.boxes?.[n]), "--ss-delay": `${soloCell !== undefined ? 0.15 : 0.25 + n * (slide.stagger ?? 0.22)}s` } as CSSProperties}
              {...cellProps(n)}
            >
              <div className="ss-cell-photo">
                <img src={p.src} alt="" className={`ss-cover ${motionClass(slide.motion, i + n)}`} style={adjustStyle(p.adj, slide.boxes ? { ...style, objectPosition: "50% 30%" } : style)} />
                <Vignette on={p.adj?.vignette} />
              </div>
              {badge(n + 1)}
            </figure>
          ))}
        </div>
        {slide.caption && <p className="ss-caption ss-caption-low ss-serif">{slide.caption}</p>}
        {particles}
      </div>
    );
  }

  const drift = motionClass(slide.motion, i);
  const caption = slide.caption ? <p className={`ss-caption ss-serif ${slide.look === "polaroid" ? "ss-caption-card" : ""}`}>{slide.caption}</p> : null;

  if (slide.look === "polaroid" || slide.look === "frame") {
    // Ảnh nằm trong thẻ giữa màn; polaroid nghiêng nhẹ, chú thích viết trên thẻ
    const tilt = slide.look === "polaroid" ? ["-2.5deg", "2deg", "-1.5deg", "3deg"][i % 4] : "0deg";
    const landscape = slide.width / slide.height >= 1.2;
    return (
      <div className={cls}>
        {backdrop}
        <div className="ss-card-wrap">
          <figure className={`ss-card ss-card-${slide.look} ${landscape ? "ss-card-land" : "ss-card-port"} ${onCell ? "ss-cell-edit" : ""}`} style={{ "--ss-tilt": tilt } as CSSProperties} {...cellProps(0)}>
            <div className="ss-card-photo">
              <img src={slide.src} alt="" className={`ss-cover ${drift}`} style={adjustStyle(slide.adj, style)} />
              <Vignette on={slide.adj?.vignette} />
            </div>
            {badge(1)}
            {slide.look === "polaroid" && caption}
          </figure>
        </div>
        {slide.look === "frame" && caption}
        {particles}
      </div>
    );
  }

  // Ảnh dọc (hoặc gần vuông) trên màn ngang: đặt giữa trên nền, không cắt mất mặt
  const portrait = slide.width / slide.height < 1.2;
  return (
    <div className={`${cls} ${onCell ? "ss-cell-edit" : ""}`} {...cellProps(0)}>
      {portrait ? (
        <>
          {backdrop}
          <img src={slide.src} alt="" className={`ss-contain ${drift}`} style={adjustStyle(slide.adj, style, slide.adj ? "drop-shadow(0 30px 60px rgb(0 0 0 / 0.55))" : undefined)} />
        </>
      ) : (
        <img src={slide.src} alt="" className={`ss-cover ${drift}`} style={adjustStyle(slide.adj, style)} />
      )}
      <Vignette on={slide.adj?.vignette} />
      {caption}
      {particles}
      {badge(1)}
    </div>
  );
}
