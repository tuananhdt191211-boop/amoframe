"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import { useRef, useState } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import type { Section } from "@/lib/album-order";
import { studioMediaUrl } from "@/lib/studio-tags";
import type { EditPhoto } from "./PhotoEditor";

/** Máy chủ tính trên file gốc nên mỗi lượt chỉ gửi vài ảnh */
const PARALLEL = 2;

type Props = {
  photos: EditPhoto[];
  versions: Record<string, { v: string }>;
  sections: Section[];
  current: string;
  start: string[];
  onRun: (id: string, autoEach: boolean) => Promise<{ v: string }>;
  onDone: (done: { id: string; v: string }[]) => void;
  onBusy: (on: boolean) => void;
  /** finished = đã áp xong, không còn ảnh lỗi */
  onClose: (finished: boolean) => void;
};

/** Áp màu của ảnh đang chỉnh cho nhiều ảnh: chọn ảnh, chạy lần lượt, ảnh lỗi thử lại được. Khung cắt của từng ảnh giữ nguyên */
export function ApplyMany({ photos, versions, sections, current, start, onRun, onDone, onBusy, onClose }: Props) {
  const tr = useTr();
  const [chosen, setChosen] = useState(() => new Set([current, ...start]));
  const [autoEach, setAutoEach] = useState(false);
  const [run, setRun] = useState<{ total: number; done: number; failed: string[]; error: string; state: "run" | "end"; stopped: boolean } | null>(null);
  const stop = useRef(false);
  const ids = photos.filter((p) => chosen.has(p.id)).map((p) => p.id);

  const go = async (list: string[]) => {
    stop.current = false;
    onBusy(true);
    const queue = [...list];
    const done: { id: string; v: string }[] = [];
    const failed: string[] = [];
    let error = "";
    const show = (state: "run" | "end") => setRun({ total: list.length, done: done.length, failed: [...failed], error, state, stopped: state === "end" && queue.length > 0 });
    show("run");
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        for (let id = queue.shift(); id; id = stop.current ? undefined : queue.shift()) {
          try {
            done.push({ id, v: (await onRun(id, autoEach)).v });
          } catch (e) {
            failed.push(id);
            error = (e as Error).message || error;
          }
          show("run");
        }
      }),
    );
    onBusy(false);
    onDone(done);
    show("end");
    // Chỉ còn ảnh chưa xong được chọn, bấm lại là chạy tiếp
    const left = new Set([...failed, ...queue]);
    if (left.size) setChosen(left);
  };

  const chip = (label: string, test: (p: EditPhoto) => boolean) => {
    const n = photos.filter(test).length;
    return n > 0 && (
      <button key={label} type="button" onClick={() => setChosen(new Set(photos.filter(test).map((p) => p.id)))} className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-3 text-[13px] font-semibold hover:bg-white/20">
        {label} ({n})
      </button>
    );
  };
  const running = run?.state === "run";
  const clean = run?.state === "end" && !run.failed.length && !run.stopped;

  return (
    <div role="dialog" aria-modal="true" aria-label={tr("Dùng màu này cho nhiều ảnh", "Use this look on more photos")} className="absolute inset-0 z-10 flex flex-col bg-[#0f0c0d]">
      <header className="flex h-14 shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)] [box-sizing:content-box]">
        <button type="button" disabled={running} aria-label={tr("Quay lại", "Back")} onClick={() => onClose(!!clean)} className="grid size-10 place-content-center rounded-lg text-lg hover:bg-white/10 disabled:opacity-30">
          <Icon name="arrowLeft" />
        </button>
        <p className="min-w-0 truncate font-semibold">{tr("Chọn ảnh dùng chung màu", "Choose photos for this look")}</p>
      </header>
      <div className="pe-scroll flex shrink-0 gap-2 overflow-x-auto px-4 pb-3">
        {chip(tr("Cả album", "Whole album"), () => true)}
        {start.length > 1 && chip(tr("Ảnh đã chọn", "Selected"), (p) => start.includes(p.id))}
        {photos.some((p) => p.picked) && chip(tr("Khách chọn", "Client picks"), (p) => p.picked)}
        {sections.map((s) => chip(s.title, (p) => p.sectionId === s.id))}
        {chip(tr("Chỉ ảnh này", "This photo only"), (p) => p.id === current)}
      </div>
      <ul className="grid min-h-0 flex-1 auto-rows-max grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain px-4 pb-4 sm:grid-cols-6 lg:grid-cols-10">
        {photos.map((p) => {
          const on = chosen.has(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={running}
                aria-pressed={on}
                aria-label={p.fileName ?? tr("Ảnh", "Photo")}
                onClick={() =>
                  setChosen((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(p.id)) next.add(p.id);
                    return next;
                  })
                }
                className={`relative block aspect-square w-full overflow-hidden rounded-md bg-white/10 ${on ? "ring-2 ring-white" : "opacity-55"}`}
              >
                <img src={studioMediaUrl(p.id, "thumb", versions[p.id]?.v ?? p.v)} alt="" loading="lazy" className="size-full object-cover" />
                {on && <span className="absolute right-1 top-1 grid size-5 place-content-center rounded-full bg-white text-[11px] text-stone-900"><Icon name="check" /></span>}
              </button>
            </li>
          );
        })}
      </ul>
      <footer className="shrink-0 space-y-3 border-t border-white/10 bg-[#191416] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {run ? (
          <div role="status" className="text-sm">
            <p className="font-semibold">
              {running
                ? tr(`Đang chỉnh ${run.done}/${run.total} ảnh, giữ trang này mở nhé`, `Editing ${run.done}/${run.total}, keep this page open`)
                : clean
                  ? tr(`Đã chỉnh xong ${run.done} ảnh`, `${run.done} photos done`)
                  : tr(`Xong ${run.done}/${run.total} ảnh. Ảnh còn lại vẫn đang được chọn.`, `${run.done}/${run.total} done. The rest are still selected.`)}
            </p>
            {run.error && <p className="mt-1 text-red-300">{run.error}</p>}
            <div className="mt-2 h-1 overflow-hidden rounded bg-white/15">
              <div className="h-full bg-white transition-[width]" style={{ width: `${((run.done + run.failed.length) / run.total) * 100}%` }} />
            </div>
          </div>
        ) : (
          <label className="flex items-start gap-2.5 text-[13px] text-white/90">
            <input type="checkbox" checked={autoEach} onChange={(e) => setAutoEach(e.target.checked)} className="mt-0.5 size-4 accent-rose-600" />
            <span>{tr("Tự cân sáng riêng cho từng ảnh (ảnh tối được kéo sáng, ảnh ám vàng được chỉnh lại)", "Balance light for each photo separately (dark ones are lifted, yellow casts corrected)")}</span>
          </label>
        )}
        {running ? (
          <button type="button" onClick={() => (stop.current = true)} className="h-11 w-full rounded-lg bg-white/10 text-sm font-semibold hover:bg-white/20">{tr("Dừng lại", "Stop")}</button>
        ) : clean ? (
          <button type="button" onClick={() => onClose(true)} className="h-11 w-full rounded-lg bg-white text-sm font-semibold text-stone-900">{tr("Xong", "Done")}</button>
        ) : (
          <button type="button" disabled={!ids.length} onClick={() => void go(ids)} className="h-11 w-full rounded-lg bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40">
            {run ? tr(`Chạy tiếp ${ids.length} ảnh`, `Continue with ${ids.length}`) : tr(`Áp dụng cho ${ids.length} ảnh`, `Apply to ${ids.length} photos`)}
          </button>
        )}
      </footer>
    </div>
  );
}
