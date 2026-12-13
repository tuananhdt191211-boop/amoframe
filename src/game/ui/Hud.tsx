"use client";

import { useState } from "react";
import { levelProgress } from "../data/levels";
import type { VisitAction } from "../data/types";
import { fmt } from "./api";
import { btnCoral, btnPlain, darkPill } from "./cozy";
import { CoinIcon, GiftBoxIcon, QuizScrollIcon, StarIcon } from "./GameIcons";
import { BackIcon, BasketIcon, ChairIcon, CloseIcon, FitIcon, HandCoinIcon, HomeIcon, MinusIcon, MusicIcon, PenIcon, PeopleIcon, PlusIcon, PotIcon, ScrollListIcon, SpeakerIcon, StreetIcon } from "./icons";

/** Độ nổi tiếng 0–100 hiển thị thành điểm sao 0.0–5.0 */
export const rating = (popularity: number) => (Math.max(0, Math.min(100, popularity)) / 20).toFixed(1);

/** Khiên cấp quán: SVG nhiều lớp, số cấp ở giữa */
function LevelShield({ level }: { level: number }) {
  return (
    <span className="relative grid size-12 shrink-0 place-items-center drop-shadow-[0_2px_2px_rgba(63,46,33,.35)]" title="Cấp quán">
      <svg viewBox="0 0 48 52" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="gm-shield" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fb7185" />
            <stop offset="1" stopColor="#e11d48" />
          </linearGradient>
          <linearGradient id="gm-shield-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fef08a" />
            <stop offset="1" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <path d="M24 2 L44 9 V24 C44 37 35 45 24 50 C13 45 4 37 4 24 V9 Z" fill="url(#gm-shield-rim)" stroke="#3f2e21" strokeWidth="1.5" />
        <path d="M24 6.5 L40 12 V24 C40 34.5 33 41 24 45.3 C15 41 8 34.5 8 24 V12 Z" fill="url(#gm-shield)" />
        <path d="M10 13 L24 8 L38 13 V18 C30 15 18 15 10 20 Z" fill="#fff" opacity=".25" />
        <path d="M24 34 l1.8 3.6 4 .5 -2.9 2.7 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.7 4 -.5z" fill="#fde047" stroke="#92400e" strokeWidth=".8" />
      </svg>
      <span className="relative -mt-2.5 text-lg font-black text-white [text-shadow:0_1.5px_0_#9f1239]">{level}</span>
    </span>
  );
}

