"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flowerUrl, type Flower } from "./flowers";
import { Cover, Guest, Hint, LIGHT, Sparkle, useOpening, type OpeningProps } from "./Opening";

/**
 * Màn mở đầu dựng 3D thật bằng WebGL (src/templates/three/*): vật thể có hình khối, chất liệu ảnh chụp thật
 * và ánh sáng, tên được in/ép nhũ thẳng lên giấy. Chữ hướng dẫn và tên khách là HTML phủ bên trên.
 * Three.js chỉ tải khi thiệp dùng màn này. Máy không có WebGL thì dùng `fallback` (bản cũ).
 */

import { CRAFT_DEFAULT, CRAFTS, isLight, type CraftKind } from "./craft-paint";
import { craftInk } from "./CraftOpening";
import type { Kind3D } from "./three/kinds";
import { PALACE_DEFAULT, PALACE_FLOWERS } from "./palace";
import { useInvText } from "./InvLang";
export type { Kind3D };

/** [leaveAt, doneAt] của useOpening, khớp với dòng thời gian trong từng cảnh */
const TIMING: Record<Kind3D, [number, number]> = {
  envelope: [2700, 3400],
  heart: [1700, 2400],
  gift: [2300, 3000],
  curtain: [1700, 2400],
  ringbox: [2400, 3100],
  vinyl: [2700, 3400],
  snowglobe: [2500, 3200],
  lanterns: [2700, 3400],
  silk: [2400, 3100],
  champagne: [2500, 3200],
  balloons: [2500, 3200],
  lacquer: [2700, 3400],
  photos: [2700, 3400],
  foldcard: [2700, 3400],
  doors: [2300, 3000],
  iris: [2000, 2700],
  emboss: [2900, 3600],
  // Lụa, mặt sơn, tờ tranh rời màn hình dần: thiệp bên dưới bắt đầu chạy ngay khi vừa lộ ra
  theu: [1200, 2700],
  kham: [1300, 3000],
  moc: [1300, 2800],
  palace: [1300, 2750],
};

/** Cảnh có chữ tên ở trên, lời mời ở dưới, nền trong suốt (mở ra là thấy chính tấm thiệp) */
const FRAMED: Partial<Record<Kind3D, true>> = { doors: true, iris: true };

/**
 * Cảnh đặt trên khăn bàn màu kem: chữ ở vùng nền sáng dùng mực sẫm + quầng trắng thay cho chữ sáng + bóng tối.
 * top/bottom: dòng chữ trên cùng / lời mời phía dưới nằm trên nền sáng.
 */
const ON_LIGHT: Partial<Record<Kind3D, { top: boolean; bottom: boolean }>> = {
  lacquer: { top: true, bottom: true },
  champagne: { top: false, bottom: true },
};

