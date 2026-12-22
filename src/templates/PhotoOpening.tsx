"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useInvText } from "./InvLang";
import { useOpening } from "./Opening";
import type { PhotoOpeningSpec } from "./photo-openings";

/** Thời gian (ms) màn mờ dần sang thiệp, sau khi phong bì đã mở */
const FADE = 900;
/** Không có video: phóng vào con dấu, lóe sáng rồi rời đi */
const ZOOM = 1250;

/**
 * Màn mở thiệp bằng ảnh thật (photo-openings.ts): phong bì chụp / dựng thật trên nền vải,
 * tên hai bạn ở khoảng trống phía trên, ngày cưới và tên khách phía dưới.
 * Lúc chờ: máy quay đẩy rất chậm, một vệt sáng lướt qua giấy, con dấu lấp lánh vài lần (không chạy mãi).
 * Chạm: có video thì chạy video mở phong bì rồi mờ sang thiệp; không có (hay video chưa tải kịp)
 * thì phóng vào con dấu và lóe sáng màu nền thiệp. Giảm chuyển động: chỉ mờ dần.
 * CSS (lớp po-*) ở cuối extras.css.
 */
export function PhotoOpening({
  spec,
  nameFont,
  headingFont,
  groomName,
  brideName,
  dateText,
  guestName,
}: {
  spec: PhotoOpeningSpec;
  nameFont: string;
  headingFont: string;
  groomName: string;
  brideName: string;
  dateText: string;
  guestName?: string;
}) {
  const tx = useInvText();
  const { stage, begin, leave } = useOpening(0, FADE);
  const video = useRef<HTMLVideoElement>(null);
  const left = useRef(false);
  const [mode, setMode] = useState<"zoom" | "video" | null>(null);

  const exit = () => {
    if (left.current) return;
    left.current = true;
    leave();
  };

  // Tải trước video mở phong bì (không tự chạy) để cú chạm phát được ngay
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) el.preload = "auto";
  }, []);

  const onOpen = () => {
    if (stage !== "closed") return;
    begin();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = video.current;
    if (reduced) {
      setMode("zoom");
      exit();
      return;
    }
    // Video đã có đủ dữ liệu: chạy nó; chưa tải kịp thì dùng hiệu ứng phóng để khách không phải chờ
    if (el && el.readyState >= 3) {
      setMode("video");
      el.play().catch(() => {
        setMode("zoom");
        setTimeout(exit, ZOOM);
      });
      // Phòng khi video treo giữa chừng
      setTimeout(exit, ((el.duration || 6) + 1.5) * 1000);
    } else {
      setMode("zoom");
      setTimeout(exit, ZOOM);
    }
  };

  if (stage === "open") return null;

  const vars = {
    "--et": spec.envelope.top / 100,
    "--eb": spec.envelope.bottom / 100,
    "--sx": `${spec.seal.x}%`,
    "--sy": `${spec.seal.y}%`,
    "--ss": `${spec.seal.size}%`,
    "--po-bg": spec.backdrop,
    "--po-accent": spec.accent,
  } as CSSProperties;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={tx.openInvitation}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen()}
      style={vars}
      className={`po ${spec.ink === "dark" ? "po-ink-dark" : ""} fixed inset-0 z-50 cursor-pointer overflow-hidden ${stage !== "closed" ? "is-open" : ""} ${mode ? `is-${mode}` : ""} ${stage === "leaving" ? "is-leaving" : ""}`}
    >
      {/* Nền ngoài khung ảnh: chính ảnh đó, phóng to và làm mờ như vải ngoài tiêu cự */}
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã tối ưu sẵn */}
      <img src={spec.still} alt="" aria-hidden className="po-back" />
      <div className="po-stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã tối ưu sẵn */}
        <img src={spec.still} alt="" className="po-still" />
        {spec.video && (
          <video
            ref={video}
            src={spec.video}
            muted
            playsInline
            preload="none"
            onEnded={exit}
            onError={() => setMode((m) => (m === "video" ? "zoom" : m))}
            className="po-video"
          />
        )}
        <span className="po-sheen" aria-hidden />
        <span className="po-seal" aria-hidden />
        <span className="po-flash" aria-hidden />
      </div>

      <div className="po-top op-fit">
        <p className={`${headingFont} po-in text-[11px] font-semibold uppercase tracking-[0.42em]`} style={{ animationDelay: "0.4s" }}>
          {tx.invitation}
        </p>
        <p className={`${nameFont} po-in po-names mt-3`} style={{ animationDelay: "0.7s" }}>
          {groomName}
          <span className="po-amp">&amp;</span>
          {brideName}
        </p>
      </div>

      <div className="po-bottom op-fit">
        <span className="po-rule po-in" style={{ animationDelay: "1.1s" }} aria-hidden />
        <p className="po-in mt-3 text-sm font-semibold tracking-[0.32em]" style={{ animationDelay: "1.2s" }}>
          {dateText}
        </p>
        <p className="po-in mt-6 text-[11px] font-semibold uppercase tracking-[0.3em] opacity-90" style={{ animationDelay: "1.5s" }}>
          {tx.invited}
        </p>
        <p className={`${nameFont} po-in mt-1 text-[1.65rem] leading-tight`} style={{ animationDelay: "1.6s" }}>
          {guestName || tx.dearGuest}
        </p>
        <p className="po-in po-hint mt-6 text-[11px] font-semibold uppercase tracking-[0.3em]" style={{ animationDelay: "2s" }}>
          {spec.hint === "letter" ? tx.tapWaxLetter : tx.tapWaxSeal}
        </p>
      </div>
    </div>
  );
}