export function TopHud(props: {
  name: string;
  exp: number;
  coins: number;
  popularity: number;
  canClaimDaily: boolean;
  quizLeft: number;
  editable: boolean;
  busy: boolean;
  coinBump: number;
  onRename: (name: string) => void;
  onDaily: () => void;
  onQuiz: () => void;
  bgmMuted: boolean;
  sfxMuted: boolean;
  onToggleBgm: () => void;
  onToggleSfx: () => void;
  /** Số phần thưởng nhiệm vụ / thành tựu chờ nhận */
  questBadge: number;
  onQuests: () => void;
  /** Tiền công bạn bè trả khi nhân vật của mình làm ở quán họ */
  hireEarnings: number;
  onClaimHire: () => void;
}) {
  const p = levelProgress(props.exp);
  const pct = p.need ? Math.min(100, (p.into / p.need) * 100) : 100;
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(props.name);
  const r = rating(props.popularity);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] sm:px-4">
      <div className="pointer-events-auto flex min-w-0 items-center gap-1.5">
        <LevelShield level={p.level} />
        <span className="min-w-0 text-left">
          <span className="gm-wood block rounded-xl border-b-[3px] border-[#6b3a12] px-2.5 py-1 shadow-md ring-1 ring-[#3f2e21]/40">
            {editing ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (v.trim().length >= 2 && v.trim() !== props.name) props.onRename(v.trim());
                  setEditing(false);
                }}
              >
                <input
                  autoFocus
                  value={v}
                  maxLength={40}
                  onChange={(e) => setV(e.target.value)}
                  onBlur={() => setEditing(false)}
                  onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
                  aria-label="Tên quán"
                  className="w-36 rounded-lg border border-amber-300 bg-[#fffbf5] px-2 py-0.5 text-base font-black text-stone-800 outline-none focus:border-rose-400 sm:w-48 sm:text-sm"
                />
              </form>
            ) : (
              <button
                type="button"
                disabled={!props.editable || props.busy}
                onClick={() => {
                  setV(props.name);
                  setEditing(true);
                }}
                className="block max-w-[9.5rem] truncate text-left text-sm font-black text-amber-50 [text-shadow:0_1px_0_#5b2d0b] disabled:cursor-default sm:max-w-[14rem]"
                title={props.editable ? "Bấm để đổi tên quán" : undefined}
              >
                {props.name}
                {props.editable && <PenIcon className="ml-1 inline size-3 text-amber-200" />}
              </button>
            )}
          </span>
          <span data-exp-target className="relative mt-1 block h-3 w-32 overflow-hidden rounded-full border border-[#3f2e21]/50 bg-stone-900/60 sm:w-40">
            <span className="gm-exp-shine relative block h-full overflow-hidden rounded-full bg-gradient-to-b from-violet-300 to-violet-600 transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
            <span className="absolute inset-0 grid place-items-center text-[8.5px] font-black leading-none text-white [text-shadow:0_1px_1px_rgba(0,0,0,.6)]">{p.need ? `EXP ${fmt(p.into)}/${fmt(p.need)}` : "Cấp tối đa"}</span>
          </span>
        </span>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
        <span key={props.coinBump} data-coin-target className={`${darkPill} ${props.coinBump ? "gm-bump" : ""}`} aria-label={`${fmt(props.coins)} vàng`}>
          <CoinIcon className="-my-1 -ml-1.5 size-7" />
          {fmt(props.coins)}
        </span>
        <span className={darkPill} title={`Độ nổi tiếng ${props.popularity}/100`} aria-label={`${r} trên 5 sao`}>
          <StarIcon className="-my-1 -ml-1.5 size-7" />
          {r}
        </span>
        {props.quizLeft > 0 && (
          <button type="button" onClick={props.onQuiz} className="pointer-events-auto relative grid size-11 place-items-center rounded-full bg-stone-900/75 shadow-lg ring-1 ring-white/10 backdrop-blur-md transition active:scale-90" aria-label="Đố vui ẩm thực">
            <QuizScrollIcon className="size-8" />
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border-2 border-white bg-violet-600 text-[10px] font-black text-white">{props.quizLeft}</span>
          </button>
        )}
        {props.editable && (
          <button type="button" onClick={props.onQuests} className={roundBtn} aria-label="Nhiệm vụ và thành tựu" title="Nhiệm vụ và thành tựu">
            <ScrollListIcon className="size-6 text-amber-200" />
            {props.questBadge > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-black leading-4 text-white">{props.questBadge}</span>}
          </button>
        )}
        {props.editable && props.hireEarnings > 0 && (
          <button type="button" disabled={props.busy} onClick={props.onClaimHire} className={`${darkPill} pointer-events-auto ring-2 ring-emerald-300 transition active:scale-95`} title="Tiền công nhân viên làm thuê ở quán bạn bè">
            <HandCoinIcon className="size-5 text-emerald-300" />+{fmt(props.hireEarnings)}
          </button>
        )}
        {props.canClaimDaily && (
          <button type="button" onClick={props.onDaily} className="pointer-events-auto relative grid size-11 place-items-center rounded-full bg-stone-900/75 shadow-lg ring-2 ring-pink-300 backdrop-blur-md transition active:scale-90" aria-label="Hộp quà hằng ngày">
            <GiftBoxIcon className="gm-gift-shake size-8" />
            <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-rose-500" />
          </button>
        )}
        <span className="pointer-events-auto flex gap-1">
          <button type="button" onClick={props.onToggleBgm} className={smallBtn} aria-pressed={!props.bgmMuted} aria-label={props.bgmMuted ? "Bật nhạc nền" : "Tắt nhạc nền"} title={props.bgmMuted ? "Bật nhạc nền" : "Tắt nhạc nền"}>
            <MusicIcon className="size-4" off={props.bgmMuted} />
          </button>
          <button type="button" onClick={props.onToggleSfx} className={smallBtn} aria-pressed={!props.sfxMuted} aria-label={props.sfxMuted ? "Bật hiệu ứng âm thanh" : "Tắt hiệu ứng âm thanh"} title={props.sfxMuted ? "Bật hiệu ứng" : "Tắt hiệu ứng"}>
            <SpeakerIcon className="size-4" off={props.sfxMuted} />
          </button>
        </span>
      </div>
    </div>
  );
}

