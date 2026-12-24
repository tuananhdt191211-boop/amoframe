"use client";

import { useEffect, useRef, useState } from "react";
import { useTr } from "@/components/useSiteLang";

/**
 * Nhạc nền lá thư. `start` phải gọi ngay trong cú chạm mở thư (iOS chỉ cho phát trong cú chạm), nhạc to dần trong 2 giây.
 * Chuyển sang app khác thì tạm dừng, quay lại thì phát tiếp.
 */
export function useLetterMusic(src: string | null) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    let resume = false;
    const onVis = () => {
      if (document.hidden) {
        resume = !a.paused;
        a.pause();
      } else if (resume) a.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      a.pause();
    };
  }, [src]);

  const start = () => {
    const a = audio.current;
    if (!a || started) return;
    setStarted(true);
    a.volume = 0;
    a.play().catch(() => {}); // bị chặn thì người nhận tự bấm nút nhạc
    const t0 = performance.now();
    const up = () => {
      a.volume = Math.min(1, (performance.now() - t0) / 2000);
      if (a.volume < 1) setTimeout(up, 60);
    };
    up();
  };

  const node = src ? (
    <>
      <audio ref={audio} src={src} loop preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      {started && <Toggle playing={playing} onClick={() => (playing ? audio.current?.pause() : void audio.current?.play().catch(() => {}))} />}
    </>
  ) : null;
  return { start, node };
}

function Toggle({ playing, onClick }: { playing: boolean; onClick: () => void }) {
  const tr = useTr();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={playing ? tr("Tắt nhạc", "Mute music") : tr("Bật nhạc", "Play music")}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[70] grid h-11 w-11 place-items-center rounded-full bg-white/90 text-stone-800 shadow-md ring-1 ring-black/10"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M9 18V6l10-2v12" />
        <circle cx="6.5" cy="18" r="2.5" />
        <circle cx="16.5" cy="16" r="2.5" />
        {!playing && <path d="M4 4l16 17" />}
      </svg>
    </button>
  );
}
