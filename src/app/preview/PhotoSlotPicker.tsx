"use client";

import { useEffect, useRef, useState } from "react";
import { FIXED_PHOTO_SLOTS, type FixedPhotoSlot } from "@/lib/section-photos";
import { useTr } from "@/components/useSiteLang";

/** Tin nhắn khung xem trước gửi cho form (LivePreview nghe): mở ô đổi ảnh `slot` */
export const PHOTO_SLOT_MESSAGE = "amo:photo-slot";
/** Khung xem trước báo cho form: các ô ảnh đang hiện trên thiệp, theo thứ tự từ trên xuống (số 1, 2, 3…) */
export const PHOTO_SLOTS_MESSAGE = "amo:photo-slots";
/** Form báo cho khung xem trước: cuộn tới và làm nổi ảnh của ô `slot` */
export const HIGHLIGHT_SLOT_MESSAGE = "amo:highlight-slot";

const SLOT_RE = /[#&]slot=([a-zA-Z0-9:]+)/;

/** Tên ô của một phần tử: data-photo-slot (Photo / SmartPhoto), nút album, hoặc <img> / ảnh nền CSS có `slot=` trong URL */
function slotOf(el: Element): string | null {
  const attr = el.getAttribute("data-photo-slot") ?? el.getAttribute("data-photo-slot-button");
  if (attr) return attr;
  const raw = el instanceof HTMLImageElement ? el.getAttribute("src") : el.getAttribute("style");
  return (raw && SLOT_RE.exec(raw)?.[1]) || null;
}

/**
 * Tìm ảnh có tên ô dưới điểm bấm. Duyệt cả chồng phần tử nên bấm vào chữ nằm trên ảnh vẫn trúng ảnh.
 */
function slotAt(x: number, y: number): { slot: string; el: Element } | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest("[data-photo-slot-button]")) return null;
    const tagged = el.closest("[data-photo-slot]");
    if (tagged) return { slot: tagged.getAttribute("data-photo-slot")!, el: tagged };
    const raw = el instanceof HTMLImageElement ? el.getAttribute("src") : getComputedStyle(el).backgroundImage;
    const m = raw ? SLOT_RE.exec(raw) : null;
    if (m) return { slot: m[1], el };
  }
  return null;
}

/**
 * Mọi ô ảnh có trên thiệp theo thứ tự trong trang; mỗi ô lấy phần tử lớn nhất (ảnh bìa có thể có cả bản mờ làm nền).
 * Ô có trong trang nhưng đang ẩn (thân "deck" chỉ hiện một tấm) vẫn tính vào thứ tự.
 */
function findSlots(): Map<string, Element> {
  const found = new Map<string, { el: Element; area: number }>();
  for (const el of document.querySelectorAll("[data-photo-slot], [data-photo-slot-button], img, [style*='slot=']")) {
    const slot = slotOf(el);
    if (!slot) continue;
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    // Map giữ vị trí của lần gặp đầu tiên (thứ tự trong trang), chỉ thay phần tử nếu phần tử sau lớn hơn
    const prev = found.get(slot);
    if (!prev || area > prev.area) found.set(slot, { el, area });
  }
  return new Map([...found].map(([k, v]) => [k, v.el]));
}

const post = (data: object) => window.parent.postMessage(data, window.location.origin);

type Mark = { slot: string; n: number; top: number; left: number; width: number; height: number };

/**
 * Chỉ chạy trong iframe xem trước của form tạo/sửa thiệp:
 * - gắn số 1, 2, 3… lên mọi ảnh của thiệp theo thứ tự từ trên xuống, và báo thứ tự đó cho form (ô ảnh bên form hiện cùng số);
 * - form rê chuột lên một ô ảnh: cuộn tới và viền sáng đúng ảnh đó (không có thì form ghi "mẫu này không dùng ô này");
 * - bấm vào ảnh bất kỳ là mở đúng ô đổi ảnh bên form; rê chuột lên ảnh thì hiện viền, số và tên ô.
 */
