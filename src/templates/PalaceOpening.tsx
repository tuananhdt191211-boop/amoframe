"use client";

import type { CSSProperties } from "react";
import { isLight } from "./craft-paint";
import { craftInk } from "./CraftOpening";
import { GildedArch } from "./HeroPalace";
import { useInvText } from "./InvLang";
import { useOpening, type OpeningProps } from "./Opening";
import { PALACE_DEFAULT } from "./palace";
import "./palace.css";

/** Bản dự phòng của màn "Cửa cung điện" khi máy không có WebGL: hai cánh tường mở sang hai bên, tên nằm trong khung vòm vàng */
export function PalaceFallback({ palace, motifSalt, flowers, nameFont, headingFont, groomName, brideName, dateText, guestName }: OpeningProps) {
  const tx = useInvText();
  const { stage, open } = useOpening(500, 1500);
  if (stage === "open") return null;
  const { wall, gold } = palace ?? PALACE_DEFAULT;
  const ink = craftInk(isLight(wall));
  const opened = stage !== "closed";
  return (
    <div className="fixed inset-0 z-50 overflow-hidden" style={{ color: ink.color, "--wall": wall, "--gilt": gold } as CSSProperties}>
      {([-1, 1] as const).map((s) => (
        <span
          key={s}
          aria-hidden
          className={`pl-wall pl-leaf absolute inset-y-0 w-1/2 transition-transform duration-1000 ${s < 0 ? "left-0" : "right-0"}`}
          style={{ transform: opened ? `translateX(${s * 100}%)` : undefined }}
        />
      ))}
      <button type="button" onClick={open} aria-label={tx.openInvitation} className="absolute inset-0 z-10 cursor-pointer" />
      <div className={`op-fit relative flex h-full flex-col items-center justify-center px-4 text-center transition-opacity duration-500 ${ink.cls} ${opened ? "opacity-0" : ""}`}>
        <p className={`${headingFont} text-[11px] font-semibold uppercase tracking-[0.4em]`}>{tx.invitation}</p>
        <GildedArch seed={{ groom: groomName, bride: brideName, date: dateText, salt: motifSalt }} flowers={flowers} className="mt-1 w-[min(92vw,22rem)]">
          <div className="flex h-full flex-col items-center justify-center bg-[#fbf5ea] px-3 pb-[18%] text-[#402d1d] [text-shadow:none]">
            <h1 className={`${nameFont} text-[1.9rem] leading-tight`}>
              <span className="block">{groomName}</span>
              <span className="block text-2xl text-[#8a5f1f]">&amp;</span>
              <span className="block">{brideName}</span>
            </h1>
            <p className={`${headingFont} mt-3 text-xs font-semibold tracking-[0.2em]`}>{dateText}</p>
          </div>
        </GildedArch>
        <p className="relative z-[1] mt-9 text-sm">{guestName ? `${tx.to2} ${guestName}` : tx.dearGuest}</p>
        <p className={`${headingFont} pulse-text mt-5 text-[11px] font-semibold uppercase tracking-[0.3em]`}>{tx.open3d.palace[1]}</p>
      </div>
    </div>
  );
}
