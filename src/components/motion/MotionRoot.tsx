"use client";

import { useEffect } from "react";

/**
 * Chuyển động khi cuộn cho mọi trang của site (gốc .br-theme / .lx-page; thiệp cưới, trò chơi, quản trị không có lớp này nên đứng ngoài).
 *
 * Nguyên tắc: nội dung không bao giờ phụ thuộc vào JavaScript để hiện ra. HTML từ server luôn hiện đủ; chỉ những phần tử
 * còn NẰM DƯỚI màn hình lúc quét mới được gắn một hoạt ảnh (Web Animations API) đang dừng ở khung đầu, rồi chạy khi cuộn tới.
 * Không thêm class hay style vào DOM nên không đụng React. Dùng `translate` / `scale` riêng để không đè transform có sẵn.
 *
 * Tự nhận: tiêu đề h2, thẻ trong lưới (.grid > *), figure, article, dòng kẻ .hm-rule. Ảnh .hm-photo và [data-mo="photo"] mở ra
 * như kéo màn. [data-mo="off"]: bỏ qua cả nhánh. Phần tử nằm trong một phần tử đã nhận thì đi theo cha, không chạy riêng
 * (trừ ảnh kéo màn). Lưới dùng content-visibility (739 mẫu thiệp) phải đặt data-mo="off": đo và gắn hoạt ảnh vào
 * hàng trăm thẻ chưa vẽ làm máy yếu bị giật.
 */

const PHOTO = '.hm-photo, [data-mo="photo"]';
const RISE = 'h2, .grid > *, figure, article, .hm-rule, .ui-list > *, [data-mo="rise"], [data-mo="group"] > *';
const SKIP = 'form, nav, header, dialog, [role="dialog"], [data-mo="off"], .mo-film, .maplibregl-map, [contenteditable]';
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Mỗi lần quét gắn tối đa bấy nhiêu phần tử (trang có danh sách rất dài) */
const LIMIT = 240;

export function MotionRoot() {
  useEffect(() => {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new WeakSet<Element>();
    const waiting = new Map<Element, Animation[]>();

    const run = (els: Element[]) => {
      els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      els.forEach((el, i) => {
        const list = waiting.get(el);
        waiting.delete(el);
        io.unobserve(el);
        list?.forEach((a) => {
          a.effect?.updateTiming({ delay: Math.min(i, 7) * 70 });
          a.play();
          a.onfinish = () => a.cancel();
        });
      });
    };
    const io = new IntersectionObserver((list) => run(list.filter((e) => e.isIntersecting).map((e) => e.target)), { rootMargin: "0px 0px -7% 0px" });

    const scan = () => {
      const vh = window.innerHeight;
      const quiet = location.pathname.startsWith("/dashboard");
      const found: { el: HTMLElement; photo: boolean }[] = [];
      const taken = new Set<Element>();
      for (const el of document.querySelectorAll<HTMLElement>(`:is(.br-theme, .lx-page) :is(${PHOTO}, ${RISE})`)) {
        if (found.length >= LIMIT) break;
        if (seen.has(el)) continue;
        seen.add(el);
        const photo = el.matches(PHOTO);
        const r = el.getBoundingClientRect();
        // Đã thấy trên màn hình, ẩn, hoặc là khối bố cục lớn (các phần tử con tự chạy)
        if (r.height === 0 || r.top < vh || (!photo && r.height > vh * 0.95) || el.closest(SKIP)) continue;
        if (!photo) {
          let p = el.parentElement;
          while (p && !taken.has(p)) p = p.parentElement;
          if (p) continue;
          taken.add(el);
        }
        found.push({ el, photo });
      }
      for (const { el, photo } of found) {
        const timing: KeyframeAnimationOptions = { duration: photo ? 1100 : quiet ? 450 : 800, easing: EASE, fill: "backwards" };
        const list = photo
          ? [
              el.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], timing),
              ...[...el.querySelectorAll("img")].slice(0, 1).map((img) => img.animate([{ scale: 1.18 }, { scale: 1 }], { ...timing, duration: 1500 })),
            ]
          : [el.animate([{ opacity: 0, translate: `0 ${quiet ? 14 : 34}px` }, { opacity: 1, translate: "0 0" }], timing)];
        list.forEach((a) => a.pause());
        waiting.set(el, list);
        io.observe(el);
      }
    };

    // Phần tử sát đáy trang có thể không bao giờ lên khỏi vạch 7%: tới cuối trang thì chạy hết
    const atEnd = () => {
      if (waiting.size && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        run([...waiting.keys()].filter((el) => el.isConnected && el.getBoundingClientRect().top < window.innerHeight));
      }
    };
    // In trang hoặc lưu PDF: hiện hết
    const showAll = () => {
      waiting.forEach((list) => list.forEach((a) => a.cancel()));
      waiting.clear();
      io.disconnect();
    };

    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(scan, 80);
    };
    const mo = new MutationObserver((list) => list.some((m) => m.addedNodes.length) && later());
    scan();
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", atEnd, { passive: true });
    window.addEventListener("beforeprint", showAll);
    return () => {
      window.clearTimeout(timer);
      mo.disconnect();
      showAll();
      window.removeEventListener("scroll", atEnd);
      window.removeEventListener("beforeprint", showAll);
    };
  }, []);
  return null;
}
