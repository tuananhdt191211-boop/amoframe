"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { outerOf, type CollageDesign } from "@/lib/studio-collage";
import type { ShowPhotoItem } from "./AlbumShow";
import { CollageSave } from "./CollageSave";
import { CollageView } from "./CollageView";

// Chỉ tải khi khách bấm: màn trình chiếu và bàn ghép ảnh kéo theo nhiều font và mã
const AlbumShow = dynamic(() => import("./AlbumShow"), { ssr: false });
const CollageStudio = dynamic(() => import("./CollageStudio").then((m) => m.CollageStudio), { ssr: false });

type Item = ShowPhotoItem & { original: boolean };
type Open = { what: "show" } | { what: "make" } | { what: "view"; n: number };

/**
 * Ảnh ghép trên trang album của khách: nút Trình chiếu, nút Tự ghép ảnh (chỉ khách được tải ảnh) và các tấm thợ đã ghép.
 * Mỗi khung mở ra thêm một mục lịch sử, nên nút Quay lại của điện thoại đóng khung thay vì thoát album.
 */
export function AlbumCollages({ collages, items, slug, canDownload }: { collages: { id: string; design: CollageDesign }[]; items: Item[]; slug: string; canDownload: boolean }) {
  const tr = useTr();
  const [open, setOpen] = useState<Open | null>(null);
  const pushed = useRef(false);
  const show = (o: Open) => {
    window.history.pushState({ ...window.history.state, studioPanel: true }, "");
    pushed.current = true;
    setOpen(o);
  };
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else setOpen(null);
  }, []);
  const isOpen = !!open;
  useEffect(() => {
    if (!isOpen) return;
    const onPop = () => {
      pushed.current = false;
      setOpen(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isOpen]);
  const groups = useMemo(() => collages.map((c) => c.design.ids), [collages]);
  const originals = items.filter((i) => i.original).map((i) => i.id);

  if (items.length < 2) return null;
  const pill = "inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-stone-500";
  return (
    <>
      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {items.length > 2 && (
          <button type="button" className={pill} onClick={() => show({ what: "show" })}>
            <Icon name="play" /> {tr("Trình chiếu", "Play slideshow")}
          </button>
        )}
        {canDownload && (
          <button type="button" className={pill} onClick={() => show({ what: "make" })}>
            <Icon name="collage" /> {tr("Tự ghép ảnh", "Make a collage")}
          </button>
        )}
      </div>

      {collages.length > 0 && (
        <section id="anh-ghep" className="mb-10 scroll-mt-24">
          <h2 className="mb-4 text-xl font-normal">{tr("Ảnh ghép", "Collages")}</h2>
          <ul className={collages.length === 1 ? "mx-auto max-w-2xl" : "columns-1 gap-4 sm:columns-2 lg:columns-3"}>
            {collages.map((c, n) => (
              <li key={c.id} className="mb-4 break-inside-avoid">
                <button type="button" onClick={() => show({ what: "view", n })} aria-label={c.design.title ?? tr(`Mở ảnh ghép ${n + 1}`, `Open collage ${n + 1}`)} className="block w-full overflow-hidden rounded-lg shadow-sm ring-1 ring-stone-200">
                  <CollageView design={c.design} variant={collages.length === 1 ? "preview" : "thumb"} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open?.what === "show" && <AlbumShow items={items} groups={groups} onClose={close} />}
      {open?.what === "view" && collages[open.n] && (
        <Viewer n={open.n} count={collages.length} design={collages[open.n].design} originals={originals} name={`${slug}-ghep-${open.n + 1}`} canDownload={canDownload} onGo={(n) => setOpen({ what: "view", n })} onClose={close} />
      )}
      {open?.what === "make" && (
        <Panel label={tr("Tự ghép ảnh", "Make a collage")} onClose={close}>
          <p className="max-w-2xl text-sm text-stone-600">{tr("Chọn những tấm bạn thích, chỉnh cho ưng rồi tải về máy. Ảnh ghép của bạn không lưu lên album.", "Pick the photos you love, adjust, then download. Your collage is not saved to the album.")}</p>
          <CollageStudio slug={slug} shots={items.map((i) => ({ id: i.id, ratio: i.width / i.height, picked: false, original: i.original }))} />
        </Panel>
      )}
    </>
  );
}

function useEscape(onClose: () => void, onKey?: (key: string) => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => (e.key === "Escape" ? onClose() : onKey?.(e.key));
    window.addEventListener("keydown", on);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", on);
      document.body.style.overflow = before;
    };
  }, [onClose, onKey]);
}

/** Khung trắng phủ kín trang, cuộn riêng */
function Panel({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const tr = useTr();
  useEscape(onClose);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label} className="br-theme fixed inset-0 z-[90] overflow-y-auto bg-white [--cl-top:0rem]">
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="font-display text-3xl">{label}</p>
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700">
            {tr("Đóng", "Close")}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Xem một ảnh ghép toàn màn hình */
function Viewer({ n, count, design, originals, name, canDownload, onGo, onClose }: { n: number; count: number; design: CollageDesign; originals: string[]; name: string; canDownload: boolean; onGo: (n: number) => void; onClose: () => void }) {
  const tr = useTr();
  const onKey = useCallback(
    (key: string) => {
      if (key === "ArrowRight") onGo((n + 1) % count);
      if (key === "ArrowLeft") onGo((n - 1 + count) % count);
    },
    [n, count, onGo],
  );
  useEscape(onClose, onKey);
  const btn = "inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-white/15 px-3 text-sm font-semibold text-white hover:bg-white/25";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("Ảnh ghép", "Collage")} className="fixed inset-0 z-[90] flex flex-col bg-[#12090c]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="grid min-h-0 flex-1 place-items-center p-3 sm:p-8" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="w-full" style={{ maxWidth: `calc((100svh - 9rem) * ${outerOf(design).ratio})` }}>
          <CollageView design={design} variant="preview" />
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {count > 1 && (
          <button type="button" className={btn} onClick={() => onGo((n - 1 + count) % count)} aria-label={tr("Tấm trước", "Previous")}>
            <Icon name="arrowLeft" />
          </button>
        )}
        {canDownload && <CollageSave design={design} originals={originals} name={name} className={`${btn} gap-2`} />}
        {count > 1 && (
          <button type="button" className={btn} onClick={() => onGo((n + 1) % count)} aria-label={tr("Tấm sau", "Next")}>
            <Icon name="arrowRight" />
          </button>
        )}
        <button type="button" className={btn} onClick={onClose}>
          {tr("Đóng", "Close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
