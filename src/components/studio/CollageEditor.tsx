"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type PointerEvent, type ReactNode } from "react";
import { addCollages, updateCollage } from "@/app/actions/collages";
import { useTr } from "@/components/useSiteLang";
import { studioMediaUrl } from "@/lib/studio-tags";
import { COLLAGE_MIN, type Arrangement, type CollagePhoto } from "@/lib/collage";
import {
  COLLAGE_BGS,
  COLLAGE_FONTS,
  COLLAGE_FORMATS,
  COLLAGE_TITLE_MAX,
  COLLAGE_TONES,
  DEFAULT_LOOK,
  autoFocus,
  collageOptions,
  designFrom,
  outerOf,
  toneCss,
  type CollageBg,
  type CollageDesign,
  type CollageFont,
  type CollageFormat,
  type Focus,
} from "@/lib/studio-collage";
import { Icon } from "@/components/MenuIcon";
import { PHOTO_FILTERS } from "@/lib/slideshow-slides";
import { CollageSave } from "./CollageSave";
import { CollageView } from "./CollageView";
import { facesKnown, findFaces } from "./collage-faces";
import { COLLAGE_FONT_FAMILY } from "./collage-fonts";

const clock = () => Date.now();

const GAPS = [
  { v: 0, vi: "Liền nhau", en: "None" },
  { v: 0.8, vi: "Mảnh", en: "Thin" },
  { v: 2, vi: "Vừa", en: "Medium" },
  { v: 3.5, vi: "Rộng", en: "Wide" },
];
const ROUNDS = [
  { v: 0, vi: "Vuông", en: "Square" },
  { v: 1.2, vi: "Bo nhẹ", en: "Soft" },
  { v: 3, vi: "Bo tròn", en: "Round" },
];

/**
 * Sửa một ảnh ghép: dải bố cục gợi ý, khuôn khổ, khe, bo góc, nền, chữ. Trên khung: chạm một ảnh rồi chạm ảnh khác để đổi chỗ,
 * kéo ảnh đang chọn để chỉnh phần hiện ra, thanh trượt để phóng to.
 */
