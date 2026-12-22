"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { AlbumStyle } from "@/lib/album";
import type { Template } from "./index";
import { createPortal } from "react-dom";
import { useInvText } from "./InvLang";
import { lockScroll } from "./scroll-lock";

/** Ảnh đã chuẩn bị URL ở server; null = ô trống minh họa (khi xem trước mẫu) */
export type GalleryPhoto = { sm: string; lg: string; width: number; height: number } | null;

type Props = {
  photos: GalleryPhoto[];
  layout: Template["layout"];
  captionFont: string;
  /** Chủ thiệp chọn: "auto" = theo mẫu */
  kind?: AlbumStyle;
  /** Số giây tự chuyển ảnh của carousel; 0 = không tự chuyển */
  seconds?: number;
};

const COVERFLOW_LAYOUTS: Template["layout"][] = ["forest", "oriental", "neon", "luxe"];

export function Gallery({ photos, layout, captionFont, kind = "auto", seconds = 4 }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const real = photos.filter((p): p is NonNullable<GalleryPhoto> => p !== null);
  const show = (i: number) => photos[i] && setOpen(real.indexOf(photos[i]));
  const carousel = kind === "auto" ? (COVERFLOW_LAYOUTS.includes(layout) ? "coverflow" : null) : kind;

  return (
    <>
      {carousel === "flip" ? (
        <FlipDeck photos={photos} onOpen={show} seconds={seconds} />
      ) : carousel === "coverflow" ? (
        <Coverflow photos={photos} onOpen={show} seconds={seconds} />
      ) : layout === "cinema" || layout === "filmcal" ? (
        <Filmstrip photos={photos} onOpen={show} />
      ) : layout === "polaroid" || layout === "vintage" || layout === "scrapbook" || layout === "boarding" || layout === "clothesline" ? (
        <Polaroids photos={photos} onOpen={show} captionFont={captionFont} />
      ) : layout === "magazine" || layout === "deco" || layout === "split" || layout === "minimal" || layout === "seoul" || layout === "grid6" || layout === "layered" ? (
        <Editorial photos={photos} onOpen={show} />
      ) : (
        <Masonry photos={photos} onOpen={show} />
      )}
      {open !== null && real.length > 0 && <Lightbox photos={real} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

type GridProps = { photos: GalleryPhoto[]; onOpen: (i: number) => void };

function Tile({
  photo,
  onOpen,
  className = "",
  eager = false,
}: {
  photo: GalleryPhoto;
  onOpen: () => void;
  className?: string;
  /** Tải ngay: ảnh trong khung lật 3D (backface-visibility) không được trình duyệt tải lười */
  eager?: boolean;
}) {
  const tx = useInvText();
  if (!photo) {
    return (
      <div
        className={`flex items-center justify-center bg-[linear-gradient(135deg,color-mix(in_oklab,var(--accent)_35%,var(--surface)),var(--surface))] text-[var(--accent)] ${className}`}
      >
        <span className="text-center text-xs opacity-70">
          <span className="block text-2xl">♥</span>{tx.weddingPhoto}
        </span>
      </div>
    );
  }
  return (
    <button type="button" onClick={onOpen} className={`group overflow-hidden ${className}`}>
      <img
        src={photo.sm}
        alt=""
        draggable={false}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        width={photo.width}
        height={photo.height}
        className="h-full w-full object-cover object-[50%_25%] transition duration-500 group-hover:scale-105"
      />
    </button>
  );
}

function Masonry({ photos, onOpen }: GridProps) {
  return (
    <div className="columns-2 gap-2 sm:columns-3">
      {photos.map((p, i) => (
        <Tile
          key={i}
          photo={p}
          onOpen={() => onOpen(i)}
          className={`pic-reveal mb-2 block w-full break-inside-avoid rounded-xl ${p ? "" : i % 3 === 0 ? "aspect-[3/4]" : "aspect-square"}`}
        />
      ))}
    </div>
  );
}

/** Dải phim cuộn ngang có lỗ răng cưa hai bên */
function Filmstrip({ photos, onOpen }: GridProps) {
  const holes = (
    <div className="flex gap-3 px-2 py-1.5" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className="h-2.5 w-4 shrink-0 rounded-sm bg-[var(--bg)]" />
      ))}
    </div>
  );
  return (
    <div className="-mx-6 overflow-x-auto bg-black py-1 [scrollbar-width:none]">
      <div className="w-max">
        {holes}
        <div className="flex gap-3 px-3">
          {photos.map((p, i) => (
            <Tile key={i} photo={p} onOpen={() => onOpen(i)} className="aspect-[3/4] w-44 shrink-0 sm:w-52" />
          ))}
        </div>
        {holes}
      </div>
    </div>
  );
}

