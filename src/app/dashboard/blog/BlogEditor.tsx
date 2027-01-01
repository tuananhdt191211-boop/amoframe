"use client";
/* eslint-disable @next/next/no-img-element -- ảnh blog vừa tải lên, phát qua /media */

import { startTransition, useActionState, useRef, useState } from "react";
import { saveBlogPost } from "@/app/actions/blog";
import { BLOG_CATEGORIES, BLOG_LIMITS, blogImageUrl } from "@/lib/blog";
import { BlogBody } from "@/lib/blog-markdown";
import { BlogAiPanel } from "./BlogAiPanel";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

type Initial = { id?: string; title: string; excerpt: string; body: string; category: string; coverKey: string };

async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/blog/images", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
  if (!res.ok || !data.key) throw new Error(data.error ?? (document.documentElement.dataset.lang === "en" ? "Image upload failed" : "Tải ảnh thất bại"));
  return data.key;
}

function Errors({ list }: { list?: string[] }) {
  return list?.length ? <p className="mt-1 text-sm text-red-600">{list[0]}</p> : null;
}

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`text-xs tabular-nums ${n > max ? "text-red-600" : "text-stone-500"}`}>{n}/{max}</span>;
}

/** Nút định dạng: bọc đoạn đang chọn hoặc thêm tiền tố đầu dòng */
const TOOLS: { label: string; title: string; titleEn: string; wrap?: [string, string]; prefix?: string }[] = [
  { label: "H2", title: "Tiêu đề mục", titleEn: "Heading", prefix: "## " },
  { label: "H3", title: "Tiêu đề nhỏ", titleEn: "Subheading", prefix: "### " },
  { label: "B", title: "In đậm", titleEn: "Bold", wrap: ["**", "**"] },
  { label: "I", title: "In nghiêng", titleEn: "Italic", wrap: ["*", "*"] },
  { label: "•", title: "Danh sách", titleEn: "List", prefix: "- " },
  { label: "1.", title: "Danh sách số", titleEn: "Numbered list", prefix: "1. " },
  { label: "“", title: "Trích dẫn", titleEn: "Quote", prefix: "> " },
];