const roundBtn = "pointer-events-auto relative grid size-11 place-items-center rounded-full bg-stone-900/75 shadow-lg ring-1 ring-white/10 backdrop-blur-md transition active:scale-90";
const smallBtn = "grid size-8 place-items-center rounded-full bg-stone-900/70 text-amber-100 shadow-md ring-1 ring-white/10 backdrop-blur-md transition active:scale-90 aria-[pressed=false]:text-stone-400";

/** Dải hướng dẫn tân thủ: bước hiện tại, tiến độ, nút nhận quà khi xong */
export function TutorialBanner(props: { step: number; total: number; title: string; hint: string; ready: boolean; count?: string; coins: number; busy: boolean; onClaim: () => void; onSkip: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),0.5rem)+7.2rem)] sm:top-[calc(max(env(safe-area-inset-top),0.5rem)+4.2rem)] z-10 flex justify-center px-3">
      <div className={`gm-tut pointer-events-auto flex w-full max-w-md items-center gap-2.5 rounded-2xl border-2 bg-[#fffbf5]/95 px-3 py-2 shadow-[0_6px_16px_rgba(63,46,33,.25)] ${props.ready ? "border-emerald-300" : "border-[#fde68a]"}`}>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-sm font-black text-amber-950 ring-2 ring-white">{props.step + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-black uppercase tracking-wider text-amber-700">
            Hướng dẫn {props.step + 1}/{props.total}
            {props.count ? ` · ${props.count}` : ""}
          </span>
          <span className="block text-sm font-black leading-tight text-stone-800">{props.title}</span>
          <span className="block text-xs font-semibold leading-snug text-stone-500">{props.hint}</span>
        </span>
        {props.ready ? (
          <button type="button" disabled={props.busy} onClick={props.onClaim} className={`${btnGoSmall} gm-pulse`}>
            Nhận +{props.coins}
          </button>
        ) : (
          <button type="button" onClick={props.onSkip} className="shrink-0 rounded-full px-2 py-1 text-[11px] font-bold text-stone-400 underline-offset-2 hover:underline">
            Bỏ qua
          </button>
        )}
      </div>
    </div>
  );
}

const btnGoSmall =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-b-4 border-teal-700 bg-gradient-to-b from-emerald-400 to-teal-500 px-3 py-1.5 text-xs font-black text-white shadow-[0_2px_6px_rgba(13,148,136,.35)] transition-all active:translate-y-[3px] active:border-b-0 disabled:opacity-45";

const DOCK = [
  { id: "menu", label: "Thực đơn & Bếp", short: "Bếp & Menu", Icon: PotIcon, gem: "from-orange-300 to-rose-500" },
  { id: "pantry", label: "Kho nguyên liệu & Chợ đổi", short: "Kho & Chợ", Icon: BasketIcon, gem: "from-lime-300 to-emerald-500" },
  { id: "build", label: "Trang trí & Chủ đề", short: "Trang trí", Icon: ChairIcon, gem: "from-sky-300 to-indigo-500" },
  { id: "staff", label: "Nhân viên & Bạn bè", short: "Nhân viên", Icon: PeopleIcon, gem: "from-amber-200 to-amber-500" },
  { id: "social", label: "Hàng xóm & Bảng xếp hạng", short: "Ra phố", Icon: StreetIcon, gem: "from-pink-300 to-fuchsia-500" },
] as const;

