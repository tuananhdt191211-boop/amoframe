"use client";

import { MotifCanvas } from "./Craft";
import { CRAFT_DEFAULT, isLight, type CraftKind } from "./craft-paint";
import { useInvText } from "./InvLang";
import { useOpening, type OpeningProps } from "./Opening";
import "./craft.css";

/** Mực chữ hướng dẫn đặt trên nền của món đồ: sẫm trên lụa / giấy sáng, ngà trên nền tối */
export const craftInk = (light: boolean) => (light ? { color: "#3a2418", cls: "op-on-light" } : { color: "#f6e7cb", cls: "op-on-dark" });

/** Bản dự phòng của bốn màn "Nghề Việt" khi máy không có WebGL: cùng hoa văn, cùng chất liệu, vẽ phẳng */
export function CraftFallback({ kind, craft, motifSalt, nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps & { kind: CraftKind }) {
  const tx = useInvText();
  const { stage, open } = useOpening(500, 1400);
  if (stage === "open") return null;
  const colors = craft ?? CRAFT_DEFAULT[kind];
  const ink = craftInk(isLight(colors.ground));
  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden transition-opacity duration-1000 ${stage === "leaving" ? "opacity-0" : ""}`}
      style={{ background: colors.ground, color: ink.color }}
    >
      <button type="button" onClick={open} aria-label={tx.openInvitation} className="absolute inset-0 z-10 cursor-pointer" />
      <div className={`op-fit relative flex h-full flex-col items-center justify-center px-4 text-center ${ink.cls}`}>
        <p className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.4em]`}>{tx.invitation}</p>
        <div className="relative mt-4 w-[min(92vw,22rem)]" style={{ aspectRatio: "100 / 142" }}>
          <MotifCanvas kind={kind} colors={colors} seed={{ groom: groomName, bride: brideName, date: dateText, salt: motifSalt }} shape="frame" className="absolute inset-0 h-full w-full" />
          <h1 className={`${nameFont} absolute inset-x-[20%] top-[27%] text-[2rem] leading-tight`}>
            <span className="block">{groomName}</span>
            <span className="block text-2xl">&amp;</span>
            <span className="block">{brideName}</span>
            <span className={`${headingFont} mt-2 block text-xs font-semibold tracking-[0.2em]`}>{dateText}</span>
          </h1>
        </div>
        <p className="mt-3 text-sm">{guestName ? `${tx.to2} ${guestName}` : tx.dearGuest}</p>
        <p className={`${headingFont} pulse-text mt-5 text-[11px] font-semibold uppercase tracking-[0.3em]`}>{tx.open3d[kind][1]}</p>
      </div>
    </div>
  );
}
