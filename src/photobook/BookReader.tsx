"use client";

/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import { BookPage } from "./BookPage";
import { designOf } from "./designs";
import { facesOf, type Book, type PhotoMap } from "./model";

const RATIO = 1.4;
const TURN_MS = 950;
const AUTO_MS = 4200;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Số giả ngẫu nhiên cố định theo thứ tự, để render thuần */
const rnd = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;

/**
 * Cuốn sách người nhận mở: gói ruy băng, chạm để cởi rồi lật từng trang.
 * Cả cuốn là một hàm của một con số `pos`; kéo tay, nút bấm và tự lật đều chỉ đổi `pos` rồi gọi `paint`:
 *  - Màn rộng (hai trang mở): pos = số tờ đã lật, 0..L.
 *  - Điện thoại (từng trang): pos = mặt giấy đang xem, 0..2L-1. Mặt chẵn → lẻ là lật tờ, lẻ → chẵn là lia sang trang bên phải.
 */
export function BookReader({ book, photos, track, preview = false }: { book: Book; photos: PhotoMap; track?: { title: string; src: string } | null; preview?: boolean }) {
  const tr = useTr();
  const { design, color } = designOf(book.designId);
  const faces = useMemo(() => facesOf(book.pages.length), [book.pages.length]);
  const leaves = faces.length / 2;

  const root = useRef<HTMLDivElement>(null);
  const bookEl = useRef<HTMLDivElement>(null);
  const leafEls = useRef<(HTMLDivElement | null)[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  const pos = useRef(0);
  const goal = useRef(0);
  const raf = useRef(0);
  const [size, setSize] = useState<{ w: number; spread: boolean } | null>(null);
  /** Mặt giấy đang xem (đích của lần lật gần nhất) và khoảng tờ giấy cần vẽ nội dung */
  const [face, setFace] = useState(0);
  const [near, setNear] = useState<[number, number]>([0, 2]);
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [auto, setAuto] = useState(false);
  const [playing, setPlaying] = useState(false);
  const spread = size?.spread ?? false;
  const w = size?.w ?? 300;
  const max = spread ? leaves : faces.length - 1;

  const paint = useCallback(() => {
    const p = pos.current;
    leafEls.current.forEach((el, i) => {
      if (!el) return;
      const t = clamp(spread ? p - i : p - 2 * i, 0, 1);
      // Tờ chưa lật xếp chồng bên phải, tờ đã lật xếp chồng bên trái
      const z = ((leaves - i) * (1 - t) + (i + 1) * t) * 0.7;
      el.style.transform = `translateZ(${z}px) rotateY(${-180 * t}deg)`;
      el.style.setProperty("--turn", String(Math.sin(Math.PI * t)));
    });
    // Đưa trang đang xem vào giữa màn hình. Sách đóng thì bìa nằm giữa.
    let shift: number;
    if (spread) shift = p < 1 ? -(1 - p) / 2 : p > leaves - 1 ? (p - leaves + 1) / 2 : 0;
    else {
      const f = p % 2;
      shift = (f <= 1 ? f : 2 - f) - 0.5;
    }
    if (bookEl.current) bookEl.current.style.transform = `translateX(${shift * w}px)`;
  }, [leaves, spread, w]);

  /** Mặt giấy ứng với một vị trí */
  const faceAt = useCallback((p: number) => (spread ? Math.min(2 * p, faces.length - 1) : p), [faces.length, spread]);

  const to = useCallback(
    (target: number, ms = TURN_MS) => {
      const end = clamp(target, 0, max);
      const from = pos.current;
      goal.current = end;
      const leaf = (p: number) => (spread ? p : p / 2);
      setNear([Math.floor(Math.min(leaf(from), leaf(end))) - 2, Math.ceil(Math.max(leaf(from), leaf(end))) + 2]);
      setFace(faceAt(end));
      cancelAnimationFrame(raf.current);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pos.current = end;
        paint();
        return;
      }
      const dist = Math.abs(end - from);
      const time = dist > 2 ? 1500 : Math.max(260, ms * Math.min(1, dist));
      let t0 = 0;
      const step = (now: number) => {
        t0 ||= now;
        const k = Math.min(1, (now - t0) / time);
        pos.current = from + (end - from) * ease(k);
        paint();
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [faceAt, max, paint, spread],
  );

  // Cỡ sách theo khung chứa: đủ rộng thì mở hai trang, điện thoại dọc thì từng trang một
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      const h = Math.max(200, height - 76 - 28);
      const two = width > height * 1.02 && width > 620;
      setSize({ w: Math.floor(Math.min(h / RATIO, two ? (width - 40) / 2 : width - 28)), spread: two });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Xoay máy hay đổi cỡ cửa sổ: giữ nguyên trang đang xem
  const seen = useRef(face);
  useEffect(() => {
    seen.current = face;
  }, [face]);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    pos.current = goal.current = clamp(spread ? Math.ceil(seen.current / 2) : seen.current, 0, max);
    paint();
  }, [spread, max, paint]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const next = useCallback(() => to(goal.current + 1), [to]);
  const prev = () => to(goal.current - 1);

  const unwrap = () => {
    if (open) return;
    setOpen(true);
    setBurst(true);
    // Trình duyệt chỉ cho phát nhạc ngay trong cú chạm
    audio.current?.play().then(() => setPlaying(true), () => {});
    // Điện thoại đi thẳng tới trang tên, không dừng ở tờ lót
    setTimeout(() => to(spread ? 1 : 2, 1500), 620);
    setTimeout(() => setBurst(false), 3400);
  };

  const last = face >= faces.length - 1;
  const running = auto && open && !last && !dragging;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(next, AUTO_MS);
    return () => clearTimeout(id);
  }, [running, face, next]);

  /* Kéo để lật: tờ giấy đi theo ngón tay, thả quá một phần tư thì lật hẳn */
  const drag = useRef<{ x: number; base: number; at: number; moved: boolean } | null>(null);
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, base: goal.current, at: e.timeStamp, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !open) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 8) return;
      d.moved = true;
      setDragging(true);
      bookEl.current?.setPointerCapture(e.pointerId);
      cancelAnimationFrame(raf.current);
    }
    pos.current = clamp(d.base + clamp(-dx / (w * (spread ? 1.6 : 1.05)), -1, 1), 0, max);
    paint();
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) {
      setDragging(false);
      const dx = e.clientX - d.x;
      const quick = Math.abs(dx) > 30 && e.timeStamp - d.at < 260;
      to(d.base + (quick || Math.abs(pos.current - d.base) > 0.25 ? -Math.sign(dx) : 0), 700);
      return;
    }
    if (e.type === "pointercancel") return;
    if (!open) return unwrap();
    // Chạm nửa trái là lùi, còn lại là lật tiếp
    const box = root.current!.getBoundingClientRect();
    if (goal.current > 0 && e.clientX < box.left + box.width * (spread ? 0.5 : 0.28)) prev();
    else next();
  };

  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") return open ? next() : unwrap();
    if (e.key === "ArrowLeft" && open) prev();
    if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      if (open) next();
      else unwrap();
    }
  };

  const toggleMusic = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) a.play().then(() => setPlaying(true), () => {});
    else {
      a.pause();
      setPlaying(false);
    }
  };

  const vars = { "--w": `${w}px`, "--cover": color.cover, "--paper": color.paper, "--desk": color.desk, "--rib": design.key === "magazine" || design.key === "film" || design.key === "music" ? color.accent : `color-mix(in oklab, ${color.on} 82%, ${color.accent})` } as CSSProperties;
  const bits = design.stickers.length ? design.stickers : null;
  const inner = faces.length - 4;

  return (
    <div ref={root} className="bk outline-none" style={vars} tabIndex={0} role="group" aria-roledescription={tr("Sách ảnh", "Photo book")} aria-label={open ? tr("Dùng phím mũi tên để lật trang", "Use the arrow keys to turn pages") : tr("Chạm để mở sách", "Tap to open the book")} onKeyDown={key}>
      {track && <audio ref={audio} src={track.src} loop preload="auto" />}
      <div className={`bk-stage ${size ? "is-ready" : ""}`}>
        <div className={`bk-tilt ${open ? "" : "is-shut"}`}>
          <div ref={bookEl} className={`bk-book ${dragging ? "is-drag" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            {Array.from({ length: leaves }, (_, i) => {
              const board = i === 0 || i === leaves - 1;
              const show = i >= near[0] && i <= near[1];
              const side = (f: number) => (
                <div className={`bk-face ${f % 2 ? "is-left" : ""} ${f === 0 || f === faces.length - 1 ? "is-out" : ""}`} aria-hidden={spread ? Math.ceil(face / 2) !== Math.ceil(f / 2) : face !== f}>
                  {show && <BookPage book={book} photos={photos} face={faces[f]} />}
                  <span className="bk-shade" />
                </div>
              );
              return (
                <div key={i} ref={(el) => void (leafEls.current[i] = el)} className={`bk-leaf ${board ? "is-board" : ""}`}>
                  {side(2 * i)}
                  {side(2 * i + 1)}
                </div>
              );
            })}
            {face <= 2 && (
              <div className={`bk-wrap ${open ? "is-off" : ""}`} aria-hidden={open}>
                <span className="bk-rib bk-rib-v" />
                <span className="bk-rib bk-rib-h" />
                <Bow />
                {book.nameB && <span className="bk-tag">Gửi {book.nameB}</span>}
              </div>
            )}
          </div>
        </div>
      </div>
      {burst && (
        <div className="bk-burst" aria-hidden>
          {Array.from({ length: 22 }, (_, n) => {
            const a = rnd(n) * Math.PI * 2;
            const far = 130 + rnd(n + 40) * 260;
            const style = { "--x": `${Math.cos(a) * far}px`, "--y": `${Math.sin(a) * far - 60}px`, "--r": `${rnd(n + 9) * 300 - 150}deg`, "--s": `${22 + rnd(n + 5) * 26}px`, "--t": `${1.7 + rnd(n + 3)}s`, "--dl": `${rnd(n + 7) * 0.35}s` } as CSSProperties;
            return bits ? <img key={n} src={bits[n % bits.length]} alt="" style={style} /> : <Petal key={n} style={style} />;
          })}
        </div>
      )}
      {!open && size && (
        <p className="bk-hint"><span><T vi="Chạm để mở sách" en="Tap to open the book" /></span></p>
      )}
      {open && (
        <div className="bk-bar">
          {last ? (
            <>
              <button type="button" className="!w-auto !px-5 !text-sm font-semibold" onClick={() => to(spread ? 1 : 2)}><T vi="Xem lại" en="Read again" /></button>
              {!preview && (
                <Link href="/photobook" className="whitespace-nowrap rounded-full bg-[#3b2a22] px-5 py-3 text-sm font-semibold text-white">
                  <T vi="Làm sách của hai bạn" en="Make your own" />
                </Link>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={prev} disabled={face === 0} aria-label={tr("Trang trước", "Previous page")}>‹</button>
              <span className="bk-count" aria-live="polite">{face < 2 ? <T vi="Bìa" en="Cover" /> : `${Math.min(face - 1, inner)} / ${inner}`}</span>
              <button type="button" onClick={next} aria-label={tr("Trang sau", "Next page")}>›</button>
              <button type="button" onClick={() => setAuto((v) => !v)} aria-pressed={auto} aria-label={tr("Tự lật trang", "Turn pages automatically")}><span className="text-sm">{auto ? "❚❚" : "▶"}</span></button>
            </>
          )}
          {track && (
            <button type="button" onClick={toggleMusic} aria-pressed={playing} aria-label={playing ? tr("Tắt nhạc", "Mute") : tr("Bật nhạc", "Play music")} title={track.title}><Icon name="music" /></button>
          )}
        </div>
      )}
    </div>
  );
}

const Petal = ({ style }: { style: CSSProperties }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" style={style}><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.600 4.500c2.100 0 3.900 1.200 5.400 3 1.500-1.800 3.300-3 5.400-3 3.600 0 5.700 3.700 4.200 7.200C19.500 16.400 12 21 12 21z" /></svg>
);

const Bow = () => (
  <svg viewBox="0 0 120 84" className="bk-bow" aria-hidden>
    <g fill="currentColor" stroke="rgb(0 0 0 / 0.16)" strokeWidth="1">
      <path d="M56 42 34 80l11-3 7 6 14-38zM64 42l22 38-11-3-7 6-14-38z" />
      <path d="M58 38C40 12 14 2 7 12c-6 9-2 34 6 42 8 7 32-2 45-14z" />
      <path d="M62 38c18-26 44-36 51-26 6 9 2 34-6 42-8 7-32-2-45-14z" />
      <rect x="49" y="27" width="22" height="24" rx="7" />
    </g>
    <g fill="none" stroke="rgb(0 0 0 / 0.2)" strokeWidth="2" strokeLinecap="round">
      <path d="M48 36C36 27 24 23 16 25M48 42c-12 1-22 4-28 8M72 36c12-9 24-13 32-11M72 42c12 1 22 4 28 8" />
    </g>
    <path d="M53 31c4-2 10-2 14 0" stroke="rgb(255 255 255 / 0.45)" strokeWidth="2.500" fill="none" strokeLinecap="round" />
  </svg>
);
