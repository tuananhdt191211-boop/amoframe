"use client";
/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn */

import { Icon } from "@/components/MenuIcon";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type React from "react";
import { DesignElView, SlideBackdrop, SlideParticlesLayer, SlideView, resolveBg } from "@/app/slideshow/SlideView";
import { useTr } from "@/components/useSiteLang";
import { PhotoAdjustDialog } from "./PhotoAdjustDialog";
import { photoUrl } from "@/lib/media";
import { toShowSlide, type ShowEl, type ShowPhoto } from "@/lib/slideshow-show";
import {
  BG_GROUPS,
  EL_ANIMS,
  EL_TEXT_MAX,
  MAX_ELEMENTS,
  PHOTO_FRAMES,
  SLIDE_BGS,
  SLIDE_BG_KEYS,
  SLIDE_FONTS,
  SLIDE_FX,
  SLIDE_FX_KEYS,
  SLIDE_MOTIONS,
  SLIDE_PARTICLES,
  SLIDE_SECS,
  TEXT_COLORS,
  isElAnim,
  isFont,
  isFx,
  isMotion,
  isParticles,
  type DesignDecoEl,
  type DesignEl,
  type DesignPhotoEl,
  type DesignTextEl,
  type PhotoFrame,
  type SlideBg,
  type SlideItem,
} from "@/lib/slideshow-slides";
import { SLIDE_FONT_FAMILY } from "@/app/slideshow/fonts";
import { DECOR, DECOR_GROUPS, DECOR_KEYS, decorHeight, decorUrl, type DecorId } from "@/lib/slideshow-decor";

type Photo = { id: string; storageKey: string; width: number; height: number };
export type DesignSlide = Extract<SlideItem, { kind: "design" }>;
type Drag = { mode: "move" | "resize" | "width" | "rotate"; i: number; sx: number; sy: number; start: DesignEl; rect: DOMRect; cx: number; cy: number };

/** Khoảng hút vào giữa slide khi kéo (%) */
const SNAP = 1.5;
const round = (v: number) => Math.round(v * 10) / 10;

/**
 * Trình thiết kế một slide tự do: khung 16:9 kéo thả chữ và ảnh (kéo để di chuyển, góc dưới phải để đổi cỡ, nút tròn
 * phía trên để xoay, hút vào giữa slide), bảng thuộc tính bên phải (chữ, font, màu, khung ảnh, hiệu ứng hiện ra, lớp trên
 * dưới), nền + hạt bay của slide khi không chọn gì. Phím mũi tên nhích, Delete xóa. "Xong" trả slide về danh sách.
 */
