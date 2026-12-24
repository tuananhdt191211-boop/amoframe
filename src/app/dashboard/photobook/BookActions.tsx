"use client";

import { useState, useTransition } from "react";
import { deleteBook } from "@/app/actions/photobooks";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

/** Hàng nút dưới mỗi cuốn: chép link, xem như người nhận, xóa */
export function BookActions({ id, url }: { id: string; url: string }) {
  const tr = useTr();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const cls = "rounded-full px-2.5 py-1.5 text-sm text-stone-600 ring-1 ring-stone-200 hover:text-stone-900 hover:ring-stone-400 disabled:opacity-50";
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
      <button
        type="button"
        className={cls}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Trình duyệt chặn chép: hiện link để người dùng tự chép
            prompt(tr("Link của photobook", "Photobook link"), url);
          }
        }}
      >
        <Icon name="link" /> {copied ? <T vi="Đã chép" en="Copied" /> : <T vi="Chép link" en="Copy link" />}
      </button>
      <a href={new URL(url).pathname} target="_blank" rel="noreferrer" className={cls} aria-label={tr("Xem như người nhận", "View as recipient")}>
        <Icon name="eye" />
      </a>
      <button
        type="button"
        disabled={pending}
        className={cls}
        aria-label={tr("Xóa photobook", "Delete photobook")}
        onClick={() => confirm(tr("Xóa cuốn này? Ảnh trong sách bị xóa hẳn và link đã gửi sẽ không mở được nữa.", "Delete this photobook? Its photos are deleted for good and the link you sent will stop working.")) && start(async () => void (await deleteBook(id)))}
      >
        <Icon name="trash" />
      </button>
    </div>
  );
}
