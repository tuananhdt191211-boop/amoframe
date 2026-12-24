"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { T } from "@/components/T";
import { PALETTES, artOf, type CardTemplate, type LetterText, type PaletteKey } from "./catalog";
import { HANDS } from "./fonts";
import { introArt, introOf, type IntroKind } from "./intro";

/**
 * Màn mở thư 3D (WebGL, src/templates/three) của từng mẫu: cảnh theo bộ hình và kiểu giấy (intro.ts), màu, hình, nét chữ lấy từ mẫu.
 * Three.js chỉ tải khi mở trang này. Máy không có WebGL, cảnh lỗi hay tải quá lâu thì hiện `fallback` (ảnh lá thư niêm sáp).
 */

/** Mili giây từ lúc chạm đến khi mờ sang lá thư, khớp dòng thời gian trong từng cảnh */
const LEAVE: Record<IntroKind, number> = { heart: 1450, vinyl: 2700, balloons: 2500, gift: 2300, snowglobe: 2500, lanterns: 2800, cake: 3100, bouquet: 2650, flight: 2150 };

const HINT: Record<IntroKind, [string, string]> = {
  heart: ["Chạm vào trái tim", "Tap the heart"],
  vinyl: ["Chạm để đặt kim đĩa", "Tap to drop the needle"],
  balloons: ["Chạm để thả bóng bay", "Tap to release the balloons"],
  gift: ["Chạm để mở hộp quà", "Tap to open the gift"],
  snowglobe: ["Chạm để lắc quả cầu", "Tap to shake the globe"],
  lanterns: ["Chạm để thả đèn trời", "Tap to release the lantern"],
  cake: ["Chạm để thổi nến", "Tap to blow out the candles"],
  bouquet: ["Chạm để hoa nở", "Tap to make it bloom"],
  flight: ["Chạm để bay lên", "Tap to take off"],
};

/** Cảnh ban ngày, nền sáng: chữ mực sẫm có quầng trắng */
const DAY = new Set<IntroKind>(["bouquet", "balloons", "flight"]);

/** Màu không gian quanh vật: ban ngày sáng theo mặt bàn của mẫu, còn lại tối và đậm theo màu mẫu; trời đêm luôn ngả xanh hoặc tím */
function envOf(kind: IntroKind, key: PaletteKey, day: boolean) {
  const p = PALETTES[key];
  if (day) return `color-mix(in oklab, ${p.desk} 70%, #fff)`;
  if (kind === "gift") return `color-mix(in oklab, ${p.desk} 50%, ${p.accent})`;
  if (kind === "flight" && ["kem", "nude", "vang", "than", "dao"].includes(key)) return "#1c2850";
  if (kind === "flight" && ["do", "tet", "thong"].includes(key)) return "#46163c";
  return `color-mix(in oklab, ${p.deep} 72%, ${p.accent})`;
}

export function LetterIntro({ template, text, onTap, onOpen, fallback }: { template: CardTemplate; text: LetterText; /** ngay trong cú chạm, trước khi cảnh chạy */ onTap: () => void; onOpen: () => void; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return <Scene template={template} text={text} onTap={onTap} onOpen={onOpen} onFail={() => setFailed(true)} />;
}

function Scene({ template, text, onTap, onOpen, onFail }: { template: CardTemplate; text: LetterText; onTap: () => void; onOpen: () => void; onFail: () => void }) {
  const [stage, setStage] = useState<"wait" | "play" | "gone">("wait");
  const [ready, setReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ open(): void; dispose(): void } | null>(null);
  /** Khách chạm trước khi cảnh vẽ xong: mở ngay khi xong */
  const early = useRef(false);
  const kind = introOf(template);
  const p = PALETTES[template.palette];
  const hand = HANDS[template.hand];
  const day = DAY.has(kind) && !(kind === "flight" && (template.layout === "dem" || artOf(template).fx === "stars"));

  // Mờ hẳn rồi mới gỡ khỏi trang (và giải phóng WebGL)
  const [removed, setRemoved] = useState(false);
  const play = () => {
    setStage("play");
    api.current?.open();
    setTimeout(() => {
      setStage("gone");
      onOpen();
      setTimeout(() => setRemoved(true), 900);
    }, LEAVE[kind]);
  };

  // Dựng cảnh một lần; canvas mới cho mỗi lần gắn vì React có thể gắn effect hai lần (xem Opening3D)
  useEffect(() => {
    let off = false;
    const el = host.current;
    const holder = box.current;
    if (!el || !holder) return;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    canvas.setAttribute("aria-hidden", "true");
    holder.appendChild(canvas);
    const fail = (e?: unknown) => {
      if (off) return;
      if (process.env.NODE_ENV !== "production" && e) console.warn("[LetterIntro] dùng bản dự phòng:", e);
      onFail();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      fail();
    };
    canvas.addEventListener("webglcontextlost", lost);
    const slow = setTimeout(fail, process.env.NODE_ENV === "production" ? 12_000 : 60_000);
    import("@/templates/three/run")
      .then((m) =>
        m.run({
          canvas,
          host: el,
          kind,
          nameFont: hand.title,
          headingFont: hand.body,
          data: {
            groomName: text.toName,
            brideName: "",
            dateText: "",
            note: { from: text.fromName, paper: template.layout, deep: p.deep },
            flowers: introArt(template),
            photos: [],
          },
          onReady: () => {
            clearTimeout(slow);
            if (!off) setReady(true);
          },
        }),
      )
      .then((a) => {
        if (off) return a.dispose();
        api.current = a;
        if (early.current) play();
      })
      .catch(fail);
    return () => {
      off = true;
      clearTimeout(slow);
      canvas.removeEventListener("webglcontextlost", lost);
      api.current?.dispose();
      api.current = null;
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ dựng một lần, nội dung không đổi khi màn mở đang hiện
  }, []);

  if (removed) return null;

  const vars = {
    // Trái tim nâu, xanh lá hay xám nhìn không ra trái tim: các màu đó dùng đỏ ấm
    "--accent": kind === "heart" && ["kem", "vang", "la", "than"].includes(template.palette) ? "#b8324a" : p.accent,
    "--env": envOf(kind, template.palette, day),
    "--surface": p.paper,
    "--paper": p.paper,
    "--text": p.ink,
    "--seal": p.accent,
  } as CSSProperties;
  const fade = `transition-opacity duration-500 ${stage === "wait" ? "" : "opacity-0"}`;

  return (
    <div ref={host} data-intro={kind} data-ready={ready || undefined} className={`li ${day ? "li-day" : ""} ${stage === "gone" ? "is-gone" : ""}`} style={vars}>
      <div ref={box} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "" : "opacity-0"}`} />
      <div className={`li-text ${fade}`}>
        <p className="li-top text-xs font-semibold uppercase tracking-[0.3em]"><T vi="Có một lá thư gửi bạn" en="A letter for you" /></p>
        <p className="li-hint text-sm font-semibold tracking-wide"><T vi={HINT[kind][0]} en={HINT[kind][1]} /></p>
      </div>
      <button
        type="button"
        disabled={stage !== "wait"}
        onClick={() => {
          onTap();
          if (api.current) play();
          else early.current = true;
        }}
        className="li-tap"
      >
        <span className="sr-only"><T vi={`Mở thư gửi ${text.toName}`} en={`Open the letter for ${text.toName}`} /></span>
      </button>
    </div>
  );
}
