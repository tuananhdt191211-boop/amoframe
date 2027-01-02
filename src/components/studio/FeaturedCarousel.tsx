"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua /api/studio/media (đã nén sẵn) */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { studioMediaUrl } from "@/lib/studio-tags";
import { Avatar } from "./MasonryGallery";
import { Icon } from "@/components/MenuIcon";
import type { L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

export type FeaturedItem = {
  id: string;
  width: number;
  height: number;
  title: string;
  href: string;
  author: { username: string; displayName: string; avatarUrl: string | null; roleLabel: L };
  rank: number | null;
  weekLikes: number;
  views?: number;
  likes: number;
  comments?: number;
  /** Ảnh ngoài Studio (vd. bài Cộng đồng): đường dẫn ảnh lớn / ảnh nhỏ; mặc định ảnh Studio theo id */
  src?: string;
  thumb?: string;
  /** Đường dẫn trang tác giả (mặc định /studio/{username}; null = không có trang công khai) */
  authorHref?: string | null;
};

const big = (m: FeaturedItem) => m.src ?? studioMediaUrl(m.id, "preview");
const small = (m: FeaturedItem) => m.thumb ?? studioMediaUrl(m.id, "thumb");

const AUTO_MS = 6000;

/**
 * Băng chuyền "Ảnh nổi bật tuần" đầu trang Khám phá: ảnh giữ đúng tỉ lệ trên nền mờ của chính nó,
 * thông tin bên trái (máy tính) / bên dưới (điện thoại), dải ảnh nhỏ để nhảy nhanh.
 * Tự chuyển 6 giây; dừng khi rê chuột, chạm, tab ẩn hoặc người xem tắt chuyển động.
 */
const VIEW_ALBUM: L = { vi: "Xem album", en: "View album" };

export function FeaturedCarousel({ items, linkLabel = VIEW_ALBUM }: { items: FeaturedItem[]; linkLabel?: L }) {
  const tr = useTr();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const n = items.length;
  const go = (k: number) => setI(((k % n) + n) % n);
  const item = items[i];

  useEffect(() => {
    if (paused || n < 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const t = setInterval(() => {
      if (!document.hidden) setI((k) => (k + 1) % n);
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [paused, n]);

  // Giữ ảnh nhỏ đang chọn ở giữa dải ảnh. Chỉ cuộn ngang chính dải ảnh: không dùng scrollIntoView,
  // vì nó cuộn cả trang về băng chuyền mỗi lần tự chuyển ảnh khi người xem đang đọc ở dưới.
  useEffect(() => {
    const box = strip.current;
    const el = box?.children[i] as HTMLElement | undefined;
    if (!box || !el) return;
    const a = box.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const left = box.scrollLeft + (b.left - a.left) - (box.clientWidth - b.width) / 2;
    if (Math.abs(left - box.scrollLeft) > 1) box.scrollTo({ left, behavior: "smooth" });
  }, [i]);

  if (!item) return null;
  const next = items[(i + 1) % n];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={tr("Ảnh nổi bật tuần", "Featured this week")}
      className="overflow-hidden rounded-3xl bg-stone-950 text-white shadow-xl shadow-stone-900/10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(i - 1);
        if (e.key === "ArrowRight") go(i + 1);
      }}
    >
      <div
        className="relative grid min-h-[22rem] lg:grid-cols-[19rem_1fr]"
        onPointerDown={(e) => {
          drag.current = e.clientX;
          setPaused(true);
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const dx = e.clientX - drag.current;
          drag.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? i + 1 : i - 1);
        }}
        style={{ touchAction: "pan-y" }}
      >
        {/* Nền: chính ảnh đó, phóng to và làm mờ */}
        <img key={`bg-${item.id}`} src={small(item)} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-2xl" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/30 to-stone-950/50 lg:bg-gradient-to-r" aria-hidden />

        {/* Ảnh */}
        <div className="relative order-1 flex items-center justify-center px-4 pb-2 pt-12 sm:px-14 lg:order-2 lg:py-10">
          <Link href={item.href} className="block" aria-label={`${tr(linkLabel)}: ${item.title}`}>
            <img
              key={item.id}
              src={big(item)}
              alt={item.title}
              width={item.width}
              height={item.height}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="max-h-[58vh] w-auto rounded-md bg-white object-contain p-1.5 shadow-2xl shadow-black/50 [animation:fc-in_.6s_ease-out] sm:p-2.5 lg:max-h-[30rem]"
              style={{ aspectRatio: `${item.width} / ${item.height}` }}
            />
          </Link>
          {/* Tải trước ảnh kế tiếp để chuyển không bị trắng */}
          {next && next.id !== item.id && <link rel="prefetch" as="image" href={big(next)} />}
        </div>

        {/* Thông tin */}
        <div className="relative order-2 flex flex-col justify-end gap-3 px-6 pb-6 lg:order-1 lg:px-8 lg:pb-10">
          <p className="text-xs font-semibold text-rose-300">
            {item.rank ? `${tr("Nổi bật tuần", "Featured this week")} · #${item.rank}` : tr("Được yêu thích", "Well loved")}
          </p>
          <h2 className="line-clamp-2 font-display text-2xl leading-tight sm:text-3xl">{item.title}</h2>
          {(() => {
            const inner = (
              <>
                <Avatar name={item.author.displayName} url={item.author.avatarUrl} size={40} />
                <span>
                  <span className="block text-sm font-semibold">{item.author.displayName}</span>
                  <span className="block text-xs text-white/60">{tr(item.author.roleLabel)}</span>
                </span>
              </>
            );
            const authorHref = item.authorHref === undefined ? `/studio/${item.author.username}` : item.authorHref;
            return authorHref ? (
              <Link href={authorHref} className="flex w-fit items-center gap-2.5 rounded-full py-1 pr-3 transition hover:bg-white/10">
                {inner}
              </Link>
            ) : (
              <span className="flex w-fit items-center gap-2.5 py-1 pr-3">{inner}</span>
            );
          })()}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/80">
            {item.weekLikes > 0 && (
              <span>
                <span className="text-rose-300"><Icon name="heart" className="fill-current" /></span> {item.weekLikes} {tr("lượt thích tuần này", item.weekLikes === 1 ? "like this week" : "likes this week")}
              </span>
            )}
            {item.weekLikes === 0 && item.likes > 0 && (
              <span>
                <span className="text-rose-300"><Icon name="heart" className="fill-current" /></span> {item.likes} {tr("lượt thích", item.likes === 1 ? "like" : "likes")}
              </span>
            )}
            {!!item.comments && <span><Icon name="comment" /> {item.comments} {tr("bình luận", item.comments === 1 ? "comment" : "comments")}</span>}
            {!!item.views && <span><Icon name="eye" /> {item.views.toLocaleString(tr("vi-VN", "en-US"))} {tr("lượt xem", "views")}</span>}
          </p>
        </div>

        <span className="absolute right-5 top-4 text-xs font-semibold tabular-nums tracking-widest text-white/70">
          {i + 1} / {n}
        </span>
        {n > 1 && (
          <>
            <button
              type="button"
              aria-label={tr("Ảnh trước", "Previous photo")}
              onClick={() => go(i - 1)}
              className="absolute left-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-xl backdrop-blur transition hover:bg-black/60 sm:flex lg:left-[19.75rem]"
            >
              <Icon name="back" />
            </button>
            <button
              type="button"
              aria-label={tr("Ảnh sau", "Next photo")}
              onClick={() => go(i + 1)}
              className="absolute right-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-xl backdrop-blur transition hover:bg-black/60 sm:flex"
            >
              <Icon name="next" />
            </button>
          </>
        )}
      </div>

      {n > 1 && (
        <div ref={strip} className="flex gap-2 overflow-x-auto border-t border-white/10 bg-black/40 px-4 py-3 [scrollbar-width:none]">
          {items.map((m, k) => (
            <button
              key={m.id}
              type="button"
              onClick={() => go(k)}
              aria-label={`${tr("Ảnh", "Photo")} ${k + 1}: ${m.title}`}
              aria-current={k === i}
              className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg transition sm:h-16 sm:w-24 ${k === i ? "ring-2 ring-rose-400 ring-offset-2 ring-offset-stone-950" : "opacity-60 hover:opacity-100"}`}
            >
              <img src={small(m)} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
