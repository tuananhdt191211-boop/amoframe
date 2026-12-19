"use client";

import { useEffect, useRef, useState } from "react";
import { useInvText } from "./InvLang";
import { useOpening } from "./Opening";

/**
 * Màn mở thiệp bằng video của chính cặp đôi (Wedding.openingVideoKey, gói có PLANS.videoOpening).
 * Video MP4 H.264 đã nén sẵn (≤15 giây, không tiếng) chạy lặp toàn màn hình; tên hai bạn và ngày cưới
 * hiện dần trên video; chạm bất kỳ đâu để mở: video phóng nhẹ và mờ đi, thiệp hiện ra (nhạc bắt đầu nhờ OPEN_EVENT).
 * Máy bật "giảm chuyển động" hoặc "tiết kiệm dữ liệu": chỉ hiện ảnh chờ (poster), không tải video.
 * Thay cho `Opening` của mẫu; CSS (lớp ov-*) ở cuối extras.css.
 */
export function OpeningVideo({
  src,
  poster,
  nameFont,
  headingFont,
  groomName,
  brideName,
  dateText,
  guestName,
}: {
  src: string;
  poster?: string;
  nameFont: string;
  headingFont: string;
  groomName: string;
  brideName: string;
  dateText: string;
  guestName?: string;
}) {
  const tx = useInvText();
  const { stage, open } = useOpening(700, 1500);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  // Chỉ tải và chạy video sau khi gắn vào trang (server không biết cài đặt của máy khách);
  // không chạy được (tiết kiệm dữ liệu, giảm chuyển động, trình duyệt chặn) thì ảnh chờ vẫn hiện
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.preload = "auto";
    el.play().catch(() => {});
  }, []);

  if (stage === "open") return null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={tx.openInvitation}
      onClick={open}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
      className={`ov fixed inset-0 z-50 cursor-pointer overflow-hidden bg-black text-white ${stage !== "closed" ? "is-open" : ""} ${ready ? "is-ready" : ""}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh chờ đã nén sẵn (webp) */}
      {poster && <img src={poster} alt="" className="ov-media absolute inset-0 h-full w-full object-cover" />}
      <video
        ref={video}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        onPlaying={() => setReady(true)}
        className="ov-media ov-video absolute inset-0 h-full w-full object-cover"
      />
      <div className="ov-shade absolute inset-0" aria-hidden />

      <div className="op-fit ov-content absolute inset-x-0 bottom-0 flex flex-col items-center px-6 pb-[max(3rem,env(safe-area-inset-bottom))] text-center">
        <p className={`${headingFont} ov-in op-on-dark text-[11px] font-semibold uppercase tracking-[0.42em]`} style={{ animationDelay: "0.3s" }}>
          {tx.invitation}
        </p>
        <p className={`${nameFont} ov-in op-on-dark mt-5 text-[clamp(2.4rem,12vw,4.5rem)] leading-[1.05]`} style={{ animationDelay: "0.6s" }}>
          {groomName}
          <span className="op-accent block py-1 text-[0.6em] italic">&amp;</span>
          {brideName}
        </p>
        <span className="ov-rule ov-in mt-6" style={{ animationDelay: "1s" }} aria-hidden />
        <p className="ov-in op-on-dark mt-4 text-sm font-semibold tracking-[0.3em]" style={{ animationDelay: "1.1s" }}>
          {dateText}
        </p>
        <p className="ov-in op-on-dark mt-8 text-[11px] font-semibold uppercase tracking-[0.3em]" style={{ animationDelay: "1.4s" }}>
          {tx.invited}
        </p>
        <p className={`${nameFont} ov-in op-on-dark mt-1.5 text-2xl`} style={{ animationDelay: "1.5s" }}>
          {guestName || tx.dearGuest}
        </p>
        <span className="ov-in ov-btn mt-8" style={{ animationDelay: "1.9s" }}>
          {tx.openInvitation}
        </span>
      </div>
    </div>
  );
}
