"use client";

import { useEffect, useRef, useState } from "react";
import { parseFit } from "@/lib/section-photos";
import { beVietnam } from "./fonts";
import { useInvText } from "./InvLang";
import { nameFit } from "./name-fit";
import { useOpening, type OpeningProps } from "./Opening";
import "./shot.css";

/**
 * Bốn màn mở "Ảnh cưới": lấy chính ảnh bìa của hai bạn làm nhân vật chính.
 * laynet (lấy nét), nang (nắng qua cửa sổ), voan (lụa mỏng) vẽ bằng shader (shot-gl.ts);
 * khe (khe ảnh) thuần CSS, cũng là bản dự phòng của ba màn kia khi máy không có WebGL2 hoặc ảnh không tải được.
 */
export type ShotKind = "laynet" | "nang" | "khe" | "voan";

/** [leaveAt, doneAt] của useOpening: lúc thiệp bên dưới bắt đầu chạy, lúc gỡ màn mở; khớp SHOT_OPEN */
const TIMING: Record<ShotKind, [number, number]> = {
  laynet: [1500, 2300],
  nang: [1550, 2350],
  khe: [1350, 2150],
  voan: [500, 2000],
};

export function ShotOpening(props: OpeningProps & { kind: ShotKind }) {
  const { kind, nameFont, groomName, brideName, dateText, guestName, coverUrl } = props;
  const tx = useInvText();
  const { stage, open } = useOpening(...TIMING[kind]);
  const host = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ open(): void; dispose(): void } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "plain">(kind === "khe" || !coverUrl ? "plain" : "loading");
  const [darkSilk, setDarkSilk] = useState(false);

  useEffect(() => {
    if (kind === "khe" || !coverUrl || !host.current || !box.current) return;
    let disposed = false;
    const fail = () => !disposed && setState("plain");
    // Mỗi lần dựng một canvas riêng (React Strict Mode gắn effect hai lần, xem Opening3D)
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("webglcontextlost", fail);
    box.current.appendChild(canvas);
    const { url, fit } = parseFit(coverUrl);
    const el = host.current;
    import("./shot-gl")
      .then((m) => m.runShot({ canvas, host: el, kind, photo: url, fit, onReady: () => !disposed && setState("ready") }))
      .then((a) => {
        if (disposed) a.dispose();
        else {
          api.current = a;
          setDarkSilk(a.dark);
        }
      })
      .catch((e) => {
        if (process.env.NODE_ENV !== "production") console.warn("[ShotOpening] dùng bản Khe ảnh:", e);
        fail();
      });
    return () => {
      disposed = true;
      api.current?.dispose();
      api.current = null;
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ dựng một lần, dữ liệu thiệp không đổi trong lúc mở
  }, []);

  if (stage === "open") return null;

  const closed = stage === "closed";
  const plain = state === "plain";
  const names = [groomName, brideName];
  const date = dateText.replaceAll(" ", "");
  const guest = guestName ? `${tx.to2} ${guestName}` : tx.dearGuest;
  const hint = plain && kind !== "khe" ? tx.tapToOpenLetter : tx.open3d[kind][1];
  const size = (max: string, room: string) => ({ fontSize: nameFit(names, max, room) });
  const lines = names.map((s, i) => (
    <span key={i} className="block whitespace-nowrap">
      {s}
    </span>
  ));

  return (
    <div
      ref={host}
      data-kind={plain ? "khe" : kind}
      className={`sh ${closed ? "" : "is-open"} ${stage === "leaving" ? "is-leaving" : ""} ${state === "loading" ? "is-loading" : ""} ${darkSilk ? "is-dark" : ""} ${beVietnam.className} fixed inset-0 z-50 overflow-hidden`}
    >
      {plain ? (
        <>
          <span className="sh-slit" aria-hidden>
            {coverUrl ? <Shot src={coverUrl} /> : <span className="sh-blank" />}
          </span>
          <div className="sh-text sh-khe">
            <h1 className={nameFont} style={size("min(11.8cqw, 3.4rem)", "min(100cqw, 32rem) - 3rem")}>
              {lines}
            </h1>
            <p>{date}</p>
          </div>
        </>
      ) : (
        <div ref={box} className="sh-canvas" />
      )}
      {!plain && kind === "nang" && (
        <div className="sh-text sh-card">
          <h1 className={nameFont} style={size("calc(var(--cw) * 0.118)", "var(--cw) * 0.84")}>
            {lines}
          </h1>
          <p>{date}</p>
        </div>
      )}
      {!plain && (kind === "voan" || kind === "laynet") && (
        <div className="sh-text sh-lua">
          <h1 className={nameFont} style={size("min(13.6cqw, 4.6rem)", "min(100cqw, 40rem) - 3rem")}>
            {lines}
          </h1>
          <p>{date}</p>
        </div>
      )}
      <div className="sh-text sh-foot">
        <span className="min-w-0 truncate">{guest}</span>
        <span className="shrink-0 opacity-75">{hint}</span>
      </div>
      <button
        type="button"
        onClick={() => {
          if (!closed) return;
          open();
          api.current?.open();
        }}
        aria-label={tx.openInvitation}
        className="absolute inset-0 z-10 cursor-pointer"
      />
    </div>
  );
}

function Shot({ src }: { src: string }) {
  const { url, fit } = parseFit(src);
  const pos = fit ? `${fit.focalX}% ${fit.focalY}%` : "50% 25%";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ảnh đã được nén sẵn ở server
    <img src={url} alt="" className="sh-photo" style={{ objectPosition: pos, transformOrigin: pos, scale: fit && fit.zoom !== 1 ? String(fit.zoom) : undefined }} />
  );
}
