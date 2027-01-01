"use client";

import { useState, type RefObject } from "react";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

type Task = "outline" | "draft" | "continue" | "polish" | "meta";
type Result = { task: Task; text?: string; titles?: string[]; excerpt?: string; sel?: [number, number]; orig?: string };

const TASKS: { task: Task; label: string; hint: string; labelEn: string; hintEn: string }[] = [
  { task: "outline", label: "Lập dàn ý", hint: "Từ tiêu đề và ý chính của bạn", labelEn: "Outline", hintEn: "From your title and key points" },
  { task: "draft", label: "Viết thành bài", hint: "Viết bài đầy đủ từ dàn ý / nội dung đang có", labelEn: "Write a draft", hintEn: "A full post from the outline / current text" },
  { task: "continue", label: "Viết tiếp", hint: "Thêm 2–3 đoạn nối tiếp phần cuối bài", labelEn: "Continue", hintEn: "Add 2–3 paragraphs after the end" },
  { task: "polish", label: "Sửa chính tả, câu văn", hint: "Đoạn đang bôi đen, hoặc cả bài nếu không chọn gì", labelEn: "Polish", hintEn: "The selected text, or the whole post if nothing is selected" },
  { task: "meta", label: "Gợi ý tiêu đề & tóm tắt", hint: "3 tiêu đề + 1 đoạn tóm tắt", labelEn: "Title & summary ideas", hintEn: "3 titles + 1 summary" },
];

/**
 * Trợ lý AI trong form viết blog: gọi /api/ai/blog, hiện kết quả để người viết đọc trước,
 * chỉ chèn vào bài khi bấm nút. onApplied đánh dấu bài có dùng AI (hiện cho admin khi duyệt).
 */
