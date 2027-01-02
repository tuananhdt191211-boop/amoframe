"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio đã được đổi cỡ sẵn khi tải lên, phát qua route có kiểm tra quyền */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import {
  addStudioComment,
  deleteStudioMedia,
  hideStudioComment,
  saveStudioPickNote,
  submitStudioPicks,
  toggleStudioLike,
  toggleStudioPick,
  toggleStudioSave,
} from "@/app/actions/studio";
import { mountPhotoStage, type Stage } from "@/lib/photo-stage";
import { PICK_TAGS } from "@/lib/proofing";
import { META_LABELS, ROLE_LABEL, ROLE_LABEL_EN, studioBeforeUrl, studioMediaUrl } from "@/lib/studio-tags";
import { lockScroll } from "@/templates/scroll-lock";
import { sendView } from "./ViewBeacon";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { Icon } from "@/components/MenuIcon";

export type GalleryItem = {
  id: string;
  width: number;
  height: number;
  caption: string | null;
  likeCount: number;
  metadata: Record<string, string | number> | null;
  /** Có lưu bản gốc để tải không */
  hasOriginal?: boolean;
  /** Phiên bản ảnh "trước khi chỉnh" (beforeVersion); có thì khung xem ảnh cho kéo so sánh trước / sau */
  before?: string | null;
  author?: { username: string; displayName: string; role: keyof typeof ROLE_LABEL; avatarUrl?: string | null };
  album?: { href: string; title: string };
  /** Phiên bản file (mediaVersion): thay bản đã chỉnh là đổi link ảnh */
  v?: string;
  /** Phần của album chứa ảnh (sections) */
  section?: string | null;
  /** Tổng lượt xem (mỗi khách 1 lần/ngày) */
  viewCount?: number;
  /** Nhãn góc trên ảnh, vd "🔥 #1 tuần" / "+12 ♥ tuần này" (Khám phá, xếp Nổi bật tuần) */
  badge?: ReactNode;
};

/** Trạng thái người xem (xem getViewerState) để giữ tim / lưu / chọn sau khi F5 */
export type GalleryViewer = {
  loggedIn: boolean;
  likedIds: string[];
  savedIds: string[];
  picks: Record<string, string>;
  pickTags?: Record<string, string[]>;
  pickSubmittedAt?: string | null;
  guestName: string | null;
};

type Props = {
  items: GalleryItem[];
  /** Các phần của album, đúng thứ tự trong `items`: lưới có tiêu đề từng phần và hàng nút nhảy tới */
  sections?: { id: string; title: string }[];
  /**
   * Trạng thái người xem, chưa chờ xong: lưới ảnh hiện ngay rồi tô tim / lưu / chọn khi có.
   * Cùng một component từ đầu tới cuối, nên ảnh khách vừa mở không bị đóng lại lúc trạng thái về tới.
   */
  viewer?: Promise<GalleryViewer>;
  /** Album cho phép người xem này tải bản gốc */
  allowDownload?: boolean;
  /** Người xem là chủ album (hoặc admin sửa được): khung xem ảnh có nút xóa */
  canDelete?: boolean;
  /** Trang quản lý album: khung xem ảnh có thêm nút Chỉnh mở trình chỉnh ảnh ở đó */
  editHref?: string;
  /** Tắt nút tim (album riêng tư) */
  canLike?: boolean;
  /** Hiện tên tác giả trên từng ảnh (feed Khám phá) */
  showAuthor?: boolean;
  /** Album bật cho khách chọn ảnh + ghi chú chỉnh sửa */
  proofingAlbumId?: string;
  /** Mỗi khách chọn tối đa bao nhiêu ảnh (null = không giới hạn) */
  pickLimit?: number | null;
  /** Trang đặt in của album (album bật allowPrints): Lightbox hiện "Đặt in ảnh này" → `${printHref}?anh=id` */
  printHref?: string;
  emptyText?: ReactNode;
};

type Comment = { id: string; parentId: string | null; body: string; createdAt: string; hidden: boolean; author: { name: string; username: string | null; avatar?: string | null } };

function metaRows(metadata: GalleryItem["metadata"]) {
  if (!metadata || typeof metadata !== "object") return [];
  return META_LABELS.flatMap(([key, label, en]) => {
    const value = metadata[key];
    return value === undefined || value === null || value === "" ? [] : [{ key, label, en, value: String(value) }];
  });
}

export function Avatar({ name, url, size = 28 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-rose-600 font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

const toggleIn = (set: Set<string>, id: string, on: boolean) => {
  const next = new Set(set);
  if (on) next.add(id);
  else next.delete(id);
  return next;
};

function ViewerSync({ viewer, onReady }: { viewer: Promise<GalleryViewer>; onReady: (v: GalleryViewer) => void }) {
  const state = use(viewer);
  const done = useRef(false);
  const ready = useEffectEvent(onReady);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    ready(state);
  }, [state]);
  return null;
}

/** Ảnh nhỏ tải lỗi (mạng chập chờn, máy chủ bận): thử lại hai lần, cách nhau lâu dần */
function retryThumb(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  const tries = Number(img.dataset.tries ?? 0);
  if (tries >= 2) return;
  img.dataset.tries = String(tries + 1);
  setTimeout(() => {
    const src = img.getAttribute("src");
    if (img.isConnected && src) img.src = src;
  }, 1200 * (tries + 1));
}

/**
 * Lưới Masonry bằng CSS columns: mỗi ảnh giữ nguyên tỷ lệ gốc (width/height), không crop.
 * Bấm ảnh mở Lightbox: bản preview, EXIF hoặc thông số tranh, tim, lưu, bình luận, chọn ảnh + ghi chú (proofing),
 * tải bản gốc khi được phép.
 */
