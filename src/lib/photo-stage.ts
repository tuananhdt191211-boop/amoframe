/**
 * Khung xem ảnh toàn màn hình viết bằng DOM thuần, dùng chung cho Lightbox album Studio trên web
 * (`MasonryGallery`) và bản web của app Amoframe Studio (`mobile/src/app/album/view.tsx`).
 * Không phụ thuộc React: lúc vuốt chỉ đổi transform, không vẽ lại giao diện nên mượt cả với album vài trăm ảnh.
 *
 * - Vuốt ngang chuyển ảnh (ảnh đi theo ngón tay), kéo xuống để đóng.
 * - Chụm hai ngón, chạm / bấm đúp, lăn chuột để phóng to; đang phóng thì kéo để xem các góc.
 * - Bản nhỏ hiện ngay, bản lớn tải xong mới đè lên; ảnh hai bên được tải sẵn; tải lỗi thì tự thử lại.
 */
export type StagePhoto = { id: string; width: number; height: number; thumb: string; full: string; alt?: string; /** Làm mờ (ảnh đang ẩn khỏi khách) */ dim?: boolean };

export type StageOptions = {
  photos: StagePhoto[];
  index: number;
  /** Chỗ chừa quanh ảnh (px) khi chưa phóng to */
  padding?: number;
  /** Chữ trên nút khi ảnh tải lỗi sau nhiều lần thử */
  retryLabel: string;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** Chạm / bấm một lần. `outside`: ngoài khung ảnh; `mouse`: bằng chuột */
  onTap?: (e: { outside: boolean; mouse: boolean }) => void;
};

export type Stage = {
  go: (index: number) => void;
  index: () => number;
  /** Danh sách đổi (ẩn, xóa ảnh): giữ nguyên ảnh đang xem nếu còn */
  setPhotos: (photos: StagePhoto[]) => void;
  destroy: () => void;
};

/** Khoảng đen giữa hai ảnh khi vuốt */
const GAP = 24;
const MOVE_MS = 280;
const EASE = "cubic-bezier(.2,.8,.2,1)";
const RETRY_MS = [600, 2000, 5000];
const DOUBLE_MS = 280;

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** Kéo quá mép thì nặng tay dần */
const rubber = (v: number, min: number, max: number) => (v < min ? min + (v - min) * 0.35 : v > max ? max + (v - max) * 0.35 : v);

/** Cỡ ảnh vừa khít khung */
export function fitSize(width: number, height: number, boxW: number, boxH: number) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const k = Math.min(Math.max(1, boxW) / w, Math.max(1, boxH) / h);
  return { w: w * k, h: h * k };
}

/** Thả tay thì sang ảnh nào: kéo quá 1/4 khung hoặc vuốt nhanh (px/ms) theo đúng chiều kéo */
export function swipeTarget(index: number, count: number, dx: number, velocity: number, width: number) {
  const fast = Math.abs(velocity) > 0.35 && Math.abs(dx) > 12 && Math.sign(velocity) === Math.sign(dx);
  // Kéo xa rồi quẹt ngược lại nghĩa là đổi ý
  const back = Math.abs(velocity) > 0.35 && Math.sign(velocity) !== Math.sign(dx);
  if (!fast && (back || Math.abs(dx) < width / 4)) return index;
  return clamp(index + (dx < 0 ? 1 : -1), 0, count - 1);
}

type Slide = { el: HTMLDivElement; pic: HTMLDivElement; thumb: HTMLImageElement; full: HTMLImageElement; photo: StagePhoto; w: number; h: number; tries: number; loading: boolean; ready: boolean; timer?: ReturnType<typeof setTimeout>; retry?: HTMLButtonElement };

