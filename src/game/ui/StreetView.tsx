"use client";

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_EXTERIOR,
  EXTERIOR_ITEMS,
  EXTERIOR_SLOTS,
  EXTERIOR_SLOT_LABEL,
  exteriorSlotKey,
  normalizeExterior,
} from "../data/exterior";
import type { ExteriorSlot, ExteriorState, FriendsDTO, PlayerView } from "../data/types";
import { exteriorCost } from "../engine/rules";

export interface StreetMyShop {
  name: string;
  owner: string;
  level: number;
  popularity: number;
  coins: number;
  gems?: number;
  floors: number;
  exterior: ExteriorState;
  windowCount?: number;
}

interface StreetViewProps {
  myShop: StreetMyShop;
  friends: FriendsDTO | null;
  dayNight?: "auto" | "day" | "night";
  busy?: boolean;
  onClose: () => void;
  onVisit: (restaurantId: string) => void;
  onOpenSocial: () => void;
  onSavedExterior: (res: Record<string, unknown>) => void;
}

type StreetSlotItem =
  | { kind: "invite"; id: string }
  | { kind: "me"; id: string }
  | { kind: "neighbor"; id: string; player: PlayerView; isFriend: boolean };

const WALKERS = [
  { id: "w1", dir: "r", dur: 24, delay: -3, shirt: "#ef4444", hair: "#451a03", hat: "#22c55e", y: 8 },
  { id: "w2", dir: "l", dur: 29, delay: -12, shirt: "#3b82f6", hair: "#78350f", hat: "", y: 14 },
  { id: "w3", dir: "r", dur: 21, delay: -15, shirt: "#ec4899", hair: "#1e293b", hat: "#facc15", y: 18 },
  { id: "w4", dir: "l", dur: 26, delay: -6, shirt: "#10b981", hair: "#92400e", hat: "", y: 10 },
  { id: "w5", dir: "r", dur: 32, delay: -22, shirt: "#f59e0b", hair: "#312e81", hat: "#ef4444", y: 15 },
] as const;

const PARTICLES = [
  { left: 6, top: 10, size: 4, dur: 9, delay: -1 },
  { left: 15, top: 22, size: 3, dur: 12, delay: -4 },
  { left: 24, top: 8, size: 5, dur: 10, delay: -2 },
  { left: 33, top: 18, size: 3, dur: 13, delay: -7 },
  { left: 45, top: 12, size: 4, dur: 11, delay: -3 },
  { left: 56, top: 20, size: 3, dur: 9, delay: -6 },
  { left: 67, top: 9, size: 5, dur: 12, delay: -2 },
  { left: 76, top: 16, size: 4, dur: 10, delay: -5 },
  { left: 86, top: 11, size: 3, dur: 14, delay: -8 },
  { left: 93, top: 21, size: 4, dur: 11, delay: -1 },
];

const SPRING_TRANSITION = "transform 380ms cubic-bezier(0.22, 1, 0.36, 1)";

function starRating(popularity: number) {
  return (Math.max(10, Math.min(500, popularity)) / 10).toFixed(2);
}