const TILT = ["-rotate-3", "rotate-2", "-rotate-1", "rotate-3", "-rotate-2", "rotate-1"];

function Polaroids({ photos, onOpen, captionFont }: GridProps & { captionFont: string }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
      {photos.map((p, i) => (
        <figure
          key={i}
          className={`${TILT[i % TILT.length]} relative bg-white p-2 pb-8 shadow-[0_8px_20px_rgba(0,0,0,0.15)] transition hover:z-10 hover:rotate-0 hover:scale-105`}
        >
          <span className="absolute -top-2 left-1/2 h-5 w-14 -translate-x-1/2 rotate-2 bg-[var(--accent)]/25" aria-hidden />
          <Tile photo={p} onOpen={() => onOpen(i)} className="pic-reveal block aspect-square w-full" />
          <figcaption className={`${captionFont} absolute inset-x-0 bottom-1.5 text-center text-lg text-stone-600`}>
            ♥
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;

const reduceQuery = () => window.matchMedia("(prefers-reduced-motion: reduce)");
const subscribeReduce = (cb: () => void) => {
  const q = reduceQuery();
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};

/**
 * Tự chuyển ảnh sau `seconds` giây. Không chạy khi: khách đang chạm/vuốt/rê chuột (nghỉ thêm 6 giây sau đó),
 * album ngoài màn hình, tab bị ẩn, hoặc máy bật giảm chuyển động.
 * Trả về `running` (để vẽ thanh tiến trình) và `hold()` gọi mỗi khi khách tương tác.
 */
function useAutoAdvance(root: RefObject<HTMLElement | null>, seconds: number, n: number, cur: number, next: () => void) {
  const [held, setHeld] = useState(false);
  const [inView, setInView] = useState(false);
  const reduce = useSyncExternalStore(subscribeReduce, () => reduceQuery().matches, () => false);
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let visible = false;
    const update = () => setInView(visible && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      clearTimeout(release.current);
    };
  }, [root]);

  const running = seconds > 0 && n > 1 && inView && !held && !reduce;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(next, seconds * 1000);
    return () => clearTimeout(id);
  }, [running, seconds, cur, next]);

  /** `ms`: nghỉ bao lâu rồi tự chạy lại; Infinity = tới khi gọi lại với số khác */
  const hold = useCallback((ms = 6000) => {
    clearTimeout(release.current);
    setHeld(true);
    if (Number.isFinite(ms)) release.current = setTimeout(() => setHeld(false), ms);
  }, []);

  return { running, hold };
}

/**
 * Vuốt ngang theo ngón tay (cả kéo chuột). Vuốt dọc vẫn cuộn trang bình thường (touch-action: pan-y).
 * `dx` = quãng kéo hiện tại (px); thả tay thì gọi `onRelease(dx, nhanh)`; chặn cú bấm ngay sau khi kéo.
 */