export function mountPhotoStage(root: HTMLElement, options: StageOptions): Stage {
  let photos = options.photos;
  let index = clamp(options.index, 0, Math.max(0, photos.length - 1));
  let W = 0;
  let H = 0;
  const pad = options.padding ?? 0;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const slides = new Map<string, Slide>();
  const ms = () => (still.matches ? 0 : MOVE_MS);

  // Thu phóng của ảnh đang xem
  let scale = 1;
  let px = 0;
  let py = 0;

  const track = document.createElement("div");
  track.style.cssText = "position:absolute;inset:0;will-change:transform";
  Object.assign(root.style, { overflow: "hidden", touchAction: "none", userSelect: "none", webkitUserSelect: "none" });
  root.append(track);

  const step = () => W + GAP;
  const place = (dx: number, animate: boolean) => {
    track.style.transition = animate && ms() ? `transform ${ms()}ms ${EASE}` : "none";
    track.style.transform = `translate3d(${-index * step() + dx}px,0,0)`;
  };
  const current = () => slides.get(photos[index]?.id ?? "");
  const zoom = (animate: boolean, dy = 0) => {
    const s = current();
    if (!s) return;
    s.pic.style.transition = animate && ms() ? `transform ${ms()}ms ${EASE}` : "none";
    s.pic.style.transform = `translate3d(${px}px,${py + dy}px,0) scale(${scale})`;
    root.style.cursor = scale > 1 ? "grab" : "";
  };
  const resetZoom = (animate = false) => {
    if (scale === 1 && px === 0 && py === 0) return;
    scale = 1;
    px = py = 0;
    zoom(animate);
  };

  const layout = (s: Slide, i: number) => {
    const { w, h } = fitSize(s.photo.width, s.photo.height, W - pad * 2, H - pad * 2);
    s.w = w;
    s.h = h;
    s.el.style.transform = `translate3d(${i * step()}px,0,0)`;
    Object.assign(s.pic.style, { width: `${w}px`, height: `${h}px`, left: `${(W - w) / 2}px`, top: `${(H - h) / 2}px` });
  };

  const load = (s: Slide, urgent: boolean) => {
    if (s.ready || s.loading || s.retry) return;
    s.loading = true;
    s.full.fetchPriority = urgent ? "high" : "low";
    s.full.src = s.photo.full;
  };

  const make = (photo: StagePhoto): Slide => {
    const el = document.createElement("div");
    el.style.cssText = "position:absolute;inset:0";
    const pic = document.createElement("div");
    pic.style.cssText = `position:absolute;background:rgba(255,255,255,.07);transform-origin:50% 50%;opacity:${photo.dim ? 0.45 : 1}`;
    const img = () => {
      const im = document.createElement("img");
      im.draggable = false;
      im.decoding = "async";
      im.style.cssText = "position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:contain;-webkit-touch-callout:none;pointer-events:none";
      return im;
    };
    const thumb = img();
    const full = img();
    thumb.alt = "";
    thumb.src = photo.thumb;
    thumb.onerror = () => (thumb.style.visibility = "hidden");
    full.alt = photo.alt ?? "";
    full.style.opacity = "0";
    full.style.transition = "opacity 160ms";
    pic.append(thumb, full);
    el.append(pic);
    const s: Slide = { el, pic, thumb, full, photo, w: 0, h: 0, tries: 0, loading: false, ready: false };
    full.onload = () => {
      const show = () => {
        s.ready = true;
        s.loading = false;
        full.style.opacity = "1";
        // Ảnh nền trong suốt (tranh): bỏ bản nhỏ để viền không bị nhòe
        s.timer = setTimeout(() => (thumb.style.visibility = "hidden"), 200);
        neighbours();
      };
      full.decode().then(show, show);
    };
    full.onerror = () => {
      full.removeAttribute("src");
      const wait = RETRY_MS[s.tries++];
      if (wait) {
        s.timer = setTimeout(() => {
          s.loading = false;
          load(s, true);
        }, wait);
        return;
      }
      s.loading = false;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = options.retryLabel;
      b.style.cssText =
        "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 18px;border:0;border-radius:999px;background:rgba(0,0,0,.65);color:#fff;font:600 14px/1.3 inherit;white-space:nowrap;cursor:pointer";
      b.onpointerdown = (e) => e.stopPropagation();
      b.onclick = () => {
        b.remove();
        s.retry = undefined;
        s.tries = 0;
        load(s, true);
      };
      s.retry = b;
      el.append(b);
    };
    return s;
  };

  const drop = (id: string, s: Slide) => {
    clearTimeout(s.timer);
    s.full.onload = s.full.onerror = null;
    // Bỏ src để trình duyệt ngừng tải ảnh đã lướt qua
    if (!s.ready) s.full.removeAttribute("src");
    s.el.remove();
    slides.delete(id);
  };

  /** Ảnh đang xem tải trước, xong mới tới ảnh hai bên */
  const neighbours = () => {
    if (!current()?.ready) return;
    for (const d of [1, -1, 2]) {
      const s = slides.get(photos[index + d]?.id ?? "");
      if (s) load(s, false);
    }
  };

  const render = () => {
    const keep = new Set<string>();
    for (let i = Math.max(0, index - 2); i <= Math.min(photos.length - 1, index + 2); i++) {
      const p = photos[i];
      keep.add(p.id);
      let s = slides.get(p.id);
      if (!s) {
        s = make(p);
        slides.set(p.id, s);
        track.append(s.el);
      }
      s.photo = p;
      s.pic.style.opacity = p.dim ? "0.45" : "1";
      s.el.setAttribute("aria-hidden", String(i !== index));
      layout(s, i);
    }
    for (const [id, s] of [...slides]) if (!keep.has(id)) drop(id, s);
    const cur = current();
    if (cur) load(cur, true);
    neighbours();
  };

  const go = (to: number, animate = true) => {
    const next = clamp(to, 0, photos.length - 1);
    if (next !== index) {
      const near = Math.abs(next - index) === 1;
      resetZoom();
      index = next;
      place(0, animate && near);
      render();
      options.onIndex(index);
    } else place(0, animate);
  };

  const bounds = () => {
    const s = current();
    return { x: Math.max(0, ((s?.w ?? 0) * scale - W) / 2), y: Math.max(0, ((s?.h ?? 0) * scale - H) / 2) };
  };
  /** Phóng ít nhất 3 lần, hoặc tới đúng cỡ thật của bản xem */
  const maxScale = () => Math.max(3, (current()?.photo.width ?? 0) / Math.max(1, current()?.w ?? 1));
  /** Đổi tỉ lệ mà điểm (x, y) dưới ngón tay đứng yên; tọa độ tính từ giữa khung */
  const scaleAt = (to: number, x: number, y: number) => {
    px = x - ((x - px) * to) / scale;
    py = y - ((y - py) * to) / scale;
    scale = to;
  };
  const settle = () => {
    scale = clamp(scale, 1, maxScale());
    const b = bounds();
    px = scale === 1 ? 0 : clamp(px, -b.x, b.x);
    py = scale === 1 ? 0 : clamp(py, -b.y, b.y);
    zoom(true);
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = root.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };

  /* ───── Cử chỉ ───── */
  type P = { x: number; y: number };
  const fingers = new Map<number, P>();
  let mode: "" | "wait" | "swipe" | "close" | "pan" | "pinch" = "";
  let from: P = { x: 0, y: 0 };
  /** Vị trí lúc bắt đầu kéo: dx của dải ảnh, hoặc px / py khi đang phóng */
  let base = { dx: 0, px: 0, py: 0 };
  let pinch = { dist: 1, scale: 1 };
  let trail: { x: number; y: number; t: number }[] = [];
  let downAt = 0;
  let moved = false;
  let lastTap: (P & { t: number }) | null = null;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;

  const mid = () => {
    const [a, b] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const begin = (p: P) => {
    from = p;
    base = { ...base, px, py };
    mode = scale > 1 ? "pan" : "wait";
  };

  const down = (e: PointerEvent) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || fingers.size >= 2) return;
    const p = local(e);
    fingers.set(e.pointerId, p);
    try {
      root.setPointerCapture(e.pointerId);
    } catch {
      // Ngón tay đã nhấc lên trước khi kịp giữ
    }
    if (fingers.size === 1) {
      // Đang trượt mà chạm lại: dừng đúng chỗ đang thấy để vuốt nhanh liên tiếp không bị giật
      const m = new DOMMatrixReadOnly(getComputedStyle(track).transform);
      base.dx = m.m41 + index * step();
      if (Math.abs(base.dx) > 1) place(base.dx, false);
      else base.dx = 0;
      downAt = e.timeStamp;
      moved = Math.abs(base.dx) > 1;
      trail = [{ ...p, t: e.timeStamp }];
      begin(p);
      if (base.dx) mode = "swipe";
    } else {
      moved = true;
      if (mode === "swipe" || mode === "close") {
        place(0, true);
        root.style.setProperty("--stage-fade", "1");
      }
      const m = mid();
      pinch = { dist: m.dist, scale };
      from = m;
      mode = "pinch";
    }
  };

  const move = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId)) return;
    const p = local(e);
    fingers.set(e.pointerId, p);
    if (mode === "pinch") {
      const m = mid();
      px += m.x - from.x;
      py += m.y - from.y;
      from = m;
      scaleAt(Math.max(0.6, Math.min(maxScale() * 1.3, (pinch.scale * m.dist) / pinch.dist)), m.x, m.y);
      zoom(false);
      return;
    }
    trail.push({ ...p, t: e.timeStamp });
    if (trail.length > 6) trail.shift();
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    if (Math.hypot(dx, dy) > 8) moved = true;
    if (mode === "wait" && moved) {
      if (Math.abs(dx) >= Math.abs(dy)) mode = "swipe";
      else if (dy > 0 && e.pointerType !== "mouse") mode = "close";
      else return;
      from = p;
      return;
    }
    if (mode === "swipe") {
      const total = base.dx + dx;
      const edge = (index === 0 && total > 0) || (index === photos.length - 1 && total < 0);
      place(edge ? total * 0.35 : total, false);
    } else if (mode === "close") {
      const y = Math.max(0, dy);
      zoom(false, y);
      root.style.setProperty("--stage-fade", String(clamp(1 - y / (H * 0.7), 0.2, 1)));
    } else if (mode === "pan" && moved) {
      const b = bounds();
      px = rubber(base.px + dx, -b.x, b.x);
      py = rubber(base.py + dy, -b.y, b.y);
      zoom(false);
    }
  };

  const tap = (p: P, e: PointerEvent) => {
    const s = current();
    const outside = !s || Math.abs(p.x - px) > (s.w * scale) / 2 || Math.abs(p.y - py) > (s.h * scale) / 2;
    const mouse = e.pointerType === "mouse";
    if (lastTap && e.timeStamp - lastTap.t < DOUBLE_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40) {
      clearTimeout(tapTimer);
      lastTap = null;
      if (scale > 1) resetZoom(true);
      else {
        scaleAt(Math.min(2.5, maxScale()), p.x, p.y);
        settle();
      }
      return;
    }
    lastTap = { ...p, t: e.timeStamp };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => options.onTap?.({ outside, mouse }), DOUBLE_MS);
  };

  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    const cancelled = e.type === "pointercancel";
    if (mode === "pinch") {
      if (fingers.size === 1) {
        // Nhấc một ngón: ngón còn lại kéo tiếp từ chỗ đang đứng
        const [rest] = fingers.values();
        base.dx = 0;
        begin(rest);
        if (scale <= 1) mode = "";
        return;
      }
      settle();
      mode = "";
      return;
    }
    if (fingers.size) return;
    const p = local(e);
    const first = trail.find((t) => e.timeStamp - t.t < 120) ?? trail[0];
    const dt = Math.max(1, e.timeStamp - first.t);
    const vx = (p.x - first.x) / dt;
    const vy = (p.y - first.y) / dt;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const was = mode;
    mode = "";
    // Tính theo quãng tay vừa kéo (không cộng phần dải ảnh còn đang trượt): quẹt liên tiếp thật nhanh vẫn được mỗi lần một ảnh
    if (was === "swipe") go(cancelled ? index : swipeTarget(index, photos.length, dx, vx, W));
    else if (was === "close") {
      if (!cancelled && (dy > H * 0.18 || (vy > 0.5 && dy > 20))) return options.onClose();
      root.style.setProperty("--stage-fade", "1");
      zoom(true);
    } else if (was === "pan" && moved) {
      // Đang phóng mà kéo hẳn quá mép: sang ảnh bên cạnh
      const over = base.px + dx - clamp(base.px + dx, -bounds().x, bounds().x);
      if (!cancelled && Math.abs(over) > W * 0.3) {
        const to = clamp(index + (over < 0 ? 1 : -1), 0, photos.length - 1);
        if (to !== index) return go(to);
      }
      px = base.px + dx + vx * 120;
      py = base.py + dy + vy * 120;
      settle();
    } else if (!cancelled && !moved && e.timeStamp - downAt < 500) tap(p, e);
  };

  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (fingers.size) return;
    const p = local(e);
    // Chụm trên trackpad gửi wheel kèm ctrlKey với bước nhỏ
    const unit = e.deltaMode === 1 ? 30 : 1;
    scaleAt(clamp(scale * Math.exp(-clamp(e.deltaY * unit, -120, 120) * (e.ctrlKey ? 0.01 : 0.002)), 1, maxScale()), p.x, p.y);
    const b = bounds();
    px = clamp(px, -b.x, b.x);
    py = clamp(py, -b.y, b.y);
    zoom(false);
  };
  const stop = (e: Event) => e.preventDefault();

  const resize = () => {
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w;
    H = h;
    resetZoom();
    place(0, false);
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  root.addEventListener("pointerdown", down);
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  root.addEventListener("wheel", wheel, { passive: false });
  root.addEventListener("contextmenu", stop);
  // Safari: chặn phóng cả trang khi chụm
  root.addEventListener("gesturestart", stop);

  return {
    go,
    index: () => index,
    setPhotos(next) {
      if (next === photos || !next.length) return;
      const id = photos[index]?.id;
      const at = next.findIndex((p) => p.id === id);
      photos = next;
      if (at < 0) resetZoom();
      index = at >= 0 ? at : clamp(index, 0, next.length - 1);
      place(0, false);
      render();
      options.onIndex(index);
    },
    destroy() {
      ro.disconnect();
      clearTimeout(tapTimer);
      for (const [id, s] of [...slides]) drop(id, s);
      for (const t of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const) root.removeEventListener(t, t === "pointerdown" ? down : t === "pointermove" ? move : up);
      root.removeEventListener("wheel", wheel);
      root.removeEventListener("contextmenu", stop);
      root.removeEventListener("gesturestart", stop);
      track.remove();
    },
  };
}
