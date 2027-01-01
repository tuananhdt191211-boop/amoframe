"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { addSuggestions, deletePlanTask, restorePlanTask, savePlanTask, setPlanDate, togglePlanTask } from "@/app/actions/plan";
import {
  PHASE_KEYS,
  PLAN_PHASES,
  PLAN_SUGGESTIONS,
  PLAN_WHO,
  SUGGESTION_BY_KEY,
  budgetCategoryOf,
  currentPhase,
  daysBetween,
  isTaskDueSoon,
  isTaskOverdue,
  nextUp,
  planStats,
  resolveLink,
  suggestedDue,
  todayVN,
  type CategoryMoney,
  type PlanPhase,
  type PlanTaskData,
  type PlanWho,
} from "@/lib/wedding-plan";
import { BUDGET_CATEGORIES } from "@/lib/budget";
import { Sheet, money, type Lang } from "../budget/ui";

type Filter = "all" | "todo" | "late" | "groom" | "bride" | "family" | "done";
type Draft = { id?: string; phase: PlanPhase; title: string; dueOn: string | null; who: PlanWho; note: string | null; key: string | null };

const WHO_CLS: Record<PlanWho, string> = {
  both: "bg-stone-100 text-stone-600",
  groom: "bg-sky-50 text-sky-700",
  bride: "bg-rose-50 text-rose-700",
  family: "bg-amber-50 text-amber-800",
};

function fmtDay(lang: Lang, d: string, withYear = false) {
  const [y, m, day] = d.split("-");
  if (lang === "en") return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(withYear && { year: "numeric" }), timeZone: "UTC" });
  return withYear ? `${day}/${m}/${y}` : `${day}/${m}`;
}