export function MasonryGallery({ items: allItems, sections, viewer, allowDownload = false, canDelete = false, editHref, canLike = true, showAuthor = false, proofingAlbumId, pickLimit = null, printHref, emptyText }: Props) {
  const tr = useTr();
  const [liked, setLiked] = useState(() => new Set<string>());
  const [saved, setSaved] = useState(() => new Set<string>());
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [pickTags, setPickTags] = useState<Record<string, string[]>>({});
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pop, setPop] = useState<{ id: string; n: number } | null>(null);
  /** Danh sách chụp lại lúc mở: đang lọc "Đã chọn" mà bỏ chọn thì ảnh đang xem không biến mất */
  const [open, setOpen] = useState<{ items: GalleryItem[]; index: number } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  /** Đã thêm mục lịch sử cho ảnh đang mở (không đọc history.state: Next ghi đè nó khi làm mới trang) */
  const pushed = useRef(false);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [, start] = useTransition();
  const proofing = !!proofingAlbumId;
  const locked = !!submittedAt;
  const say = (text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const present = removed.size ? allItems.filter((i) => !removed.has(i.id)) : allItems;
  const items = proofing && onlyPicked ? present.filter((i) => i.id in picks) : present;

  const applyViewer = (v: GalleryViewer) => {
    setLoggedIn(v.loggedIn);
    // Khách có thể đã bấm trước khi trạng thái về: giữ cả những gì vừa bấm
    setLiked((prev) => new Set([...v.likedIds, ...prev]));
    setSaved((prev) => new Set([...v.savedIds, ...prev]));
    setPicks((prev) => ({ ...v.picks, ...prev }));
    setPickTags((prev) => ({ ...v.pickTags, ...prev }));
    setSubmittedAt((prev) => prev ?? v.pickSubmittedAt ?? null);
    setGuestName((prev) => prev || (v.guestName ?? ""));
  };

  // Mở ảnh thêm một mục lịch sử (cùng địa chỉ): nút Quay lại của điện thoại đóng ảnh thay vì thoát album
  const openAt = (index: number) => {
    window.history.pushState({ ...window.history.state, studioPhoto: true }, "");
    pushed.current = true;
    setOpen({ items, index });
  };
  const closePhoto = useCallback(() => {
    if (pushed.current) window.history.back();
    else setOpen(null);
  }, []);
  const isOpen = !!open;
  useEffect(() => {
    if (!isOpen) return;
    const onPop = () => {
      pushed.current = false;
      setOpen(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isOpen]);
  /** Đóng xong, cuộn lưới tới ảnh vừa xem (khách có thể đã vuốt đi xa) */
  const showInGrid = useCallback((id: string) => {
    setTimeout(() => grid.current?.querySelector(`[data-photo="${id}"]`)?.scrollIntoView({ block: "nearest" }), 60);
  }, []);

  const removePhoto = async (item: GalleryItem) => {
    if (!window.confirm(tr("Xóa hẳn ảnh này khỏi album? Ảnh (cả bản gốc) sẽ không lấy lại được.", "Delete this photo from the album for good? It (and its original) cannot be recovered."))) return;
    const ok = await deleteStudioMedia(item.id).then(() => true, () => false);
    if (!ok) return say(tr("Chưa xóa được, kiểm tra mạng rồi thử lại.", "Could not delete. Check your connection and try again."));
    setRemoved((prev) => new Set(prev).add(item.id));
    setPicks((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== item.id)));
    say(tr("Đã xóa ảnh", "Photo deleted"));
    if (open && open.items.length <= 1) closePhoto();
    else setOpen((o) => o && { ...o, items: o.items.filter((i) => i.id !== item.id) });
  };

  const countOf = (item: GalleryItem) => counts[item.id] ?? item.likeCount;

  const like = useCallback(
    (item: GalleryItem) => {
      if (!canLike) return;
      const wasLiked = liked.has(item.id);
      const before = counts[item.id] ?? item.likeCount;
      const apply = (on: boolean, count: number) => {
        setLiked((prev) => toggleIn(prev, item.id, on));
        setCounts((prev) => ({ ...prev, [item.id]: Math.max(0, count) }));
      };
      apply(!wasLiked, before + (wasLiked ? -1 : 1));
      if (!wasLiked) setPop((p) => ({ id: item.id, n: (p?.n ?? 0) + 1 }));
      start(async () => {
        const r = await toggleStudioLike(item.id).catch(() => null);
        if (r) apply(r.liked, r.likeCount);
        else apply(wasLiked, before);
      });
    },
    [canLike, counts, liked]
  );

  const save = (id: string) => {
    const was = saved.has(id);
    setSaved((prev) => toggleIn(prev, id, !was));
    start(async () => {
      const r = await toggleStudioSave(id).catch(() => null);
      if (r && "saved" in r) setSaved((prev) => toggleIn(prev, id, r.saved));
      else setSaved((prev) => toggleIn(prev, id, was));
    });
  };

  const pick = (id: string) => {
    if (locked) return say(tr("Bạn đã gửi lựa chọn nên không sửa được nữa. Nhắn studio nếu cần mở lại.", "You already sent your picks, so they can no longer be changed. Message the studio if you need them reopened."));
    const was = id in picks;
    if (!was && pickLimit && Object.keys(picks).length >= pickLimit) return say(tr(`Album này chọn tối đa ${pickLimit} ảnh. Bỏ chọn ảnh khác trước khi chọn thêm.`, `You can pick up to ${pickLimit} photos in this album. Unpick another photo first.`));
    const setPicked = (on: boolean) =>
      setPicks((prev) => {
        const next = { ...prev };
        if (on) next[id] = prev[id] ?? "";
        else delete next[id];
        return next;
      });
    setPicked(!was);
    start(async () => {
      const r = await toggleStudioPick(id, guestName).catch(() => null);
      if (r?.ok) return;
      setPicked(was);
      say(r?.error ?? tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."));
      if (r?.locked) setSubmittedAt((v) => v ?? new Date().toISOString());
    });
  };

  const saveNote = async (id: string, note: string, tags: string[]) => {
    if (locked) {
      say(tr("Bạn đã gửi lựa chọn nên không sửa được nữa.", "You already sent your picks, so they can no longer be changed."));
      return false;
    }
    if (!(id in picks) && pickLimit && Object.keys(picks).length >= pickLimit) {
      say(tr(`Album này chọn tối đa ${pickLimit} ảnh.`, `You can pick up to ${pickLimit} photos in this album.`));
      return false;
    }
    const r = await saveStudioPickNote(id, note, guestName, tags).catch(() => null);
    if (r?.ok) {
      setPicks((prev) => ({ ...prev, [id]: note.trim() }));
      setPickTags((prev) => ({ ...prev, [id]: tags }));
      return true;
    }
    say(r?.error ?? tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."));
    return false;
  };

  const submit = (name: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const r = await submitStudioPicks(proofingAlbumId!, name).catch(() => null);
        if (r?.ok) {
          setSubmittedAt(new Date().toISOString());
          say(tr(`Đã gửi ${r.count} ảnh cho studio ✓`, `Sent ${r.count} photos to the studio ✓`));
          return resolve(true);
        }
        say(r?.error ?? tr("Chưa gửi được, kiểm tra mạng rồi thử lại.", "Could not send. Check your connection and try again."));
        resolve(false);
      }),
    );

  if (present.length === 0 && !open) {
    return <p className="rounded-3xl bg-white p-10 text-center text-sm text-stone-500 shadow-sm">{emptyText ?? tr("Chưa có tác phẩm nào.", "No work yet.")}</p>;
  }

  const pickCount = Object.keys(picks).length;
  const indexed = items.map((item, i) => ({ item, i }));
  const known = new Set(sections?.map((s) => s.id));
  // Ảnh chưa thuộc phần nào đứng cuối (arrange xếp vậy), không có tiêu đề riêng khi album không chia phần
  const groups = sections?.length
    ? [
        ...sections.map((s) => ({ ...s, rows: indexed.filter((x) => x.item.section === s.id) })),
        { id: "khac", title: tr("Ảnh khác", "More photos"), rows: indexed.filter((x) => !x.item.section || !known.has(x.item.section)) },
      ].filter((g) => g.rows.length)
    : [{ id: "", title: "", rows: indexed }];

  return (
    <>
      {viewer && (
        <Suspense fallback={null}>
          <ViewerSync viewer={viewer} onReady={applyViewer} />
        </Suspense>
      )}
      {proofing && (
        <div className="mb-5 rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-stone-200/70">
          {locked ? (
            <>
              <p className="font-semibold text-emerald-700"><Icon name="check" /> {tr(`Bạn đã gửi ${pickCount} ảnh cho studio`, `You sent ${pickCount} photos to the studio`)}</p>
              <p className="mt-0.5 text-stone-600">{tr("Lựa chọn đã được khóa. Cần đổi ảnh, bạn nhắn studio mở lại giúp nhé.", "Your picks are locked. To change them, ask the studio to reopen them.")}</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-stone-800"><Icon name="check" /> {tr("Chọn ảnh bạn thích", "Pick the photos you like")}{pickLimit ? ` · ${tr(`tối đa ${pickLimit} ảnh`, `up to ${pickLimit} photos`)}` : ""}</p>
              <p className="mt-0.5 text-stone-600">
                {tr("Bấm dấu ✓ trên ảnh để chọn, mở ảnh để thêm yêu cầu chỉnh (làm mịn da, xóa người thừa…). Chọn xong bấm", "Tap ✓ on a photo to pick it, open it to add retouch requests (smooth skin, remove people…). When done, tap")}{" "}
                <b>{tr("Gửi lựa chọn", "Send picks")}</b>.
              </p>
            </>
          )}
          {pickCount > 0 && (
            <div className="ui-seg mt-3" role="group" aria-label={tr("Lọc ảnh", "Filter photos")}>
              <button type="button" aria-pressed={!onlyPicked} onClick={() => setOnlyPicked(false)}>
                {tr("Tất cả", "All")} ({present.length})
              </button>
              <button type="button" aria-pressed={onlyPicked} onClick={() => setOnlyPicked(true)}>
                {tr("Đã chọn", "Picked")} ({pickCount})
              </button>
            </div>
          )}
        </div>
      )}

      {groups.length > 1 && (
        <nav className="mb-6 flex flex-wrap justify-center gap-2 text-sm font-semibold" aria-label={tr("Các phần của album", "Album sections")}>
          {groups.map((g) => (
            <button key={g.id} type="button" onClick={() => document.getElementById(`phan-${g.id}`)?.scrollIntoView({ block: "start" })} className="rounded-lg bg-white px-3.5 py-2 text-stone-700 ring-1 ring-stone-200 transition hover:text-rose-700 hover:ring-rose-300">
              {g.title} <span className="font-normal text-stone-500">{g.rows.length}</span>
            </button>
          ))}
        </nav>
      )}

      <div ref={grid}>
      {groups.map((g) => (
      <section key={g.id} id={g.id ? `phan-${g.id}` : undefined} className="scroll-mt-24">
      {g.title && <h2 className="mb-4 mt-10 text-center text-2xl font-normal text-stone-900">{g.title}</h2>}
      <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
        {g.rows.map(({ item, i }) => {
          const isLiked = liked.has(item.id);
          const isPicked = item.id in picks;
          return (
            <figure
              key={item.id}
              data-photo={item.id}
              className={`group relative mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-stone-200 shadow-sm ${isPicked ? "ring-4 ring-emerald-500" : ""}`}
            >
              <button
                type="button"
                onClick={() => openAt(i)}
                className="block w-full"
                aria-label={item.caption ? `${tr("Xem ảnh", "View photo")}: ${item.caption}` : tr("Xem ảnh", "View photo")}
              >
                <img
                  src={studioMediaUrl(item.id, "thumb", item.v)}
                  alt={item.caption ?? ""}
                  width={item.width}
                  height={item.height}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={retryThumb}
                  onContextMenu={(e) => e.preventDefault()}
                  className="block h-auto w-full transition duration-500 group-hover:scale-[1.02]"
                  style={{ aspectRatio: `${item.width} / ${item.height}` }}
                />
              </button>
              {proofing && (!locked || isPicked) && (
                <button
                  type="button"
                  onClick={() => pick(item.id)}
                  aria-pressed={isPicked}
                  aria-label={isPicked ? tr("Bỏ chọn ảnh", "Unpick photo") : tr("Chọn ảnh", "Pick photo")}
                  className={`absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-base font-bold shadow transition active:scale-90 ${
                    isPicked ? "bg-emerald-500 text-white" : "bg-white/85 text-stone-500 backdrop-blur hover:text-emerald-600"
                  }`}
                >
                  <Icon name="check" />
                </button>
              )}
              {!proofing && item.badge && (
                <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white shadow backdrop-blur">{item.badge}</span>
              )}
              {item.before && !(proofing && isPicked && (picks[item.id] || pickTags[item.id]?.length)) && (
                <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white shadow backdrop-blur">
                  {tr("Trước / Sau", "Before / After")}
                </span>
              )}
              {proofing && isPicked && (picks[item.id] || pickTags[item.id]?.length) ? (
                <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-stone-900 shadow" title={picks[item.id] || undefined}>
                  <Icon name="edit" /> {(pickTags[item.id]?.length ?? 0) + (picks[item.id] ? 1 : 0)} {tr("yêu cầu", "requests")}
                </span>
              ) : null}
              {pop?.id === item.id && (
                <span key={pop.n} className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl text-white" aria-hidden>
                  <span className="animate-[moment-heart_0.8s_ease-out_forwards]"><Icon name="heart" className="fill-current" /></span>
                </span>
              )}
              <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/65 to-transparent px-3 pb-2.5 pt-10 text-white">
                <div className="pointer-events-auto min-w-0">
                  {showAuthor && item.author ? (
                    <Link href={`/studio/${item.author.username}`} className="flex items-center gap-1.5 hover:underline">
                      <Avatar name={item.author.displayName} url={item.author.avatarUrl} size={22} />
                      <span className="truncate text-sm font-semibold">{item.author.displayName}</span>
                    </Link>
                  ) : (
                    item.caption && <p className="truncate text-sm font-semibold">{item.caption}</p>
                  )}
                </div>
                {canLike && (
                  <button
                    type="button"
                    onClick={() => like(item)}
                    aria-pressed={isLiked}
                    aria-label={isLiked ? tr("Bỏ thích", "Unlike") : tr("Thả tim", "Like")}
                    className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-sm backdrop-blur transition active:scale-90"
                  >
                    <span className={isLiked ? "text-rose-400" : ""}><Icon name="heart" className={isLiked ? "fill-current" : ""} /></span>
                    <span className="tabular-nums">{countOf(item)}</span>
                  </button>
                )}
              </figcaption>
            </figure>
          );
        })}
      </div>
      </section>
      ))}
      </div>

      {proofing && (pickCount > 0 || locked) && (
        <SubmitBar
          count={pickCount}
          limit={pickLimit}
          locked={locked}
          guestName={guestName}
          onName={setGuestName}
          onSubmit={submit}
        />
      )}

      {toast && (
        <div key={toast.n} role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] flex justify-center px-4">
          <p className="rounded-2xl bg-stone-900 px-4 py-2.5 text-center text-sm font-medium text-white shadow-xl">{toast.text}</p>
        </div>
      )}

      {open && (
        <Lightbox
          items={open.items}
          start={open.index}
          onClose={closePhoto}
          onLeave={showInGrid}
          likedIds={liked}
          countOf={countOf}
          onLike={like}
          canLike={canLike}
          savedIds={saved}
          onSave={loggedIn ? save : undefined}
          allowDownload={allowDownload}
          onDelete={canDelete ? removePhoto : undefined}
          editHref={canDelete ? editHref : undefined}
          printHref={printHref}
          proofing={
            proofing
              ? { picks, tags: pickTags, locked, counter: pickLimit ? `${pickCount}/${pickLimit}` : String(pickCount), onPick: pick, onNote: saveNote }
              : undefined
          }
        />
      )}
    </>
  );
}

