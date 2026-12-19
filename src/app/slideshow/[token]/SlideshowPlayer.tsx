"use client";
/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn (-lg.webp), chiếu toàn màn hình */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatWeddingDate } from "@/lib/dates";
import type { Slideshow } from "@/lib/slideshow";

type Show = Omit<Slideshow, "weddingId">;
type Wish = { id: string; name: string; message: string };

/** Giây màn tên cô dâu chú rể */
const INTRO_SECONDS = 7;
/** Mỗi lời chúc đứng bao lâu */
const WISH_SECONDS = 10;
/** Hỏi lời chúc mới bao lâu một lần */
const POLL_MS = 10_000;

const TEXT = {
  vi: {
    start: "Bắt đầu trình chiếu",
    hint: "Màn hình sẽ chuyển sang toàn màn hình và phát nhạc. Phím: Space dừng / chạy, ← → chuyển ảnh, F toàn màn hình, M tắt nhạc.",
    wishes: "Lời chúc",
    fresh: "Vừa gửi",
    scan: "Quét mã để gửi lời chúc",
    noPhotos: "Chưa có ảnh trong album",
    pause: "Dừng",
    play: "Chạy",
    prev: "Ảnh trước",
    next: "Ảnh sau",
    music: "Nhạc",
    full: "Toàn màn hình",
  },
  en: {
    start: "Start the slideshow",
    hint: "The screen goes full screen and the music starts. Keys: Space pause / play, ← → change photo, F full screen, M mute.",
    wishes: "Wishes",
    fresh: "Just now",
    scan: "Scan to send your wishes",
    noPhotos: "No photos in the album yet",
    pause: "Pause",
    play: "Play",
    prev: "Previous",
    next: "Next",
    music: "Music",
    full: "Full screen",
  },
};

/**
 * Trình chiếu tiệc cưới: màn tên cặp đôi, ảnh album chuyển cảnh chậm (Ken Burns, ảnh dọc đặt giữa trên nền mờ để không cắt mặt),
 * nhạc của thiệp, lời chúc khách gửi hiện trực tiếp, mã QR mở thiệp. Phải bấm "Bắt đầu" một lần vì trình duyệt chỉ cho
 * phát nhạc và vào toàn màn hình sau một lần chạm.
 */
