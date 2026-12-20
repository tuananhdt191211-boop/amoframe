"use client";

import { useEffect, useState } from "react";
import { FIXED_PHOTO_SLOTS, type FixedPhotoSlot } from "@/lib/section-photos";
import { useTr } from "@/components/useSiteLang";

/** Tin nhắn khung xem trước gửi cho form (LivePreview nghe): mở ô đổi ảnh `slot` */
export const PHOTO_SLOT_MESSAGE = "amo:photo-slot";

const SLOT_RE = /[#&]slot=([a-zA-Z0-9:]+)/;

/**
 * Tìm ảnh có tên ô dưới điểm bấm: phần tử mang data-photo-slot (Photo / SmartPhoto), hoặc <img> / ảnh nền CSS
 * có `slot=` trong URL (các bố cục tự vẽ ảnh). Duyệt cả chồng phần tử nên bấm vào chữ nằm trên ảnh vẫn trúng ảnh.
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

function send(slot: string) {
  window.parent.postMessage({ type: PHOTO_SLOT_MESSAGE, slot }, window.location.origin);
}

/**
 * Chỉ chạy trong iframe xem trước của form tạo/sửa thiệp: bấm vào ảnh bất kỳ trên thiệp là mở đúng ô đổi ảnh
 * của ảnh đó bên form. Rê chuột lên ảnh thì hiện viền và tên ô.
 */
export function PhotoSlotPicker() {
  const tr = useTr();
  const [hover, setHover] = useState<{ slot: string; rect: DOMRect } | null>(null);

  useEffect(() => {
    if (window.parent === window) return;
    const onClick = (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.("[data-photo-slot-button]");
      if (button) {
        e.preventDefault();
        e.stopPropagation();
        send(button.getAttribute("data-photo-slot-button")!);
        return;
      }
      const hit = slotAt(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      send(hit.slot);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const hit = slotAt(e.clientX, e.clientY);
      setHover(hit ? { slot: hit.slot, rect: hit.el.getBoundingClientRect() } : null);
    };
    const clear = () => setHover(null);
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", clear, { passive: true });
    document.documentElement.addEventListener("pointerleave", clear);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", clear);
      document.documentElement.removeEventListener("pointerleave", clear);
    };
  }, []);

  if (!hover) return null;
  const fixed = FIXED_PHOTO_SLOTS[hover.slot as FixedPhotoSlot];
  const name = fixed ? tr(fixed.vi, fixed.en) : hover.slot.startsWith("event:") ? tr("Ảnh lễ", "Ceremony photo") : "";
  const { top, left, width, height } = hover.rect;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[9999] rounded-md outline outline-[3px] -outline-offset-[3px] outline-rose-500"
      style={{ top, left, width, height }}
    >
      <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-rose-600 px-2.5 py-1 font-sans text-[11px] font-semibold text-white shadow">
        {tr("Bấm để đổi ảnh", "Click to change")}
        {name ? ` · ${name}` : ""}
      </span>
    </div>
  );
}
