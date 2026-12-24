/**
 * Phản hồi khi chạm vào lá thư đang mở: hình trang trí dưới ngón tay nhảy lên, vài hình nhỏ của mẫu tung ra từ chỗ chạm;
 * và cây bút chạy theo dòng chữ đang hiện. Chạy bằng Web Animations, thêm phần tử vào một lớp riêng (`sky`) mà React không quản lý.
 */

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Hình trang trí dưới điểm chạm (lớp trang trí không nhận chạm nên phải tự dò), hình nhỏ ưu tiên hơn cành và dây ở mép */
function artAt(letter: HTMLElement, x: number, y: number) {
  const hits = [...letter.querySelectorAll<HTMLElement>(".tl-img, .tl-stamp, .tl-seal")].filter((el) => {
    const r = el.getBoundingClientRect();
    return x > r.left - 6 && x < r.right + 6 && y > r.top - 6 && y < r.bottom + 6;
  });
  const area = (el: HTMLElement) => el.offsetWidth * el.offsetHeight;
  return hits.sort((a, b) => area(a) - area(b))[0];
}

const JUMP: Keyframe[] = [
  { translate: "0 0", scale: "1", rotate: "0deg", easing: "ease-in" },
  { translate: "0 3%", scale: "1.12 0.86", offset: 0.14, easing: "ease-out" },
  { translate: "0 -16%", scale: "0.95 1.1", rotate: "-9deg", offset: 0.42, easing: "ease-in" },
  { translate: "0 0", scale: "1.1 0.9", rotate: "5deg", offset: 0.68, easing: "ease-out" },
  { translate: "0 -4%", scale: "1", rotate: "-2deg", offset: 0.84, easing: "ease-in" },
  { translate: "0 0", scale: "1", rotate: "0deg" },
];
const SPIN: Keyframe[] = [
  { rotate: "0deg", scale: "1", easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
  { scale: "1.25", offset: 0.4 },
  { rotate: "360deg", scale: "1" },
];
/** Dấu sáp và con tem có vị trí riêng đặt bằng translate / rotate nên chỉ phóng to rồi về */
const PULSE: Keyframe[] = [1, 1.18, 0.94, 1.06, 1].map((s) => ({ scale: `${s}` }));
const SHAKE: Keyframe[] = [0, -1.6, 1.4, -1, 0.6, 0].map((d) => ({ rotate: `${d}deg` }));

/** Trả về true nếu chạm trúng một hình trang trí */
export function poke(letter: HTMLElement, x: number, y: number) {
  const el = artAt(letter, x, y);
  if (!el) return false;
  if (!calm()) {
    const m = el.dataset.m;
    const edge = m === "breeze" || m === "drop";
    el.animate(!m ? PULSE : edge ? SHAKE : m === "twinkle" || m === "spin" ? SPIN : JUMP, { duration: edge ? 700 : 850 });
  }
  return true;
}

/** Tung `n` hình nhỏ từ điểm (x, y) của khung nhìn */
export function burst(sky: HTMLElement, x: number, y: number, pics: string[], n = 9) {
  if (calm() || sky.childElementCount > 40) return;
  for (let i = 0; i < n; i++) {
    const img = new Image();
    const size = 18 + Math.random() * 20;
    img.src = pics[i % pics.length];
    img.alt = "";
    img.className = "tl-bit";
    img.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    sky.append(img);
    const a = ((i + Math.random() * 0.8) / n) * Math.PI * 2;
    const r = 60 + Math.random() * 80;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r * 0.8 - 50;
    const turn = (Math.random() - 0.5) * 300;
    img.animate(
      [
        { translate: "0 0", scale: "0.2", rotate: "0deg", opacity: 1, easing: "cubic-bezier(0.15, 0.8, 0.4, 1)" },
        { translate: `${dx}px ${dy}px`, scale: "1", rotate: `${turn * 0.6}deg`, opacity: 1, offset: 0.45, easing: "ease-in" },
        { translate: `${dx * 1.25}px ${dy + 130}px`, scale: "0.7", rotate: `${turn}deg`, opacity: 0 },
      ],
      { duration: 1100 + Math.random() * 500, fill: "forwards" },
    ).onfinish = () => img.remove();
  }
}

/** Chữ hiện từng từ: bắt đầu sau START ms, mỗi từ cách nhau step(n) ms (thư dài thì nhanh hơn để không phải chờ lâu) */
export const START = 700;
export const writeStep = (words: number) => Math.round(Math.min(75, 14000 / Math.max(1, words)));

/** Cây bút chạy theo từ đang hiện, trang tự cuộn theo tới khi người đọc tự cuộn hoặc chạm. Trả về hàm dừng. */
export function followPen(letter: HTMLElement, pen: HTMLElement, step: number, onEnd: () => void) {
  const list = [...letter.querySelectorAll<HTMLElement>(".tl-w")];
  if (!list.length || calm()) {
    onEnd();
    return () => {};
  }
  const t0 = performance.now();
  let raf = 0;
  let scroll = true;
  let scrolledAt = 0;
  const hands = () => (scroll = false);
  const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  for (const e of events) addEventListener(e, hands, { passive: true });
  const stop = () => {
    cancelAnimationFrame(raf);
    pen.style.opacity = "0";
    for (const e of events) removeEventListener(e, hands);
  };
  const tick = (now: number) => {
    const at = (now - t0 - START) / step;
    if (at >= list.length + 6) {
      stop();
      onEnd();
      return;
    }
    if (at >= 0) {
      const i = Math.min(list.length - 1, Math.floor(at));
      const w = list[i];
      const r = w.getBoundingClientRect();
      const k = Math.min(1, at - i);
      const wiggle = Math.sin(now / 45) * r.height * 0.1;
      pen.style.opacity = at > list.length ? "0" : "1";
      pen.style.translate = `${r.left + r.width * k}px ${r.top + r.height * 0.72 + wiggle}px`;
      if (scroll && r.bottom > innerHeight * 0.8 && now - scrolledAt > 900) {
        scrolledAt = now;
        w.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return stop;
}
