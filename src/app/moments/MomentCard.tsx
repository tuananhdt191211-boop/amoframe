"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { reportPhoto, toggleLike } from "@/app/actions/moments";
import { REPORT_REASONS, REPORT_REASON_EN } from "@/lib/report-reasons";
import { useSiteLang, useTr } from "@/components/useSiteLang";

const LIKED_KEY = "liked-moments";

function readLiked(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LIKED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

type Props = {
  id: string;
  sm: string;
  lg: string;
  width: number;
  height: number;
  likes: number;
  couple: string;
  templateId: string;
  templateName: string;
};

export function MomentCard({ id, sm, lg, width, height, likes, couple, templateId, templateName }: Props) {
  const [liked, setLiked] = useState(false);
  const tr = useTr();
  const en = useSiteLang() === "en";
  const [count, setCount] = useState(likes);
  const [pop, setPop] = useState(0);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reported, setReported] = useState(false);
  const [, start] = useTransition();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- trạng thái đã thích lưu ở trình duyệt, chỉ đọc sau khi mount
    setLiked(readLiked().includes(id));
  }, [id]);

  const like = () => {
    const next = !liked;
    setLiked(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    if (next) setPop((n) => n + 1);
    start(async () => {
      const r = await toggleLike(id);
      if (!r) return;
      setLiked(r.liked);
      setCount(r.count);
      const set = new Set(readLiked());
      if (r.liked) set.add(id);
      else set.delete(id);
      localStorage.setItem(LIKED_KEY, JSON.stringify([...set].slice(-500)));
    });
  };

  return (
    <figure className="group relative mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-stone-200 shadow-sm">
      <button type="button" onClick={() => setOpen(true)} onDoubleClick={() => !liked && like()} className="block w-full">
        <img src={sm} alt={tr(`Ảnh cưới của ${couple}`, `Wedding photo of ${couple}`)} width={width} height={height} loading="lazy" decoding="async" className="w-full transition duration-500 group-hover:scale-[1.03]" />
      </button>
      {pop > 0 && (
        <span key={pop} className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl text-white" aria-hidden>
          <span className="animate-[moment-heart_0.8s_ease-out_forwards]"><Icon name="heart" className="fill-current" /></span>
        </span>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-10 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{couple}</p>
          <Link href={`/templates/${templateId}`} className="block truncate text-xs text-white/80 hover:underline">
            {tr("Mẫu", "Template")} {templateName}
          </Link>
        </div>
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          aria-label={liked ? tr("Bỏ thích", "Unlike") : tr("Thả tim", "Like")}
          className="flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-sm backdrop-blur transition active:scale-90"
        >
          <span className={liked ? "text-rose-400" : ""}><Icon name="heart" className={liked ? "fill-current" : ""} /></span>
          <span className="tabular-nums">{count}</span>
        </button>
      </figcaption>

      <div className="absolute right-2 top-2 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
        <button type="button" onClick={() => setMenu((m) => !m)} aria-label={tr("Báo cáo ảnh", "Report photo")} className="grid h-9 w-9 place-content-center rounded-full bg-black/40 text-white backdrop-blur">
          ⋯
        </button>
        {menu && (
          <div className="absolute right-0 z-10 mt-1 w-56 rounded-xl bg-white p-2 text-sm text-stone-700 shadow-lg">
            {reported ? (
              <p className="p-2 text-emerald-700">{tr("Cảm ơn bạn, chúng tôi sẽ xem xét.", "Thank you, we will review it.")}</p>
            ) : (
              <>
                <p className="px-2 py-1 text-xs font-semibold text-stone-500">{tr("Báo cáo ảnh này", "Report this photo")}</p>
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-100"
                    onClick={() =>
                      start(async () => {
                        await reportPhoto(id, r);
                        setReported(true);
                      })
                    }
                  >
                    {en ? REPORT_REASON_EN[r] : r}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* Portal ra body để "fixed" luôn phủ cả màn hình (thẻ ảnh có transform khi rê chuột / hiện dần) */}
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal
            aria-label={tr(`Ảnh cưới của ${couple}`, `Wedding photo of ${couple}`)}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0c0a09] p-4"
            onClick={() => setOpen(false)}
          >
            <img src={lg} alt="" className="max-h-[82vh] max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
            <div className="mt-4 flex items-center gap-4 text-white" onClick={(e) => e.stopPropagation()}>
              <span className="font-semibold">{couple}</span>
              <button type="button" onClick={like} className="rounded-md bg-white/15 px-3 py-1">
                <Icon name="heart" className={liked ? "fill-current" : ""} /> {count}
              </button>
            </div>
            <button type="button" aria-label={tr("Đóng", "Close")} className="absolute right-4 top-3 text-3xl text-white">
              ×
            </button>
          </div>,
          document.body,
        )}
    </figure>
  );
}
