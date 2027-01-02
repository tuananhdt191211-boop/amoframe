"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { HIGHLIGHT_SLOT_MESSAGE, PHOTO_SLOTS_MESSAGE, PHOTO_SLOT_MESSAGE } from "@/app/preview/PhotoSlotPicker";

/** Form muốn chỉ một ô ảnh trên thiệp: `n` đổi mỗi lần để chỉ lại cùng ô; `open` = mở lớp xem trước trên điện thoại */
export type SlotFocus = { slot: string | null; n: number; open?: boolean };

/** Đang xem thử màn mở: `n` đổi mỗi lần để phát lại từ đầu; `open` = mở lớp xem trước trên điện thoại */
export type OpeningPlay = { n: number; open?: boolean };

/**
 * Khung điện thoại hiện thiệp thật (iframe /preview) cạnh form.
 * - Mỗi lần nội dung đổi, `src` mới được nạp; giữ nguyên vị trí cuộn của lần trước.
 * - Đổi bước trong form thì cuộn tới mục tương ứng (`section` = id "inv-*", "top" = đầu thiệp).
 * Màn hình nhỏ: ẩn, mở bằng nút "Xem trước" thành lớp phủ toàn màn hình.
 * - Bấm vào ảnh trong thiệp (PhotoSlotPicker trong iframe gửi tin) thì gọi `onPickPhoto(slot)` để form mở đúng ô đổi ảnh.
 * - `opening` khác null: thiệp nạp lại kèm màn mở để chủ thiệp chạm thử.
 * - Iframe báo thứ tự các ô ảnh đang hiện (`onSlots`, để form đánh cùng số); `focus` cuộn tới và làm nổi một ô trên thiệp.
 */
export function LivePreview({
  src: base,
  opening,
  onPlayOpening,
  section,
  onPickPhoto,
  onSlots,
  focus,
}: {
  src: string | null;
  opening?: OpeningPlay | null;
  onPlayOpening?: (on: boolean) => void;
  section: string;
  onPickPhoto?: (slot: string) => void;
  onSlots?: (slots: string[]) => void;
  focus?: SlotFocus | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const tr = useTr();
  const scrollY = useRef(0);
  const shownSection = useRef<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const src = base && opening ? `${base}&mo=${opening.n}` : base;
  const loading = src !== null && src !== loadedSrc;

  const scrollToSection = (smooth: boolean) => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    shownSection.current = section;
    const behavior = smooth ? "smooth" : "instant";
    // Thiệp xem từng tấm (thân "deck") không cuộn: báo cho nó lật tới tấm chứa mục này
    win.dispatchEvent(new CustomEvent("invitation:section", { detail: section }));
    if (section === "top") return win.scrollTo({ top: 0, behavior });
    win.document.getElementById(section)?.scrollIntoView({ behavior, block: "start" });
  };

  useEffect(() => {
    if (!onPickPhoto && !onSlots) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === PHOTO_SLOT_MESSAGE && typeof e.data.slot === "string" && onPickPhoto) {
        setOpen(false);
        onPickPhoto(e.data.slot);
      } else if (e.data?.type === PHOTO_SLOTS_MESSAGE && Array.isArray(e.data.slots)) {
        onSlots?.(e.data.slots.filter((x: unknown): x is string => typeof x === "string"));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onPickPhoto, onSlots]);

  // Điện thoại: form yêu cầu xem vị trí ảnh thì mở lớp xem trước (chỉnh state ngay khi render, không qua effect)
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus?.open && focus.slot) setOpen(true);
  }
  const [seenOpening, setSeenOpening] = useState(opening);
  if (opening !== seenOpening) {
    setSeenOpening(opening);
    if (opening?.open) setOpen(true);
  }
  // Form chỉ một ô ảnh: báo iframe cuộn tới và làm nổi ảnh đó
  useEffect(() => {
    if (!focus) return;
    frame.current?.contentWindow?.postMessage({ type: HIGHLIGHT_SLOT_MESSAGE, slot: focus.slot }, window.location.origin);
  }, [focus]);

  // Đổi bước: cuộn tới mục đó (không cần nạp lại)
  useEffect(() => {
    if (loadedSrc && shownSection.current !== section) scrollToSection(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi đổi bước
  }, [section]);

  const onLoad = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    setLoadedSrc(frame.current!.getAttribute("src"));
    if (shownSection.current !== section) scrollToSection(false);
    else win.scrollTo({ top: scrollY.current, behavior: "instant" });
    win.addEventListener("scroll", () => (scrollY.current = win.scrollY), { passive: true });
  };

  // Điện thoại: nút nổi chỉ hiện khi form thiệp đang trong màn hình (trang quản lý còn mã QR, danh sách khách ở trên form)
  const anchor = useRef<HTMLButtonElement>(null);
  const [inForm, setInForm] = useState(false);
  useEffect(() => {
    const form = anchor.current?.parentElement;
    if (!form) return;
    const io = new IntersectionObserver(([e]) => setInForm(e.isIntersecting), { rootMargin: "-35% 0px -35% 0px" });
    io.observe(form);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen(true)}
        className={`${inForm ? "" : "invisible"} fixed right-4 z-30 rounded-lg bg-stone-900/90 px-4 py-2.5 text-sm font-semibold text-white shadow-lg backdrop-blur lg:hidden`}
        style={{ bottom: "calc(118px + env(safe-area-inset-bottom))" }}
      >
        <Icon name="eye" /> {tr("Xem trước", "Preview")}
      </button>

      <aside
        className={`${open ? "fixed inset-0 z-50 flex" : "hidden"} flex-col items-center justify-center bg-stone-900/80 p-3 backdrop-blur-sm lg:sticky lg:top-4 lg:z-auto lg:flex lg:h-[calc(100vh-2rem)] lg:justify-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none`}
      >
        <div className="mb-2 flex w-full max-w-[400px] items-center justify-between text-sm text-white lg:text-stone-600">
          <span className="font-semibold">
            {tr("Xem trước trực tiếp", "Live preview")}{" "}
            {loading && <span className="ml-1 animate-pulse font-normal">· {tr("đang cập nhật…", "updating…")}</span>}
          </span>
          <span className="flex items-center gap-3">
            {src && onPlayOpening && (
              <button type="button" onClick={() => onPlayOpening(!opening)} className="hover:underline">
                {opening ? tr("Vào thiệp", "Skip to invitation") : tr("Xem màn mở", "Play opening")}
              </button>
            )}
            {src && (
              <a href={src} target="_blank" rel="noopener" className="hover:underline">
                {tr("Mở tab mới", "Open in new tab")} <Icon name="external" />
              </a>
            )}
            <button type="button" onClick={() => setOpen(false)} className="grid size-11 shrink-0 place-items-center text-xl leading-none lg:hidden" aria-label={tr("Đóng", "Close")}>
              <Icon name="close" />
            </button>
          </span>
        </div>
        {onPickPhoto && (
          <p className="mb-2 w-full max-w-[400px] text-xs text-white/80 lg:text-stone-500">
            {tr("Bấm vào ảnh bất kỳ trên thiệp để đổi ảnh đó.", "Tap any photo on the invitation to change it.")}
          </p>
        )}
        <div className="w-full max-w-[400px] flex-1 overflow-hidden rounded-2xl border-[6px] border-stone-900 bg-white shadow-2xl">
          {src ? (
            <iframe ref={frame} src={src} onLoad={onLoad} title={tr("Xem trước thiệp", "Invitation preview")} className="h-full w-full border-0" />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-stone-400">{tr("Đang chuẩn bị…", "Preparing…")}</div>
          )}
        </div>
      </aside>
    </>
  );
}