export type DockId = (typeof DOCK)[number]["id"];

export function Dock({ active, onPick, badge }: { active: string | null; onPick: (id: DockId) => void; badge: Partial<Record<DockId, boolean>> }) {
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
      <div className="gm-wood flex w-full max-w-lg justify-between gap-0.5 rounded-[1.6rem] border-b-[5px] border-[#6b3a12] p-1.5 pt-2 shadow-[0_8px_20px_rgba(63,46,33,.35)] ring-1 ring-[#3f2e21]/50">
        {DOCK.map(({ id, label, short, Icon, gem }) => {
          const on = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onPick(id)}
              className={`group relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-0.5 pb-0.5 transition-all duration-200 ${on ? "-translate-y-2" : "active:translate-y-0.5"}`}
              aria-label={label}
              aria-pressed={on}
              title={label}
            >
              <span
                className={`grid size-11 place-items-center rounded-full border-b-[3px] bg-gradient-to-b ${gem} text-white shadow-md ring-2 transition-all sm:size-12 ${
                  on ? "border-black/30 shadow-[0_6px_12px_rgba(0,0,0,.35)] ring-[#fffbf5]" : "border-black/25 ring-[#3f2e21]/30"
                }`}
              >
                <Icon className="size-6 drop-shadow-[0_1px_0_rgba(0,0,0,.3)] sm:size-7" />
              </span>
              <span className={`whitespace-nowrap rounded-full px-1.5 text-[10px] font-black leading-4 sm:text-[11px] ${on ? "bg-[#fffbf5] text-amber-900" : "text-amber-50 [text-shadow:0_1px_0_#5b2d0b]"}`}>{short}</span>
              {badge[id] && <span className="absolute right-[18%] top-0 size-3 rounded-full border-2 border-white bg-rose-500" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function GemHudBadge({ gems, onTopUp }: { gems: number; onTopUp: () => void }) {
  return (
    <button
      type="button"
      onClick={onTopUp}
      className="absolute right-2 top-[4.35rem] z-20 flex items-center gap-1.5 rounded-full border-b-[3px] border-sky-700 bg-gradient-to-b from-sky-100 to-sky-200 px-2.5 py-1 text-xs font-black text-sky-950 shadow-md ring-2 ring-white/90 transition-all active:translate-y-[2px] active:border-b-0 sm:right-4 sm:top-[4.75rem]"
      title="Kim Cương (Ngoại tệ cao cấp)"
    >
      <span aria-hidden>💎</span>
      <span className="tabular-nums">{gems.toLocaleString("vi-VN")}</span>
      <span className="grid size-4 place-items-center rounded-full bg-sky-600 text-[11px] leading-none text-white">+</span>
    </button>
  );
}

export function MapControlsRail(props: {
  onIn: () => void;
  onOut: () => void;
  onFit: () => void;
  hasFloor2: boolean;
  floorView: "1" | "2" | "both";
  onFloorView: (v: "1" | "2" | "both") => void;
  dayNight: "auto" | "day" | "night";
  onDayNight: (v: "auto" | "day" | "night") => void;
}) {
  const btn =
    "grid size-8 place-items-center rounded-full border-b-2 border-[#d9c3a8] bg-[#fffbf5] text-xs font-black text-amber-900 shadow-sm ring-1 ring-[#e7d5c0] transition-all active:translate-y-[1px] active:border-b-0 sm:size-9";
  const pill = (on: boolean) =>
    `grid size-8 place-items-center rounded-full border-b-2 text-[10.5px] font-black shadow-sm transition-all active:translate-y-[1px] active:border-b-0 sm:size-9 ${
      on
        ? "border-amber-700 bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 ring-2 ring-white"
        : "border-[#d9c3a8] bg-[#fffbf5] text-amber-900 ring-1 ring-[#e7d5c0]"
    }`;
  const nextDn = props.dayNight === "auto" ? "night" : props.dayNight === "night" ? "day" : "auto";
  const dnIcon = props.dayNight === "night" ? "🌙" : props.dayNight === "day" ? "☀️" : "🌓";
  const dnTitle = props.dayNight === "night" ? "Đang bật Đêm" : props.dayNight === "day" ? "Đang bật Ngày" : "Ánh sáng tự động";

  return (
    <div className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-1.5 sm:right-4">
      <div className="flex flex-col gap-1 rounded-full bg-stone-900/45 p-1 backdrop-blur-md">
        <button type="button" onClick={props.onIn} className={btn} title="Phóng to">+</button>
        <button type="button" onClick={props.onOut} className={btn} title="Thu nhỏ">−</button>
        <button type="button" onClick={props.onFit} className={btn} title="Vừa khung">◎</button>
      </div>
      {props.hasFloor2 && (
        <div className="flex flex-col gap-1 rounded-full bg-stone-900/45 p-1 backdrop-blur-md">
          {(["1", "2", "both"] as const).map((v) => (
            <button key={v} type="button" onClick={() => props.onFloorView(v)} className={pill(props.floorView === v)} title={v === "both" ? "Xem cả 2 tầng" : `Xem Tầng ${v}`}>
              {v === "both" ? "2T" : `T${v}`}
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={() => props.onDayNight(nextDn)} className={btn} title={dnTitle}>
        <span aria-hidden>{dnIcon}</span>
      </button>
    </div>
  );
}

export function FloorNightControls(props: {
  hasFloor2: boolean;
  floorView: "1" | "2" | "both";
  onFloorView: (v: "1" | "2" | "both") => void;
  dayNight: "auto" | "day" | "night";
  onDayNight: (v: "auto" | "day" | "night") => void;
}) {
  const pill = (on: boolean) =>
    `grid size-9 place-items-center rounded-full border-b-[3px] text-[11px] font-black shadow-md transition-all active:translate-y-[2px] active:border-b-0 ${
      on ? "border-amber-700 bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 ring-2 ring-white" : "border-[#d9c3a8] bg-[#fffbf5] text-amber-900 ring-1 ring-[#e7d5c0]"
    }`;
  const nextDn = props.dayNight === "auto" ? "night" : props.dayNight === "night" ? "day" : "auto";
  const dnLabel = props.dayNight === "night" ? "Đêm" : props.dayNight === "day" ? "Ngày" : "Tự động";
  return (
    <div className="absolute right-2 top-[calc(50%+6.6rem)] z-10 flex flex-col items-center gap-1.5 sm:right-4">
      {props.hasFloor2 && (
        <div className="flex flex-col gap-1 rounded-full bg-stone-900/55 p-1 backdrop-blur-md">
          {(["1", "2", "both"] as const).map((v) => (
            <button key={v} type="button" onClick={() => props.onFloorView(v)} className={pill(props.floorView === v)} title={v === "both" ? "Xem cả 2 tầng" : `Xem Tầng ${v}`}>
              {v === "both" ? "2T" : `T${v}`}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => props.onDayNight(nextDn)}
        className="flex items-center gap-1 rounded-full border-b-[3px] border-[#d9c3a8] bg-[#fffbf5] px-2.5 py-1.5 text-[10.5px] font-black text-amber-900 shadow-md ring-1 ring-[#e7d5c0] transition-all active:translate-y-[2px] active:border-b-0"
        title="Đổi ánh sáng Ngày / Đêm"
      >
        {props.dayNight === "night" ? (
          <svg viewBox="0 0 20 20" className="size-3.5 text-indigo-600" fill="currentColor" aria-hidden>
            <path d="M14.5 13.2A6.5 6.5 0 0 1 6.8 5.5c0-.6.1-1.2.3-1.8A7.5 7.5 0 1 0 16.3 13c-.6.1-1.2.2-1.8.2z" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="size-3.5 text-amber-500" fill="currentColor" aria-hidden>
            <circle cx="10" cy="10" r="4.5" />
            <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M15.7 4.3l-1.4 1.4M5.7 14.3l-1.4 1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        )}
        <span>{dnLabel}</span>
      </button>
    </div>
  );
}

export function ZoomControls({ onIn, onOut, onFit }: { onIn: () => void; onOut: () => void; onFit: () => void }) {
  const b = "grid size-10 place-items-center rounded-full border-b-[3px] border-[#d9c3a8] bg-[#fffbf5] text-amber-900 shadow-md ring-1 ring-[#e7d5c0] transition-all active:translate-y-[2px] active:border-b-0";
  return (
    <div className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2 sm:right-4">
      <button type="button" className={b} onClick={onIn} aria-label="Phóng to">
        <PlusIcon />
      </button>
      <button type="button" className={b} onClick={onOut} aria-label="Thu nhỏ">
        <MinusIcon />
      </button>
      <button type="button" className={b} onClick={onFit} aria-label="Vừa màn hình">
        <FitIcon />
      </button>
    </div>
  );
}

export function Hint({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+5.6rem)] z-10 flex justify-center px-4">
      <p className="rounded-full bg-stone-900/75 px-4 py-2 text-center text-xs font-bold text-white shadow-lg ring-1 ring-white/10 backdrop-blur-md">{text}</p>
    </div>
  );
}

const RIBBON = {
  ok: { face: "from-emerald-400 to-teal-500", dark: "#0f766e" },
  err: { face: "from-rose-400 to-rose-600", dark: "#9f1239" },
  info: { face: "from-amber-300 to-amber-500", dark: "#92400e" },
} as const;

/** Thông báo dạng ruy băng thả xuống dưới HUD */
export function Toast({ text, tone }: { text: string; tone: "ok" | "err" | "info" }) {
  const c = RIBBON[tone];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),0.5rem)+7.4rem)] sm:top-[calc(max(env(safe-area-inset-top),0.5rem)+4.6rem)] z-40 flex justify-center px-8">
      <div className="gm-ribbon isolate" role="status">
        <p
          className={`gm-ribbon-body max-w-md rounded-md border-b-[3px] bg-gradient-to-b px-5 py-2 text-center text-sm font-black shadow-[0_6px_14px_rgba(63,46,33,.3)] ${c.face} ${tone === "info" ? "text-amber-950" : "text-white [text-shadow:0_1px_0_rgba(0,0,0,.25)]"}`}
          style={{ borderColor: c.dark, ["--rib-dark" as string]: c.dark }}
        >
          {text}
        </p>
      </div>
    </div>
  );
}

const VISIT_ACTIONS = [
  { id: "CLEAN", label: "Dọn bàn", reward: "+35" },
  { id: "SWEEP", label: "Quét vỉa hè", reward: "+20" },
  { id: "EAT", label: "Ăn thử", reward: "EXP" },
] as const;

export function VisitBanner(props: {
  name: string;
  owner: string;
  level: number;
  popularity: number;
  done: readonly VisitAction[];
  isFriend: boolean;
  busy: boolean;
  /** Vàng của mình: đồng xu thưởng khi giúp quán bạn bay vào đây */
  coins: number;
  coinBump: number;
  onAction: (a: VisitAction, el: HTMLElement) => void;
  onAddFriend: () => void;
  onHome: () => void;
  guestbookCount: number;
  onGuestbook: () => void;
}) {
  return (
    <div className="absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)]">
      <div className="w-full max-w-xl rounded-3xl border border-[#fbcfe8] bg-[#fffbf5]/95 p-2 shadow-[0_8px_24px_rgba(63,46,33,.22)]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={props.onHome} className={`${btnPlain} size-10 shrink-0 rounded-full px-0`} aria-label="Về quán mình">
            <BackIcon />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-stone-800">{props.name}</p>
            <p className="flex items-center gap-1 text-xs font-semibold text-stone-500">
              Quán của {props.owner} · Cấp {props.level} · <StarIcon className="size-3.5" /> {rating(props.popularity)}
            </p>
          </div>
          <button type="button" onClick={props.onGuestbook} className={`${btnPlain} text-xs`} title="Sổ lưu bút">
            Sổ lưu bút{props.guestbookCount ? ` (${props.guestbookCount})` : ""}
          </button>
          {!props.isFriend && (
            <button type="button" disabled={props.busy} onClick={props.onAddFriend} className={btnCoral}>
              Kết bạn
            </button>
          )}
          <button type="button" onClick={props.onHome} className={`${btnPlain} hidden text-sm sm:inline-flex`}>
            <HomeIcon className="size-4" /> Về quán
          </button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {VISIT_ACTIONS.map((a) => {
            const done = props.done.includes(a.id);
            return (
              <button key={a.id} type="button" disabled={done || props.busy} onClick={(e) => props.onAction(a.id, e.currentTarget)} className={`${btnCoral} flex-col gap-0 rounded-2xl px-1 py-1.5`}>
                <span className="whitespace-nowrap">{a.label}</span>
                <span className="flex items-center gap-0.5 text-[10px] font-bold opacity-95">
                  {done ? (
                    "Đã làm hôm nay"
                  ) : a.reward === "EXP" ? (
                    "+EXP, nguyên liệu"
                  ) : (
                    <>
                      {a.reward} <CoinIcon className="size-3.5" />
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <span key={props.coinBump} data-coin-target className={`${darkPill} self-end ${props.coinBump ? "gm-bump" : ""}`} aria-label={`Vàng của bạn: ${fmt(props.coins)}`}>
        <CoinIcon className="-my-1 -ml-1.5 size-7" />
        {fmt(props.coins)}
      </span>
    </div>
  );
}

/** Khung bảng trượt: đáy màn hình trên điện thoại, cột phải trên máy tính */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="gm-sheet absolute inset-x-0 bottom-0 z-30 flex max-h-[72dvh] flex-col rounded-t-3xl border-x border-t-[3px] border-[#e7d5c0] bg-[#fffbf5] shadow-[0_-10px_30px_rgba(63,46,33,.25)] sm:inset-x-auto sm:bottom-28 sm:right-4 sm:max-h-[calc(100dvh-9.5rem)] sm:w-[420px] sm:rounded-3xl sm:border-[3px]">
      <header className="gm-wood-light flex items-center justify-between gap-2 rounded-t-[1.3rem] border-b-2 border-[#e7d5c0] px-4 py-2.5">
        <h2 className="text-base font-black text-amber-950 [text-shadow:0_1px_0_#fff]">{title}</h2>
        <button type="button" onClick={onClose} className={`${btnPlain} size-9 rounded-full px-0`} aria-label="Đóng">
          <CloseIcon />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3">{children}</div>
      {footer && <footer className="border-t border-[#e7d5c0] px-4 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</footer>}
    </section>
  );
}

/** Hộp thoại giữa màn hình: nền mờ + phóng nhẹ khi mở */
export function Modal({ onClose, children, tone = "rose" }: { onClose: () => void; children: React.ReactNode; tone?: "rose" | "violet" }) {
  return (
    <div className="gm-backdrop absolute inset-0 z-40 grid place-items-center bg-stone-900/45 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className={`gm-modal w-full max-w-sm rounded-[1.75rem] border-[3px] bg-[#fffbf5] p-5 shadow-[0_18px_40px_rgba(63,46,33,.4)] ${tone === "violet" ? "border-violet-200" : "border-[#fbcfe8]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function EnergyBar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  const c = v > 50 ? "from-emerald-300 to-emerald-500" : v > 20 ? "from-amber-300 to-amber-500" : "from-rose-300 to-rose-500";
  return (
    <span className="block h-2.5 w-full overflow-hidden rounded-full border border-[#3f2e21]/25 bg-stone-200">
      <span className={`block h-full rounded-full bg-gradient-to-b ${c} transition-[width] duration-500`} style={{ width: `${v}%` }} />
    </span>
  );
}
