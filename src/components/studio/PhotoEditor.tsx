"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteStudioLook, saveStudioLook } from "@/app/actions/studio-looks";
import { Icon, type IconName } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import type { Section } from "@/lib/album-order";
import {
  type Geo, type Look, type LookKey, type PhotoEdit, type SavedLook,
  MAX_SPOTS, ONE_WAY, PLAIN_EDIT, PLAIN_GEO, PLAIN_LOOK, PRESETS,
  autoLook, cropForRatio, editIsPlain, findPatch, fitCrop, flipGeo, lookIsPlain, readEdit, turnGeo, turned,
} from "@/lib/photo-edit";
import { studioMediaUrl } from "@/lib/studio-tags";
import { ApplyMany } from "./ApplyMany";
import { CropFrame } from "./CropFrame";
import { PhotoEngine, toSource, toView } from "./photo-engine";
import "./photo-editor.css";

export type EditPhoto = {
  id: string;
  /** Phiên bản file đang hiện */
  v: string;
  /** Phiên bản file chưa chỉnh */
  baseV: string;
  width: number;
  height: number;
  fileName: string | null;
  edit: unknown;
  original: boolean;
  before: boolean;
  picked: boolean;
  hidden: boolean;
  sectionId: string | null;
};

type Tab = "tone" | "light" | "color" | "detail" | "crop" | "heal" | "more";
const TABS: { id: Tab; icon: IconName; vi: string; en: string }[] = [
  { id: "tone", icon: "palette", vi: "Tông màu", en: "Looks" },
  { id: "light", icon: "sun", vi: "Ánh sáng", en: "Light" },
  { id: "color", icon: "drop", vi: "Màu", en: "Color" },
  { id: "detail", icon: "sliders", vi: "Chi tiết", en: "Detail" },
  { id: "crop", icon: "crop", vi: "Cắt, xoay", en: "Crop" },
  { id: "heal", icon: "heal", vi: "Xóa vết", en: "Heal" },
  { id: "more", icon: "settings", vi: "Thêm", en: "More" },
];
const SLIDERS: Partial<Record<Tab, [LookKey, string, string][]>> = {
  light: [["exposure", "Độ sáng", "Exposure"], ["contrast", "Tương phản", "Contrast"], ["highlights", "Vùng sáng", "Highlights"], ["shadows", "Vùng tối", "Shadows"], ["whites", "Màu trắng", "Whites"], ["blacks", "Màu đen", "Blacks"]],
  color: [["temp", "Ấm, lạnh", "Temperature"], ["tint", "Xanh lá, hồng", "Tint"], ["vibrance", "Độ tươi", "Vibrance"], ["saturation", "Độ đậm màu", "Saturation"]],
  detail: [["smooth", "Mịn da", "Smooth skin"], ["sharpen", "Độ nét", "Sharpen"], ["clarity", "Độ trong", "Clarity"], ["fade", "Phai màu", "Fade"], ["vignette", "Tối góc", "Vignette"], ["grain", "Hạt phim", "Grain"]],
};
const RATIOS: [id: string, ratio: number | null, vi: string, en: string][] = [
  ["free", null, "Tự do", "Free"],
  ["orig", 0, "Như ảnh", "Original"],
  ["1:1", 1, "1:1", "1:1"],
  ["4:5", 4 / 5, "4:5", "4:5"],
  ["2:3", 2 / 3, "2:3", "2:3"],
  ["3:2", 3 / 2, "3:2", "3:2"],
  ["3:4", 3 / 4, "3:4", "3:4"],
  ["4:3", 4 / 3, "4:3", "4:3"],
  ["9:16", 9 / 16, "9:16", "9:16"],
  ["16:9", 16 / 9, "16:9", "16:9"],
];
const BRUSH = [0.008, 0.014, 0.024];
const same = (a: PhotoEdit, b: PhotoEdit) => JSON.stringify(a) === JSON.stringify(b);

type Props = {
  albumId: string;
  photos: EditPhoto[];
  sections: Section[];
  /** Ảnh mở đầu tiên */
  start: string;
  /** Các ảnh đang chọn trong lưới: sửa một ảnh rồi áp màu cho cả nhóm */
  chosen: string[];
  looks: SavedLook[];
  hasLogo: boolean;
  onClose: (changed: boolean) => void;
};

/**
 * Trình chỉnh ảnh phủ kín màn hình. Mọi thao tác chỉ đổi công thức (PhotoEdit), xem ngay trên bản thu nhỏ;
 * bấm Lưu thì máy chủ chạy công thức đó trên file gốc. File chưa chỉnh luôn còn để khôi phục.
 */