export function BlogEditor({ initial, isAdmin, ai = false }: { initial: Initial; isAdmin: boolean; /** Admin đã bật Trợ lý AI */ ai?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveBlogPost, {});
  const v = { ...initial, ...state.values };
  const [title, setTitle] = useState(v.title);
  const [excerpt, setExcerpt] = useState(v.excerpt);
  const [body, setBody] = useState(v.body);
  const [cover, setCover] = useState(v.coverKey);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(state.values?.aiAssisted === "1");
  const area = useRef<HTMLTextAreaElement>(null);
  const tr = useTr();
  const ui = useSiteLang();

  const edit = (fn: (text: string, start: number, end: number) => { text: string; caret: [number, number] }) => {
    const el = area.current;
    if (!el) return;
    const { text, caret } = fn(body, el.selectionStart, el.selectionEnd);
    setBody(text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(...caret);
    });
  };

  const applyTool = (t: (typeof TOOLS)[number]) =>
    edit((text, s, e) => {
      if (t.wrap) {
        const [a, b] = t.wrap;
        const sel = text.slice(s, e) || tr("chữ", "text");
        return { text: text.slice(0, s) + a + sel + b + text.slice(e), caret: [s + a.length, s + a.length + sel.length] };
      }
      const lineStart = text.lastIndexOf("\n", s - 1) + 1;
      const p = t.prefix!;
      return { text: text.slice(0, lineStart) + p + text.slice(lineStart), caret: [s + p.length, e + p.length] };
    });

  const insertLink = () => {
    const url = prompt(tr("Dán đường link (https://…)", "Paste the link (https://…)"));
    if (!url || !/^https?:\/\//.test(url)) return;
    edit((text, s, e) => {
      const label = text.slice(s, e) || tr("liên kết", "link");
      const md = `[${label}](${url})`;
      return { text: text.slice(0, s) + md + text.slice(e), caret: [s + md.length, s + md.length] };
    });
  };

  const onImage = async (file: File | undefined, target: "cover" | "body") => {
    if (!file) return;
    setUploadError(null);
    setBusy(target);
    try {
      const key = await uploadImage(file);
      if (target === "cover") setCover(key);
      else
        edit((text, s) => {
          const md = `\n\n![${file.name.replace(/\.[^.]+$/, "").slice(0, 60)}](${key})\n\n`;
          return { text: text.slice(0, s) + md + text.slice(s), caret: [s + md.length, s + md.length] };
        });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : tr("Tải ảnh thất bại", "Image upload failed"));
    } finally {
      setBusy(null);
    }
  };

  const e = state.errors ?? {};
  return (
    <form
      // Gọi action trong transition thay vì action={…}: React không reset form, nội dung dài không bị mất khi có lỗi
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-6"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="coverKey" value={cover} />
      <input type="hidden" name="aiAssisted" value={aiUsed ? "1" : ""} />

      {state.message && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.message}</p>}

      {/* Ảnh bìa */}
      <div>
        <span className="field-label">{tr("Ảnh bìa (không bắt buộc)", "Cover image (optional)")}</span>
        <label className="group relative flex aspect-[16/7] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-white transition hover:border-brand">
          {cover ? (
            <>
              <img src={blogImageUrl(cover)} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute bottom-3 right-3 rounded-md bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{tr("Đổi ảnh", "Change")}</span>
            </>
          ) : (
            <span className="text-center text-sm text-stone-500">
              <span className="block text-3xl"><Icon name="image" /></span>
              {busy === "cover" ? tr("Đang tải ảnh…", "Uploading…") : tr("Bấm để chọn ảnh bìa ngang (tối đa 12MB)", "Tap to pick a landscape cover (max 12MB)")}
            </span>
          )}
          <input type="file" accept="image/*" className="sr-only" onChange={(ev) => onImage(ev.target.files?.[0], "cover")} />
        </label>
        {cover && (
          <button type="button" onClick={() => setCover("")} className="mt-1 text-xs text-stone-500 hover:text-red-600">
            {tr("Bỏ ảnh bìa", "Remove cover")}
          </button>
        )}
        <Errors list={e.coverKey} />
      </div>

      <div>
        <div className="flex items-end justify-between">
          <label htmlFor="title" className="field-label">
            {tr("Tiêu đề", "Title")}
          </label>
          <Counter n={title.length} max={BLOG_LIMITS.title[1]} />
        </div>
        <input id="title" name="title" value={title} onChange={(ev) => setTitle(ev.target.value)} required className="field-input text-lg font-semibold" placeholder={tr("Ví dụ: 7 điều mình ước biết trước khi chọn ngày cưới", "e.g. 7 things I wish I knew before picking our date")} aria-invalid={!!e.title} />
        <Errors list={e.title} />
      </div>

      <div className="grid gap-6 sm:grid-cols-[1fr_16rem]">
        <div>
          <div className="flex items-end justify-between">
            <label htmlFor="excerpt" className="field-label">
              {tr("Tóm tắt", "Summary")}
            </label>
            <Counter n={excerpt.length} max={BLOG_LIMITS.excerpt[1]} />
          </div>
          <textarea id="excerpt" name="excerpt" value={excerpt} onChange={(ev) => setExcerpt(ev.target.value)} rows={3} required className="field-input resize-y" placeholder={tr("Hai, ba câu giới thiệu hiện ở thẻ bài và khi chia sẻ link", "Two or three sentences shown on the card and when the link is shared")} aria-invalid={!!e.excerpt} />
          <Errors list={e.excerpt} />
        </div>
        <div>
          <label htmlFor="category" className="field-label">
            {tr("Chủ đề", "Topic")}
          </label>
          <select id="category" name="category" defaultValue={v.category || ""} required className="field-input" aria-invalid={!!e.category}>
            <option value="" disabled>
              {tr("Chọn chủ đề…", "Pick a topic…")}
            </option>
            {BLOG_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {ui === "en" ? c.en : c.label}
              </option>
            ))}
          </select>
          <Errors list={e.category} />
        </div>
      </div>

      {ai && (
        <BlogAiPanel
          title={title}
          excerpt={excerpt}
          body={body}
          area={area}
          isAdmin={isAdmin}
          setTitle={setTitle}
          setExcerpt={setExcerpt}
          setBody={setBody}
          insertAtCursor={(md) => edit((text, s, e) => ({ text: text.slice(0, s) + md + text.slice(e), caret: [s + md.length, s + md.length] }))}
          onApplied={() => {
            setAiUsed(true);
            setTab("write");
          }}
        />
      )}

      {/* Nội dung: viết / xem trước */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <span className="field-label">{tr("Nội dung", "Content")}</span>
          <div className="ui-seg text-xs">
            <button type="button" aria-pressed={tab === "write"} onClick={() => setTab("write")}>
              {tr("Viết", "Write")}
            </button>
            <button type="button" aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>
              {tr("Xem trước", "Preview")}
            </button>
          </div>
        </div>

        <div className={tab === "write" ? "" : "hidden"}>
          <div className="mt-2 flex flex-wrap items-center gap-1 rounded-t-xl border border-b-0 border-stone-300 bg-stone-100 p-1.5">
            {TOOLS.map((t) => (
              <button key={t.label} type="button" title={ui === "en" ? t.titleEn : t.title} onClick={() => applyTool(t)} className="min-w-9 rounded-lg px-2 py-1 text-sm font-semibold text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">
                {t.label}
              </button>
            ))}
            <button type="button" title={tr("Chèn liên kết", "Insert link")} onClick={insertLink} className="rounded-lg px-2 py-1 text-sm text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">
              <Icon name="link" />
            </button>
            <label title={tr("Chèn ảnh", "Insert image")} className="cursor-pointer rounded-lg px-2 py-1 text-sm text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">
              {busy === "body" ? "…" : tr("Ảnh", "Image")}
              <input type="file" accept="image/*" className="sr-only" onChange={(ev) => onImage(ev.target.files?.[0], "body")} />
            </label>
            <span className="ml-auto pr-1">
              <Counter n={body.length} max={BLOG_LIMITS.body[1]} />
            </span>
          </div>
          <textarea
            ref={area}
            name="body"
            aria-label={tr("Nội dung bài viết", "Post body")}
            value={body}
            onChange={(ev) => setBody(ev.target.value)}
            rows={18}
            className="field-input bl-editor !rounded-t-none resize-y"
            placeholder={tr(
              "Viết nội dung ở đây.\n\n## Tiêu đề mục\nĐoạn văn… dòng trống để sang đoạn mới.\n\n- Ý thứ nhất\n- Ý thứ hai",
              "Write here.\n\n## A heading\nA paragraph… leave an empty line for a new one.\n\n- First point\n- Second point",
            )}
            aria-invalid={!!e.body}
          />
        </div>
        {tab === "preview" && (
          <div className="mt-2 min-h-64 rounded-2xl border border-stone-300 p-5 sm:p-8" style={{ background: "#fffdfb" }}>
            {body.trim() ? <BlogBody body={body} /> : <p className="text-sm text-stone-500">{tr("Chưa có nội dung để xem trước.", "Nothing to preview yet.")}</p>}
          </div>
        )}
        <Errors list={e.body} />
        {uploadError && <p className="mt-1 text-sm text-red-600">{uploadError}</p>}
        <p className="mt-2 text-xs text-stone-500">
          {tr("Định dạng:", "Formatting:")} <code>## {tr("Tiêu đề", "Heading")}</code>, <code>**{tr("đậm", "bold")}**</code>, <code>*{tr("nghiêng", "italic")}*</code>,{" "}
          <code>- {tr("danh sách", "list")}</code>, <code>&gt; {tr("trích dẫn", "quote")}</code>. {tr("Dòng trống để sang đoạn mới.", "An empty line starts a new paragraph.")}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <p className="text-sm text-stone-500">{isAdmin
            ? tr("Bạn là admin: bài đăng ngay.", "You are an admin: it publishes right away.")
            : tr("Bài sẽ hiện trên Blog sau khi được duyệt (thường trong 24 giờ).", "It appears on the Blog once approved (usually within 24 hours).")}</p>
        <button type="submit" disabled={pending || busy !== null} className="btn-primary">
          {pending
            ? tr("Đang gửi…", "Sending…")
            : isAdmin
              ? tr("Đăng bài", "Publish")
              : initial.id
                ? tr("Gửi lại để duyệt", "Send for review again")
                : tr("Gửi bài", "Submit")}
        </button>
      </div>
    </form>
  );
}
