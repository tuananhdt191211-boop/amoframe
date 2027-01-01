"use client";

import { useEffect, useRef, useState } from "react";
import { CLOSE_EVENT, OPEN_EVENT } from "./MusicPlayer";
import { useInvText } from "./InvLang";

/** Phần tử khách bấm vào để làm việc khác: không tính là chạm vào chỗ trống */
const INTERACTIVE = "a, button, input, textarea, select, label, iframe, audio, [role=dialog], [data-no-tap]";
const SPEED = 45; // px mỗi giây

/**
 * Tương tác sau khi mở thiệp:
 * - Tự cuộn chậm từ trên xuống (dừng ngay khi khách vuốt, lăn chuột hay bấm phím).
 * - Chạm vào chỗ trống: bung hạt `glyph` tại chỗ chạm và bật/tắt tự cuộn.
 * Tắt hết khi khách bật "giảm chuyển động".
 */
export function Interactions({ glyph, autoScroll = true }: { glyph: string; /** false: thân "deck" không cuộn, chỉ giữ hạt bung khi chạm */ autoScroll?: boolean }) {
  const tx = useInvText();
  const [opened, setOpened] = useState(false);
  const [auto, setAuto] = useState(false);
  const frame = useRef<number | null>(null);
  const lastTouch = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let y = 0;
    let lastT: number | null = null;
    let applied = 0;
    let leaving: MutationObserver | undefined;
    let later: number | undefined;

    const stop = () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      setAuto(false);
    };
    const step = (t: number) => {
      // Trang bị cuộn bởi thứ khác (kéo thanh cuộn...) thì dừng
      if (Math.abs(window.scrollY - applied) > 25) return stop();
      const dt = lastT === null ? 0 : Math.min((t - lastT) / 1000, 0.1);
      lastT = t;
      y += SPEED * dt;
      window.scrollTo(0, y);
      applied = window.scrollY;
      if (y >= document.documentElement.scrollHeight - window.innerHeight - 2) return stop();
      frame.current = requestAnimationFrame(step);
    };
    const start = () => {
      if (!autoScroll || frame.current !== null) return;
      if (window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2) return;
      y = applied = window.scrollY;
      lastT = null;
      setAuto(true);
      frame.current = requestAnimationFrame(step);
    };

    const onOpen = () => {
      setOpened(true);
      const tapped = Date.now();
      // Sau khi màn mở đầu và animation phần đầu chạy xong. Màn mở dài (phim mở phong bì) thì đợi nó
      // rời đi đã: cuộn trang bên dưới lúc phim còn chạy làm cả màn mở rung.
      const root = document.documentElement;
      const go = () => void (later = window.setTimeout(start, Math.max(3600 - (Date.now() - tapped), 2200)));
      if ("invOpen" in root.dataset) return void go();
      leaving = new MutationObserver(() => {
        if (!("invOpen" in root.dataset)) return;
        leaving?.disconnect();
        go();
      });
      leaving.observe(root, { attributes: true, attributeFilter: ["data-inv-open"] });
    };
    // Đóng thiệp lại: dừng tự cuộn và bỏ hẹn giờ cuộn của lần mở trước
    const onClose = () => {
      leaving?.disconnect();
      window.clearTimeout(later);
      stop();
    };
    const onTouch = () => {
      if (frame.current !== null) {
        lastTouch.current = Date.now();
        stop();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!("invOpen" in document.documentElement.dataset)) return;
      if ((e.target as Element).closest(INTERACTIVE)) return;
      burst(e.clientX, e.clientY, glyph);
      // Trên điện thoại cú chạm vừa dừng tự cuộn sẽ sinh thêm click: bỏ qua để không bật lại ngay
      if (Date.now() - lastTouch.current < 400) return;
      if (frame.current !== null) stop();
      else start();
    };
    const toggle = () => (frame.current !== null ? stop() : start());

    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener(CLOSE_EVENT, onClose);
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("keydown", stop);
    document.addEventListener("click", onClick);
    window.addEventListener(TOGGLE_EVENT, toggle);
    return () => {
      stop();
      leaving?.disconnect();
      window.clearTimeout(later);
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener(CLOSE_EVENT, onClose);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("keydown", stop);
      document.removeEventListener("click", onClick);
      window.removeEventListener(TOGGLE_EVENT, toggle);
    };
  }, [glyph, autoScroll]);

  if (!opened || !autoScroll) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_EVENT))}
      className="fixed bottom-5 left-5 z-40 flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)]/90 px-4 text-xs text-[var(--text)] shadow-lg ring-1 ring-[var(--accent)]/30 backdrop-blur"
    >
      {auto ? tx.stopScroll : tx.autoScroll}
    </button>
  );
}

const TOGGLE_EVENT = "invitation:autoscroll";

/** Bung vài hạt từ điểm chạm; tạo phần tử trực tiếp để không phải render lại React */
function burst(x: number, y: number, glyph: string) {
  for (let i = 0; i < 7; i++) {
    const el = document.createElement("span");
    const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
    const dist = 40 + Math.random() * 45;
    el.className = "burst";
    el.textContent = glyph;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.fontSize = `${12 + Math.random() * 12}px`;
    el.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    el.style.setProperty("--dy", `${Math.sin(angle) * dist - 20}px`);
    el.style.setProperty("--r", `${(Math.random() - 0.5) * 120}deg`);
    el.addEventListener("animationend", () => el.remove());
    // Gắn vào gốc thiệp để dùng được biến màu --fx
    (document.querySelector(".inv") ?? document.body).appendChild(el);
  }
}
