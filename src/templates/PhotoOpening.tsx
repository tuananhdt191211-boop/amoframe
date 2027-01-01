"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useInvText } from "./InvLang";
import { CLOSE_EVENT } from "./MusicPlayer";
import { useOpening } from "./Opening";
import { nameFit } from "./name-fit";
import type { CardTrack, PhotoOpeningSpec } from "./photo-openings";

/** Thời gian (ms) màn mờ dần sang thiệp, sau khi phong bì đã mở */
const FADE = 900;
/** Không có video: phóng vào con dấu, lóe sáng rồi rời đi */
const ZOOM = 1250;
/** Video có in chữ lên tấm thiệp: giữ khung cuối thêm chừng này (ms) cho khách đọc */
const HOLD = 1500;
/** Chờ video tải sau cú chạm tối đa chừng này (ms), quá thì phóng vào con dấu */
const LOAD_WAIT = 6000;

/** Vị trí chữ (transform) và phần giấy không bị phong bì che (clip-path) ở giây t của video */
function cardAt(track: CardTrack, t: number) {
  const f = Math.max(0, Math.round(t * track.fps));
  const row = (rows: number[][]) => rows[Math.min(f, rows.length - 1)];
  let transform = "none";
  if (track.card) {
    const [y, w, h] = row(track.card);
    const [y1, w1, h1] = track.card[track.card.length - 1];
    transform = `translateY(${(y - y1).toFixed(2)}%) scale(${(w / w1).toFixed(4)}, ${(h / h1).toFixed(4)})`;
  }
  if (f >= track.out) return { transform, clip: "none" };
  if (track.r) {
    // circle() tính % theo đường chéo khung: khung 9:16 nên quy đổi từ % chiều rộng
    const r = (track.r[Math.min(f, track.r.length - 1)] * 9) / Math.hypot(9, 16) * Math.SQRT2;
    return { transform, clip: `circle(${r.toFixed(2)}% at 50% 50%)` };
  }
  if (track.x) {
    const [l, r] = row(track.x);
    return { transform, clip: `inset(0 ${(100 - Math.max(l, r)).toFixed(2)}% 0 ${l.toFixed(2)}%)` };
  }
  const top = row(track.top);
  const bottom = row(track.bottom).map((b, i) => Math.max(b, top[i]));
  const mirrored = track.cols[track.cols.length - 1] === 50;
  const edge = (ys: number[]) => {
    const half = ys.map((y, i) => [track.cols[i], y]);
    return mirrored ? [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [100 - x, y])] : half;
  };
  // Nét gấp diện tích 0 tới góc dưới: khung bao của vùng cắt phủ cả ảnh, tránh Chrome để lọt một hàng điểm ở đáy vùng cắt
  const points = [[0, 0], [100, 100], [0, 0], ...edge(top), ...edge(bottom).reverse()];
  return { transform, clip: `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(",")})` };
}

