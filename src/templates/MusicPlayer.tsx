"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { PlayerTrack } from "@/lib/tracks";
import { useInvText } from "./InvLang";

/** Sự kiện phát ra khi khách bấm "Mở thiệp": lúc đó trình duyệt cho phép tự phát nhạc */
export const OPEN_EVENT = "invitation:open";
/** Khách bấm "Đóng thiệp": màn mở phát ngược về phong bì đóng, nhạc dừng, tự cuộn dừng */
export const CLOSE_EVENT = "invitation:close";

type Music = {
  tracks: PlayerTrack[];
  index: number;
  playing: boolean;
  time: number;
  duration: number;
  toggle: () => void;
  playAt: (i: number) => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
};

const MusicContext = createContext<Music | null>(null);

const LAST_FIRST_KEY = "inv-music-first";

/** Xáo ngẫu nhiên (Fisher–Yates); tránh để bài mở đầu lần trước tiếp tục mở đầu lần này */
function shuffled(tracks: PlayerTrack[]) {
  const out = [...tracks];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  try {
    const last = localStorage.getItem(LAST_FIRST_KEY);
    if (out.length > 1 && out[0].id === last) {
      const j = 1 + Math.floor(Math.random() * (out.length - 1));
      [out[0], out[j]] = [out[j], out[0]];
    }
    localStorage.setItem(LAST_FIRST_KEY, out[0].id);
  } catch {
    // Trình duyệt chặn localStorage: vẫn xáo bình thường
  }
  return out;
}

/**
 * Trạm phát nhạc: một thẻ <audio> dùng chung cho nút nhạc nổi và trình phát trong thiệp.
 * Đổi bài bằng cách gán src rồi play() ngay trong cú chạm của khách (iOS chỉ cho phát trong cú chạm).
 * `autoplay`: phát bài đầu khi khách mở thiệp (tắt ở trang xem trước).
 * `shuffle`: xáo thứ tự bài ngay lúc khách mở thiệp (không xáo lúc render: HTML server và trình duyệt phải khớp).
 */
export function MusicProvider({
  tracks: initialTracks,
  autoplay = true,
  shuffle = false,
  children,
}: {
  tracks: PlayerTrack[];
  autoplay?: boolean;
  shuffle?: boolean;
  children: ReactNode;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const indexRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Thứ tự phát hiện tại (đã xáo nếu bật); danh sách mới từ server thì quay về thứ tự gốc
  const [tracks, setTracks] = useState(initialTracks);
  const [seenTracks, setSeenTracks] = useState(initialTracks);
  if (seenTracks !== initialTracks) {
    setSeenTracks(initialTracks);
    setTracks(initialTracks);
  }
  const tracksRef = useRef(tracks);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  const load = (i: number) => {
    const a = audio.current!;
    const list = tracksRef.current;
    const n = ((i % list.length) + list.length) % list.length;
    indexRef.current = n;
    setIndex(n);
    setTime(0);
    setDuration(0);
    a.src = list[n].src;
    return a;
  };
  const music: Music = {
    tracks,
    index,
    playing,
    time,
    duration,
    toggle: () => {
      const a = audio.current;
      if (!a) return;
      if (!a.getAttribute("src")) load(0);
      if (a.paused) a.play().catch(() => {});
      else a.pause();
    },
    playAt: (i) => void load(i).play().catch(() => {}),
    next: () => music.playAt(indexRef.current + 1),
    prev: () => {
      const a = audio.current;
      if (a && a.currentTime > 3) a.currentTime = 0;
      else music.playAt(indexRef.current - 1);
    },
    seek: (t) => {
      if (audio.current) audio.current.currentTime = t;
    },
  };
  // Hàm mới nhất cho các listener gắn một lần
  const latest = useRef(music);
  useEffect(() => {
    latest.current = music;
  });

  // Gán bài đầu (chưa tải: preload="none")
  useEffect(() => {
    if (audio.current && tracks.length > 0 && !audio.current.getAttribute("src")) audio.current.src = tracks[0].src;
  }, [tracks]);

  useEffect(() => {
    if ((!autoplay && !shuffle) || tracks.length === 0) return;
    const start = () => {
      const a = audio.current;
      if (!a) return;
      if (shuffle && tracks.length > 1 && a.paused) {
        const order = shuffled(tracksRef.current);
        tracksRef.current = order;
        setTracks(order);
        load(0);
      }
      if (autoplay) a.play().catch(() => {}); // bị chặn thì khách tự bấm nút nhạc
    };
    window.addEventListener(OPEN_EVENT, start);
    return () => window.removeEventListener(OPEN_EVENT, start);
  }, [autoplay, shuffle, tracks.length]);

  // Đóng thiệp lại: nhạc dừng, mở lại thì phát tiếp
  useEffect(() => {
    const stop = () => audio.current?.pause();
    window.addEventListener(CLOSE_EVENT, stop);
    return () => window.removeEventListener(CLOSE_EVENT, stop);
  }, []);

  // Màn hình khóa / tai nghe bluetooth: tên bài + nút chuyển bài
  const current = tracks[index];
  useEffect(() => {
    if (!current || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: current.title, artist: current.artist ?? "" });
    if (tracks.length > 1) {
      navigator.mediaSession.setActionHandler("nexttrack", () => latest.current.next());
      navigator.mediaSession.setActionHandler("previoustrack", () => latest.current.prev());
    }
  }, [current, tracks.length]);

  if (tracks.length === 0) return <>{children}</>;

  return (
    <MusicContext value={music}>
      <audio
        ref={audio}
        preload="none"
        loop={tracks.length === 1}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={() => tracks.length > 1 && latest.current.next()}
      />
      {children}
    </MusicContext>
  );
}

