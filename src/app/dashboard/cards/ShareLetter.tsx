"use client";

import { useState } from "react";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

/** Link gửi của lá thư: chép, chia sẻ (điện thoại), xem như người nhận */
export function ShareLetter({ url }: { url: string }) {
  const tr = useTr();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(tr("Trình duyệt chặn sao chép, bạn giữ vào link để chép nhé.", "Copying is blocked, press and hold the link to copy it."));
    }
  };
  const send = () =>
    navigator.share?.({ title: tr("Một lá thư gửi bạn", "A letter for you"), url }).catch(() => {
      // Người dùng đóng bảng chia sẻ
    });
  const cls = "whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-semibold ring-1 ring-stone-300";
  return (
    <div className="mt-3 space-y-3">
      <code className="block break-all rounded-lg bg-stone-100 px-3 py-2 text-sm">{url}</code>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="btn-primary whitespace-nowrap">{copied ? <T vi="Đã chép" en="Copied" /> : <T vi="Sao chép link" en="Copy link" />}</button>
        <button type="button" onClick={send} className={`${cls} [@media(hover:hover)]:hidden`}><Icon name="share" /> <T vi="Chia sẻ" en="Share" /></button>
        <a href={new URL(url).pathname} target="_blank" rel="noreferrer" className={cls}><Icon name="eye" /> <T vi="Xem như người nhận" en="View as recipient" /></a>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
