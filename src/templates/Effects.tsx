"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { flowerUrl, type Flower } from "./flowers";
import type { Effect } from "./index";

type Particle = { left: number; top: number; size: number; duration: number; delay: number; spin: number; pick: number };

const COUNT: Record<Effect, number> = {
  petals: 16,
  hearts: 12,
  sparkles: 22,
  stars: 40,
  snow: 45,
  leaves: 14,
  fireflies: 18,
  bubbles: 16,
  confetti: 36,
  lanterns: 9,
  gold: 34,
  butterflies: 9,
  balloons: 10,
  blossoms: 8,
  dandelion: 22,
  feathers: 10,
  none: 0,
};

/** [cỡ nhỏ nhất, lớn nhất] (px) và [thời gian ngắn nhất, dài nhất] (giây) theo loại */
const RANGE: Record<Effect, [number, number, number, number]> = {
  petals: [12, 26, 9, 18],
  hearts: [12, 26, 9, 18],
  sparkles: [8, 16, 2, 5],
  stars: [2, 5, 2, 5],
  snow: [3, 8, 8, 16],
  leaves: [16, 28, 10, 18],
  fireflies: [4, 7, 6, 12],
  bubbles: [10, 30, 9, 16],
  confetti: [6, 11, 5, 10],
  lanterns: [20, 34, 18, 30],
  gold: [2, 4, 6, 14],
  butterflies: [18, 30, 14, 24],
  balloons: [22, 38, 14, 24],
  blossoms: [18, 30, 13, 22],
  dandelion: [10, 18, 12, 22],
  feathers: [22, 36, 12, 20],
  none: [0, 0, 0, 0],
};

const CONFETTI = ["var(--fx)", "var(--accent)", "#f9d976", "#f39c9c", "#9fd3c7", "#ffffff"];

/**
 * Lớp hạt hiệu ứng phủ toàn màn hình, không chặn thao tác (pointer-events: none), màu theo --fx.
 * Vị trí ngẫu nhiên chỉ tạo ở trình duyệt để HTML server và client khớp nhau.
 */
const FOLIAGE = new Set<Flower>(["fern", "leaf-dark", "anemone-leaf"]);

export function Effects({ kind, flowers = [] }: { kind: Effect; /** ảnh hoa thật cho effect "blossoms" */ flowers?: Flower[] }) {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (kind === "none") return;
    const r = (min: number, max: number) => min + Math.random() * (max - min);
    const [s0, s1, d0, d1] = RANGE[kind];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chỉ tạo một lần sau khi mount
    setParticles(
      Array.from({ length: COUNT[kind] }, () => ({
        left: r(0, 100),
        top: r(0, 100),
        size: r(s0, s1),
        duration: r(d0, d1),
        delay: -r(0, d1),
        spin: r(-1, 1),
        pick: Math.floor(r(0, 6)),
      })),
    );
  }, [kind]);

  if (kind === "none" || particles.length === 0) return null;
  // Chỉ bông hoa rơi; cành lá rơi trông rối và che chữ
  const blooms = flowers.filter((f) => !FOLIAGE.has(f));

  return (
    <div className="fx-layer pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      {particles.map((p, i) => (
        <ParticleEl key={i} kind={kind} p={p} flowers={blooms} />
      ))}
    </div>
  );
}

