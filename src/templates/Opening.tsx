"use client";

import { HyThu } from "./HyThu";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CraftColors } from "./craft-paint";
import { CraftFallback } from "./CraftOpening";
import type { Flower } from "./flowers";
import type { SealDesign, SealFinish } from "./Europe";
import type { Opening as OpeningKind } from "./index";
import { isScene } from "./shot-kinds";
import { ShotOpening } from "./ShotOpening";
import { MoreOpening } from "./OpeningsMore";
import { EuropeOpening } from "./OpeningsEurope";
import { Gatefold } from "./OpeningsStory";
import { Opening3D } from "./Opening3D";
import { OPEN_EVENT } from "./MusicPlayer";
import { useInvText } from "./InvLang";

export type OpeningProps = {
  kind: OpeningKind;
  nameFont: string;
  headingFont: string;
  groomName: string;
  brideName: string;
  dateText: string;
  guestName?: string;
  /** Ảnh bìa (nếu có) làm nền mờ */
  coverUrl?: string;
  /** Ảnh cưới của cặp đôi (màn 3D "photos" in thành ảnh rửa) */
  photoUrls?: string[];
  /** Hoa thật của mẫu (nếu có) để trang trí màn mở đầu */
  flowers?: Flower[];
  /** Con dấu sáp (màn seal/vellum) */
  sealDesign?: SealDesign;
  sealFinish?: SealFinish;
  /** Hoa văn dập nổi của phong bì cách tân (màn emboss) */
  emboss?: "baroque" | "lace";
  /** Màn "Nghề Việt" (theu, kham, moc) */
  craft?: CraftColors;
  motifSalt?: string;
  /** Biến thể của các màn trong shot-kinds.ts */
  variant?: readonly [number, number, number, number];
};

type Stage = "closed" | "opening" | "leaving" | "open";

/**
 * Màn mở đầu phủ lên thiệp. Khách chạm để mở: phát OPEN_EVENT ngay trong cú chạm (để trình duyệt
 * cho phát nhạc), chạy animation mở, rồi gắn html[data-inv-open] để animation của thiệp (.await-open)
 * bắt đầu chạy. Nội dung thiệp vẫn render sẵn bên dưới (tốt cho SEO).
 */
export function Opening(props: OpeningProps) {
  switch (props.kind) {
    case "hy-thu":
      return <VermilionOpening {...props} />;
    // Dựng 3D (WebGL); bản CSS cũ chỉ còn làm dự phòng khi máy không có WebGL
    case "curtain":
      return <Opening3D {...props} kind="curtain" fallback={<Curtain {...props} />} />;
    case "book":
      return <Book {...props} />;
    case "film":
      return <Film {...props} />;
    case "doors":
      return <Opening3D {...props} kind="doors" fallback={<Doors {...props} />} />;
    case "envelope":
      return <Opening3D {...props} kind="envelope" fallback={<Envelope {...props} />} />;
    // Phong cách châu Âu: OpeningsEurope.tsx
    case "seal":
    case "vellum":
      return <EuropeOpening {...props} />;
    // Nghề Việt (three/craft.ts): hoa văn riêng sinh từ tên hai bạn
    case "theu":
    case "kham":
    case "moc":
      return <Opening3D {...props} kind={props.kind} fallback={<CraftFallback {...props} kind={props.kind} />} />;
    // Ảnh cưới của chính hai bạn (shot-gl.ts, shot.css)
    case "laynet":
    case "nang":
    case "khe":
    case "voan":
      return <ShotOpening {...props} kind={props.kind} />;
    case "gatefold":
      return <Gatefold {...props} />;
    // Các màn mở đầu bổ sung: OpeningsMore.tsx
    default:
      if (isScene(props.kind)) return <ShotOpening {...props} kind={props.kind} />;
      return <MoreOpening {...props} />;
  }
}

