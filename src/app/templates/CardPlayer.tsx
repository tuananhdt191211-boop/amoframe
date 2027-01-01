"use client";

import { useEffect } from "react";

/**
 * Cho các thẻ mẫu (`.lx-cover[data-film]`, `[data-inside]`) tự mở ra: rê chuột vào là thiệp mở; trên màn cảm ứng thì thẻ nằm giữa
 * màn hình mở một lần. Một bộ điều khiển cho cả trang (hơn 700 thẻ), mỗi lúc chỉ một phim, phim chỉ tải khi sắp chạy.
 * Máy bật "giảm chuyển động" hoặc tiết kiệm dữ liệu thì giữ ảnh tĩnh.
 */
export function CardPlayer() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const SEL = ".lx-cover[data-film], .lx-cover[data-inside]";
    let current: HTMLElement | null = null;
    /** Thẻ vừa mở xong: mở thẻ kế tiếp nếu có (ba tấm đầu trang, hàng thẻ giữa màn cảm ứng) */
    let after = () => {};

    const stop = (el: HTMLElement) => {
      const layer = el.querySelector<HTMLElement>(".lx-play");
      el.classList.remove("is-playing");
      if (!layer) return;
      layer.classList.remove("is-on");
      window.setTimeout(() => {
        if (layer instanceof HTMLVideoElement) {
          layer.pause();
          layer.removeAttribute("src");
          layer.load();
        }
        layer.remove();
      }, 600);
      if (current === el) current = null;
    };

    const play = (el: HTMLElement) => {
      if (current === el || el.querySelector(".lx-play")) return;
      if (current) stop(current);
      current = el;
      const { film, inside } = el.dataset;
      if (film) {
        const v = document.createElement("video");
        v.className = "lx-play";
        v.muted = true;
        v.playsInline = true;
        v.disablePictureInPicture = true;
        v.src = film;
        v.onplaying = () => {
          v.classList.add("is-on");
          el.classList.add("is-playing");
        };
        // Mở xong: phim mờ dần, tấm thiệp bên trong tiến ra
        v.onended = () => {
          stop(el);
          after();
        };
        v.onerror = () => stop(el);
        el.append(v);
        v.play().catch(() => stop(el));
      } else if (inside) {
        const img = new Image();
        img.className = "lx-play lx-inside";
        img.alt = "";
        img.src = inside;
        img
          .decode()
          .then(() => {
            if (current !== el) return;
            el.append(img);
            void img.offsetWidth;
            img.classList.add("is-on");
            window.setTimeout(() => current === el && after(), 2400);
          })
          .catch(() => {});
      }
    };

    // Ba tấm trên mảng đỏ đầu trang: lần lượt mở mỗi tấm một lần (giữa trước), dừng ngay khi khách rê vào thẻ khác
    const stage = [...document.querySelectorAll<HTMLElement>(".lx-stage-cards .lx-cover[data-film]")];
    const queue = [1, 2, 0].flatMap((i) => stage[i] ?? []);
    const nextOnStage = () => {
      const el = queue.shift();
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.bottom > 80 && box.top < innerHeight) play(el);
      else queue.length = 0;
    };
    after = nextOnStage;
    const opening = window.setTimeout(nextOnStage, 1300);
    const byHand = (el: HTMLElement) => {
      window.clearTimeout(opening);
      queue.length = 0;
      play(el);
    };

    if (matchMedia("(hover: hover)").matches) {
      const cardOf = (t: EventTarget | null) => (t instanceof Element ? t.closest(".lx-card") : null);
      let wait = 0;
      const over = (e: PointerEvent) => {
        const card = cardOf(e.target);
        if (!card || cardOf(e.relatedTarget) === card) return;
        const el = card.querySelector<HTMLElement>(SEL);
        window.clearTimeout(wait);
        // Chờ một nhịp: lướt chuột ngang qua cả hàng thì không tải phim nào
        if (el) wait = window.setTimeout(() => byHand(el), 120);
      };
      const out = (e: PointerEvent) => {
        const card = cardOf(e.target);
        if (!card || cardOf(e.relatedTarget) === card) return;
        window.clearTimeout(wait);
        const el = card.querySelector<HTMLElement>(SEL);
        if (el && current === el) stop(el);
      };
      document.addEventListener("pointerover", over);
      document.addEventListener("pointerout", out);
      return () => {
        window.clearTimeout(opening);
        window.clearTimeout(wait);
        document.removeEventListener("pointerover", over);
        document.removeEventListener("pointerout", out);
        if (current) stop(current);
      };
    }

    const seen = new WeakSet<Element>();
    const middle = new Set<HTMLElement>();
    let timer = 0;
    // Hàng thẻ nằm yên giữa màn hình một nhịp thì mở lần lượt từ trái sang, mỗi thẻ một lần
    const nextInRow = () => {
      const el = [...middle].find((m) => !seen.has(m));
      if (!el) return;
      seen.add(el);
      byHand(el);
    };
    const io = new IntersectionObserver(
      (list) => {
        for (const e of list) {
          const el = e.target as HTMLElement;
          if (!e.isIntersecting) {
            middle.delete(el);
            if (current === el) stop(el);
            continue;
          }
          middle.add(el);
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            after = nextInRow;
            if (!current || !middle.has(current)) nextInRow();
          }, 350);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    document.querySelectorAll(SEL).forEach((el) => {
      if (!el.closest(".lx-stage")) io.observe(el);
    });
    return () => {
      window.clearTimeout(opening);
      window.clearTimeout(timer);
      io.disconnect();
      if (current) stop(current);
    };
  }, []);
  return null;
}
