"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteLetter } from "@/app/actions/letter-cards";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

/** Hàng nút dưới mỗi lá thư: chép link, xem như người nhận, xóa. url null: chưa trả tiền nên chỉ có nút lấy link */
export function LetterActions({ id, url }: { id: string; url: string | null }) {
  const tr = useTr();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const cls = "rounded-full px-2.5 py-1.5 text-sm text-stone-600 ring-1 ring-stone-200 hover:text-stone-900 hover:ring-stone-400 disabled:opacity-50";
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
      {url ? (
        <>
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
                prompt(tr("Link của lá thư", "Letter link"), url);
              }
            }}
          >
            <Icon name="link" /> {copied ? <T vi="Đã chép" en="Copied" /> : <T vi="Chép link" en="Copy link" />}
          </button>
          <a href={new URL(url).pathname} target="_blank" rel="noreferrer" className={cls} aria-label={tr("Xem như người nhận", "View as recipient")}>
            <Icon name="eye" />
          </a>
        </>
      ) : (
        <Link href={`/dashboard/cards/${id}/pay`} className="whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 hover:ring-rose-400">
          <Icon name="link" /> <T vi="Lấy link gửi" en="Get the link" />
        </Link>
      )}
      <button
        type="button"
        disabled={pending}
        className={cls}
        aria-label={tr("Xóa thư", "Delete letter")}
        onClick={() => confirm(tr("Xóa lá thư này? Link đã gửi sẽ không mở được nữa.", "Delete this letter? The link you sent will stop working.")) && start(async () => void (await deleteLetter(id)))}
      >
        <Icon name="trash" />
      </button>
    </div>
  );
}
