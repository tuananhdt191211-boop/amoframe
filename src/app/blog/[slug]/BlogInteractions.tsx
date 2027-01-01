"use client";

import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { addBlogComment, moderateBlogComment, toggleBlogLike, type BlogCommentView } from "@/app/actions/blog";
import { BLOG_LIMITS } from "@/lib/blog";
import { T } from "@/components/T";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { timeAgo } from "@/lib/time-ago";

const loginHref = (slug: string) => `/login?next=${encodeURIComponent(`/blog/${slug}`)}`;

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

/** Nút thích + chia sẻ */
export function LikeBar({ postId, slug, title, initialLiked, initialCount, loggedIn }: { postId: string; slug: string; title: string; initialLiked: boolean; initialCount: number; loggedIn: boolean }) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const tr = useTr();

  const like = () => {
    if (!loggedIn) {
      window.location.href = loginHref(slug);
      return;
    }
    // Đổi ngay trên màn hình, đồng bộ lại theo kết quả server
    setLiked(!liked);
    setCount((c) => c + (liked ? -1 : 1));
    start(async () => {
      const r = await toggleBlogLike(postId);
      if (r && "liked" in r) {
        setLiked(r.liked);
        setCount(r.count);
      } else if (r && "needLogin" in r) window.location.href = loginHref(slug);
    });
  };

  const share = async () => {
    const url = `${window.location.origin}/blog/${slug}`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {}
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={like}
        disabled={pending}
        data-on={liked}
        aria-pressed={liked}
        className={`bl-like inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition ${
          liked ? "border-stone-200 bg-rose-100 text-rose-600" : "border-stone-200 text-stone-700 hover:border-rose-300"
        }`}
      >
        <Heart filled={liked} />
        {count}
        <span className="sr-only">{tr("lượt thích", "likes")}</span>
      </button>
      <button type="button" onClick={share} className="inline-flex items-center gap-2 rounded-lg border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-rose-300">
        <Icon name={copied ? "check" : "share"} /> {copied ? tr("Đã chép link", "Link copied") : tr("Chia sẻ", "Share")}
      </button>
    </div>
  );
}

/** Ảnh đại diện người bình luận (avatar Studio công khai), không có thì chữ cái đầu */
function Avatar({ name, url }: { name: string; url?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element -- avatar đã nén sẵn, phát qua /api/studio/profile
  if (url) return <img src={url} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-full bg-stone-100 object-cover" />;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-600 text-sm font-bold text-white">
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

function CommentForm({ onSubmit, autoFocus, initial = "", placeholder, onCancel }: { onSubmit: (text: string) => Promise<boolean>; autoFocus?: boolean; initial?: string; placeholder: string; onCancel?: () => void }) {
  const [text, setText] = useState(initial);
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          if (await onSubmit(text)) setText("");
        });
      }}
      className="flex flex-col gap-2"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={autoFocus}
        rows={autoFocus ? 2 : 3}
        maxLength={BLOG_LIMITS.comment}
        aria-label={placeholder} placeholder={placeholder}
        className="field-input resize-y text-sm"
      />
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm text-stone-500 hover:text-stone-900">
            {tr("Hủy", "Cancel")}
          </button>
        )}
        <button type="submit" disabled={pending || !text.trim()} className="btn-primary px-5 py-1.5 text-sm">
          {pending ? tr("Đang gửi…", "Sending…") : tr("Gửi", "Send")}
        </button>
      </div>
    </form>
  );
}