export function SlideshowPlayer({ token, show, qr, inviteHost }: { token: string; show: Show; qr: string | null; inviteHost: string }) {
  const t = TEXT[show.lang];
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [controls, setControls] = useState(true);
  const [wishes, setWishes] = useState<Wish[]>(show.wishes);
  const [wishAt, setWishAt] = useState(0);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const audio = useRef<HTMLAudioElement | null>(null);
  const trackAt = useRef(0);
  const knownWishes = useRef(new Set(show.wishes.map((w) => w.id)));
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  // Slide 0 = màn tên cặp đôi, sau đó là từng ảnh
  const slides = show.photos.length + 1;
  const slideMs = (index === 0 ? INTRO_SECONDS : show.seconds) * 1000;

  const go = useCallback(
    (d: number) => {
      setPrevIndex(index);
      setIndex((index + d + slides) % slides);
    },
    [index, slides],
  );

  // Tự chuyển ảnh
  useEffect(() => {
    if (!started || paused || slides < 2) return;
    const id = setTimeout(() => go(1), slideMs);
    return () => clearTimeout(id);
  }, [started, paused, index, slideMs, slides, go]);

  // Tải trước ảnh kế tiếp
  useEffect(() => {
    const next = show.photos[index % show.photos.length];
    if (next) new Image().src = next.src;
  }, [index, show.photos]);

  // Lời chúc mới: hỏi máy chủ định kỳ, lời chúc mới chen lên đầu và hiện ngay
  useEffect(() => {
    if (!started || !show.showWishes) return;
    let stop = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/slideshow/${token}/wishes`, { cache: "no-store" });
        if (!res.ok || stop) return;
        const { wishes: list } = (await res.json()) as { wishes: Wish[] };
        const added = list.filter((w) => !knownWishes.current.has(w.id));
        added.forEach((w) => knownWishes.current.add(w.id));
        setWishes(list);
        if (added.length) {
          setFresh((prev) => new Set([...prev, ...added.map((w) => w.id)]));
          setWishAt(0);
        }
      } catch {
        // Mất mạng một lúc: giữ danh sách cũ, lần sau hỏi lại
      }
    };
    const id = setInterval(poll, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [started, show.showWishes, token]);

  // Xoay vòng lời chúc
  useEffect(() => {
    if (!started || wishes.length < 2) return;
    const id = setTimeout(() => setWishAt((i) => (i + 1) % wishes.length), WISH_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [started, wishAt, wishes.length]);

  // Ẩn nút điều khiển và con trỏ khi chuột đứng yên
  useEffect(() => {
    if (!started) return;
    let id: ReturnType<typeof setTimeout>;
    const wake = () => {
      setControls(true);
      clearTimeout(id);
      id = setTimeout(() => setControls(false), 2500);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      clearTimeout(id);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, [started]);

  const playTrack = useCallback(() => {
    const el = audio.current;
    if (!el || show.tracks.length === 0) return;
    el.src = show.tracks[trackAt.current % show.tracks.length].src;
    el.play().catch(() => null);
  }, [show.tracks]);

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => null);
    else document.documentElement.requestFullscreen?.().catch(() => null);
  };

  const keepAwake = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
      wakeLock.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      // Trình duyệt không hỗ trợ: nhắc tắt chế độ ngủ ở trang quản lý
    }
  }, []);

  const start = () => {
    setStarted(true);
    document.documentElement.requestFullscreen?.().catch(() => null);
    playTrack();
    void keepAwake();
  };

  // Màn hình khóa lại khi tab ẩn: xin lại khi quay về
  useEffect(() => {
    if (!started) return;
    const onVis = () => document.visibilityState === "visible" && void keepAwake();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void wakeLock.current?.release().catch(() => null);
    };
  }, [started, keepAwake]);

  useEffect(() => {
    if (audio.current) audio.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "f") fullscreen();
      else if (e.key.toLowerCase() === "m") setMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, go]);

  const date = useMemo(() => formatWeddingDate(new Date(show.eventDate), show.lang), [show.eventDate, show.lang]);
  const wish = show.showWishes && wishes.length ? wishes[wishAt % wishes.length] : null;
  const cover = show.photos[0]?.src;

  return (
    <div className={`ss-root ${started && !controls ? "cursor-none" : ""}`}>
      <audio
        ref={audio}
        onEnded={() => {
          trackAt.current += 1;
          playTrack();
        }}
      />

      {/* Ảnh: lớp trước mờ dần, lớp hiện tại hiện lên */}
      {[prevIndex, index].map((i, layer) =>
        i === null || (layer === 0 && i === index) ? null : (
          // Cùng key theo số ảnh: ảnh đang rời đi giữ nguyên phần tử, chỉ đổi lớp, nên hiệu ứng trôi không giật
          <Slide key={`s-${i}`} i={i} show={show} date={date} cover={cover} leaving={layer === 0} seconds={(i === 0 ? INTRO_SECONDS : show.seconds) + 2} paused={paused} noPhotos={t.noPhotos} />
        ),
      )}

      {/* Lời chúc */}
      {started && wish && (
        <div key={wish.id} className="ss-wish">
          <p className="ss-wish-label">
            ♥ {t.wishes}
            {fresh.has(wish.id) && <span className="ss-fresh">{t.fresh}</span>}
          </p>
          <p className="ss-wish-text">“{wish.message}”</p>
          <p className="ss-wish-name">— {wish.name}</p>
        </div>
      )}

      {/* Mã QR gửi lời chúc */}
      {started && qr && (
        <div className="ss-qr">
          <img src={qr} alt="" />
          <p>{t.scan}</p>
          <p className="ss-qr-url">{inviteHost}</p>
        </div>
      )}

      {/* Nút điều khiển: hiện khi rê chuột */}
      {started && (
        <div className={`ss-controls ${controls ? "" : "ss-hidden"}`}>
          <button type="button" onClick={() => go(-1)} aria-label={t.prev}>
            ‹
          </button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? t.play : t.pause}>
            {paused ? "▶" : "❚❚"}
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t.next}>
            ›
          </button>
          <span className="ss-count">
            {index === 0 ? "♥" : index}/{show.photos.length}
          </span>
          {show.tracks.length > 0 && (
            <button type="button" onClick={() => setMuted((m) => !m)} aria-label={t.music} className={muted ? "opacity-40" : ""}>
              ♪
            </button>
          )}
          <button type="button" onClick={fullscreen} aria-label={t.full}>
            ⛶
          </button>
        </div>
      )}

      {/* Màn chờ: một lần bấm để được phát nhạc và vào toàn màn hình */}
      {!started && (
        <div className="ss-start">
          <p className="ss-kicker">{show.eventTitle}</p>
          <p className="ss-names ss-serif">
            {show.groomName} <span>&amp;</span> {show.brideName}
          </p>
          <button type="button" onClick={start} className="ss-start-btn">
            ▶ {t.start}
          </button>
          <p className="ss-hint">{t.hint}</p>
        </div>
      )}
    </div>
  );
}

function Slide({
  i,
  show,
  date,
  cover,
  leaving,
  seconds,
  paused,
  noPhotos,
}: {
  i: number;
  show: Show;
  date: string;
  cover?: string;
  leaving: boolean;
  seconds: number;
  paused: boolean;
  noPhotos: string;
}) {
  const style = { "--ss-dur": `${seconds}s`, animationPlayState: paused ? "paused" : undefined } as React.CSSProperties;
  if (i === 0) {
    return (
      <div className={`ss-slide ${leaving ? "ss-out" : "ss-in"}`}>
        {cover && <img src={cover} alt="" className="ss-backdrop" />}
        <div className="ss-intro">
          <p className="ss-kicker">{show.eventTitle}</p>
          <p className="ss-names ss-serif">
            {show.groomName}
            <span>&amp;</span>
            {show.brideName}
          </p>
          <p className="ss-date">{date}</p>
          {show.photos.length === 0 && <p className="ss-hint">{noPhotos}</p>}
        </div>
      </div>
    );
  }
  const p = show.photos[i - 1];
  // Ảnh dọc (hoặc gần vuông) trên màn ngang: đặt giữa, nền là chính ảnh đó làm mờ, không cắt mất mặt
  const portrait = p.width / p.height < 1.2;
  // Hướng trôi khác nhau giữa các ảnh để đỡ đơn điệu
  const drift = ["ss-kb-a", "ss-kb-b", "ss-kb-c", "ss-kb-d"][i % 4];
  return (
    <div className={`ss-slide ${leaving ? "ss-out" : "ss-in"}`}>
      {portrait ? (
        <>
          <img src={p.src} alt="" className="ss-backdrop" />
          <img src={p.src} alt="" className={`ss-contain ss-kb ${drift}`} style={style} />
        </>
      ) : (
        <img src={p.src} alt="" className={`ss-cover ss-kb ${drift}`} style={style} />
      )}
    </div>
  );
}