/** Trạng thái chung: khóa cuộn trang khi chưa mở; `leaveAt`: lúc màn bắt đầu rời đi, `doneAt`: lúc gỡ hẳn */
export function useOpening(leaveAt: number, doneAt: number, respectReducedMotion = false) {
  const [stage, setStage] = useState<Stage>("closed");

  useEffect(() => {
    if (stage === "open") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [stage]);

  // Rời trang thiệp (điều hướng phía client) thì bỏ cờ đã mở
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    delete document.documentElement.dataset.invOpen;
  }, []);

  const start = () => {
    window.dispatchEvent(new Event(OPEN_EVENT));
    setStage("opening");
  };
  /** Rời màn mở: gắn data-inv-open, sau (doneAt - leaveAt) thì gỡ hẳn */
  const leave = () => {
    document.documentElement.dataset.invOpen = "";
    setStage("leaving");
    timer.current = window.setTimeout(() => setStage("open"), doneAt - leaveAt);
  };
  const open = () => {
    if (stage !== "closed") return;
    start();
    if (respectReducedMotion && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.documentElement.dataset.invOpen = "";
      setStage("open");
      return;
    }
    timer.current = window.setTimeout(leave, leaveAt);
  };
  /** Mở nhưng tự gọi `leave` khi xong (màn có độ dài không cố định, như video mở phong bì) */
  const begin = () => {
    if (stage !== "closed") return;
    start();
  };

  /** Đóng thiệp lại (PhotoOpening): về màn phong bì đóng, khóa cuộn lại, bỏ cờ đã mở */
  const reset = () => {
    window.clearTimeout(timer.current);
    delete document.documentElement.dataset.invOpen;
    setStage("closed");
  };

  return { stage, open, begin, leave, reset };
}

/** Trang xem trước trong form: không có màn mở đầu, coi như thiệp đã mở để animation phần đầu chạy luôn */
export function AlreadyOpen() {
  useEffect(() => {
    document.documentElement.dataset.invOpen = "";
    return () => void delete document.documentElement.dataset.invOpen;
  }, []);
  return null;
}

export function initial(name: string) {
  const word = name.trim().split(/\s+/).pop() ?? "";
  return [...word][0]?.toUpperCase() ?? "";
}

export const LIGHT = "color-mix(in oklab, var(--accent) 45%, white)";