function ParticleEl({ kind, p, flowers }: { kind: Effect; p: Particle; flowers: Flower[] }) {
  const base: CSSProperties = {
    left: `${p.left}%`,
    animationDuration: `${p.duration}s`,
    animationDelay: `${p.delay}s`,
  };
  const span = (className: string, style: CSSProperties, children?: ReactNode) => (
    <span className={`absolute block ${className}`} style={{ ...base, ...style }}>
      {children}
    </span>
  );

  switch (kind) {
    case "petals":
      return span("fx-fall -top-10 rounded-[100%_0] opacity-80", {
        width: p.size,
        height: p.size * 0.8,
        background: "linear-gradient(135deg, var(--fx), color-mix(in oklab, var(--fx) 40%, white))",
      });
    case "hearts":
      return span("fx-rise top-0 text-[var(--fx)]", { fontSize: p.size }, "♥");
    case "snow":
      return span("fx-snow -top-4 rounded-full bg-white", {
        width: p.size,
        height: p.size,
        opacity: 0.5 + p.size / 20,
        filter: p.size < 5 ? "blur(1px)" : undefined,
      });
    case "leaves":
      return span(
        "fx-fall -top-10 text-[var(--fx)]",
        { width: p.size, height: p.size },
        <svg viewBox="0 0 24 24" className="h-full w-full" style={{ rotate: `${p.spin * 90}deg` }}>
          <path fill="currentColor" opacity="0.85" d="M4 20c0-9 6-15 16-16-1 10-7 16-16 16z" />
          <path d="M4 20 13 11" stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />
        </svg>,
      );
    case "fireflies":
      return span("fx-firefly rounded-full", {
        top: `${p.top}%`,
        width: p.size,
        height: p.size,
        background: "color-mix(in oklab, var(--fx) 50%, #fff6b0)",
        boxShadow: "0 0 10px 3px color-mix(in oklab, var(--fx) 40%, #fff6b0)",
        ["--wx" as string]: `${p.spin * 60}px`,
      });
    case "bubbles":
      return span("fx-bubble top-0 rounded-full", {
        width: p.size,
        height: p.size,
        border: "1.5px solid color-mix(in oklab, var(--fx) 60%, white)",
        background: "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.7), transparent 40%)",
      });
    case "confetti":
      return span("fx-confetti -top-6", {
        width: p.size,
        height: p.size * 0.45,
        background: CONFETTI[p.pick],
        ["--spin" as string]: `${p.spin * 720}deg`,
      });
    case "lanterns":
      return span("fx-lantern top-0", {
        width: p.size,
        height: p.size * 1.25,
        borderRadius: "40% 40% 30% 30%",
        background: "linear-gradient(180deg, #ffd27a, #f08a24 70%, #c2410c)",
        boxShadow: "0 0 18px 6px rgba(255, 170, 60, 0.45)",
        opacity: 0.9,
      });
    case "gold":
      return span("fx-gold rounded-full", {
        top: `${p.top}%`,
        width: p.size,
        height: p.size,
        background: "var(--fx)",
        boxShadow: "0 0 6px var(--fx)",
      });
    case "butterflies":
      return span(
        "fx-butterfly top-0",
        { width: p.size, height: p.size * 0.8 },
        <>
          <span className="wing wing-l" style={{ animationDelay: `${p.spin * 0.3}s` }} />
          <span className="wing wing-r" style={{ animationDelay: `${p.spin * 0.3}s` }} />
        </>,
      );
    case "balloons":
      return span(
        "fx-balloon top-0",
        { width: p.size, height: p.size * 1.6 },
        <svg viewBox="0 0 20 32" className="h-full w-full">
          <ellipse cx="10" cy="10" rx="9" ry="10" style={{ fill: CONFETTI[p.pick % 4] }} opacity="0.85" />
          <ellipse cx="7" cy="6" rx="2.5" ry="3.5" fill="white" opacity="0.45" />
          <path d="M10 20 l-1.5 2 h3 z" style={{ fill: CONFETTI[p.pick % 4] }} />
          <path d="M10 22 q-2 4 0 6 t0 4" stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" fill="none" />
        </svg>,
      );
    case "blossoms": {
      // Hoa thật rơi xoay chậm; mẫu không có hoa thì dùng cánh hoa vẽ
      const name = flowers.length ? flowers[p.pick % flowers.length] : null;
      if (!name) return span("fx-fall -top-10 rounded-[100%_0] opacity-80", { width: p.size, height: p.size * 0.8, background: "var(--fx)" });
      return span(
        "fx-blossom -top-16",
        { width: p.size, ["--spin" as string]: `${p.spin * 360}deg` },
        // eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh nhỏ trong public/hoa
        <img src={flowerUrl(name)} alt="" className="h-auto w-full drop-shadow-sm" loading="lazy" decoding="async" />,
      );
    }
    case "dandelion":
      return span(
        "fx-dandelion top-0 text-[var(--fx)]",
        { width: p.size, height: p.size * 1.6, ["--wx" as string]: `${p.spin * 80}px` },
        <svg viewBox="0 0 20 32" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.85">
          {Array.from({ length: 9 }, (_, k) => {
            const a = (k / 9) * Math.PI * 2;
            return <line key={k} x1="10" y1="8" x2={10 + Math.cos(a) * 7} y2={8 + Math.sin(a) * 7} />;
          })}
          <path d="M10 8 V30" />
          <circle cx="10" cy="30" r="1" fill="currentColor" />
        </svg>,
      );
    case "feathers":
      return span(
        "fx-feather -top-12 text-[var(--fx)]",
        { width: p.size * 0.5, height: p.size, ["--wx" as string]: `${p.spin * 60}px` },
        <svg viewBox="0 0 12 32" className="h-full w-full" aria-hidden>
          <path d="M6 1C1 8 1 20 6 31 11 20 11 8 6 1z" fill="currentColor" opacity="0.55" />
          <path d="M6 3V31" stroke="currentColor" strokeWidth="0.6" opacity="0.9" />
        </svg>,
      );
    default:
      return span("fx-twinkle text-[var(--fx)]", { top: `${p.top}%`, fontSize: p.size }, kind === "stars" ? "•" : "✦");
  }
}
