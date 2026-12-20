"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CopyButton } from "./CopyButton";
import { useInvText } from "./InvLang";
import { lockScroll } from "./scroll-lock";

export type GiftAccount = {
  side: "groom" | "bride";
  bank: string;
  account: string;
  holder: string | null;
  /** SVG mã VietQR, sinh ở server */
  qrSvg: string;
  /** Ảnh QR đã tự động cắt gọn từ ảnh chụp màn hình ngân hàng */
  qrImageUrl?: string | null;
};

/** Biến màu của thiệp mang theo vào hộp thoại (hộp thoại gắn vào <body>, nằm ngoài phần tử thiệp) */
const THEME_VARS = ["--bg", "--surface", "--text", "--muted", "--accent", "--deep", "--paper"];

/**
 * Hộp quà 3D bồng bềnh; bấm vào mở hộp thoại có mã QR chuyển khoản của từng bên.
 * Hộp thoại render qua portal vào <body>: các mục của thiệp có hiệu ứng hiện khi cuộn (transform),
 * mà `position: fixed` bên trong phần tử có transform sẽ bám theo phần tử đó thay vì màn hình
 * (hộp thoại bị cắt trong khung và trôi theo trang).
 */
export function GiftBox({ accounts, headingFont }: { accounts: GiftAccount[]; headingFont: string }) {
  const tx = useInvText();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<CSSProperties>({});
  // Điện thoại: hai bên chuyển qua lại bằng nút, mỗi mã QR vừa một màn hình; màn rộng hiện cả hai
  const [active, setActive] = useState(accounts[0]?.side);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const show = () => {
    const el = trigger.current;
    if (el) {
      const cs = getComputedStyle(el);
      const vars: Record<string, string> = { fontFamily: cs.fontFamily };
      for (const v of THEME_VARS) {
        const value = cs.getPropertyValue(v).trim();
        if (value) vars[v] = value;
      }
      setTheme(vars as CSSProperties);
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    closeBtn.current?.focus({ preventScroll: true });
    const back = trigger.current;
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
      back?.focus({ preventScroll: true });
    };
  }, [open]);

  const two = accounts.length > 1;

  return (
    <>
      <button ref={trigger} type="button" onClick={show} className="group mx-auto block" aria-haspopup="dialog" aria-expanded={open}>
        <span className="gift-float block">
          <span className={`gift ${open ? "is-open" : ""}`}>
            <span className="gift-body" />
            <span className="gift-ribbon-v" />
            <span className="gift-lid">
              <span className="gift-bow" />
            </span>
          </span>
        </span>
        <span className="mt-4 block text-sm text-[var(--muted)] transition group-hover:text-[var(--accent)]">
          {tx.giftHint}
        </span>
      </button>

      {open &&
        createPortal(
          <div className="gift-modal" style={theme} onClick={() => setOpen(false)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="gift-modal-title"
              className={`gift-sheet ${two ? "sm:max-w-2xl" : "sm:max-w-md"}`}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="gift-grab" aria-hidden="true" />
              <div className="flex items-start gap-4 px-6 pt-5 pb-4 sm:px-8 sm:pt-7">
                <div className="min-w-0 flex-1">
                  <h3 id="gift-modal-title" className={`${headingFont} text-2xl leading-tight sm:text-3xl`}>
                    {tx.giftTitle}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{tx.giftThanks}</p>
                </div>
                <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label={tx.close} className="gift-close">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
              {two && (
                <div className="gift-tabs" role="tablist" aria-label={tx.giftTitle}>
                  {accounts.map((a) => (
                    <button
                      key={a.side}
                      type="button"
                      role="tab"
                      aria-selected={active === a.side}
                      onClick={() => setActive(a.side)}
                      className={active === a.side ? "is-active" : ""}
                    >
                      {tx.giftTo(tx.giftFor[a.side])}
                    </button>
                  ))}
                </div>
              )}
              <div className="gift-scroll">
                <div className={`grid gap-4 ${two ? "sm:grid-cols-2" : ""}`}>
                  {accounts.map((a) => (
                    <div key={a.side} className={`gift-card ${two && active !== a.side ? "max-sm:hidden" : ""}`}>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
                        {tx.giftTo(tx.giftFor[a.side])}
                      </p>
                      <div className="mx-auto my-4 w-44 rounded-2xl border border-stone-200 bg-white p-2 sm:w-48">
                        {a.qrImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={a.qrImageUrl} alt={tx.giftTo(tx.giftFor[a.side])} className="aspect-square w-full object-contain" />
                        ) : (
                          <div
                            className="[&_svg]:h-auto [&_svg]:w-full"
                            // SVG do thư viện qrcode sinh ở server từ số tài khoản đã kiểm tra (chỉ gồm chữ số)
                            dangerouslySetInnerHTML={{ __html: a.qrSvg }}
                          />
                        )}
                      </div>
                      <p className="text-sm text-stone-500">{a.bank}</p>
                      <p className="mt-0.5 font-mono text-lg tracking-wider break-all">{a.account}</p>
                      {a.holder && <p className="mt-0.5 text-sm font-semibold uppercase">{a.holder}</p>}
                      <CopyButton text={a.account} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
