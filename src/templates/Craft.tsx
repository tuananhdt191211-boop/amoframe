"use client";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { CRAFT_DEFAULT, craftOps, makeMotif, type CraftColors, type CraftKind, type MotifSeed, type MotifShape } from "./craft-paint";

/**
 * Hoa văn riêng của cặp đôi vẽ lên canvas 2D bằng đúng chất liệu của mẫu (chỉ thêu, vỏ trai, mực in, men lam).
 * `live`: vẽ dần từng nét khi khách vừa mở thiệp; không thì vẽ một lần khi cuộn tới. Thuần trang trí nên aria-hidden.
 */
export function MotifCanvas({
  kind,
  colors = CRAFT_DEFAULT[kind],
  seed,
  shape,
  live,
  className = "",
  style,
}: {
  kind: CraftKind;
  colors?: CraftColors;
  seed: MotifSeed;
  shape: MotifShape;
  live?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { groom, bride, date, salt } = seed;
  const motif = useMemo(() => makeMotif({ groom, bride, date, salt }, shape), [groom, bride, date, salt, shape]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let started = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      if (started) return;
      started = true;
      const px = Math.min(12, Math.max(3, (canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)) / motif.w));
      canvas.width = Math.round(motif.w * px);
      canvas.height = Math.round(motif.h * px);
      const g = canvas.getContext("2d");
      if (!g) return;
      g.scale(px, px);
      const ops = craftOps(kind, motif, colors);
      const dur = live && !reduced ? 2600 : 0;
      let i = 0;
      let t0 = 0;
      const step = (now: number) => {
        t0 ||= now;
        const p = dur ? (now - t0) / dur : 1;
        while (i < ops.length && i / ops.length <= p) ops[i++].run({ g });
        if (i < ops.length) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        // Đợi khách mở thiệp rồi mới vẽ, để khách thấy hoa văn hiện dần
        const root = document.documentElement;
        if (!live || root.dataset.invOpen !== undefined) return draw();
        mo = new MutationObserver(() => {
          if (root.dataset.invOpen === undefined) return;
          mo?.disconnect();
          draw();
        });
        mo.observe(root, { attributes: true, attributeFilter: ["data-inv-open"] });
      },
      { rootMargin: "200px" },
    );
    let mo: MutationObserver | undefined;
    io.observe(canvas);
    return () => {
      io.disconnect();
      mo?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [motif, kind, colors, live]);

  return <canvas ref={ref} aria-hidden className={`cr-motif block ${className}`} style={{ aspectRatio: `${motif.w} / ${motif.h}`, ...style }} />;
}
