"use client";
/* eslint-disable @next/next/no-img-element -- ảnh xem trước là blob: cục bộ */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { createFeedPost, discardFeedVideo, finishFeedVideoUpload, startFeedVideoUpload, updateFeedPost } from "@/app/actions/community";
import { STUDIO_LIMITS } from "@/lib/studio-tags";
import { UPLOAD_VIDEO_ACCEPT, formatDuration, uploadVideoExt } from "@/lib/studio-video";
import { Aborted, probeVideo, runVideoUpload } from "@/lib/video-upload-client";
import { COMMUNITY_LIMITS, COMMUNITY_TOPICS, type FeedExif } from "@/lib/community";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

/** Ngoài React: đọc ngôn ngữ giao diện từ <html data-lang> */
const pick = (vi: string, en: string) => (document.documentElement.dataset.lang === "en" ? en : vi);

type Kind = "WORK" | "DISCUSSION";
type Item = { local: string; preview: string; id?: string; error?: string };
/** Video của bài (tối đa 1): đang tải (chưa có id), xong (id), lỗi */
type VideoItem = { id?: string; poster: string | null; name: string; size: number; sent: number; durationSec: number | null; error?: string; warn?: string };

/** Trên ~4MB máy chủ (Vercel) từ chối request, nên ảnh lớn được thu nhỏ trên trình duyệt trước khi gửi */
const SEND_LIMIT = 4 * 1024 * 1024;
const MAX_EDGE = 3000;

async function readExif(file: File): Promise<FeedExif> {
  try {
    const exifr = (await import("exifr")).default;
    const p = await exifr.parse(file, ["Make", "Model", "LensModel", "FocalLength", "FNumber", "ExposureTime", "ISO"]);
    if (!p) return {};
    const e: FeedExif = {};
    const camera = [p.Make, p.Model].filter(Boolean).join(" ").trim();
    if (camera) e.camera = camera;
    if (p.LensModel) e.lens = String(p.LensModel);
    if (p.FocalLength) e.focalLength = `${Math.round(p.FocalLength)}mm`;
    if (p.FNumber) e.fNumber = `f/${p.FNumber}`;
    if (p.ExposureTime > 0) e.shutter = p.ExposureTime >= 1 ? `${p.ExposureTime}s` : `1/${Math.round(1 / p.ExposureTime)}s`;
    if (p.ISO) e.iso = `ISO ${p.ISO}`;
    return e;
  } catch {
    return {};
  }
}

async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.92, 0.85, 0.75]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= SEND_LIMIT) return blob;
  }
  throw new Error(pick("Ảnh quá lớn, hãy thử ảnh nhỏ hơn", "The photo is too large, try a smaller one"));
}

async function upload(file: File): Promise<string> {
  const form = new FormData();
  if (file.size > SEND_LIMIT) {
    const [blob, exif] = await Promise.all([shrink(file), readExif(file)]);
    form.set("file", blob, "anh.jpg");
    form.set("exif", JSON.stringify(exif));
  } else {
    form.set("file", file);
  }
  const res = await fetch("/api/cong-dong/images", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !data.id) throw new Error(data.error ?? pick("Tải ảnh thất bại, thử lại nhé", "Upload failed, please try again"));
  return data.id;
}

/** hasProfile: Studio nhiếp ảnh gia / họa sĩ (đăng tác phẩm); hasStudio: có bất kỳ hồ sơ Studio nào (đăng video, tính vào dung lượng Studio) */
export type ComposerViewer = { name: string; avatarUrl: string | null; hasProfile: boolean; hasStudio?: boolean };