type ProofingPanelProps = {
  mediaId: string;
  picked: boolean;
  note: string;
  tags: string[];
  locked: boolean;
  /** "12/60" hoặc "12" */
  counter: string;
  onPick: () => void;
  onNote: (id: string, note: string, tags: string[]) => Promise<boolean>;
};

type LightboxProps = {
  items: GalleryItem[];
  start: number;
  onClose: () => void;
  /** Khung đã đóng, đang dừng ở ảnh nào */
  onLeave: (id: string) => void;
  likedIds: Set<string>;
  countOf: (item: GalleryItem) => number;
  onLike: (item: GalleryItem) => void;
  canLike: boolean;
  savedIds: Set<string>;
  /** undefined = chưa đăng nhập: nút Lưu dẫn tới trang đăng nhập */
  onSave?: (id: string) => void;
  allowDownload: boolean;
  /** Chỉ có khi người xem được xóa ảnh */
  onDelete?: (item: GalleryItem) => Promise<void>;
  editHref?: string;
  printHref?: string;
  proofing?: {
    picks: Record<string, string>;
    tags: Record<string, string[]>;
    locked: boolean;
    counter: string;
    onPick: (id: string) => void;
    onNote: ProofingPanelProps["onNote"];
  };
};

const WIDE = "(min-width: 1024px)";
const subscribeWide = (cb: () => void) => {
  const q = window.matchMedia(WIDE);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);

