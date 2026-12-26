"use client";

/* eslint-disable @next/next/no-img-element -- ảnh bìa đã nén sẵn */
import { useId, type CSSProperties, type ReactNode } from "react";
import { FlowerPic } from "./Decor";
import type { Flower } from "./flowers";
import { Cover, Guest, Hint, LIGHT, initial, useOpening, type OpeningProps } from "./Opening";
import { Opening3D } from "./Opening3D";
import { is3D } from "./three/kinds";
import "./extras.css";
import { useInvText } from "./InvLang";

/** Màn 3D đã có bản dự phòng CSS riêng (xử lý ở switch bên dưới hoặc Opening.tsx) */
const LEGACY_3D: string[] = ["envelope", "heart", "gift", "curtain", "iris"];

/**
 * Các màn mở đầu bổ sung. Cùng khuôn với Opening.tsx: useOpening(leaveAt, doneAt) lo khóa cuộn,
 * phát OPEN_EVENT trong cú chạm (để phát nhạc) và gắn html[data-inv-open] khi màn bắt đầu rời đi.
 */
export function MoreOpening(props: OpeningProps) {
  // Các màn 3D mới (three/*): máy không có WebGL thì dùng lá thư gấp
  if (is3D(props.kind) && !LEGACY_3D.includes(props.kind))
    return <Opening3D {...props} kind={props.kind} fallback={<Letter {...props} kind="letter" />} />;
  switch (props.kind) {
    case "bloom":
      return <Bloom {...props} />;
    // Dựng 3D (WebGL); bản CSS chỉ làm dự phòng khi máy không có WebGL
    case "heart":
      return <Opening3D {...props} kind="heart" fallback={<Heart {...props} />} />;
    case "polaroid":
      return <PolaroidOpen {...props} />;
    case "gift":
      return <Opening3D {...props} kind="gift" fallback={<GiftOpen {...props} />} />;
    case "iris":
      return <Opening3D {...props} kind="iris" fallback={<Iris {...props} />} />;
    case "fan":
      return <Fan {...props} />;
    case "ticket":
      return <Ticket {...props} />;
    case "clouds":
      return <Clouds {...props} />;
    default:
      return <Letter {...props} />;
  }
}

const DEFAULT_FLOWERS: Flower[] = ["rose-pink", "peony-blush", "anemone-white", "fern"];

type Stage = ReturnType<typeof useOpening>["stage"];

/** Khung phủ toàn màn hình dùng chung */
function Screen({
  stage,
  className = "",
  leaving = "opacity-0",
  style,
  children,
}: {
  stage: Stage;
  className?: string;
  leaving?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      className={`op-fit fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 text-center transition duration-700 ${
        stage !== "closed" ? "is-open" : ""
      } ${stage === "leaving" ? leaving : ""} ${className}`}
      style={{ color: LIGHT, ...style }}
    >
      {children}
    </div>
  );
}

/** `dark`: tên nằm trên nền tối, "&" dùng màu nhấn pha sáng (màu nhấn gốc có thể chìm vào nền) */
function Names({
  nameFont,
  groomName,
  brideName,
  className = "",
  dark = false,
}: {
  nameFont: string;
  groomName: string;
  brideName: string;
  className?: string;
  dark?: boolean;
}) {
  return (
    <p className={`${nameFont} leading-tight ${dark ? "op-on-dark" : ""} ${className}`}>
      {groomName}
      <span className={`mx-2 text-[0.6em] ${dark ? "op-accent" : "text-[var(--accent)]"}`}>&amp;</span>
      {brideName}
    </p>
  );
}

/* ---------------- Hoa nở: vòng hoa thật bung ra bốn phía ---------------- */

const RING = [
  { x: -1, y: -1, r: -30, s: 1.15 },
  { x: 0, y: -1.25, r: 10, s: 0.8 },
  { x: 1, y: -1, r: 35, s: 1.1 },
  { x: 1.3, y: 0, r: 80, s: 0.85 },
  { x: 1, y: 1, r: 150, s: 1.15 },
  { x: 0, y: 1.25, r: 190, s: 0.8 },
  { x: -1, y: 1, r: 220, s: 1.1 },
  { x: -1.3, y: 0, r: 260, s: 0.85 },
];