export function BlogAiPanel({
  title,
  excerpt,
  body,
  area,
  isAdmin,
  setTitle,
  setExcerpt,
  setBody,
  insertAtCursor,
  onApplied,
}: {
  title: string;
  excerpt: string;
  body: string;
  area: RefObject<HTMLTextAreaElement | null>;
  isAdmin: boolean;
  setTitle: (v: string) => void;
  setExcerpt: (v: string) => void;
  setBody: (v: string) => void;
  insertAtCursor: (text: string) => void;
  onApplied: () => void;
}) {
  const [notes, setNotes] = useState("");
  const [siteData, setSiteData] = useState(false);
  const [busy, setBusy] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const tr = useTr();
  const en = useSiteLang() === "en";

  async function run(task: Task) {
    const el = area.current;
    const sel: [number, number] | undefined = el && el.selectionEnd > el.selectionStart ? [el.selectionStart, el.selectionEnd] : undefined;
    setBusy(task);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ai/blog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, title, excerpt, body, notes, siteData, selection: task === "polish" && sel ? body.slice(...sel) : "" }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; text?: string; titles?: string[]; excerpt?: string };
      if (!res.ok) throw new Error(data.error ?? tr("Trợ lý AI đang lỗi, thử lại sau", "The AI assistant is having problems, try again later"));
      setResult({ task, text: data.text, titles: data.titles, excerpt: data.excerpt, ...(task === "polish" && sel && { sel, orig: body.slice(...sel) }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Trợ lý AI đang lỗi", "The AI assistant is having problems"));
    } finally {
      setBusy(null);
    }
  }

  const apply = (fn: () => void) => {
    fn();
    onApplied();
    setResult(null);
  };

  const btn = "rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-rose-300 disabled:opacity-50";
  const primary = "rounded-md bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-700";

  return (
    <details className="group rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-stone-800">
        <span>
          <Icon name="sparkle" /> {tr("Trợ lý AI viết bài", "AI writing assistant")}
        </span>
        <span className="text-xs font-normal text-stone-500 group-open:hidden">{tr("Lập dàn ý, viết nháp, sửa chính tả…", "Outline, draft, polish…")}</span>
      </summary>

      <div className="mt-3 space-y-3">
        <textarea
          aria-label={tr("Ý chính muốn viết", "Key points")}
            value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={1500}
          className="field-input resize-y bg-white text-sm"
          placeholder={tr(
            "Ý chính bạn muốn nói (không bắt buộc). VD: kinh nghiệm chọn studio ở Hà Nội, nên xem portfolio thật, hỏi kỹ chi phí phát sinh…",
            "Your key points (optional). E.g. choosing a studio in Hanoi, look at real portfolios, ask about extra costs…",
          )}
        />
        {isAdmin && (
          <label className="flex items-center gap-2 text-xs text-stone-600">
            <input type="checkbox" checked={siteData} onChange={(e) => setSiteData(e.target.checked)} />
            {tr("Dùng số liệu thật của site (giá khởi điểm, số studio theo tỉnh, giá gói thiệp)", "Use real site numbers (starting prices, studios per province, plan prices)")}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {TASKS.map((t) => (
            <button key={t.task} type="button" title={en ? t.hintEn : t.hint} disabled={busy !== null} onClick={() => run(t.task)} className={btn}>
              {busy === t.task ? tr("Đang viết…", "Writing…") : en ? t.labelEn : t.label}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}

        {result && (
          <div className="rounded-xl border border-stone-200 bg-white p-3">
            {result.text && <div className="max-h-80 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-stone-700">{result.text}</div>}
            {result.titles && result.titles.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-stone-500">{tr("Bấm để dùng tiêu đề:", "Tap a title to use it:")}</p>
                {result.titles.map((t) => (
                  <button key={t} type="button" onClick={() => apply(() => setTitle(t))} className="block w-full rounded-lg bg-stone-50 px-3 py-2 text-left text-sm font-semibold text-stone-800 hover:bg-rose-50">
                    {t}
                  </button>
                ))}
              </div>
            )}
            {result.excerpt && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-stone-500">{tr("Tóm tắt gợi ý:", "Suggested summary:")}</p>
                <p className="mt-1 text-sm text-stone-700">{result.excerpt}</p>
                <button type="button" onClick={() => apply(() => setExcerpt(result.excerpt!))} className={`${primary} mt-2`}>
                  {tr("Dùng tóm tắt này", "Use this summary")}
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
              {result.text && (result.task === "outline" || result.task === "draft") && (
                <>
                  <button type="button" onClick={() => apply(() => setBody(result.text!))} className={primary}>
                    {body.trim() ? tr("Thay cả nội dung", "Replace everything") : tr("Dùng làm nội dung", "Use as content")}
                  </button>
                  {body.trim() && (
                    <button type="button" onClick={() => apply(() => insertAtCursor(`\n\n${result.text}\n\n`))} className={btn}>
                      {tr("Chèn vào chỗ con trỏ", "Insert at cursor")}
                    </button>
                  )}
                </>
              )}
              {result.text && result.task === "continue" && (
                <button type="button" onClick={() => apply(() => setBody(`${body.trimEnd()}\n\n${result.text}`))} className={primary}>
                  {tr("Chèn vào cuối bài", "Add at the end")}
                </button>
              )}
              {result.text && result.task === "polish" && (
                <button
                  type="button"
                  onClick={() =>
                    apply(() => {
                      if (!result.sel || !result.orig) return setBody(result.text!);
                      // Bài đã sửa thêm sau khi gửi: tìm lại đoạn gốc thay vì dùng vị trí cũ
                      const [s, e] = result.sel;
                      if (body.slice(s, e) === result.orig) setBody(body.slice(0, s) + result.text + body.slice(e));
                      else if (body.includes(result.orig)) setBody(body.replace(result.orig, result.text!));
                      else insertAtCursor(result.text!);
                    })
                  }
                  className={primary}
                >
                  {result.sel ? tr("Thay đoạn đã chọn", "Replace selection") : tr("Thay cả nội dung", "Replace everything")}
                </button>
              )}
              <button type="button" onClick={() => setResult(null)} className={btn}>
                {tr("Bỏ", "Discard")}
              </button>
            </div>
          </div>
        )}

        <p className="text-xs text-stone-500">{tr(
            "AI có thể viết sai hoặc chung chung: đọc lại và thêm trải nghiệm thật của bạn. Bài vẫn được duyệt như bình thường.",
            "AI can be wrong or generic: read it over and add your real experience. Posts are still reviewed as usual.",
          )}
        </p>
      </div>
    </details>
  );
}