function useSwipe(onStart: () => void, onRelease: (dx: number, flick: boolean) => void) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number; t: number; axis: "x" | "y" | null } | null>(null);
  const dragged = useRef(false);

  const end = (e: ReactPointerEvent, cancel: boolean) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    if (s.axis === "x") {
      const d = e.clientX - s.x;
      const flick = Math.abs(d) / Math.max(1, performance.now() - s.t) > 0.5;
      if (!cancel) onRelease(d, flick);
    }
    setDragging(false);
    setDx(0);
  };

  return {
    dx,
    dragging,
    handlers: {
      style: { touchAction: "pan-y" } as const,
      onPointerDown: (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now(), axis: null };
        dragged.current = false;
        onStart();
      },
      onPointerMove: (e: ReactPointerEvent) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const ddx = e.clientX - s.x;
        const ddy = e.clientY - s.y;
        if (!s.axis) {
          if (Math.hypot(ddx, ddy) < 8) return;
          s.axis = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
          if (s.axis === "x") {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragged.current = true;
            setDragging(true);
          }
        }
        if (s.axis === "x") setDx(ddx);
      },
      onPointerUp: (e: ReactPointerEvent) => end(e, false),
      onPointerCancel: (e: ReactPointerEvent) => end(e, true),
      onClickCapture: (e: ReactMouseEvent) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.stopPropagation();
        e.preventDefault();
      },
    },
  };
}

