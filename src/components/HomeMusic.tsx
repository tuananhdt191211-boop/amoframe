"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { randomTrack } from "@/lib/home-playlist";
import type { PlayerTrack } from "@/lib/tracks";
import { Icon } from "./MenuIcon";

const LAST = "amoframe-home-last";
const MUTED = "amoframe-home-muted";

function remember(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* optional in private browsing */ }
}

export function HomeMusic({ tracks, lang }: { tracks: PlayerTrack[]; lang: "vi" | "en" }) {
  const audio = useRef<HTMLAudioElement>(null);
  const autoStartDone = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState("");
  const en = lang === "en";

  useLayoutEffect(() => {
    const player = audio.current;
    if (!player) return;
    let previous = null;
    let muted = false;
    try {
      previous = localStorage.getItem(LAST);
      muted = localStorage.getItem(MUTED) === "1";
    } catch { /* Storage is optional in private browsing. */ }
    const track = randomTrack(tracks, previous);
    autoStartDone.current = muted;
    player.preload = muted ? "none" : "auto";
    player.src = track.src;

    // Attempt playback during hydration. Keep retrying on eligible gestures until
    // playback actually starts (Safari may reject pointerup but allow click).
    const start = () => {
      if (!autoStartDone.current && player.paused) void player.play().catch(() => {});
    };
    const retry = (event: Event) => {
      if (autoStartDone.current || !event.isTrusted) return;
      if (event instanceof MouseEvent && event.button !== 0) return;
      if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.altKey || event.ctrlKey || event.key === "Escape")) return;
      if (event.target instanceof Element && event.target.closest("[data-home-audio], dialog, [aria-haspopup=dialog]")) return;
      start();
    };
    const pause = () => {
      autoStartDone.current = true;
      player.pause();
    };
    const onPlay = () => {
      autoStartDone.current = true;
      remember(LAST, track.id);
      setTitle(track.title);
    };
    player.addEventListener("playing", onPlay);
    const gestures = ["pointerup", "touchend", "click", "keydown"];
    for (const type of gestures) document.addEventListener(type, retry, { capture: true, passive: true });
    start();
    window.addEventListener("pagehide", pause);
    window.addEventListener("amoframe:viewer", pause);
    return () => {
      player.removeEventListener("playing", onPlay);
      for (const type of gestures) document.removeEventListener(type, retry, true);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("amoframe:viewer", pause);
      pause();
      player.removeAttribute("src");
      player.load();
    };
  }, [tracks]);

  if (!tracks.length) return null;
  const label = playing ? (en ? "Pause home music" : "Tắt nhạc trang chủ") : (en ? "Play home music" : "Bật nhạc trang chủ");
  return (
    <div data-home-audio className="above-tabbar fixed bottom-5 left-4 z-30">
      <audio ref={audio} loop preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" title={title || label} aria-label={label} aria-pressed={playing}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-black/10 bg-white/95 px-3 text-sm font-medium text-[#78172b] shadow-md"
        onClick={() => {
          const player = audio.current;
          if (!player) return;
          autoStartDone.current = true;
          remember(MUTED, player.paused ? "0" : "1");
          if (player.paused) void player.play().catch(() => {});
          else player.pause();
        }}>
        <Icon name={playing ? "music" : "mute"} className="text-lg" />
        {playing && <span className="hidden max-w-40 truncate sm:block">{title}</span>}
      </button>
    </div>
  );
}
