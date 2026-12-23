"use client";

import { useEffect, useState } from "react";
import { AD_CARRY, AD_COOKIE, cleanAdSource } from "@/lib/ad-source";
import type { SiteLang } from "@/lib/site-lang";

const TEXT = {
  vi: {
    note: "Google không cho đăng nhập khi web mở trong app khác. Muốn dùng Google, bạn mở trang này bằng Safari hoặc Chrome.",
    copy: "Chép link trang này",
    copied: "Đã chép link ✓",
  },
  en: {
    note: "Google does not allow logging in inside another app. To use Google, open this page in Safari or Chrome.",
    copy: "Copy this page's link",
    copied: "Link copied ✓",
  },
} as const;

/** Địa chỉ trang này kèm nguồn quảng cáo đã nhớ: cookie không theo sang trình duyệt khác được */
function linkWithSource() {
  const url = new URL(window.location.href);
  const raw = document.cookie.match(new RegExp(`(?:^|; )${AD_COOKIE}=([^;]*)`))?.[1];
  const source = cleanAdSource(raw?.replace(/%2F/gi, "/"));
  if (source) url.searchParams.set(AD_CARRY, source);
  return url.href;
}

/** Thay nút Google khi web mở trong app khác (Facebook, Zalo, Instagram…): Google chặn đăng nhập ở đó (disallowed_useragent) */
export function InAppNotice({ lang }: { lang: SiteLang }) {
  const t = TEXT[lang];
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");

  // "Mở bằng trình duyệt" của app mở đúng địa chỉ đang hiện, nên gắn sẵn nguồn vào đó
  useEffect(() => {
    const href = linkWithSource();
    if (href !== window.location.href) window.history.replaceState(window.history.state, "", href);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(linkWithSource());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // App không cho chép: hiện link để khách tự giữ và chép
      setManual(linkWithSource());
    }
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 pt-3 text-xs leading-relaxed text-amber-950">
      <p>{t.note}</p>
      <button type="button" onClick={copy} className="min-h-11 text-left text-sm font-semibold underline underline-offset-4">
        {copied ? t.copied : t.copy}
      </button>
      {manual && <p className="mb-3 select-all break-all rounded-lg bg-white px-3 py-2 text-xs">{manual}</p>}
    </div>
  );
}