/** Chấm chuyển ảnh; chấm đang chọn có thanh chạy hết trong `seconds` giây khi đang tự chuyển */
function Dots({ n, cur, onPick, running, seconds }: { n: number; cur: number; onPick: (i: number) => void; running: boolean; seconds: number }) {
  if (n > 12) {
    return (
      <p className="mt-3 text-center text-xs font-semibold tabular-nums tracking-widest text-[var(--accent)]">
        {cur + 1} / {n}
      </p>
    );
  }
  return (
    <div className="mt-3 flex justify-center gap-1.5">
      {Array.from({ length: n }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Ảnh ${i + 1}`}
          aria-current={i === cur ? "true" : undefined}
          onClick={() => onPick(i)}
          className={`relative h-1.5 overflow-hidden rounded-full transition-all ${i === cur ? "w-8 bg-[var(--accent)]/30" : "w-1.5 bg-[var(--accent)] opacity-40"}`}
        >
          {i === cur && (
            <span
              key={`${cur}-${running}`}
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
              style={running ? { animation: `album-fill ${seconds}s linear forwards` } : { width: "100%" }}
            />
          )}
        </button>
      ))}
    </div>
  );
}

/** Quãng kéo (px) tương ứng chuyển một ảnh trong carousel 3D */
const COVER_STEP = 150;

/**
 * Carousel 3D kiểu coverflow: ảnh giữa nổi lên, hai bên xoay nghiêng lùi ra sau.
 * Tự chuyển theo số giây chủ thiệp chọn; vuốt (ảnh chạy theo tay) hoặc bấm ảnh bên cạnh để chuyển; bấm ảnh giữa để phóng to.
 */
function Coverflow({ photos, onOpen, seconds }: GridProps & { seconds: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const n = photos.length;
  const go = useCallback((d: number) => setCur((c) => wrap(c + d, n)), [n]);
  const next = useCallback(() => go(1), [go]);
  const auto = useAutoAdvance(root, seconds, n, cur, next);
  const swipe = useSwipe(
    () => auto.hold(Infinity),
    (dx, flick) => {
      const steps = Math.round(Math.abs(dx) / COVER_STEP) || (Math.abs(dx) > 40 || flick ? 1 : 0);
      if (steps) go(dx < 0 ? steps : -steps);
      auto.hold();
    },
  );
  // Vị trí lẻ khi đang kéo: ảnh chạy theo ngón tay
  const pos = cur - swipe.dx / COVER_STEP;

  return (
    <div ref={root} className="-mx-6 select-none overflow-hidden py-4">
      <div
        className={`relative mx-auto h-[23rem] max-w-md [perspective:1100px] sm:h-[26rem] ${swipe.dragging ? "cursor-grabbing" : "cursor-grab"}`}
        {...swipe.handlers}
        onMouseEnter={() => auto.hold(Infinity)}
        onMouseLeave={() => auto.hold()}
      >
        {photos.map((p, i) => {
          // Khoảng cách vòng tròn ngắn nhất tới ảnh đang giữa: -2..2 hiển thị
          let off = i - pos;
          if (off > n / 2) off -= n;
          if (off < -n / 2) off += n;
          const abs = Math.abs(off);
          const visible = abs <= 2.5;
          return (
            <div
              key={i}
              className={`absolute left-1/2 top-1/2 h-[19rem] w-56 sm:h-[22rem] sm:w-64 ${swipe.dragging ? "" : "transition-[transform,opacity,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"}`}
              style={{
                transform: `translate(-50%, -50%) translateX(${off * 58}%) translateZ(${-abs * 140}px) rotateY(${-Math.max(-1.5, Math.min(1.5, off)) * 32}deg)`,
                zIndex: Math.round(10 - abs * 2),
                opacity: visible ? Math.max(0, 1 - abs * 0.25) : 0,
                filter: abs > 0.01 ? `brightness(${1 - Math.min(abs, 2.5) * 0.2})` : undefined,
                pointerEvents: visible ? "auto" : "none",
              }}
            >
              <Tile
                photo={p}
                onOpen={() => (Math.round(off) === 0 ? onOpen(i) : go(Math.round(off)))}
                className="block h-full w-full border-[6px] border-[var(--surface)] shadow-[0_18px_40px_rgba(0,0,0,0.35)]"
              />
            </div>
          );
        })}
      </div>
      <Dots
        n={n}
        cur={cur}
        running={auto.running}
        seconds={seconds}
        onPick={(i) => {
          setCur(i);
          auto.hold();
        }}
      />
    </div>
  );
}

/** Quãng kéo (px) để lật hết một tấm ảnh (khoảng bề ngang tấm ảnh) */
const FLIP_DRAG = 280;

/**
 * Lật ảnh: một tấm ảnh in hai mặt lật quanh trục dọc như lật tấm thiệp, phía sau là xấp ảnh kế tiếp.
 * Mặt sau luôn mang ảnh sắp tới; kéo tay thì tấm ảnh lật theo ngón tay, quá nửa thì lật hẳn.
 */
function FlipDeck({ photos, onOpen, seconds }: GridProps & { seconds: number }) {
  const root = useRef<HTMLDivElement>(null);
  const n = photos.length;
  const [cur, setCur] = useState(0);
  /** Góc lật cộng dồn (bội số 180); mặt đang hướng ra = (angle/180) chẵn ? mặt A : mặt B */
  const [angle, setAngle] = useState(0);
  const [faces, setFaces] = useState<[number, number]>([0, wrap(1, n)]);
  const shown = wrap(Math.round(angle / 180), 2);
  const hidden = 1 - shown;

  const go = useCallback(
    (d: number) => {
      if (!d) return;
      const target = wrap(cur + d, n);
      setFaces((f) => {
        const out: [number, number] = [f[0], f[1]];
        out[hidden] = target;
        return out;
      });
      setAngle((a) => a + Math.sign(d) * 180);
      setCur(target);
    },
    [cur, n, hidden],
  );
  const next = useCallback(() => go(1), [go]);
  const auto = useAutoAdvance(root, seconds, n, cur, next);
  const swipe = useSwipe(
    () => auto.hold(Infinity),
    (dx, flick) => {
      if (Math.abs(dx) > FLIP_DRAG * 0.3 || (flick && Math.abs(dx) > 20)) go(dx < 0 ? 1 : -1);
      auto.hold();
    },
  );

  // Đang kéo: lật theo tay; mặt sau đổi sang ảnh theo hướng kéo
  const dir = swipe.dx < 0 ? 1 : -1;
  const dragDeg = swipe.dragging ? Math.max(-180, Math.min(180, (-swipe.dx / FLIP_DRAG) * 180)) : 0;
  const faceIdx = [...faces] as [number, number];
  if (swipe.dragging && swipe.dx !== 0) faceIdx[hidden] = wrap(cur + dir, n);
  const tilt = Math.sin(((angle + dragDeg) * Math.PI) / 180);

  const face = (k: 0 | 1) => (
    <div
      className="absolute inset-0 bg-[var(--surface)] p-2 pb-9 shadow-[0_22px_45px_rgba(0,0,0,0.28)] [backface-visibility:hidden]"
      style={{ transform: k === 1 ? "rotateY(180deg)" : undefined }}
      aria-hidden={k !== shown}
    >
      <Tile photo={photos[faceIdx[k]]} onOpen={() => onOpen(cur)} className="block h-full w-full" eager />
      <span className="absolute inset-x-0 bottom-2.5 text-center text-xs font-semibold tabular-nums tracking-[0.3em] text-[var(--muted)]">
        {String(faceIdx[k] + 1).padStart(2, "0")}
      </span>
      {/* Bóng tối dần khi tấm ảnh nghiêng đi */}
      <span className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: Math.abs(tilt) * 0.35 }} />
    </div>
  );

  return (
    <div ref={root} className="select-none py-4">
      <div
        className={`relative mx-auto h-[23rem] w-[16.5rem] [perspective:1400px] sm:h-[26rem] sm:w-[19rem] ${swipe.dragging ? "cursor-grabbing" : "cursor-grab"}`}
        {...swipe.handlers}
        onMouseEnter={() => auto.hold(Infinity)}
        onMouseLeave={() => auto.hold()}
      >
        {/* Xấp ảnh phía sau */}
        {[2, 1].map((k) =>
          n > k ? (
            <div
              key={k}
              className="absolute inset-0 bg-[var(--surface)] p-2 pb-9 shadow-[0_10px_25px_rgba(0,0,0,0.18)]"
              style={{ transform: `rotate(${k === 1 ? 3.5 : -4}deg) translate(${k === 1 ? 10 : -12}px, ${k * 5}px)` }}
              aria-hidden
            >
              <Tile photo={photos[wrap(cur + k, n)]} onOpen={() => {}} className="pointer-events-none block h-full w-full opacity-90" />
            </div>
          ) : null,
        )}
        <div
          className={`absolute inset-0 [transform-style:preserve-3d] ${swipe.dragging ? "" : "transition-transform duration-[900ms] ease-[cubic-bezier(0.3,0.9,0.3,1)]"}`}
          style={{ transform: `rotateY(${angle + dragDeg}deg) translateZ(${Math.abs(tilt) * 40}px)` }}
        >
          {face(0)}
          {face(1)}
        </div>
      </div>
      <Dots
        n={n}
        cur={cur}
        running={auto.running}
        seconds={seconds}
        onPick={(i) => {
          go(i - cur);
          auto.hold();
        }}
      />
    </div>
  );
}

/** Bố cục báo chí: ảnh lớn xen ảnh nhỏ */
function Editorial({ photos, onOpen }: GridProps) {
  return (
    <div className="grid grid-cols-6 gap-2">
      {photos.map((p, i) => {
        const big = i % 5 === 0;
        return (
          <Tile
            key={i}
            photo={p}
            onOpen={() => onOpen(i)}
            className={`pic-reveal ${big ? "col-span-6 aspect-[16/10]" : i % 5 <= 2 ? "col-span-3 aspect-square" : "col-span-3 aspect-[4/5]"}`}
          />
        );
      })}
    </div>
  );
}

function Lightbox({
  photos,
  start,
  onClose,
}: {
  photos: NonNullable<GalleryPhoto>[];
  start: number;
  onClose: () => void;
}) {
  const tx = useInvText();
  const [i, setI] = useState(start);
  const touchX = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((n) => (n + d + photos.length) % photos.length), [photos.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  // Khóa cuộn trang nền khi xem ảnh
  useEffect(() => lockScroll(), []);

  // Gắn vào <body>: mục album có transform (hiệu ứng hiện khi cuộn) sẽ giữ `fixed` trong khung của nó
  return createPortal(
    <div
      role="dialog"
      aria-modal
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95"
      onClick={onClose}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <img
        key={i}
        src={photos[i].lg}
        alt=""
        className="max-h-[90vh] max-w-[94vw] animate-[reveal-in_0.35s_ease-out] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <p className="absolute top-4 left-1/2 -translate-x-1/2 text-sm text-white/80">
        {i + 1} / {photos.length}
      </p>
      <button type="button" aria-label={tx.close} className="absolute top-3 right-4 text-3xl text-white" onClick={onClose}>
        ×
      </button>
      {photos.length > 1 && (
        <>
          <button
            type="button"
            aria-label={tx.prevPhoto}
            className="absolute left-2 top-1/2 -translate-y-1/2 p-3 text-4xl text-white/80 hover:text-white"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={tx.nextPhoto}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-3 text-4xl text-white/80 hover:text-white"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
          >
            ›
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
