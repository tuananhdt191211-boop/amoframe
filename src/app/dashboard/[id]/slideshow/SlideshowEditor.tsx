"use client";
/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn */

import { Icon } from "@/components/MenuIcon";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { saveSlideshowSlides } from "@/app/actions/slideshow";
import { DesignElView, SlideBackdrop, SlideView, boxStyle, resolveBg, type AnySlide, type IntroSlide } from "@/app/slideshow/SlideView";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { photoUrl } from "@/lib/media";
import { msgIn } from "@/lib/site-messages";
import { COLLAGE_MAX, COLLAGE_MIN, pageLayouts, type Box } from "@/lib/collage";
import { toShowSlide, type ShowPhoto } from "@/lib/slideshow-show";
import { SLIDE_TEMPLATES, type TemplateCtx } from "@/lib/slideshow-templates";
import { BgPicker, DesignStudio, type DesignSlide } from "./DesignStudio";
import { PhotoAdjustDialog, type AdjustCell } from "./PhotoAdjustDialog";
import {
  CAPTION_MAX,
  GROUP_LAYOUTS,
  GROUP_LAYOUT_KEYS,
  MAX_TEXT_SLIDES,
  CELL_ANIM_KEYS,
  CELL_STAGGERS,
  DEFAULT_STAGGER,
  EL_ANIMS,
  SLIDE_BGS,
  SLIDE_FX,
  SLIDE_FX_KEYS,
  SLIDE_LOOKS,
  SLIDE_MOTIONS,
  SLIDE_PARTICLES,
  SLIDE_SECS,
  SMART_LABEL,
  SCREEN_RATIO,
  TEXT_SUB_MAX,
  TEXT_TITLE_MAX,
  autoCompose,
  bgOf,
  fxAt,
  isFx,
  isGroupLayout,
  isElAnim,
  isMotion,
  isParticles,
  smartGroup,
  smartSlide,
  toDesign,
  type ElAnim,
  type FxChoice,
  type GroupLayout,
  type SlideItem,
  type SlideLayout,
  type SlideLook,
} from "@/lib/slideshow-slides";

type Photo = { id: string; storageKey: string; width: number; height: number };
type Row = SlideItem & { key: number };
/** Bố cục của một slide ảnh: một ảnh (toàn màn hình / polaroid / khung viền) hoặc nhiều ảnh */
type Layout = SlideLook | SlideLayout;
type Picker =
  | { mode: "add" }
  | { mode: "group"; layout: GroupLayout }
  | { mode: "smart" }
  | { mode: "cell"; key: number; cell: number }
  | { mode: "bg"; key: number };

/** Khóa React cho từng dòng (giữ ổn định khi kéo thả); bộ đếm chung của module, không phải state */
let keySeq = 0;
const newKey = () => keySeq++;

/** Mỗi slide trong khung xem thử khi bấm "Chạy thử" */
const DEMO_MS = 3200;

const photoIdsOf = (r: SlideItem): string[] =>
  r.kind === "photo" ? [r.photoId] : r.kind === "group" ? r.photoIds : r.kind === "design" ? r.els.flatMap((e) => (e.t === "photo" && e.photoId ? [e.photoId] : [])) : [];
const layoutOf = (r: SlideItem): Layout | null => (r.kind === "photo" ? (r.look ?? "full") : r.kind === "group" ? r.layout : null);

/**
 * Trình sắp xếp slideshow: thứ tự slide (kéo thả hoặc ↑ ↓), một hoặc nhiều ảnh trên một slide (bố cục 2, 3, 4 ảnh, các ô
 * đánh số 1, 2, 3… giống hệt trong khung xem thử, bấm vào ô để đổi ảnh ô đó), trang chữ, chú thích, thời gian và hiệu ứng
 * riêng từng slide, khung 16:9 xem thử đúng hiệu ứng (dùng chung SlideView với màn chiếu). Lưu bằng "Lưu trình chiếu".
 */
