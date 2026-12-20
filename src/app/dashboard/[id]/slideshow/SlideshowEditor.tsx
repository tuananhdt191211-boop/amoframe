"use client";
/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn */

import { useEffect, useMemo, useState, useTransition } from "react";
import { saveSlideshowSlides } from "@/app/actions/slideshow";
import { SlideView, type AnySlide, type IntroSlide } from "@/app/slideshow/SlideView";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { photoUrl } from "@/lib/media";
import { msgIn } from "@/lib/site-messages";
import {
  CAPTION_MAX,
  MAX_TEXT_SLIDES,
  SLIDE_FX,
  SLIDE_FX_KEYS,
  SLIDE_LOOKS,
  TEXT_SUB_MAX,
  TEXT_TITLE_MAX,
  fxAt,
  isFx,
  isLook,
  type FxChoice,
  type SlideItem,
  type SlideLook,
} from "@/lib/slideshow-slides";

type Photo = { id: string; storageKey: string; width: number; height: number };
type Row = SlideItem & { key: number };

/** Khóa React cho từng dòng (giữ ổn định khi kéo thả); bộ đếm chung của module, không phải state */
let keySeq = 0;
const newKey = () => keySeq++;

/** Mỗi slide trong khung xem thử khi bấm "Chạy thử" */
const DEMO_MS = 3200;

/**
 * Trình sắp xếp slideshow: thứ tự slide (kéo thả hoặc ↑ ↓), thêm ảnh từ thư viện, trang chữ, chú thích, kiểu bày ảnh
 * (toàn màn hình / polaroid / khung viền), hiệu ứng chuyển cảnh mặc định và riêng từng slide, khung 16:9 xem thử đúng
 * hiệu ứng (dùng chung SlideView với màn chiếu). Lưu bằng nút "Lưu trình chiếu" (saveSlideshowSlides).
 */
