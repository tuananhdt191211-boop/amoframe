"use client";
/* eslint-disable @next/next/no-img-element -- ảnh cộng đồng đã nén sẵn khi tải lên, phát qua /media */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  addFeedComment,
  deleteFeedPost,
  moderateFeedComment,
  reportFeedPost,
  toggleFeedLike,
  type FeedCommentView,
} from "@/app/actions/community";
import { COMMUNITY_LIMITS, REPORT_REASONS, REPORT_REASON_EN, feedImageUrl, timeAgo } from "@/lib/community";
import { formatDuration } from "@/lib/studio-video";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

const loginHref = (postId: string) => `/login?next=${encodeURIComponent(`/community/${postId}`)}`;

export type PostImg = { id: string; key: string; width: number; height: number; exif: string | null };
export type PostVideo = { id: string; poster: string | null; durationSec: number | null; width: number | null; height: number | null };
export type PostView = { id: string; title: string; body: string; images: PostImg[]; likeCount: number; video?: PostVideo | null };

/** Video của bài: ảnh bìa + nút ▶, chỉ tải file khi bấm; khung theo tỉ lệ video (dọc thì giới hạn chiều cao) */
function PostVideoPlayer({ v, title }: { v: PostVideo; title: string }) {
  const [play, setPlay] = useState(false);
  const tr = useTr();
  const ratio = v.width && v.height ? Math.min(Math.max(v.width / v.height, 9 / 16), 21 / 9) : 16 / 9;
  return (
    <div className="mx-auto max-h-[75vh] w-full overflow-hidden bg-black" style={{ aspectRatio: String(ratio), maxWidth: `calc(75vh * ${ratio})` }}>
      {play ? (
        <video src={`/api/cong-dong/videos/${v.id}`} poster={v.poster ?? undefined} controls autoPlay playsInline controlsList="nodownload" className="h-full w-full object-contain" aria-label={title} />
      ) : (
        <button type="button" onClick={() => setPlay(true)} className="group relative block h-full w-full" aria-label={`${tr("Phát video", "Play video")}: ${title}`}>
          {v.poster && <img src={v.poster} alt="" loading="lazy" className="h-full w-full object-contain" />}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 pl-1 text-2xl text-rose-600 shadow-lg transition group-hover:scale-110"><Icon name="play" /></span>
          </span>
          {v.durationSec ? <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{formatDuration(v.durationSec)}</span> : null}
        </button>
      )}
    </div>
  );
}
export type ViewerFlags = { loggedIn: boolean; name: string | null; avatar?: string | null; moderator: boolean; canDelete: boolean; canEdit: boolean; canReport: boolean };