const BAR_BUTTON = "flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-white/15 px-3 text-sm font-semibold transition active:scale-95";
const ARROW = "absolute top-1/2 z-10 hidden size-12 -translate-y-1/2 place-content-center rounded-full bg-white/10 text-2xl text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-0 sm:grid";

/**
 * Xem ảnh toàn màn hình. Phần vuốt / phóng to là `mountPhotoStage` (DOM thuần); vị trí ảnh nằm ở đây,
 * nên chuyển ảnh không vẽ lại cả lưới phía sau.
 * Máy tính: thông tin ở cột phải. Điện thoại: ảnh phủ kín màn hình, thanh nút phía dưới, thông tin mở thành tấm trượt.
 */
function Lightbox({ items, start, onClose, onLeave, likedIds, countOf, onLike, canLike, savedIds, onSave, allowDownload, onDelete, editHref, printHref, proofing }: LightboxProps) {
  const [at, setIndex] = useState(start);
  // Vừa xóa ảnh cuối thì danh sách ngắn đi trước khi khung xem ảnh báo vị trí mới
  const index = Math.min(at, items.length - 1);
  const [deleting, setDeleting] = useState(false);
  const item = items[index];
  const rows = metaRows(item.metadata);
  const path = usePathname();
  const tr = useTr();
  const wide = useWide();
  const box = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(null);
  // Đang so sánh trước / sau cho ảnh nào (chuyển ảnh là tự tắt)
  const [compareId, setCompareId] = useState<string | null>(null);
  const compare = !!item.before && compareId === item.id;
  /** Điện thoại: tấm thông tin đang mở */
  const [sheet, setSheet] = useState(false);
  /** Điện thoại: chạm vào ảnh để ẩn / hiện các nút */
  const [bare, setBare] = useState(false);
  const liked = likedIds.has(item.id);
  const saved = savedIds.has(item.id);
  const picked = !!proofing && item.id in proofing.picks;
  const loginHref = `/login?next=${encodeURIComponent(path)}`;

  const onTap = useEffectEvent((e: { outside: boolean; mouse: boolean }) => {
    if (sheet) setSheet(false);
    else if (!e.mouse) setBare((v) => !v);
    else if (e.outside) onClose();
  });
  const close = useEffectEvent(onClose);
  const leave = useEffectEvent(() => onLeave(item.id));
  const retryLabel = tr("Ảnh chưa tải được, bấm để thử lại", "Photo didn't load, tap to retry");
  const photos = useMemo(() => items.map((i) => ({ id: i.id, width: i.width, height: i.height, thumb: studioMediaUrl(i.id, "thumb", i.v), full: studioMediaUrl(i.id, "preview", i.v), alt: i.caption ?? "" })), [items]);
  const mount = useEffectEvent((el: HTMLElement) =>
    mountPhotoStage(el, {
      photos,
      index: start,
      padding: wide ? 24 : 0,
      retryLabel,
      onIndex: setIndex,
      onClose: () => close(),
      onTap: (e) => onTap(e),
    }),
  );
  useEffect(() => {
    const s = mount(holder.current!);
    stage.current = s;
    return () => {
      stage.current = null;
      s.destroy();
    };
  }, []);
  useEffect(() => stage.current?.setPhotos(photos), [photos]);

  useEffect(() => {
    const unlock = lockScroll();
    const back = document.activeElement;
    box.current?.focus({ preventScroll: true });
    return () => {
      unlock();
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
      leave();
    };
  }, []);

  // Đếm lượt xem ảnh khi người xem dừng ở ảnh này 1,5 giây (server bỏ qua chủ album và lượt trùng trong ngày)
  useEffect(() => {
    const t = setTimeout(() => sendView({ mediaId: item.id }), 1500);
    return () => clearTimeout(t);
  }, [item.id]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    // Đang gõ ghi chú / bình luận thì phím mũi tên không chuyển ảnh
    if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.key === "Escape") {
      if (sheet && !wide) setSheet(false);
      else onClose();
    } else if (e.key === "ArrowLeft") stage.current?.go(index - 1);
    else if (e.key === "ArrowRight") stage.current?.go(index + 1);
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const hide = bare && !wide && !sheet ? "pointer-events-none opacity-0" : "";

  const details = (
    <>
      {item.author && (
        <Link href={`/studio/${item.author.username}`} className="flex items-center gap-2.5 hover:underline">
          <Avatar name={item.author.displayName} url={item.author.avatarUrl} size={36} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{item.author.displayName}</span>
            <span className="block text-xs text-white/70">{tr(ROLE_LABEL[item.author.role], ROLE_LABEL_EN[item.author.role])}</span>
          </span>
        </Link>
      )}
      {item.caption && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/90">{item.caption}</p>}
      {item.album && (
        <Link href={item.album.href} className="mt-2 inline-block text-xs text-white/70 hover:underline">
          Album: {item.album.title} <Icon name="arrowRight" />
        </Link>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {canLike && (
          <button
            type="button"
            onClick={() => onLike(item)}
            aria-pressed={liked}
            className="flex items-center gap-1.5 rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/25 active:scale-95"
          >
            <span className={liked ? "text-rose-400" : ""}><Icon name="heart" className={liked ? "fill-current" : ""} /></span>
            <span className="tabular-nums">{countOf(item)}</span>
          </button>
        )}
        {onSave ? (
          <button
            type="button"
            onClick={() => onSave(item.id)}
            aria-pressed={saved}
            className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/25 active:scale-95"
          >
            {saved ? tr("Đã lưu", "Saved") : tr("Lưu", "Save")}
          </button>
        ) : (
          <Link href={loginHref} className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25">
            <Icon name="bookmark" /> {tr("Lưu", "Save")}
          </Link>
        )}
        {allowDownload && item.hasOriginal && (
          <a href={studioMediaUrl(item.id, "original")} download className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-stone-900 transition hover:bg-white/90">
            <Icon name="download" /> {tr("Tải bản gốc", "Download original")}
          </a>
        )}
        {printHref && (
          <Link href={`${printHref}?anh=${item.id}`} className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/25">
            <Icon name="printer" /> {tr("Đặt in ảnh này", "Print this photo")}
          </Link>
        )}
      </div>

      {proofing && (
        <ProofingPanel
          key={item.id}
          mediaId={item.id}
          picked={picked}
          note={proofing.picks[item.id] ?? ""}
          tags={proofing.tags[item.id] ?? []}
          locked={proofing.locked}
          counter={proofing.counter}
          onPick={() => proofing.onPick(item.id)}
          onNote={proofing.onNote}
        />
      )}

      {rows.length > 0 && (
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-white/5 p-4 text-sm">
          {rows.map((r) => (
            <div key={r.key} className={r.key === "camera" || r.key === "lens" ? "col-span-2" : ""}>
              <dt className="text-xs font-semibold text-white/60">{tr(r.label, r.en)}</dt>
              <dd className="mt-0.5 break-words font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <Comments key={`c-${item.id}`} mediaId={item.id} loginHref={loginHref} />

      {!!item.viewCount && (
        <p className="mt-4 text-xs text-white/50">
          {item.viewCount.toLocaleString(tr("vi-VN", "en-US"))} {tr("lượt xem", "views")}
        </p>
      )}
    </>
  );

  // Portal ra body: phần tử cha có transform (hiệu ứng của giao diện) làm "fixed" bám theo nó thay vì màn hình,
  // khiến khung không phủ hết, header đè lên và ảnh tràn ra ngoài
  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal
      aria-label={item.caption ?? tr("Xem ảnh", "View photo")}
      className="fixed inset-0 z-[100] flex overflow-hidden bg-[#0c0a09] text-white outline-none"
    >
      <div className="relative min-w-0 flex-1">
        <div ref={holder} className="absolute inset-0" style={{ opacity: "var(--stage-fade, 1)" }} />
        {compare && item.before && (
          <div className="absolute inset-0 bg-[#0c0a09]">
            <BeforeAfter key={item.id} id={item.id} v={item.v} version={item.before} width={item.width} height={item.height} />
          </div>
        )}

        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/60 to-transparent px-3 pb-8 transition-opacity duration-200 sm:px-5 ${hide}`}
          style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
        >
          <span className="text-sm font-semibold tabular-nums [text-shadow:0_1px_3px_rgb(0_0_0/.6)]" aria-live="polite">
            {index + 1} / {items.length}
          </span>
          {item.before && (
            <button
              type="button"
              aria-pressed={compare}
              onClick={() => setCompareId(compare ? null : item.id)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold shadow backdrop-blur transition ${hide ? "" : "pointer-events-auto"} ${
                compare ? "bg-white text-stone-900" : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {compare ? tr("Xem ảnh đã chỉnh", "Show edited") : tr("So sánh trước / sau", "Compare before / after")}
            </button>
          )}
          {editHref && (
            <Link href={`${editHref}?chinh=${item.id}`} className={`ml-auto flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 px-3.5 text-sm font-semibold backdrop-blur transition hover:bg-white/20 ${hide ? "" : "pointer-events-auto"}`}>
              <Icon name="sliders" /> {tr("Chỉnh", "Edit")}
            </Link>
          )}
          {onDelete && (
            <button
              type="button"
              aria-label={tr("Xóa ảnh", "Delete photo")}
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                await onDelete(item);
                setDeleting(false);
              }}
              className={`${editHref ? "" : "ml-auto"} flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 px-3.5 text-sm font-semibold backdrop-blur transition hover:bg-red-600 disabled:opacity-50 ${hide ? "" : "pointer-events-auto"}`}
            >
              <Icon name="trash" /> {deleting ? tr("Đang xóa…", "Deleting…") : tr("Xóa", "Delete")}
            </button>
          )}
          <button
            type="button"
            aria-label={tr("Đóng", "Close")}
            onClick={onClose}
            className={`${onDelete ? "" : "ml-auto"} grid shrink-0 size-11 place-content-center rounded-full bg-black/35 text-2xl leading-none backdrop-blur transition hover:bg-white/20 ${hide ? "" : "pointer-events-auto"}`}
          >
            ×
          </button>
        </div>

        <button type="button" aria-label={tr("Ảnh trước", "Previous photo")} disabled={index === 0} onClick={() => stage.current?.go(index - 1)} className={`${ARROW} left-3`}>
          <Icon name="back" />
        </button>
        <button type="button" aria-label={tr("Ảnh sau", "Next photo")} disabled={index === items.length - 1} onClick={() => stage.current?.go(index + 1)} className={`${ARROW} right-3`}>
          <Icon name="next" />
        </button>

        {!wide && (
          <div
            className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/75 to-transparent px-3 pt-10 transition-opacity duration-200 ${hide || "pointer-events-none"}`}
            style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}
          >
            {item.caption && <p className="mb-2.5 line-clamp-2 px-1 text-sm [text-shadow:0_1px_3px_rgb(0_0_0/.6)]">{item.caption}</p>}
            <div className={`flex items-center gap-2 ${hide ? "" : "pointer-events-auto"}`}>
              {canLike && (
                <button type="button" onClick={() => onLike(item)} aria-pressed={liked} aria-label={liked ? tr("Bỏ thích", "Unlike") : tr("Thả tim", "Like")} className={BAR_BUTTON}>
                  <span className={liked ? "text-rose-400" : ""}><Icon name="heart" className={liked ? "fill-current" : ""} /></span>
                  <span className="tabular-nums">{countOf(item)}</span>
                </button>
              )}
              {proofing && (!proofing.locked || picked) && (
                <button
                  type="button"
                  onClick={() => proofing.onPick(item.id)}
                  aria-pressed={picked}
                  className={`${BAR_BUTTON} min-w-0 flex-1 whitespace-nowrap ${picked ? "!bg-emerald-500" : ""}`}
                >
                  <Icon name="check" /> {picked ? tr("Đã chọn", "Picked") : tr("Chọn ảnh", "Pick")} <span className="font-normal opacity-80">{proofing.counter}</span>
                </button>
              )}
              <button type="button" onClick={() => setSheet(true)} aria-expanded={sheet} className={`${BAR_BUTTON} ml-auto whitespace-nowrap`}>
                <Icon name={proofing && !proofing.locked ? "edit" : "comment"} /> {proofing && !proofing.locked ? tr("Yêu cầu", "Retouch") : tr("Chi tiết", "Details")}
              </button>
            </div>
          </div>
        )}
      </div>

      {wide ? (
        <aside className="w-96 shrink-0 overflow-y-auto border-l border-white/10 bg-black/60 p-5">{details}</aside>
      ) : (
        sheet && (
          <>
            <button type="button" aria-label={tr("Đóng thông tin ảnh", "Close photo details")} onClick={() => setSheet(false)} className="absolute inset-0 z-20 bg-black/30" />
            <aside
              className="absolute inset-x-0 bottom-0 z-20 max-h-[72dvh] overflow-y-auto overscroll-contain rounded-t-3xl bg-stone-900 px-5 pt-3 shadow-2xl motion-safe:animate-[lb-sheet_.25s_cubic-bezier(.2,.8,.2,1)]"
              style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}
            >
              <button type="button" onClick={() => setSheet(false)} aria-label={tr("Thu gọn", "Collapse")} className="mx-auto -mt-1 mb-2 flex h-7 w-20 items-center justify-center">
                <span className="h-1 w-10 rounded-full bg-white/30" />
              </button>
              {details}
            </aside>
          </>
        )
      )}
    </div>,
    document.body,
  );
}

/**
 * Kéo so sánh trước / sau: ảnh đã chỉnh nằm dưới, ảnh trước khi chỉnh đè lên và bị cắt theo vị trí thanh kéo.
 * Khung tính cỡ bằng container query (vừa khít vùng ảnh, giữ tỉ lệ); kéo bằng chuột / ngón tay, phím mũi tên qua ô range.
 */
function BeforeAfter({ id, v, version, width, height }: { id: string; v?: string; version: string; width: number; height: number }) {
  const tr = useTr();
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const ratio = width / Math.max(1, height);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div className="absolute inset-3 flex items-center justify-center sm:inset-6" style={{ containerType: "size" }}>
      <div
        ref={box}
        className="relative cursor-ew-resize touch-none select-none overflow-hidden"
        style={{ width: `min(100cqw, calc(100cqh * ${ratio}))`, aspectRatio: `${width} / ${height}` }}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && move(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <img src={studioMediaUrl(id, "preview", v)} alt={tr("Sau khi chỉnh", "After")} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
        <img
          src={studioBeforeUrl(id, version)}
          alt={tr("Trước khi chỉnh", "Before")}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(0,0,0,0.5)]" style={{ left: `${pos}%` }} />
        <span
          className="pointer-events-none absolute top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-content-center rounded-full bg-white text-sm font-bold text-stone-800 shadow-lg"
          style={{ left: `${pos}%` }}
          aria-hidden
        >
          <Icon name="back" /><Icon name="next" />
        </span>
        <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">{tr("Trước", "Before")}</span>
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">{tr("Sau", "After")}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(pos)}
          onChange={(e) => setPos(Number(e.target.value))}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label={tr("Kéo để so sánh trước / sau", "Drag to compare before / after")}
          className="sr-only"
        />
      </div>
    </div>
  );
}

function ProofingPanel({ mediaId, picked, note, tags, locked, counter, onPick, onNote }: ProofingPanelProps) {
  const tr = useTr();
  const lang = useSiteLang();
  const [text, setText] = useState(note);
  const [chosen, setChosen] = useState(() => new Set(tags));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const save = async (t: string, set: Set<string>) => {
    setStatus("saving");
    setStatus((await onNote(mediaId, t, [...set])) ? "saved" : "error");
  };
  if (locked) {
    return (
      <div className="mt-5 rounded-2xl bg-emerald-500/10 p-4 text-sm ring-1 ring-emerald-400/30">
        <p className="font-semibold">{picked ? tr("✓ Ảnh bạn đã chọn", "✓ You picked this photo") : tr("Ảnh không được chọn", "Not picked")}</p>
        {picked && (tags.length > 0 || note) && (
          <p className="mt-1 text-white/80">{[...PICK_TAGS.filter((t) => tags.includes(t.key)).map((t) => (lang === "en" ? t.en : t.label)), note].filter(Boolean).join(" · ")}</p>
        )}
        <p className="mt-2 text-xs text-white/60">{tr("Bạn đã gửi lựa chọn cho studio nên không sửa được nữa.", "You already sent your picks to the studio, so they can no longer be changed.")}</p>
      </div>
    );
  }
  return (
    <div className="mt-5 rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-400/30">
      <button
        type="button"
        onClick={onPick}
        aria-pressed={picked}
        className={`w-full rounded-lg px-4 py-2 text-sm font-semibold transition ${picked ? "bg-emerald-500 text-white" : "bg-white/15 hover:bg-white/25"}`}
      >
        {picked ? tr("✓ Đã chọn ảnh này", "✓ Picked") : tr("Chọn ảnh này", "Pick this photo")} <span className="font-normal opacity-80">· {tr("đã chọn", "picked")} {counter}</span>
      </button>
      <p className="mt-3 text-xs font-semibold text-white/70">{tr("Yêu cầu chỉnh nhanh", "Quick retouch requests")}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {PICK_TAGS.map((t) => {
          const on = chosen.has(t.key);
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const next = new Set(chosen);
                if (on) next.delete(t.key);
                else next.add(t.key);
                setChosen(next);
                save(text, next);
              }}
              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition ${on ? "bg-amber-400 text-stone-900" : "bg-white/10 text-white/85 hover:bg-white/20"}`}
            >
              {on ? "✓ " : ""}
              {lang === "en" ? t.en : t.label}
            </button>
          );
        })}
      </div>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          save(text, chosen);
        }}
      >
        <label className="text-xs font-semibold text-white/70" htmlFor={`note-${mediaId}`}>
          {tr("Ghi chú thêm", "Extra note")}
        </label>
        <textarea
          id={`note-${mediaId}`}
          value={text}
          onChange={(e) => (setText(e.target.value), setStatus("idle"))}
          maxLength={500}
          rows={2}
          placeholder={tr("VD: cắt bớt phần trời, làm ấm màu…", "E.g. crop some sky, warmer colors…")}
          className="mt-1 w-full rounded-xl bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          <span className={status === "error" ? "text-red-300" : "text-white/60"}>
            {status === "saved"
              ? tr("Đã lưu ✓", "Saved ✓")
              : status === "error"
                ? tr("Chưa lưu được, thử lại", "Not saved, try again")
                : status === "saving"
                  ? tr("Đang lưu…", "Saving…")
                  : tr("Bấm yêu cầu hay lưu ghi chú sẽ tự chọn ảnh", "Adding a request or note picks the photo too")}
          </span>
          <button disabled={status === "saving"} className="rounded-md bg-white px-3 py-1 font-semibold text-stone-900 disabled:opacity-60">
            {tr("Lưu ghi chú", "Save note")}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Thanh dưới cùng khi khách đang chọn ảnh: số đã chọn / giới hạn, nút gửi (hỏi tên rồi chốt) */
function SubmitBar({
  count,
  limit,
  locked,
  guestName,
  onName,
  onSubmit,
}: {
  count: number;
  limit: number | null;
  locked: boolean;
  guestName: string;
  onName: (v: string) => void;
  onSubmit: (name: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const tr = useTr();
  const input = useRef<HTMLInputElement>(null);
  const full = !!limit && count >= limit;

  if (locked) {
    return (
      <div className="above-tabbar sticky bottom-4 z-30 mx-auto mt-6 flex max-w-xl items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xl">
        <span className="truncate"><Icon name="check" /> {tr(`Đã gửi ${count} ảnh · đã khóa`, `Sent ${count} photos · locked`)}</span>
      </div>
    );
  }
  if (asking) {
    return (
      <form
        className="above-tabbar sticky bottom-4 z-30 mx-auto mt-6 max-w-xl rounded-3xl bg-stone-900 p-4 text-sm text-white shadow-xl"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!guestName.trim()) return input.current?.focus();
          setBusy(true);
          if (await onSubmit(guestName)) setAsking(false);
          setBusy(false);
        }}
      >
        <p className="font-semibold">{tr(`Gửi ${count} ảnh cho studio?`, `Send ${count} photos to the studio?`)}</p>
        <p className="mt-0.5 text-xs text-white/70">{tr("Sau khi gửi, lựa chọn được khóa lại để studio bắt đầu chỉnh ảnh.", "After sending, your picks are locked so the studio can start editing.")}</p>
        <input
          ref={input}
          autoFocus
          value={guestName}
          onChange={(e) => onName(e.target.value)}
          maxLength={60}
          required
          placeholder={tr("Tên của bạn (VD: Ngọc - cô dâu)", "Your name (e.g. Anna - bride)")}
          aria-label={tr("Tên của bạn", "Your name")}
          className="mt-3 w-full rounded-lg bg-white/15 px-4 py-2 text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-white/40"
        />
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setAsking(false)} className="rounded-lg px-4 py-2 font-semibold text-white/80 hover:text-white">
            {tr("Để sau", "Later")}
          </button>
          <button disabled={busy} className="ml-auto rounded-lg bg-white px-5 py-2 font-semibold text-stone-900 disabled:opacity-60">
            {busy ? tr("Đang gửi…", "Sending…") : tr("✓ Gửi lựa chọn", "✓ Send picks")}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="above-tabbar sticky bottom-4 z-30 mx-auto mt-6 flex max-w-xl items-center gap-3 rounded-full bg-stone-900/95 py-2 pl-5 pr-2 text-sm text-white shadow-xl">
      <span className="min-w-0 flex-1">
        <span className={`block whitespace-nowrap font-semibold ${full ? "text-amber-300" : ""}`}>
          {tr("Đã chọn", "Picked")} {count}
          {limit ? `/${limit}` : ""} {tr("ảnh", "photos")}
        </span>
        {limit ? (
          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/20">
            <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${Math.min(100, (count / limit) * 100)}%` }} />
          </span>
        ) : null}
      </span>
      <button type="button" onClick={() => setAsking(true)} className="shrink-0 whitespace-nowrap rounded-lg bg-white px-4 py-2 font-semibold text-stone-900">
        {tr("Gửi lựa chọn", "Send picks")} <Icon name="next" />
      </button>
    </div>
  );
}