export function Guest({ nameFont, guestName, className = "" }: { nameFont: string; guestName?: string; className?: string }) {
  const tx = useInvText();
  return (
    <div className={`op-on-dark ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.3em]">{tx.invited}</p>
      <p className={`${nameFont} mt-2 text-3xl text-white`}>{guestName || tx.dearGuest}</p>
    </div>
  );
}

export function Cover({ url, opacity = "opacity-20" }: { url?: string; opacity?: string }) {
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- ảnh đã được nén sẵn ở server
  return <img src={url} alt="" className={`absolute inset-0 h-full w-full scale-110 object-cover blur-sm ${opacity}`} />;
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="op-on-dark pulse-text mt-8 text-[11px] font-semibold uppercase tracking-[0.3em]">{children}</p>;
}

function VermilionOpening({ nameFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1550, 2200, true);
  if (stage === "open") return null;
  return (
    <button type="button" className="hy-trigger" data-stage={stage} onClick={open}>
      <HyThu font={nameFont} groom={groomName} bride={brideName} date={dateText}
        initials={initial(groomName) + initial(brideName)} title={tx.invitation}
        salutation={tx.invited} guest={guestName || tx.dearGuest} hint={tx.tapToOpenLetter} />
    </button>
  );
}

/* ---------------- Phong bì (bản dự phòng khi máy không có WebGL) ---------------- */

function Envelope({ nameFont, headingFont, groomName, brideName, dateText, guestName, coverUrl }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2300);
  if (stage === "open") return null;
  const g = initial(groomName);
  const b = initial(brideName);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[var(--env)] transition duration-700 ease-in-out ${
        stage === "leaving" ? "-translate-y-full opacity-60" : ""
      }`}
      style={{ color: LIGHT }}
    >
      <Cover url={coverUrl} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.45))]" aria-hidden />
      <Frame />

      <div className="op-fit relative z-10 w-full max-w-md px-6 text-center">
        <p className={`${headingFont} op-on-dark text-xs font-semibold uppercase tracking-[0.4em]`}>{tx.invitation}</p>
        <Sparkle />

        <div className="env-stage relative flex justify-center py-4">
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-80 -translate-x-1/2 -translate-y-1/2 blur-2xl"
            style={{ background: "radial-gradient(ellipse, color-mix(in oklab, var(--accent) 30%, transparent), transparent 70%)" }}
            aria-hidden
          />
          <button type="button" onClick={open} aria-label={tx.openInvitation} className={`env cursor-pointer ${stage !== "closed" ? "is-open" : ""}`}>
            <span className="env-back" />
            <span className="env-letter">
              <span className="env-letter-inner">
                <span className="text-[8px] uppercase tracking-[0.3em] text-[color-mix(in_oklab,var(--accent)_75%,black)]">
                  Save the date
                </span>
                <span className={`${headingFont} text-4xl leading-none`}>
                  {g}
                  <em className="mx-1 text-3xl text-[var(--accent)]">&amp;</em>
                  {b}
                </span>
                <span className={`${nameFont} text-base italic opacity-80`}>
                  {groomName} &amp; {brideName}
                </span>
                <span className="text-[9px] tracking-[0.3em] text-[color-mix(in_oklab,var(--accent)_75%,black)]">{dateText}</span>
              </span>
            </span>
            <span className="env-front" />
            <span className="env-flap" />
            <span className="env-seal">
              <span className={`${headingFont} relative z-10 text-sm font-semibold tracking-wide text-[color-mix(in_oklab,var(--accent)_25%,black)]`}>
                {g}&amp;{b}
              </span>
            </span>
          </button>
        </div>

        <Guest nameFont={nameFont} guestName={guestName} className="mt-12 min-h-16" />
        <Hint>{tx.tapSeal}</Hint>
      </div>
    </div>
  );
}

export function Frame() {
  return (
    <div
      className="pointer-events-none absolute inset-3 border sm:inset-5"
      style={{ borderColor: "color-mix(in oklab, var(--accent) 45%, transparent)" }}
      aria-hidden
    >
      <div className="absolute inset-1.5 border" style={{ borderColor: "color-mix(in oklab, var(--accent) 18%, transparent)" }} />
    </div>
  );
}

export function Sparkle() {
  return (
    <div className="mx-auto mb-10 mt-3 flex items-center justify-center gap-3 text-xs text-[var(--accent)]" aria-hidden>
      <span className="h-px w-12 bg-gradient-to-r from-transparent to-current" />✦
      <span className="h-px w-12 bg-gradient-to-l from-transparent to-current" />
    </div>
  );
}

/* ---------------- Kéo rèm sân khấu ---------------- */