export const useMusic = () => useContext(MusicContext);

/** Nút nhạc nổi góc phải + tên bài đang phát (chạm để tới Trạm phát nhạc) */
export function MusicButton() {
  const tx = useInvText();
  const m = useMusic();
  if (!m) return null;
  const current = m.tracks[m.index];
  return (
    <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
      {m.playing && (
        <a
          href="#inv-music"
          className="max-w-[40vw] truncate rounded-full bg-[var(--surface)]/90 px-3 py-1.5 text-xs text-[var(--text)] shadow-lg ring-1 ring-[var(--accent)]/30 backdrop-blur"
          title={tx.openStation}
        >
          ♫ {current.title}
        </a>
      )}
      <button
        type="button"
        onClick={m.toggle}
        aria-label={m.playing ? tx.musicOff : tx.musicOn}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xl text-[var(--surface)] shadow-lg transition hover:scale-105"
      >
        <span className={m.playing ? "spin-slow" : ""}>{m.playing ? "♫" : "🔇"}</span>
      </button>
    </div>
  );
}

function fmt(s: number) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** Trình phát đầy đủ trong mục Trạm phát nhạc: đĩa than, thanh tua, chuyển bài, danh sách phát */
export function StationPlayer({ headingFont }: { headingFont: string }) {
  const tx = useInvText();
  const m = useMusic();
  if (!m) return null;
  const current = m.tracks[m.index];
  const many = m.tracks.length > 1;
  const btn = "flex items-center justify-center rounded-full transition hover:scale-105 disabled:opacity-40";

  return (
    <div data-no-tap>
      <div className="flex items-center gap-5 text-left">
        <div className="vinyl h-24 w-24 shrink-0 rounded-full" data-paused={m.playing ? undefined : ""} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-[0.3em] text-[var(--accent)]">
            {m.playing ? tx.playing : tx.ready}
            {many && ` · ${m.index + 1}/${m.tracks.length}`}
          </p>
          <p className={`${headingFont} mt-1 truncate text-xl`}>{current.title}</p>
          {current.artist && <p className="truncate text-sm text-[var(--muted)]">{current.artist}</p>}
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={m.duration || 0}
        step={1}
        value={Math.min(m.time, m.duration || 0)}
        onChange={(e) => m.seek(Number(e.target.value))}
        disabled={!m.duration}
        aria-label={tx.seek}
        className="mt-5 w-full accent-[var(--accent)]"
      />
      <div className="flex justify-between text-xs tabular-nums text-[var(--muted)]">
        <span>{fmt(m.time)}</span>
        <span>{fmt(m.duration)}</span>
      </div>

      <div className="mt-2 flex items-center justify-center gap-6">
        <button type="button" onClick={m.prev} disabled={!many} aria-label={tx.prevSong} className={`${btn} h-10 w-10 text-lg`}>
          ⏮
        </button>
        <button
          type="button"
          onClick={m.toggle}
          aria-label={m.playing ? tx.pause : tx.play}
          className={`${btn} h-14 w-14 bg-[var(--accent)] text-2xl text-[var(--surface)] shadow-lg`}
        >
          {m.playing ? "⏸" : "▶"}
        </button>
        <button type="button" onClick={m.next} disabled={!many} aria-label={tx.nextSong} className={`${btn} h-10 w-10 text-lg`}>
          ⏭
        </button>
      </div>

      {many && (
        <ol className="mt-6 divide-y divide-[var(--accent)]/15 rounded-xl border border-[var(--accent)]/25 text-left">
          {m.tracks.map((t, i) => {
            const active = i === m.index;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => (active ? m.toggle() : m.playAt(i))}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-[var(--accent)]/10 ${active ? "text-[var(--accent)]" : ""}`}
                >
                  <span className="w-5 shrink-0 text-center text-xs tabular-nums text-[var(--muted)]">
                    {active ? (
                      <span className="eq text-[var(--accent)]" data-paused={m.playing ? undefined : ""} aria-hidden>
                        <span />
                        <span />
                        <span />
                      </span>
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${active ? "font-semibold" : ""}`}>{t.title}</span>
                    {t.artist && <span className="block truncate text-xs text-[var(--muted)]">{t.artist}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
