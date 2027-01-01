"use client";

import { Icon } from "@/components/MenuIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { SlideView } from "@/app/slideshow/SlideView";
import "@/app/slideshow/slideshow.css";
import { useTr } from "@/components/useSiteLang";
import { autoPages, pageLayouts, type AutoPage } from "@/lib/collage";
import type { ShowSlide } from "@/lib/slideshow-show";
import { fxAt } from "@/lib/slideshow-slides";
import { studioMediaUrl } from "@/lib/studio-tags";

export type ShowPhotoItem = { id: string; width: number; height: number };

const SECONDS = [4, 6, 9] as const;

/** Ảnh album thành các trang vừa với màn đang xem: nhóm thợ đã ghép đi cùng nhau, ảnh còn lại tự ghép 1–5 tấm theo thứ tự */
function pagesFor(items: ShowPhotoItem[], groups: string[][], ratio: number): AutoPage[] {
  const shots = new Map(items.map((i) => [i.id, { id: i.id, ratio: i.width / i.height }]));
  const groupOf = new Map<string, string[]>();
  for (const g of groups) for (const id of g) if (!groupOf.has(id)) groupOf.set(id, g);
  const out: AutoPage[] = [];
  const shown = new Set<string>();
  let run: { id: string; ratio: number }[] = [];
  const flush = () => {
    out.push(...autoPages(run, ratio));
    run = [];
  };
  for (const it of items) {
    if (shown.has(it.id)) continue;
    const g = groupOf.get(it.id)?.filter((id) => shots.has(id) && !shown.has(id)) ?? [];
    if (g.length > 1) {
      flush();
      g.forEach((id) => shown.add(id));
      out.push(pageLayouts(g.map((id) => shots.get(id)!), ratio, 1)[0]);
    } else {
      shown.add(it.id);
      run.push(shots.get(it.id)!);
    }
  }
  flush();
  return out;
}

/**
 * Trình chiếu album Studio toàn màn hình: cùng cách vẽ với slideshow tiệc cưới (SlideView), nhưng mỗi trang xếp theo đúng hình
 * dáng màn đang xem, nên điện thoại cầm dọc cũng đầy màn mà không cắt ảnh. Chạm hai bên để chuyển, chạm giữa để dừng.
 */
export default function AlbumShow({ items, groups, onClose }: { items: ShowPhotoItem[]; groups: string[][]; onClose: () => void }) {
  const tr = useTr();
  const [ratio, setRatio] = useState(() => window.innerWidth / window.innerHeight);
  const [at, setAt] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [secs, setSecs] = useState<number>(SECONDS[1]);
  const [controls, setControls] = useState(true);

  // Thanh địa chỉ điện thoại co giãn làm đổi chiều cao chút ít: chỉ xếp lại khi xoay máy / đổi cỡ cửa sổ rõ rệt
  useEffect(() => {
    const on = () =>
      setRatio((r) => {
        const next = window.innerWidth / window.innerHeight;
        return Math.abs(Math.log(next / r)) > 0.2 ? next : r;
      });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const pages = useMemo(() => pagesFor(items, groups, Math.min(2.4, Math.max(0.42, ratio))), [items, groups, ratio]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const n = pages.length;
  const index = Math.min(at, n - 1);
  const slideOf = (i: number): ShowSlide => {
    const p = pages[i];
    return {
      kind: "group",
      layout: "smart",
      boxes: p.boxes,
      ...(p.kind !== "grid" && { card: p.kind }),
      photos: p.ids.map((id) => ({ src: studioMediaUrl(id, "preview"), width: byId.get(id)!.width, height: byId.get(id)!.height })),
    };
  };
  const go = useCallback(
    (d: number) => {
      setPrev(index);
      setAt((index + d + n) % n);
    },
    [index, n],
  );

  // Chỉ chuyển trang khi ảnh của trang sau đã tải xong, mạng chậm không hiện ô trống
  useEffect(() => {
    if (n < 2) return;
    let off = false;
    const wait = Promise.all(
      pages[(index + 1) % n].ids.map((id) => {
        const img = new Image();
        img.src = studioMediaUrl(id, "preview");
        return img.decode().catch(() => null);
      }),
    );
    if (paused) return;
    const t = setTimeout(() => void wait.then(() => !off && go(1)), (secs + (pages[index].ids.length - 1) * 0.6) * 1000);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [index, n, pages, paused, secs, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  // Nút điều khiển tự ẩn
  useEffect(() => {
    if (!controls || paused) return;
    const t = setTimeout(() => setControls(false), 3000);
    return () => clearTimeout(t);
  }, [controls, paused, index]);

  // Khóa cuộn trang phía sau, giữ màn hình sáng
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (gone ? l.release() : void (lock = l)))
      .catch(() => null);
    return () => {
      gone = true;
      document.body.style.overflow = before;
      void lock?.release().catch(() => null);
    };
  }, []);

  const btn = "grid h-11 min-w-11 place-items-center rounded-full bg-black/55 px-3 text-sm font-semibold text-white hover:bg-black/75";
  return createPortal(
    <div
      className="ss-root"
      role="dialog"
      aria-modal="true"
      aria-label={tr("Trình chiếu album", "Album slideshow")}
      onPointerMove={(e) => e.pointerType === "mouse" && setControls(true)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        const x = e.clientX / window.innerWidth;
        if (x < 0.25) go(-1);
        else if (x > 0.75) go(1);
        else {
          setPaused((p) => !p);
          setControls(true);
        }
      }}
    >
      {[prev, index].map((i, layer) =>
        i === null || i >= n || (layer === 0 && i === index) ? null : <SlideView key={`s-${i}`} slide={slideOf(i)} i={i} fx={fxAt(undefined, "auto", index)} leaving={layer === 0} seconds={secs + 4} paused={paused} />,
      )}
      <div className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] transition-opacity duration-300 ${controls || paused ? "" : "pointer-events-none opacity-0"}`} style={{ zIndex: 50 }}>
        <button type="button" className={btn} onClick={() => go(-1)} aria-label={tr("Trang trước", "Previous")}>
          <Icon name="arrowLeft" />
        </button>
        <button type="button" className={btn} onClick={() => setPaused((p) => !p)}>
          {paused ? tr("Chạy tiếp", "Play") : tr("Dừng", "Pause")}
        </button>
        <button type="button" className={btn} onClick={() => setSecs(SECONDS[(SECONDS.indexOf(secs as 4) + 1) % SECONDS.length])} aria-label={tr("Đổi thời gian mỗi trang", "Change seconds per page")}>
          {tr(`${secs} giây`, `${secs}s`)}
        </button>
        <span className="min-w-12 text-center text-sm tabular-nums text-white [text-shadow:0_1px_3px_#000]">
          {index + 1}/{n}
        </span>
        <button type="button" className={btn} onClick={() => go(1)} aria-label={tr("Trang sau", "Next")}>
          <Icon name="arrowRight" />
        </button>
        <button type="button" className={btn} onClick={onClose} aria-label={tr("Đóng", "Close")}>
          <Icon name="close" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
