"use client";
/* eslint-disable @next/next/no-img-element -- ảnh chờ đã nén sẵn trong public/phim */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FILMS, type FilmId, type FilmSpec } from "./films";

/**
 * Một thước phim mở thiệp trong trang site: tự chạy một lần khi cuộn tới, dừng ở khung cuối, chạy lại khi rê chuột / chạm
 * hoặc khi cuộn đi rồi quay lại. Không lặp vô hạn. Máy bật "giảm chuyển động" hoặc chặn tự phát thì thấy ảnh chờ.
 * Khung ngoài (className) quyết định kích thước; phim luôn phủ kín và canh vật vào giữa.
 * `children`: nội dung in lên chỗ trống của vật (tờ thiệp, ô ảnh…), theo FILMS[id].print.
 */
export function Film({ id, className = "", delay = 0, eager = false, children }: { id: FilmId; className?: string; delay?: number; eager?: boolean; children?: ReactNode }) {
  const spec: FilmSpec = FILMS[id];
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [on, setOn] = useState(false);
  const [printed, setPrinted] = useState(false);
  const print = spec.print;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    // Tải phim khi sắp cuộn tới; chạy khi thấy hơn một nửa; ra khỏi màn hình thì tua về đầu cho lần sau
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "500px 200px" });
    const play = new IntersectionObserver(
      (list) => {
        const e = list[list.length - 1];
        const v = video.current;
        if (!v) return;
        window.clearTimeout(timer);
        if (e.intersectionRatio >= 0.5) {
          if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          timer = window.setTimeout(() => v.play().catch(() => {}), delay);
        } else if (!e.isIntersecting) {
          v.pause();
          v.currentTime = 0;
          setPrinted(false);
        }
      },
      { threshold: [0, 0.5] },
    );
    load.observe(el);
    play.observe(el);
    return () => {
      window.clearTimeout(timer);
      load.disconnect();
      play.disconnect();
    };
  }, [delay]);

  const replay = () => {
    const v = video.current;
    if (!v || (!v.paused && !v.ended)) return;
    if (v.ended) v.currentTime = 0;
    setPrinted(false);
    v.play().catch(() => {});
  };

  return (
    <div ref={box} className={`mo-film ${className}`} style={{ "--focus": spec.focus } as CSSProperties} onPointerEnter={(e) => e.pointerType === "mouse" && replay()} onClick={replay} aria-hidden>
      <div className="mo-film-frame">
        <img src={`/phim/${id}.webp`} alt="" width={720} height={1280} loading={eager ? "eager" : "lazy"} decoding="async" />
        <video
          ref={video}
          // Địa chỉ phim chỉ gắn khi sắp cần: trang có nhiều phim không tải tất cả ngay
          src={near ? `/mo-thiep/${id}/open.mp4` : undefined}
          muted
          playsInline
          preload="auto"
          data-on={on || undefined}
          onPlaying={() => setOn(true)}
          onTimeUpdate={(e) => print && setPrinted(e.currentTarget.currentTime >= print.at)}
        />
        {print && children && (
          <div
            className={`mo-film-print ${print.round ? "is-round" : ""}`}
            data-on={printed || undefined}
            style={{ left: `${print.x - print.w / 2}%`, top: `${print.y - print.h / 2}%`, width: `${print.w}%`, height: `${print.h}%` }}
          >
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