export function DesignStudio({
  initial,
  photos,
  names,
  onDone,
  onClose,
}: {
  initial: DesignSlide;
  photos: Photo[];
  names: [string, string];
  onDone: (slide: DesignSlide) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [slide, setSlide] = useState<DesignSlide>(initial);
  const [sel, setSel] = useState<number | null>(null);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [pick, setPick] = useState<{ el: number } | { bg: true } | null>(null);
  /** Bảng chọn vật trang trí: thêm mới (el = null) hoặc đổi vật của phần tử `el` */
  const [decoPick, setDecoPick] = useState<{ el: number | null } | null>(null);
  const [adjusting, setAdjusting] = useState<number | null>(null);
  const [play, setPlay] = useState<number | null>(null);
  const canvas = useRef<HTMLDivElement | null>(null);
  const textBox = useRef<HTMLTextAreaElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const changed = slide !== initial;

  const byId = new Map(photos.map((p) => [p.id, p]));
  const lg = (id: string): ShowPhoto | null => {
    const p = byId.get(id);
    return p ? { src: photoUrl(p.storageKey, "lg"), width: p.width, height: p.height } : null;
  };
  const show = toShowSlide(slide, lg);
  const els: ShowEl[] = show && show.kind === "design" ? show.els : [];
  const bg = resolveBg(slide.bg, show?.bgSrc, "gold");
  const cur = sel !== null ? slide.els[sel] : null;

  const setEls = (next: DesignEl[]) => setSlide((s) => ({ ...s, els: next }));
  const patchEl = (i: number, p: Partial<DesignTextEl> | Partial<DesignPhotoEl> | Partial<DesignDecoEl>) => setSlide((s) => ({ ...s, els: s.els.map((e, k) => (k === i ? ({ ...e, ...p } as DesignEl) : e)) }));
  const patchSlide = (p: Partial<DesignSlide>) => setSlide((s) => ({ ...s, ...p }));
  const add = (el: DesignEl) => {
    if (slide.els.length >= MAX_ELEMENTS) return;
    setEls([...slide.els, el]);
    setSel(slide.els.length);
  };
  const remove = (i: number) => {
    setEls(slide.els.filter((_, k) => k !== i));
    setSel(null);
  };
  const layer = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= slide.els.length) return;
    const next = [...slide.els];
    [next[i], next[j]] = [next[j], next[i]];
    setEls(next);
    setSel(j);
  };
  const duplicate = (i: number) => {
    const e = slide.els[i];
    if (slide.els.length >= MAX_ELEMENTS) return;
    setEls([...slide.els, { ...e, x: round(Math.min(90, e.x + 3)), y: round(Math.min(90, e.y + 4)) }]);
    setSel(slide.els.length);
  };

  /* ── Kéo thả: theo dõi chuột trên window từ lúc nhấn đến lúc thả ── */
  const begin = (e: React.PointerEvent, i: number, mode: Drag["mode"]) => {
    if (e.button !== 0 || !canvas.current) return;
    e.preventDefault();
    e.stopPropagation();
    // preventDefault chặn focus mặc định: đưa focus vào khung để phím mũi tên / Delete hoạt động
    canvas.current.focus({ preventScroll: true });
    setSel(i);
    const node = (e.currentTarget as HTMLElement).closest(".ss-el") as HTMLElement | null;
    const box = node?.getBoundingClientRect();
    drag.current = {
      mode,
      i,
      sx: e.clientX,
      sy: e.clientY,
      start: slide.els[i],
      rect: canvas.current.getBoundingClientRect(),
      cx: box ? box.left + box.width / 2 : e.clientX,
      cy: box ? box.top + box.height / 2 : e.clientY,
    };
    const onMove = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = ((ev.clientX - d.sx) / d.rect.width) * 100;
      const dy = ((ev.clientY - d.sy) / d.rect.height) * 100;
      const s = d.start;
      if (d.mode === "move") {
        let x = s.x + dx;
        let y = s.y + dy;
        const h = s.t === "photo" ? s.h : s.t === "deco" ? decorHeight(s.deco, s.w) : null;
        const v = Math.abs(x + s.w / 2 - 50) < SNAP;
        if (v) x = 50 - s.w / 2;
        const hz = h !== null && Math.abs(y + h / 2 - 50) < SNAP;
        if (hz && h !== null) y = 50 - h / 2;
        setGuides({ v, h: hz });
        patchEl(d.i, { x: round(Math.max(-20, Math.min(100, x))), y: round(Math.max(-20, Math.min(100, y))) });
      } else if (d.mode === "rotate") {
        let deg = (Math.atan2(ev.clientY - d.cy, ev.clientX - d.cx) * 180) / Math.PI + 90;
        if (deg > 180) deg -= 360;
        const snap = Math.round(deg / 15) * 15;
        if (Math.abs(deg - snap) < 4) deg = snap;
        patchEl(d.i, { rot: Math.round(deg) || undefined });
      } else if (s.t === "deco") {
        // Vật trang trí: đổi độ rộng, chiều cao theo tỉ lệ ảnh
        patchEl(d.i, { w: round(Math.max(2, Math.min(140, s.w + dx))) });
      } else if (s.t === "photo") {
        // Góc: đổi rộng và cao; giữ Shift để giữ tỉ lệ
        const w = Math.max(4, s.w + dx);
        const h = ev.shiftKey ? (w / s.w) * s.h : Math.max(4, s.h + dy);
        patchEl(d.i, { w: round(Math.min(140, w)), h: round(Math.min(140, h)) });
      } else if (d.mode === "width") {
        patchEl(d.i, { w: round(Math.max(5, Math.min(140, s.w + dx))) });
      } else {
        // Góc của chữ: phóng cả khung và cỡ chữ theo cùng tỉ lệ
        const k = Math.max(0.15, (s.w + dx) / s.w);
        patchEl(d.i, { w: round(Math.min(140, s.w * k)), size: round(Math.max(1, Math.min(40, s.size * k))) });
      }
    };
    const onUp = () => {
      drag.current = null;
      setGuides({ v: false, h: false });
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (sel === null || (e.target as HTMLElement).closest("input,textarea,select")) return;
    const step = e.shiftKey ? 5 : 0.5;
    const el = slide.els[sel];
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      patchEl(sel, { x: round(el.x + moves[e.key][0]), y: round(el.y + moves[e.key][1]) });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(sel);
    } else if (e.key === "Escape") setSel(null);
  };

  const close = () => {
    if (!changed || confirm(tr("Bỏ các thay đổi trên slide này?", "Discard your changes to this slide?"))) onClose();
  };

  const darkBg = SLIDE_BGS[bg].dark;
  const newText = (kind: "title" | "script" | "body"): DesignTextEl => {
    const color = darkBg ? "#fbf3ea" : "#3b2f2a";
    if (kind === "title") return { t: "text", text: tr("Tiêu đề", "Title"), x: 15, y: 38, w: 70, size: 10, font: "playfair", color, anim: "rise" };
    if (kind === "script") return { t: "text", text: `${names[0]} & ${names[1]}`, x: 10, y: 40, w: 80, size: 12, font: "greatVibes", color, anim: "blur" };
    return { t: "text", text: tr("Nhập nội dung", "Your text"), x: 25, y: 60, w: 50, size: 4, font: "quicksand", color, anim: "fade" };
  };

  const btn = "rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:border-rose-400 hover:text-rose-600 disabled:opacity-40";
  const label = "block text-xs font-semibold text-stone-500";
  const select = "mt-1 w-full rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm";
  const full = slide.els.length >= MAX_ELEMENTS;

  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-stone-100" role="dialog" aria-modal="true" aria-label={tr("Thiết kế slide", "Design the slide")}>
      {/* Thanh công cụ */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <span className="mr-1 text-sm font-semibold">{tr("Thiết kế slide", "Design the slide")}</span>
        <button type="button" disabled={full} onClick={() => add(newText("title"))} className={btn}>
          + {tr("Tiêu đề", "Title")}
        </button>
        <button type="button" disabled={full} onClick={() => add(newText("script"))} className={btn} style={{ fontFamily: SLIDE_FONT_FAMILY.greatVibes, fontSize: 15 }}>
          + {tr("Chữ viết tay", "Script")}
        </button>
        <button type="button" disabled={full} onClick={() => add(newText("body"))} className={btn}>
          + {tr("Đoạn chữ", "Text")}
        </button>
        <button type="button" disabled={full || photos.length === 0} onClick={() => add({ t: "photo", x: 35, y: 15, w: 30, h: 70, frame: "rounded", anim: "zoom" })} className={btn}>
          + {tr("Ảnh", "Photo")}
        </button>
        <button type="button" disabled={full} onClick={() => setDecoPick({ el: null })} className={btn}>
          + {tr("Hoa & trang trí", "Flowers & decor")}
        </button>
        <button type="button" onClick={() => setPlay((n) => (n === null ? 0 : n + 1))} className={btn}>
          <Icon name="play" /> {tr("Xem hiệu ứng", "Play")}
        </button>
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={close} className="rounded-lg px-4 py-1.5 text-sm font-semibold text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" onClick={() => onDone(slide)} className="btn-primary !px-5 !py-1.5 text-sm">
            {tr("Xong", "Done")}
          </button>
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Khung 16:9 */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-auto p-3 sm:p-6">
          <div
            ref={canvas}
            tabIndex={0}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget || (e.target as HTMLElement).closest(".ss-studio-bg")) setSel(null);
            }}
            className="ss-mini ss-studio-canvas w-full max-w-[min(100%,calc((100vh-12rem)*16/9))] rounded-lg shadow-xl ring-1 ring-stone-900/10 outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            {play !== null ? (
              <div onClick={() => setPlay(null)} className="absolute inset-0 cursor-pointer" title={tr("Bấm để quay lại sửa", "Tap to edit again")}>
                {show && <SlideView key={play} slide={show} i={1} fx={slide.fx ?? "fade"} leaving={false} seconds={8} />}
              </div>
            ) : (
              <div className="ss-slide">
                <div className="ss-studio-bg absolute inset-0">
                  <SlideBackdrop bg={bg} src={show?.bgSrc} motion="none" />
                </div>
                <div className="ss-design ss-studio-bg">
                  {els.map((el, n) => (
                    <DesignElView
                      key={n}
                      el={el}
                      n={n}
                      seconds={8}
                      still
                      placeholder={tr("Bấm đúp để chọn ảnh", "Double-click to pick a photo")}
                      edit={{
                        className: `ss-el-edit ${sel === n ? "ss-el-sel" : ""}`,
                        onPointerDown: (e) => begin(e, n, "move"),
                        onDoubleClick: () =>
                          el.t === "photo" ? (el.src ? setAdjusting(n) : setPick({ el: n })) : el.t === "deco" ? setDecoPick({ el: n }) : textBox.current?.focus(),
                        children:
                          sel === n ? (
                            <>
                              <span className="ss-h ss-h-rot" onPointerDown={(e) => begin(e, n, "rotate")} title={tr("Kéo để xoay", "Drag to rotate")} />
                              <span className="ss-h ss-h-se" onPointerDown={(e) => begin(e, n, "resize")} title={el.t === "text" ? tr("Kéo để phóng to chữ", "Drag to scale") : tr("Kéo để đổi cỡ (giữ Shift: giữ tỉ lệ)", "Drag to resize (Shift keeps ratio)")} />
                              {el.t === "text" && <span className="ss-h ss-h-e" onPointerDown={(e) => begin(e, n, "width")} title={tr("Kéo để đổi độ rộng dòng", "Drag to change the line width")} />}
                            </>
                          ) : null,
                      }}
                    />
                  ))}
                </div>
                <SlideParticlesLayer kind={slide.particles} />
                {guides.v && <span className="ss-guide ss-guide-v" />}
                {guides.h && <span className="ss-guide ss-guide-h" />}
              </div>
            )}
          </div>
          <p className="max-w-3xl text-center text-[11px] text-stone-500">
            {tr(
              "Kéo để di chuyển · kéo góc dưới phải để đổi cỡ · kéo nút tròn phía trên để xoay · mũi tên để nhích (Shift: nhích xa) · Delete để xóa · bấm đúp ảnh để chỉnh ảnh (cắt, lọc màu, sáng tối) · bấm chỗ trống để chỉnh nền.",
              "Drag to move · drag the bottom-right corner to resize · drag the round handle to rotate · arrows nudge (Shift: further) · Delete removes · double-click a photo to edit it (crop, filter, light) · tap empty space for the background.",
            )}
          </p>
        </div>

        {/* Bảng thuộc tính */}
        <aside className="max-h-[45vh] w-full shrink-0 space-y-4 overflow-y-auto border-t border-stone-200 bg-white p-4 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
          {cur && sel !== null ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">{cur.t === "text" ? tr("Chữ", "Text") : cur.t === "deco" ? tr("Trang trí", "Decoration") : tr("Ảnh", "Photo")}</p>
                <button type="button" onClick={() => setSel(null)} className="text-xs text-stone-500 hover:text-rose-600">
                  {tr("Chỉnh nền slide", "Slide background")} <Icon name="arrowRight" />
                </button>
              </div>

              {cur.t === "text" ? (
                <TextPanel el={cur} onChange={(p) => patchEl(sel, p)} textRef={textBox} label={label} select={select} />
              ) : cur.t === "deco" ? (
                <DecoPanel el={cur} onChange={(p) => patchEl(sel, p)} onSwap={() => setDecoPick({ el: sel })} label={label} btn={btn} />
              ) : (
                <div className="space-y-3">
                  {cur.photoId && (
                    <button type="button" onClick={() => setAdjusting(sel)} className="w-full rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800">
                      {tr("Chỉnh ảnh: cắt khung, phóng to, lọc màu, sáng tối", "Edit photo: crop, zoom, filter, light")}
                      {cur.adj && <span className="ml-1.5 rounded bg-rose-500 px-1.5 py-0.5 text-[10px]">{tr("đã chỉnh", "edited")}</span>}
                    </button>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setPick({ el: sel })} className={btn}>
                      {cur.photoId ? tr("Đổi ảnh", "Change photo") : tr("Chọn ảnh", "Pick a photo")}
                    </button>
                    {cur.photoId && byId.get(cur.photoId) && (
                      <button
                        type="button"
                        onClick={() => {
                          const p = byId.get(cur.photoId!)!;
                          patchEl(sel, { h: round(Math.min(140, ((cur.w * p.height) / p.width) * (16 / 9))) });
                        }}
                        className={btn}
                        title={tr("Đổi chiều cao cho đúng tỉ lệ ảnh gốc, không cắt ảnh", "Match the original photo ratio")}
                      >
                        {tr("Đúng tỉ lệ ảnh", "Fit photo ratio")}
                      </button>
                    )}
                  </div>
                  <div>
                    <span className={label}>{tr("Khung ảnh", "Frame")}</span>
                    <div className="mt-1 grid grid-cols-4 gap-1.5">
                      {(Object.keys(PHOTO_FRAMES) as PhotoFrame[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={(cur.frame ?? "none") === k}
                          onClick={() => patchEl(sel, { frame: k === "none" ? undefined : k })}
                          className={`rounded-md border px-1 py-1.5 text-[11px] ${(cur.frame ?? "none") === k ? "border-rose-500 bg-rose-50 text-rose-700" : "border-stone-200 text-stone-600 hover:border-stone-400"}`}
                        >
                          {tr(PHOTO_FRAMES[k].vi, PHOTO_FRAMES[k].en)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="block">
                    <span className={label}>{tr("Chuyển động của ảnh", "Photo motion")}</span>
                    <select value={cur.motion ?? "auto"} onChange={(e) => patchEl(sel, { motion: isMotion(e.target.value) && e.target.value !== "auto" ? e.target.value : undefined })} className={select}>
                      {Object.entries(SLIDE_MOTIONS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {tr(v.vi, v.en)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <ElCommon el={cur} onChange={(p) => patchEl(sel, p)} label={label} select={select} />

              <div className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                <button type="button" onClick={() => layer(sel, 1)} disabled={sel === slide.els.length - 1} className={btn}>
                  {tr("Lên trên", "Bring forward")}
                </button>
                <button type="button" onClick={() => layer(sel, -1)} disabled={sel === 0} className={btn}>
                  {tr("Xuống dưới", "Send back")}
                </button>
                <button type="button" onClick={() => duplicate(sel)} disabled={full} className={btn}>
                  {tr("Nhân đôi", "Duplicate")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchEl(
                      sel,
                      cur.t === "photo"
                        ? { x: round(50 - cur.w / 2), y: round(50 - cur.h / 2) }
                        : cur.t === "deco"
                          ? { x: round(50 - cur.w / 2), y: round(50 - decorHeight(cur.deco, cur.w) / 2) }
                          : { x: round(50 - cur.w / 2) },
                    )
                  }
                  className={btn}
                >
                  {tr("Căn giữa", "Center")}
                </button>
                <button type="button" onClick={() => remove(sel)} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
                  {tr("Xóa", "Delete")}
                </button>
              </div>
            </>
          ) : (
            <SlidePanel slide={slide} bg={bg} onChange={patchSlide} onPickBg={() => setPick({ bg: true })} hasBgPhoto={!!show?.bgSrc} label={label} select={select} />
          )}

          {slide.els.length > 0 && (
            <div className="border-t border-stone-100 pt-3">
              <p className={label}>{tr("Các lớp (trên cùng ở đầu)", "Layers (top first)")}</p>
              <ol className="mt-1.5 space-y-1">
                {slide.els
                  .map((e, n) => ({ e, n }))
                  .reverse()
                  .map(({ e, n }) => (
                    <li key={n}>
                      <button
                        type="button"
                        onClick={() => setSel(n)}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs ${sel === n ? "bg-rose-50 text-rose-700" : "text-stone-600 hover:bg-stone-50"}`}
                      >
                        {e.t === "deco" ? (
                          <span className="grid h-6 w-8 shrink-0 place-items-center rounded bg-stone-100 p-0.5">
                            <img src={decorUrl(e.deco)} alt="" className="max-h-full max-w-full object-contain" />
                          </span>
                        ) : e.t === "photo" ? (
                          <span className="h-6 w-8 shrink-0 overflow-hidden rounded bg-stone-200">
                            {e.photoId && byId.get(e.photoId) && <img src={photoUrl(byId.get(e.photoId)!.storageKey, "sm")} alt="" className="h-full w-full object-cover" />}
                          </span>
                        ) : (
                          <span className="grid h-6 w-8 shrink-0 place-items-center rounded bg-stone-100 font-serif italic">Aa</span>
                        )}
                        <span className="truncate">
                          {e.t === "text"
                            ? e.text.split("\n")[0]
                            : e.t === "deco"
                              ? tr(DECOR[e.deco]?.vi ?? "Trang trí", DECOR[e.deco]?.en ?? "Decoration")
                              : e.photoId
                                ? tr("Ảnh", "Photo")
                                : tr("Ô ảnh trống", "Empty photo")}
                        </span>
                      </button>
                    </li>
                  ))}
              </ol>
            </div>
          )}
        </aside>
      </div>

      {pick && (
        <PickPhoto
          photos={photos}
          current={"el" in pick ? (slide.els[pick.el] as DesignPhotoEl | undefined)?.photoId : slide.bgPhotoId}
          title={"el" in pick ? tr("Chọn ảnh cho ô này", "Pick a photo for this box") : tr("Chọn ảnh nền", "Pick a background photo")}
          onClose={() => setPick(null)}
          onPick={(id) => {
            // Ảnh mới: bỏ phần cắt / lọc của ảnh cũ
            if ("el" in pick) patchEl(pick.el, { photoId: id, adj: undefined });
            else patchSlide({ bgPhotoId: id, ...(SLIDE_BGS[slide.bg ?? "gold"].css !== null && { bg: "blur" as SlideBg }) });
            setPick(null);
          }}
        />
      )}

      {decoPick && (
        <PickDecor
          current={decoPick.el !== null ? (slide.els[decoPick.el] as DesignDecoEl | undefined)?.deco : undefined}
          onClose={() => setDecoPick(null)}
          onPick={(id) => {
            if (decoPick.el !== null) patchEl(decoPick.el, { deco: id });
            else {
              // Đặt giữa slide, rộng 22%; ảnh cao (dáng đứng) thì hẹp lại cho vừa khung
              const w = Math.min(22, round(55 / (decorHeight(id, 1) || 1)));
              add({ t: "deco", deco: id, x: round(50 - w / 2), y: round(Math.max(2, 50 - decorHeight(id, w) / 2)), w, anim: "zoom" });
            }
            setDecoPick(null);
          }}
        />
      )}

      {adjusting !== null && (() => {
        const el = slide.els[adjusting];
        const src = els[adjusting];
        if (!el || el.t !== "photo" || !src || src.t !== "photo" || !src.src) return null;
        return (
          <PhotoAdjustDialog
            cells={[{ src: src.src, aspect: (el.w * 16) / (el.h * 9), adj: el.adj }]}
            onClose={() => setAdjusting(null)}
            onDone={([adj]) => {
              patchEl(adjusting, { adj });
              setAdjusting(null);
            }}
          />
        );
      })()}
    </div>,
    document.body,
  );
}

/** Thuộc tính riêng của chữ: nội dung, font, cỡ, màu, căn lề, kiểu chữ */
function TextPanel({
  el,
  onChange,
  textRef,
  label,
  select,
}: {
  el: DesignTextEl;
  onChange: (p: Partial<DesignTextEl>) => void;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
  label: string;
  select: string;
}) {
  const tr = useTr();
  const toggle = (on: boolean | undefined, key: "bold" | "italic" | "upper" | "shadow", text: string, style?: React.CSSProperties) => (
    <button
      type="button"
      aria-pressed={!!on}
      onClick={() => onChange({ [key]: on ? undefined : true })}
      className={`h-8 min-w-8 rounded-md border px-2 text-sm ${on ? "border-rose-500 bg-rose-50 text-rose-700" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
      style={style}
    >
      {text}
    </button>
  );
  return (
    <div className="space-y-3">
      <label className="block">
        <span className={label}>{tr("Nội dung", "Text")}</span>
        <textarea ref={textRef} value={el.text} maxLength={EL_TEXT_MAX} rows={3} onChange={(e) => onChange({ text: e.target.value })} className="field-input mt-1 !py-1.5 text-sm" />
      </label>
      <label className="block">
        <span className={label}>{tr("Font chữ", "Font")}</span>
        <select value={el.font} onChange={(e) => isFont(e.target.value) && onChange({ font: e.target.value })} className={select} style={{ fontFamily: SLIDE_FONT_FAMILY[el.font] }}>
          {Object.entries(SLIDE_FONTS).map(([k, v]) => (
            <option key={k} value={k}>
              {tr(v.vi, v.en)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={label}>
          {tr("Cỡ chữ", "Size")} · {el.size}
        </span>
        <input type="range" min={1.5} max={30} step={0.5} value={el.size} onChange={(e) => onChange({ size: Number(e.target.value) })} className="mt-1 w-full accent-rose-600" />
      </label>
      <div>
        <span className={label}>{tr("Màu chữ", "Color")}</span>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={el.color.toLowerCase() === c}
              onClick={() => onChange({ color: c })}
              className={`h-6 w-6 rounded-full ring-1 ring-stone-300 ${el.color.toLowerCase() === c ? "outline outline-2 outline-offset-2 outline-rose-500" : ""}`}
              style={{ background: c }}
            />
          ))}
          <input type="color" value={el.color} onChange={(e) => onChange({ color: e.target.value })} aria-label={tr("Màu khác", "Other color")} className="h-7 w-9 cursor-pointer rounded border border-stone-200 bg-white" />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(["left", "center", "right"] as const).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={(el.align ?? "center") === a}
            onClick={() => onChange({ align: a === "center" ? undefined : a })}
            className={`h-8 rounded-md border px-2 text-xs ${(el.align ?? "center") === a ? "border-rose-500 bg-rose-50 text-rose-700" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
          >
            {a === "left" ? tr("Trái", "Left") : a === "center" ? tr("Giữa", "Center") : tr("Phải", "Right")}
          </button>
        ))}
        {toggle(el.bold, "bold", "B", { fontWeight: 700 })}
        {toggle(el.italic, "italic", "I", { fontStyle: "italic", fontFamily: "Georgia, serif" })}
        {toggle(el.upper, "upper", "AA")}
        {toggle(el.shadow, "shadow", tr("Bóng", "Shadow"))}
      </div>
      <label className="block">
        <span className={label}>
          {tr("Giãn chữ", "Letter spacing")} · {el.spacing ?? 0}
        </span>
        <input type="range" min={-10} max={80} step={1} value={el.spacing ?? 0} onChange={(e) => onChange({ spacing: Number(e.target.value) || undefined })} className="mt-1 w-full accent-rose-600" />
      </label>
    </div>
  );
}

/** Thuộc tính riêng của vật trang trí: đổi vật, lật, bóng, độ đậm, độ rộng */
function DecoPanel({ el, onChange, onSwap, label, btn }: { el: DesignDecoEl; onChange: (p: Partial<DesignDecoEl>) => void; onSwap: () => void; label: string; btn: string }) {
  const tr = useTr();
  const on = "border-rose-500 bg-rose-50 text-rose-700";
  const off = "border-stone-200 text-stone-700 hover:border-stone-400";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-stone-100 p-1">
          <img src={decorUrl(el.deco)} alt="" className="max-h-full max-w-full object-contain" />
        </span>
        <button type="button" onClick={onSwap} className={btn}>
          {tr("Đổi hình khác", "Swap")}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={!!el.flip} onClick={() => onChange({ flip: el.flip ? undefined : true })} className={`h-8 rounded-md border px-2 text-xs ${el.flip ? on : off}`}>
          {tr("Lật ngang", "Flip")}
        </button>
        <button type="button" aria-pressed={!!el.shadow} onClick={() => onChange({ shadow: el.shadow ? undefined : true })} className={`h-8 rounded-md border px-2 text-xs ${el.shadow ? on : off}`}>
          {tr("Bóng đổ", "Shadow")}
        </button>
      </div>
      <label className="block">
        <span className={label}>
          {tr("Kích thước", "Size")} · {el.w}%
        </span>
        <input type="range" min={3} max={100} step={0.5} value={el.w} onChange={(e) => onChange({ w: Number(e.target.value) })} className="mt-1 w-full accent-rose-600" />
      </label>
      <label className="block">
        <span className={label}>
          {tr("Độ đậm", "Opacity")} · {el.opacity ?? 100}%
        </span>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={el.opacity ?? 100}
          onChange={(e) => onChange({ opacity: Number(e.target.value) >= 100 ? undefined : Number(e.target.value) })}
          className="mt-1 w-full accent-rose-600"
        />
      </label>
    </div>
  );
}

/** Thuộc tính chung của chữ và ảnh: hiệu ứng hiện ra, độ trễ, góc xoay */
function ElCommon({ el, onChange, label, select }: { el: DesignEl; onChange: (p: Partial<DesignEl>) => void; label: string; select: string }) {
  const tr = useTr();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={label}>{tr("Hiện ra", "Entrance")}</span>
          <select value={el.anim ?? "fade"} onChange={(e) => onChange({ anim: isElAnim(e.target.value) ? e.target.value : undefined })} className={select}>
            {Object.entries(EL_ANIMS).map(([k, v]) => (
              <option key={k} value={k}>
                {tr(v.vi, v.en)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>{tr("Sau (giây)", "Delay (s)")}</span>
          <select value={el.delay ?? ""} onChange={(e) => onChange({ delay: e.target.value ? Number(e.target.value) : undefined })} className={select}>
            <option value="">{tr("Tự động", "Auto")}</option>
            {[0, 0.3, 0.6, 1, 1.5, 2, 2.5, 3, 4, 5].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>
          {tr("Góc xoay", "Rotation")} · {el.rot ?? 0}°
        </span>
        <input type="range" min={-180} max={180} step={1} value={el.rot ?? 0} onChange={(e) => onChange({ rot: Number(e.target.value) || undefined })} className="mt-1 w-full accent-rose-600" />
      </label>
    </div>
  );
}

/** Không chọn phần tử nào: nền, ảnh nền, hạt bay, hiệu ứng chuyển cảnh, thời gian của cả slide */
function SlidePanel({
  slide,
  bg,
  onChange,
  onPickBg,
  hasBgPhoto,
  label,
  select,
}: {
  slide: DesignSlide;
  bg: SlideBg;
  onChange: (p: Partial<DesignSlide>) => void;
  onPickBg: () => void;
  hasBgPhoto: boolean;
  label: string;
  select: string;
}) {
  const tr = useTr();
  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold">{tr("Nền slide", "Slide background")}</p>
      <BgPicker value={bg} onChange={(k) => onChange({ bg: k })} />
      {SLIDE_BGS[bg].css === null || slide.bgPhotoId ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={onPickBg} className="rounded-lg border border-stone-200 px-2.5 py-1.5 font-semibold text-stone-700 hover:border-rose-400">
            {slide.bgPhotoId ? tr("Đổi ảnh nền", "Change background photo") : tr("Chọn ảnh nền", "Pick a background photo")}
          </button>
          {!slide.bgPhotoId && hasBgPhoto && <span className="text-stone-500">{tr("Đang dùng ảnh đầu tiên trên slide", "Using the first photo on the slide")}</span>}
        </div>
      ) : null}
      {bg === "photo" && (
        <label className="block">
          <span className={label}>{tr("Chuyển động ảnh nền", "Background motion")}</span>
          <select value={slide.motion ?? "zoomIn"} onChange={(e) => onChange({ motion: isMotion(e.target.value) && e.target.value !== "zoomIn" ? e.target.value : undefined })} className={select}>
            {Object.entries(SLIDE_MOTIONS)
              .filter(([k]) => k !== "auto")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {tr(v.vi, v.en)}
                </option>
              ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className={label}>{tr("Hạt bay trên slide", "Floating particles")}</span>
        <select value={slide.particles ?? "none"} onChange={(e) => onChange({ particles: isParticles(e.target.value) && e.target.value !== "none" ? e.target.value : undefined })} className={select}>
          {Object.entries(SLIDE_PARTICLES).map(([k, v]) => (
            <option key={k} value={k}>
              {tr(v.vi, v.en)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={label}>{tr("Chuyển cảnh", "Transition")}</span>
          <select value={slide.fx ?? ""} onChange={(e) => onChange({ fx: isFx(e.target.value) ? e.target.value : undefined })} className={select}>
            <option value="">{tr("Mặc định", "Default")}</option>
            {SLIDE_FX_KEYS.map((k) => (
              <option key={k} value={k}>
                {tr(SLIDE_FX[k].vi, SLIDE_FX[k].en)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>{tr("Thời gian", "Duration")}</span>
          <select value={slide.secs ?? ""} onChange={(e) => onChange({ secs: e.target.value ? Number(e.target.value) : undefined })} className={select}>
            <option value="">{tr("Mặc định", "Default")}</option>
            {SLIDE_SECS.map((s) => (
              <option key={s} value={s}>
                {tr(`${s} giây`, `${s}s`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-[11px] text-stone-500">{tr("Mẹo: bấm vào chữ hoặc ảnh trên khung để sửa riêng phần đó.", "Tip: tap a text or photo on the canvas to edit it.")}</p>
    </div>
  );
}

/** Lưới ô màu chọn nền, chia nhóm (ảnh, màu trơn, chuyển màu, họa tiết); dùng cả ở hàng slide trong danh sách */
export function BgPicker({ value, onChange, compact }: { value: SlideBg; onChange: (k: SlideBg) => void; compact?: boolean }) {
  const tr = useTr();
  return (
    <div className="space-y-2">
      {BG_GROUPS.map((g) => (
        <div key={g.key}>
          {!compact && <p className="mb-1 text-[11px] text-stone-500">{tr(g.vi, g.en)}</p>}
          <div className="flex flex-wrap gap-1.5">
            {SLIDE_BG_KEYS.filter((k) => SLIDE_BGS[k].group === g.key).map((k) => {
              const b = SLIDE_BGS[k];
              return (
                <button
                  key={k}
                  type="button"
                  title={tr(b.vi, b.en)}
                  aria-label={tr(b.vi, b.en)}
                  aria-pressed={value === k}
                  onClick={() => onChange(k)}
                  className={`relative grid h-8 w-11 place-items-center overflow-hidden rounded-md text-[9px] font-semibold ring-1 ring-stone-300 ${value === k ? "outline outline-2 outline-offset-2 outline-rose-500" : ""}`}
                  style={{ background: b.css ?? (k === "blur" ? "linear-gradient(135deg,#a8a29e,#57534e)" : "linear-gradient(135deg,#78716c,#292524)") }}
                >
                  {b.css === null && <span className="text-white">{k === "blur" ? tr("Mờ", "Blur") : tr("Ảnh", "Photo")}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PickPhoto({ photos, current, title, onPick, onClose }: { photos: Photo[]; current?: string; title: string; onPick: (id: string) => void; onClose: () => void }) {
  const tr = useTr();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h3 className="font-semibold">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100">
            {tr("Đóng", "Close")}
          </button>
        </div>
        <ul className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-5">
          {photos.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p.id)}
                className={`relative aspect-square w-full overflow-hidden rounded-lg border-2 ${p.id === current ? "border-rose-500 ring-2 ring-rose-200" : "border-transparent hover:border-stone-300"}`}
              >
                <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                {p.id === current && <span className="absolute bottom-1 left-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{tr("Đang dùng", "Current")}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/** Bảng chọn hoa và vật trang trí (ảnh thật tách nền), chia theo nhóm */
function PickDecor({ current, onPick, onClose }: { current?: DecorId; onPick: (id: DecorId) => void; onClose: () => void }) {
  const tr = useTr();
  const [group, setGroup] = useState<(typeof DECOR_GROUPS)[number]["key"]>(current ? (DECOR[current]?.group ?? "flower") : "flower");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const groups = DECOR_GROUPS.filter((g) => DECOR_KEYS.some((k) => DECOR[k].group === g.key));
  const items = DECOR_KEYS.filter((k) => DECOR[k].group === group);
  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Hoa & trang trí", "Flowers & decor")}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-3">
          <div>
            <h3 className="font-semibold">{tr("Hoa & trang trí", "Flowers & decor")}</h3>
            <p className="text-xs text-stone-500">{tr("Ảnh chụp thật đã tách nền. Bấm để thêm vào slide, kéo để đặt chỗ.", "Real photos with the background removed. Tap to add, then drag into place.")}</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100">
            {tr("Đóng", "Close")}
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto border-b border-stone-100 px-4 py-2" role="tablist">
          {groups.map((g) => (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={group === g.key}
              onClick={() => setGroup(g.key)}
              className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold ${group === g.key ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}
            >
              {tr(g.vi, g.en)}
            </button>
          ))}
        </div>
        <ul className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-5">
          {items.map((k) => (
            <li key={k}>
              <button
                type="button"
                onClick={() => onPick(k)}
                title={tr(DECOR[k].vi, DECOR[k].en)}
                className={`ss-decor-tile grid aspect-square w-full place-items-center rounded-lg border-2 p-2 ${k === current ? "border-rose-500 ring-2 ring-rose-200" : "border-transparent hover:border-stone-300"}`}
              >
                <img src={decorUrl(k)} alt={tr(DECOR[k].vi, DECOR[k].en)} loading="lazy" className="max-h-full max-w-full object-contain" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
