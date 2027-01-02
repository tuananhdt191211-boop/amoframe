"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { randomTrack, usesSiteMusic } from "@/lib/home-playlist";
import type { PlayerTrack } from "@/lib/tracks";
import { Icon } from "./MenuIcon";
import { useSiteLang } from "./useSiteLang";

const LAST = "amoframe-home-last";
const MUTED = "amoframe-home-muted";
const subscribe = () => () => {};
const topLevel = () => window.self === window.top;
const server = () => false;

function remember(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* optional in private browsing */ }
}

/** Keep a single player in the root layout, including across client-side navigations. */
export function SiteMusic({ tracks }: { tracks: PlayerTrack[] }) {
  const path = usePathname();
  const standalone = useSyncExternalStore(subscribe, topLevel, server);
  const lang = useSiteLang();
  if (!standalone || !usesSiteMusic(path) || !tracks.length) return null;
  // Refreshing server components can recreate the array without changing the playlist.
  return <Player key={JSON.stringify(tracks)} tracks={tracks} en={lang === "en" || /^\/en(\/|$)/.test(path)} />;
}

function Player({ tracks, en }: { tracks: PlayerTrack[]; en: boolean }) {
  const [playlist] = useState(tracks);
  const audio = useRef<HTMLAudioElement>(null);
  const muted = useRef(false);
  const others = useRef(new Set<HTMLMediaElement>());
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState("");

  useLayoutEffect(() => {
    const player = audio.current!;
    let previous = null;
    try {
      previous = localStorage.getItem(LAST);
      muted.current = localStorage.getItem(MUTED) === "1";
    } catch { /* optional */ }
    const track = randomTrack(playlist, previous);
    player.preload = muted.current ? "none" : "auto";
    player.src = track.src;

    let viewer = false;
    let hidden = false;
    let retryAllowed = true;
    const active = others.current;
    const start = () => {
      if (muted.current || viewer || hidden || active.size || !player.paused) return;
      retryAllowed = true;
      void player.play().catch(() => {});
    };
    const retry = (event: Event) => {
      if (!retryAllowed || !event.isTrusted) return;
      if (event instanceof MouseEvent && event.button !== 0) return;
      if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.altKey || event.ctrlKey || event.key === "Escape")) return;
      if (event.target instanceof Element && event.target.closest("[data-home-audio], dialog, [aria-haspopup=dialog], audio, video")) return;
      start();
    };
    const onPlay = () => {
      retryAllowed = false;
      remember(LAST, track.id);
      setTitle(track.title);
    };
    const onMedia = (event: Event) => {
      const media = event instanceof CustomEvent ? event.detail : event.target;
      if (!(media instanceof HTMLMediaElement) || media === player) return;
      if (!media.paused && !media.ended && !media.muted && media.volume > 0 && !media.error) {
        if (!active.has(media)) {
          // A removed preview can still emit pause after it leaves the document.
          media.addEventListener("pause", onMedia, { once: true, signal: controller.signal });
          active.add(media);
        }
        player.pause();
      } else if (active.delete(media)) start();
    };
    const onViewer = () => { viewer = true; player.pause(); };
    const onClose = () => { viewer = false; start(); };
    const onHide = () => { hidden = true; player.pause(); };
    const onShow = () => { hidden = false; start(); };
    const gestures = ["pointerup", "touchend", "click", "keydown"];
    const mediaEvents = ["playing", "pause", "ended", "volumechange", "error"];
    const controller = new AbortController();
    const { signal } = controller;
    player.addEventListener("playing", onPlay, { signal });
    for (const type of gestures) document.addEventListener(type, retry, { capture: true, passive: true, signal });
    for (const type of mediaEvents) document.addEventListener(type, onMedia, { capture: true, signal });
    window.addEventListener("amoframe:sample", onMedia, { signal });
    window.addEventListener("amoframe:viewer", onViewer, { signal });
    window.addEventListener("amoframe:viewer-closed", onClose, { signal });
    window.addEventListener("pagehide", onHide, { signal });
    window.addEventListener("pageshow", onShow, { signal });
    start();
    return () => {
      controller.abort();
      active.clear();
      player.pause();
      player.removeAttribute("src");
      player.load();
    };
  }, [playlist]);

  const label = playing ? (en ? "Pause background music" : "Tắt nhạc nền") : (en ? "Play background music" : "Bật nhạc nền");
  return (
    <div data-home-audio className="above-tabbar fixed bottom-5 left-4 z-30">
      <audio ref={audio} loop preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" title={title || label} aria-label={label} aria-pressed={playing}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-black/10 bg-white/95 px-3 text-sm font-medium text-[#78172b] shadow-md"
        onClick={() => {
          const player = audio.current;
          if (!player) return;
          muted.current = !player.paused;
          remember(MUTED, muted.current ? "1" : "0");
          if (muted.current) player.pause();
          else {
            for (const media of others.current) media.pause();
            void player.play().catch(() => {});
          }
        }}>
        <Icon name={playing ? "music" : "mute"} className="text-lg" />
        {playing && <span className="hidden max-w-40 truncate lg:block">{title}</span>}
      </button>
    </div>
  );
}