/**
 * Màn mở thiệp bằng ảnh thật (photo-openings.ts): phong bì chụp / dựng thật trên nền vải,
 * tên hai bạn ở khoảng trống phía trên, ngày cưới và tên khách phía dưới.
 * Lúc chờ: máy quay đẩy rất chậm, một vệt sáng lướt qua giấy, con dấu lấp lánh vài lần (không chạy mãi).
 * Chạm: có video thì chạy video mở phong bì rồi mờ sang thiệp; không có (hay video lỗi, tải quá lâu)
 * thì phóng vào con dấu và lóe sáng màu nền thiệp. Giảm chuyển động: chỉ mờ dần.
 * Bộ có phim đóng (spec.close, chỉ các bộ làm mới) đóng lại được: CLOSE_EVENT (nút "Đóng thiệp" cuối thiệp) cho màn mở hiện lại trên khung cuối của phim,
 * phát close.mp4 (chính phim mở chạy ngược) về phong bì đóng; chạm lại thì mở như lần đầu.
 * Không có phim đóng (hay lỗi, giảm chuyển động) thì chỉ mờ dần về ảnh phong bì.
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
  photoUrl,
}: {
  spec: PhotoOpeningSpec;
  nameFont: string;
  headingFont: string;
  groomName: string;
  brideName: string;
  dateText: string;
  guestName?: string;
  /** Ảnh bìa của cặp đôi, cho màn mở bằng ảnh in / polaroid */
  photoUrl?: string;
}) {
  const tx = useInvText();
  const { stage, begin, leave, reset } = useOpening(0, FADE);
  const video = useRef<HTMLVideoElement>(null);
  const closeVideo = useRef<HTMLVideoElement>(null);
  // Chỉ bộ làm mới có phim đóng; bộ cũ mở xong thì gỡ màn như trước
  const closeSrc = spec.close;
  // Đang đóng thiệp: "video" = phát phim đóng, "fade" = chỉ mờ về ảnh phong bì
  const [closing, setClosing] = useState<"video" | "fade" | null>(null);
  const closingNow = useRef(false);
  // Tăng sau mỗi lần đóng: gắn lại chữ, dấu sáp, vệt sáng để hiệu ứng hiện chữ chạy lại từ đầu
  const [round, setRound] = useState(0);
  const stageBox = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const [mode, setMode] = useState<"zoom" | "video" | null>(null);

  const hold = spec.print?.card ? HOLD : 0;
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

  // Chữ trên thiệp bám theo đúng khung hình đang hiện (requestVideoFrameCallback; máy cũ thì theo currentTime).
  // Khung hình được chép sang <canvas> cùng lúc với đặt chữ: thẻ <video> tự hiện sớm / muộn hơn DOM một nhịp
  // màn hình nên chữ đặt thẳng lên video bị rung khi thiệp trượt, còn canvas và DOM luôn hiện cùng nhịp.
  const track = spec.print?.card?.track;
  useEffect(() => {
    // Lúc đóng: phim đóng là phim mở chạy ngược nên chữ bám theo khung hình ở giây (độ dài - t)
    const reverse = closing === "video";
    const el = reverse ? closeVideo.current : mode === "video" && !(closeSrc && stage === "open") ? video.current : null;
    const box = card.current;
    if (!el || !box || !track) return;
    const byFrame = typeof el.requestVideoFrameCallback === "function";
    let id = 0;
    const canvas = film.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      canvas.width = el.videoWidth;
      canvas.height = el.videoHeight;
    }
    const draw = (t: number) => {
      if (canvas) ctx?.drawImage(el, 0, 0, canvas.width, canvas.height);
      const at = cardAt(track, reverse ? Math.max(0, (el.duration || 0) - t) : t);
      box.style.clipPath = at.clip;
      (box.firstElementChild as HTMLElement).style.transform = at.transform;
      box.style.opacity = "1";
    };
    const next = () => {
      id = byFrame
        ? el.requestVideoFrameCallback((_, meta) => (draw(meta.mediaTime), next()))
        : requestAnimationFrame(() => (draw(el.currentTime), next()));
    };
    draw(el.currentTime);
    next();
    return () => (byFrame ? el.cancelVideoFrameCallback(id) : cancelAnimationFrame(id));
  }, [mode, closing, stage, track, closeSrc]);

  // Thiệp đã mở: màn mở ẩn đi (không gỡ, để phim đóng phát được ngay trong cú bấm "Đóng thiệp")
  // và tải trước phim đóng
  useEffect(() => {
    if (stage !== "open" || !closeSrc) return;
    const el = closeVideo.current;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (el && !saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) el.preload = "auto";
  }, [stage, closeSrc]);

  const finishClose = () => {
    if (!closingNow.current) return;
    closingNow.current = false;
    left.current = false;
    const el = video.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setMode(null);
    setClosing(null);
    setRound((r) => r + 1);
  };

  useEffect(() => {
    if (stage !== "open" || !closeSrc) return;
    const onClose = () => {
      if (closingNow.current) return;
      closingNow.current = true;
      const el = closeVideo.current;
      const show = (how: "video" | "fade") => {
        // Mờ về ảnh phong bì (hay lần mở trước là cảnh phóng vào con dấu): bỏ khung cuối của phim mở
        setMode((m) => (how === "fade" || m === "zoom" ? null : m));
        setClosing(how);
        // Màn mở đã phủ kín: cuộn thiệp về đầu rồi khóa cuộn như lúc chưa mở
        window.setTimeout(() => {
          window.scrollTo({ top: 0, behavior: "instant" });
          reset();
        }, FADE);
        if (how === "fade") window.setTimeout(finishClose, FADE + 100);
        // Phòng khi phim đóng treo giữa chừng
        else window.setTimeout(finishClose, ((el?.duration || 6) + 3) * 1000);
      };
      if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return show("fade");
      // play() ngay trong cú bấm (iPhone chỉ tải video khi có người chạm); phim chạy rồi mới hiện màn
      let settled = false;
      const fallback = () => {
        if (settled) return;
        settled = true;
        clearTimeout(slow);
        el.pause();
        show("fade");
      };
      const slow = setTimeout(fallback, LOAD_WAIT);
      el.addEventListener(
        "playing",
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(slow);
          show("video");
        },
        { once: true },
      );
      el.addEventListener("error", fallback, { once: true });
      el.currentTime = 0;
      el.play().catch(fallback);
    };
    window.addEventListener(CLOSE_EVENT, onClose);
    return () => window.removeEventListener(CLOSE_EVENT, onClose);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset/finishClose chỉ đọc ref và setState
  }, [stage, closeSrc]);

  const onOpen = () => {
    if (stage !== "closed" || closingNow.current) return;
    begin();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = video.current;
    if (reduced) {
      setMode("zoom");
      exit();
      return;
    }
    if (!el) {
      setMode("zoom");
      setTimeout(exit, ZOOM);
      return;
    }
    // Gọi play() ngay trong cú chạm, không xét readyState: iPhone (nhất là khi bật Chế độ nguồn điện
    // thấp hay dùng 4G) không tải trước video, chỉ tải khi có người chạm. Ảnh tĩnh trùng khung đầu
    // nên khách vẫn thấy phong bì trong lúc chờ; lỗi hoặc chờ quá lâu mới dùng hiệu ứng phóng.
    let settled = false;
    const zoom = () => {
      if (settled) return;
      settled = true;
      clearTimeout(slow);
      el.pause();
      setMode("zoom");
      setTimeout(exit, ZOOM);
    };
    const slow = setTimeout(zoom, LOAD_WAIT);
    const playing = () => {
      if (settled) return;
      settled = true;
      clearTimeout(slow);
      // Máy quay đang đẩy dở (po-drift): đưa êm về cỡ gốc, không giật một cái khi phim bắt đầu
      const box = stageBox.current;
      box?.animate([{ transform: getComputedStyle(box).transform }, { transform: "none" }], { duration: 1400, easing: "ease-in-out" });
      setMode("video");
      // Phòng khi video treo giữa chừng
      setTimeout(exit, ((el.duration || 6) + 3) * 1000 + hold);
    };
    el.addEventListener("playing", playing, { once: true });
    el.addEventListener("error", zoom, { once: true });
    el.play().catch(zoom);
  };

  // Bộ không có phim đóng: mở xong thì gỡ màn như trước
  if (stage === "open" && !closeSrc) return null;
  // Thiệp đang mở và không đóng: màn mở ẩn hẳn (không nhận chạm, không đọc được)
  const asleep = stage === "open" && !closing;

  const vars = {
    "--et": spec.envelope.top / 100,
    "--eb": spec.envelope.bottom / 100,
    "--sx": `${spec.seal.x}%`,
    "--sy": `${spec.seal.y}%`,
    "--ss": `${spec.seal.size}%`,
    "--po-bg": spec.backdrop,
    "--po-accent": spec.accent,
    "--po-text": spec.text,
    "--po-ink": spec.print?.color ?? spec.backdrop,
  } as CSSProperties;
  const print = spec.print;
  // Ô giấy cao: tên dài được xuống hai dòng nên chữ to hơn; ô thấp (thiệp trong phong bì) giữ mỗi tên một dòng
  const long = Math.max(groomName.trim().length, brideName.trim().length) > 14;
  const nameRoom = print?.card && !print.card.letter && long && (print.card.h >= 28 || print.card.photo) ? 0.0128 : 0.0086;
  const guest = guestName || tx.dearGuest;
  // Ô giấy hẹp: tên dài thì chữ nhỏ lại (tên khách tối đa 60 ký tự, tối đa hai dòng)
  const n = guest.length;
  const guestSize = n > 34 ? 0.031 : n > 22 ? 0.036 : n > 14 ? 0.044 : 0.05;
  const cell = (c: { x: number; y: number; w: number }) =>
    ({ left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%` }) as CSSProperties;

  return (
    <div
      role="button"
      tabIndex={asleep ? -1 : 0}
      aria-hidden={asleep || undefined}
      aria-label={tx.openInvitation}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen()}
      style={vars}
      className={`po ${spec.ink === "dark" ? "po-ink-dark" : ""} fixed inset-0 z-50 cursor-pointer overflow-hidden ${stage !== "closed" ? "is-open" : ""} ${mode ? `is-${mode}` : ""} ${spec.cover ? "po-cover" : ""} ${stage === "leaving" ? "is-leaving" : ""} ${asleep ? "is-asleep" : ""} ${closing ? "is-closing" : ""} ${closing === "video" ? "is-close-video" : ""} ${round > 0 ? "po-still-cam" : ""}`}
    >
      {/* Nền ngoài khung ảnh: chính ảnh đó, phóng to và làm mờ như vải ngoài tiêu cự */}
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã tối ưu sẵn */}
      <img src={spec.still} alt="" aria-hidden className="po-back" />
      <div ref={stageBox} className="po-stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã tối ưu sẵn */}
        <img src={spec.still} alt="" className="po-still" />
        {spec.video && (
          <video
            ref={video}
            src={spec.video}
            muted
            playsInline
            preload="none"
            onEnded={() => setTimeout(exit, hold)}
            className="po-video"
          />
        )}
        {closeSrc && (
          <video ref={closeVideo} src={closeSrc} muted playsInline preload="none" onEnded={finishClose} className="po-video po-close" aria-hidden />
        )}
        {track && <canvas key={round} ref={film} className="po-video po-film" aria-hidden />}
        {print?.guest && print.date && (
          <div key={round} className={`po-print ${print.onEnvelope ? "po-print-light" : ""} ${print.stay ? "po-print-stay" : ""}`} style={{ color: print.onEnvelope }} aria-hidden>
            <div className="po-cell po-in" style={{ ...cell(print.guest), animationDelay: "1.2s" }}>
              <p className={`${headingFont} po-cap`}>{tx.dear}</p>
              <p className={`${nameFont} po-guest`} style={{ fontSize: `calc(var(--w) * ${guestSize})` }}>
                {guest}
              </p>
            </div>
            <div className="po-cell po-in" style={{ ...cell(print.date), animationDelay: "1.4s" }}>
              <p className={`${headingFont} po-cap`}>{tx.weddingDayCaps}</p>
              <p className={`${headingFont} po-date`}>{dateText}</p>
            </div>
          </div>
        )}
        {print?.card && spec.video && (
          <div key={round} ref={card} className={`po-card ${print.card.photo && photoUrl ? "po-card-real" : ""} ${print.card.develop && !photoUrl ? "po-card-film" : ""}`} aria-hidden>
            <div className="po-card-move" style={{ transformOrigin: `50% ${print.card.y + print.card.h / 2}%` }}>
              {print.card.photo && photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh của khách, cỡ nhỏ theo khung
                <img
                  src={photoUrl}
                  alt=""
                  className={`po-card-photo ${print.card.develop ? "po-develop" : ""} ${track?.r ? "po-card-lens" : ""} ${print.card.oval ? "po-card-oval" : ""}`}
                  style={{ left: `${print.card.x - print.card.w / 2}%`, top: `${print.card.y}%`, width: `${print.card.w}%`, height: `${print.card.h}%` }}
                />
              ) : (
              <div
                className={`po-card-text ${print.card.letter ? "po-letter" : ""} ${track?.r ? "po-card-round" : ""} ${print.card.oval ? "po-card-oval" : ""}`}
                style={{
                  left: `${print.card.x}%`,
                  top: `${print.card.y}%`,
                  width: `${print.card.w}%`,
                  height: `${print.card.h}%`,
                }}
              >
                <p className={`${headingFont} po-cap`}>{tx.invitation}</p>
                {print.card.letter && (
                  <p className={`${headingFont} po-letter-to`}>
                    {tx.dear}
                    {/* Tối đa hai dòng */}
                    <span className={nameFont} style={{ fontSize: nameFit([guest], "calc(var(--w) * 0.045)", `calc(var(--w) * ${(print.card.w * 0.0146).toFixed(3)})`) }}>
                      {guest}
                    </span>
                  </p>
                )}
                {/* Tên dài thì nhỏ chữ lại cho mỗi tên nằm gọn một dòng trong tờ giấy */}
                <p
                  className={`${nameFont} po-card-names`}
                  style={{ fontSize: nameFit([groomName, brideName], `calc(var(--w) * ${print.card.letter ? 0.074 : 0.062})`, `calc(var(--w) * ${(print.card.w * nameRoom).toFixed(3)})`) }}
                >
                  <span className="po-card-name">{groomName}</span>
                  <span className="po-card-amp">&amp;</span>
                  <span className="po-card-name">{brideName}</span>
                </p>
                <p className={`${headingFont} po-date`}>{dateText}</p>
              </div>
              )}
            </div>
          </div>
        )}
        <span key={`sheen-${round}`} className="po-sheen" aria-hidden />
        {spec.hint !== "tap" && <span key={`seal-${round}`} className="po-seal" aria-hidden />}
        <span className="po-flash" aria-hidden />
      </div>

      {spec.veil && <span className={`po-veil ${spec.veil === "soft" ? "po-veil-soft" : ""}`} aria-hidden />}
      <div key={`top-${round}`} className="po-top op-fit">
        <p className={`${headingFont} po-in text-[11px] font-semibold uppercase tracking-[0.42em]`} style={{ animationDelay: "0.4s" }}>
          {tx.invitation}
        </p>
        <p className={`${nameFont} po-in po-names mt-3`} style={{ animationDelay: "0.7s" }}>
          {groomName}
          <span className="po-amp">&amp;</span>
          {brideName}
        </p>
        {spec.dateOnTop && (
          <p className="po-in mt-3 text-sm font-semibold tracking-[0.32em]" style={{ animationDelay: "1s" }}>
            {dateText}
          </p>
        )}
      </div>

      <div key={`bottom-${round}`} className={`po-bottom op-fit ${spec.lightFoot ? "po-foot-dark" : ""}`}>
        {!spec.dateOnTop && <span className="po-rule po-in" style={{ animationDelay: "1.1s" }} aria-hidden />}
        {print?.guest ? (
          // Ngày và tên khách đã in trên phong bì: phía dưới chỉ còn lời mời và lời nhắc
          <p className="po-in mt-3 text-[11px] font-semibold uppercase tracking-[0.3em] opacity-90" style={{ animationDelay: "1.5s" }}>
            {tx.invited}
          </p>
        ) : (
          <>
            {!spec.dateOnTop && (
              <>
                <p className="po-in mt-3 text-sm font-semibold tracking-[0.32em]" style={{ animationDelay: "1.2s" }}>
                  {dateText}
                </p>
                <p className="po-in mt-6 text-[11px] font-semibold uppercase tracking-[0.3em] opacity-90" style={{ animationDelay: "1.5s" }}>
                  {tx.invited}
                </p>
              </>
            )}
            <p className={`${nameFont} po-in mt-1 text-[1.65rem] leading-tight`} style={{ animationDelay: "1.6s" }}>
              {guest}
            </p>
          </>
        )}
        <p className={`po-in po-hint ${spec.dateOnTop ? "mt-2" : "mt-6"} text-[11px] font-semibold uppercase tracking-[0.3em]`} style={{ animationDelay: "2s" }}>
          {spec.hint === "tap" ? tx.tapOpenCard : spec.hint === "scroll" ? tx.tapScroll : spec.hint === "letter" ? tx.tapWaxLetter : tx.tapWaxSeal}
        </p>
      </div>
    </div>
  );
}

/** Nút "Đóng thiệp" cuối thiệp (chỉ khi màn mở có phim đóng, spec.close): phát CLOSE_EVENT */
export function CloseInvitation({ className = "" }: { className?: string }) {
  const tx = useInvText();
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CLOSE_EVENT))}
      className={`inline-flex items-center gap-2 rounded-full border border-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--bg)] ${className}`}
    >
      <svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="5.5" width="18" height="13" rx="1.5" />
        <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
      </svg>
      {tx.closeInvitation}
    </button>
  );
}