export function Composer({ viewer, defaultKind }: { viewer: ComposerViewer; defaultKind: Kind }) {
  const [open, setOpen] = useState<Kind | null>(null);
  const [round, setRound] = useState(0);
  const [posted, setPosted] = useState<string | null>(null);
  const tr = useTr();

  return (
    <div className="cd-card p-4 sm:p-5">
      {posted && (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {tr("Đã đăng bài.", "Posted.")}{" "}
          <Link href={`/community/${posted}`} className="font-semibold underline">
            {tr("Xem bài", "View post")}
          </Link>
        </p>
      )}
      {open ? (
        <ComposerForm
          key={round}
          viewer={viewer}
          initialKind={open}
          onCancel={() => setOpen(null)}
          onPosted={(id) => {
            setPosted(id);
            setOpen(null);
            setRound((r) => r + 1);
          }}
        />
      ) : (
        <div className="flex items-center gap-3">
          <Avatar name={viewer.name} url={viewer.avatarUrl} />
          <button
            type="button"
            onClick={() => {
              setPosted(null);
              setOpen(defaultKind);
            }}
            className="flex-1 rounded-lg border border-stone-200 bg-stone-100 px-4 py-2.5 text-left text-sm text-stone-500 transition hover:border-rose-300"
          >
            {defaultKind === "WORK" ? tr("Chia sẻ tác phẩm mới của bạn…", "Share your latest work…") : tr("Bạn muốn hỏi hoặc bàn luận điều gì?", "What would you like to ask or discuss?")}
          </button>
        </div>
      )}
      {!open && (
        <div className="mt-3 flex gap-2 border-t border-stone-200 pt-3 text-sm font-semibold">
          <button type="button" onClick={() => (setPosted(null), setOpen("WORK"))} className="cd-tool">
            <Icon name="image" /> {tr("Đăng tác phẩm", "Post work")}
          </button>
          <button type="button" onClick={() => (setPosted(null), setOpen("DISCUSSION"))} className="cd-tool">
            <Icon name="comment" /> {tr("Mở bàn luận", "Start a discussion")}
          </button>
        </div>
      )}
    </div>
  );
}