export function SlideshowEditor({
  weddingId,
  photos,
  initialSlides,
  initialFx,
  defaultSeconds,
  showEn,
  intro,
}: {
  weddingId: string;
  photos: Photo[];
  /** null = chưa sắp xếp: chiếu mọi ảnh theo thứ tự thư viện */
  initialSlides: SlideItem[] | null;
  initialFx: FxChoice;
  /** "Mỗi ảnh" của cả slideshow (giây) */
  defaultSeconds: number;
  /** Thiệp tiếng Anh: chữ của slide mẫu bằng tiếng Anh */
  showEn: boolean;
  intro: Omit<IntroSlide, "kind" | "cover">;
}) {
  const tr = useTr();
  const lang = useSiteLang();
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const withKeys = (list: SlideItem[]): Row[] => list.map((it) => ({ ...it, key: newKey() }));
  const allPhotos = (): SlideItem[] => photos.map((p) => ({ kind: "photo", photoId: p.id }));

  const [rows, setRows] = useState<Row[]>(() => withKeys(initialSlides ?? allPhotos()));
  const [custom, setCustom] = useState(initialSlides !== null);
  const [fx, setFx] = useState<FxChoice>(initialFx);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [picker, setPicker] = useState<Picker | null>(null);
  const [chooser, setChooser] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [studio, setStudio] = useState<number | null>(null);
  /** Slide trước khi chuyển sang thiết kế tự do: bấm Hủy trong trình thiết kế thì trả lại */
  const [beforeStudio, setBeforeStudio] = useState<Row | null>(null);
  const [gallery, setGallery] = useState(false);
  const [decoOpen, setDecoOpen] = useState<number | null>(null);
  const [adjusting, setAdjusting] = useState<{ key: number; cell: number } | null>(null);
  const [over, setOver] = useState<number | null>(null);

  // Khung xem thử: phát chuyển cảnh từ slide `from` sang slide `at` (chỉ số trong danh sách, -1 = màn tên)
  // `solo`: chỉ chạy hiệu ứng của một ô ảnh (nút ▶ cạnh từng ô của slide nhiều ảnh)
  const [view, setView] = useState<{ from: number | null; at: number; n: number; solo?: number }>({ from: null, at: -1, n: 0 });
  const [demo, setDemo] = useState(false);

  const change = (next: Row[]) => {
    setRows(next);
    setCustom(true);
    setDirty(true);
    setSaved(false);
  };
  const patch = (key: number, p: Partial<SlideItem>) => change(rows.map((r) => (r.key === key ? ({ ...r, ...p } as Row) : r)));
  const replace = (key: number, next: SlideItem) => change(rows.map((r) => (r.key === key ? { ...next, key } : r)));
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= rows.length) return;
    const copy = [...rows];
    const [m] = copy.splice(from, 1);
    copy.splice(to, 0, m);
    change(copy);
    setView((v) => (v.at === from ? { from: null, at: to, n: v.n + 1 } : v));
  };
  const insertAfterSelected = (items: SlideItem[]) => {
    const at = view.at >= 0 ? view.at + 1 : rows.length;
    const copy = [...rows];
    const added = withKeys(items);
    copy.splice(at, 0, ...added);
    change(copy);
    setView((v) => ({ from: at - 1, at, n: v.n + 1 }));
    return added[0]?.key;
  };
  const replay = (i: number) => setView((v) => ({ from: i - 1, at: i, n: v.n + 1 }));
  const playCell = (i: number, cell: number) => setView((v) => ({ from: null, at: i, n: v.n + 1, solo: cell }));

  const inList = new Set(rows.flatMap(photoIdsOf));
  /** Đủ `n` ảnh cho bố cục: giữ ảnh đang có, thêm ảnh chưa dùng trong trình chiếu, hết thì lấy lại từ đầu thư viện */
  const fillIds = (keep: string[], n: number) => {
    const out = keep.slice(0, n);
    for (const p of [...photos.filter((p) => !inList.has(p.id)), ...photos]) {
      if (out.length >= n) break;
      if (!out.includes(p.id)) out.push(p.id);
    }
    return out;
  };
  const ratioOf = (id: string) => {
    const p = byId.get(id);
    return p && p.width / p.height;
  };
  /** Các bố cục ghép thông minh cho bộ ảnh này, hợp nhất đứng đầu */
  const smartOptions = (ids: string[]) => pageLayouts(ids.map((id) => ({ id, ratio: ratioOf(id) ?? 1.5 })), SCREEN_RATIO);
  const composeAll = () => {
    if (custom && !confirm(tr("Xếp lại mọi slide ảnh thành các trang ghép? Trang chữ và slide tự thiết kế giữ nguyên. Chú thích và chỉnh ảnh riêng từng slide ảnh sẽ mất.", "Rearrange every photo slide into collage pages? Text pages and designed slides stay. Captions and edits on photo slides are lost."))) return;
    change(withKeys(autoCompose(rows.map(({ key: _k, ...it }) => (void _k, it)), ratioOf)));
    setView((v) => ({ from: null, at: 0, n: v.n + 1 }));
  };
  const setLayout = (r: Row, l: Layout) => {
    const ids = photoIdsOf(r);
    const keep = { fx: r.fx, secs: r.secs, bg: r.bg, bgPhotoId: r.bgPhotoId, particles: r.particles, motion: r.motion, caption: r.kind === "photo" || r.kind === "group" ? r.caption : undefined };
    // Phần chỉnh ảnh đi theo ảnh: ô 1 của bố cục mới giữ chỉnh của ảnh đầu
    const adjs = r.kind === "group" ? r.adjs : r.kind === "photo" && r.adj ? [r.adj] : undefined;
    const cellFx = r.kind === "group" ? { cellAnims: r.cellAnims, stagger: r.stagger } : {};
    if (l === "smart") {
      const a = smartOptions(fillIds([...new Set(ids)], Math.max(COLLAGE_MIN, new Set(ids).size)))[0];
      // Ô đổi thứ tự so với trước: phần chỉnh đi theo ảnh
      const moved = adjs && a.ids.map((id) => adjs[ids.indexOf(id)] ?? null);
      replace(r.key, { ...smartSlide(a), ...keep, ...(moved?.some(Boolean) && { adjs: moved }), ...cellFx });
    } else if (isGroupLayout(l)) replace(r.key, { kind: "group", layout: l, photoIds: fillIds(ids, GROUP_LAYOUTS[l].cells), ...keep, ...(adjs && { adjs }), ...cellFx });
    else replace(r.key, { kind: "photo", photoId: ids[0] ?? fillIds([], 1)[0], look: l === "full" ? undefined : l, ...keep, ...(adjs?.[0] && { adj: adjs[0] }) });
  };

  const cover = photos[0] ? photoUrl(photos[0].storageKey, "lg") : null;
  const lg = (id: string): ShowPhoto | null => {
    const p = byId.get(id);
    return p ? { src: photoUrl(p.storageKey, "lg"), width: p.width, height: p.height } : null;
  };
  const toShow = (i: number): AnySlide => {
    if (i < 0) return { kind: "intro", ...intro, cover };
    const r = rows[i];
    const s = toShowSlide(r.kind === "text" && !r.title.trim() ? { ...r, title: tr("Tiêu đề", "Title") } : r, lg);
    return s ?? { kind: "text", title: tr("Ảnh đã bị xóa", "Photo deleted") };
  };
  /** Chữ và ảnh điền vào slide mẫu: tên, ngày cưới, ảnh chưa dùng trong trình chiếu trước */
  const templateCtx = (): TemplateCtx => ({
    groom: intro.names[0],
    bride: intro.names[1],
    date: intro.date,
    photos: fillIds([], Math.min(4, photos.length)),
    en: showEn,
  });
  const openStudio = (r: Row) => {
    if (r.kind !== "design") {
      setBeforeStudio(r);
      replace(r.key, toDesign(r, ratioOf));
    } else setBeforeStudio(null);
    setStudio(r.key);
  };
  const fxOfRow = (i: number) => (i < 0 ? "fade" : fxAt(rows[i]?.fx, fx, i + 1));
  const show = (at: number) => setView((v) => ({ from: v.at === at ? (at > -1 ? at - 1 : null) : v.at, at, n: v.n + 1 }));

  // Chạy thử: tự chuyển slide trong khung xem thử
  useEffect(() => {
    if (!demo) return;
    const id = setTimeout(() => {
      if (view.at >= rows.length - 1) setDemo(false);
      else show(view.at + 1);
    }, DEMO_MS);
    return () => clearTimeout(id);
  }, [demo, view.at, rows.length]);

  const save = (reset = false) =>
    start(async () => {
      const payload = reset ? null : rows.map(({ key: _k, ...it }) => (void _k, it));
      const r = await saveSlideshowSlides(weddingId, payload, fx).catch(() => ({ ok: false, message: "Không lưu được, thử lại sau" }));
      if (!r.ok) return setError(r.message ? msgIn(lang, r.message) : tr("Không lưu được, thử lại sau", "Could not save, try again"));
      setError(null);
      setDirty(false);
      setSaved(true);
      if (reset) {
        setRows(withKeys(allPhotos()));
        setCustom(false);
      }
    });

  const textCount = rows.filter((r) => r.kind === "text" || r.kind === "design").length;
  const hasOwnFx = rows.some((r) => r.fx);
  const cur = view.at >= 0 ? rows[view.at] : null;
  const curFx = view.at >= 0 ? fxOfRow(view.at) : "fade";
  const editable = !demo && cur && (cur.kind === "photo" || cur.kind === "group");
  const layoutLabel = (l: Layout) => (l === "smart" ? tr(SMART_LABEL) : isGroupLayout(l) ? tr(GROUP_LAYOUTS[l].vi, GROUP_LAYOUTS[l].en) : tr(SLIDE_LOOKS[l].vi, SLIDE_LOOKS[l].en));
  const sm = (id: string | undefined) => {
    const p = id ? byId.get(id) : undefined;
    return p ? photoUrl(p.storageKey, "sm") : null;
  };

  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{tr("Sắp xếp trình chiếu", "Arrange the slideshow")}</h2>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            {tr(
              "Mỗi hàng là một slide. Một slide có thể chứa 1 đến 9 ảnh, bấm “Tự ghép cả buổi chiếu” để máy xếp giúp: các ô được đánh số 1, 2, 3… giống hệt trong khung xem thử, bấm vào ô (ở hàng hoặc ngay trong khung xem thử) để đổi ảnh ô đó. Kéo thả để đổi thứ tự.",
              "Each row is a slide. A slide can hold 1 to 9 photos, or let “Arrange the whole show for me” do it: the boxes are numbered 1, 2, 3… exactly as in the preview, so tap a box (in the row or right in the preview) to change that photo. Drag to reorder.",
            )}
          </p>
        </div>
        {!custom && <span className="rounded-md bg-stone-100 px-3 py-1 text-xs text-stone-600">{tr("Đang chiếu mọi ảnh theo thứ tự thư viện", "Showing every photo in library order")}</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {/* Khung xem thử + hiệu ứng mặc định */}
        <div className="space-y-4 lg:order-2">
          <div className="lg:sticky lg:top-4">
            <div className={`ss-mini overflow-hidden rounded-xl shadow-lg ring-1 ring-stone-900/10 ${view.solo !== undefined ? "ss-solo" : ""}`}>
              {view.from !== null && view.from !== view.at && (
                <SlideView key={`o${view.n}`} slide={toShow(view.from)} i={view.from + 1} fx={curFx} leaving seconds={6} />
              )}
              <SlideView
                key={`i${view.n}`}
                slide={toShow(view.at)}
                i={view.at + 1}
                fx={curFx}
                leaving={false}
                seconds={6}
                numbered={!!editable}
                soloCell={view.solo}
                onCell={editable && cur ? (cell) => setPicker({ mode: "cell", key: cur.key, cell }) : undefined}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
              <span>
                {view.at < 0 ? tr("Màn tên mở đầu", "Opening names") : `${tr("Slide", "Slide")} ${view.at + 1}/${rows.length}`}
                {cur && layoutOf(cur) && ` · ${layoutLabel(layoutOf(cur)!)}`}
                {view.at >= 0 && ` · ${tr(SLIDE_FX[curFx].vi, SLIDE_FX[curFx].en)}`}
              </span>
              <span className="flex gap-1.5">
                {view.at >= 0 && (
                  <button type="button" onClick={() => replay(view.at)} className="rounded-full border border-stone-300 px-2.5 py-1 font-semibold text-stone-700 hover:border-rose-400 hover:text-rose-600">
                    ↻ {tr("Xem lại", "Replay")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (demo) return setDemo(false);
                    setView((v) => ({ from: null, at: -1, n: v.n + 1 }));
                    setDemo(true);
                  }}
                  className="rounded-full border border-stone-300 px-2.5 py-1 font-semibold text-stone-700 hover:border-rose-400 hover:text-rose-600"
                >
                  {demo ? tr("Dừng chạy thử", "Stop") : <><Icon name="play" /> {tr("Chạy thử từ đầu", "Play from the start")}</>}
                </button>
              </span>
            </div>
            {!demo && cur && (
              <button type="button" onClick={() => openStudio(cur)} className="mt-2 w-full rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800">
                {cur.kind === "design"
                  ? tr("Mở trình thiết kế: kéo thả chữ và ảnh trên slide này", "Open the designer: drag text and photos on this slide")
                  : tr("Thiết kế tự do slide này (kéo thả chữ, ảnh, đổi nền)", "Design this slide freely (drag text, photos, background)")}
              </button>
            )}
            {editable && (
              <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {tr("Số đỏ trên ảnh là số ô, khớp với hàng đang chọn bên trái. Bấm vào ảnh trong khung để đổi ảnh ô đó.", "The red numbers are the box numbers, matching the selected row. Tap a photo in the frame to change that box.")}
              </p>
            )}

            <div className="mt-4">
              <p className="text-sm font-semibold">{tr("Hiệu ứng chuyển cảnh mặc định", "Default transition")}</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(["auto", ...SLIDE_FX_KEYS] as FxChoice[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={fx === k}
                    onClick={() => {
                      setFx(k);
                      setDirty(true);
                      setSaved(false);
                      // Xem ngay hiệu ứng vừa chọn trên slide đang mở (hoặc slide đầu)
                      if (rows.length) replay(Math.max(0, view.at));
                    }}
                    className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium ${fx === k ? "border-rose-500 bg-rose-50 text-rose-700" : "border-stone-200 text-stone-700 hover:border-stone-400"}`}
                  >
                    {k === "auto" ? tr("Tự động", "Auto") : tr(SLIDE_FX[k].vi, SLIDE_FX[k].en)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-stone-500">
                {tr("Tự động: mỗi slide một hiệu ứng êm. Từng slide vẫn chọn riêng được trong danh sách.", "Auto: a different gentle effect per slide. Each slide can still have its own.")}
              </p>
            </div>
          </div>
        </div>

        {/* Danh sách slide */}
        <div className="min-w-0 lg:order-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPicker({ mode: "add" })} disabled={photos.length === 0} className="btn-primary !px-4 !py-2 text-sm disabled:opacity-50">
              + {tr("Thêm ảnh", "Add photos")}
            </button>
            <button
              type="button"
              onClick={() => setPicker({ mode: "smart" })}
              disabled={photos.length < COLLAGE_MIN}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50 disabled:opacity-50"
            >
              + {tr("Ghép ảnh thông minh", "Smart collage")}
            </button>
            <button
              type="button"
              onClick={() => setChooser(true)}
              disabled={photos.length < 2}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-50 disabled:opacity-50"
            >
              + {tr("Bố cục có sẵn", "Fixed layouts")}
            </button>
            <button
              type="button"
              disabled={textCount >= MAX_TEXT_SLIDES}
              onClick={() => insertAfterSelected([{ kind: "text", title: "" }])}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-50"
            >
              + {tr("Trang chữ", "Text page")}
            </button>
            <button
              type="button"
              disabled={textCount >= MAX_TEXT_SLIDES}
              onClick={() => setGallery(true)}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow hover:brightness-105 disabled:opacity-50"
            >
              + {tr("Slide mẫu", "Slide templates")}
            </button>
            <button
              type="button"
              disabled={textCount >= MAX_TEXT_SLIDES}
              onClick={() => {
                const key = insertAfterSelected([
                  {
                    kind: "design",
                    bg: "gold",
                    els: [{ t: "text", text: tr("Nhấn để sửa chữ", "Tap to edit"), x: 15, y: 40, w: 70, size: 10, font: "playfair", color: "#fbf3ea", italic: true, anim: "rise" }],
                  },
                ]);
                if (key !== undefined) setStudio(key);
              }}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-50"
            >
              + {tr("Slide trống tự thiết kế", "Blank slide to design")}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <button type="button" disabled={rows.length < 2} onClick={composeAll} className="font-semibold text-rose-700 hover:underline disabled:opacity-40">
              {tr("Tự ghép cả buổi chiếu", "Arrange the whole show for me")}
            </button>
            <button
              type="button"
              disabled={rows.length < 2}
              onClick={() => {
                const copy = [...rows];
                for (let i = copy.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [copy[i], copy[j]] = [copy[j], copy[i]];
                }
                change(copy);
              }}
              className="font-semibold text-stone-600 hover:text-rose-600 disabled:opacity-40"
            >
              {tr("Xáo trộn thứ tự", "Shuffle")}
            </button>
            {hasOwnFx && (
              <button type="button" onClick={() => change(rows.map((r) => ({ ...r, fx: undefined }) as Row))} className="font-semibold text-stone-600 hover:text-rose-600">
                {tr("Mọi slide dùng hiệu ứng mặc định", "Use the default effect everywhere")}
              </button>
            )}
            {custom && (
              <button
                type="button"
                disabled={pending}
                onClick={() => confirm(tr("Bỏ sắp xếp và chiếu lại mọi ảnh theo thứ tự thư viện?", "Drop your arrangement and show every photo in library order?")) && save(true)}
                className="font-semibold text-stone-500 hover:text-red-600"
              >
                {tr("Dùng lại tất cả ảnh", "Use all photos again")}
              </button>
            )}
          </div>

          <div
            onClick={() => show(-1)}
            className={`mt-4 flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-sm ${view.at === -1 ? "border-rose-400 bg-rose-50/60" : "border-stone-200 bg-stone-50"}`}
          >
            <span className="grid h-12 w-20 shrink-0 place-items-center rounded-md bg-stone-900 text-[10px] font-semibold text-amber-100"><Icon name="heart" className="fill-current" /></span>
            <span className="min-w-0">
              <span className="block font-medium">{tr("Màn tên mở đầu", "Opening names")}</span>
              <span className="block truncate text-xs text-stone-500">
                {intro.names[0]} &amp; {intro.names[1]} · {intro.date}
              </span>
            </span>
          </div>

          {rows.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
              {tr("Chưa có slide nào. Bấm + Thêm ảnh, + Ghép ảnh thông minh hoặc + Trang chữ.", "No slides yet. Add photos, a multi-photo slide or a text page.")}
            </p>
          ) : (
            <ol className="mt-2 space-y-2">
              {rows.map((r, i) => {
                const active = view.at === i;
                const layout = layoutOf(r);
                return (
                  <li
                    key={r.key}
                    draggable
                    onDragStart={(e) => {
                      setDrag(i);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOver(i);
                    }}
                    onDragEnd={() => {
                      setDrag(null);
                      setOver(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (drag !== null) move(drag, i);
                      setDrag(null);
                      setOver(null);
                    }}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("input,select,button,[data-cell]")) return;
                      if (!active) show(i);
                    }}
                    className={`rounded-xl border p-2.5 transition ${active ? "border-rose-400 bg-rose-50/60" : "border-stone-200 bg-white"} ${drag === i ? "opacity-40" : ""} ${over === i && drag !== null && drag !== i ? "ring-2 ring-rose-300" : ""}`}
                  >
                    <div className="flex flex-wrap items-start gap-2.5 sm:flex-nowrap">
                      <span className="hidden cursor-grab select-none pt-4 text-stone-400 sm:block" title={tr("Kéo để đổi chỗ", "Drag to reorder")} aria-hidden>
                        ⋮⋮
                      </span>

                      <div className="w-28 shrink-0">
                        <p className="mb-1 text-[11px] font-semibold text-stone-500">
                          {tr("Slide", "Slide")} {i + 1}
                        </p>
                        {r.kind === "design" ? (
                          <button type="button" onClick={() => openStudio(r)} className="block w-full overflow-hidden rounded-md" title={tr("Mở trình thiết kế", "Open the designer")}>
                            <DesignThumb slide={r} photos={byId} />
                          </button>
                        ) : r.kind === "text" ? (
                          <span className="relative block aspect-video overflow-hidden rounded-md bg-stone-800">
                            {sm(r.bgPhotoId) && <img src={sm(r.bgPhotoId)!} alt="" className="h-full w-full object-cover opacity-40" />}
                            <span className="absolute inset-0 grid place-items-center font-serif text-lg italic text-amber-100">Aa</span>
                          </span>
                        ) : (
                          <LayoutDiagram
                            layout={layout!}
                            srcs={photoIdsOf(r).map(sm)}
                            smart={r.kind === "group" ? smartOf(r, byId) : undefined}
                            onCell={(cell) => {
                              if (!active) show(i);
                              setPicker({ mode: "cell", key: r.key, cell });
                            }}
                          />
                        )}
                      </div>

                      <div className="order-last min-w-0 basis-full space-y-1.5 sm:order-none sm:flex-1 sm:basis-0">
                        {r.kind === "design" ? (
                          <div className="space-y-1">
                            <p className="text-sm font-medium">
                              {tr("Slide tự thiết kế", "Designed slide")}
                              <span className="ml-1.5 text-xs font-normal text-stone-500">
                                {tr(
                                  `${r.els.filter((e) => e.t === "text").length} chữ · ${r.els.filter((e) => e.t === "photo").length} ảnh`,
                                  `${r.els.filter((e) => e.t === "text").length} texts · ${r.els.filter((e) => e.t === "photo").length} photos`,
                                )}
                              </span>
                            </p>
                            <p className="truncate text-xs text-stone-500">{r.els.find((e) => e.t === "text")?.text.split("\n")[0] ?? ""}</p>
                            <button type="button" onClick={() => openStudio(r)} className="rounded-md bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-800">
                              {tr("Mở trình thiết kế", "Open the designer")}
                            </button>
                          </div>
                        ) : r.kind === "text" ? (
                          <>
                            <input
                              value={r.title}
                              maxLength={TEXT_TITLE_MAX}
                              onChange={(e) => patch(r.key, { title: e.target.value })}
                              aria-label={tr("Tiêu đề, VD: Ngày đầu gặp nhau", "Title, e.g. The day we met")} placeholder={tr("Tiêu đề, VD: Ngày đầu gặp nhau", "Title, e.g. The day we met")}
                              className={`field-input !py-1.5 text-sm ${r.title.trim() ? "" : "!border-amber-400"}`}
                            />
                            <input
                              value={r.subtitle ?? ""}
                              maxLength={TEXT_SUB_MAX}
                              onChange={(e) => patch(r.key, { subtitle: e.target.value })}
                              aria-label={tr("Dòng phụ, VD: Hà Nội, mùa thu 2021", "Subtitle, e.g. Hanoi, autumn 2021")} placeholder={tr("Dòng phụ, VD: Hà Nội, mùa thu 2021", "Subtitle, e.g. Hanoi, autumn 2021")}
                              className="field-input !py-1.5 text-sm"
                            />
                          </>
                        ) : (
                          <>
                            <input
                              value={r.caption ?? ""}
                              maxLength={CAPTION_MAX}
                              onChange={(e) => patch(r.key, { caption: e.target.value })}
                              aria-label={tr("Chú thích (không bắt buộc)", "Caption (optional)")} placeholder={tr("Chú thích (không bắt buộc)", "Caption (optional)")}
                              className="field-input !py-1.5 text-sm"
                            />
                            {r.kind === "group" && (
                              <p className="text-[11px] text-stone-500">{tr("Bấm vào ô số bên trái (hoặc ảnh trong khung xem thử) để đổi ảnh ô đó.", "Tap a numbered box on the left (or the photo in the preview) to change it.")}</p>
                            )}
                            {r.kind === "group" && r.layout === "smart" && active && (
                              <SmartStrip
                                options={smartOptions([...new Set(r.photoIds)])}
                                current={r.boxes}
                                sm={sm}
                                onPick={(a) => {
                                  const at = a.ids.map((id) => r.photoIds.indexOf(id));
                                  const { kind: _kind, ...next } = smartSlide(a);
                                  void _kind;
                                  patch(r.key, { ...next, card: a.kind === "grid" ? undefined : a.kind, adjs: r.adjs && at.map((n) => r.adjs![n] ?? null), cellAnims: r.cellAnims && at.map((n) => r.cellAnims![n] ?? null) } as Partial<SlideItem>);
                                  replay(i);
                                }}
                              />
                            )}
                            {r.kind === "group" && (
                              <CellAnimPanel
                                row={r}
                                thumbs={r.photoIds.map(sm)}
                                onChange={(p) => {
                                  patch(r.key, p);
                                  if (!active) show(i);
                                }}
                                onPlayCell={(cell) => playCell(i, cell)}
                                onPlayAll={() => replay(i)}
                              />
                            )}
                          </>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {layout && (
                            <select
                              value={layout}
                              onChange={(e) => {
                                setLayout(r, e.target.value as Layout);
                                if (!active) show(i);
                                else replay(i);
                              }}
                              aria-label={tr("Bố cục", "Layout")}
                              className="max-w-full rounded-md border border-stone-200 bg-white px-1.5 py-1"
                            >
                              <optgroup label={tr("1 ảnh", "One photo")}>
                                {(Object.keys(SLIDE_LOOKS) as SlideLook[]).map((k) => (
                                  <option key={k} value={k}>
                                    {tr(SLIDE_LOOKS[k].vi, SLIDE_LOOKS[k].en)}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label={tr("Nhiều ảnh", "Several photos")}>
                                <option value="smart" disabled={photos.length < COLLAGE_MIN}>
                                  {tr(SMART_LABEL)}
                                </option>
                                {GROUP_LAYOUT_KEYS.map((k) => (
                                  <option key={k} value={k} disabled={photos.length < GROUP_LAYOUTS[k].cells}>
                                    {tr(GROUP_LAYOUTS[k].vi, GROUP_LAYOUTS[k].en)}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          )}
                          <select
                            value={r.fx ?? ""}
                            onChange={(e) => {
                              patch(r.key, { fx: isFx(e.target.value) ? e.target.value : undefined });
                              replay(i);
                            }}
                            aria-label={tr("Hiệu ứng chuyển cảnh", "Transition")}
                            className="max-w-full rounded-md border border-stone-200 bg-white px-1.5 py-1"
                          >
                            <option value="">{tr("Hiệu ứng: mặc định", "Effect: default")}</option>
                            {SLIDE_FX_KEYS.map((k) => (
                              <option key={k} value={k}>
                                {tr(SLIDE_FX[k].vi, SLIDE_FX[k].en)}
                              </option>
                            ))}
                          </select>
                          <select
                            value={r.secs ?? ""}
                            onChange={(e) => patch(r.key, { secs: e.target.value ? Number(e.target.value) : undefined })}
                            aria-label={tr("Thời gian hiện", "Duration")}
                            className="max-w-full rounded-md border border-stone-200 bg-white px-1.5 py-1"
                          >
                            <option value="">{tr(`Thời gian: mặc định (${defaultSeconds} giây)`, `Duration: default (${defaultSeconds}s)`)}</option>
                            {SLIDE_SECS.map((s) => (
                              <option key={s} value={s}>
                                {tr(`${s} giây`, `${s} seconds`)}
                              </option>
                            ))}
                          </select>
                          {r.kind === "text" && (
                            <>
                              <button type="button" onClick={() => setPicker({ mode: "bg", key: r.key })} className="rounded-md border border-stone-200 bg-white px-2 py-1 hover:border-stone-400">
                                {r.bgPhotoId ? tr("Đổi ảnh nền", "Change background") : tr("+ Ảnh nền", "+ Background photo")}
                              </button>
                              {r.bgPhotoId && (
                                <button type="button" onClick={() => patch(r.key, { bgPhotoId: undefined })} className="px-1 text-stone-500 hover:text-red-600">
                                  {tr("Bỏ nền", "No background")}
                                </button>
                              )}
                            </>
                          )}
                          {(r.kind === "photo" || r.kind === "group") && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!active) show(i);
                                setAdjusting({ key: r.key, cell: 0 });
                              }}
                              className={`rounded-md border px-2 py-1 font-semibold ${(r.kind === "photo" ? r.adj : r.adjs?.some(Boolean)) ? "border-rose-400 bg-rose-50 text-rose-700" : "border-stone-200 bg-white text-stone-800 hover:border-stone-400"}`}
                            >
                              {tr("Chỉnh ảnh", "Edit photo")}
                            </button>
                          )}
                          {r.kind !== "design" && (
                            <>
                              <button
                                type="button"
                                aria-expanded={decoOpen === r.key}
                                onClick={() => setDecoOpen((k) => (k === r.key ? null : r.key))}
                                className={`rounded-md border px-2 py-1 ${decoOpen === r.key ? "border-rose-400 bg-rose-50 text-rose-700" : "border-stone-200 bg-white hover:border-stone-400"}`}
                              >
                                {tr("Nền & hiệu ứng", "Background & effects")}
                              </button>
                              <button type="button" onClick={() => openStudio(r)} className="rounded-md border border-stone-200 bg-white px-2 py-1 hover:border-stone-400">
                                {tr("Thiết kế tự do", "Design freely")}
                              </button>
                            </>
                          )}
                        </div>
                        {decoOpen === r.key && r.kind !== "design" && (
                          <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-2.5">
                            <p className="text-[11px] font-semibold text-stone-600">{tr("Nền slide", "Slide background")}</p>
                            <BgPicker
                              compact
                              value={r.bg ?? bgOf(r)}
                              onChange={(k) => {
                                patch(r.key, { bg: k });
                                if (!active) show(i);
                                else replay(i);
                              }}
                            />
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <select
                                value={r.particles ?? "none"}
                                onChange={(e) => {
                                  patch(r.key, { particles: isParticles(e.target.value) && e.target.value !== "none" ? e.target.value : undefined });
                                  replay(i);
                                }}
                                aria-label={tr("Hạt bay", "Particles")}
                                className="max-w-full rounded-md border border-stone-200 bg-white px-1.5 py-1"
                              >
                                {Object.entries(SLIDE_PARTICLES).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {tr("Hạt bay: ", "Particles: ")}
                                    {tr(v.vi, v.en)}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={r.motion ?? "auto"}
                                onChange={(e) => {
                                  patch(r.key, { motion: isMotion(e.target.value) && e.target.value !== "auto" ? e.target.value : undefined });
                                  replay(i);
                                }}
                                aria-label={tr("Chuyển động ảnh", "Photo motion")}
                                className="max-w-full rounded-md border border-stone-200 bg-white px-1.5 py-1"
                              >
                                {Object.entries(SLIDE_MOTIONS).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {tr("Ảnh: ", "Photo: ")}
                                    {tr(v.vi, v.en)}
                                  </option>
                                ))}
                              </select>
                              {r.kind !== "text" && (
                                <button type="button" onClick={() => setPicker({ mode: "bg", key: r.key })} className="rounded-md border border-stone-200 bg-white px-2 py-1 hover:border-stone-400">
                                  {r.bgPhotoId ? tr("Đổi ảnh nền", "Change background photo") : tr("Ảnh nền khác", "Other background photo")}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="ml-auto flex shrink-0 gap-1 pt-5 sm:ml-0 sm:flex-col sm:pt-0">
                        <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={tr("Lên", "Up")} className="size-8 sm:size-7 rounded-md border border-stone-200 text-xs hover:bg-stone-50 disabled:opacity-30">
                          <Icon name="arrowUp" />
                        </button>
                        <button type="button" onClick={() => move(i, i + 1)} disabled={i === rows.length - 1} aria-label={tr("Xuống", "Down")} className="size-8 sm:size-7 rounded-md border border-stone-200 text-xs hover:bg-stone-50 disabled:opacity-30">
                          <Icon name="arrowDown" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...rows];
                            copy.splice(i + 1, 0, { ...r, key: newKey() });
                            change(copy);
                          }}
                          aria-label={tr("Nhân đôi slide", "Duplicate")}
                          title={tr("Nhân đôi slide", "Duplicate")}
                          className="size-8 sm:size-7 rounded-md border border-stone-200 text-xs hover:bg-stone-50"
                        >
                          ⧉
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            change(rows.filter((x) => x.key !== r.key));
                            setView((v) => ({ from: null, at: Math.min(v.at, rows.length - 2), n: v.n + 1 }));
                          }}
                          aria-label={tr("Bỏ khỏi trình chiếu", "Remove")}
                          className="size-8 sm:size-7 rounded-md text-xs text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Icon name="close" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Thanh lưu */}
      <div className="above-tabbar sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-2.5 pl-4 shadow-lg">
        <p className="text-sm text-stone-600">
          {error ? (
            <span className="text-red-600">{error}</span>
          ) : dirty ? (
            tr(`${rows.length} slide · chưa lưu`, `${rows.length} slides · not saved`)
          ) : saved ? (
            <span className="text-emerald-700"><Icon name="check" /> {tr("Đã lưu. Tải lại trang slideshow đang chiếu để áp dụng.", "Saved. Reload the playing slideshow to apply.")}</span>
          ) : (
            tr(`${rows.length} slide`, `${rows.length} slides`)
          )}
        </p>
        <button type="button" onClick={() => save()} disabled={pending || !dirty} className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu trình chiếu", "Save slideshow")}
        </button>
      </div>

      {studio !== null && rows.find((r) => r.key === studio)?.kind === "design" && (
        <DesignStudio
          initial={rows.find((r) => r.key === studio) as Row & DesignSlide}
          photos={photos}
          names={intro.names}
          onClose={() => {
            if (beforeStudio) {
              const { key, ...rest } = beforeStudio;
              replace(key, rest as SlideItem);
            }
            setBeforeStudio(null);
            setStudio(null);
          }}
          onDone={(slide) => {
            const { key: _k, ...rest } = slide as DesignSlide & { key?: number };
            void _k;
            replace(studio, rest);
            const at = rows.findIndex((r) => r.key === studio);
            if (at >= 0) setView((v) => ({ from: null, at, n: v.n + 1 }));
            setBeforeStudio(null);
            setStudio(null);
          }}
        />
      )}

      {adjusting !== null &&
        (() => {
          const r = rows.find((x) => x.key === adjusting.key);
          if (!r || (r.kind !== "photo" && r.kind !== "group")) return null;
          const cells = adjustCells(r, byId);
          if (cells.length === 0) return null;
          return (
            <PhotoAdjustDialog
              cells={cells}
              start={adjusting.cell}
              onClose={() => setAdjusting(null)}
              onDone={(list) => {
                if (r.kind === "photo") patch(r.key, { adj: list[0] });
                else patch(r.key, { adjs: list.some(Boolean) ? list.map((a) => a ?? null) : undefined });
                const at = rows.findIndex((x) => x.key === r.key);
                if (at >= 0) replay(at);
                setAdjusting(null);
              }}
            />
          );
        })()}

      {gallery && (
        <TemplateGallery
          ctx={templateCtx()}
          photos={byId}
          onClose={() => setGallery(false)}
          onPick={(slide) => {
            insertAfterSelected([slide]);
            setGallery(false);
          }}
        />
      )}

      {chooser && (
        <LayoutChooser
          photos={photos.length}
          onClose={() => setChooser(false)}
          onPick={(layout) => {
            setChooser(false);
            setPicker({ mode: "group", layout });
          }}
        />
      )}

      {picker && (
        <PhotoPicker
          photos={photos}
          picker={picker}
          row={picker.mode === "cell" || picker.mode === "bg" ? rows.find((r) => r.key === picker.key) : undefined}
          inList={inList}
          onClose={() => setPicker(null)}
          onPick={(ids) => {
            if (picker.mode === "bg") {
              const r = rows.find((x) => x.key === picker.key);
              // Nền đang là màu: chọn ảnh nền thì chuyển sang nền ảnh làm mờ (trang chữ cũ giữ cách cũ: ảnh rõ)
              const keepBg = !r?.bg || SLIDE_BGS[r.bg].css === null;
              patch(picker.key, { bgPhotoId: ids[0], ...(!keepBg && { bg: "blur" as const }) });
            }
            else if (picker.mode === "add") insertAfterSelected(ids.map((id) => ({ kind: "photo", photoId: id })));
            else if (picker.mode === "smart") insertAfterSelected([smartSlide(smartOptions(ids)[0])]);
            else if (picker.mode === "group") insertAfterSelected([{ kind: "group", layout: picker.layout, photoIds: ids }]);
            else {
              const r = rows.find((x) => x.key === picker.key);
              // Ảnh mới: bỏ phần cắt / lọc của ảnh cũ ở ô đó
              if (r?.kind === "photo") patch(r.key, { photoId: ids[0], adj: undefined });
              else if (r?.kind === "group") {
                const next = [...r.photoIds];
                next[picker.cell] = ids[0];
                const adjs = r.adjs ? r.adjs.map((a, n) => (n === picker.cell ? null : a)) : undefined;
                patch(r.key, { photoIds: next, adjs });
              }
              const at = rows.findIndex((x) => x.key === picker.key);
              if (at >= 0) setView((v) => ({ from: null, at, n: v.n + 1 }));
            }
            setPicker(null);
          }}
        />
      )}
    </section>
  );
}

/**
 * Sơ đồ bố cục với ảnh thu nhỏ và số ô, vẽ bằng đúng lớp CSS của màn chiếu (.ss-grid-*) nên giống hệt khung xem thử.
 * `highlight`: ô đang được đổi ảnh. `onCell`: bấm vào ô.
 */
function LayoutDiagram({ layout, srcs, smart, plain, highlight, onCell }: { /** Không hiện số ô */ plain?: boolean; layout: Layout; srcs: (string | null)[]; /** Ô của bố cục ghép thông minh */ smart?: ReturnType<typeof smartGroup>; highlight?: number; onCell?: (cell: number) => void }) {
  const tr = useTr();
  const group = layout === "smart" || isGroupLayout(layout);
  const cells = smart ? smart.boxes.length : isGroupLayout(layout) ? GROUP_LAYOUTS[layout].cells : 1;
  // 1 ảnh: polaroid / khung viền là một thẻ giữa khung, toàn màn hình là cả khung
  const single = { full: "ss-diag-full", polaroid: "ss-diag-card ss-diag-polaroid", frame: "ss-diag-card ss-diag-frame" } as const;
  return (
    <div className="ss-mini ss-diagram rounded-md">
      <div className={group ? `ss-grid ss-grid-${layout} ${smart?.card ? `ss-smart-${smart.card}` : ""}` : "ss-grid"}>
        {Array.from({ length: cells }, (_, n) => {
          const src = srcs[n] ?? null;
          return (
            <figure
              key={n}
              data-cell={n}
              role={onCell ? "button" : undefined}
              tabIndex={onCell ? 0 : undefined}
              title={onCell ? tr(`Đổi ảnh ô ${n + 1}`, `Change box ${n + 1}`) : undefined}
              onClick={onCell ? () => onCell(n) : undefined}
              onKeyDown={onCell ? (e) => e.key === "Enter" && onCell(n) : undefined}
              style={boxStyle(smart?.boxes[n])}
              className={`ss-cell ss-cell-${n + 1} ${group ? "" : single[layout as SlideLook]} ${onCell ? "ss-cell-edit" : ""} ${highlight === n ? "ss-diag-hl" : ""}`}
            >
              <div className="ss-cell-photo">{src ? <img src={src} alt="" className="h-full w-full object-cover" /> : null}</div>
              {!plain && <span className="ss-cell-num">{n + 1}</span>}
            </figure>
          );
        })}
      </div>
    </div>
  );
}

/** Ô của slide ghép thông minh theo ảnh thật; slide bố cục có sẵn thì bỏ trống */
function smartOf(r: Extract<SlideItem, { kind: "group" }>, photos: Map<string, Photo>) {
  if (r.layout !== "smart") return undefined;
  return smartGroup(r.photoIds.map((id) => ({ id, ratio: (photos.get(id)?.width ?? 3) / (photos.get(id)?.height ?? 2) })), r.boxes, r.card);
}

/** Dải bố cục gợi ý cho slide ghép thông minh, mỗi ô là đúng ảnh của slide */
function SmartStrip({ options, current, sm, onPick }: { options: ReturnType<typeof pageLayouts>; current?: Box[]; sm: (id: string | undefined) => string | null; onPick: (a: ReturnType<typeof pageLayouts>[number]) => void }) {
  const tr = useTr();
  const key = JSON.stringify(current);
  return (
    <div>
      <p className="text-[11px] font-semibold text-stone-700">{tr("Bố cục khác cho các ảnh này", "Other layouts for these photos")}</p>
      <ul className="mt-1 flex gap-1.5 overflow-x-auto pb-1.5">
        {options.map((a, n) => (
          <li key={a.sig} className="w-24 shrink-0">
            <button type="button" aria-pressed={JSON.stringify(a.boxes) === key} aria-label={tr(`Bố cục ${n + 1}`, `Layout ${n + 1}`)} onClick={() => onPick(a)} className={`block w-full overflow-hidden rounded-md border-2 ${JSON.stringify(a.boxes) === key ? "border-rose-600" : "border-transparent hover:border-stone-300"}`}>
              <LayoutDiagram layout="smart" srcs={a.ids.map(sm)} smart={{ boxes: a.boxes, card: a.kind === "grid" ? undefined : a.kind }} plain />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Chọn bố cục nhiều ảnh: sơ đồ từng kiểu, ô đánh số theo thứ tự sẽ chọn ảnh */
function LayoutChooser({ photos, onPick, onClose }: { photos: number; onPick: (l: GroupLayout) => void; onClose: () => void }) {
  const tr = useTr();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">{tr("Chọn bố cục nhiều ảnh", "Pick a multi-photo layout")}</h3>
            <p className="text-xs text-stone-500">{tr("Số trên mỗi ô là thứ tự bạn sẽ chọn ảnh ở bước sau.", "The numbers show the order you will pick photos in next.")}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100">
            {tr("Đóng", "Close")}
          </button>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {GROUP_LAYOUT_KEYS.map((k) => {
            const short = photos < GROUP_LAYOUTS[k].cells;
            return (
              <li key={k}>
                <button type="button" disabled={short} onClick={() => onPick(k)} className="w-full rounded-xl border border-stone-200 p-2 text-left hover:border-rose-400 disabled:opacity-40">
                  <LayoutDiagram layout={k} srcs={[]} />
                  <span className="mt-1.5 block text-sm font-medium">{tr(GROUP_LAYOUTS[k].vi, GROUP_LAYOUTS[k].en)}</span>
                  <span className="block text-[11px] text-stone-500">{short ? tr("Thư viện chưa đủ ảnh", "Not enough photos yet") : tr(`${GROUP_LAYOUTS[k].cells} ảnh`, `${GROUP_LAYOUTS[k].cells} photos`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Chọn ảnh từ thư viện: nhiều ảnh (mỗi ảnh một slide), đủ N ảnh cho bố cục (số chọn = số ô, sơ đồ điền dần),
 * một ảnh cho một ô (sơ đồ tô ô đang đổi) hoặc ảnh nền trang chữ.
 */
function PhotoPicker({
  photos,
  picker,
  row,
  inList,
  onPick,
  onClose,
}: {
  photos: Photo[];
  picker: Picker;
  row?: Row;
  inList: Set<string>;
  onPick: (ids: string[]) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [chosen, setChosen] = useState<string[]>([]);
  const need = picker.mode === "group" ? GROUP_LAYOUTS[picker.layout].cells : null;
  const smart = picker.mode === "smart";
  const multiple = picker.mode === "add" || picker.mode === "group" || smart;
  const sm = (id: string) => {
    const p = photos.find((x) => x.id === id);
    return p ? photoUrl(p.storageKey, "sm") : null;
  };
  // Ô đang đổi: ảnh hiện tại của ô đó
  const current = picker.mode === "cell" && row ? (row.kind === "group" ? row.photoIds[picker.cell] : row.kind === "photo" ? row.photoId : undefined) : picker.mode === "bg" ? row?.bgPhotoId : undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const title =
    smart
      ? tr(`Chọn ${COLLAGE_MIN} đến ${COLLAGE_MAX} ảnh để ghép`, `Pick ${COLLAGE_MIN} to ${COLLAGE_MAX} photos to combine`)
      : picker.mode === "add"
      ? tr("Thêm ảnh vào trình chiếu", "Add photos to the slideshow")
      : picker.mode === "group"
        ? tr(`Chọn ${need} ảnh cho bố cục "${GROUP_LAYOUTS[picker.layout].vi}"`, `Pick ${need} photos for "${GROUP_LAYOUTS[picker.layout].en}"`)
        : picker.mode === "cell"
          ? tr(`Đổi ảnh ô số ${picker.cell + 1}`, `Change the photo in box ${picker.cell + 1}`)
          : tr("Chọn ảnh nền", "Pick a background");
  const diagram =
    picker.mode === "group" ? (
      <LayoutDiagram layout={picker.layout} srcs={chosen.map(sm)} highlight={chosen.length < (need ?? 0) ? chosen.length : undefined} />
    ) : picker.mode === "cell" && row && (row.kind === "photo" || row.kind === "group") ? (
      <LayoutDiagram layout={layoutOf(row)!} srcs={(row.kind === "group" ? row.photoIds : [row.photoId]).map(sm)} smart={row.kind === "group" ? smartOf(row, new Map(photos.map((p) => [p.id, p]))) : undefined} highlight={picker.cell} />
    ) : null;

  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {diagram && <div className="w-32 shrink-0">{diagram}</div>}
            <div className="min-w-0">
              <h3 className="font-semibold">{title}</h3>
              <p className="text-xs text-stone-500">
                {smart
                  ? tr("Máy tự tính bố cục vừa với ảnh ngang, ảnh dọc bạn chọn; thêm xong vẫn đổi được kiểu khác.", "The layout is worked out from the shapes of your photos; you can switch to another one afterwards.")
                  : picker.mode === "group"
                  ? tr(`Ảnh chọn thứ 1 vào ô 1, thứ 2 vào ô 2… (đã chọn ${chosen.length}/${need}). Bấm lại để bỏ.`, `1st pick goes in box 1, 2nd in box 2… (${chosen.length}/${need}). Tap again to undo.`)
                  : picker.mode === "add"
                    ? tr("Bấm để chọn nhiều ảnh; mỗi ảnh thành một slide, chèn sau slide đang chọn.", "Tap to pick several; each becomes a slide after the selected one.")
                    : picker.mode === "cell"
                      ? tr("Ô tô đỏ trong sơ đồ là ô đang đổi. Bấm một ảnh để thay.", "The highlighted box is the one you are changing. Tap a photo.")
                      : tr("Bấm một ảnh để làm nền.", "Tap a photo for the background.")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {picker.mode === "add" && (
              <button
                type="button"
                onClick={() => setChosen(photos.filter((p) => !inList.has(p.id)).map((p) => p.id))}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
              >
                {tr("Chọn mọi ảnh chưa có", "Pick all missing")}
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100">
              {tr("Đóng", "Close")}
            </button>
          </div>
        </div>
        <ul className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-5">
          {photos.map((p) => {
            const n = chosen.indexOf(p.id);
            const full = n < 0 && chosen.length >= (need ?? (smart ? COLLAGE_MAX : Infinity));
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={full}
                  onClick={() => {
                    if (!multiple) return onPick([p.id]);
                    setChosen((c) => (n >= 0 ? c.filter((x) => x !== p.id) : [...c, p.id]));
                  }}
                  className={`relative aspect-square w-full overflow-hidden rounded-lg border-2 disabled:opacity-40 ${n >= 0 || p.id === current ? "border-rose-500 ring-2 ring-rose-200" : "border-transparent hover:border-stone-300"}`}
                >
                  <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {n >= 0 && (
                    <span className="absolute right-1 top-1 grid h-6 min-w-6 place-items-center rounded-full bg-rose-600 px-1 text-xs font-bold text-white">
                      {need !== null ? tr(`Ô ${n + 1}`, `Box ${n + 1}`) : n + 1}
                    </span>
                  )}
                  {p.id === current && <span className="absolute bottom-1 left-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{tr("Đang dùng", "Current")}</span>}
                  {n < 0 && p.id !== current && inList.has(p.id) && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">{tr("Đã có", "In show")}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {multiple && (
          <div className="flex justify-end border-t border-stone-100 px-5 py-3">
            <button
              type="button"
              disabled={need !== null ? chosen.length !== need : chosen.length < (smart ? COLLAGE_MIN : 1)}
              onClick={() => onPick(chosen)}
              className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50"
            >
              {smart ? tr(`Ghép ${chosen.length} ảnh`, `Combine ${chosen.length} photos`) : need !== null ? tr(`Tạo slide ${need} ảnh`, `Create the ${need}-photo slide`) : tr(`Thêm ${chosen.length} ảnh`, `Add ${chosen.length} photos`)}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Ảnh thu nhỏ của slide tự thiết kế: nền + chữ + ảnh đứng yên (không hạt bay, không hiệu ứng) */
function DesignThumb({ slide, photos }: { slide: DesignSlide; photos: Map<string, Photo> }) {
  const sm = (id: string): ShowPhoto | null => {
    const p = photos.get(id);
    return p ? { src: photoUrl(p.storageKey, "sm"), width: p.width, height: p.height } : null;
  };
  const show = toShowSlide(slide, sm);
  if (!show || show.kind !== "design") return null;
  return (
    <div className="ss-mini pointer-events-none">
      <div className="ss-slide">
        <SlideBackdrop bg={resolveBg(slide.bg, show.bgSrc, "gold")} src={show.bgSrc} motion="none" />
        <div className="ss-design">
          {show.els.map((el, n) => (
            <DesignElView key={n} el={el} n={n} seconds={1} still placeholder=" " />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Thư viện slide mẫu: xem trước từng mẫu với ảnh và tên thật của thiệp, bấm để chèn (rồi sửa tự do) */
function TemplateGallery({ ctx, photos, onPick, onClose }: { ctx: TemplateCtx; photos: Map<string, Photo>; onPick: (s: DesignSlide) => void; onClose: () => void }) {
  const tr = useTr();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Gắn vào body: khung trang có transform (chuyển trang) làm `fixed` bám theo trang thay vì màn hình
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">{tr("Slide mẫu", "Slide templates")}</h3>
            <p className="text-xs text-stone-500">
              {tr(
                "Mẫu đã điền sẵn tên, ngày cưới và ảnh chưa dùng của bạn. Chèn xong vẫn sửa được hết: kéo thả, đổi chữ, font, màu, ảnh, nền.",
                "Templates are filled with your names, date and unused photos. Everything stays editable: drag, text, fonts, colors, photos, background.",
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-100">
            {tr("Đóng", "Close")}
          </button>
        </div>
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SLIDE_TEMPLATES.map((t) => {
            const slide = t.build(ctx);
            return (
              <li key={t.key}>
                <button type="button" onClick={() => onPick(slide)} className="group w-full rounded-xl border border-stone-200 p-2 text-left hover:border-rose-400 hover:shadow-md">
                  <div className="overflow-hidden rounded-lg">
                    <DesignThumb slide={slide} photos={photos} />
                  </div>
                  <span className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{tr(t.vi, t.en)}</span>
                    <span className="text-[11px] text-stone-500">{t.photos ? tr(`${t.photos} ảnh`, `${t.photos} photos`) : tr("Chỉ chữ", "Text only")}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Ảnh của slide 1 ảnh / nhiều ảnh cho hộp Chỉnh ảnh, mỗi ảnh kèm tỉ lệ khung thật trên slide (toàn màn hình 16:9,
 * thẻ polaroid / khung viền 3:2 hoặc 4:5, ô của bố cục nhiều ảnh theo GROUP_LAYOUTS.boxes; polaroid chừa lề dưới).
 */
function adjustCells(r: Extract<SlideItem, { kind: "photo" | "group" }>, photos: Map<string, Photo>): AdjustCell[] {
  const src = (p: Photo) => photoUrl(p.storageKey, "lg");
  if (r.kind === "photo") {
    const p = photos.get(r.photoId);
    if (!p) return [];
    const ratio = p.width / p.height;
    const aspect = r.look === "polaroid" || r.look === "frame" ? (ratio >= 1.2 ? 3 / 2 : 4 / 5) : ratio >= 1.2 ? 16 / 9 : ratio;
    return [{ src: src(p), aspect, adj: r.adj }];
  }
  const smart = smartOf(r, photos);
  const boxes: readonly (readonly number[])[] = smart ? smart.boxes : GROUP_LAYOUTS[r.layout as GroupLayout].boxes;
  const polaroid = smart ? smart.card === "polaroid" : GROUP_LAYOUTS[r.layout as GroupLayout].polaroid;
  return r.photoIds.flatMap((id, n) => {
    const p = photos.get(id);
    if (!p) return [];
    const [, , w, h] = boxes[n];
    // Polaroid: ảnh chiếm 92% rộng, 81% cao của thẻ (.ss-cell-photo inset 4% 4% 15% 4%)
    const aspect = ((w * 16) / (h * 9)) * (polaroid ? 0.92 / 0.81 : 1);
    return [{ src: src(p), aspect, adj: r.adjs?.[n] ?? undefined }];
  });
}

/**
 * Hiệu ứng hiện ra riêng từng ô của slide nhiều ảnh: mỗi ô một kiểu (bay lên, lật 3D, nảy…), nút ▶ cạnh ô để xem riêng
 * ô đó trong khung xem thử (các ô khác mờ đứng yên), nhịp hiện các ô (lần lượt / cùng lúc), trộn ngẫu nhiên.
 */
function CellAnimPanel({
  row,
  thumbs,
  onChange,
  onPlayCell,
  onPlayAll,
}: {
  row: Extract<SlideItem, { kind: "group" }>;
  thumbs: (string | null)[];
  onChange: (p: { cellAnims?: (ElAnim | null)[]; stagger?: number }) => void;
  onPlayCell: (cell: number) => void;
  onPlayAll: () => void;
}) {
  const tr = useTr();
  const anims = row.photoIds.map((_, n) => row.cellAnims?.[n] ?? null);
  const setAnim = (n: number, a: ElAnim | null) => {
    const next = anims.map((x, k) => (k === n ? a : x));
    onChange({ cellAnims: next.some(Boolean) ? next : undefined });
    onPlayCell(n);
  };
  return (
    <div className="rounded-lg border border-rose-100 bg-rose-50/40 p-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-[11px] font-semibold text-stone-700">{tr("Hiệu ứng từng ảnh", "Animation per photo")}</p>
        <span className="flex flex-wrap gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              const pool = [...CELL_ANIM_KEYS].sort(() => Math.random() - 0.5);
              onChange({ cellAnims: row.photoIds.map((_, n) => pool[n % pool.length]) });
              onPlayAll();
            }}
            className="rounded-md border border-stone-200 bg-white px-2 py-0.5 font-semibold text-stone-700 hover:border-rose-400"
          >
            {tr("Trộn ngẫu nhiên", "Shuffle effects")}
          </button>
          {row.cellAnims && (
            <button type="button" onClick={() => onChange({ cellAnims: undefined })} className="px-1 font-semibold text-stone-500 hover:text-red-600">
              {tr("Về mặc định", "Default")}
            </button>
          )}
        </span>
      </div>
      <ul className="mt-1.5 space-y-1">
        {row.photoIds.map((_, n) => (
          <li key={n} className="flex items-center gap-1.5">
            <span className="relative h-7 w-9 shrink-0 overflow-hidden rounded bg-stone-200">
              {thumbs[n] && <img src={thumbs[n]!} alt="" className="h-full w-full object-cover" />}
              <span className="absolute left-0.5 top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-rose-600 px-0.5 text-[9px] font-bold leading-none text-white">{n + 1}</span>
            </span>
            <select
              value={anims[n] ?? ""}
              onChange={(e) => setAnim(n, isElAnim(e.target.value) ? e.target.value : null)}
              aria-label={tr(`Hiệu ứng ô ${n + 1}`, `Box ${n + 1} effect`)}
              className="min-w-0 flex-1 rounded-md border border-stone-200 bg-white px-1.5 py-1 text-xs"
            >
              <option value="">{tr("Mặc định (hiện dần)", "Default (fade up)")}</option>
              {CELL_ANIM_KEYS.map((k) => (
                <option key={k} value={k}>
                  {tr(EL_ANIMS[k].vi, EL_ANIMS[k].en)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onPlayCell(n)}
              title={tr(`Xem riêng ảnh ô ${n + 1}`, `Preview box ${n + 1} alone`)}
              aria-label={tr(`Xem riêng ảnh ô ${n + 1}`, `Preview box ${n + 1} alone`)}
              className="h-7 shrink-0 rounded-md border border-stone-200 bg-white px-2 text-[11px] font-semibold text-rose-700 hover:border-rose-400"
            >
              <Icon name="play" /> {n + 1}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        <select
          value={row.stagger ?? DEFAULT_STAGGER}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange({ stagger: v === DEFAULT_STAGGER ? undefined : v });
            onPlayAll();
          }}
          aria-label={tr("Nhịp hiện các ảnh", "Photo timing")}
          className="rounded-md border border-stone-200 bg-white px-1.5 py-1"
        >
          {CELL_STAGGERS.map((x) => (
            <option key={x.secs} value={x.secs}>
              {tr("Nhịp: ", "Timing: ")}
              {tr(x.vi, x.en)}
            </option>
          ))}
        </select>
        <button type="button" onClick={onPlayAll} className="rounded-md bg-stone-900 px-2.5 py-1 font-semibold text-white hover:bg-stone-800">
          <Icon name="play" /> {tr("Xem cả slide", "Play the slide")}
        </button>
      </div>
    </div>
  );
}
