"use client";
/* eslint-disable @next/next/no-img-element -- ảnh xem trước là blob: cục bộ */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { createFeedPost, updateFeedPost } from "@/app/actions/community";
import { COMMUNITY_LIMITS, COMMUNITY_TOPICS, type FeedExif } from "@/lib/community";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

/** Ngoài React: đọc ngôn ngữ giao diện từ <html data-lang> */
const pick = (vi: string, en: string) => (document.documentElement.dataset.lang === "en" ? en : vi);

type Kind = "WORK" | "DISCUSSION";
type Item = { local: string; preview: string; id?: string; error?: string };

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

export type ComposerViewer = { name: string; avatarUrl: string | null; hasProfile: boolean };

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
            className="flex-1 rounded-full border border-stone-200 bg-stone-100 px-4 py-2.5 text-left text-sm text-stone-500 transition hover:border-rose-300"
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
    <span className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-orange-300 font-bold text-white`}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

export type EditData = { id: string; kind: Kind; title: string; body: string; topic: string; images: { id: string; url: string }[] };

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
  const max = kind === "WORK" ? COMMUNITY_LIMITS.workImages : COMMUNITY_LIMITS.discussionImages;
  const uploading = items.some((i) => !i.id && !i.error);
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
                className={`rounded-full px-4 py-1.5 transition ${kind === k ? "bg-rose-500 text-white" : "text-stone-500 hover:text-stone-900"}`}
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
                {kind === "WORK" ? tr("Ảnh tác phẩm", "Photos") : tr("Ảnh (không bắt buộc)", "Photos (optional)")} · {items.filter((i) => !i.error).length}/{max}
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
                          ‹
                        </button>
                      )}
                      {i < items.length - 1 && (
                        <button type="button" aria-label={tr("Đưa ra sau", "Move later")} onClick={() => move(it.local, 1)} className="cd-mini">
                          ›
                        </button>
                      )}
                    </span>
                    <button type="button" aria-label={tr("Bỏ ảnh", "Remove photo")} onClick={() => remove(it.local)} className="cd-mini">
                      ✕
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
                  <span className="text-2xl leading-none">＋</span>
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

          {state.message && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-stone-500">{tr("Chỉ đăng tác phẩm của chính bạn. Bài vi phạm sẽ bị ẩn.", "Only post your own work. Posts that break the rules are hidden.")}</p>
            <button
              type="submit"
              disabled={pending || uploading || (kind === "WORK" && ready.length === 0)}
              className="btn-primary shrink-0 px-6 py-2 text-sm"
            >
              {pending
                ? edit
                  ? tr("Đang lưu…", "Saving…")
                  : tr("Đang đăng…", "Posting…")
                : uploading
                  ? tr("Đang tải ảnh…", "Uploading photos…")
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