function Bloom({ nameFont, headingFont, groomName, brideName, dateText, guestName, flowers }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(950, 1700);
  if (stage === "open") return null;
  const fl = flowers?.length ? flowers : DEFAULT_FLOWERS;
  return (
    <Screen stage={stage} className="bloom-stage bg-[var(--bg)] text-[var(--text)]" style={{ color: "var(--text)" }}>
      <div className="relative flex h-[22rem] w-[22rem] items-center justify-center sm:h-[26rem] sm:w-[26rem]">
        {RING.map((p, i) => (
          <FlowerPic
            key={i}
            name={fl[i % fl.length]}
            className="bloom-f absolute w-28 sm:w-32"
            style={{ "--x": p.x, "--y": p.y, "--r": `${p.r}deg`, "--s": p.s, animationDelay: `${i * 0.08}s` } as CSSProperties}
          />
        ))}
        <button
          type="button"
          onClick={open}
          aria-label={tx.openInvitation}
          className="bloom-core relative z-10 flex h-48 w-48 flex-col items-center justify-center rounded-full bg-[var(--surface)] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.35)] sm:h-56 sm:w-56"
        >
          <span className={`${headingFont} op-soft text-[10px] font-semibold uppercase tracking-[0.35em]`}>{tx.invitation}</span>
          <span className={`${nameFont} my-2 text-3xl leading-tight text-[var(--accent)]`}>
            {groomName}
            <br />
            <span className="text-xl">&amp;</span> {brideName}
          </span>
          <span className="op-soft text-[11px] font-semibold tracking-[0.3em]">{dateText}</span>
        </button>
      </div>
      {/* Nằm ngay dưới vòng hoa: quầng sáng tách chữ khỏi cánh hoa đè lên */}
      <div className="bloom-text op-on-light relative z-20">
        <p className="op-soft text-xs font-semibold uppercase tracking-[0.3em]">{tx.invited}</p>
        <p className={`${nameFont} mt-1 text-3xl text-[var(--accent)]`}>{guestName || tx.dearGuest}</p>
        <p className="op-soft pulse-text mt-6 text-[11px] font-semibold uppercase tracking-[0.3em]">{tx.tapFlower}</p>
      </div>
    </Screen>
  );
}

/* ---------------- Trái tim: đập nhẹ, chạm vào thì tim lớn dần phủ màn hình ---------------- */

const HEART_PATH = "M50 90C20 66 0 48 0 26 0 11 11 0 26 0c10 0 18 5 24 14C56 5 64 0 74 0c15 0 26 11 26 26 0 22-20 40-50 64z";

function Heart({ nameFont, headingFont, groomName, brideName, dateText, guestName, coverUrl }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1300, 2100);
  const gid = `hg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (stage === "open") return null;
  return (
    <Screen stage={stage} className="bg-[var(--env)]">
      <Cover url={coverUrl} opacity="opacity-15" />
      <button type="button" onClick={open} aria-label={tx.openInvitation} className="heart-wrap relative h-72 w-80">
        {[0, 1].map((i) => (
          <svg key={i} viewBox="0 0 100 92" className="heart-halo absolute inset-0 h-full w-full" style={{ animationDelay: `${i * 0.8}s` }} aria-hidden>
            <path d={HEART_PATH} />
          </svg>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="heart-spark" style={{ "--a": `${i * 30}deg`, transitionDelay: `${(i % 3) * 0.05}s` } as CSSProperties} aria-hidden>
            ♥
          </span>
        ))}
        <svg viewBox="-4 -4 108 100" className="heart-body absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={gid} x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0" style={{ stopColor: "color-mix(in oklab, var(--accent) 72%, white)" }} />
              <stop offset="0.55" style={{ stopColor: "var(--accent)" }} />
              <stop offset="1" style={{ stopColor: "color-mix(in oklab, var(--accent) 78%, black)" }} />
            </linearGradient>
          </defs>
          <path d={HEART_PATH} fill={`url(#${gid})`} />
          <path d={HEART_PATH} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" strokeDasharray="1.5 1.5" transform="translate(50 46) scale(0.88) translate(-50 -46)" />
          <ellipse cx="27" cy="20" rx="14" ry="8" fill="white" opacity="0.16" transform="rotate(-30 27 20)" />
        </svg>
        <span className="heart-text op-on-dark absolute inset-0 flex flex-col items-center justify-center pb-10 text-white">
          <span className={`${headingFont} text-[10px] font-semibold uppercase tracking-[0.35em]`}>Save the date</span>
          <span className={`${nameFont} mt-2 text-3xl leading-tight`}>
            {groomName}
            <br />
            &amp; {brideName}
          </span>
          <span className="mt-2 text-[11px] font-semibold tracking-[0.3em]">{dateText}</span>
        </span>
      </button>
      <Guest nameFont={nameFont} guestName={guestName} className="mt-8" />
      <Hint>{tx.tapHeart}</Hint>
    </Screen>
  );
}

