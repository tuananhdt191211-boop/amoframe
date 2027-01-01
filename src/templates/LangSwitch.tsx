"use client";

import type { InvLang } from "./i18n";

/**
 * Nút VI / EN của thiệp song ngữ (góc trên phải). Đổi `?lang=` rồi tải lại trang: chữ thiệp render ở server.
 * Giữ nguyên các tham số khác của link mời (?khach=, ?ben=, ?k=).
 */
export function LangSwitch({ lang }: { lang: InvLang }) {
  const go = (to: InvLang) => {
    if (to === lang) return;
    const url = new URL(window.location.href);
    url.searchParams.set("lang", to);
    // Changing languages inside a preview must not add another Back step.
    if (window.self !== window.top) window.location.replace(url.toString());
    else window.location.assign(url.toString());
  };
  return (
    <div
      data-no-tap
      className="fixed right-4 top-4 z-[60] flex overflow-hidden rounded-full bg-[var(--surface)]/90 text-[11px] font-semibold tracking-wider text-[var(--text)] shadow-lg ring-1 ring-[var(--accent)]/30 backdrop-blur"
      role="group"
      aria-label="Language / Ngôn ngữ"
    >
      {(["vi", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => go(l)}
          aria-pressed={l === lang}
          className={`px-3 py-1.5 uppercase transition ${l === lang ? "bg-[var(--accent)] text-[var(--surface)]" : "opacity-75 hover:opacity-100"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