/** "vừa xong", "5 phút", "3 giờ", "2 ngày", rồi tới ngày cụ thể (như Facebook) */
function timeAgo(iso: string, lang: "vi" | "en") {
  const sec = (Date.now() - new Date(iso).getTime()) / 1000;
  const en = lang === "en";
  if (sec < 60) return en ? "just now" : "vừa xong";
  if (sec < 3600) return `${Math.floor(sec / 60)}${en ? "m" : " phút"}`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}${en ? "h" : " giờ"}`;
  if (sec < 7 * 86400) return `${Math.floor(sec / 86400)}${en ? "d" : " ngày"}`;
  return new Date(iso).toLocaleDateString(en ? "en-US" : "vi-VN");
}

type CommentsData = { comments: Comment[]; loggedIn: boolean; canModerate: boolean };

/** Ô nhập bình luận / phản hồi; Enter gửi, Shift+Enter xuống dòng */
function CommentBox({
  initial = "",
  placeholder,
  autoFocus,
  pending,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  placeholder: string;
  autoFocus?: boolean;
  pending: boolean;
  onSubmit: (text: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const tr = useTr();
  const [text, setText] = useState(initial);
  const send = async () => {
    if (!text.trim() || pending) return;
    if (await onSubmit(text)) setText("");
  };
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => (e.preventDefault(), send())}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
        autoFocus={autoFocus}
        maxLength={500}
        rows={1}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-9 flex-1 resize-y rounded-2xl bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30"
      />
      {onCancel && (
        <button type="button" onClick={onCancel} className="pb-2 text-xs text-white/60 hover:text-white">
          {tr("Hủy", "Cancel")}
        </button>
      )}
      <button disabled={pending || !text.trim()} aria-label={tr("Gửi", "Send")} className="mb-0.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 disabled:opacity-40">
        {tr("Gửi", "Send")}
      </button>
    </form>
  );
}

function Comments({ mediaId, loginHref }: { mediaId: string; loginHref: string }) {
  const tr = useTr();
  const lang = useSiteLang();
  const [data, setData] = useState<CommentsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Đang trả lời luồng nào (id bình luận gốc) và chèn sẵn @tên ai */
  const [reply, setReply] = useState<{ rootId: string; mention: string } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [pending, start] = useTransition();

  useEffect(() => {
    let stop = false;
    // Lướt nhanh qua nhiều ảnh thì không gọi bình luận của từng ảnh, để đường truyền cho ảnh
    const t = setTimeout(() => {
      fetch(`/api/studio/media/${mediaId}/comments`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r)))
        .then((d) => !stop && setData(d))
        .catch(() => !stop && setFailed(true));
    }, 350);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [mediaId]);

  if (failed) return null;

  const send = (text: string, replyToId?: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        setError(null);
        const r = await addStudioComment(mediaId, text, replyToId).catch(() => null);
        if (!r || !r.ok) {
          setError(r && !r.ok ? r.error : tr("Chưa gửi được, thử lại", "Could not send, try again"));
          return resolve(false);
        }
        setData((d) => (d ? { ...d, comments: [...d.comments, r.comment] } : d));
        if (r.comment.parentId) {
          const root = r.comment.parentId;
          setExpanded((prev) => new Set(prev).add(root));
          setReply(null);
        }
        resolve(true);
      })
    );

  const setHidden = (id: string, hidden: boolean) =>
    start(async () => {
      const r = await hideStudioComment(id, hidden).catch(() => null);
      if (r?.ok) setData((d) => (d ? { ...d, comments: d.comments.map((c) => (c.id === id ? { ...c, hidden } : c)) } : d));
    });

  const startReply = (rootId: string, author: string) => {
    if (!data?.loggedIn) return;
    setReply({ rootId, mention: `@${author} ` });
    setExpanded((prev) => new Set(prev).add(rootId));
  };

  const comments = data?.comments ?? [];
  const ids = new Set(comments.map((c) => c.id));
  // Phản hồi mà bình luận gốc không còn trong danh sách thì hiện như bình luận gốc
  const roots = comments.filter((c) => !c.parentId || !ids.has(c.parentId));
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);
  const visibleCount = comments.filter((c) => !c.hidden).length;
  // Tên dài trước để "@Tuấn Anh" không bị khớp nhầm thành "@Tuấn"
  const authorNames = [...new Set(comments.map((c) => c.author.name))].sort((x, y) => y.length - x.length);

  const bubble = (c: Comment, rootId: string, small = false) => (
    <div className={`flex gap-2 ${c.hidden ? "opacity-50" : ""}`}>
      <Avatar name={c.author.name} url={c.author.avatar} size={small ? 24 : 30} />
      <div className="min-w-0 flex-1">
        <div className="inline-block max-w-full rounded-2xl bg-white/10 px-3 py-2 text-white">
          {c.author.username ? (
            <Link href={`/studio/${c.author.username}`} className="block text-xs font-semibold hover:underline">
              {c.author.name}
            </Link>
          ) : (
            <span className="block text-xs font-semibold">{c.author.name}</span>
          )}
          <p className="whitespace-pre-line break-words text-sm text-white/90">
            {(() => {
              // "@Tên " ở đầu phản hồi (form chèn sẵn khi bấm Trả lời) được tô như thẻ tên của Facebook
              const name = authorNames.find((n) => c.body.startsWith(`@${n} `) || c.body === `@${n}`);
              if (!name) return c.body;
              return (
                <>
                  <span className="font-semibold text-sky-300">@{name}</span>
                  {c.body.slice(name.length + 1)}
                </>
              );
            })()}
          </p>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-3 px-2 text-[11px] font-semibold text-white/55">
          <time dateTime={c.createdAt} title={new Date(c.createdAt).toLocaleString(lang === "en" ? "en-US" : "vi-VN")}>
            {timeAgo(c.createdAt, lang)}
          </time>
          {data?.loggedIn && !c.hidden ? (
            <button type="button" onClick={() => startReply(rootId, c.author.name)} className="hover:text-white">
              {tr("Trả lời", "Reply")}
            </button>
          ) : (
            !data?.loggedIn && (
              <Link href={loginHref} className="hover:text-white">
                {tr("Trả lời", "Reply")}
              </Link>
            )
          )}
          {data?.canModerate && (
            <button type="button" onClick={() => setHidden(c.id, !c.hidden)} className="hover:text-white">
              {c.hidden ? tr("Hiện lại", "Show") : tr("Ẩn", "Hide")}
            </button>
          )}
          {c.hidden && <span className="text-amber-300">{tr("Đã ẩn", "Hidden")}</span>}
        </p>
      </div>
    </div>
  );

  return (
    <section className="mt-6 border-t border-white/10 pt-4" aria-label={tr("Bình luận", "Comments")}>
      <h3 className="text-sm font-semibold">{tr("Bình luận", "Comments")} {data ? `(${visibleCount})` : ""}</h3>
      {!data ? (
        <p className="mt-2 text-xs text-white/50">{tr("Đang tải…", "Loading…")}</p>
      ) : (
        <>
          <ul className="mt-3 space-y-3">
            {roots.map((c) => {
              const replies = repliesOf(c.id);
              const open = expanded.has(c.id) || replies.length <= 1;
              return (
                <li key={c.id}>
                  {bubble(c, c.id)}
                  {(replies.length > 0 || reply?.rootId === c.id) && (
                    <div className="ml-10 mt-2 space-y-2 border-l border-white/10 pl-3">
                      {open ? (
                        replies.map((r) => <div key={r.id}>{bubble(r, c.id, true)}</div>)
                      ) : (
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => new Set(prev).add(c.id))}
                          className="text-xs font-semibold text-white/70 hover:text-white"
                        >
                          ↳ {tr(`Xem ${replies.length} phản hồi`, `View ${replies.length} replies`)}
                        </button>
                      )}
                      {reply?.rootId === c.id && (
                        <CommentBox
                          key={reply.mention}
                          initial={reply.mention}
                          placeholder={`${tr("Trả lời", "Reply to")} ${c.author.name}…`}
                          autoFocus
                          pending={pending}
                          onSubmit={(text) => send(text, c.id)}
                          onCancel={() => setReply(null)}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
          <div className="mt-3">
            {data.loggedIn ? (
              <CommentBox placeholder={tr("Viết bình luận…", "Write a comment…")} pending={pending} onSubmit={(text) => send(text)} />
            ) : (
              <Link href={loginHref} className="inline-block text-xs font-semibold text-white/80 underline hover:text-white">
                {tr("Đăng nhập để bình luận", "Log in to comment")}
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}
