"use client";

import { useEffect, useRef, useState } from "react";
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
  const interacted = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState("");
  const en = lang === "en";

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    interacted.current = false;
    let previous = null;
    try { previous = localStorage.getItem(LAST); } catch { /* optional */ }
    const track = randomTrack(tracks, previous);
    player.src = track.src;
    const first = (event: Event) => {
      if (!event.isTrusted || interacted.current || (event instanceof PointerEvent && event.button !== 0)) return;
      interacted.current = true;
      if (event.target instanceof Element && event.target.closest("[data-home-audio], dialog, [aria-haspopup=dialog]")) return;
      try { if (localStorage.getItem(MUTED) === "1") return; } catch { /* optional */ }
      void player.play().catch(() => {});
    };
    const pause = () => player.pause();
    const onPlay = () => {
      remember(LAST, track.id);
      setTitle(track.title);
    };
    player.addEventListener("playing", onPlay);
    document.addEventListener("pointerup", first, true);
    document.addEventListener("click", first, true);
    window.addEventListener("pagehide", pause);
    window.addEventListener("amoframe:viewer", pause);
    return () => {
      player.removeEventListener("playing", onPlay);
      document.removeEventListener("pointerup", first, true);
      document.removeEventListener("click", first, true);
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
          interacted.current = true;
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