export function PhotoEditor({ albumId, photos, sections, start, chosen, looks: looks0, hasLogo, onClose }: Props) {
  const tr = useTr();
  const [id, setId] = useState(start);
  /** Kết quả vừa lưu trong lần mở này (trang phía sau chỉ làm mới khi đóng) */
  const [saved, setSaved] = useState<Record<string, { v: string; edit: PhotoEdit }>>({});
  const [looks, setLooks] = useState(looks0);
  const [lastLook, setLastLook] = useState<Look | null>(null);
  const [tab, setTab] = useState<Tab>("tone");
  const [many, setMany] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean; n: number } | null>(null);

  const index = Math.max(0, photos.findIndex((p) => p.id === id));
  const photo = photos[index];
  const before0 = photo.before;
  const initial = useMemo<PhotoEdit>(() => {
    const e = readEdit(photo.edit);
    // Ảnh so sánh đã bị bỏ ở lưới ảnh: không tự bật lại
    return saved[photo.id]?.edit ?? { ...e, before: e.before && before0 };
  }, [photo.id, photo.edit, before0, saved]);

  const [hist, setHist] = useState<{ list: PhotoEdit[]; at: number }>({ list: [initial], at: 0 });
  const edit = hist.list[hist.at];
  const group = useRef<string | null>(null);
  /** Khung trước khi bắt đầu kéo độ nghiêng: kéo về 0 thì khung nở lại như cũ */
  const wanted = useRef<Geo | null>(null);
  const dirty = !same(edit, initial);

  const say = useCallback((text: string, bad = false) => setNote({ text, bad, n: Date.now() }), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.bad ? 7000 : 2600);
    return () => clearTimeout(t);
  }, [note]);

  /** Đổi công thức; cùng `as` liên tiếp (đang kéo một thanh) gộp thành một bước hoàn tác */
  const change = (next: PhotoEdit, as: string | null = null) => {
    const merge = as !== null && group.current === as;
    group.current = as;
    setHist((h) => (merge && h.at > 0 ? { list: [...h.list.slice(0, h.at), next], at: h.at } : { list: [...h.list.slice(0, h.at + 1), next].slice(-80), at: Math.min(h.at + 1, 79) }));
  };
  const setLook = (l: Partial<Look>, as: string | null = null) => change({ ...edit, look: { ...edit.look, ...l } }, as);
  const setGeo = (geo: Geo, as: string | null = null) => change({ ...edit, geo }, as);
  const step = (d: 1 | -1) => {
    group.current = null;
    wanted.current = null;
    setHist((h) => ({ ...h, at: Math.min(h.list.length - 1, Math.max(0, h.at + d)) }));
  };

  // ---------- Tải ảnh ----------
  const [engine, setEngine] = useState<{ id: string; e: PhotoEngine } | null>(null);
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const { baseV } = photo;
  useEffect(() => {
    const stop = new AbortController();
    PhotoEngine.load(`/api/studio/media/${id}/edit?v=${baseV}`, stop.signal).then(
      (e) => !stop.signal.aborted && setEngine({ id, e }),
      (e: Error) => !stop.signal.aborted && setFailed({ id, text: e.message }),
    );
    return () => stop.abort();
  }, [id, baseV, retry]);
  const eng = engine?.id === id ? engine.e : null;
  const error = failed?.id === id ? failed : null;
  const [W, H] = eng ? turned(eng.w, eng.h, edit.geo.turn) : [photo.width, photo.height];

  // ---------- Vẽ ----------
  const canvas = useRef<HTMLCanvasElement>(null);
  const [compare, setCompare] = useState(false);
  const cropping = tab === "crop";
  const quick = useRef(false);
  /** Cỡ bản nháp lúc đang kéo; máy yếu tự hạ xuống cho kịp tay */
  const draft = useRef(720);
  useEffect(() => {
    const out = canvas.current;
    if (!eng || !out) return;
    // Đang cắt: vẽ cả tấm (độ nghiêng do CSS xoay), khung cắt nằm đè lên
    const geo = cropping ? { ...PLAIN_GEO, turn: edit.geo.turn, flip: edit.geo.flip } : edit.geo;
    const draw = (long: number) => eng.render(out, { geo, spots: compare ? [] : edit.spots, look: compare ? undefined : edit.look }, long);
    const fast = quick.current;
    quick.current = false;
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      if (!fast) return draw(1600);
      const t = performance.now();
      draw(draft.current);
      if (performance.now() - t > 45) draft.current = Math.max(400, draft.current - 160);
      timer = window.setTimeout(() => draw(1600), 160);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [eng, edit, cropping, compare]);

  const thumbs = useMemo(() => (eng ? Object.fromEntries([["", eng.thumb(PLAIN_LOOK, 112)], ...PRESETS.map((p) => [p.id, eng.thumb({ ...PLAIN_LOOK, preset: p.id }, 112)])]) : {}) as Record<string, string>, [eng]);

  // ---------- Khung ảnh, phóng to ----------
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pad = cropping ? 26 : 8;
  const shownW = cropping ? W : edit.geo.w * W;
  const shownH = cropping ? H : edit.geo.h * H;
  const scale = Math.max(0.001, Math.min((room.w - pad * 2) / shownW, (room.h - pad * 2) / shownH));
  const [dw, dh] = [shownW * scale, shownH * scale];
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const z = cropping ? { s: 1, x: 0, y: 0 } : zoom;
  /** Phóng quanh điểm (px, py) tính từ tâm khung, rồi kẹp để ảnh không trôi khỏi màn hình */
  const zoomTo = (s: number, px: number, py: number, dx = 0, dy = 0) =>
    setZoom((p) => {
      const n = Math.min(6, Math.max(1, s));
      const mx = (dw * (n - 1)) / 2;
      const my = (dh * (n - 1)) / 2;
      const x = px - ((px - p.x) * n) / p.s + dx;
      const y = py - ((py - p.y) * n) / p.s + dy;
      return { s: n, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
    });
  const center = () => {
    const r = stage.current!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const [brush, setBrush] = useState(1);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, multi: false });
  const heal = (clientX: number, clientY: number) => {
    if (!eng) return;
    const c = center();
    const p = { x: (clientX - c.x - z.x) / z.s / dw + 0.5, y: (clientY - c.y - z.y) / z.s / dh + 0.5 };
    if (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) return;
    // Chạm vào vết đã xóa = bỏ vết đó
    const hit = edit.spots.findIndex((s) => {
      const v = toView(s, edit.geo, eng.w, eng.h);
      return Math.hypot((v.x - p.x) * dw, (v.y - p.y) * dh) < Math.max(12 / z.s, s.r * eng.unit * scale);
    });
    if (hit >= 0) return change({ ...edit, spots: edit.spots.filter((_, i) => i !== hit) });
    if (edit.spots.length >= MAX_SPOTS) return say(tr(`Mỗi ảnh xóa tối đa ${MAX_SPOTS} vết.`, `Up to ${MAX_SPOTS} spots per photo.`), true);
    const s = toSource(p, edit.geo, eng.w, eng.h);
    change({ ...edit, spots: [...edit.spots, findPatch(eng.pixels(), s.x, s.y, BRUSH[brush])] });
  };

  // ---------- Lưu, chuyển ảnh, đóng ----------
  const changed = useRef(false);
  const working = useRef(false);
  const open = (next: string) => {
    if (next === id) return;
    if (dirty && !confirm(tr("Ảnh này có chỗ chỉnh chưa lưu. Bỏ phần chưa lưu và sang ảnh khác?", "This photo has unsaved edits. Discard them and switch?"))) return;
    go(next);
  };
  const go = (next: string, known = saved) => {
    const p = photos.find((x) => x.id === next)!;
    const e = readEdit(p.edit);
    setId(next);
    setHist({ list: [known[next]?.edit ?? { ...e, before: e.before && p.before }], at: 0 });
    setZoom({ s: 1, x: 0, y: 0 });
    group.current = null;
    wanted.current = null;
  };

  const send = useCallback(
    async (photoId: string, body: object | null): Promise<{ v: string }> => {
      const res = await fetch(`/api/studio/media/${photoId}/edit`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { v?: string; error?: string } | null;
      if (!res.ok || !data?.v) throw new Error(data?.error ?? "");
      changed.current = true;
      return { v: data.v };
    },
    [],
  );
  const save = async (then?: string) => {
    if (busy) return;
    setBusy(true);
    working.current = true;
    try {
      const plain = editIsPlain(edit);
      const { v } = await send(id, plain ? null : { edit });
      const known = { ...saved, [id]: { v, edit: plain ? PLAIN_EDIT : edit } };
      setSaved(known);
      if (!lookIsPlain(edit.look)) setLastLook(edit.look);
      if (then) go(then, known);
      else setHist((h) => (plain ? { list: [PLAIN_EDIT], at: 0 } : h));
      say(plain ? tr("Đã khôi phục ảnh gốc", "Original restored") : tr("Đã lưu ảnh", "Photo saved"));
    } catch (e) {
      say((e as Error).message || tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."), true);
    } finally {
      setBusy(false);
      working.current = false;
    }
  };

  const guard = useRef<() => boolean>(() => true);
  useEffect(() => {
    guard.current = () => {
      if (working.current) {
        say(tr("Đang lưu ảnh, đợi xong rồi đóng nhé.", "Still saving. Close when it is done."));
        return false;
      }
      return !dirty || confirm(tr("Ảnh này có chỗ chỉnh chưa lưu. Đóng và bỏ phần chưa lưu?", "This photo has unsaved edits. Close and discard them?"));
    };
  });
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  // Mở trình chỉnh thêm một mục lịch sử: nút Quay lại của điện thoại đóng trình chỉnh thay vì rời album
  useEffect(() => {
    if (!window.history.state?.photoEditor) window.history.pushState({ ...window.history.state, photoEditor: true }, "");
    const onPop = () => {
      if (guard.current()) close.current(changed.current);
      else window.history.pushState({ ...window.history.state, photoEditor: true }, "");
    };
    const onLeave = (e: BeforeUnloadEvent) => working.current && e.preventDefault();
    window.addEventListener("popstate", onPop);
    window.addEventListener("beforeunload", onLeave);
    const root = document.documentElement;
    const old = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("beforeunload", onLeave);
      root.style.overflow = old;
    };
  }, []);
  const quit = () => window.history.back();

  // Phím tắt (máy tính)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (many || (e.target as HTMLElement).closest("input[type=text]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        step(e.shiftKey ? 1 : -1);
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty) void save();
      }
      else if (e.key === "Escape") quit();
      else if (!mod && !(e.target as HTMLElement).closest("input, [data-crop]")) {
        if (e.key === "ArrowLeft" && index > 0) open(photos[index - 1].id);
        if (e.key === "ArrowRight" && index < photos.length - 1) open(photos[index + 1].id);
      }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // ---------- Cắt ----------
  const [ratioId, setRatioId] = useState("free");
  const ratioRow = RATIOS.find((r) => r[0] === ratioId)!;
  const ratio = ratioRow[1] === 0 ? W / H : ratioRow[1];
  const turn = (g: Geo) => {
    wanted.current = null;
    // Tỉ lệ khung xoay theo ảnh: bỏ khóa cho khỏi lệch
    if (ratioRow[1]) setRatioId("free");
    setGeo(g);
  };

  const live = () => (quick.current = true);
  const endDrag = () => (group.current = null);
  const straighten = (v: number) => {
    wanted.current ??= edit.geo;
    setGeo(fitCrop({ ...wanted.current, angle: v }, W, H), "angle");
  };

  const auto = () => {
    if (!eng) return;
    setLook(autoLook(eng.pixels()));
    if (tab === "crop" || tab === "heal" || tab === "more") setTab("light");
    say(tr("Đã cân sáng và màu. Kéo các thanh để chỉnh thêm.", "Light and color balanced. Fine-tune with the sliders."));
  };

  const nameLook = async () => {
    const name = prompt(tr("Đặt tên cho công thức màu này, vd Tông phóng sự", "Name this look, e.g. Documentary"))?.trim();
    if (!name) return;
    const r = await saveStudioLook(albumId, name, edit.look).catch(() => null);
    if (!r) return say(tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."), true);
    setLooks(r.looks);
    say(r.error ?? tr(`Đã lưu “${name}”. Lần sau chọn trong mục Tông màu.`, `Saved “${name}”. Find it under Looks.`), !!r.error);
  };
  const dropLook = async (l: SavedLook) => {
    if (!confirm(tr(`Xóa công thức “${l.name}”? Ảnh đã chỉnh bằng công thức này vẫn giữ nguyên.`, `Delete the look “${l.name}”? Photos already edited with it stay as they are.`))) return;
    const r = await deleteStudioLook(albumId, l.id).catch(() => null);
    if (r && !r.error) setLooks(r.looks);
  };
  const usingLook = (l: Look) => JSON.stringify({ ...PLAIN_LOOK, ...l }) === JSON.stringify({ ...PLAIN_LOOK, ...edit.look });

  const group2 = chosen.length > 1;
  const logoBaked = !photo.original && hasLogo;
  const next = photos[index + 1]?.id;

  const panel = (
    <div className="space-y-1 px-4 py-3 lg:px-5">
      {tab === "tone" && (
        <>
          <div className="pe-scroll -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            <ToneTile label={tr("Gốc", "None")} src={thumbs[""]} on={!edit.look.preset} onClick={() => setLook({ preset: null })} />
            {PRESETS.map((p) => (
              <ToneTile key={p.id} label={tr(p.vi, p.en)} src={thumbs[p.id]} on={edit.look.preset === p.id} onClick={() => setLook({ preset: p.id, strength: edit.look.preset ? edit.look.strength : 100 })} />
            ))}
          </div>
          {edit.look.preset && <Slider label={tr("Độ đậm tông", "Strength")} value={edit.look.strength} min={0} max={100} unit="%" reset={100} onSet={(v) => setLook({ strength: v }, "strength")} onLive={live} onEnd={endDrag} />}
          {(looks.length > 0 || lastLook) && (
            <div className="pt-1">
              <p className="mb-1.5 text-xs text-white/60">{tr("Công thức của Studio", "Your saved looks")}</p>
              <div className="flex flex-wrap gap-2">
                {lastLook && <Pill on={usingLook(lastLook)} onClick={() => setLook(lastLook)}>{tr("Như ảnh vừa lưu", "Same as last saved")}</Pill>}
                {looks.map((l) => (
                  <span key={l.id} className="flex">
                    <Pill on={usingLook(l.look)} onClick={() => setLook(l.look)} className="rounded-r-none">{l.name}</Pill>
                    <button type="button" aria-label={tr(`Xóa công thức ${l.name}`, `Delete look ${l.name}`)} onClick={() => void dropLook(l)} className="h-9 rounded-r-lg border-l border-black/30 bg-white/10 px-2.5 text-white/60 hover:text-white">
                      <Icon name="close" className="text-[10px]" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {SLIDERS[tab]?.map(([k, vi, en]) => (
        <Slider key={k} label={tr(vi, en)} value={edit.look[k]} min={ONE_WAY.includes(k) ? 0 : -100} max={100} onSet={(v) => setLook({ [k]: v }, k)} onLive={live} onEnd={endDrag} />
      ))}

      {cropping && (
        <>
          <div className="pe-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-wrap lg:px-0">
            {RATIOS.map(([rid, r, vi, en]) => (
              <Pill
                key={rid}
                on={ratioId === rid}
                onClick={() => {
                  setRatioId(rid);
                  wanted.current = null;
                  if (r !== null) setGeo(cropForRatio(edit.geo, W, H, r || W / H));
                }}
              >
                {tr(vi, en)}
              </Pill>
            ))}
          </div>
          <Slider label={tr("Nghiêng", "Straighten")} value={Number(edit.geo.angle.toFixed(1))} min={-20} max={20} step={0.1} unit="°" onSet={straighten} onLive={live} onEnd={endDrag} />
          <div className="flex flex-wrap gap-2 pt-1">
            <Pill onClick={() => turn(turnGeo(edit.geo, 1))}><Icon name="rotate" /> {tr("Xoay 90°", "Rotate 90°")}</Pill>
            <Pill onClick={() => turn(flipGeo(edit.geo))}><Icon name="mirror" /> {tr("Lật gương", "Mirror")}</Pill>
            <Pill onClick={() => (setRatioId("free"), turn(PLAIN_GEO))}>{tr("Bỏ cắt", "Reset")}</Pill>
          </div>
          {logoBaked && <Hint>{tr("Ảnh này không lưu bản gốc nên logo đã nằm sẵn trong ảnh, cắt có thể mất logo. Mục Thêm có nút đóng lại logo.", "This photo was uploaded without its original, so the logo is already in the picture and may be cut off. You can stamp it again under More.")}</Hint>}
        </>
      )}

      {tab === "heal" && (
        <>
          <p className="text-[13px] text-white/80">{tr("Chạm vào nốt mụn hoặc vết nhỏ để xóa, chạm lại vào vòng tròn để bỏ. Chụm hai ngón tay để phóng to.", "Tap a blemish or small mark to remove it, tap its circle to undo. Pinch or scroll to zoom in.")}</p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {BRUSH.map((_, i) => (
              <Pill key={i} on={brush === i} onClick={() => setBrush(i)}>{[tr("Nhỏ", "Small"), tr("Vừa", "Medium"), tr("Lớn", "Large")][i]}</Pill>
            ))}
            {edit.spots.length > 0 && <Pill onClick={() => change({ ...edit, spots: [] })}>{tr(`Bỏ cả ${edit.spots.length} vết`, `Clear all ${edit.spots.length}`)}</Pill>}
          </div>
        </>
      )}

      {tab === "more" && (
        <div className="space-y-2.5">
          {(edit.before || !photo.before) && (
            <Check on={edit.before} onChange={(v) => change({ ...edit, before: v })}>
              {tr("Cho khách kéo so sánh trước và sau khi chỉnh", "Let clients compare before and after")}
            </Check>
          )}
          {logoBaked && (
            <Check on={edit.logo} onChange={(v) => change({ ...edit, logo: v })}>
              {tr("Đóng lại logo lên ảnh đã chỉnh", "Stamp the logo again on the edited photo")}
            </Check>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {photos.length > 1 && <Pill onClick={() => setMany(true)}><Icon name="image" /> {tr("Dùng màu này cho nhiều ảnh", "Use this look on more photos")}</Pill>}
            <Pill disabled={lookIsPlain(edit.look)} onClick={() => void nameLook()}><Icon name="save" /> {tr("Lưu thành công thức", "Save as a look")}</Pill>
            <Pill disabled={editIsPlain(edit)} onClick={() => change({ ...PLAIN_EDIT })}><Icon name="undo" /> {tr("Về ảnh chưa chỉnh", "Back to the original")}</Pill>
          </div>
          <Hint>
            {photo.original
              ? tr("Ảnh lưu ra đúng cỡ bản gốc. Bản chưa chỉnh vẫn được giữ nên chiếm thêm dung lượng.", "Edits are saved at full size. The unedited file is kept too, so it uses extra storage.")
              : tr("Ảnh này không lưu bản gốc nên bản chỉnh có cạnh dài tối đa 1800px. Muốn giao file lớn, bật Lưu bản gốc khi tải ảnh lên.", "This photo was uploaded without its original, so the edit is at most 1800px wide. Turn on Keep original when uploading to deliver full-size files.")}
          </Hint>
        </div>
      )}
    </div>
  );

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("Chỉnh ảnh", "Edit photo")} className="br-theme fixed inset-0 z-[100] flex select-none flex-col !bg-[#0f0c0d] !text-white [-webkit-touch-callout:none]">
      <header className="flex h-14 shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)] [box-sizing:content-box]">
        <Tool label={tr("Đóng", "Close")} icon="close" onClick={quit} />
        <p className="hidden min-w-0 flex-1 truncate px-2 text-sm text-white/70 sm:block">
          {photo.fileName ?? tr("Ảnh", "Photo")} <span className="tabular-nums">· {index + 1}/{photos.length}</span>
        </p>
        <span className="flex-1 sm:hidden" />
        <Tool label={tr("Hoàn tác", "Undo")} icon="undo" disabled={hist.at === 0} onClick={() => step(-1)} />
        <Tool label={tr("Làm lại", "Redo")} icon="redo" disabled={hist.at === hist.list.length - 1} onClick={() => step(1)} />
        <button
          type="button"
          onPointerDown={() => setCompare(true)}
          onPointerUp={() => setCompare(false)}
          onPointerLeave={() => setCompare(false)}
          onPointerCancel={() => setCompare(false)}
          onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setCompare(true)}
          onKeyUp={() => setCompare(false)}
          onContextMenu={(e) => e.preventDefault()}
          className="h-10 touch-none rounded-lg px-2.5 text-[13px] font-semibold text-white/85 hover:bg-white/10"
        >
          {tr("Giữ xem gốc", "Hold for original")}
        </button>
        {group2 ? (
          <button type="button" disabled={busy || !eng} onClick={() => setMany(true)} className={SAVE}>
            {tr(`Lưu ${chosen.length} ảnh`, `Save ${chosen.length}`)}
          </button>
        ) : (
          <button type="button" disabled={busy || !dirty} onClick={() => void save()} className={SAVE}>
            {busy ? tr("Đang lưu…", "Saving…") : tr("Lưu", "Save")}
          </button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div
          ref={stage}
          className={`relative min-h-0 flex-1 touch-none overflow-hidden ${tab === "heal" ? "cursor-crosshair" : z.s > 1 ? "cursor-grab" : ""}`}
          onWheel={(e) => {
            if (cropping) return;
            const c = center();
            zoomTo(zoom.s * Math.exp(-e.deltaY * 0.002), e.clientX - c.x, e.clientY - c.y);
          }}
          onPointerDown={(e) => {
            if (cropping || (e.target as HTMLElement).closest("button")) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            gesture.current = touches.current.size === 1 ? { moved: 0, multi: false } : { ...gesture.current, multi: true };
          }}
          onPointerMove={(e) => {
            const old = touches.current.get(e.pointerId);
            if (!old) return;
            const now = { x: e.clientX, y: e.clientY };
            const other = [...touches.current].find(([k]) => k !== e.pointerId)?.[1];
            touches.current.set(e.pointerId, now);
            gesture.current.moved += Math.hypot(now.x - old.x, now.y - old.y);
            const c = center();
            if (other) {
              const mid = { x: (now.x + other.x) / 2 - c.x, y: (now.y + other.y) / 2 - c.y };
              zoomTo((zoom.s * Math.hypot(now.x - other.x, now.y - other.y)) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)), mid.x, mid.y, (now.x - old.x) / 2, (now.y - old.y) / 2);
            } else if (zoom.s > 1 && gesture.current.moved > 6) zoomTo(zoom.s, 0, 0, now.x - old.x, now.y - old.y);
          }}
          onPointerUp={(e) => {
            if (!touches.current.delete(e.pointerId)) return;
            if (tab === "heal" && !touches.current.size && !gesture.current.multi && gesture.current.moved < 8) heal(e.clientX, e.clientY);
          }}
          onPointerCancel={(e) => touches.current.delete(e.pointerId)}
          onDoubleClick={(e) => {
            if (cropping || tab === "heal") return;
            const c = center();
            zoomTo(zoom.s > 1 ? 1 : 2.5, e.clientX - c.x, e.clientY - c.y);
          }}
        >
          <div className="absolute left-1/2 top-1/2" style={{ width: dw, height: dh, transform: `translate(-50%, -50%) translate(${z.x}px, ${z.y}px) scale(${z.s})` }}>
            {/* Ảnh đang hiện trên album làm nền trong lúc chờ bản chưa chỉnh tải về */}
            {!eng && <img src={studioMediaUrl(photo.id, "thumb", saved[photo.id]?.v ?? photo.v)} alt="" className="absolute inset-0 size-full object-contain opacity-60" />}
            <canvas
              ref={canvas}
              role="img"
              aria-label={photo.fileName ?? tr("Ảnh đang chỉnh", "Photo being edited")}
              className={`absolute inset-0 size-full ${eng ? "" : "invisible"}`}
              style={cropping ? { transform: `rotate(${edit.geo.angle}deg)` } : undefined}
            />
            {eng && cropping && !compare && <CropFrame geo={edit.geo} W={W} H={H} scale={scale} ratio={ratio} onChange={(g) => ((wanted.current = null), setGeo(g, "crop"))} />}
            {eng &&
              tab === "heal" &&
              !compare &&
              edit.spots.map((s, i) => {
                const v = toView(s, edit.geo, eng.w, eng.h);
                const r = s.r * eng.unit * scale;
                return <span key={i} aria-hidden className="pointer-events-none absolute rounded-full border border-white/80 shadow-[0_0_0_1px_rgb(0_0_0/.35)]" style={{ left: v.x * dw - r, top: v.y * dh - r, width: r * 2, height: r * 2 }} />;
              })}
          </div>
          {!eng && !error && <p role="status" className="absolute inset-x-0 bottom-4 text-center text-sm text-white/70">{tr("Đang mở ảnh…", "Opening the photo…")}</p>}
          {error && (
            <div role="alert" className="absolute inset-x-4 bottom-4 text-center text-sm">
              <p>{error.text || tr("Chưa mở được ảnh này.", "Could not open this photo.")}</p>
              <button type="button" onClick={() => (setFailed(null), setRetry((n) => n + 1))} className="mt-2 h-10 rounded-lg bg-white/15 px-4 font-semibold hover:bg-white/25">{tr("Thử lại", "Try again")}</button>
            </div>
          )}
          {photos.length > 1 && !cropping && (
            <>
              <Side side="left" disabled={index === 0 || busy} label={tr("Ảnh trước", "Previous photo")} onClick={() => open(photos[index - 1].id)} />
              <Side side="right" disabled={index === photos.length - 1 || busy} label={tr("Ảnh sau", "Next photo")} onClick={() => open(photos[index + 1].id)} />
            </>
          )}
          {note && (
            <p key={note.n} role="status" className={`pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit max-w-[90%] rounded-lg px-4 py-2 text-center text-sm font-semibold ${note.bad ? "bg-red-700 text-white" : "bg-white text-stone-900"}`}>
              {note.text}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col bg-[#191416] pb-[env(safe-area-inset-bottom)] lg:w-[380px] lg:flex-col-reverse lg:justify-end lg:border-l lg:border-white/10 lg:pb-0">
          <div className="h-[188px] overflow-y-auto overscroll-contain lg:h-auto lg:min-h-0 lg:flex-1">
            {panel}
            {!group2 && next && dirty && (
              <div className="hidden px-5 pb-5 lg:block">
                <button type="button" disabled={busy} onClick={() => void save(next)} className="h-11 w-full rounded-lg bg-white/10 text-sm font-semibold hover:bg-white/20 disabled:opacity-40">
                  {tr("Lưu rồi sang ảnh sau", "Save and go to next")}
                </button>
              </div>
            )}
          </div>
          <nav aria-label={tr("Công cụ", "Tools")} className="pe-scroll flex shrink-0 overflow-x-auto border-t border-white/10 px-1 lg:grid lg:grid-cols-4 lg:border-b lg:border-t-0 lg:p-2">
            <TabButton icon="wand" label={tr("Tự động", "Auto")} disabled={!eng} onClick={auto} />
            {TABS.map((t) => (
              <TabButton key={t.id} icon={t.icon} label={tr(t.vi, t.en)} on={tab === t.id} onClick={() => setTab(t.id)} />
            ))}
          </nav>
        </div>
      </div>

      {many && (
        <ApplyMany
          photos={photos}
          versions={saved}
          sections={sections}
          current={id}
          start={group2 ? chosen : []}
          onRun={(photoId, autoEach) => send(photoId, photoId === id ? (editIsPlain(edit) ? null : { edit }) : { look: edit.look, auto: autoEach })}
          onDone={(done) => {
            const known = { ...saved };
            for (const d of done) {
              const p = photos.find((x) => x.id === d.id)!;
              // Ảnh tự cân sáng có số riêng do máy chủ tính: tải lại trang mới đọc được, tạm lấy công thức chung
              known[d.id] = { v: d.v, edit: d.id === id ? edit : { ...(saved[d.id]?.edit ?? readEdit(p.edit)), look: edit.look } };
            }
            setSaved(known);
            if (!lookIsPlain(edit.look)) setLastLook(edit.look);
          }}
          onBusy={(on) => (working.current = on)}
          onClose={(finished) => (finished && group2 ? quit() : setMany(false))}
        />
      )}
    </div>,
    document.body,
  );
}

type SliderProps = { label: string; value: number; min: number; max: number; step?: number; unit?: string; reset?: number; onSet: (v: number) => void; /** Đang kéo: vẽ bản nháp cho kịp tay */ onLive: () => void; onEnd: () => void };

function Slider({ label, value, min, max, step = 1, unit, reset = 0, onSet, onLive, onEnd }: SliderProps) {
  const tr = useTr();
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const zero = at(0);
  return (
    <div className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-2 text-[13px]">
      <span aria-hidden className="truncate text-white/80">{label}</span>
      <input
        type="range"
        aria-label={label}
        className="pe-range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--a": `${Math.min(zero, at(value))}%`, "--b": `${Math.max(zero, at(value))}%` } as React.CSSProperties}
        onChange={(e) => {
          onLive();
          onSet(Number(e.target.value));
        }}
        onPointerUp={onEnd}
      />
      <button
        type="button"
        onClick={() => {
          onEnd();
          onSet(reset);
        }}
        aria-label={tr(`${label}: về mặc định`, `Reset ${label}`)}
        title={tr("Bấm để về mặc định", "Tap to reset")}
        className="h-8 rounded text-right tabular-nums text-white/90 hover:text-white"
      >
        {value > 0 && min < 0 ? "+" : ""}
        {value}
        {unit}
      </button>
    </div>
  );
}

const SAVE = "ml-1 h-10 shrink-0 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:bg-white/10 disabled:text-white/50";

function Tool({ label, icon, disabled, onClick }: { label: string; icon: IconName; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-10 shrink-0 place-content-center rounded-lg text-lg hover:bg-white/10 disabled:opacity-30">
      <Icon name={icon} />
    </button>
  );
}

function Side({ side, label, disabled, onClick }: { side: "left" | "right"; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className={`absolute top-1/2 grid size-10 -translate-y-1/2 place-content-center rounded-full bg-black/45 text-lg hover:bg-black/70 disabled:hidden ${side === "left" ? "left-2" : "right-2"}`}>
      <Icon name={side === "left" ? "back" : "next"} />
    </button>
  );
}

function TabButton({ icon, label, on, disabled, onClick }: { icon: IconName; label: string; on?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={`flex min-w-[66px] shrink-0 flex-col items-center gap-1 rounded-lg px-1.5 py-2.5 text-xs disabled:opacity-40 lg:min-w-0 ${on ? "font-semibold text-white lg:bg-white/10" : "text-white/60 hover:text-white"}`}>
      <Icon name={icon} className="text-xl" />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function ToneTile({ label, src, on, onClick }: { label: string; src?: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="w-[72px] shrink-0 text-center text-xs lg:w-auto">
      <span className={`block aspect-square overflow-hidden rounded-lg bg-white/10 ${on ? "ring-2 ring-white ring-offset-2 ring-offset-[#191416]" : ""}`}>{src && <img src={src} alt="" className="size-full object-cover" />}</span>
      <span className={`mt-1.5 block truncate ${on ? "font-semibold text-white" : "text-white/70"}`}>{label}</span>
    </button>
  );
}

function Pill({ on, disabled, onClick, className = "", children }: { on?: boolean; disabled?: boolean; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={`h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold disabled:opacity-40 ${on ? "bg-white text-stone-900" : "bg-white/10 text-white hover:bg-white/20"} ${className}`}>
      {children}
    </button>
  );
}

function Check({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-white/90">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-rose-600" />
      <span>{children}</span>
    </label>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="pt-1 text-xs leading-relaxed text-white/60">{children}</p>;
