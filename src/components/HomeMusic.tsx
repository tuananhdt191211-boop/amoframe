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
  try { (key === MUTED ? sessionStorage : localStorage).setItem(key, value); } catch { /* optional in private browsing */ }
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
  const toggle = useRef<() => void>(() => {});
  const [status, setStatus] = useState<"ready" | "blocked" | "muted" | "failed">("ready");
  const others = useRef(new Set<HTMLMediaElement>());
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState("");

  useLayoutEffect(() => {
    const player = audio.current!;
    let previous = null;
    let muted = false;
    try { previous = localStorage.getItem(LAST); } catch { /* optional */ }
    // Only a deliberate mute in this session should silence a new page.
    try { muted = sessionStorage.getItem(MUTED) === "1"; } catch { /* optional */ }
    let track = randomTrack(playlist, previous);
    const failed = new Set<string>();
    player.preload = muted ? "none" : "auto";
    player.src = track.src;

    let viewer = false;
    let hidden = false;
    const active = others.current;
    const controller = new AbortController();
    const { signal } = controller;
    const start = () => {
      if (muted || viewer || hidden || active.size || !player.paused || player.error) return;
      void player.play().catch((error) => {
        if (!signal.aborted && !muted && player.paused && error.name === "NotAllowedError") {
          setStatus("blocked");
        }
      });
    };
    const onError = () => {
      if (!player.error) return;
      failed.add(track.id);
      const remaining = playlist.filter(t => !failed.has(t.id));
      if (!remaining.length) {
        if (!muted) setStatus("failed");
        return;
      }
      track = randomTrack(remaining, previous);
      player.src = track.src;
      start();
    };
    toggle.current = () => {
      muted = !player.paused;
      remember(MUTED, muted ? "1" : "0");
      setStatus(muted ? "muted" : "ready");
      if (muted) {
        player.pause();
        return;
      }
      for (const media of active) media.pause();
      active.clear();
      if (player.error) {
        failed.clear();
        player.load();
      }
      start();
    };
    const retry = (event: Event) => {
      if (!event.isTrusted) return;
      if (event instanceof MouseEvent && event.button !== 0) return;
      if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.altKey || event.ctrlKey || event.key === "Escape")) return;
      if (event.target instanceof Element && event.target.closest("[data-home-audio], dialog, [aria-haspopup=dialog], audio, video")) return;
      start();
    };
    const onPlay = () => {
      setStatus("ready");
      setPlaying(true);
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
    player.addEventListener("error", onError, { signal });
    player.addEventListener("pause", () => setPlaying(false), { signal });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) start();
    }, { signal });
    window.addEventListener("focus", start, { signal });
    player.addEventListener("playing", onPlay, { signal });
    for (const type of gestures) document.addEventListener(type, retry, { capture: true, passive: true, signal });
    for (const type of mediaEvents) document.addEventListener(type, onMedia, { capture: true, signal });
    window.addEventListener("amoframe:sample", onMedia, { signal });
    window.addEventListener("amoframe:viewer", onViewer, { signal });
    window.addEventListener("amoframe:viewer-closed", onClose, { signal });
    window.addEventListener("pagehide", onHide, { signal });
    window.addEventListener("pageshow", onShow, { signal });
    if (muted) queueMicrotask(() => { if (!signal.aborted) setStatus("muted"); });
    else start();
    return () => {
      controller.abort();
      active.clear();
      player.pause();
      player.removeAttribute("src");
      player.load();
    };
  }, [playlist]);

  const prompt = status === "blocked" ? (en ? "Tap for music" : "Chạm để nghe nhạc")
    : status === "failed" ? (en ? "Retry music" : "Thử lại nhạc") : "";
  const label = playing ? (en ? "Pause background music" : "Tắt nhạc nền") : (en ? "Play background music" : "Bật nhạc nền");
  return (
    <div data-home-audio className="above-tabbar fixed bottom-5 left-4 z-30">
      <audio ref={audio} loop preload="none" />
      <button type="button" title={title || label} aria-label={label} aria-pressed={playing}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-black/10 bg-white/95 px-3 text-sm font-medium text-[#78172b] shadow-md"
        onClick={() => toggle.current()}>
        <Icon name={status === "muted" ? "mute" : prompt ? "play" : "music"} className="text-lg" />
        {!playing && prompt && <span>{prompt}</span>}
        {playing && <span className="hidden max-w-40 truncate lg:block">{title}</span>}
      </button>
    </div>
  );
}