function longDay(lang: Lang, d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "en" ? "en-US" : "vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function PlanBoard({
  initialTasks,
  initialPlanDate,
  wedding,
  budget,
  openNew: openNewAtStart = false,
  lang,
}: {
  initialTasks: PlanTaskData[];
  initialPlanDate: string | null;
  wedding: { id: string; day: string; names: string } | null;
  /** Tiền theo hạng mục chi của sổ thu chi */
  budget: Record<string, CategoryMoney>;
  /** ?them=1 (nút "+ Việc" ở thẻ Chuẩn bị cưới): mở sẵn ô thêm việc */
  openNew?: boolean;
  lang: Lang;
}) {
  const tr = useTr();
  const [tasks, setTasks] = useState(initialTasks);
  const [planDate, setPlanDateState] = useState(initialPlanDate);
  const [today] = useState(() => todayVN());
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Draft | null>(() =>
    openNewAtStart ? { phase: currentPhase(initialPlanDate ?? wedding?.day ?? null, todayVN()) ?? "m2", title: "", dueOn: null, who: "both", note: null, key: null } : null,
  );
  // Bỏ ?them khỏi địa chỉ để tải lại trang không mở lại ô thêm việc
  useEffect(() => {
    if (!openNewAtStart) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("them");
    window.history.replaceState(window.history.state, "", url);
  }, [openNewAtStart]);
  const [suggestFor, setSuggestFor] = useState<PlanPhase | null>(null);
  const [editDate, setEditDate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<PlanTaskData | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, start] = useTransition();
  const [collapsed, setCollapsed] = useState<Set<PlanPhase>>(() => new Set());

  const weddingOn = planDate ?? wedding?.day ?? null;
  const weddingId = wedding?.id ?? null;
  const stats = planStats(tasks, today);
  const cur = currentPhase(weddingOn, today);
  const days = weddingOn ? daysBetween(today, weddingOn) : null;
  const haveKeys = useMemo(() => new Set(tasks.map((t) => t.key).filter(Boolean)), [tasks]);
  const upNext = nextUp(tasks, today).slice(0, 6);

  const counts = {
    all: tasks.length,
    todo: tasks.filter((t) => !t.done).length,
    late: stats.overdue,
    groom: tasks.filter((t) => t.who === "groom").length,
    bride: tasks.filter((t) => t.who === "bride").length,
    family: tasks.filter((t) => t.who === "family").length,
    done: stats.done,
  };
  const pass = (t: PlanTaskData) =>
    filter === "all" ||
    (filter === "todo" && !t.done) ||
    (filter === "late" && isTaskOverdue(t, today)) ||
    (filter === "done" && t.done) ||
    ((filter === "groom" || filter === "bride" || filter === "family") && t.who === filter);

  const byPhase = PHASE_KEYS.map((k) => {
    const all = tasks.filter((t) => t.phase === k).sort((a, b) => a.sortOrder - b.sortOrder);
    return { key: k, all, shown: all.filter(pass), left: PLAN_SUGGESTIONS.filter((x) => x.phase === k && !haveKeys.has(x.key)) };
  });

  const fail = (msg?: string) => setError(msg ?? tr("Chưa lưu được, thử lại nhé.", "Could not save, please try again."));

  function toggle(t: PlanTaskData) {
    const done = !t.done;
    setTasks((list) => list.map((x) => (x.id === t.id ? { ...x, done } : x)));
    start(async () => {
      const r = await togglePlanTask(t.id, done).catch(() => ({ ok: false }));
      if (!r.ok) {
        setTasks((list) => list.map((x) => (x.id === t.id ? { ...x, done: t.done } : x)));
        fail();
      }
    });
  }

  function save(d: Draft) {
    setError(null);
    start(async () => {
      const r = await savePlanTask({ id: d.id, phase: d.phase, title: d.title, dueOn: d.dueOn, who: d.who, note: d.note }).catch(() => ({ error: undefined, task: undefined }));
      if (!r.task) return fail(r.error);
      const task = r.task;
      setTasks((list) => (d.id ? list.map((x) => (x.id === task.id ? task : x)) : [...list, task]));
      setEditing(null);
    });
  }

  function quickAdd(phase: PlanPhase, title: string) {
    if (!title.trim()) return;
    save({ phase, title, dueOn: null, who: "both", note: null, key: null });
  }

  function remove(t: PlanTaskData) {
    setTasks((list) => list.filter((x) => x.id !== t.id));
    setEditing(null);
    start(async () => {
      const r = await deletePlanTask(t.id).catch(() => ({ ok: false }));
      if (!r.ok) {
        setTasks((list) => [...list, t]);
        return fail();
      }
      setUndo(t);
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = setTimeout(() => setUndo(null), 6000);
    });
  }

  function restore() {
    const t = undo;
    if (!t) return;
    setUndo(null);
    start(async () => {
      const r = await restorePlanTask(t).catch(() => ({ task: undefined }));
      if (r.task) setTasks((list) => [...list, r.task!]);
    });
  }

  function addFromSuggestions(keys: string[]) {
    setError(null);
    start(async () => {
      const r = await addSuggestions(keys, weddingOn, lang).catch(() => null);
      if (!r) return fail();
      setTasks(r.tasks);
      if (!keys.length) setSuggestFor(null);
    });
  }

  function changeDate(day: string | null) {
    start(async () => {
      const r = await setPlanDate(day, wedding?.day ?? null).catch(() => null);
      if (!r) return fail();
      setPlanDateState(r.planDate);
      setTasks(r.tasks);
      setEditDate(false);
    });
  }

  function exportCsv() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const head = [tr("Giai đoạn", "Stage"), tr("Việc", "Task"), tr("Người lo", "Who"), tr("Hạn", "Due"), tr("Xong", "Done"), tr("Ghi chú", "Notes")];
    const lines = byPhase.flatMap((p) =>
      p.all.map((t) => [tr(PLAN_PHASES[p.key].vi, PLAN_PHASES[p.key].en), t.title, tr(PLAN_WHO[t.who].vi, PLAN_WHO[t.who].en), t.dueOn ? fmtDay(lang, t.dueOn, true) : "", t.done ? "✓" : "", t.note ?? ""]),
    );
    const csv = "\uFEFF" + [head, ...lines].map((r) => r.map(esc).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = tr("ke-hoach-cuoi.csv", "wedding-plan.csv");
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const openNew = (phase: PlanPhase = cur ?? "m2") => setEditing({ phase, title: "", dueOn: null, who: "both", note: null, key: null });
  const openTask = (t: PlanTaskData) => setEditing({ id: t.id, phase: t.phase, title: t.title, dueOn: t.dueOn, who: t.who, note: t.note, key: t.key });

  return (
    <div className="mt-6 space-y-6">
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}

      {/* Đếm ngược + tiến độ */}
      <section className="overflow-hidden rounded-3xl bg-rose-600 p-5 text-white shadow-lg sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white/75">{wedding?.names || tr("Ngày cưới", "Wedding day")}</p>
            {weddingOn && days != null ? (
              <>
                <p className="mt-1.5 text-3xl font-bold tabular-nums sm:text-4xl">
                  {days > 0 ? tr(`Còn ${days} ngày`, `${days} days to go`) : days === 0 ? tr("Hôm nay là ngày cưới", "It's the wedding day") : tr(`Đã cưới ${-days} ngày`, `Married ${-days} days ago`)}
                </p>
                <p className="mt-1 text-sm capitalize text-white/85">{longDay(lang, weddingOn)}</p>
              </>
            ) : (
              <p className="mt-1.5 text-xl font-bold sm:text-2xl">{tr("Chưa có ngày cưới", "No wedding date yet")}</p>
            )}
            <button type="button" onClick={() => setEditDate(true)} className="mt-3 whitespace-nowrap rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/30 transition hover:bg-white/25">
              <Icon name="calendar" /> {weddingOn ? tr("Đổi ngày cưới", "Change date") : tr("Chọn ngày cưới", "Set the date")}
            </button>
          </div>
          <ProgressRing pct={stats.pct} />
        </div>
        <div className="mt-5 grid grid-cols-3 divide-x divide-white/20 rounded-2xl bg-white/12 py-2.5 text-center ring-1 ring-white/20">
          <div className="px-1">
            <span className="block text-[11px] text-white/75">{tr("Đã xong", "Done")}</span>
            <b className="block tabular-nums">
              {stats.done}/{stats.total}
            </b>
          </div>
          <button type="button" onClick={() => setFilter("late")} className="px-1 hover:bg-white/5">
            <span className="block text-[11px] text-white/75">{tr("Quá hạn", "Overdue")}</span>
            <b className={`block tabular-nums ${stats.overdue ? "text-amber-200" : ""}`}>{stats.overdue}</b>
          </button>
          <div className="px-1">
            <span className="block text-[11px] text-white/75">{tr("7 ngày tới", "Next 7 days")}</span>
            <b className="block tabular-nums">{stats.soon}</b>
          </div>
        </div>
        {/* Các giai đoạn: đang ở giai đoạn nào */}
        <ol className="-mx-5 mt-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {PHASE_KEYS.map((k, i) => {
            const p = byPhase[i];
            const allDone = p.all.length > 0 && p.all.every((t) => t.done);
            const active = k === cur;
            return (
              <li key={k} className="shrink-0">
                <a
                  href={`#gd-${k}`}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ring-1 transition ${active ? "bg-white text-rose-700 ring-white" : "bg-white/10 text-white/85 ring-white/25 hover:bg-white/20"}`}
                >
                  <span className={`grid h-4 w-4 place-items-center rounded-full text-[10px] ${allDone ? "bg-emerald-400 text-white" : active ? "bg-rose-600 text-white" : "bg-white/25"}`}>{allDone ? "✓" : i + 1}</span>
                  {tr(PLAN_PHASES[k].vi, PLAN_PHASES[k].en)}
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      {tasks.length === 0 ? (
        <section className="card border p-6 text-center sm:p-10">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-2xl text-rose-600">
            <Icon name="clipboard" />
          </span>
          <h2 className="mt-4 text-lg font-bold">{tr("Bắt đầu từ bộ việc gợi ý", "Start from a ready-made plan")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
            {tr(
              `${PLAN_SUGGESTIONS.length} việc thường làm của một đám cưới Việt, từ xem ngày, dạm ngõ, ăn hỏi tới lại mặt, có mẹo cho từng việc${weddingOn ? " và hạn tính sẵn theo ngày cưới" : ""}. Bỏ việc không cần, thêm việc của riêng hai bạn.`,
              `${PLAN_SUGGESTIONS.length} tasks of a Vietnamese wedding, from choosing the date to the post-wedding visit, with a tip for each${weddingOn ? " and due dates from your wedding day" : ""}. Remove what you don't need, add your own.`,
            )}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" disabled={pending} onClick={() => addFromSuggestions([])} className="btn-primary">
              {pending ? tr("Đang tạo…", "Creating…") : tr("Tạo kế hoạch gợi ý", "Create the suggested plan")}
            </button>
            <button type="button" onClick={() => openNew()} className="btn-secondary">
              {tr("Tự thêm từng việc", "Add tasks myself")}
            </button>
          </div>
          {!weddingOn && (
            <p className="mt-4 text-xs text-stone-500">
              {tr("Mẹo: chọn ngày cưới trước để mỗi việc có sẵn hạn làm.", "Tip: set the wedding date first so every task gets a due date.")}
            </p>
          )}
        </section>
      ) : (
        <>
          {upNext.length > 0 && (
            <section className="card border p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Icon name="bell" /> {tr("Nên làm ngay", "Do these next")}
                <span className="text-xs font-normal text-stone-500">{tr("quá hạn và trong 2 tuần tới", "overdue and next 2 weeks")}</span>
              </h2>
              <ul className="mt-2 divide-y divide-stone-100">
                {upNext.map((t) => (
                  <TaskRow key={t.id} t={t} lang={lang} today={today} weddingId={weddingId} budget={budget} onToggle={() => toggle(t)} onOpen={() => openTask(t)} showPhase />
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="-mx-5 flex w-[calc(100%+2.5rem)] gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:min-w-0 sm:flex-1 sm:px-0">
              {(
                [
                  ["all", tr("Tất cả", "All")],
                  ["todo", tr("Chưa xong", "To do")],
                  ["late", tr("Quá hạn", "Overdue")],
                  ["groom", tr("Chú rể", "Groom")],
                  ["bride", tr("Cô dâu", "Bride")],
                  ["family", tr("Gia đình", "Family")],
                  ["done", tr("Đã xong", "Done")],
                ] as [Filter, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  aria-pressed={filter === k}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ring-1 transition ${filter === k ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200 hover:ring-stone-300"}`}
                >
                  {label} <span className="opacity-60">{counts[k]}</span>
                </button>
              ))}
            </div>
            <span className="ml-auto flex gap-2">
              <button type="button" onClick={exportCsv} className="btn-secondary !px-4 !py-2 text-sm" title={tr("Tải về mở bằng Excel / Google Sheets", "Download for Excel / Google Sheets")}>
                <Icon name="download" /> <span className="max-sm:hidden">{tr("Xuất Excel", "Export")}</span>
              </button>
              <button type="button" onClick={() => openNew()} className="btn-primary !px-4 !py-2 text-sm">
                <Icon name="plus" /> {tr("Thêm việc", "Add task")}
              </button>
            </span>
          </div>

          <div className="space-y-7">
            {byPhase.map((p, i) => {
              if (filter !== "all" && p.shown.length === 0) return null;
              const P = PLAN_PHASES[p.key];
              const done = p.all.filter((t) => t.done).length;
              const isCur = p.key === cur;
              const closed = collapsed.has(p.key);
              const late = p.all.filter((t) => isTaskOverdue(t, today)).length;
              return (
                <section key={p.key} id={`gd-${p.key}`} className="scroll-mt-28">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed((s) => {
                        const n = new Set(s);
                        if (n.has(p.key)) n.delete(p.key);
                        else n.add(p.key);
                        return n;
                      })
                    }
                    aria-expanded={!closed}
                    className="mb-3 flex w-full items-center gap-3 px-1 text-left"
                  >
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${p.all.length && done === p.all.length ? "bg-emerald-600 text-white" : isCur ? "bg-rose-600 text-white" : "bg-stone-900 text-white"}`}>
                      {p.all.length && done === p.all.length ? "✓" : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-base font-bold leading-tight">{tr(P.vi, P.en)}</span>
                        {isCur && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">{tr("Đang ở đây", "You are here")}</span>}
                        {late > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">{tr(`${late} quá hạn`, `${late} overdue`)}</span>}
                      </span>
                      <span className="block truncate text-xs text-stone-500">{tr(P.sub.vi, P.sub.en)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs font-semibold tabular-nums text-stone-600">
                        {done}/{p.all.length}
                      </span>
                      <span className="mt-1 block h-1.5 w-16 overflow-hidden rounded-full bg-stone-200">
                        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${p.all.length ? (done / p.all.length) * 100 : 0}%` }} />
                      </span>
                    </span>
                    <span className={`shrink-0 text-stone-400 transition-transform ${closed ? "-rotate-90" : ""}`} aria-hidden>
                      ▾
                    </span>
                  </button>
                  {!closed && (
                    <div className="card overflow-hidden border">
                      {p.shown.length > 0 && (
                        <ul className="divide-y divide-stone-100">
                          {p.shown.map((t) => (
                            <TaskRow key={t.id} t={t} lang={lang} today={today} weddingId={weddingId} budget={budget} onToggle={() => toggle(t)} onOpen={() => openTask(t)} />
                          ))}
                        </ul>
                      )}
                      <div className={`flex flex-wrap items-center gap-2 bg-stone-50/60 px-3 py-2.5 sm:px-4 ${p.shown.length ? "border-t border-stone-100" : ""}`}>
                        <QuickAdd placeholder={tr("Thêm việc vào giai đoạn này…", "Add a task to this stage…")} disabled={pending} onAdd={(title) => quickAdd(p.key, title)} />
                        {p.left.length > 0 && (
                          <button type="button" onClick={() => setSuggestFor(p.key)} className="shrink-0 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50">
                            <Icon name="sparkle" /> {tr(`Gợi ý (${p.left.length})`, `Ideas (${p.left.length})`)}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}

      {editing && (
        <TaskSheet
          draft={editing}
          lang={lang}
          today={today}
          weddingOn={weddingOn}
          weddingId={weddingId}
          budget={budget}
          busy={pending}
          onClose={() => setEditing(null)}
          onSave={save}
          onDelete={
            editing.id
              ? () => {
                  const t = tasks.find((x) => x.id === editing.id);
                  if (t) remove(t);
                }
              : undefined
          }
        />
      )}

      {suggestFor && (
        <Sheet
          title={tr(`Gợi ý: ${PLAN_PHASES[suggestFor].vi}`, `Ideas: ${PLAN_PHASES[suggestFor].en}`)}
          onClose={() => setSuggestFor(null)}
          footer={
            <>
              <button type="button" onClick={() => setSuggestFor(null)} className="btn-secondary flex-1">
                {tr("Xong", "Done")}
              </button>
              {(byPhase.find((p) => p.key === suggestFor)?.left.length ?? 0) > 1 && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => addFromSuggestions(byPhase.find((p) => p.key === suggestFor)!.left.map((x) => x.key))}
                  className="btn-primary flex-1"
                >
                  {tr("Thêm tất cả", "Add all")}
                </button>
              )}
            </>
          }
        >
          {(byPhase.find((p) => p.key === suggestFor)?.left ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">{tr("Đã thêm hết gợi ý của giai đoạn này.", "All ideas for this stage are in your plan.")}</p>
          ) : (
            <ul className="-mx-1 divide-y divide-stone-100">
              {byPhase
                .find((p) => p.key === suggestFor)!
                .left.map((x) => {
                  const due = suggestedDue(weddingOn, x.offset, today);
                  return (
                    <li key={x.key} className="flex items-start gap-3 px-1 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{tr(x.title.vi, x.title.en)}</span>
                        {x.tip && <span className="mt-0.5 block text-xs text-stone-500">{tr(x.tip.vi, x.tip.en)}</span>}
                        <span className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                          {x.who !== "both" && <span className={`rounded-full px-2 py-0.5 font-semibold ${WHO_CLS[x.who]}`}>{tr(PLAN_WHO[x.who].vi, PLAN_WHO[x.who].en)}</span>}
                          {due && (
                            <span className="text-stone-500">
                              <Icon name="calendar" /> {fmtDay(lang, due)}
                            </span>
                          )}
                        </span>
                      </span>
                      <button type="button" disabled={pending} onClick={() => addFromSuggestions([x.key])} className="shrink-0 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                        <Icon name="plus" /> {tr("Thêm", "Add")}
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
        </Sheet>
      )}

      {editDate && <DateSheet lang={lang} planDate={planDate} wedding={wedding} busy={pending} onClose={() => setEditDate(false)} onSave={changeDate} />}

      {undo && (
        <div className="above-tabbar fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6">
          <div role="status" className="flex items-center gap-3 rounded-full bg-stone-900 py-2 pl-4 pr-2 text-sm text-white shadow-xl">
            <span className="max-w-[55vw] truncate">{tr(`Đã xóa "${undo.title}"`, `Deleted "${undo.title}"`)}</span>
            <button type="button" onClick={restore} className="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25">
              {tr("Hoàn tác", "Undo")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-20 w-20 shrink-0 place-items-center sm:h-24 sm:w-24">
      <svg viewBox="0 0 72 72" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth="6" />
        {pct > 0 && <circle cx="36" cy="36" r={r} fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} />}
      </svg>
      <span className="text-center leading-none">
        <b className="block text-xl tabular-nums sm:text-2xl">{pct}%</b>
      </span>
    </div>
  );
}

function dueLabel(tr: ReturnType<typeof useTr>, lang: Lang, due: string, today: string) {
  const d = daysBetween(today, due);
  if (d < 0) return tr(`Quá hạn ${-d} ngày`, `${-d}d overdue`);
  if (d === 0) return tr("Hôm nay", "Today");
  if (d === 1) return tr("Ngày mai", "Tomorrow");
  if (d <= 7) return tr(`Còn ${d} ngày`, `In ${d} days`);
  return fmtDay(lang, due);
}

/** Link mở sổ thu chi ở đúng hạng mục; hạng mục còn trống thì mở sẵn ô thêm khoản chi mang tên việc */
const budgetHref = (cat: string, m: CategoryMoney | undefined, title: string) =>
  m?.count ? `/dashboard/budget#hm-${cat}` : `/dashboard/budget?them=${cat}&ten=${encodeURIComponent(title)}`;

/** Chip tiền của việc tốn tiền: đã trả / tổng, hoặc mời ghi chi phí */
function MoneyChip({ lang, cat, m, title }: { lang: Lang; cat: string; m: CategoryMoney | undefined; title: string }) {
  const tr = useTr();
  if (!m?.count)
    return (
      <Link href={budgetHref(cat, m, title)} className="rounded-full bg-white px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">
        <Icon name="wallet" /> {tr("Ghi chi phí", "Add cost")}
      </Link>
    );
  const full = m.remaining === 0 && m.paid > 0;
  return (
    <Link href={budgetHref(cat, m, title)} className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${full ? "bg-emerald-50 text-emerald-700" : m.paid > 0 ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600"}`}>
      <Icon name="wallet" /> {full ? tr(`Đã trả ${money(lang, m.paid)}`, `Paid ${money(lang, m.paid)}`) : m.expense > 0 ? tr(`Còn ${money(lang, m.remaining)}`, `${money(lang, m.remaining)} due`) : tr("Chưa có giá", "No price yet")}
    </Link>
  );
}

function TaskRow({
  t,
  lang,
  today,
  weddingId,
  budget,
  onToggle,
  onOpen,
  showPhase,
}: {
  t: PlanTaskData;
  lang: Lang;
  today: string;
  weddingId: string | null;
  budget: Record<string, CategoryMoney>;
  onToggle: () => void;
  onOpen: () => void;
  showPhase?: boolean;
}) {
  const tr = useTr();
  const cat = budgetCategoryOf(t.key);
  const late = isTaskOverdue(t, today);
  const soon = isTaskDueSoon(t, today);
  const sug = t.key ? SUGGESTION_BY_KEY.get(t.key) : undefined;
  return (
    <li className="flex items-start gap-2 px-3 py-3 sm:gap-3 sm:px-4">
      <button
        type="button"
        onClick={onToggle}
        aria-label={t.done ? tr("Bỏ đánh dấu xong", "Mark not done") : tr("Đánh dấu đã xong", "Mark done")}
        aria-pressed={t.done}
        className={`group mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ring-2 transition ${t.done ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-transparent ring-stone-300 hover:text-stone-300 hover:ring-emerald-500"}`}
      >
        <span className="text-sm font-bold"><Icon name="check" /></span>
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className={`block text-sm font-semibold ${t.done ? "text-stone-400 line-through decoration-stone-300" : ""}`}>{t.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          {showPhase && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{tr(PLAN_PHASES[t.phase].vi, PLAN_PHASES[t.phase].en)}</span>}
          {t.who !== "both" && <span className={`rounded-full px-2 py-0.5 font-semibold ${WHO_CLS[t.who]}`}>{tr(PLAN_WHO[t.who].vi, PLAN_WHO[t.who].en)}</span>}
          {t.dueOn && !t.done && (
            <span className={`font-semibold ${late ? "text-red-600" : soon ? "text-amber-700" : "text-stone-500"}`}>
              <Icon name="calendar" /> {dueLabel(tr, lang, t.dueOn, today)}
            </span>
          )}
          {t.note && (
            <span className="max-w-[16rem] truncate text-stone-500">
              <Icon name="edit" /> {t.note}
            </span>
          )}
          {sug?.tip && !t.note && !t.done && (
            <span className="text-stone-400">
              <Icon name="sparkle" /> {tr("Có mẹo", "Tip")}
            </span>
          )}
        </span>
      </button>
      {cat && (
        <span className="mt-0.5 shrink-0 text-[11px]">
          <MoneyChip lang={lang} cat={cat} m={budget[cat]} title={t.title} />
        </span>
      )}
      {sug?.link && !t.done && !cat && (
        <Link href={resolveLink(sug.link.href, weddingId)} className="mt-0.5 shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 max-sm:hidden">
          {tr(sug.link.vi, sug.link.en)} <span aria-hidden><Icon name="arrowRight" /></span>
        </Link>
      )}
    </li>
  );
}

function QuickAdd({ placeholder, disabled, onAdd }: { placeholder: string; disabled: boolean; onAdd: (title: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex min-w-[12rem] flex-1 items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.trim()) return;
        onAdd(v);
        setV("");
      }}
    >
      <span className="text-stone-400" aria-hidden>
        <Icon name="plus" />
      </span>
      <input value={v} onChange={(e) => setV(e.target.value)} aria-label={placeholder} placeholder={placeholder} maxLength={160} enterKeyHint="done" className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-stone-400" />
      {v.trim() && (
        <button disabled={disabled} className="shrink-0 rounded-md bg-stone-900 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">
          OK
        </button>
      )}
    </form>
  );
}

function TaskSheet({
  draft,
  lang,
  today,
  weddingOn,
  weddingId,
  budget,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  draft: Draft;
  lang: Lang;
  today: string;
  weddingOn: string | null;
  weddingId: string | null;
  budget: Record<string, CategoryMoney>;
  busy: boolean;
  onClose: () => void;
  onSave: (d: Draft) => void;
  onDelete?: () => void;
}) {
  const tr = useTr();
  const [d, setD] = useState(draft);
  const sug = d.key ? SUGGESTION_BY_KEY.get(d.key) : undefined;
  const sugDue = sug ? suggestedDue(weddingOn, sug.offset, today) : null;
  const cat = budgetCategoryOf(d.key);
  const m = cat ? budget[cat] : undefined;
  return (
    <Sheet
      title={d.id ? tr("Sửa việc", "Edit task") : tr("Thêm việc", "New task")}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button type="button" onClick={onDelete} disabled={busy} className="rounded-md px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
              <Icon name="trash" /> <span className="max-sm:hidden">{tr("Xóa", "Delete")}</span>
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-secondary ml-auto">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" disabled={busy || !d.title.trim()} onClick={() => onSave(d)} className="btn-primary">
            {busy ? tr("Đang lưu…", "Saving…") : tr("Lưu", "Save")}
          </button>
        </>
      }
    >
      {sug?.tip && (
        <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100">
          <p className="font-semibold">
            <Icon name="sparkle" /> {tr("Mẹo", "Tip")}
          </p>
          <p className="mt-1">{tr(sug.tip.vi, sug.tip.en)}</p>
          {sug.link && (
            <Link href={resolveLink(sug.link.href, weddingId)} className="mt-2 inline-block font-semibold text-rose-700 hover:underline">
              {tr(sug.link.vi, sug.link.en)} <Icon name="arrowRight" />
            </Link>
          )}
        </div>
      )}
      {cat && (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50/70 px-4 py-3 text-sm ring-1 ring-emerald-100">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 ring-1 ring-emerald-100">
            <Icon name="wallet" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-stone-800">{tr(BUDGET_CATEGORIES[cat].vi, BUDGET_CATEGORIES[cat].en)}</span>
            <span className="block text-xs tabular-nums text-stone-600">
              {m?.count
                ? m.expense > 0
                  ? tr(`Đã trả ${money(lang, m.paid)} / ${money(lang, m.expense)} · còn ${money(lang, m.remaining)}`, `Paid ${money(lang, m.paid)} of ${money(lang, m.expense)} · ${money(lang, m.remaining)} due`)
                  : tr(`${m.count} khoản, chưa có giá`, `${m.count} items, no price yet`)
                : tr("Chưa ghi chi phí nào trong sổ thu chi", "No cost in the budget yet")}
            </span>
          </span>
          <Link href={budgetHref(cat, m, d.title)} className="shrink-0 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">
            {m?.count ? tr("Xem sổ", "Open") : tr("Ghi chi phí", "Add cost")} <Icon name="arrowRight" />
          </Link>
        </div>
      )}
      <label className="block">
        <span className="text-sm font-medium">{tr("Việc cần làm", "Task")}</span>
        <input
          autoFocus={!d.id}
          value={d.title}
          maxLength={160}
          onChange={(e) => setD({ ...d, title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && d.title.trim()) onSave(d);
          }}
          placeholder={tr("VD: Đặt bánh cưới", "e.g. Order the wedding cake")}
          className="field-input mt-1 w-full"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">{tr("Giai đoạn", "Stage")}</span>
        <select value={d.phase} onChange={(e) => setD({ ...d, phase: e.target.value as PlanPhase })} className="field-input mt-1 w-full">
          {PHASE_KEYS.map((k) => (
            <option key={k} value={k}>
              {tr(PLAN_PHASES[k].vi, PLAN_PHASES[k].en)}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className="text-sm font-medium">{tr("Ai lo", "Who")}</span>
        <div className="mt-1 grid grid-cols-4 gap-1 rounded-2xl bg-stone-100 p-1" role="radiogroup">
          {(Object.keys(PLAN_WHO) as PlanWho[]).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={d.who === w}
              onClick={() => setD({ ...d, who: w })}
              className={`rounded-xl px-1 py-2 text-xs font-semibold transition ${d.who === w ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
            >
              {tr(PLAN_WHO[w].vi, PLAN_WHO[w].en)}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
          {tr("Hạn làm", "Due date")}
          {sugDue && d.dueOn !== sugDue && (
            <button type="button" onClick={() => setD({ ...d, dueOn: sugDue })} className="text-xs font-semibold text-rose-600 hover:underline">
              {tr(`Dùng hạn gợi ý ${fmtDay(lang, sugDue)}`, `Use suggested ${fmtDay(lang, sugDue)}`)}
            </button>
          )}
        </span>
        <span className="mt-1 flex gap-2">
          <input type="date" value={d.dueOn ?? ""} onChange={(e) => setD({ ...d, dueOn: e.target.value || null })} className="field-input min-w-0 flex-1" />
          {d.dueOn && (
            <button type="button" onClick={() => setD({ ...d, dueOn: null })} className="btn-secondary !px-3" aria-label={tr("Bỏ hạn", "Clear date")}>
              <Icon name="close" />
            </button>
          )}
        </span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">{tr("Ghi chú", "Notes")}</span>
        <textarea
          value={d.note ?? ""}
          maxLength={1000}
          rows={3}
          onChange={(e) => setD({ ...d, note: e.target.value })}
          placeholder={tr("Số điện thoại, giá đã hỏi, việc cần nhớ…", "Phone numbers, quotes, things to remember…")}
          className="field-input mt-1 w-full resize-y"
        />
      </label>
    </Sheet>
  );
}

function DateSheet({
  lang,
  planDate,
  wedding,
  busy,
  onClose,
  onSave,
}: {
  lang: Lang;
  planDate: string | null;
  wedding: { id: string; day: string; names: string } | null;
  busy: boolean;
  onClose: () => void;
  onSave: (day: string | null) => void;
}) {
  const tr = useTr();
  const [v, setV] = useState(planDate ?? wedding?.day ?? "");
  return (
    <Sheet
      title={tr("Ngày cưới", "Wedding date")}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary ml-auto">
            {tr("Hủy", "Cancel")}
          </button>
          <button type="button" disabled={busy || !v} onClick={() => onSave(wedding && v === wedding.day ? null : v)} className="btn-primary">
            {busy ? tr("Đang lưu…", "Saving…") : tr("Lưu", "Save")}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="text-sm font-medium">{tr("Ngày tổ chức lễ cưới", "Wedding day")}</span>
        <input type="date" value={v} onChange={(e) => setV(e.target.value)} className="field-input mt-1 w-full" />
      </label>
      {wedding && (
        <button type="button" onClick={() => setV(wedding.day)} className={`w-full rounded-2xl px-4 py-3 text-left text-sm ring-1 ${v === wedding.day ? "bg-rose-50 ring-rose-200" : "ring-stone-200 hover:bg-stone-50"}`}>
          <span className="block font-semibold">{tr("Dùng ngày trong thiệp", "Use the invitation date")}</span>
          <span className="block text-xs text-stone-500">
            {wedding.names ? `${wedding.names} · ` : ""}
            {fmtDay(lang, wedding.day, true)}
          </span>
        </button>
      )}
      <p className="text-xs text-stone-500">
        {tr(
          "Hạn của các việc gợi ý chưa xong sẽ tự dời theo ngày mới. Việc bạn đã tự đặt hạn thì giữ nguyên.",
          "Due dates of unfinished suggested tasks move with the new date. Dates you set yourself stay.",
        )}
      </p>
    </Sheet>
  );
}