export function CollageEditor({
  albumId,
  slug,
  photos: initial,
  originals,
  saved,
  onClose,
  onRepick,
}: {
  /** Bỏ trống = khách tự ghép: chỉ tải về, không lưu */
  albumId?: string;
  slug: string;
  photos: CollagePhoto[];
  originals: string[];
  saved?: { id: string; design: CollageDesign };
  onClose: () => void;
  /** Quay lại lưới chọn ảnh, giữ các ảnh đang có */
  onRepick: (ids: string[]) => void;
}) {
  const tr = useTr();
  const ids0 = useMemo(() => initial.map((p) => p.id), [initial]);
  const [faces, setFaces] = useState(() => facesKnown(ids0));
  const all = useMemo<CollagePhoto[]>(() => initial.map(({ id, ratio }) => ({ id, ratio, face: faces.get(id) })), [initial, faces]);
  const [d, setD] = useState<CollageDesign>(() => saved?.design ?? designFrom(collageOptions(all, "free", false)[0], all, DEFAULT_LOOK));
  /** Hoàn tác: các bản trước và các bản vừa lùi khỏi */
  const [past, setPast] = useState<CollageDesign[]>([]);
  const [future, setFuture] = useState<CollageDesign[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [looking, setLooking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  /** Đã tự tay chọn bố cục / chỉnh ảnh: tìm ra khuôn mặt sau đó cũng không tự đổi bố cục nữa */
  const touched = useRef(!!saved);
  /** Ảnh đã kéo / phóng tay: giữ nguyên, không tự lấy nét lại */
  const moved = useRef<Set<string>>(new Set(saved ? saved.design.ids : []));
  /** Kéo ảnh, gõ chữ: nhiều thay đổi liền nhau chỉ tính một bước hoàn tác */
  const lastStep = useRef({ tag: "", at: 0 });

  /** Ảnh đang có trong tấm ghép (bỏ bớt ảnh vẫn hoàn tác được) */
  const inUse = d.ids.slice().sort().join();
  const photos = useMemo(() => all.filter((p) => inUse.split(",").includes(p.id)), [all, inUse]);
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const hasTitle = !!d.title;
  const options = useMemo(() => collageOptions(photos, d.fmt, hasTitle), [photos, d.fmt, hasTitle]);

  // Tìm khuôn mặt ở nền: xong thì tính lại gợi ý và lấy nét vào mặt cho những ảnh chưa chỉnh tay
  useEffect(() => {
    let off = false;
    void findFaces(ids0).then((found) => {
      if (off) return;
      setLooking(false);
      if (!found.size) return;
      setFaces(found);
      const list = initial.map(({ id, ratio }) => ({ id, ratio, face: found.get(id) }));
      setD((cur) => {
        const mine = list.filter((p) => cur.ids.includes(p.id));
        if (!touched.current) return designFrom(collageOptions(mine, cur.fmt, !!cur.title)[0], mine, cur);
        return refocus(cur, new Map(mine.map((p) => [p.id, p])), moved.current);
      });
    });
    return () => {
      off = true;
    };
  }, [initial, ids0]);

  const commit = (next: CollageDesign, tag = "") => {
    const now = clock();
    const same = tag !== "" && lastStep.current.tag === tag && now - lastStep.current.at < 1200;
    lastStep.current = { tag, at: now };
    touched.current = true;
    if (!same) setPast((p) => [...p.slice(-40), d]);
    setFuture([]);
    setD(next);
  };
  const step = (from: CollageDesign[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const to = from.at(-1);
    if (!to) return;
    lastStep.current = { tag: "", at: 0 };
    setFrom(from.slice(0, -1));
    setTo((p) => [...p, d]);
    setSel(null);
    setD(to);
  };

  const look = (p: Partial<Pick<CollageDesign, "gap" | "round" | "bg" | "tone" | "font">>) => commit(refocus({ ...d, ...p }, byId, moved.current));
  const choose = (a: Arrangement) => {
    moved.current.clear();
    setSel(null);
    commit(designFrom(a, photos, d));
  };
  /** "Kiểu khác": bố cục kế tiếp trong dải gợi ý */
  const nextLayout = () => choose(options[(options.findIndex((a) => a.sig === d.sig) + 1) % options.length]);
  /** Đổi khuôn khổ / thêm bớt dòng chữ / bớt ảnh: giữ kiểu đang chọn nếu còn trong gợi ý mới */
  const relayout = (ps: CollagePhoto[], p: Partial<Pick<CollageDesign, "fmt" | "title">>, tag = "") => {
    const next = { ...d, ...p };
    const list = collageOptions(ps, next.fmt, !!next.title);
    // Giữ kiểu cũ chỉ khi nó vẫn hợp với khung mới (kiểu cao ở khung ngang sẽ trống hai bên)
    const same = list.find((x) => x.sig === d.sig);
    const a = same && (same.kind !== "grid" || same.score < list[0].score + 0.25) ? same : ((d.kind !== "grid" && list.find((x) => x.kind === d.kind)) || list[0]);
    moved.current.clear();
    setSel(null);
    commit(designFrom(a, ps, next), tag);
  };
  const setTitle = (title: string) => {
    if (!!title === hasTitle) commit({ ...d, title: title || undefined }, "title");
    else relayout(photos, { title: title || undefined }, "title");
  };
  const swap = (a: number, b: number) => {
    const ids = [...d.ids];
    [ids[a], ids[b]] = [ids[b], ids[a]];
    moved.current.delete(d.ids[a]);
    moved.current.delete(d.ids[b]);
    const focus = [...d.focus];
    [focus[a], focus[b]] = [focus[b], focus[a]];
    commit(refocus({ ...d, ids, focus }, byId, moved.current));
    setSel(null);
  };
  const drop = (n: number) => relayout(photos.filter((p) => p.id !== d.ids[n]), {});
  const focus = (n: number, f: Focus) => {
    moved.current.add(d.ids[n]);
    commit({ ...d, focus: d.focus.map((x, i) => (i === n ? f : x)) }, `focus${n}`);
  };

  const drag = useRef<{ x: number; y: number; n: number; from: Focus; far: boolean } | null>(null);
  const cell = (n: number) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": tr(`Ảnh ${n + 1}`, `Photo ${n + 1}`),
    "aria-pressed": sel === n,
    className: sel === n ? "cl-on" : "",
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      tap(n);
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      drag.current = { x: e.clientX, y: e.clientY, n, from: d.focus[n], far: false };
      if (sel === n) e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = drag.current;
      if (!s || s.n !== n) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.hypot(dx, dy) > 6) s.far = true;
      if (!s.far || sel !== n) return;
      // Ảnh dịch đúng theo ngón tay: phần thừa ngoài ô ứng với 0–100% của điểm lấy nét
      const box = e.currentTarget.querySelector(".cl-photo")!;
      const [w, h] = [box.clientWidth, box.clientHeight];
      const r = byId.get(d.ids[n])?.ratio ?? 1;
      const zoom = s.from[2];
      const iw = Math.max(w, h * r) * zoom;
      const ih = Math.max(h, w / r) * zoom;
      const go = (from: number, delta: number, spare: number) => (spare < 2 ? from : Math.min(100, Math.max(0, from - (delta / spare) * 100)));
      focus(n, [go(s.from[0], dx, iw - w), go(s.from[1], dy, ih - h), zoom]);
    },
    onPointerUp: () => {
      const s = drag.current;
      drag.current = null;
      if (s && s.n === n && !s.far) tap(n);
    },
    onPointerCancel: () => {
      drag.current = null;
    },
  });
  const tap = (n: number) => (sel === null ? setSel(n) : sel === n ? setSel(null) : swap(sel, n));

  const save = () =>
    start(async () => {
      if (!albumId) return;
      const r = await (saved ? updateCollage(albumId, saved.id, d) : addCollages(albumId, [d])).catch(() => null);
      if (r?.ok) onClose();
      else setError(r?.error ?? tr("Không lưu được, thử lại sau", "Could not save, try again"));
    });

  const outer = outerOf(d).ratio;
  const chip = (on: boolean) => `rounded-lg border px-3 py-1.5 text-sm font-medium transition ${on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-stone-500"}`;

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="max-lg:contents lg:sticky lg:top-24">
        {/* Điện thoại: khung xem dính trên cùng, kéo xuống chỉnh gì cũng thấy ngay */}
        <div className="sticky top-[var(--cl-top,4.25rem)] z-20 -mx-4 bg-stone-100 p-3 [--cl-h:40svh] sm:mx-0 sm:rounded-xl sm:p-6 lg:static lg:[--cl-h:62svh]">
          <div className="mx-auto shadow-md" style={{ maxWidth: `min(100%, calc(var(--cl-h) * ${outer}))` }}>
            <CollageView design={d} variant="preview" cell={cell} />
          </div>
        </div>
        <div className="-mt-3 flex items-center gap-2 text-sm font-semibold text-stone-700 lg:mt-3">
          <button type="button" onClick={nextLayout} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 hover:border-stone-500">
            <Icon name="shuffle" /> {tr("Kiểu khác", "Another layout")}
          </button>
          <button type="button" disabled={!past.length} onClick={() => step(past, setPast, setFuture)} className="ml-auto rounded-lg px-2.5 py-1.5 hover:bg-stone-100 disabled:opacity-35">
            {tr("Hoàn tác", "Undo")}
          </button>
          <button type="button" disabled={!future.length} onClick={() => step(future, setFuture, setPast)} className="rounded-lg px-2.5 py-1.5 hover:bg-stone-100 disabled:opacity-35">
            {tr("Làm lại", "Redo")}
          </button>
        </div>
        {sel === null ? (
          <p className="-mt-3 min-h-11 lg:mt-3 text-sm text-stone-500">
            {tr("Chạm một ảnh để chọn, chạm ảnh khác để đổi chỗ hai tấm. Kéo ảnh đang chọn để chỉnh phần hiện ra.", "Tap a photo to select it, tap another to swap them. Drag the selected photo to reframe it.")}
            {looking && <span className="ml-1 text-stone-400">{tr("Đang tìm khuôn mặt để không cắt vào…", "Looking for faces to avoid cropping them…")}</span>}
          </p>
        ) : (
          <div className="-mt-3 flex min-h-11 lg:mt-3 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="flex min-w-44 flex-1 items-center gap-2 text-stone-700">
              {tr("Phóng to", "Zoom")}
              <input type="range" min={1} max={3} step={0.05} value={d.focus[sel][2]} onChange={(e) => focus(sel, [d.focus[sel][0], d.focus[sel][1], Number(e.target.value)])} className="min-w-0 flex-1 accent-rose-600" />
            </label>
            {d.ids.length > COLLAGE_MIN && (
              <button type="button" onClick={() => drop(sel)} className="font-semibold text-red-600 hover:underline">
                {tr("Bỏ ảnh này", "Remove photo")}
              </button>
            )}
            <button type="button" onClick={() => setSel(null)} className="font-semibold text-stone-600 hover:underline">
              {tr("Xong", "Done")}
            </button>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <Group title={tr("Bố cục", "Layout")} note={tr("Hợp nhất đứng đầu", "Best fit first")}>
          <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2 lg:grid lg:max-h-80 lg:grid-cols-3 lg:overflow-y-auto">
            {options.map((a, n) => {
              const on = a.sig === d.sig;
              const mini = designFrom(a, photos, { fmt: d.fmt, gap: d.gap, round: d.round, bg: d.bg, tone: d.tone });
              return (
                <li key={a.sig} className="shrink-0 snap-start">
                  <button type="button" aria-pressed={on} aria-label={tr(`Bố cục ${n + 1}`, `Layout ${n + 1}`)} onClick={() => choose(a)} className={`grid size-24 place-items-center rounded-lg border-2 bg-stone-100 p-1.5 lg:size-full lg:min-h-24 ${on ? "border-rose-600" : "border-transparent hover:border-stone-300"}`}>
                    <span className="block" style={{ width: `${Math.min(1, a.ratio) * 100}%` }}>
                      <CollageView design={mini} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Group>

        <Group title={tr("Khuôn khổ", "Shape")}>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(COLLAGE_FORMATS) as CollageFormat[]).map((k) => (
              <button key={k} type="button" aria-pressed={d.fmt === k} onClick={() => relayout(photos, { fmt: k })} className={chip(d.fmt === k)}>
                {tr(COLLAGE_FORMATS[k])}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-500">{d.fmt !== "free" && tr("Hợp với ", "Good for ")}
            {tr(COLLAGE_FORMATS[d.fmt].hint)}</p>
        </Group>

        {d.kind === "grid" && (
          <Group title={tr("Khe giữa các ảnh", "Gap")}>
            <div className="flex flex-wrap gap-2">
              {GAPS.map((g) => (
                <button key={g.v} type="button" aria-pressed={d.gap === g.v} onClick={() => look({ gap: g.v })} className={chip(d.gap === g.v)}>
                  {tr(g)}
                </button>
              ))}
            </div>
          </Group>
        )}
        {d.kind !== "polaroid" && (
          <Group title={tr("Góc ảnh", "Corners")}>
            <div className="flex flex-wrap gap-2">
              {ROUNDS.map((g) => (
                <button key={g.v} type="button" aria-pressed={d.round === g.v} onClick={() => look({ round: g.v })} className={chip(d.round === g.v)}>
                  {tr(g)}
                </button>
              ))}
            </div>
          </Group>
        )}
        <Group title={tr("Nền", "Background")}>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(COLLAGE_BGS) as CollageBg[]).map((k) => {
              const b = COLLAGE_BGS[k];
              return b.css ? (
                <button key={k} type="button" aria-pressed={d.bg === k} aria-label={tr(b)} title={tr(b)} onClick={() => look({ bg: k })} className={`size-9 rounded-full border border-stone-300 ${d.bg === k ? "ring-2 ring-rose-600 ring-offset-2" : ""}`} style={{ background: b.css }} />
              ) : (
                <button key={k} type="button" aria-pressed={d.bg === k} onClick={() => look({ bg: k })} className={chip(d.bg === k)}>
                  {tr(b)}
                </button>
              );
            })}
          </div>
        </Group>
        <Group title={tr("Tông màu chung", "Overall tone")} note={tr("Giúp ảnh khác ánh sáng hợp nhau", "Evens out different light")}>
          <div className="-mx-1 flex items-start gap-2 overflow-x-auto p-1 lg:flex-wrap">
            {COLLAGE_TONES.map((k) => {
              const on = (d.tone ?? "none") === k;
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => look({ tone: k === "none" ? undefined : k })} className="w-14 shrink-0 text-center text-[11px] leading-tight text-stone-600">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh Studio đã đổi cỡ sẵn */}
                  <img src={studioMediaUrl(d.ids[0])} alt="" className={`mb-1 size-14 rounded-lg object-cover ${on ? "ring-2 ring-rose-600 ring-offset-2" : ""}`} style={{ filter: toneCss({ tone: k }) || undefined }} />
                  {tr(PHOTO_FILTERS[k])}
                </button>
              );
            })}
          </div>
        </Group>
        <Group title={tr("Dòng chữ bên dưới", "Caption below")}>
          <input
            value={d.title ?? ""}
            maxLength={COLLAGE_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={tr("Dòng chữ bên dưới", "Caption below")}
            placeholder={tr("Ví dụ: Minh & Hà, Đà Lạt 2027", "E.g. Minh & Ha, Da Lat 2027")}
            className="field-input"
          />
          {d.title && (
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(COLLAGE_FONTS) as CollageFont[]).map((k) => (
                <button key={k} type="button" aria-pressed={(d.font ?? "serif") === k} onClick={() => look({ font: k === "serif" ? undefined : k })} className={chip((d.font ?? "serif") === k)} style={{ fontFamily: COLLAGE_FONT_FAMILY[k] }}>
                  {tr(COLLAGE_FONTS[k])}
                </button>
              ))}
            </div>
          )}
        </Group>

        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="above-tabbar sticky bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-2.5 shadow-lg">
          {albumId && (
            <button type="button" onClick={save} disabled={pending} className="btn-primary flex-1 !px-4 !py-2 text-sm">
              {pending ? tr("Đang lưu…", "Saving…") : saved ? tr("Lưu thay đổi", "Save changes") : tr("Lưu vào album", "Save to album")}
            </button>
          )}
          <CollageSave design={d} originals={originals} name={`${slug}-ghep`} className={`${albumId ? "btn-secondary" : "btn-primary flex-1"} !px-4 !py-2 text-sm`} />
        </div>
        <div className="flex justify-between text-sm font-semibold text-stone-500">
          <button type="button" onClick={() => onRepick(d.ids)} className="hover:text-stone-900">
            <Icon name="image" /> {tr("Chọn lại ảnh", "Change photos")}
          </button>
          <button type="button" onClick={onClose} className="hover:text-stone-900">
            {albumId ? tr("Thôi, không lưu", "Cancel") : tr("Đóng", "Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Lấy nét lại cho ảnh chưa chỉnh tay, giữ phần đã chỉnh tay */
function refocus(d: CollageDesign, byId: Map<string, CollagePhoto>, moved: Set<string>): CollageDesign {
  const auto = autoFocus(d, byId);
  return { ...d, focus: d.ids.map((id, n) => (moved.has(id) ? d.focus[n] : auto[n])) };
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-baseline justify-between text-sm font-semibold text-stone-900">
        {title}
        {note && <span className="text-xs font-normal text-stone-500">{note}</span>}
      </p>
      {children}
    </div>
  );
}