/* ---------------- Ảnh polaroid: ảnh hiện dần như rửa phim ---------------- */

function PolaroidOpen({ nameFont, headingFont, groomName, brideName, dateText, guestName, coverUrl }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(2200, 2900);
  if (stage === "open") return null;
  return (
    <Screen stage={stage} className="polaroid-table" leaving="opacity-0">
      <p className={`${headingFont} op-on-dark mb-8 text-xs font-semibold uppercase tracking-[0.4em] text-white`}>{tx.oneMoment}</p>
      <button type="button" onClick={open} aria-label={tx.shakePhoto} className="pola-card relative w-64 bg-[#fbf8f1] p-3 pb-16 text-left shadow-2xl">
        <span className="pola-photo block aspect-square w-full overflow-hidden bg-[#2a2520]">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="block h-full w-full bg-[linear-gradient(160deg,color-mix(in_oklab,var(--accent)_60%,white),color-mix(in_oklab,var(--accent)_20%,#222))]" />
          )}
        </span>
        <span className={`${nameFont} absolute inset-x-0 bottom-4 text-center text-2xl text-[#3b3027]`}>
          {groomName} &amp; {brideName}
        </span>
      </button>
      <p className="op-on-dark mt-6 text-xs font-semibold tracking-[0.35em] text-white">{dateText}</p>
      <Guest nameFont={nameFont} guestName={guestName} className="mt-6" />
      {stage === "closed" && <Hint>{tx.tapShake}</Hint>}
    </Screen>
  );
}

/* ---------------- Hộp quà: nắp bật lên, tim bay ra ---------------- */

function GiftOpen({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2200);
  if (stage === "open") return null;
  return (
    <Screen stage={stage} className="bg-[var(--env)]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--accent)_25%,transparent),transparent_60%)]" aria-hidden />
      <p className={`${headingFont} op-on-dark text-xs font-semibold uppercase tracking-[0.4em]`}>{tx.giftForYou}</p>
      <Names nameFont={nameFont} groomName={groomName} brideName={brideName} className="mt-4 text-4xl text-white" dark />
      <p className="op-on-dark mt-2 text-xs font-semibold tracking-[0.35em]">{dateText}</p>
      <button type="button" onClick={open} aria-label={tx.openGift} className="gbox relative mt-12 h-44 w-48">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="gbox-heart" style={{ "--a": `${i * 45}deg`, animationDelay: `${i * 0.04}s` } as CSSProperties}>
            ♥
          </span>
        ))}
        <span className="gbox-body" />
        <span className="gbox-lid" />
        <span className="gbox-ribbon-v" />
        <span className="gbox-bow" />
      </button>
      <Guest nameFont={nameFont} guestName={guestName} className="mt-10" />
      <Hint>{tx.tapGift}</Hint>
    </Screen>
  );
}

/* ---------------- Ống kính: màn trập tròn mở rộng từ giữa ---------------- */