const DEFAULT_FLOWERS: Flower[] = ["rose-pink", "peony-blush", "anemone-white", "rose-cream"];

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Opening3D({ fallback, ...props }: OpeningProps & { kind: Kind3D; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return <Stage3D {...props} onFail={() => setFailed(true)} />;
}

function Stage3D({
  kind,
  nameFont,
  headingFont,
  groomName,
  brideName,
  dateText,
  guestName,
  coverUrl,
  photoUrls,
  flowers,
  sealFinish,
  emboss,
  craft,
  motifSalt,
  palace,
  onFail,
}: OpeningProps & { kind: Kind3D; onFail: () => void }) {
  const tx = useInvText();
  const { stage, open } = useOpening(...TIMING[kind]);
  const hostRef = useRef<HTMLDivElement>(null);
  /** Khung chứa canvas: mỗi lần dựng cảnh tạo một canvas mới trong đây (xem effect bên dưới) */
  const canvasBox = useRef<HTMLDivElement>(null);
  const api = useRef<{ open(): void; dispose(): void } | null>(null);
  const [ready, setReady] = useState(false);

  // Dựng cảnh một lần khi gắn vào trang; dữ liệu thiệp không đổi trong lúc màn mở đầu hiển thị
  useEffect(() => {
    let disposed = false;
    const host = hostRef.current;
    const box = canvasBox.current;
    if (!host || !box) return;
    // Canvas riêng cho từng lần dựng: React (Strict Mode ở dev) có thể gắn effect hai lần; nếu hai lần dựng dùng chung
    // một canvas thì hai WebGLRenderer chung một ngữ cảnh GL, lần bị hủy vẫn vẽ vài khung và làm lệch trạng thái GL
    // của lần sau (cảnh trắng xóa / đen, hay gặp khi thiệp chạy trong iframe của trang xem thử).
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    canvas.setAttribute("aria-hidden", "true");
    box.appendChild(canvas);
    // Mất ngữ cảnh GL (máy đổi GPU, hết bộ nhớ đồ họa): chuyển sang bản dự phòng thay vì để cảnh hỏng
    const onLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) onFail();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    Promise.resolve()
      .then(() => {
        if (!hasWebGL()) throw new Error("no-webgl");
        return import("./three/run");
      })
      .then((m) =>
        m.run({
          canvas,
          host,
          kind,
          nameFont,
          headingFont,
          data: {
            groomName,
            brideName,
            dateText,
            guestName,
            sealFinish,
            emboss,
            craft,
            motifSalt,
            palace,
            flowers: (flowers?.length ? flowers : kind === "palace" ? PALACE_FLOWERS : DEFAULT_FLOWERS).map(flowerUrl),
            photos: photoUrls?.length ? photoUrls : coverUrl ? [coverUrl] : [],
          },
          onReady: () => !disposed && setReady(true),
        }),
      )
      .then((a) => {
        if (disposed) a.dispose();
        else api.current = a;
      })
      .catch((e) => {
        if (process.env.NODE_ENV !== "production") console.warn("[Opening3D] dùng bản dự phòng:", e);
        if (!disposed) onFail();
      });
    return () => {
      disposed = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      api.current?.dispose();
      api.current = null;
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ dựng một lần
  }, []);

  if (stage === "open") return null;

  const onOpen = () => {
    if (stage !== "closed") return;
    open();
    api.current?.open();
  };

  const closed = stage === "closed";
  // Rèm, cổng: nền trong suốt khi cảnh đã vẽ, để rèm kéo ra / cổng mở là lộ chính tấm thiệp
  // Nghề Việt: lụa tung lên, mặt sơn tan ra, tờ tranh bóc đi cũng lộ thiệp; cửa cung điện mở ra cũng vậy
  const craftKind = CRAFTS.find((c): c is CraftKind => c === kind);
  const ground = craftKind ? (craft ?? CRAFT_DEFAULT[craftKind]).ground : kind === "palace" ? (palace ?? PALACE_DEFAULT).wall : "var(--env)";
  const craftText = (craftKind || kind === "palace") && craftInk(isLight(ground));
  const clears = !!craftText;
  // Chỉ trong suốt từ lúc chạm, để thiệp không lộ ra khi cảnh đang hiện dần
  const bg = (kind === "curtain" || FRAMED[kind] || (clears && !closed)) && ready ? "transparent" : ground;
  const fadeText = `transition-opacity duration-500 ${closed ? "" : "opacity-0"}`;
  const shadow = "[text-shadow:0_1px_14px_rgba(0,0,0,0.55)]";

  return (
    <div
      ref={hostRef}
      className={`fixed inset-0 z-50 overflow-hidden transition-opacity duration-700 ${stage === "leaving" && !clears ? "opacity-0" : ""}`}
      style={{ color: LIGHT, background: bg }}
    >
      {kind === "heart" && <Cover url={coverUrl} opacity="opacity-25" />}
      <div ref={canvasBox} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />
      <button type="button" onClick={onOpen} aria-label={tx.openInvitation} className="absolute inset-0 z-10 cursor-pointer" />

      {craftText ? (
        // Tên, ngày do chính món đồ mang; chữ phủ chỉ còn lời mời và tên khách
        <div
          className={`op-fit pointer-events-none relative z-20 flex h-full flex-col items-center justify-between px-6 pb-[4.5vh] pt-[5vh] text-center ${craftText.cls} ${fadeText}`}
          style={{
            color: craftText.color,
            // Cửa cung điện có phào chỉ, sàn đá sau chữ: phủ màu tường mờ dần ở hai đầu cho dễ đọc
            backgroundImage: kind === "palace" ? `linear-gradient(${ground} 5%, transparent 13%, transparent 74%, ${ground}e6 88%)` : undefined,
          }}
        >
          <p className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.42em]`}>{tx.open3d[kind][0]}</p>
          <div>
            <p className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.28em]`}>{tx.invited}</p>
            <p className={`${nameFont} mt-1 text-[1.7rem] leading-tight`}>{guestName || tx.dearGuest}</p>
            <p className={`${headingFont} pulse-text mt-4 text-[11px] font-semibold uppercase tracking-[0.28em]`}>{tx.open3d[kind][1]}</p>
          </div>
        </div>
      ) : kind === "emboss" ? (
        // Phong bì cách tân: tên, ngày đã in trên giấy; chỉ còn lời mời chạm ở đáy, mực sẫm trên giấy sáng
        <div className={`op-fit pointer-events-none relative z-20 flex h-full flex-col items-center justify-end px-6 pb-[4.5vh] text-center ${fadeText}`}>
          {guestName && (
            <p className={`${headingFont} op-on-light mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-[var(--text)]`}>
              {tx.to2} {guestName}
            </p>
          )}
          <p className={`${headingFont} op-on-light pulse-text text-[11px] font-semibold uppercase tracking-[0.35em] text-[var(--text)]`}>
            {tx.tapToOpenLetter}
          </p>
        </div>
      ) : kind === "curtain" ? (
        <div className={`op-fit pointer-events-none relative z-20 flex h-full flex-col items-center justify-center px-6 text-center ${shadow} ${fadeText}`}>
          <p className={`${headingFont} text-[11px] uppercase tracking-[0.45em]`}>{tx.invitation}</p>
          <Sparkle />
          <h1 className={`${nameFont} text-[clamp(2.4rem,11vw,3rem)] leading-tight text-white sm:text-6xl`}>
            <span className="block">{groomName}</span>
            <span className="my-1 block text-3xl text-white/80">&amp;</span>
            <span className="block">{brideName}</span>
          </h1>
          <p className={`${headingFont} mt-5 tracking-[0.35em] text-white/90`}>{dateText}</p>
          <Guest nameFont={nameFont} guestName={guestName} className="mt-10" />
          <span className="mt-10 rounded-full border border-[var(--accent)] bg-black/25 px-7 py-3 text-sm uppercase tracking-[0.3em] text-white">
            {tx.pullCurtain}
          </span>
        </div>
      ) : kind === "doors" || kind === "iris" ? (
        // Cổng/ống kính: tên ở trên, lời mời ở dưới; giữa để trống cho vật thể. Dải tối mềm trên/dưới để chữ nổi
        <div
          className={`op-fit pointer-events-none relative z-20 flex h-full flex-col items-center justify-between bg-[linear-gradient(rgba(0,0,0,0.5),transparent_30%,transparent_68%,rgba(0,0,0,0.55))] px-6 pb-[6vh] pt-[6vh] text-center ${shadow} ${fadeText}`}
        >
          <div>
            <p className={`${headingFont} op-on-dark text-[11px] font-semibold uppercase tracking-[0.45em]`}>{tx.invitation}</p>
            <h1 className={`${nameFont} mt-3 text-4xl leading-tight text-white sm:text-5xl`}>
              {groomName} <span className="text-white/80">&amp;</span> {brideName}
            </h1>
            <p className={`${headingFont} mt-2 text-sm tracking-[0.35em] text-white/90`}>{dateText}</p>
          </div>
          <div>
            <Guest nameFont={nameFont} guestName={guestName} />
            <Hint>{kind === "iris" ? tx.tapOpenLens : tx.tapOpenGate}</Hint>
          </div>
        </div>
      ) : (
        <div
          className={`op-fit pointer-events-none relative z-20 flex h-full flex-col items-center justify-between px-6 pb-[6vh] pt-[7vh] text-center ${ON_LIGHT[kind] ? "" : shadow} ${fadeText}`}
        >
          <p
            className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.45em] ${ON_LIGHT[kind]?.top ? "op-on-light text-[var(--text)]" : `op-on-dark ${ON_LIGHT[kind] ? shadow : ""}`}`}
          >
            {tx.open3d[kind][0]}
          </p>
          {ON_LIGHT[kind]?.bottom ? (
            <div className="op-on-light">
              <p className={`${headingFont} op-soft text-xs font-semibold uppercase tracking-[0.3em]`}>{tx.invited}</p>
              <p className={`${nameFont} mt-2 text-3xl text-[var(--text)]`}>{guestName || tx.dearGuest}</p>
              <p className={`${headingFont} pulse-text mt-8 text-[11px] font-semibold uppercase tracking-[0.3em] text-[color-mix(in_oklab,var(--accent)_60%,var(--text))]`}>{tx.open3d[kind][1]}</p>
            </div>
          ) : (
            <div>
              <Guest nameFont={nameFont} guestName={guestName} />
              <Hint>{tx.open3d[kind][1]}</Hint>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