export function SlideshowEditor({
  weddingId,
  photos,
  initialSlides,
  initialFx,
  intro,
}: {
  weddingId: string;
  photos: Photo[];
  /** null = chưa sắp xếp: chiếu mọi ảnh theo thứ tự thư viện */
  initialSlides: SlideItem[] | null;
  initialFx: FxChoice;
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
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "bg"; key: number } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  // Khung xem thử: phát chuyển cảnh từ slide `from` sang slide `at` (chỉ số trong danh sách, -1 = màn tên)
  const [view, setView] = useState<{ from: number | null; at: number; n: number }>({ from: null, at: -1, n: 0 });
  const [demo, setDemo] = useState(false);

  const change = (next: Row[], opts?: { keepCustom?: boolean }) => {
    setRows(next);
    if (!opts?.keepCustom) setCustom(true);
    setDirty(true);
    setSaved(false);
  };
  const patch = (key: number, p: Partial<SlideItem>) => change(rows.map((r) => (r.key === key ? ({ ...r, ...p } as Row) : r)));
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= rows.length) return;
    const copy = [...rows];
    const [m] = copy.splice(from, 1);
    copy.splice(to, 0, m);
    change(copy);
  };
  const remove = (key: number) => change(rows.filter((r) => r.key !== key));

  const cover = photos[0] ? photoUrl(photos[0].storageKey, "lg") : null;
  const toShow = (i: number): AnySlide => {
    if (i < 0) return { kind: "intro", ...intro, cover };
    const r = rows[i];
    if (r.kind === "text") {
      const bg = r.bgPhotoId ? byId.get(r.bgPhotoId) : undefined;
      return { kind: "text", title: r.title || tr("Tiêu đề", "Title"), subtitle: r.subtitle, fx: r.fx, bg: bg ? photoUrl(bg.storageKey, "lg") : undefined };
    }
    const p = byId.get(r.photoId);
    return p
      ? { kind: "photo", src: photoUrl(p.storageKey, "lg"), width: p.width, height: p.height, fx: r.fx, look: r.look ?? "full", caption: r.caption }
      : { kind: "text", title: tr("Ảnh đã bị xóa", "Photo deleted") };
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

  const textCount = rows.filter((r) => r.kind === "text").length;
  const inList = new Set(rows.flatMap((r) => (r.kind === "photo" ? [r.photoId] : [])));
  const curFx = view.at >= 0 ? fxOfRow(view.at) : "fade";

  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{tr("Sắp xếp trình chiếu", "Arrange the slideshow")}</h2>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            {tr(
              "Kéo thả để đổi thứ tự, thêm trang chữ giữa các ảnh (VD \"Ngày đầu gặp nhau\"), ghi chú thích, chọn kiểu bày ảnh và hiệu ứng chuyển cảnh. Bấm vào một slide để xem thử ngay trong khung bên cạnh.",
              "Drag to reorder, add text pages between photos (e.g. \"The day we met\"), captions, photo layouts and transitions. Click a slide to preview it in the frame.",
            )}
          </p>
        </div>
        {!custom && <span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">{tr("Đang chiếu mọi ảnh theo thứ tự thư viện", "Showing every photo in library order")}</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Khung xem thử + hiệu ứng mặc định */}
        <div className="space-y-4 lg:order-2">
          <div className="lg:sticky lg:top-4">
            <div className="ss-mini overflow-hidden rounded-xl shadow-lg ring-1 ring-stone-900/10">
              {view.from !== null && view.from !== view.at && (
                <SlideView key={`o${view.n}`} slide={toShow(view.from)} i={view.from + 1} fx={curFx} leaving seconds={6} />
              )}
              <SlideView key={`i${view.n}`} slide={toShow(view.at)} i={view.at + 1} fx={curFx} leaving={false} seconds={6} />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
              <span>
                {view.at < 0 ? tr("Màn tên mở đầu", "Opening names") : tr(`Slide ${view.at + 1}/${rows.length}`, `Slide ${view.at + 1}/${rows.length}`)}
                {view.at >= 0 && ` · ${tr(SLIDE_FX[curFx].vi, SLIDE_FX[curFx].en)}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (demo) return setDemo(false);
                  setView((v) => ({ from: null, at: -1, n: v.n + 1 }));
                  setDemo(true);
                }}
                className="rounded-full border border-stone-300 px-3 py-1 font-semibold text-stone-700 hover:border-rose-400 hover:text-rose-600"
              >
                {demo ? tr("Dừng chạy thử", "Stop") : tr("▶ Chạy thử từ đầu", "▶ Play from the start")}
              </button>
            </div>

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
                      const at = Math.max(0, view.at);
                      if (rows.length) setView((v) => ({ from: at > 0 ? at - 1 : -1, at, n: v.n + 1 }));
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
              disabled={textCount >= MAX_TEXT_SLIDES}
              onClick={() => {
                const at = view.at >= 0 ? view.at + 1 : rows.length;
                const copy = [...rows];
                copy.splice(at, 0, { kind: "text", title: "", key: newKey() });
                change(copy);
                setView((v) => ({ from: at - 1, at, n: v.n + 1 }));
              }}
              className="rounded-full px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-50"
            >
              + {tr("Trang chữ", "Text page")}
            </button>
            {custom && (
              <button
                type="button"
                disabled={pending}
                onClick={() => confirm(tr("Bỏ sắp xếp và chiếu lại mọi ảnh theo thứ tự thư viện?", "Drop your arrangement and show every photo in library order?")) && save(true)}
                className="rounded-full px-4 py-2 text-sm font-semibold text-stone-500 hover:bg-stone-50"
              >
                {tr("Dùng lại tất cả ảnh", "Use all photos again")}
              </button>
            )}
          </div>

          <div
            onClick={() => show(-1)}
            className={`mt-4 flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-sm ${view.at === -1 ? "border-rose-400 bg-rose-50/60" : "border-stone-200 bg-stone-50"}`}
          >
            <span className="grid h-10 w-16 shrink-0 place-items-center rounded-md bg-stone-900 text-[10px] font-semibold text-amber-100">♥</span>
            <span className="min-w-0">
              <span className="block font-medium">{tr("Màn tên mở đầu", "Opening names")}</span>
              <span className="block truncate text-xs text-stone-500">
                {intro.names[0]} &amp; {intro.names[1]} · {intro.date}
              </span>
            </span>
          </div>

          {rows.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
              {tr("Chưa có slide nào. Bấm + Thêm ảnh hoặc + Trang chữ.", "No slides yet. Press + Add photos or + Text page.")}
            </p>
          ) : (
            <ol className="mt-2 space-y-2">
              {rows.map((r, i) => {
                const p = r.kind === "photo" ? byId.get(r.photoId) : r.bgPhotoId ? byId.get(r.bgPhotoId) : undefined;
                const active = view.at === i;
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
                      if ((e.target as HTMLElement).closest("input,select,button")) return;
                      show(i);
                    }}
                    className={`rounded-xl border p-2.5 transition ${active ? "border-rose-400 bg-rose-50/60" : "border-stone-200 bg-white"} ${drag === i ? "opacity-40" : ""} ${over === i && drag !== null && drag !== i ? "ring-2 ring-rose-300" : ""}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="hidden cursor-grab select-none pt-2.5 text-stone-400 sm:block" title={tr("Kéo để đổi chỗ", "Drag to reorder")} aria-hidden>
                        ⋮⋮
                      </span>
                      <span className="relative h-12 w-[4.5rem] shrink-0 cursor-pointer overflow-hidden rounded-md bg-stone-800">
                        {p ? <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className={`h-full w-full object-cover ${r.kind === "text" ? "opacity-40" : ""}`} /> : null}
                        {r.kind === "text" && <span className="absolute inset-0 grid place-items-center font-serif text-lg italic text-amber-100">Aa</span>}
                        <span className="absolute left-0.5 top-0.5 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{i + 1}</span>
                      </span>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        {r.kind === "photo" ? (
                          <input
                            value={r.caption ?? ""}
                            maxLength={CAPTION_MAX}
                            onChange={(e) => patch(r.key, { caption: e.target.value })}
                            placeholder={tr("Chú thích (không bắt buộc)", "Caption (optional)")}
                            className="field-input !py-1.5 text-sm"
                          />
                        ) : (
                          <>
                            <input
                              value={r.title}
                              maxLength={TEXT_TITLE_MAX}
                              onChange={(e) => patch(r.key, { title: e.target.value })}
                              placeholder={tr("Tiêu đề, VD: Ngày đầu gặp nhau", "Title, e.g. The day we met")}
                              className={`field-input !py-1.5 text-sm ${r.title.trim() ? "" : "!border-amber-400"}`}
                            />
                            <input
                              value={r.subtitle ?? ""}
                              maxLength={TEXT_SUB_MAX}
                              onChange={(e) => patch(r.key, { subtitle: e.target.value })}
                              placeholder={tr("Dòng phụ, VD: Hà Nội, mùa thu 2021", "Subtitle, e.g. Hanoi, autumn 2021")}
                              className="field-input !py-1.5 text-sm"
                            />
                          </>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <select
                            value={r.fx ?? ""}
                            onChange={(e) => {
                              patch(r.key, { fx: isFx(e.target.value) ? e.target.value : undefined });
                              setView((v) => ({ from: i - 1, at: i, n: v.n + 1 }));
                            }}
                            aria-label={tr("Hiệu ứng chuyển cảnh", "Transition")}
                            className="rounded-md border border-stone-200 bg-white px-1.5 py-1"
                          >
                            <option value="">{tr("Hiệu ứng: theo mặc định", "Effect: default")}</option>
                            {SLIDE_FX_KEYS.map((k) => (
                              <option key={k} value={k}>
                                {tr(SLIDE_FX[k].vi, SLIDE_FX[k].en)}
                              </option>
                            ))}
                          </select>
                          {r.kind === "photo" ? (
                            <select
                              value={r.look ?? "full"}
                              onChange={(e) => {
                                patch(r.key, { look: isLook(e.target.value) && e.target.value !== "full" ? (e.target.value as SlideLook) : undefined });
                                setView((v) => ({ from: i - 1, at: i, n: v.n + 1 }));
                              }}
                              aria-label={tr("Kiểu bày ảnh", "Photo layout")}
                              className="rounded-md border border-stone-200 bg-white px-1.5 py-1"
                            >
                              {(Object.keys(SLIDE_LOOKS) as SlideLook[]).map((k) => (
                                <option key={k} value={k}>
                                  {tr(SLIDE_LOOKS[k].vi, SLIDE_LOOKS[k].en)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button type="button" onClick={() => setPicker({ mode: "bg", key: r.key })} className="rounded-md border border-stone-200 bg-white px-2 py-1 hover:border-stone-400">
                              {r.bgPhotoId ? tr("Đổi ảnh nền", "Change background") : tr("+ Ảnh nền", "+ Background photo")}
                            </button>
                          )}
                          {r.kind === "text" && r.bgPhotoId && (
                            <button type="button" onClick={() => patch(r.key, { bgPhotoId: undefined })} className="px-1 text-stone-500 hover:text-red-600">
                              {tr("Bỏ nền", "No background")}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-1">
                        <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={tr("Lên", "Up")} className="h-7 w-7 rounded-md border border-stone-200 text-xs hover:bg-stone-50 disabled:opacity-30">
                          ↑
                        </button>
                        <button type="button" onClick={() => move(i, i + 1)} disabled={i === rows.length - 1} aria-label={tr("Xuống", "Down")} className="h-7 w-7 rounded-md border border-stone-200 text-xs hover:bg-stone-50 disabled:opacity-30">
                          ↓
                        </button>
                        <button type="button" onClick={() => remove(r.key)} aria-label={tr("Bỏ khỏi trình chiếu", "Remove")} className="h-7 w-7 rounded-md text-xs text-stone-400 hover:bg-red-50 hover:text-red-600">
                          ✕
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
      <div className="above-tabbar sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white/95 p-2.5 pl-4 shadow-lg">
        <p className="text-sm text-stone-600">
          {error ? (
            <span className="text-red-600">{error}</span>
          ) : dirty ? (
            tr(`${rows.length} slide · chưa lưu`, `${rows.length} slides · not saved`)
          ) : saved ? (
            <span className="text-emerald-700">✓ {tr("Đã lưu. Tải lại trang slideshow đang chiếu để áp dụng.", "Saved. Reload the playing slideshow to apply.")}</span>
          ) : (
            tr(`${rows.length} slide`, `${rows.length} slides`)
          )}
        </p>
        <button type="button" onClick={() => save()} disabled={pending || !dirty} className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu trình chiếu", "Save slideshow")}
        </button>
      </div>

      {picker && (
        <PhotoPicker
          photos={photos}
          multiple={picker.mode === "add"}
          inList={picker.mode === "add" ? inList : new Set()}
          onClose={() => setPicker(null)}
          onPick={(ids) => {
            if (picker.mode === "bg") patch(picker.key, { bgPhotoId: ids[0] });
            else {
              const at = view.at >= 0 ? view.at + 1 : rows.length;
              const copy = [...rows];
              copy.splice(at, 0, ...withKeys(ids.map((id) => ({ kind: "photo", photoId: id }))));
              change(copy);
            }
            setPicker(null);
          }}
        />
      )}
    </section>
  );
}

/** Chọn ảnh từ thư viện của thiệp: nhiều ảnh (thêm vào trình chiếu) hoặc một ảnh (ảnh nền trang chữ) */
function PhotoPicker({
  photos,
  multiple,
  inList,
  onPick,
  onClose,
}: {
  photos: Photo[];
  multiple: boolean;
  inList: Set<string>;
  onPick: (ids: string[]) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [chosen, setChosen] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3">
          <div>
            <h3 className="font-semibold">{multiple ? tr("Thêm ảnh vào trình chiếu", "Add photos to the slideshow") : tr("Chọn ảnh nền", "Pick a background")}</h3>
            {multiple && <p className="text-xs text-stone-500">{tr("Bấm để chọn nhiều ảnh; ảnh mới chèn sau slide đang chọn.", "Tap to pick several; they go after the selected slide.")}</p>}
          </div>
          <div className="flex items-center gap-2">
            {multiple && (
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
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!multiple) return onPick([p.id]);
                    setChosen((c) => (n >= 0 ? c.filter((x) => x !== p.id) : [...c, p.id]));
                  }}
                  className={`relative aspect-square w-full overflow-hidden rounded-lg border-2 ${n >= 0 ? "border-rose-500 ring-2 ring-rose-200" : "border-transparent hover:border-stone-300"}`}
                >
                  <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {n >= 0 && <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-rose-600 text-xs font-bold text-white">{n + 1}</span>}
                  {n < 0 && inList.has(p.id) && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">{tr("Đã có", "In show")}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {multiple && (
          <div className="flex justify-end border-t border-stone-100 px-5 py-3">
            <button type="button" disabled={chosen.length === 0} onClick={() => onPick(chosen)} className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50">
              {tr(`Thêm ${chosen.length} ảnh`, `Add ${chosen.length} photos`)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