/** Bình luận: trả lời một tầng; tác giả bài / admin ẩn được, người viết tự xóa được */
export function BlogComments({
  postId,
  slug,
  initial,
  loggedIn,
  moderator,
}: {
  postId: string;
  slug: string;
  initial: BlogCommentView[];
  loggedIn: boolean;
  moderator: boolean;
}) {
  const [comments, setComments] = useState(initial);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const tr = useTr();
  const lang = useSiteLang();

  const roots = useMemo(() => comments.filter((c) => !c.parentId), [comments]);
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);
  const visibleCount = comments.filter((c) => !c.hidden).length;

  const send = async (text: string, reply?: string) => {
    setError(null);
    const r = await addBlogComment(postId, text, reply);
    if (!r.ok) {
      if (r.needLogin) window.location.href = loginHref(slug);
      setError(r.error);
      return false;
    }
    setComments((cs) => [...cs, r.comment]);
    setReplyTo(null);
    return true;
  };

  const act = (c: BlogCommentView, action: "hide" | "show" | "delete") =>
    start(async () => {
      if (action === "delete" && !confirm(tr("Xóa bình luận này?", "Delete this comment?"))) return;
      const r = await moderateBlogComment(c.id, action);
      if (!r.ok) return;
      setComments((cs) =>
        action === "delete" ? cs.filter((x) => x.id !== c.id && x.parentId !== c.id) : cs.map((x) => (x.id === c.id ? { ...x, hidden: action === "hide" } : x)),
      );
    });

  const item = (c: BlogCommentView, rootId: string) => (
    <div className={`bl-comment-in flex gap-3 ${c.hidden ? "opacity-45" : ""}`}>
      <Avatar name={c.author} url={c.avatar} />
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl rounded-tl-sm bg-stone-100 px-4 py-2.5 ring-1 ring-stone-200">
          <p className="text-sm font-semibold text-stone-900">
            {c.author}
            {c.hidden && <span className="ml-2 text-xs font-normal text-stone-500">({tr("đã ẩn", "hidden")})</span>}
          </p>
          <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-stone-700">{c.body}</p>
        </div>
        <div className="mt-1 flex flex-wrap gap-4 px-2 text-xs text-stone-500">
          <time dateTime={c.createdAt} suppressHydrationWarning>
            {timeAgo(c.createdAt, lang)}
          </time>
          {!c.hidden && (
            <button type="button" className="font-semibold hover:text-rose-600" onClick={() => (loggedIn ? setReplyTo({ id: rootId, name: c.author }) : (window.location.href = loginHref(slug)))}>
              {tr("Trả lời", "Reply")}
            </button>
          )}
          {moderator && (
            <button type="button" className="hover:text-rose-600" onClick={() => act(c, c.hidden ? "show" : "hide")}>
              {c.hidden ? tr("Hiện lại", "Show") : tr("Ẩn", "Hide")}
            </button>
          )}
          {(c.mine || moderator) && (
            <button type="button" className="hover:text-red-600" onClick={() => act(c, "delete")}>
              {tr("Xóa", "Delete")}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <section id="binh-luan" className="scroll-mt-24">
      <h2 className="text-lg font-semibold text-stone-900">
        <T vi="Bình luận" en="Comments" /> <span className="text-stone-500">({visibleCount})</span>
      </h2>

      <div className="mt-5">
        {loggedIn ? (
          <CommentForm placeholder={tr("Chia sẻ suy nghĩ hoặc đặt câu hỏi cho tác giả…", "Share your thoughts or ask the author…")} onSubmit={(t) => send(t)} />
        ) : (
          <div className="rounded-2xl border border-dashed border-stone-200 p-5 text-center text-sm text-stone-500">
            <Link href={loginHref(slug)} className="font-semibold text-rose-600 hover:underline">
              <T vi="Đăng nhập" en="Log in" />
            </Link>{" "}
            <T vi="để bình luận và trao đổi với tác giả." en="to comment and talk with the author." />
          </div>
        )}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {roots.length === 0 ? (
        <p className="mt-8 text-center text-sm text-stone-500"><T vi="Chưa có bình luận. Hãy là người mở lời đầu tiên!" en="No comments yet. Be the first to say something!" /></p>
      ) : (
        <ul className="mt-8 space-y-6">
          {roots.map((root) => (
            <li key={root.id}>
              {item(root, root.id)}
              {repliesOf(root.id).length > 0 && (
                <ul className="ml-12 mt-3 space-y-3 border-l border-stone-200 pl-4">
                  {repliesOf(root.id).map((r) => (
                    <li key={r.id}>{item(r, root.id)}</li>
                  ))}
                </ul>
              )}
              {replyTo?.id === root.id && (
                <div className="ml-12 mt-3">
                  <CommentForm
                    key={replyTo.name}
                    autoFocus
                    initial={`@${replyTo.name} `}
                    placeholder={tr("Viết câu trả lời…", "Write a reply…")}
                    onSubmit={(t) => send(t, root.id)}
                    onCancel={() => setReplyTo(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
