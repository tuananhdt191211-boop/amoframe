"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";
import { useInvText } from "./InvLang";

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

/** Hộp quà 3D bồng bềnh; bấm vào mở hộp thoại có mã QR chuyển khoản của từng bên. */
export function GiftBox({ accounts, headingFont }: { accounts: GiftAccount[]; headingFont: string }) {
  const tx = useInvText();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group mx-auto block" aria-haspopup="dialog">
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

      {open && (
        <div
          role="dialog"
          aria-modal
          aria-label={tx.giftTitle}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[92svh] w-full max-w-lg animate-[reveal-in_0.4s_ease-out] overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-6 text-[var(--text)] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className={`${headingFont} text-2xl`}>{tx.giftTitle}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {tx.giftThanks}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={tx.close} className="text-2xl leading-none opacity-70">
                ×
              </button>
            </div>
            <div className={`mt-6 grid gap-4 ${accounts.length > 1 ? "sm:grid-cols-2" : ""}`}>
              {accounts.map((a) => (
                <div key={a.side} className="rounded-2xl bg-white p-4 text-center text-stone-800 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">{tx.giftTo(tx.giftFor[a.side])}</p>
                  {a.qrImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.qrImageUrl}
                      alt={tx.giftTo(tx.giftFor[a.side])}
                      className="mx-auto my-3 aspect-square w-44 rounded-xl border border-stone-200 bg-white object-contain p-1.5"
                    />
                  ) : (
                    <div
                      className="mx-auto my-3 w-44 [&_svg]:h-auto [&_svg]:w-full"
                      // SVG do thư viện qrcode sinh ở server từ số tài khoản đã kiểm tra (chỉ gồm chữ số)
                      dangerouslySetInnerHTML={{ __html: a.qrSvg }}
                    />
                  )}
                  <p className="text-sm">{a.bank}</p>
                  <p className="font-mono text-lg tracking-wider">{a.account}</p>
                  {a.holder && <p className="text-sm font-semibold">{a.holder}</p>}
                  <CopyButton text={a.account} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