/** Đoạn văn dài thu gọn, bấm "Xem thêm" để mở */
export function ClampText({ text, lines = 4, className = "" }: { text: string; lines?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const tr = useTr();
  const long = text.length > 280 || text.split("\n").length > lines;
  return (
    <div className={className}>
      <p className="whitespace-pre-line break-words" style={!open && long ? { display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden" } : undefined}>
        {text}
      </p>
      {long && !open && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 text-sm font-semibold text-stone-500 hover:text-rose-600">
          {tr("Xem thêm", "See more")}
        </button>
      )}
    </div>
  );
}

/* ================= Lưới ảnh kiểu Facebook ================= */

/** Số ô ảnh tối đa trong bảng tin; bài nhiều hơn hiện "+N" trên ô cuối */
const MAX_TILES = 6;

/** Cách chia ô (lưới 12 cột) theo số ảnh và hướng ảnh đầu: [lớp khung, lớp từng ô] */
function gridPlan(images: PostImg[]): [string, string[]] {
  const n = Math.min(images.length, MAX_TILES);
  const wide = images[0].width > images[0].height * 1.15;
  switch (n) {
    case 2:
      return ["", ["col-span-6 aspect-[4/5]", "col-span-6 aspect-[4/5]"]];
    case 3:
      return wide
        ? ["", ["col-span-12 aspect-[2/1]", "col-span-6 aspect-[4/3]", "col-span-6 aspect-[4/3]"]]
        : ["grid-rows-2 aspect-[6/5]", ["col-span-8 row-span-2", "col-span-4", "col-span-4"]];
    case 4:
      return wide
        ? ["", ["col-span-12 aspect-[2/1]", "col-span-4 aspect-square", "col-span-4 aspect-square", "col-span-4 aspect-square"]]
        : ["", Array(4).fill("col-span-6 aspect-square")];
    case 5:
      return ["", [...Array(2).fill("col-span-6 aspect-square"), ...Array(3).fill("col-span-4 aspect-square")]];
    default:
      return ["", [...Array(2).fill("col-span-6 aspect-[4/3]"), ...Array(4).fill("col-span-3 aspect-square")]];
  }
}

export function PhotoGrid({ images, alt, onOpen }: { images: PostImg[]; alt: string; onOpen: (i: number) => void }) {
  const tr = useTr();
  if (!images.length) return null;

  // Một ảnh: hiện trọn vẹn theo đúng tỉ lệ (ảnh quá dọc thì giữ khung 3:4, hai bên nền nhạt)
  if (images.length === 1) {
    const img = images[0];
    return (
      <button
        type="button"
        onClick={() => onOpen(0)}
        className="cd-tile block max-h-[80vh] w-full bg-stone-100"
        style={{ aspectRatio: String(Math.max(0.75, img.width / img.height)) }}
        aria-label={tr("Xem ảnh lớn", "View large photo")}
      >
        <img src={feedImageUrl(img.key)} alt={alt} width={img.width} height={img.height} decoding="async" className="h-full w-full object-contain" />
      </button>
    );
  }

  const [frame, tiles] = gridPlan(images);
  const more = images.length - MAX_TILES;
  return (
    <div className={`grid grid-cols-12 gap-0.5 ${frame}`}>
      {tiles.map((cls, i) => {
        const img = images[i];
        const last = i === tiles.length - 1 && more > 0;
        return (
          <button
            key={img.id}
            type="button"
            onClick={() => onOpen(i)}
            className={`cd-tile relative min-h-0 overflow-hidden bg-stone-100 ${cls}`}
            aria-label={last ? tr(`Xem thêm ${more} ảnh`, `${more} more photos`) : tr(`Xem ảnh ${i + 1}`, `View photo ${i + 1}`)}
          >
            <img
              src={feedImageUrl(img.key, i < 2 ? "lg" : "sm")}
              alt={i === 0 ? alt : ""}
              loading={i < 2 ? "eager" : "lazy"}
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
            {last && <span className="absolute inset-0 grid place-content-center bg-black/55 text-3xl font-bold text-white sm:text-4xl">+{more}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ================= Popup xem ảnh ================= */

function Lightbox({ images, index, setIndex, onClose, alt, side }: { images: PostImg[]; index: number; setIndex: (i: number) => void; onClose: () => void; alt: string; side: ReactNode }) {
  const startX = useRef<number | null>(null);
  const tr = useTr();
  const n = images.length;
  const go = (d: number) => setIndex((index + d + n) % n);
  const img = images[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.target as HTMLElement).closest("textarea, input")) return;
      if (e.key === "ArrowLeft" && n > 1) setIndex((index - 1 + n) % n);
      if (e.key === "ArrowRight" && n > 1) setIndex((index + 1) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, n, onClose, setIndex]);

  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, []);

  return createPortal(
    <div className="cd-lightbox fixed inset-0 z-[80] overflow-y-auto bg-[#0c0b0a] lg:overflow-hidden" role="dialog" aria-modal="true" aria-label={tr("Xem ảnh", "Photo viewer")}>
      <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
        <div
          className="relative flex h-[72svh] shrink-0 select-none items-center justify-center lg:h-full lg:flex-1"
          onPointerDown={(e) => (startX.current = e.clientX)}
          onPointerUp={(e) => {
            if (startX.current === null || n < 2) return;
            const dx = e.clientX - startX.current;
            startX.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
        >
          <img key={img.id} src={feedImageUrl(img.key)} alt={index === 0 ? alt : ""} draggable={false} className="cd-zoom-in max-h-full max-w-full object-contain p-2 sm:p-6" />

          <button type="button" onClick={onClose} aria-label={tr("Đóng", "Close")} className="cd-lb-btn left-3 top-3 text-xl">
            <Icon name="close" />
          </button>
          {n > 1 && (
            <>
              <span className="absolute right-3 top-4 rounded-md bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                {index + 1} / {n}
              </span>
              <button type="button" onClick={() => go(-1)} aria-label={tr("Ảnh trước", "Previous photo")} className="cd-lb-btn left-3 top-1/2 -translate-y-1/2 text-2xl">
                <Icon name="back" />
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Ảnh sau" className="cd-lb-btn right-3 top-1/2 -translate-y-1/2 text-2xl">
                <Icon name="next" />
              </button>
              <div className="absolute inset-x-0 bottom-3 flex justify-center-safe gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
                {images.map((im, i) => (
                  <button
                    key={im.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Ảnh ${i + 1}`}
                    className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg ring-2 transition ${i === index ? "ring-white" : "opacity-55 ring-transparent hover:opacity-90"}`}
                  >
                    <img src={feedImageUrl(im.key, "sm")} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <aside className="flex-1 bg-white lg:h-full lg:w-[400px] lg:flex-none lg:overflow-y-auto">
          {img.exif && <p className="border-b border-stone-100 px-4 py-2 font-mono text-[11px] tracking-wide text-stone-500"><Icon name="camera" /> {img.exif}</p>}
          {side}
        </aside>
      </div>
    </div>,
    document.body,
  );
}

/* ================= Thích, bình luận ================= */

function Heart({ filled, className = "h-5 w-5" }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

function useLike(postId: string, initialLiked: boolean, initialCount: number, loggedIn: boolean) {
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [, start] = useTransition();
  const toggle = () => {
    if (!loggedIn) return router.push(loginHref(postId));
    setLiked(!liked);
    setCount((c) => Math.max(0, c + (liked ? -1 : 1)));
    start(async () => {
      const r = await toggleFeedLike(postId);
      if (r && "liked" in r) {
        setLiked(r.liked);
        setCount(r.count);
      } else if (r && "needLogin" in r) router.push(loginHref(postId));
    });
  };
  return { liked, count, toggle };
}

function useComments(postId: string, initial: FeedCommentView[]) {
  const router = useRouter();
  const [comments, setComments] = useState(initial);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const tr = useTr();
  const roots = useMemo(() => comments.filter((c) => !c.parentId), [comments]);

  const send = async (text: string, reply?: string) => {
    setError(null);
    const r = await addFeedComment(postId, text, reply);
    if (!r.ok) {
      if (r.needLogin) router.push(loginHref(postId));
      setError(r.error);
      return false;
    }
    setComments((cs) => [...cs, r.comment]);
    setReplyTo(null);
    return true;
  };

  const act = (c: FeedCommentView, action: "hide" | "show" | "delete") =>
    start(async () => {
      if (action === "delete" && !confirm(tr("Xóa bình luận này?", "Delete this comment?"))) return;
      const r = await moderateFeedComment(c.id, action);
      if (!r.ok) return;
      setComments((cs) =>
        action === "delete" ? cs.filter((x) => x.id !== c.id && x.parentId !== c.id) : cs.map((x) => (x.id === c.id ? { ...x, hidden: action === "hide" } : x)),
      );
    });

  return {
    comments,
    roots,
    repliesOf: (id: string) => comments.filter((c) => c.parentId === id),
    visible: comments.filter((c) => !c.hidden).length,
    replyTo,
    setReplyTo,
    error,
    send,
    act,
  };
}
type CommentsState = ReturnType<typeof useComments>;

/** Ảnh đại diện người bình luận (avatar Studio công khai), không có thì chữ cái đầu */
function Initial({ name, small, url }: { name: string; small?: boolean; url?: string | null }) {
  if (url)
    return <img src={url} alt="" loading="lazy" className={`shrink-0 rounded-full bg-stone-100 object-cover ${small ? "h-7 w-7" : "h-8 w-8"}`} />;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-rose-600 font-bold text-white ${small ? "h-7 w-7 text-[11px]" : "h-8 w-8 text-xs"}`}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/** Ô bình luận kiểu Facebook: một dòng tự giãn, Enter để gửi, Shift+Enter xuống dòng */
function CommentInput({
  name,
  avatar,
  onSubmit,
  placeholder,
  initial = "",
  autoFocus,
  inputRef,
  onCancel,
}: {
  name: string;
  avatar?: string | null;
  onSubmit: (text: string) => Promise<boolean>;
  placeholder: string;
  initial?: string;
  autoFocus?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const [pending, start] = useTransition();
  const tr = useTr();
  const submit = () => {
    if (!text.trim() || pending) return;
    start(async () => {
      if (await onSubmit(text)) setText("");
    });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex items-start gap-2"
    >
      <Initial name={name} url={avatar} small={!!onCancel} />
      <div className="flex min-w-0 flex-1 items-end rounded-2xl bg-stone-100 pr-1 ring-rose-200 transition focus-within:bg-white focus-within:ring-2">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape" && onCancel) onCancel();
          }}
          autoFocus={autoFocus}
          rows={1}
          maxLength={COMMUNITY_LIMITS.comment}
          aria-label={placeholder} placeholder={placeholder}
          className="max-h-40 min-h-[2.4rem] flex-1 resize-none bg-transparent px-3.5 py-2 text-sm text-stone-800 outline-none [field-sizing:content] placeholder:text-stone-400"
        />
        <button type="submit" disabled={pending || !text.trim()} aria-label={tr("Gửi bình luận", "Send comment")} className="mb-1 grid h-8 w-8 shrink-0 place-content-center rounded-full text-rose-500 transition hover:bg-rose-50 disabled:text-stone-300">
          {pending ? "…" : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
            </svg>
          )}
        </button>
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className="mt-2 text-xs font-semibold text-stone-500 hover:text-stone-800">
          {tr("Hủy", "Cancel")}
        </button>
      )}
    </form>
  );
}

/** Toàn bộ bình luận của bài, hiện ngay dưới bài; trả lời một tầng */
function CommentThread({ postId, c, flags, inputRef }: { postId: string; c: CommentsState; flags: ViewerFlags; inputRef?: RefObject<HTMLTextAreaElement | null> }) {
  const router = useRouter();
  const tr = useTr();
  const lang = useSiteLang();
  const me = flags.name || tr("Bạn", "You");

  const item = (cm: FeedCommentView, rootId: string) => (
    <div className={`cd-comment flex gap-2 ${cm.hidden ? "opacity-45" : ""}`}>
      <Initial name={cm.author} url={cm.avatar} small={cm.parentId !== null} />
      <div className="min-w-0">
        <div className="inline-block max-w-full rounded-2xl bg-stone-100 px-3.5 py-2">
          <p className="text-[13px] font-semibold text-stone-900">
            {cm.author}
            {cm.hidden && <span className="ml-2 text-xs font-normal text-stone-500">{tr("(đã ẩn)", "(hidden)")}</span>}
          </p>
          <p className="whitespace-pre-line break-words text-sm leading-snug text-stone-800">{cm.body}</p>
        </div>
        <div className="mt-0.5 flex flex-wrap gap-3 px-3 text-xs font-semibold text-stone-500">
          <time dateTime={cm.createdAt} suppressHydrationWarning className="font-normal">
            {timeAgo(cm.createdAt, lang)}
          </time>
          {!cm.hidden && (
            <button type="button" className="hover:text-rose-600" onClick={() => (flags.loggedIn ? c.setReplyTo({ id: rootId, name: cm.author }) : router.push(loginHref(postId)))}>
              {tr("Trả lời", "Reply")}
            </button>
          )}
          {flags.moderator && (
            <button type="button" className="hover:text-rose-600" onClick={() => c.act(cm, cm.hidden ? "show" : "hide")}>
              {cm.hidden ? tr("Hiện lại", "Show") : tr("Ẩn", "Hide")}
            </button>
          )}
          {(cm.mine || flags.moderator) && (
            <button type="button" className="hover:text-red-600" onClick={() => c.act(cm, "delete")}>
              {tr("Xóa", "Delete")}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {c.roots.length > 0 && (
        <ul className="space-y-3">
          {c.roots.map((root) => {
            const replies = c.repliesOf(root.id);
            return (
              <li key={root.id}>
                {item(root, root.id)}
                {(replies.length > 0 || c.replyTo?.id === root.id) && (
                  <ul className="ml-10 mt-2 space-y-2">
                    {replies.map((r) => (
                      <li key={r.id}>{item(r, root.id)}</li>
                    ))}
                    {c.replyTo?.id === root.id && (
                      <li>
                        <CommentInput
                          key={c.replyTo.name}
                          name={me}
                          avatar={flags.avatar}
                          autoFocus
                          initial={`@${c.replyTo.name} `}
                          placeholder={tr("Viết câu trả lời…", "Write a reply…")}
                          onSubmit={(t) => c.send(t, root.id)}
                          onCancel={() => c.setReplyTo(null)}
                        />
                      </li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {flags.loggedIn ? (
        <CommentInput name={me} avatar={flags.avatar} inputRef={inputRef} placeholder={tr("Viết bình luận…", "Write a comment…")} onSubmit={(t) => c.send(t)} />
      ) : (
        <p className="text-sm text-stone-500">
          <Link href={loginHref(postId)} className="font-semibold text-rose-600 hover:underline">
            {tr("Đăng nhập", "Log in")}
          </Link>{" "}
          {tr("để bình luận và trao đổi với tác giả.", "to comment and talk with the author.")}
        </p>
      )}
      {c.error && <p className="text-sm text-red-600">{c.error}</p>}
    </div>
  );
}

/* ================= Bài đăng: ảnh + hành động + bình luận ================= */

function ActionBar({
  post,
  like,
  commentCount,
  flags,
  detail,
  onComment,
}: {
  post: PostView;
  like: ReturnType<typeof useLike>;
  commentCount: number;
  flags: ViewerFlags;
  detail: boolean;
  onComment: () => void;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState<null | "menu" | "report" | "reported">(null);
  const [pending, start] = useTransition();
  const tr = useTr();
  const en = useSiteLang() === "en";

  const share = async () => {
    const url = `${window.location.origin}/community/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {}
  };

  const remove = () =>
    start(async () => {
      if (!confirm(tr("Xóa bài đăng này cùng ảnh và bình luận?", "Delete this post with its photos and comments?"))) return;
      const r = await deleteFeedPost(post.id);
      if (r.ok) {
        if (detail) router.push("/community");
        else router.refresh();
      }
    });

  const report = (reason: string) =>
    start(async () => {
      const r = await reportFeedPost(post.id, reason);
      if (r.needLogin) return router.push(loginHref(post.id));
      setMenu("reported");
    });

  return (
    <div className="relative">
      {(like.count > 0 || commentCount > 0) && (
        <div className="flex items-center justify-between py-2 text-sm text-stone-500">
          <span className="flex items-center gap-1.5">
            {like.count > 0 && (
              <>
                <span className="grid h-5 w-5 place-content-center rounded-full bg-rose-600 text-white">
                  <Heart filled className="h-3 w-3" />
                </span>
                {like.count.toLocaleString("vi-VN")}
              </>
            )}
          </span>
          {commentCount > 0 && (
            <button type="button" onClick={onComment} className="hover:underline">
              {commentCount.toLocaleString("vi-VN")} {tr("bình luận", commentCount === 1 ? "comment" : "comments")}
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-0.5 border-y border-stone-100 py-1 text-[13px] font-semibold text-stone-600 sm:text-sm">
        <button type="button" onClick={like.toggle} aria-pressed={like.liked} className={`cd-action ${like.liked ? "text-rose-600" : ""}`} data-on={like.liked}>
          <Heart filled={like.liked} /> {tr("Thích", "Like")}
        </button>
        <button type="button" onClick={onComment} className="cd-action">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 5h16v11H8l-4 4z" strokeLinejoin="round" />
          </svg>
          {tr("Bình luận", "Comment")}
        </button>
        <button type="button" onClick={share} className="cd-action">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {copied ? tr("Đã chép", "Copied") : tr("Chia sẻ", "Share")}
        </button>
        {(flags.canDelete || flags.canReport || flags.canEdit || !flags.loggedIn) && (
          <button type="button" aria-label={tr("Thêm", "More")} aria-expanded={!!menu} onClick={() => setMenu(menu ? null : "menu")} className="cd-action !flex-none px-3">
            ⋯
          </button>
        )}
      </div>

      {menu && (
        <div className="absolute bottom-full right-0 z-20 mb-2 w-64 rounded-2xl border border-stone-200 bg-white p-2 text-sm shadow-xl">
          {menu === "menu" && (
            <>
              {(flags.canReport || !flags.loggedIn) && (
                <button type="button" className="cd-menu-item" onClick={() => (flags.loggedIn ? setMenu("report") : router.push(loginHref(post.id)))}>
                  <Icon name="flag" /> {tr("Báo cáo bài đăng", "Report post")}
                </button>
              )}
              {flags.canEdit && (
                <Link href={`/community/${post.id}/edit`} className="cd-menu-item">
                  <Icon name="edit" /> {tr("Sửa bài", "Edit post")}
                </Link>
              )}
              {flags.canDelete && (
                <button type="button" disabled={pending} className="cd-menu-item text-red-600" onClick={remove}>
                  <Icon name="trash" /> {tr("Xóa bài", "Delete post")}
                </button>
              )}
            </>
          )}
          {menu === "report" && (
            <>
              <p className="px-3 py-2 text-xs font-semibold text-stone-500">{tr("Lý do báo cáo", "Reason for reporting")}</p>
              {REPORT_REASONS.map((r) => (
                <button key={r} type="button" disabled={pending} className="cd-menu-item" onClick={() => report(r)}>
                  {en ? REPORT_REASON_EN[r] : r}
                </button>
              ))}
            </>
          )}
          {menu === "reported" && <p className="px-3 py-2 text-stone-700">{tr("Cảm ơn bạn. Quản trị viên sẽ xem xét bài này.", "Thank you. An admin will review this post.")}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * Phần tương tác của một bài: lưới ảnh (bấm mở popup xem ảnh kèm bình luận), thích, chia sẻ,
 * và toàn bộ bình luận ngay dưới bài, không phải chuyển trang. Popup và thẻ bài dùng chung trạng thái.
 */
export function PostInteractive({
  post,
  header,
  liked,
  comments,
  flags,
  detail = false,
}: {
  post: PostView;
  header: ReactNode;
  liked: boolean;
  comments: FeedCommentView[];
  flags: ViewerFlags;
  detail?: boolean;
}) {
  const like = useLike(post.id, liked, post.likeCount, flags.loggedIn);
  const c = useComments(post.id, comments);
  const [open, setOpen] = useState<number | null>(null);
  const cardInput = useRef<HTMLTextAreaElement>(null);
  const boxInput = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  const focusComment = (inBox: boolean) => {
    if (!flags.loggedIn) return router.push(loginHref(post.id));
    const el = (inBox ? boxInput : cardInput).current;
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <>
      {post.video && (
        <div className="mt-3">
          <PostVideoPlayer v={post.video} title={post.title} />
        </div>
      )}
      {post.images.length > 0 && (
        <div className={post.video ? "mt-1" : "mt-3"}>
          <PhotoGrid images={post.images} alt={post.title} onOpen={setOpen} />
        </div>
      )}
      <div className="px-4 sm:px-5">
        <ActionBar post={post} like={like} commentCount={c.visible} flags={flags} detail={detail} onComment={() => focusComment(false)} />
        <div id={detail ? "binh-luan" : undefined} className="scroll-mt-28 py-3">
          <CommentThread postId={post.id} c={c} flags={flags} inputRef={cardInput} />
        </div>
      </div>

      {open !== null && (
        <Lightbox
          images={post.images}
          index={open}
          setIndex={setOpen}
          onClose={() => setOpen(null)}
          alt={post.title}
          side={
            <div className="p-4">
              {header}
              {post.body && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-relaxed text-stone-800">{post.body}</p>}
              <div className="mt-3">
                <ActionBar post={post} like={like} commentCount={c.visible} flags={flags} detail={detail} onComment={() => focusComment(true)} />
              </div>
              <div className="pt-3">
                <CommentThread postId={post.id} c={c} flags={flags} inputRef={boxInput} />
              </div>
            </div>
          }
        />
      )}
    </>
  );
}