function Curtain({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2300);
  if (stage === "open") return null;

  return (
    <div
      className={`curtain-stage fixed inset-0 z-50 overflow-hidden transition-opacity duration-700 ${stage !== "closed" ? "is-open" : ""} ${
        stage === "leaving" ? "opacity-0" : ""
      }`}
      style={{ color: LIGHT }}
    >
      <div className="curtain curtain-l" aria-hidden />
      <div className="curtain curtain-r" aria-hidden />
      <div className="curtain-valance" aria-hidden />

      <div className="curtain-content op-on-dark op-fit relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <p className={`${headingFont} text-xs font-semibold uppercase tracking-[0.4em]`}>{tx.invitation}</p>
        <Sparkle />
        <h1 className={`${nameFont} text-[clamp(2.4rem,11vw,3rem)] leading-tight sm:text-6xl`}>
          <span className="shimmer op-shimmer-light block">{groomName}</span>
          <span className="my-1 block text-3xl text-white">&amp;</span>
          <span className="shimmer op-shimmer-light block">{brideName}</span>
        </h1>
        <p className={`${headingFont} mt-5 font-semibold tracking-[0.35em] text-white`}>{dateText}</p>
        <Guest nameFont={nameFont} guestName={guestName} className="mt-10" />
        <button
          type="button"
          onClick={open}
          className="mt-10 flex items-center gap-3 rounded-full border border-[var(--accent)] bg-black/20 px-6 py-3 text-sm uppercase tracking-[0.3em] text-white backdrop-blur transition hover:bg-[var(--accent)] hover:text-[var(--env)]"
        >
          <span className="tassel" aria-hidden />
          {tx.pullCurtain}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Lật bìa sách ---------------- */

function Book({ nameFont, headingFont, groomName, brideName, dateText, guestName, coverUrl }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2300);
  if (stage === "open") return null;

  return (
    <div
      className={`op-fit fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[var(--env)] px-6 transition duration-700 ${
        stage === "leaving" ? "scale-125 opacity-0" : ""
      }`}
      style={{ color: LIGHT }}
    >
      <Cover url={coverUrl} opacity="opacity-15" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.5))]" aria-hidden />

      <div className="book-stage relative">
        <button type="button" onClick={open} aria-label={tx.turnCover} className={`book ${stage !== "closed" ? "is-open" : ""}`}>
          {/* Trang trong */}
          <span className="book-page">
            <span className="text-[9px] uppercase tracking-[0.35em] text-[color-mix(in_oklab,var(--accent)_70%,black)]">
              {tx.invited}
            </span>
            <span className={`${nameFont} text-3xl`}>{guestName || tx.dearGuest}</span>
            <span className="my-2 h-px w-16 bg-[var(--accent)]" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em]">{tx.toWeddingOf}</span>
            <span className={`${headingFont} text-2xl leading-tight`}>
              {groomName}
              <br />
              <em className="text-[var(--accent)]">&amp;</em>
              <br />
              {brideName}
            </span>
            <span className="mt-2 text-[11px] font-semibold tracking-[0.3em]">{dateText}</span>
          </span>
          {/* Bìa: mặt trước + mặt sau */}
          <span className="book-cover">
            <span className="book-face book-front">
              <span className="book-frame" />
              <span className="text-[9px] uppercase tracking-[0.45em]">Wedding invitation</span>
              <span className={`${headingFont} shimmer op-shimmer-light my-4 text-6xl leading-none`}>
                {initial(groomName)}
                <em className="text-4xl">&amp;</em>
                {initial(brideName)}
              </span>
              <span className={`${nameFont} text-xl text-white/90`}>
                {groomName} &amp; {brideName}
              </span>
              <span className="mt-3 text-[10px] tracking-[0.35em]">{dateText}</span>
            </span>
            <span className="book-face book-back" />
          </span>
        </button>
      </div>
      <Hint>{tx.tapCover}</Hint>
    </div>
  );
}

/* ---------------- Máy chiếu phim ---------------- */