export function PhotoSlotPicker() {
  const tr = useTr();
  const [hover, setHover] = useState<{ slot: string; rect: DOMRect } | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [lit, setLit] = useState<string | null>(null);
  const [slotOrder, setSlotOrder] = useState<string[]>([]);
  const order = useRef<string[]>([]);

  useEffect(() => {
    if (window.parent === window) return;
    let frame = 0;
    let litTimer: ReturnType<typeof setTimeout> | undefined;

    const measure = () => {
      const slots = findSlots();
      const keys = [...slots.keys()];
      if (keys.join("|") !== order.current.join("|")) {
        order.current = keys;
        setSlotOrder(keys);
        post({ type: PHOTO_SLOTS_MESSAGE, slots: keys });
      }
      const vh = window.innerHeight;
      const next: Mark[] = [];
      keys.forEach((slot, i) => {
        const r = slots.get(slot)!.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > vh) return;
        next.push({ slot, n: i + 1, top: r.top, left: r.left, width: r.width, height: r.height });
      });
      setMarks(next);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    const onClick = (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.("[data-photo-slot-button]");
      if (button) {
        e.preventDefault();
        e.stopPropagation();
        post({ type: PHOTO_SLOT_MESSAGE, slot: button.getAttribute("data-photo-slot-button") });
        return;
      }
      const hit = slotAt(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      post({ type: PHOTO_SLOT_MESSAGE, slot: hit.slot });
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const hit = slotAt(e.clientX, e.clientY);
      setHover(hit ? { slot: hit.slot, rect: hit.el.getBoundingClientRect() } : null);
    };
    const onScroll = () => {
      setHover(null);
      schedule();
    };
    const clear = () => setHover(null);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== HIGHLIGHT_SLOT_MESSAGE) return;
      const slot = typeof e.data.slot === "string" ? e.data.slot : null;
      clearTimeout(litTimer);
      setLit(slot);
      if (!slot) return;
      const el = findSlots().get(slot);
      // Thân "deck" (xem từng tấm): báo nó lật tới tấm chứa ảnh, rồi cuộn tới ảnh
      const section = el?.closest("[id^='inv-']")?.id;
      if (section) window.dispatchEvent(new CustomEvent("invitation:section", { detail: section }));
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      litTimer = setTimeout(() => setLit(null), 2600);
    };

    measure();
    // Ảnh hiện dần khi cuộn tới (reveal) và tải chậm: đo lại thưa thớt để số luôn nằm đúng chỗ
    const tick = setInterval(schedule, 900);
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("message", onMessage);
    document.documentElement.addEventListener("pointerleave", clear);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(tick);
      clearTimeout(litTimer);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("message", onMessage);
      document.documentElement.removeEventListener("pointerleave", clear);
    };
  }, []);

  const nameOf = (slot: string) => {
    const fixed = FIXED_PHOTO_SLOTS[slot as FixedPhotoSlot];
    if (fixed) return tr(fixed.vi, fixed.en);
    if (slot.startsWith("event:")) return tr("Ảnh lễ", "Ceremony photo");
    if (slot === "album") return tr("Album", "Album");
    return "";
  };
  const numOf = (slot: string) => slotOrder.indexOf(slot) + 1;
  const litMark = lit ? marks.find((m) => m.slot === lit) : undefined;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[9999] font-sans">
      {/* Số trên từng ảnh: khớp số ở ô ảnh bên form */}
      {marks.map((m) => (
        <span
          key={m.slot}
          className={`absolute grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] font-bold shadow ring-2 ring-white ${m.slot === lit ? "bg-white text-rose-600" : "bg-rose-600 text-white"}`}
          style={{ top: Math.max(4, m.top + 6), left: Math.max(4, m.left + 6) }}
        >
          {m.n}
        </span>
      ))}

      {/* Ô đang chỉ từ form: viền sáng + tên */}
      {litMark && (
        <div className="absolute rounded-md outline outline-4 -outline-offset-4 outline-rose-500" style={{ top: litMark.top, left: litMark.left, width: litMark.width, height: litMark.height, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.35)" }}>
          <span className="absolute bottom-2 left-1/2 max-w-[calc(100%-1rem)] -translate-x-1/2 truncate rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white shadow">
            {litMark.n} · {nameOf(litMark.slot)}
          </span>
        </div>
      )}

      {/* Rê chuột lên ảnh */}
      {hover && hover.slot !== lit && (
        <div className="absolute rounded-md outline outline-[3px] -outline-offset-[3px] outline-rose-500" style={{ top: hover.rect.top, left: hover.rect.left, width: hover.rect.width, height: hover.rect.height }}>
          <span className="absolute left-9 top-1.5 max-w-[calc(100%-3rem)] truncate rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow">
            {tr("Bấm để đổi", "Click to change")}
            {nameOf(hover.slot) ? ` · ${numOf(hover.slot) ? `${numOf(hover.slot)} ` : ""}${nameOf(hover.slot)}` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