/** Nhân vật chibi đi dạo trên vỉa hè */
function WalkingChibi({
  shirt,
  hair,
  hat,
  flip,
}: {
  shirt: string;
  hair: string;
  hat?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 36 48"
      className="h-11 w-8 drop-shadow-[0_2px_2px_rgba(15,23,42,0.3)] sm:h-12 sm:w-9"
      style={{ transform: flip ? "scaleX(-1)" : undefined }}
      aria-hidden
    >
      <ellipse cx="18" cy="44" rx="10" ry="3.2" fill="#0f172a" opacity="0.28" />
      <rect x="12" y="34" width="4.5" height="9" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1.2" />
      <rect x="19.5" y="34" width="4.5" height="9" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1.2" />
      <rect x="10" y="23" width="16" height="13" rx="5" fill={shirt} stroke="#3b1d0a" strokeWidth="1.5" />
      <rect x="7" y="25" width="4" height="9" rx="2" fill="#fde68a" stroke="#3b1d0a" strokeWidth="1.2" />
      <rect x="25" y="25" width="4" height="9" rx="2" fill="#fde68a" stroke="#3b1d0a" strokeWidth="1.2" />
      <circle cx="18" cy="14" r="10.5" fill="#fde68a" stroke="#3b1d0a" strokeWidth="1.6" />
      <path d="M7.5 14 Q9 3 18 3.5 Q27 3 28.5 14 Q24 8 18 8.5 Q12 8 7.5 14 Z" fill={hair} />
      {hat && (
        <g>
          <rect x="10" y="2" width="16" height="7" rx="3" fill={hat} stroke="#3b1d0a" strokeWidth="1.3" />
          <rect x="7" y="7.5" width="22" height="3" rx="1.5" fill={hat} stroke="#3b1d0a" strokeWidth="1.2" />
        </g>
      )}
      <circle cx="15" cy="15" r="1.4" fill="#1c1917" />
      <circle cx="22" cy="15" r="1.4" fill="#1c1917" />
      <circle cx="13" cy="17.5" r="1.6" fill="#fb7185" opacity="0.45" />
      <circle cx="24" cy="17.5" r="1.6" fill="#fb7185" opacity="0.45" />
      <path d="M16.5 18.5 Q18.5 20.5 20.5 18.5" fill="none" stroke="#9a3412" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Cảnh quan nền thành phố + công viên + vòng đu quay trượt parallax 60fps */
function ScenicBackdrop({
  night,
  offsetPx,
  interactive,
}: {
  night: boolean;
  offsetPx: number;
  interactive: boolean;
}) {
  const cloudBack = night ? "#334168" : "#d8eeff";
  const cloudFront = night ? "#43537d" : "#eef8ff";
  const hillFar = night ? "#2b3a63" : "#b9d7ee";
  const bldgFar = night ? "#243254" : "#9cbcd9";
  const bldgMid = night ? "#1f2b47" : "#89aecf";
  const winCol = night ? "#fde68a" : "#e0f2fe";
  const treeDark = night ? "#1e3a4c" : "#6ca88a";
  const treeLight = night ? "#284c5e" : "#84bf9a";

  const sections = [0, 1, 2];
  const transitionStyle = interactive ? "none" : SPRING_TRANSITION;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {night ? (
        <div className="absolute right-[10%] top-[8%] size-14 rounded-full bg-amber-100 shadow-[0_0_40px_rgba(254,240,138,0.65)] sm:size-16">
          <div className="absolute -right-2 -top-1 size-12 rounded-full bg-[#19254c] sm:size-14" />
        </div>
      ) : (
        <div className="absolute right-[10%] top-[7%] size-16 rounded-full bg-gradient-to-br from-[#fef9c3] to-[#fde047] shadow-[0_0_55px_rgba(253,224,71,0.75)] sm:size-20" />
      )}

      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="street-float absolute rounded-full"
          style={{
            left: `${p.left}%`,
            top: `${p.top}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            background: night ? "#fef08a" : "#ffffff",
            opacity: night ? 0.75 : 0.65,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}

      {/* Lớp 1: Mây bồng bềnh (parallax chậm 0.14x) */}
      <div
        className="absolute inset-x-0 bottom-[132px] h-[220px] will-change-transform sm:bottom-[148px] sm:h-[240px]"
        style={{
          transform: `translate3d(${-offsetPx * 0.14}px, 0, 0)`,
          transition: transitionStyle,
        }}
      >
        <svg viewBox="0 0 2400 240" preserveAspectRatio="xMidYMax slice" className="h-full w-[2400px] max-w-none">
          <path
            d="M0 240 L0 120 Q55 68 125 95 Q195 32 290 78 Q365 44 445 92 Q520 40 620 82 Q710 30 810 86 Q890 48 975 94 Q1065 34 1170 84 Q1260 44 1345 92 Q1445 28 1550 86 Q1640 46 1730 92 Q1825 35 1930 84 Q2025 48 2115 90 Q2215 36 2320 86 L2400 108 L2400 240 Z"
            fill={cloudBack}
            opacity="0.88"
          />
          <path
            d="M0 240 L0 155 Q70 108 160 135 Q255 86 355 128 Q450 96 545 138 Q655 82 770 132 Q875 95 970 136 Q1080 86 1190 130 Q1300 94 1405 136 Q1515 84 1630 132 Q1740 94 1845 138 Q1955 88 2070 132 Q2190 92 2310 136 L2400 148 L2400 240 Z"
            fill={cloudFront}
            opacity="0.92"
          />
        </svg>
      </div>

      {/* Lớp 2: Đồi xa + Thành phố + Vòng đu quay + Lều công viên (parallax 0.34x) */}
      <div
        className="absolute bottom-[90px] left-[-260px] h-[225px] will-change-transform sm:bottom-[98px] sm:h-[250px]"
        style={{
          transform: `translate3d(${-offsetPx * 0.34}px, 0, 0)`,
          transition: transitionStyle,
        }}
      >
        <svg viewBox="0 0 2700 250" preserveAspectRatio="xMinYMax slice" className="h-full w-[2700px] max-w-none">
          <path
            d="M0 250 L0 170 Q220 118 460 164 Q720 110 980 162 Q1260 120 1520 165 Q1800 112 2080 164 Q2360 118 2700 162 L2700 250 Z"
            fill={hillFar}
          />
          {sections.map((sec) => {
            const ox = sec * 900;
            return (
              <g key={sec} transform={`translate(${ox}, 0)`}>
                <g transform="translate(135, 132)">
                  <line x1="-26" y1="88" x2="0" y2="0" stroke={bldgMid} strokeWidth="4" />
                  <line x1="26" y1="88" x2="0" y2="0" stroke={bldgMid} strokeWidth="4" />
                  <g className="street-spin">
                    <circle cx="0" cy="0" r="56" fill="none" stroke={bldgFar} strokeWidth="3.5" />
                    <circle cx="0" cy="0" r="42" fill="none" stroke={bldgFar} strokeWidth="1.5" opacity="0.7" />
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const gx = Math.cos(rad) * 56;
                      const gy = Math.sin(rad) * 56;
                      return (
                        <g key={deg}>
                          <line x1="0" y1="0" x2={gx} y2={gy} stroke={bldgFar} strokeWidth="1.6" />
                          <circle cx={gx} cy={gy} r="5.5" fill={night ? "#fbbf24" : "#f8fafc"} stroke={bldgMid} strokeWidth="1.4" />
                        </g>
                      );
                    })}
                  </g>
                  <circle cx="0" cy="0" r="6" fill={bldgMid} />
                </g>

                <g transform="translate(225, 130)">
                  <polygon points="0,35 44,0 88,35" fill={bldgMid} />
                  <polygon points="22,35 44,0 66,35" fill={bldgFar} opacity="0.65" />
                  <rect x="6" y="35" width="76" height="65" fill={bldgFar} />
                  <path d="M6 42 Q25 52 44 42 Q63 52 82 42" fill="none" stroke={winCol} strokeWidth="2.5" opacity="0.7" />
                  <circle cx="44" cy="64" r="10" fill={bldgMid} stroke={winCol} strokeWidth="2" />
                </g>

                <rect x="345" y="64" width="66" height="166" rx="3" fill={bldgFar} />
                <rect x="420" y="96" width="54" height="134" rx="3" fill={bldgMid} />
                <rect x="484" y="48" width="72" height="182" rx="3" fill={bldgFar} />
                <polygon points="484,48 520,18 556,48" fill={bldgMid} />
                {[358, 376, 394].map((x) =>
                  [80, 102, 124, 146, 168].map((y) => (
                    <rect key={`a-${x}-${y}`} x={x} y={y} width="8" height="11" rx="1.5" fill={winCol} opacity={night ? 0.78 : 0.45} />
                  )),
                )}
                {[498, 518, 538].map((x) =>
                  [68, 92, 116, 140, 164].map((y) => (
                    <rect key={`b-${x}-${y}`} x={x} y={y} width="9" height="12" rx="1.5" fill={winCol} opacity={night ? 0.8 : 0.48} />
                  )),
                )}

                <g transform="translate(585, 118)">
                  <polygon points="0,34 38,4 76,34" fill={bldgMid} />
                  <rect x="6" y="34" width="64" height="78" fill={bldgFar} />
                  <rect x="20" y="50" width="14" height="18" rx="2" fill={winCol} opacity="0.75" />
                  <rect x="42" y="50" width="14" height="18" rx="2" fill={winCol} opacity="0.75" />
                  <polygon points="74,38 118,8 162,38" fill={bldgMid} />
                  <rect x="80" y="38" width="76" height="74" fill={bldgFar} />
                  <rect x="96" y="54" width="14" height="18" rx="2" fill={winCol} opacity="0.75" />
                  <rect x="122" y="54" width="14" height="18" rx="2" fill={winCol} opacity="0.75" />
                </g>

                <g transform="translate(780, 74)">
                  <rect x="12" y="28" width="32" height="128" fill={bldgMid} />
                  <polygon points="6,28 28,0 50,28" fill={bldgFar} />
                  <circle cx="28" cy="52" r="9" fill={winCol} opacity="0.88" />
                </g>

                {[30, 82, 196, 322, 570, 756, 848].map((tx, idx) => (
                  <g key={tx} transform={`translate(${tx}, 168)`}>
                    <rect x="-3.5" y="26" width="7" height="36" fill={night ? "#334155" : "#6b5444"} />
                    {idx % 2 === 0 ? (
                      <g>
                        <polygon points="0,-16 -22,20 22,20" fill={treeDark} />
                        <polygon points="0,-4 -26,34 26,34" fill={treeLight} />
                      </g>
                    ) : (
                      <g>
                        <circle cx="0" cy="10" r="22" fill={treeDark} />
                        <circle cx="-10" cy="18" r="15" fill={treeLight} />
                        <circle cx="12" cy="16" r="14" fill={treeLight} />
                      </g>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/** Cảnh nối giữa 2 quán */
function BetweenShopDecor({ night, variant, compact }: { night: boolean; variant: number; compact?: boolean }) {
  const leaf1 = variant % 2 === 0 ? "#22c55e" : "#f97316";
  const leaf2 = variant % 2 === 0 ? "#4ade80" : "#fb923c";
  const leafStroke = variant % 2 === 0 ? "#14532d" : "#9a3412";

  return (
    <svg
      viewBox="0 0 92 168"
      className={`pointer-events-none shrink-0 ${compact ? "h-[126px] w-[68px]" : "h-[168px] w-[92px]"}`}
      aria-hidden
    >
      <g opacity="0.92">
        <rect x="0" y="128" width="92" height="5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
        <rect x="0" y="146" width="92" height="5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
        {[10, 26, 42, 58, 74].map((x) => (
          <rect key={x} x={x} y="118" width="7" height="44" rx="2" fill="#f8fafc" stroke="#64748b" strokeWidth="1.2" />
        ))}
      </g>

      <g transform="translate(26, 42)">
        <ellipse cx="0" cy="120" rx="18" ry="4.5" fill="#0f172a" opacity="0.22" />
        <rect x="-5" y="64" width="10" height="56" rx="3" fill="#78350f" stroke="#451a03" strokeWidth="1.6" />
        <circle cx="0" cy="44" r="24" fill={leaf1} stroke={leafStroke} strokeWidth="2" />
        <circle cx="-13" cy="54" r="15" fill={leaf2} stroke={leafStroke} strokeWidth="1.6" />
        <circle cx="14" cy="52" r="14" fill={leaf2} stroke={leafStroke} strokeWidth="1.6" />
      </g>

      <g transform="translate(68, 20)">
        <rect x="-2.5" y="24" width="5" height="118" fill="#334155" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="-7" y="136" width="14" height="8" rx="2" fill="#475569" stroke="#0f172a" strokeWidth="1.2" />
        <path d="M-2 30 Q-14 26 -14 38" fill="none" stroke="#334155" strokeWidth="3" />
        {night && <circle cx="-14" cy="44" r="22" fill="#fef08a" opacity="0.32" />}
        <circle cx="-14" cy="44" r="7.5" fill={night ? "#fef08a" : "#e0f2fe"} stroke="#334155" strokeWidth="1.8" />
        <polygon points="-22,38 -14,32 -6,38" fill="#1e293b" />
      </g>

      <g transform="translate(48, 146)">
        <ellipse cx="0" cy="10" rx="22" ry="11" fill="#16a34a" stroke="#14532d" strokeWidth="1.6" />
        <circle cx="-9" cy="6" r="3" fill="#fda4af" />
        <circle cx="2" cy="4" r="3" fill="#fde047" />
        <circle cx="11" cy="8" r="3" fill="#f472b6" />
      </g>
    </svg>
  );
}

/** Biển quảng cáo mời bạn bè đầu phố */
function InviteBillboardArt() {
  return (
    <svg viewBox="0 0 340 248" className="h-auto w-full drop-shadow-[0_10px_14px_rgba(15,23,42,0.28)]" aria-hidden>
      <ellipse cx="170" cy="236" rx="126" ry="10" fill="#0f172a" opacity="0.24" />
      <rect x="86" y="198" width="12" height="38" fill="#475569" stroke="#1e293b" strokeWidth="2" />
      <rect x="242" y="198" width="12" height="38" fill="#475569" stroke="#1e293b" strokeWidth="2" />
      <rect x="76" y="230" width="32" height="7" rx="2" fill="#334155" />
      <rect x="232" y="230" width="32" height="7" rx="2" fill="#334155" />

      {[108, 170, 232].map((x) => (
        <g key={x}>
          <line x1={x} y1="32" x2={x} y2="54" stroke="#334155" strokeWidth="3.5" />
          <polygon points={`${x - 10},34 ${x + 10},34 ${x + 6},24 ${x - 6},24`} fill="#1e293b" />
          <ellipse cx={x} cy="35" rx="7" ry="2.5" fill="#fef08a" />
        </g>
      ))}

      <rect x="66" y="44" width="208" height="32" rx="6" fill="#dc2626" stroke="#1e293b" strokeWidth="3" />
      <text x="170" y="66" textAnchor="middle" fontSize="15" fontWeight="900" fill="#ffffff" style={{ fontFamily: "system-ui, sans-serif" }}>
        MỜI BẠN BÈ
      </text>

      <rect x="44" y="76" width="252" height="128" rx="10" fill="#1e293b" stroke="#0f172a" strokeWidth="3" />
      <rect x="53" y="85" width="234" height="110" rx="6" fill="#38bdf8" />
      <path d="M53 166 Q125 144 195 162 Q245 148 287 166 L287 195 L53 195 Z" fill="#4ade80" />

      <rect x="62" y="96" width="120" height="24" rx="5" fill="#15803d" />
      <text x="122" y="112" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#fef08a">
        PHỐ ẨM THỰC
      </text>
      <text x="64" y="142" fontSize="13" fontWeight="900" fill="#ffffff" stroke="#0369a1" strokeWidth="0.4">
        Kết thêm hàng xóm
      </text>
      <text x="64" y="160" fontSize="11.5" fontWeight="800" fill="#fef9c3">
        Ghé quán · Quét rác · Ăn thử
      </text>
      <rect x="64" y="168" width="102" height="20" rx="10" fill="#f97316" stroke="#7c2d12" strokeWidth="1.6" />
      <text x="115" y="182" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#ffffff">
        + KẾT BẠN NGAY
      </text>

      <g transform="translate(194, 96)">
        <circle cx="42" cy="40" r="24" fill="#fde68a" stroke="#78350f" strokeWidth="2.4" />
        <path d="M18 36 Q24 12 42 14 Q60 12 66 36 Q56 24 42 25 Q28 24 18 36 Z" fill="#d97706" stroke="#78350f" strokeWidth="1.6" />
        <circle cx="34" cy="42" r="2.8" fill="#1c1917" />
        <circle cx="50" cy="42" r="2.8" fill="#1c1917" />
        <circle cx="29" cy="48" r="3.5" fill="#fb7185" opacity="0.45" />
        <circle cx="55" cy="48" r="3.5" fill="#fb7185" opacity="0.45" />
        <path d="M36 51 Q42 57 48 51" fill="none" stroke="#9a3412" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="24" y="64" width="36" height="34" rx="10" fill="#16a34a" stroke="#14532d" strokeWidth="2" />
        <rect x="33" y="68" width="18" height="28" rx="4" fill="#fef3c7" />
      </g>
    </svg>
  );
}

/** Mặt tiền 2D của một quán hàng nằm sát vỉa hè */
function StorefrontArt({
  name,
  exterior,
  floors = 1,
  night = false,
  isMine = false,
}: {
  name: string;
  exterior: ExteriorState;
  floors?: number;
  night?: boolean;
  isMine?: boolean;
}) {
  const roof = EXTERIOR_ITEMS[exterior.roofId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.roofId];
  const wall = EXTERIOR_ITEMS[exterior.wallId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.wallId];
  const sign = EXTERIOR_ITEMS[exterior.signId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.signId];
  const door = EXTERIOR_ITEMS[exterior.doorId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.doorId];
  const awning = EXTERIOR_ITEMS[exterior.awningId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.awningId];
  const light = EXTERIOR_ITEMS[exterior.lightId] ?? EXTERIOR_ITEMS[DEFAULT_EXTERIOR.lightId];

  const hasF2 = floors >= 2;
  const winFill = night ? "#fef08a" : "#bae6fd";
  const winGlow = night ? 0.96 : 0.88;
  const shortTitle = name.length > 18 ? name.slice(0, 17) + "…" : name;

  const isRoyalRoof = exterior.roofId === "roof_royal_dome_gem";
  const isKyotoRoof = exterior.roofId === "roof_kyoto_gem";
  const isBalconyRoof = exterior.roofId === "roof_balcony_wood" || exterior.roofId === "roof_terrace_lights";

  const isBrickWall = exterior.wallId === "wall_brick_vintage";
  const isWoodWall = exterior.wallId === "wall_wood_jp";
  const isClassicWall = exterior.wallId === "wall_cream_classic" || exterior.wallId === "wall_marble_gold_gem";

  const isGlassDoor = exterior.doorId === "door_glass_modern" || exterior.doorId === "door_crystal_arch_gem";
  const isArchDoor = exterior.doorId === "door_arch_vintage" || exterior.doorId === "door_crystal_arch_gem";
  const isToriiDoor = exterior.doorId === "door_torii_jp_gem";

  const isNoren = exterior.awningId === "awning_noren_jp";
  const isFlowerAwning = exterior.awningId === "awning_pergola_flower_gem";
  const isSakuraLight = exterior.lightId === "light_sakura_trees_gem";
  const isGardenLight = exterior.lightId === "light_garden_bistro_gem";
  const isBougainvillea = exterior.lightId === "light_bougainvillea";
  const isStreetMenu = exterior.lightId === "light_street_menu";

  const bodyTop = hasF2 ? 78 : 112;
  const bodyH = 232 - bodyTop;

  return (
    <svg viewBox="0 0 340 248" className="h-auto w-full drop-shadow-[0_10px_14px_rgba(15,23,42,0.3)]" aria-hidden>
      <ellipse cx="170" cy="236" rx="136" ry="11" fill="#0f172a" opacity="0.26" />

      <rect
        x="48"
        y={bodyTop}
        width="244"
        height={bodyH}
        rx="4"
        fill={wall.colors.main}
        stroke="#451a03"
        strokeWidth="2.6"
      />
      <rect x="50" y={bodyTop + 2} width="240" height="8" fill="#451a03" opacity="0.14" />
      <rect x="48" y="218" width="244" height="14" fill={wall.colors.accent} opacity="0.6" />
      <line x1="48" y1="218" x2="292" y2="218" stroke="#451a03" strokeWidth="1.6" opacity="0.45" />

      {isBrickWall && (
        <g stroke="#78350f" strokeWidth="1.1" opacity="0.35">
          {[bodyTop + 20, bodyTop + 38, bodyTop + 56, bodyTop + 74, bodyTop + 92].map((y) => (
            <line key={y} x1="50" y1={y} x2="290" y2={y} />
          ))}
        </g>
      )}
      {isWoodWall && (
        <g stroke="#3f2e21" strokeWidth="1.3" opacity="0.32">
          {[68, 88, 108, 232, 252, 272].map((x) => (
            <line key={x} x1={x} y1={bodyTop + 2} x2={x} y2="218" />
          ))}
        </g>
      )}
      {isClassicWall && (
        <g fill={wall.colors.top} stroke={wall.colors.accent} strokeWidth="1.3">
          <rect x="52" y={bodyTop + 4} width="14" height={bodyH - 14} rx="2" />
          <rect x="274" y={bodyTop + 4} width="14" height={bodyH - 14} rx="2" />
        </g>
      )}

      {hasF2 && (
        <g>
          <rect x="46" y="120" width="248" height="6" rx="2" fill={wall.colors.top} stroke="#451a03" strokeWidth="1.5" />
          {[96, 170, 244].map((cx) => (
            <g key={cx}>
              <rect x={cx - 17} y="88" width="34" height="25" rx="4" fill="#ffffff" stroke="#451a03" strokeWidth="1.8" />
              <rect x={cx - 13} y="92" width="26" height="17" rx="2" fill={winFill} opacity={winGlow} />
              <line x1={cx} y1="92" x2={cx} y2="109" stroke="#ffffff" strokeWidth="1.8" />
            </g>
          ))}
        </g>
      )}

      {isRoyalRoof ? (
        <g>
          <rect x="56" y={bodyTop - 36} width="32" height="36" fill={wall.colors.main} stroke="#451a03" strokeWidth="2.2" />
          <polygon points="50,76 72,34 94,76" fill={roof.colors.main} stroke="#451a03" strokeWidth="2.2" />
          <rect x="252" y={bodyTop - 36} width="32" height="36" fill={wall.colors.main} stroke="#451a03" strokeWidth="2.2" />
          <polygon points="246,76 268,34 290,76" fill={roof.colors.main} stroke="#451a03" strokeWidth="2.2" />
          <path d={`M102 ${bodyTop} Q170 ${bodyTop - 68} 238 ${bodyTop} Z`} fill={roof.colors.main} stroke="#451a03" strokeWidth="2.5" />
          <rect x="42" y={bodyTop - 8} width="256" height="11" rx="4" fill={roof.colors.top} stroke="#451a03" strokeWidth="2" />
          <circle cx="170" cy={bodyTop - 44} r="8" fill={roof.colors.top} stroke="#451a03" strokeWidth="2" />
        </g>
      ) : isKyotoRoof ? (
        <g>
          <path
            d={`M26 ${bodyTop + 7} Q56 ${bodyTop - 16} 88 ${bodyTop - 42} L252 ${bodyTop - 42} Q284 ${bodyTop - 16} 314 ${bodyTop + 7} Z`}
            fill={roof.colors.main}
            stroke="#0f172a"
            strokeWidth="2.6"
          />
          <line x1="82" y1={bodyTop - 40} x2="258" y2={bodyTop - 40} stroke={roof.colors.accent} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="82" cy={bodyTop - 40} r="5" fill={roof.colors.accent} />
          <circle cx="258" cy={bodyTop - 40} r="5" fill={roof.colors.accent} />
        </g>
      ) : isBalconyRoof ? (
        <g>
          <rect x="42" y={bodyTop - 28} width="256" height="30" rx="4" fill={roof.colors.main} stroke="#451a03" strokeWidth="2.4" />
          <rect x="38" y={bodyTop - 32} width="264" height="8" rx="3" fill={roof.colors.top} stroke="#451a03" strokeWidth="2" />
          {[62, 86, 110, 134, 158, 182, 206, 230, 254, 274].map((x) => (
            <rect key={x} x={x} y={bodyTop - 24} width="6" height="22" rx="2" fill={roof.colors.top} opacity="0.9" />
          ))}
          {exterior.roofId === "roof_terrace_lights" && (
            <g>
              <path d={`M48 ${bodyTop - 20} Q109 ${bodyTop - 3} 170 ${bodyTop - 18} Q231 ${bodyTop - 3} 292 ${bodyTop - 20}`} fill="none" stroke="#451a03" strokeWidth="1.4" />
              {[68, 102, 136, 170, 204, 238, 272].map((x) => (
                <circle key={x} cx={x} cy={bodyTop - 13} r="3.8" fill="#fef08a" stroke="#d97706" strokeWidth="1" />
              ))}
            </g>
          )}
        </g>
      ) : (
        <g>
          <rect x="234" y={bodyTop - 52} width="18" height="28" rx="2" fill="#9a3412" stroke="#451a03" strokeWidth="2" />
          <circle cx="244" cy={bodyTop - 60} r="5" fill="#ffffff" opacity="0.55" />
          <circle cx="250" cy={bodyTop - 70} r="7" fill="#ffffff" opacity="0.4" />
          <polygon
            points={`34,${bodyTop + 7} 66,${bodyTop - 42} 274,${bodyTop - 42} 306,${bodyTop + 7}`}
            fill={roof.colors.main}
            stroke="#451a03"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <polygon
            points={`46,${bodyTop - 6} 72,${bodyTop - 36} 268,${bodyTop - 36} 294,${bodyTop - 6}`}
            fill={roof.colors.top}
            opacity="0.42"
          />
          {[80, 108, 136, 164, 192, 220, 248].map((x) => (
            <line key={x} x1={x} y1={bodyTop - 40} x2={x + (x < 170 ? -12 : 12)} y2={bodyTop + 4} stroke="#451a03" strokeWidth="1.2" opacity="0.28" />
          ))}
        </g>
      )}

      <g>
        <rect
          x="90"
          y={bodyTop + 8}
          width="160"
          height="30"
          rx="8"
          fill={sign.colors.main}
          stroke={sign.colors.accent}
          strokeWidth="2.6"
        />
        {exterior.signId === "sign_lantern_hoian" && (
          <g>
            <ellipse cx="80" cy={bodyTop + 23} rx="8" ry="11" fill="#ef4444" stroke="#facc15" strokeWidth="1.5" />
            <ellipse cx="260" cy={bodyTop + 23} rx="8" ry="11" fill="#ef4444" stroke="#facc15" strokeWidth="1.5" />
          </g>
        )}
        {(exterior.signId === "sign_wood_bulb" || exterior.signId === "sign_royal_neon_gem") && (
          <g fill={sign.colors.accent}>
            {[102, 128, 154, 186, 212, 238].map((x) => (
              <circle key={x} cx={x} cy={bodyTop + 12} r="2.2" />
            ))}
          </g>
        )}
        <text
          x="170"
          y={bodyTop + 28}
          textAnchor="middle"
          fontSize="13"
          fontWeight="900"
          fill={sign.colors.top}
          style={{ fontFamily: "system-ui, sans-serif" }}
        >
          {shortTitle}
        </text>
      </g>

      {[90, 250].map((cx) => (
        <g key={cx}>
          <rect x={cx - 21} y="164" width="42" height="36" rx="5" fill="#ffffff" stroke="#451a03" strokeWidth="2.2" />
          <rect x={cx - 17} y="168" width="34" height="28" rx="2.5" fill={winFill} opacity={winGlow} />
          <line x1={cx} y1="168" x2={cx} y2="196" stroke="#ffffff" strokeWidth="2.2" />
          <line x1={cx - 17} y1="182" x2={cx + 17} y2="182" stroke="#ffffff" strokeWidth="2.2" />
          <rect x={cx - 24} y="198" width="48" height="8" rx="2.5" fill="#92400e" stroke="#451a03" strokeWidth="1.5" />
          <circle cx={cx - 12} cy="197" r="4.5" fill="#22c55e" />
          <circle cx={cx} cy="195" r="5" fill="#16a34a" />
          <circle cx={cx + 12} cy="197" r="4.5" fill="#22c55e" />
          <circle cx={cx - 8} cy="195" r="2.2" fill="#f43f5e" />
          <circle cx={cx + 6} cy="194" r="2.2" fill="#facc15" />
        </g>
      ))}

      {isNoren ? (
        <g>
          {[134, 152, 170, 188].map((x) => (
            <rect key={x} x={x} y="154" width="15" height="22" rx="2" fill={awning.colors.main} stroke={awning.colors.top} strokeWidth="1.3" />
          ))}
        </g>
      ) : (
        <g>
          <path d="M124 152 L216 152 L224 168 L116 168 Z" fill={awning.colors.main} stroke="#451a03" strokeWidth="2" />
          {[124, 142, 160, 178, 196].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="153"
              width="14"
              height="14"
              fill={idx % 2 === 0 ? awning.colors.top : awning.colors.main}
              opacity="0.92"
            />
          ))}
          {isFlowerAwning && (
            <g>
              {[126, 144, 162, 180, 198, 214].map((x, i) => (
                <circle key={x} cx={x} cy={156 + (i % 2) * 5} r="5.5" fill={i % 2 === 0 ? "#f43f5e" : "#fda4af"} stroke="#881337" strokeWidth="1" />
              ))}
            </g>
          )}
        </g>
      )}

      <g>
        {isToriiDoor && (
          <g>
            <rect x="130" y="156" width="80" height="8" rx="2" fill={door.colors.main} stroke="#1c1917" strokeWidth="1.8" />
            <rect x="126" y="152" width="88" height="5" rx="2" fill="#1c1917" />
          </g>
        )}
        {isArchDoor ? (
          <path
            d="M144 232 L144 184 A26 26 0 0 1 196 184 L196 232 Z"
            fill={door.colors.main}
            stroke="#451a03"
            strokeWidth="2.3"
          />
        ) : (
          <rect x="144" y="168" width="52" height="64" rx="3" fill={door.colors.main} stroke="#451a03" strokeWidth="2.3" />
        )}
        <rect
          x="149"
          y={isArchDoor ? 180 : 173}
          width="42"
          height={isArchDoor ? 50 : 57}
          rx="2"
          fill={isGlassDoor ? "#bae6fd" : door.colors.top}
          opacity={isGlassDoor ? 0.88 : 1}
        />
        <line x1="170" y1={isArchDoor ? 180 : 173} x2="170" y2="230" stroke={door.colors.main} strokeWidth="2" />
        <circle cx="164" cy="204" r="2.7" fill="#facc15" stroke="#78350f" strokeWidth="0.9" />
        <circle cx="176" cy="204" r="2.7" fill="#facc15" stroke="#78350f" strokeWidth="0.9" />
      </g>

      {isSakuraLight ? (
        <g>
          {[28, 312].map((x) => (
            <g key={x}>
              <rect x={x - 4} y="192" width="8" height="40" rx="2" fill="#78350f" />
              <circle cx={x} cy="176" r="21" fill="#fbcfe8" stroke="#be185d" strokeWidth="2" />
              <circle cx={x - 10} cy="184" r="13" fill="#f9a8d4" />
              <circle cx={x + 11} cy="182" r="13" fill="#f472b6" />
            </g>
          ))}
        </g>
      ) : isGardenLight ? (
        <g>
          {[32, 308].map((x) => (
            <g key={x}>
              <rect x={x - 11} y="210" width="22" height="22" rx="3" fill="#92400e" stroke="#451a03" strokeWidth="1.8" />
              <circle cx={x} cy="196" r="17" fill="#22c55e" stroke="#14532d" strokeWidth="1.8" />
              <circle cx={x - 6} cy="192" r="7" fill="#4ade80" />
            </g>
          ))}
        </g>
      ) : isBougainvillea ? (
        <g>
          {[54, 286].map((x) => (
            <g key={x}>
              <path d={`M${x} 230 Q${x + (x < 170 ? -8 : 8)} 180 ${x} ${bodyTop + 14}`} stroke="#15803d" strokeWidth="5" fill="none" />
              {[bodyTop + 24, 158, 182, 206].map((y, idx) => (
                <circle key={y} cx={x + (idx % 2 ? 5 : -4)} cy={y} r="7" fill={idx % 2 ? "#ec4899" : "#f472b6"} stroke="#9d174d" strokeWidth="1.2" />
              ))}
            </g>
          ))}
        </g>
      ) : isStreetMenu ? (
        <g>
          <rect x="26" y="148" width="5" height="84" fill="#1f2937" />
          <circle cx="28.5" cy="144" r="9" fill="#fef08a" stroke="#1f2937" strokeWidth="2" />
          <polygon points="292,232 300,196 316,196 322,232" fill="#78350f" stroke="#451a03" strokeWidth="1.6" />
          <rect x="299" y="201" width="16" height="20" rx="1.5" fill="#1e293b" />
        </g>
      ) : (
        <g>
          {[132, 208].map((x) => (
            <g key={x}>
              <line x1={x} y1="168" x2={x} y2="177" stroke="#451a03" strokeWidth="1.6" />
              {night && <circle cx={x} cy="181" r="14" fill="#fef08a" opacity="0.35" />}
              <circle cx={x} cy="181" r="5.5" fill={light.colors.accent} stroke={light.colors.main} strokeWidth="1.6" />
            </g>
          ))}
          {[126, 214].map((x) => (
            <g key={`p-${x}`}>
              <rect x={x - 7} y="218" width="14" height="14" rx="2" fill="#b45309" stroke="#451a03" strokeWidth="1.4" />
              <circle cx={x} cy="212" r="9" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
            </g>
          ))}
        </g>
      )}

      {isMine && (
        <g transform="translate(186, 192)">
          <ellipse cx="14" cy="42" rx="9" ry="3.5" fill="#0f172a" opacity="0.28" />
          <rect x="8" y="25" width="12" height="15" rx="4" fill="#ef4444" stroke="#451a03" strokeWidth="1.6" />
          <rect x="10" y="28" width="8" height="11" rx="2" fill="#ffffff" />
          <circle cx="14" cy="15" r="9.5" fill="#fde68a" stroke="#451a03" strokeWidth="1.8" />
          <path d="M5 13 Q14 2 23 13 Q20 7 14 7 Q8 7 5 13 Z" fill="#78350f" />
          <circle cx="11" cy="15" r="1.4" fill="#1c1917" />
          <circle cx="17" cy="15" r="1.4" fill="#1c1917" />
          <path d="M12 19 Q14 21 16 19" fill="none" stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

/** Bảng tên quán & cấp độ gắn trên nóc nhà */
function RoofPlaque({
  level,
  name,
  rating,
  isMine,
  isFriend,
  compact,
}: {
  level: number;
  name: string;
  rating: string;
  isMine?: boolean;
  isFriend?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="mb-1 flex items-center gap-1.5 drop-shadow-[0_3px_4px_rgba(15,23,42,0.45)]">
      <span
        className={`${compact ? "text-lg" : "text-xl"} font-black tracking-tight text-white`}
        style={{ WebkitTextStroke: "1.6px #451a03", textShadow: "0 2px 0 #451a03" }}
      >
        {level}
      </span>
      <div
        className={`flex items-center gap-1.5 rounded-xl border-[2.5px] ${compact ? "px-2 py-0.5" : "px-2.5 py-1"} ${
          isMine
            ? "border-[#f59e0b] bg-gradient-to-b from-[#78350f]/92 to-[#451a03]/92"
            : "border-[#fbbf24] bg-gradient-to-b from-[#475569]/92 to-[#1e293b]/92"
        }`}
      >
        <div className={`grid ${compact ? "size-6 text-xs" : "size-7 text-sm"} shrink-0 place-items-center rounded-lg border border-amber-200/70 bg-amber-100`}>
          {isMine ? "👨‍🍳" : isFriend ? "🤝" : "🍽️"}
        </div>
        <div className="leading-tight">
          <div className={`${compact ? "max-w-[96px] text-[11px]" : "max-w-[118px] text-xs"} truncate font-black text-white`}>
            {name}
          </div>
          <div className="flex items-center gap-1 text-[10px] font-black text-amber-300 sm:text-[11px]">
            <span>★ {rating}</span>
            {!isMine && (
              <span className="rounded bg-white/15 px-1 text-[9px] font-bold text-sky-200">
                {isFriend ? "Bạn" : "Hàng xóm"}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StreetView(props: StreetViewProps) {
  const { myShop, friends, dayNight = "auto" } = props;

  const slots = useMemo<StreetSlotItem[]>(() => {
    const out: StreetSlotItem[] = [
      { kind: "invite", id: "invite" },
      { kind: "me", id: "me" },
    ];
    const friendList = friends?.friends ?? [];
    for (const f of friendList) {
      out.push({ kind: "neighbor", id: f.restaurantId, player: f, isFriend: true });
    }
    const suggestions = (friends?.suggestions ?? []).slice(0, Math.max(0, 6 - friendList.length));
    for (const s of suggestions) {
      out.push({ kind: "neighbor", id: s.restaurantId, player: s, isFriend: false });
    }
    return out;
  }, [friends]);

  const [index, setIndex] = useState(1);
  const [editOpen, setEditOpen] = useState(false);
  const [slotTab, setSlotTab] = useState<ExteriorSlot>("roof");
  const [draftExt, setDraftExt] = useState<ExteriorState>(() => normalizeExterior(myShop.exterior));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ w: 1024, h: 768 });
  const [liveDragX, setLiveDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [wheeling, setWheeling] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const suppressClickUntilRef = useRef(0);
  const wheelOffsetRef = useRef(0);
  const wheelTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    lockedAxis: "x" | null;
    captured: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastT: 0,
    vx: 0,
    lockedAxis: null,
    captured: false,
  });

  // Cập nhật kích thước màn hình (hỗ trợ xoay ngang/dọc trên điện thoại)
  useEffect(() => {
    const sync = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);

  const isMobile = viewport.w < 640;
  const isShortScreen = viewport.h < 580 || (isMobile && editOpen);

  // Tự tính chiều rộng mỗi lô phố và mặt tiền phù hợp điện thoại & máy tính
  const slotWidth = useMemo(() => {
    if (viewport.w < 640) {
      return Math.max(264, Math.min(344, Math.round(viewport.w * 0.8)));
    }
    if (viewport.w < 900) return 380;
    return 420;
  }, [viewport.w]);

  const houseWidth = useMemo(() => {
    const base = isMobile ? Math.round(slotWidth * 0.84) : 340;
    if (isShortScreen) return Math.round(base * 0.82);
    return base;
  }, [isMobile, isShortScreen, slotWidth]);

  // Mặt tiền đã lưu thay đổi thì bản nháp quay về theo bản đã lưu
  const [prevExterior, setPrevExterior] = useState(myShop.exterior);
  if (prevExterior !== myShop.exterior) {
    setPrevExterior(myShop.exterior);
    setDraftExt(normalizeExterior(myShop.exterior));
  }

  // Danh sách phố ngắn lại thì kéo vị trí về lô cuối (slots luôn có ít nhất 2 lô nên không lặp vô hạn)
  if (index >= slots.length) setIndex(Math.max(1, slots.length - 1));

  // Tự cuộn thanh chọn nhanh cho tab đang chọn nằm giữa màn hình
  useEffect(() => {
    const el = pillRefs.current[index];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [index]);

  const goTo = useCallback(
    (next: number) => {
      setIndex(Math.max(0, Math.min(slots.length - 1, next)));
      setHasInteracted(true);
    },
    [slots.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editOpen) setEditOpen(false);
        else props.onClose();
      } else if (e.key === "ArrowLeft") {
        goTo(index - 1);
      } else if (e.key === "ArrowRight") {
        goTo(index + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editOpen, goTo, index, props]);

  // Hỗ trợ cuộn mượt bằng trackpad (vuốt 2 ngón) hoặc bánh xe chuột
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest("[data-no-drag]")) return;
      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(rawDelta) < 0.8) return;
      e.preventDefault();

      setHasInteracted(true);
      setWheeling(true);

      let next = wheelOffsetRef.current - rawDelta * 0.92;
      const maxPull = slotWidth * 1.35;
      if ((index === 0 && next > 0) || (index === slots.length - 1 && next < 0)) {
        next = wheelOffsetRef.current - rawDelta * 0.25;
      }
      next = Math.max(-maxPull, Math.min(maxPull, next));
      wheelOffsetRef.current = next;
      setLiveDragX(next);

      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(() => {
        const offset = wheelOffsetRef.current;
        wheelOffsetRef.current = 0;
        let step = 0;
        if (Math.abs(offset) > slotWidth * 0.16) {
          step = Math.round(-offset / slotWidth);
          if (step === 0) step = offset > 0 ? -1 : 1;
        }
        setWheeling(false);
        setLiveDragX(0);
        if (step !== 0) {
          setIndex((prev) => Math.max(0, Math.min(slots.length - 1, prev + step)));
        }
      }, 125);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
    };
  }, [index, slotWidth, slots.length]);

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, input, [data-no-drag]")) return;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastT: performance.now(),
      vx: 0,
      lockedAxis: null,
      captured: false,
    };
  };

  const onStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.hypot(dx, dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.25) {
        st.active = false;
        return;
      }
      st.lockedAxis = "x";
    }

    if (!st.captured) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Bỏ qua nếu trình duyệt không hỗ trợ capture
      }
      st.captured = true;
      setDragging(true);
      setHasInteracted(true);
    }

    if (Math.abs(dx) > 8) {
      suppressClickUntilRef.current = performance.now() + 280;
    }

    const now = performance.now();
    const dt = Math.max(1, now - st.lastT);
    const instV = (e.clientX - st.lastX) / dt;
    st.vx = st.vx * 0.55 + instV * 0.45;
    st.lastX = e.clientX;
    st.lastT = now;

    // Lực đàn hồi mềm khi kéo quá hai đầu phố
    let visualDx = dx;
    if ((index === 0 && dx > 0) || (index === slots.length - 1 && dx < 0)) {
      visualDx = dx * 0.3;
    }
    setLiveDragX(visualDx);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    if (st.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Bỏ qua
      }
    }

    const wasLocked = st.lockedAxis === "x";
    const vx = st.vx;
    const dx = e.clientX - st.startX;
    st.active = false;
    st.lockedAxis = null;
    st.captured = false;

    if (wasLocked) {
      if (!cancelled) {
        const projected = dx + vx * 175;
        if (Math.abs(projected) > slotWidth * 0.22 || Math.abs(vx) > 0.35) {
          let step = Math.round(-projected / slotWidth);
          if (step === 0) step = projected > 0 ? -1 : 1;
          step = Math.max(-2, Math.min(2, step));
          setIndex((prev) => Math.max(0, Math.min(slots.length - 1, prev + step)));
        }
      }
      setDragging(false);
      setLiveDragX(0);
    }
  };

  const isNight = useMemo(() => {
    if (dayNight === "night") return true;
    if (dayNight === "day") return false;
    const h = new Date().getHours();
    return h >= 19 || h < 6;
  }, [dayNight]);

  const savedExt = useMemo(() => normalizeExterior(myShop.exterior), [myShop.exterior]);
  const extDiff = useMemo(() => exteriorCost(savedExt, draftExt, myShop.level), [savedExt, draftExt, myShop.level]);
  const hasChanges = useMemo(
    () => EXTERIOR_SLOTS.some((s) => savedExt[exteriorSlotKey(s)] !== draftExt[exteriorSlotKey(s)]),
    [savedExt, draftExt],
  );

  const openEditor = () => {
    setIndex(1);
    setEditOpen((v) => !v);
    setNotice(null);
  };

  const selectExteriorItem = (slot: ExteriorSlot, itemId: string) => {
    const key = exteriorSlotKey(slot);
    setDraftExt((prev) => ({ ...prev, [key]: itemId }));
    setNotice(null);
  };

  const saveExterior = async () => {
    if (!hasChanges || saving) return;
    if (!extDiff.ok) {
      setNotice(extDiff.errors[0] ?? "Chưa đủ điều kiện mở khóa");
      return;
    }
    if (myShop.coins < extDiff.cost) {
      setNotice(`Không đủ vàng (cần ${extDiff.cost.toLocaleString("vi-VN")})`);
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/nha-hang/layout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_exterior", exterior: draftExt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data?.error || "Không thể lưu mặt tiền");
        return;
      }
      props.onSavedExterior(data);
      setNotice("Đã lưu trang trí mặt tiền ngoài phố!");
    } catch {
      setNotice("Lỗi kết nối khi lưu mặt tiền");
    } finally {
      setSaving(false);
    }
  };

  const skyClass = isNight
    ? "from-[#141e46] via-[#26386e] to-[#445791]"
    : "from-[#67b7f7] via-[#9dd9ff] to-[#dff4ff]";

  const isInteracting = dragging || wheeling;
  const effectiveOffset = index * slotWidth - liveDragX;
  const trackShiftPx = viewport.w / 2 - (index * slotWidth + slotWidth / 2) + liveDragX;

  return (
    <div
      className={`fixed inset-0 z-30 flex h-[100dvh] w-full flex-col overflow-hidden bg-gradient-to-b ${skyClass} overscroll-none select-none`}
    >
      <style>{`
        @keyframes streetWalkR {
          0% { transform: translate3d(-80px, 0, 0); }
          100% { transform: translate3d(calc(100vw + 80px), 0, 0); }
        }
        @keyframes streetWalkL {
          0% { transform: translate3d(calc(100vw + 80px), 0, 0); }
          100% { transform: translate3d(-80px, 0, 0); }
        }
        @keyframes streetBob {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, -4px, 0); }
        }
        @keyframes streetSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes streetFloat {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); opacity: 0.45; }
          50% { transform: translate3d(0, 10px, 0) scale(1.25); opacity: 0.9; }
        }
        .street-walk-r { animation: streetWalkR linear infinite; will-change: transform; }
        .street-walk-l { animation: streetWalkL linear infinite; will-change: transform; }
        .street-bob { animation: streetBob 0.55s ease-in-out infinite; }
        .street-spin { animation: streetSpin 42s linear infinite; transform-box: fill-box; transform-origin: center; }
        .street-float { animation: streetFloat ease-in-out infinite; }
      `}</style>

      {/* HUD trên cùng (tôn trọng safe-area & tối ưu cho điện thoại) */}
      <div
        data-no-drag
        className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col gap-2 px-3 pb-1 sm:px-4"
        style={{ paddingTop: "max(0.65rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border-2 border-amber-900/70 bg-slate-900/55 px-3 py-1 text-xs font-black text-amber-300 shadow backdrop-blur-sm sm:text-sm">
            <span>🪙</span>
            <span>{myShop.coins.toLocaleString("vi-VN")}</span>
          </div>

          {/* Thanh chọn nhanh giữa màn hình trên máy tính/máy tính bảng */}
          <div className="no-scrollbar pointer-events-auto hidden max-w-[56vw] items-center gap-1 overflow-x-auto rounded-full border-2 border-white/50 bg-slate-900/35 px-2 py-1 backdrop-blur-sm md:flex">
            {slots.map((s, idx) => {
              const active = idx === index;
              const label =
                s.kind === "invite"
                  ? "+ Mời bạn"
                  : s.kind === "me"
                    ? "🏠 Quán tôi"
                    : `${s.isFriend ? "★ " : ""}${s.player.owner || s.player.name}`;
              return (
                <button
                  key={s.id}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => goTo(idx)}
                  className={`shrink-0 cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-extrabold transition ${
                    active ? "bg-amber-400 text-amber-950 shadow-sm" : "text-white/90 hover:bg-white/15"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={props.onClose}
            className="pointer-events-auto min-h-[36px] cursor-pointer rounded-xl border-[2.5px] border-[#7c2d12] bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-3 py-1 text-xs font-black text-white shadow-[0_3px_0_#7c2d12] active:translate-y-0.5"
          >
            ✕ Vào quán
          </button>
        </div>

        {/* Dải trượt ngang chọn nhanh quán cho điện thoại */}
        <div className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto rounded-full border border-white/40 bg-slate-900/30 px-2 py-1 backdrop-blur-sm md:hidden">
          {slots.map((s, idx) => {
            const active = idx === index;
            const label =
              s.kind === "invite"
                ? "+ Mời bạn"
                : s.kind === "me"
                  ? "🏠 Quán tôi"
                  : `${s.isFriend ? "★ " : ""}${s.player.owner || s.player.name}`;
            return (
              <button
                key={s.id}
                ref={(el) => {
                  pillRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => goTo(idx)}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                  active ? "bg-amber-400 text-amber-950 shadow-sm" : "bg-white/10 text-white/95"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Khu vực khung phố tương tác kéo/vuốt ngang */}
      <div
        ref={stageRef}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        className={`relative flex flex-1 flex-col justify-end overflow-hidden touch-pan-y ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Nền thành phố & bầu trời parallax mượt */}
        <ScenicBackdrop night={isNight} offsetPx={effectiveOffset} interactive={isInteracting} />

        {/* Gợi ý vuốt nhẹ cho người dùng lần đầu */}
        {!hasInteracted && slots.length > 1 && (
          <div className="pointer-events-none absolute left-1/2 top-[96px] z-20 -translate-x-1/2 rounded-full bg-slate-900/50 px-3 py-1 text-[11px] font-bold text-white/95 backdrop-blur-sm sm:top-[68px]">
            ← Vuốt ngang hoặc lăn chuột để dạo phố →
          </div>
        )}

        {/* Mũi tên trái / phải (thu gọn tinh tế trên điện thoại để không che nhà) */}
        <button
          type="button"
          aria-label="Sang nhà bên trái"
          disabled={index <= 0}
          onClick={() => goTo(index - 1)}
          className="absolute left-2 top-[50%] z-20 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-2xl border-[2.5px] border-[#7c2d12] bg-gradient-to-b from-[#fde047] via-[#fb923c] to-[#ea580c] text-lg font-black text-white opacity-90 shadow-[0_3px_0_#7c2d12] transition hover:scale-105 hover:opacity-100 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-30 sm:left-5 sm:size-14 sm:border-[3px] sm:text-2xl sm:shadow-[0_4px_0_#7c2d12]"
        >
          ◀
        </button>

        <button
          type="button"
          aria-label="Sang nhà bên phải"
          disabled={index >= slots.length - 1}
          onClick={() => goTo(index + 1)}
          className="absolute right-2 top-[50%] z-20 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-2xl border-[2.5px] border-[#7c2d12] bg-gradient-to-b from-[#fde047] via-[#fb923c] to-[#ea580c] text-lg font-black text-white opacity-90 shadow-[0_3px_0_#7c2d12] transition hover:scale-105 hover:opacity-100 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-30 sm:right-5 sm:size-14 sm:border-[3px] sm:text-2xl sm:shadow-[0_4px_0_#7c2d12]"
        >
          ▶
        </button>

        {/* Vỉa hè lát đá 3D & Lòng đường */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5]">
          <div className="h-[10px] w-full bg-gradient-to-b from-[#94a3b8]/65 to-[#cbd5e1]" />
          <div
            className="relative h-[42px] w-full border-t-2 border-[#e2e8f0] bg-[#e2e8f0] sm:h-[48px]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(112deg, rgba(100,116,139,0.28) 0 2px, transparent 2px 44px), repeating-linear-gradient(0deg, rgba(100,116,139,0.22) 0 1.5px, transparent 1.5px 16px)",
            }}
          >
            <div
              className="absolute inset-x-0 bottom-[6px] h-[7px] sm:h-[8px]"
              style={{
                backgroundImage: "repeating-linear-gradient(90deg, #facc15 0 20px, transparent 20px 68px)",
              }}
            />
          </div>
          <div className="h-[9px] w-full border-y border-[#94a3b8] bg-gradient-to-b from-[#cbd5e1] to-[#94a3b8] shadow-[0_6px_10px_rgba(15,23,42,0.35)] sm:h-[10px]" />
          <div className="relative h-[74px] w-full bg-gradient-to-b from-[#64748b] via-[#5b6b82] to-[#475569] sm:h-[78px]">
            <div className="absolute inset-x-0 top-[2px] h-[6px] bg-slate-900/20" />
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 border-t-[3px] border-dashed border-slate-200/35" />
          </div>
        </div>

        {/* Dãy quán hàng trượt mượt theo GPU translate3d */}
        <div className="relative z-10 mb-[108px] w-full overflow-visible sm:mb-[118px]">
          <div
            className="flex items-end will-change-transform"
            style={{
              transform: `translate3d(${trackShiftPx}px, 0, 0)`,
              transition: isInteracting ? "none" : SPRING_TRANSITION,
            }}
          >
            {slots.map((slot, idx) => {
              const isCurrent = idx === index;
              return (
                <div
                  key={slot.id}
                  style={{ width: `${slotWidth}px` }}
                  className="flex shrink-0 items-end justify-center"
                >
                  <div
                    onClick={() => {
                      if (performance.now() < suppressClickUntilRef.current) return;
                      if (!isCurrent) {
                        goTo(idx);
                        return;
                      }
                      if (slot.kind === "invite") props.onOpenSocial();
                      else if (slot.kind === "me" && !editOpen) props.onClose();
                      else if (slot.kind === "neighbor") {
                        props.onClose();
                        props.onVisit(slot.player.restaurantId);
                      }
                    }}
                    style={{ width: `${houseWidth + 8}px` }}
                    className={`relative flex shrink-0 cursor-pointer flex-col items-center transition-all duration-300 ${
                      isCurrent ? "scale-100 opacity-100" : "scale-[0.9] opacity-80 hover:opacity-100"
                    }`}
                  >
                    {slot.kind === "me" && (
                      <RoofPlaque
                        level={myShop.level}
                        name={myShop.owner}
                        rating={starRating(myShop.popularity)}
                        isMine
                        compact={isMobile || isShortScreen}
                      />
                    )}
                    {slot.kind === "neighbor" && (
                      <RoofPlaque
                        level={slot.player.level}
                        name={slot.player.owner}
                        rating={starRating(slot.player.popularity)}
                        isFriend={slot.isFriend}
                        compact={isMobile || isShortScreen}
                      />
                    )}

                    <div style={{ width: `${houseWidth}px` }}>
                      {slot.kind === "invite" ? (
                        <InviteBillboardArt />
                      ) : slot.kind === "me" ? (
                        <StorefrontArt
                          name={myShop.name}
                          exterior={draftExt}
                          floors={myShop.floors}
                          night={isNight}
                          isMine
                        />
                      ) : (
                        <StorefrontArt
                          name={slot.player.name}
                          exterior={slot.player.exterior ? normalizeExterior(slot.player.exterior) : DEFAULT_EXTERIOR}
                          floors={slot.player.floors ?? 1}
                          night={isNight}
                        />
                      )}
                    </div>

                    {isCurrent && slot.kind === "neighbor" && (
                      <button
                        type="button"
                        disabled={props.busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onClose();
                          props.onVisit(slot.player.restaurantId);
                        }}
                        className="absolute -bottom-7 z-20 cursor-pointer whitespace-nowrap rounded-full border-2 border-[#7c2d12] bg-gradient-to-b from-[#fde047] to-[#f97316] px-3.5 py-1 text-[11px] font-black text-[#451a03] shadow-[0_3px_0_#7c2d12] hover:brightness-105 sm:px-4 sm:text-xs"
                      >
                        🚪 Ghé thăm {slot.player.owner}
                      </button>
                    )}
                  </div>

                  {idx < slots.length - 1 && (
                    <div className={`${isMobile ? "-mx-4" : "-mx-3"} mb-2 shrink-0`}>
                      <BetweenShopDecor night={isNight} variant={idx} compact={isMobile || isShortScreen} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Lớp khách đi dạo trên vỉa hè (chiều cao 108px tránh cắt đầu/mũ) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[74px] z-20 h-[108px] overflow-hidden sm:bottom-[82px]">
          {WALKERS.map((w) => (
            <div
              key={w.id}
              className={`absolute left-0 ${w.dir === "r" ? "street-walk-r" : "street-walk-l"}`}
              style={{
                bottom: `${w.y}px`,
                animationDuration: `${w.dur}s`,
                animationDelay: `${w.delay}s`,
              }}
            >
              <div className="street-bob">
                <WalkingChibi shirt={w.shirt} hair={w.hair} hat={w.hat || undefined} flip={w.dir === "l"} />
              </div>
            </div>
          ))}
        </div>

        {/* Thanh nút công cụ dưới cùng nổi trên mặt đường */}
        <div
          data-no-drag
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex min-h-[72px] items-center justify-between px-3 sm:min-h-[78px] sm:px-6"
          style={{ paddingBottom: editOpen ? "0px" : "env(safe-area-inset-bottom)" }}
        >
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              title="Vào lại quán"
              onClick={props.onClose}
              className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-2xl border-[3px] border-[#7c2d12] bg-gradient-to-b from-[#fef3c7] to-[#fcd34d] px-3 py-2 text-xs font-black text-[#7c2d12] shadow-[0_4px_0_#7c2d12] transition hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <span className="text-lg leading-none">🏠</span>
              <span className="hidden sm:inline">Vào quán</span>
            </button>

            <button
              type="button"
              title="Trang trí mặt tiền ngoài quán"
              onClick={openEditor}
              className={`flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-2xl border-[3px] px-3 py-2 text-xs font-black shadow-[0_4px_0_#1e3a8a] transition hover:-translate-y-0.5 active:translate-y-0.5 ${
                editOpen
                  ? "border-[#9a3412] bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white"
                  : "border-[#1e3a8a] bg-gradient-to-b from-[#93c5fd] to-[#3b82f6] text-white"
              }`}
            >
              <span className="text-lg leading-none">⛑️</span>
              <span className="hidden sm:inline">{editOpen ? "Đóng trang trí" : "Trang trí ngoài quán"}</span>
            </button>
          </div>

          <div className="pointer-events-none flex items-center gap-1.5 sm:gap-2">
            <span className="text-xl drop-shadow sm:text-2xl">🏆</span>
            <span
              className="text-base font-black tracking-wide text-[#fde047] sm:text-2xl"
              style={{
                WebkitTextStroke: "1.4px #78350f",
                textShadow: "0 3px 0 #78350f",
              }}
            >
              Phố Ẩm Thực
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={props.onOpenSocial}
              className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-2xl border-[3px] border-[#14532d] bg-gradient-to-b from-[#86efac] to-[#22c55e] px-3 py-2 text-xs font-black text-[#052e16] shadow-[0_4px_0_#14532d] transition hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <span className="text-lg leading-none">👥</span>
              <span className="hidden sm:inline">
                Bạn bè {friends ? `(${friends.friends.length})` : ""}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Ngăn kéo trang trí mặt tiền ngoài phố (hỗ trợ cuộn ngang snap mượt trên điện thoại) */}
      {editOpen && (
        <div
          data-no-drag
          className="relative z-30 border-t-[3px] border-[#92400e] bg-[#fffbeb]/95 px-3 pt-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md sm:px-5"
          style={{ paddingBottom: "max(0.65rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto max-w-5xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5">
                {EXTERIOR_SLOTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlotTab(s)}
                    className={`shrink-0 cursor-pointer rounded-xl border-2 px-2.5 py-1 text-xs font-black transition ${
                      slotTab === s
                        ? "border-[#9a3412] bg-[#f97316] text-white"
                        : "border-[#e2d4c0] bg-white text-stone-700 hover:bg-amber-50"
                    }`}
                  >
                    {EXTERIOR_SLOT_LABEL[s]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {notice && <span className="text-xs font-extrabold text-rose-700">{notice}</span>}
                {hasChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftExt(savedExt);
                      setNotice(null);
                    }}
                    className="cursor-pointer rounded-xl border-2 border-stone-300 bg-white px-2.5 py-1 text-xs font-black text-stone-700 hover:bg-stone-50"
                  >
                    Hoàn tác
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasChanges || saving}
                  onClick={() => void saveExterior()}
                  className="cursor-pointer rounded-xl border-2 border-[#166534] bg-gradient-to-b from-[#4ade80] to-[#16a34a] px-3.5 py-1 text-xs font-black text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {saving
                    ? "Đang lưu..."
                    : extDiff.cost > 0
                      ? `Lưu (${extDiff.cost.toLocaleString("vi-VN")} vàng)`
                      : "Lưu mặt tiền"}
                </button>
              </div>
            </div>

            <ul className="no-scrollbar flex snap-x snap-proximity flex-nowrap items-center gap-2 overflow-x-auto pb-1">
              {Object.values(EXTERIOR_ITEMS)
                .filter((x) => x.slot === slotTab)
                .map((x) => {
                  const locked = x.unlockLevel > myShop.level;
                  const equipped = draftExt[exteriorSlotKey(slotTab)] === x.id;
                  const owned = savedExt.owned.includes(x.id);
                  return (
                    <li key={x.id} className="shrink-0 snap-start">
                      <button
                        type="button"
                        disabled={locked}
                        title={x.description}
                        onClick={() => !locked && selectExteriorItem(slotTab, x.id)}
                        className={`flex w-[142px] cursor-pointer flex-col items-start gap-1 rounded-2xl border-2 p-2 text-left transition sm:w-[148px] ${
                          locked
                            ? "cursor-not-allowed border-slate-300 bg-slate-100 opacity-60"
                            : equipped
                              ? "border-[#ea580c] bg-amber-100 shadow-sm"
                              : "border-[#e7d8c3] bg-white hover:border-amber-400"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            <span className="size-3.5 rounded-full border border-black/20" style={{ background: x.colors.main }} />
                            <span className="size-3.5 rounded-full border border-black/20" style={{ background: x.colors.top }} />
                            <span className="size-3.5 rounded-full border border-black/20" style={{ background: x.colors.accent }} />
                          </div>
                          <span className="text-[10px] font-black text-emerald-700">+{x.decorBonus}★</span>
                        </div>
                        <div className="line-clamp-1 text-xs font-black text-stone-800">{x.name}</div>
                        <div className="text-[11px] font-bold text-amber-800">
                          {locked
                            ? `🔒 Cấp ${x.unlockLevel}`
                            : equipped
                              ? "✓ Đang chọn"
                              : owned
                                ? "Đã sở hữu"
                                : x.gemPrice && x.gemPrice > 0
                                  ? `💎 ${x.gemPrice}`
                                  : x.price === 0
                                    ? "Miễn phí"
                                    : `🪙 ${x.price}`}
                        </div>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