function Film({ nameFont, headingFont, groomName, brideName, dateText, guestName, coverUrl }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(2300, 3000);
  const [count, setCount] = useState(3);
  if (stage === "open") return null;

  const play = () => {
    if (stage !== "closed") return;
    open();
    setTimeout(() => setCount(2), 750);
    setTimeout(() => setCount(1), 1500);
  };

  return (
    <div
      className={`film-screen op-fit fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#0b0b0b] text-[#efe7d6] transition-opacity duration-700 ${
        stage === "leaving" ? "opacity-0" : ""
      }`}
    >
      <Cover url={coverUrl} opacity="opacity-25 grayscale" />
      <div className="film-grain" aria-hidden />
      <div className="film-scratch" aria-hidden />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.85))]" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-[8vh] bg-black" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-[8vh] bg-black" aria-hidden />

      {stage === "closed" ? (
        <div className="film-flicker op-on-dark relative z-10 px-6 text-center">
          <p className={`${headingFont} text-xs font-semibold uppercase tracking-[0.45em]`}>{tx.loveStory}</p>
          <h1 className={`${nameFont} mt-6 text-[clamp(2.4rem,11vw,3.75rem)] leading-[1.05] sm:text-7xl`}>
            <span className="block">{groomName}</span>
            <span className="op-accent my-1 block text-[0.6em] leading-none">&amp;</span>
            <span className="block">{brideName}</span>
          </h1>
          <p className={`${headingFont} op-accent mt-6 font-semibold tracking-[0.4em]`}>{dateText}</p>
          <Guest nameFont={nameFont} guestName={guestName} className="mt-10" />
          <button
            type="button"
            onClick={play}
            aria-label={tx.premiere}
            className="op-accent mx-auto mt-10 flex h-20 w-20 items-center justify-center rounded-full border-2 border-current text-3xl transition hover:scale-110 hover:bg-[var(--accent)] hover:text-black"
          >
            ▶
          </button>
          <Hint>{tx.tapPremiere}</Hint>
        </div>
      ) : (
        <div className="relative z-10 flex h-64 w-64 items-center justify-center" aria-live="polite">
          <span className="film-sweep absolute inset-0 rounded-full" aria-hidden />
          <span className="absolute inset-3 rounded-full border-2 border-[#efe7d6]/70" aria-hidden />
          <span className="absolute inset-8 rounded-full border border-[#efe7d6]/50" aria-hidden />
          <span className="absolute inset-y-0 left-1/2 w-px bg-[#efe7d6]/50" aria-hidden />
          <span className="absolute inset-x-0 top-1/2 h-px bg-[#efe7d6]/50" aria-hidden />
          <span key={count} className={`${headingFont} film-num relative text-8xl font-bold`}>
            {count}
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------------- Mở cổng (hai cánh cửa son) ---------------- */

function Doors({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2300);
  if (stage === "open") return null;

  return (
    <div
      className={`doors-stage fixed inset-0 z-50 overflow-hidden transition-opacity duration-700 ${stage !== "closed" ? "is-open" : ""} ${
        stage === "leaving" ? "opacity-0" : ""
      }`}
      style={{ color: LIGHT }}
    >
      {(["l", "r"] as const).map((side) => (
        <div key={side} className={`door door-${side}`} aria-hidden>
          <span className="door-panel top-[7%] h-[38%]" />
          <span className="door-panel bottom-[7%] h-[38%]" />
          <span className={`door-ring ${side === "l" ? "right-3" : "left-3"}`} />
        </div>
      ))}

      <div className="doors-content op-fit relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="rounded-full border-2 border-[var(--accent)] bg-[var(--env)] p-1.5 shadow-[0_0_40px_rgba(0,0,0,0.5)]">
          <div className="flex h-56 w-56 flex-col items-center justify-center rounded-full border border-[var(--accent)]/60 px-6">
            <p className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.35em]`}>{tx.invitation}</p>
            <p className={`${nameFont} shimmer op-shimmer-light my-2 text-3xl leading-tight`}>
              {groomName}
              <br />
              &amp; {brideName}
            </p>
            <p className="text-[11px] font-semibold tracking-[0.3em]">{dateText}</p>
          </div>
        </div>
        <Guest nameFont={nameFont} guestName={guestName} className="mt-8" />
        <button
          type="button"
          onClick={open}
          className="mt-8 rounded-full border border-[var(--accent)] bg-black/25 px-7 py-3 text-sm uppercase tracking-[0.3em] text-white backdrop-blur transition hover:bg-[var(--accent)] hover:text-[var(--env)]"
        >
          {tx.openGate}
        </button>
      </div>
    </div>
  );
}