function Iris({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2200);
  if (stage === "open") return null;
  return (
    <div className={`iris-screen fixed inset-0 z-50 ${stage !== "closed" ? "is-open" : ""}`} style={{ color: LIGHT }}>
      <div className="iris-content op-fit flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="iris-lens relative flex h-56 w-56 items-center justify-center rounded-full">
          <span className="iris-ring absolute inset-0 rounded-full" aria-hidden />
          <span className={`${headingFont} op-on-dark text-6xl text-white`}>
            {initial(groomName)}
            <span className="op-accent text-3xl">&amp;</span>
            {initial(brideName)}
          </span>
        </div>
        <Names nameFont={nameFont} groomName={groomName} brideName={brideName} className="mt-10 text-4xl text-white" dark />
        <p className={`${headingFont} op-on-dark mt-3 text-xs font-semibold tracking-[0.4em]`}>{dateText}</p>
        <Guest nameFont={nameFont} guestName={guestName} className="mt-8" />
        <button
          type="button"
          onClick={open}
          className="mt-8 rounded-full border border-[var(--accent)] px-7 py-3 text-xs uppercase tracking-[0.35em] text-white transition hover:bg-[var(--accent)]"
        >
          {tx.openLens}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Quạt xòe: nan quạt gập lại rồi bay đi ---------------- */

function Fan({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2200);
  if (stage === "open") return null;
  const blades = 11;
  return (
    <Screen stage={stage} className="bg-[var(--env)]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.45))]" aria-hidden />
      <button type="button" onClick={open} aria-label={tx.foldFan} className="fan relative h-44 w-80">
        {Array.from({ length: blades }, (_, i) => (
          <span key={i} className="fan-blade" style={{ "--a": `${-75 + (150 / (blades - 1)) * i}deg` } as CSSProperties} />
        ))}
        <span className="fan-pin" />
        <span className={`fan-text ${headingFont} absolute inset-x-0 top-10 text-4xl text-[var(--env)]`}>囍</span>
      </button>
      <p className={`${headingFont} op-on-dark mt-10 text-xs font-semibold uppercase tracking-[0.4em]`}>{tx.ceremony}</p>
      <Names nameFont={nameFont} groomName={groomName} brideName={brideName} className="mt-3 text-4xl text-white" dark />
      <p className="op-on-dark mt-2 text-xs font-semibold tracking-[0.35em]">{dateText}</p>
      <Guest nameFont={nameFont} guestName={guestName} className="mt-8" />
      <Hint>{tx.tapFan}</Hint>
    </Screen>
  );
}

/* ---------------- Vé hành trình: xé cuống vé ---------------- */

function Ticket({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2200);
  if (stage === "open") return null;
  const short = (n: string) => n.trim().split(/\s+/).slice(-1)[0] ?? n;
  return (
    <Screen stage={stage} className="bg-[var(--env)]" leaving="-translate-y-full">
      <p className={`${headingFont} op-on-dark mb-8 text-xs font-semibold uppercase tracking-[0.35em]`}>{tx.boardingTitle}</p>
      <button type="button" onClick={open} aria-label={tx.tearTicket} className="ticket relative flex w-[21rem] text-left text-[var(--text)]">
        <span className="ticket-main flex-1 rounded-l-2xl bg-[var(--surface)] p-5">
          <span className="flex items-end justify-between">
            <span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.25em] op-soft">{tx.from}</span>
              <span className={`${headingFont} block text-3xl`}>{short(groomName)}</span>
            </span>
            <span className="pb-2 text-xl text-[var(--accent)]">✈</span>
            <span className="text-right">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.25em] op-soft">{tx.to}</span>
              <span className={`${headingFont} block text-3xl`}>{short(brideName)}</span>
            </span>
          </span>
          <span className="mt-4 grid grid-cols-[1.35fr_1fr_1fr] gap-2 border-t border-dashed border-[var(--muted)]/40 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] op-soft">
            <span>
              {tx.date}<b className="block text-[11px] text-[var(--text)]">{dateText.replaceAll(" ", "")}</b>
            </span>
            <span>
              {tx.gate}<b className="block text-[11px] text-[var(--text)]">{tx.gateValue}</b>
            </span>
            <span>
              {tx.seat}<b className="block text-[11px] text-[var(--text)]">{tx.seatValue}</b>
            </span>
          </span>
          <span className="mt-3 block text-[10px] font-semibold uppercase tracking-[0.2em] op-soft">
            {tx.passenger}: <b className={`${nameFont} text-base normal-case tracking-normal text-[var(--accent)]`}>{guestName || tx.dearGuest}</b>
          </span>
        </span>
        <span className="ticket-stub flex w-20 flex-col items-center justify-center rounded-r-2xl bg-[var(--accent)] text-white">
          <span className="ticket-barcode" />
          <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.25em] [writing-mode:vertical-rl]">{tx.tearToOpen}</span>
        </span>
      </button>
      <Hint>{tx.tapStub}</Hint>
    </Screen>
  );
}