export function Avatar({ name, url, size = "md" }: { name: string; url: string | null; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  return url ? (
    <img src={url} alt="" className={`${cls} shrink-0 rounded-full object-cover ring-1 ring-stone-200`} />
  ) : (
    <span className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-rose-600 font-bold text-white`}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

export type EditData = { id: string; kind: Kind; title: string; body: string; topic: string; images: { id: string; url: string }[]; video?: { id: string; poster: string | null; durationSec: number | null } | null };

/** Sửa bài đã đăng: cùng khung soạn, lưu xong về trang bài */
export function EditPostForm({ post, viewer }: { post: EditData; viewer: ComposerViewer }) {
  const router = useRouter();
  return (
    <div className="cd-card p-4 sm:p-5">
      <ComposerForm
        viewer={viewer}
        initialKind={post.kind}
        edit={post}
        onCancel={() => router.push(`/community/${post.id}`)}
        onPosted={(id) => router.push(`/community/${id}`)}
      />
    </div>
  );
}

function ComposerForm({
  viewer,
  initialKind,
  edit,
  onCancel,
  onPosted,
}: {
  viewer: ComposerViewer;
  initialKind: Kind;
  edit?: EditData;
  onCancel: () => void;
  onPosted: (id: string) => void;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const tr = useTr();
  const en = useSiteLang() === "en";
  const [items, setItems] = useState<Item[]>(() => edit?.images.map((i) => ({ local: i.id, preview: i.url, id: i.id })) ?? []);
  const [state, action, pending] = useActionState<FormState, FormData>(edit ? updateFeedPost : createFeedPost, {});
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [video, setVideo] = useState<VideoItem | null>(() =>
    edit?.video ? { id: edit.video.id, poster: edit.video.poster, name: "", size: 0, sent: 0, durationSec: edit.video.durationSec } : null,
  );
  const videoAbort = useRef<AbortController | null>(null);
  const max = kind === "WORK" ? COMMUNITY_LIMITS.workImages : COMMUNITY_LIMITS.discussionImages;
  const videoUploading = !!video && !video.id && !video.error;
  const uploading = items.some((i) => !i.id && !i.error) || videoUploading;
  const ready = items.filter((i) => i.id);
  const v = state.values ?? {};
  const err = (k: string) => state.errors?.[k]?.[0];

  useEffect(() => {
    if (state.ok && state.message) onPosted(state.message);
  }, [state, onPosted]);

  // Thu hồi ảnh xem trước khi đóng khung soạn
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((i) => i.preview.startsWith("blob:") && URL.revokeObjectURL(i.preview)), []);

  // Đóng khung soạn khi video đang tải: dừng lượt tải (runVideoUpload tự trả lại dung lượng)
  useEffect(() => () => videoAbort.current?.abort(), []);
  // Đang tải video mà đóng tab: hỏi lại
  useEffect(() => {
    if (!videoUploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [videoUploading]);

  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    if (!uploadVideoExt(file.name, file.type)) return setVideo({ poster: null, name: file.name, size: file.size, sent: 0, durationSec: null, error: tr("Chỉ nhận video MP4, MOV hoặc WebM", "Only MP4, MOV or WebM videos") });
    if (file.size > STUDIO_LIMITS.MAX_VIDEO_BYTES) {
      return setVideo({ poster: null, name: file.name, size: file.size, sent: 0, durationSec: null, error: tr("Video quá lớn (tối đa 1GB). Hãy xuất bản nhẹ hơn, VD 1080p H.264.", "The video is too large (1GB max). Export a lighter version, e.g. 1080p H.264.") });
    }
    const ctrl = new AbortController();
    videoAbort.current = ctrl;
    setVideo({ poster: null, name: file.name, size: file.size, sent: 0, durationSec: null });
    const meta = await probeVideo(file);
    if (ctrl.signal.aborted) return;
    const poster = meta.poster ? URL.createObjectURL(meta.poster) : null;
    const warn = meta.unplayable
      ? tr("Trình duyệt không mở được video này (thường là HEVC / H.265 của iPhone): nhiều người sẽ không xem được. Nên xuất lại bằng H.264.", "Your browser cannot open this video (often iPhone HEVC / H.265), so many people will not be able to play it. Re-export it as H.264.")
      : undefined;
    setVideo((v) => v && { ...v, poster, durationSec: meta.duration, warn });
    try {
      const id = await runVideoUpload({
        file,
        poster: meta.poster,
        start: () => startFeedVideoUpload({ fileName: file.name, size: file.size, type: file.type, durationSec: meta.duration, width: meta.width, height: meta.height }),
        posterUrl: (vid) => `/api/cong-dong/videos/${vid}/poster`,
        finish: finishFeedVideoUpload,
        discard: discardFeedVideo,
        onProgress: (sent) => setVideo((v) => v && { ...v, sent }),
        signal: ctrl.signal,
        networkError: (d) => tr(`Không tải được video (${d}). Kiểm tra mạng rồi thử lại.`, `Could not upload the video (${d}). Check your connection and try again.`),
      });
      setVideo((v) => v && { ...v, id, sent: v.size });
    } catch (e) {
      if (e instanceof Aborted) return;
      setVideo((v) => v && { ...v, error: e instanceof Error && e.message ? e.message : tr("Chưa tải được video, thử lại sau", "Could not upload the video, try again later") });
    } finally {
      if (videoAbort.current === ctrl) videoAbort.current = null;
    }
  };

  const removeVideo = () => {
    videoAbort.current?.abort();
    if (video?.poster?.startsWith("blob:")) URL.revokeObjectURL(video.poster);
    // Video vừa tải mà chưa đăng: xóa ngay trên máy chủ; video cũ của bài sửa thì chỉ bỏ khi bấm Lưu
    if (video?.id && video.id !== edit?.video?.id) void discardFeedVideo(video.id);
    setVideo(null);
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const room = max - items.filter((i) => !i.error).length;
    const picked = [...files].filter((f) => f.type.startsWith("image/")).slice(0, Math.max(0, room));
    const added = picked.map((f) => ({ local: crypto.randomUUID(), preview: URL.createObjectURL(f), file: f }));
    setItems((xs) => [...xs, ...added.map(({ local, preview }) => ({ local, preview }))]);
    // Tải lần lượt để không vượt giới hạn tốc độ và giữ đúng thứ tự
    for (const a of added) {
      try {
        const id = await upload(a.file);
        setItems((xs) => xs.map((x) => (x.local === a.local ? { ...x, id } : x)));
      } catch (e) {
        setItems((xs) => xs.map((x) => (x.local === a.local ? { ...x, error: e instanceof Error ? e.message : tr("Tải ảnh thất bại", "Upload failed") } : x)));
      }
    }
  };

  const remove = (local: string) =>
    setItems((xs) => {
      const x = xs.find((i) => i.local === local);
      if (x?.preview.startsWith("blob:")) URL.revokeObjectURL(x.preview);
      return xs.filter((i) => i.local !== local);
    });

  const move = (local: string, d: -1 | 1) =>
    setItems((xs) => {
      const i = xs.findIndex((x) => x.local === local);
      const j = i + d;
      if (i < 0 || j < 0 || j >= xs.length) return xs;
      const next = [...xs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const blockedWork = !edit && kind === "WORK" && !viewer.hasProfile;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      {edit && <input type="hidden" name="id" value={edit.id} />}
      <input type="hidden" name="images" value={ready.map((i) => i.id).join(",")} />
      <input type="hidden" name="video" value={video?.id ?? ""} />

      <div className="flex items-center justify-between gap-3">
        {edit ? (
          <p className="text-sm font-semibold text-stone-900"><Icon name="edit" /> {kind === "WORK" ? tr("Sửa tác phẩm", "Edit work") : tr("Sửa bài bàn luận", "Edit discussion")}
          </p>
        ) : (
          <div className="inline-flex rounded-full border border-stone-200 p-1 text-sm font-semibold" role="radiogroup" aria-label={tr("Kiểu bài đăng", "Post type")}>
            {(
              [
                ["WORK", tr("Tác phẩm", "Work")],
                ["DISCUSSION", tr("Bàn luận", "Discussion")],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-lg px-4 py-1.5 transition ${kind === k ? "bg-rose-500 text-white" : "text-stone-500 hover:text-stone-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button type="button" onClick={onCancel} className="text-sm text-stone-500 hover:text-stone-900">
          {tr("Hủy", "Cancel")}
        </button>
      </div>

      {blockedWork ? (
        <div className="rounded-2xl border border-dashed border-stone-200 p-6 text-center text-sm text-stone-500">
          <p className="font-semibold text-stone-900">{tr("Đăng tác phẩm dành cho nhiếp ảnh gia và họa sĩ", "Posting work is for photographers and artists")}</p>
          <p className="mt-1">
            {tr(
              "Tạo hồ sơ Studio miễn phí để đăng tác phẩm, có trang portfolio và giao ảnh cho khách.",
              "Create a free Studio profile to post work, get a portfolio page and deliver photos to clients.",
            )}
          </p>
          <Link href="/dashboard/studio" className="btn-primary mt-4">
            {tr("Tạo Studio", "Create a Studio")}
          </Link>
          <p className="mt-3">
            {tr("Hoặc", "Or")}{" "}
            <button type="button" className="font-semibold text-rose-600 underline" onClick={() => setKind("DISCUSSION")}>
              {tr("mở một bài bàn luận", "start a discussion")}
            </button>
          </p>
        </div>
      ) : (
        <>
          {kind === "DISCUSSION" && (
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-stone-500">{tr("Chủ đề", "Topic")}</span>
              <select name="topic" defaultValue={v.topic ?? edit?.topic ?? ""} required className="field-input text-sm">
                <option value="" disabled>
                  {tr("Chọn chủ đề…", "Choose a topic…")}
                </option>
                {COMMUNITY_TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {en ? t.en : t.label}
                  </option>
                ))}
              </select>
              {err("topic") && <span className="mt-1 block text-xs text-red-600">{err("topic")}</span>}
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-500">{kind === "WORK" ? tr("Tên tác phẩm (không bắt buộc)", "Title (optional)") : tr("Tiêu đề", "Title")}</span>
            <input
              name="title"
              defaultValue={v.title ?? edit?.title}
              required={kind === "DISCUSSION"}
              minLength={kind === "DISCUSSION" ? COMMUNITY_LIMITS.title[0] : undefined}
              maxLength={COMMUNITY_LIMITS.title[1]}
              placeholder={
                kind === "WORK"
                  ? tr("Ví dụ: Hoàng hôn Tam Cốc", "E.g. Sunset over Tam Coc")
                  : tr("Ví dụ: Chụp ngược sáng ngoài trời nên đo sáng thế nào?", "E.g. How should I meter for backlit outdoor shots?")
              }
              className="field-input text-sm"
            />
            {err("title") && <span className="mt-1 block text-xs text-red-600">{err("title")}</span>}
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-500">{kind === "WORK" ? tr("Lời giới thiệu", "Caption") : tr("Nội dung", "Text")}</span>
            <textarea
              name="body"
              defaultValue={v.body ?? edit?.body}
              rows={kind === "WORK" ? 3 : 6}
              required={kind === "DISCUSSION"}
              maxLength={kind === "WORK" ? COMMUNITY_LIMITS.caption : COMMUNITY_LIMITS.body[1]}
              placeholder={
                kind === "WORK"
                  ? tr("Câu chuyện phía sau tác phẩm, chất liệu, cách chụp…", "The story behind it, materials, how it was shot…")
                  : tr("Trình bày câu hỏi hoặc ý kiến của bạn…", "Describe your question or opinion…")
              }
              className="field-input resize-y text-sm"
            />
            {err("body") && <span className="mt-1 block text-xs text-red-600">{err("body")}</span>}
          </label>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-stone-500">
              <span>
                {kind === "WORK" ? (video ? tr("Ảnh tác phẩm (không bắt buộc khi có video)", "Photos (optional with a video)") : tr("Ảnh tác phẩm", "Photos")) : tr("Ảnh (không bắt buộc)", "Photos (optional)")} · {items.filter((i) => !i.error).length}/{max}
              </span>
              <span className="font-normal">{tr("Ảnh đầu tiên là ảnh bìa", "The first photo is the cover")}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {items.map((it, i) => (
                <div key={it.local} className="group relative aspect-square overflow-hidden rounded-xl bg-stone-100 ring-1 ring-stone-200">
                  <img src={it.preview} alt="" className={`h-full w-full object-cover ${it.id ? "" : "opacity-40"}`} />
                  {!it.id && !it.error && <span className="absolute inset-0 grid place-content-center text-xs font-semibold text-white">{tr("Đang tải…", "Uploading…")}</span>}
                  {it.error && <span className="absolute inset-0 grid place-content-center bg-black/60 p-2 text-center text-[11px] font-semibold text-red-300">{it.error}</span>}
                  <div className="absolute inset-x-1 top-1 flex justify-between">
                    <span className="flex gap-1">
                      {i > 0 && (
                        <button type="button" aria-label={tr("Đưa lên trước", "Move earlier")} onClick={() => move(it.local, -1)} className="cd-mini">
                          <Icon name="back" />
                        </button>
                      )}
                      {i < items.length - 1 && (
                        <button type="button" aria-label={tr("Đưa ra sau", "Move later")} onClick={() => move(it.local, 1)} className="cd-mini">
                          <Icon name="next" />
                        </button>
                      )}
                    </span>
                    <button type="button" aria-label={tr("Bỏ ảnh", "Remove photo")} onClick={() => remove(it.local)} className="cd-mini">
                      <Icon name="close" />
                    </button>
                  </div>
                </div>
              ))}
              {items.filter((i) => !i.error).length < max && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="grid aspect-square place-content-center rounded-xl border border-dashed border-stone-200 text-center text-xs font-semibold text-stone-500 transition hover:border-rose-300 hover:text-rose-600"
                >
                  <span className="text-2xl leading-none"><Icon name="plus" /></span>
                  {tr("Thêm ảnh", "Add photos")}
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              hidden
              onChange={(e) => {
                void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {err("images") && <span className="mt-1 block text-xs text-red-600">{err("images")}</span>}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-stone-500">
              <span>{tr("Video (không bắt buộc)", "Video (optional)")} · {video && !video.error ? 1 : 0}/1</span>
              <span className="font-normal">{tr("MP4 / MOV / WebM, tối đa 1GB", "MP4 / MOV / WebM, up to 1GB")}</span>
            </div>
            {video ? (
              <div className="flex items-center gap-3 rounded-xl bg-stone-50 p-2 ring-1 ring-stone-200">
                <span className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-stone-900">
                  {video.poster && <img src={video.poster} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute inset-0 grid place-content-center text-sm text-white/90"><Icon name="play" /></span>
                  {video.durationSec ? <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[10px] font-semibold tabular-nums text-white">{formatDuration(video.durationSec)}</span> : null}
                </span>
                <span className="min-w-0 flex-1 text-xs">
                  {video.name && <span className="block truncate font-semibold text-stone-800">{video.name}</span>}
                  {video.error ? (
                    <span className="block font-semibold text-red-600">{video.error}</span>
                  ) : video.id ? (
                    <span className="block text-emerald-700"><Icon name="check" /> {tr("Video đã sẵn sàng", "Video ready")}</span>
                  ) : (
                    <>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={video.size ? Math.round((video.sent / video.size) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
                        <span className="block h-full rounded-full bg-rose-500 transition-[width] duration-300" style={{ width: `${video.size ? Math.min(100, (video.sent / video.size) * 100) : 0}%` }} />
                      </span>
                      <span className="mt-1 block tabular-nums text-stone-500">
                        {video.sent ? `${Math.round((video.sent / video.size) * 100)}% · ${tr("giữ trang này mở", "keep this page open")}` : tr("Đang đọc video…", "Reading the video…")}
                      </span>
                    </>
                  )}
                  {video.warn && <span className="mt-1 block font-semibold text-amber-700">{video.warn}</span>}
                </span>
                <button type="button" onClick={removeVideo} aria-label={videoUploading ? tr("Hủy tải video", "Cancel upload") : tr("Bỏ video", "Remove video")} className="cd-mini !static shrink-0">
                  <Icon name="close" />
                </button>
              </div>
            ) : viewer.hasStudio ? (
              <button
                type="button"
                onClick={() => videoRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-200 py-3 text-xs font-semibold text-stone-500 transition hover:border-rose-300 hover:text-rose-600"
              >
                <Icon name="video" /> {tr("Thêm video", "Add a video")}
              </button>
            ) : (
              <p className="rounded-xl border border-dashed border-stone-200 px-3 py-2.5 text-xs text-stone-500">
                <Icon name="video" /> {tr("Đăng video cần hồ sơ Studio (miễn phí), video tính vào dung lượng của Studio.", "Posting videos needs a (free) Studio profile; videos count toward your Studio storage.")}{" "}
                <Link href="/dashboard/studio" className="font-semibold text-rose-600 underline">
                  {tr("Tạo Studio", "Create a Studio")}
                </Link>
              </p>
            )}
            <input
              ref={videoRef}
              type="file"
              accept={UPLOAD_VIDEO_ACCEPT}
              hidden
              onChange={(e) => {
                void addVideo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {err("video") && <span className="mt-1 block text-xs text-red-600">{err("video")}</span>}
          </div>

          {state.message && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-stone-500">{tr("Chỉ đăng tác phẩm của chính bạn. Bài vi phạm sẽ bị ẩn.", "Only post your own work. Posts that break the rules are hidden.")}</p>
            <button
              type="submit"
              disabled={pending || uploading || (kind === "WORK" && ready.length === 0 && !video?.id)}
              className="btn-primary shrink-0 px-6 py-2 text-sm"
            >
              {pending
                ? edit
                  ? tr("Đang lưu…", "Saving…")
                  : tr("Đang đăng…", "Posting…")
                : uploading
                  ? videoUploading
                    ? tr("Đang tải video…", "Uploading the video…")
                    : tr("Đang tải ảnh…", "Uploading photos…")
                  : edit
                    ? tr("Lưu thay đổi", "Save changes")
                    : tr("Đăng", "Post")}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