/* ---------------- Mây bay: những đám mây tách sang hai bên ---------------- */

function Clouds({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1500, 2300);
  if (stage === "open") return null;
  return (
    <div className={`clouds-screen fixed inset-0 z-50 overflow-hidden ${stage !== "closed" ? "is-open" : ""} ${stage === "leaving" ? "opacity-0" : ""} transition-opacity duration-700`}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`cloud cloud-${i}`} aria-hidden />
      ))}
      <div className="clouds-content op-on-light op-fit relative z-10 flex h-full flex-col items-center justify-center px-6 text-center text-[var(--text)]">
        <p className={`${headingFont} op-soft text-xs font-semibold uppercase tracking-[0.4em]`}>{tx.aboveClouds}</p>
        <Names nameFont={nameFont} groomName={groomName} brideName={brideName} className="mt-5 text-5xl text-[var(--accent)]" />
        <p className={`${headingFont} mt-4 font-semibold tracking-[0.35em]`}>{dateText}</p>
        <div className="mt-8">
          <p className="op-soft text-xs font-semibold uppercase tracking-[0.3em]">{tx.invited}</p>
          <p className={`${nameFont} mt-1 text-3xl`}>{guestName || tx.dearGuest}</p>
        </div>
        <button
          type="button"
          onClick={open}
          className="op-plain mt-10 rounded-full bg-[var(--accent)] px-8 py-3 text-xs font-semibold uppercase tracking-[0.35em] text-white shadow-lg transition hover:scale-105"
        >
          {tx.flyIn}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Lá thư gấp ba: phá dấu sáp, mở hai nếp gấp ---------------- */

function Letter({ nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(1800, 2500);
  if (stage === "open") return null;
  return (
    <Screen stage={stage} className="bg-[var(--env)]" leaving="opacity-0 -translate-y-10">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.45))]" aria-hidden />
      <button type="button" onClick={open} aria-label={tx.openTheLetter} className="letter-stage relative h-[17rem] w-[19rem]">
        <span className="letter-mid">
          <span className="op-soft text-[10px] font-semibold uppercase tracking-[0.3em]">{tx.invited}</span>
          <span className={`${nameFont} text-2xl text-[var(--accent)]`}>{guestName || tx.dearGuest}</span>
          <span className="my-1 h-px w-12 bg-[var(--accent)]/50" />
          <Names nameFont={nameFont} groomName={groomName} brideName={brideName} className="text-2xl text-[var(--text)]" />
          <span className="op-soft text-[11px] font-semibold tracking-[0.3em]">{dateText}</span>
        </span>
        <span className="letter-flap letter-top" />
        {/* Nếp dưới nằm trên cùng khi thư còn gấp: mặt ngoài của lá thư */}
        <span className="letter-flap letter-bottom">
          <span className={`${headingFont} op-soft text-[10px] font-semibold uppercase tracking-[0.35em]`}>{tx.invitation}</span>
          <span className="op-soft text-[10px] font-semibold tracking-[0.2em]">
            {tx.to2} <b className={`${nameFont} text-sm normal-case tracking-normal text-[var(--accent)]`}>{guestName || tx.toGuest}</b>
          </span>
        </span>
        <span className={`letter-seal ${headingFont}`}>
          {initial(groomName)}
          {initial(brideName)}
        </span>
      </button>
      <Hint>{tx.tapWaxLetter}</Hint>
    </Screen>
  );
}
