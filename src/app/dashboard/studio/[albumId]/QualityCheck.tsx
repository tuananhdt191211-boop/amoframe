"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền */

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveQcFlags, setMediaHidden } from "@/app/actions/studio";
import {
  QC_LABEL,
  QC_LABEL_EN,
  eyesClosed,
  judge,
  loadBitmap,
  loadEyeModel,
  measure,
  packQc,
  shotOrder,
  unpackQc,
  type Metrics,
  type QcFlag,
  type QcGroup,
} from "@/lib/photo-qc";
import { studioMediaUrl } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

/** `qc`: `StudioMedia.qcMetrics` như lưu trong DB; `picked`: có khách đã chọn ảnh này */
export type QcItem = { id: string; fileName: string | null; hidden: boolean; qcFlags: string[]; qc: unknown; picked: boolean };

type Measured = { m: Metrics; eyesClosed?: boolean };
type Phase = { kind: "idle" } | { kind: "running"; done: number; total: number; step: string } | { kind: "done"; eyes: "ok" | "skipped" | "failed" };
type Tab = "errors" | "groups";

/** Lỗi hiện ở tab "Ảnh lỗi"; ảnh trùng xử lý ở tab nhóm */
const ERROR_FLAGS: QcFlag[] = ["blur", "eyes", "dark", "bright"];
/** Album cũ quá nhiều ảnh chưa quét thì chờ chủ album bấm, không tự quét khi mở trang */
const AUTO_MAX = 400;
const SAVE_CHUNK = 400;
const EYES_PREF = "studio-qc-eyes";

const groupKey = (g: QcGroup) => `${g.ids[0]}:${g.ids.length}`;

/**
 * "Lọc ảnh lỗi trước khi gửi khách": đo trên trình duyệt (ảnh không gửi đi đâu), gắn cờ, gom ảnh giống nhau,
 * chủ album quyết định ẩn hay giữ. Ảnh mới tải lên được quét tự động; số đo lưu lại nên lần sau chỉ quét ảnh mới.
 * Không bao giờ tự xóa hay tự ẩn ảnh.
 */
export function QualityCheck({ albumId, items }: { albumId: string; items: QcItem[] }) {
  const tr = useTr();
  const lang = useSiteLang();
  const QL = lang === "en" ? QC_LABEL_EN : QC_LABEL;
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [checkEyes, setCheckEyes] = useState(true);
  const [local, setLocal] = useState<Record<string, Measured>>({});
  const [hiddenOverride, setHiddenOverride] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<Tab | null>(null);
  const [errFilter, setErrFilter] = useState<QcFlag | "all">("all");
  const [keeps, setKeeps] = useState<Record<string, string[]>>({});
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [showResolved, setShowResolved] = useState(false);
  const [viewer, setViewer] = useState<{ group: QcGroup; index: number } | null>(null);
  const [pending, start] = useTransition();
  const running = phase.kind === "running";
  const runningRef = useRef(false);
  const stopRef = useRef(false);
  const attempted = useRef(new Set<string>());
  const initialIds = useRef<Set<string> | null>(null);

  useEffect(() => {
    const v = localStorage.getItem(EYES_PREF);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu sau khi hydrate
    if (v !== null) setCheckEyes(v === "1");
  }, []);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const ordered = useMemo(() => shotOrder(items), [items]);
  const stored = useMemo(() => new Map(items.map((i) => [i.id, unpackQc(i.qc)] as const)), [items]);
  const measuredOf = useCallback((id: string, extra?: Record<string, Measured>) => extra?.[id] ?? local[id] ?? stored.get(id) ?? null, [local, stored]);

  const evaluate = useCallback(
    (extra?: Record<string, Measured>) =>
      judge(
        ordered.flatMap((it) => {
          const q = measuredOf(it.id, extra);
          return q ? [{ id: it.id, m: q.m, eyesClosed: q.eyesClosed }] : [];
        }),
      ),
    [ordered, measuredOf],
  );
  const result = useMemo(() => evaluate(), [evaluate]);

  const isHidden = (id: string) => hiddenOverride[id] ?? byId.get(id)?.hidden ?? false;
  const flagsOf = (id: string): string[] => result.flags.get(id) ?? byId.get(id)?.qcFlags ?? [];
  const errorsOf = (id: string) => flagsOf(id).filter((f): f is QcFlag => ERROR_FLAGS.includes(f as QcFlag));

  const checkedCount = items.filter((i) => measuredOf(i.id)).length;
  const unchecked = items.filter((i) => !measuredOf(i.id));
  const errorItems = ordered.filter((i) => errorsOf(i.id).length > 0);
  const errCounts = ERROR_FLAGS.map((f) => [f, errorItems.filter((i) => errorsOf(i.id).includes(f)).length] as const).filter(([, n]) => n > 0);
  const shownErrors = errorItems.filter((i) => errFilter === "all" || errorsOf(i.id).includes(errFilter));
  const visibleErrors = shownErrors.filter((i) => !isHidden(i.id)).map((i) => i.id);

  /** Tấm giữ của nhóm: chủ album đã chọn > đã xử lý trước đó (tấm đang hiện) > gợi ý + tấm khách đã chọn */
  const keepOf = (g: QcGroup) => {
    const own = keeps[groupKey(g)];
    if (own) return new Set(own);
    const visible = g.ids.filter((id) => !isHidden(id));
    if (visible.length > 0 && visible.length < g.ids.length) return new Set(visible);
    return new Set([g.keep, ...g.ids.filter((id) => byId.get(id)?.picked)]);
  };
  const changesOf = (g: QcGroup) => {
    const keep = keepOf(g);
    return { hide: g.ids.filter((id) => !keep.has(id) && !isHidden(id)), show: g.ids.filter((id) => keep.has(id) && isHidden(id)), keep };
  };
  const resolved = (g: QcGroup) => {
    const c = changesOf(g);
    return c.hide.length === 0 && c.show.length === 0 && g.ids.some((id) => isHidden(id));
  };
  const groups = result.groups.filter((g) => !dismissed.has(groupKey(g)));
  const openGroups = groups.filter((g) => !resolved(g));
  const doneGroups = groups.filter(resolved);
  const canHideInGroups = openGroups.reduce((n, g) => n + changesOf(g).hide.length, 0);
  const activeTab: Tab = tab ?? (errorItems.length === 0 && groups.length > 0 ? "groups" : "errors");

  const setHidden = (ids: string[], on: boolean) => {
    if (ids.length === 0) return;
    const before = Object.fromEntries(ids.map((id) => [id, hiddenOverride[id]]));
    setHiddenOverride((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, on])) }));
    start(async () => {
      const r = await setMediaHidden(albumId, ids, on).catch(() => null);
      if (!r?.ok) setHiddenOverride((prev) => ({ ...prev, ...before }));
    });
  };

  const applyGroups = (list: QcGroup[]) => {
    const hide = new Set<string>();
    const show = new Set<string>();
    for (const g of list) {
      const c = changesOf(g);
      c.hide.forEach((id) => hide.add(id));
      c.show.forEach((id) => show.add(id));
    }
    setHidden([...hide], true);
    setHidden([...show], false);
    setKeeps((prev) => {
      const next = { ...prev };
      for (const g of list) delete next[groupKey(g)];
      return next;
    });
  };

  const toggleKeep = (g: QcGroup, id: string) => {
    const keep = keepOf(g);
    if (keep.has(id)) {
      if (keep.size === 1) return; // luôn giữ ít nhất một tấm
      keep.delete(id);
    } else keep.add(id);
    setKeeps((prev) => ({ ...prev, [groupKey(g)]: [...keep] }));
  };

  const run = useCallback(
    async (targets: QcItem[], opts: { eyes: boolean }) => {
      if (runningRef.current || targets.length === 0) return;
      runningRef.current = true;
      stopRef.current = false;
      const total = targets.length;
      let eyes: "ok" | "skipped" | "failed" = opts.eyes ? "ok" : "skipped";
      let model: Awaited<ReturnType<typeof loadEyeModel>> | null = null;
      if (opts.eyes) {
        setPhase({ kind: "running", done: 0, total, step: tr("Đang tải mô hình nhận diện khuôn mặt…", "Loading the face model…") });
        model = await loadEyeModel().catch(() => null);
        if (!model) eyes = "failed";
      }
      const fresh: Record<string, Measured> = {};
      for (let i = 0; i < targets.length && !stopRef.current; i++) {
        const it = targets[i];
        attempted.current.add(it.id);
        setPhase({ kind: "running", done: i, total, step: tr("Đang kiểm tra", "Checking") });
        try {
          const thumb = await loadBitmap(studioMediaUrl(it.id, "thumb"));
          const m = measure(thumb);
          thumb.close();
          // Không kiểm tra lại mắt thì giữ kết quả mắt cũ
          let closed = measuredOf(it.id)?.eyesClosed;
          if (model) {
            const big = await loadBitmap(studioMediaUrl(it.id, "preview"), 1024).catch(() => null);
            if (big) {
              try {
                closed = eyesClosed(model, big);
              } catch {
                closed = undefined;
              }
              big.close();
            }
          }
          fresh[it.id] = { m, eyesClosed: closed };
        } catch {
          // Ảnh không tải được: bỏ qua, lần mở trang sau thử lại
        }
        // Nhường luồng cho giao diện vẽ lại thanh tiến độ
        await new Promise((r) => setTimeout(r, 0));
      }
      model?.close();
      setLocal((prev) => ({ ...prev, ...fresh }));
      setPhase({ kind: "done", eyes });
      runningRef.current = false;

      // Cờ của cả album có thể đổi (độ nét so với trung vị, nhóm trùng): lưu cờ cho mọi ảnh, số đo cho ảnh vừa quét
      const res = evaluate(fresh);
      const rows = [...res.flags].map(([id, flags]) => ({ id, flags, qc: fresh[id] ? packQc(fresh[id].m, fresh[id].eyesClosed) : undefined }));
      let saved = false;
      for (let i = 0; i < rows.length; i += SAVE_CHUNK) {
        const r = await saveQcFlags(albumId, rows.slice(i, i + SAVE_CHUNK)).catch(() => null);
        saved ||= !!r?.ok;
      }
      if (saved) router.refresh();
    },
    [albumId, evaluate, measuredOf, router, tr],
  );

  // Tự quét ảnh chưa có số đo: ảnh mới tải lên luôn quét, album cũ chỉ tự quét khi không quá nhiều ảnh
  useEffect(() => {
    if (initialIds.current === null) initialIds.current = new Set(items.map((i) => i.id));
    if (running) return;
    const todo = unchecked.filter((i) => !attempted.current.has(i.id));
    const fresh = todo.filter((i) => !initialIds.current!.has(i.id));
    const targets = todo.length <= AUTO_MAX ? todo : fresh;
    if (targets.length === 0) return;
    const t = setTimeout(() => void run(targets, { eyes: checkEyes }), 800);
    return () => clearTimeout(t);
  }, [items, unchecked, running, run, checkEyes]);

  useEffect(() => {
    if (!viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewer(null);
      else if (e.key === "ArrowRight") setViewer((v) => v && { ...v, index: Math.min(v.group.ids.length - 1, v.index + 1) });
      else if (e.key === "ArrowLeft") setViewer((v) => v && { ...v, index: Math.max(0, v.index - 1) });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewer]);

  const toggleEyes = (on: boolean) => {
    setCheckEyes(on);
    localStorage.setItem(EYES_PREF, on ? "1" : "0");
  };

  const scanned = checkedCount > 0;

  return (
    <section id="loc-anh" className="card mt-6 scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
          <h2 className="text-lg font-bold">
            <Icon name="search" /> {tr("Lọc ảnh lỗi & ảnh giống nhau", "Cull bad & similar photos")}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {tr(
              "Ảnh mới tải lên được kiểm tra tự động: mờ/rung, nhắm mắt, quá tối, cháy sáng, và gom các tấm chụp liên tiếp gần giống nhau để bạn chọn tấm giữ. Chạy ngay trên máy của bạn, ảnh không gửi đi đâu. Không ảnh nào bị xóa, ảnh ẩn hiện lại được.",
              "New uploads are checked automatically: blurry/shaky, closed eyes, too dark, blown out, and burst shots that look alike are grouped so you pick the keepers. Runs on your device; no photo is sent anywhere. Nothing is deleted and hidden photos can be shown again.",
            )}
          </p>
        </div>
        {scanned && (
          <div className="flex shrink-0 gap-2 text-center">
            <Stat n={errorItems.length} label={tr("ảnh lỗi", "flagged")} tone={errorItems.length ? "red" : "ok"} />
            <Stat n={openGroups.length} label={tr("nhóm chờ chọn", "groups to cull")} tone={openGroups.length ? "amber" : "ok"} />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <button type="button" onClick={() => (stopRef.current = true)} className="btn-secondary !px-5 !py-2.5 text-sm">
            {tr("Dừng", "Stop")}
          </button>
        ) : (
          <>
            {unchecked.length > 0 && (
              <button type="button" onClick={() => run(unchecked, { eyes: checkEyes })} className="btn-primary !px-5 !py-2.5 text-sm">
                {tr(`Kiểm tra ${unchecked.length} ảnh chưa quét`, `Check ${unchecked.length} unchecked photos`)}
              </button>
            )}
            <button
              type="button"
              onClick={() => run(ordered, { eyes: checkEyes })}
              disabled={items.length === 0}
              className={unchecked.length > 0 ? "text-sm font-semibold text-stone-600 underline-offset-2 hover:underline" : "btn-primary !px-5 !py-2.5 text-sm"}
            >
              {scanned ? tr(`Kiểm tra lại cả ${items.length} ảnh`, `Recheck all ${items.length} photos`) : tr(`Kiểm tra ${items.length} ảnh`, `Check ${items.length} photos`)}
            </button>
          </>
        )}
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={checkEyes} onChange={(e) => toggleEyes(e.target.checked)} disabled={running} className="h-4 w-4 accent-rose-500" />
          {tr("Tìm ảnh nhắm mắt", "Find closed eyes")}{" "}
          <span className="text-xs text-stone-500">{tr("(tải mô hình AI ~4MB lần đầu, chậm hơn)", "(downloads a ~4MB AI model the first time, slower)")}</span>
        </label>
      </div>

      {phase.kind === "running" && (
        <div>
          <p className="text-sm text-stone-600">
            {phase.step} {phase.done}/{phase.total}…
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-rose-600 transition-[width]" style={{ width: `${(phase.done / Math.max(1, phase.total)) * 100}%` }} />
          </div>
          <p className="mt-1 text-xs text-stone-500">{tr("Giữ tab này mở cho tới khi xong.", "Keep this tab open until it finishes.")}</p>
        </div>
      )}
      {!running && unchecked.length > AUTO_MAX && checkedCount === 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {tr(`Album có ${unchecked.length} ảnh chưa kiểm tra. Bấm nút phía trên để quét một lần, từ đó ảnh mới sẽ được kiểm tra tự động.`, `This album has ${unchecked.length} unchecked photos. Run the check once above; new uploads are then checked automatically.`)}
        </p>
      )}
      {phase.kind === "done" && phase.eyes === "failed" && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {tr("Không tải được mô hình khuôn mặt (mạng chặn?), nên chưa kiểm tra nhắm mắt. Các lỗi khác vẫn đã kiểm tra.", "Could not load the face model (blocked network?), so closed eyes were not checked. Everything else was.")}
        </p>
      )}
      {scanned && !running && errorItems.length === 0 && groups.length === 0 && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><Icon name="check" /> {tr("Không thấy ảnh lỗi hay ảnh giống nhau nào.", "No problem or look-alike photos found.")}</p>
      )}

      {(errorItems.length > 0 || groups.length > 0) && (
        <>
          <div role="tablist" className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm font-semibold">
            <TabButton on={activeTab === "errors"} onClick={() => setTab("errors")}>
              {tr("Ảnh lỗi", "Problems")} ({errorItems.length})
            </TabButton>
            <TabButton on={activeTab === "groups"} onClick={() => setTab("groups")}>
              {tr("Ảnh giống nhau", "Look-alikes")} ({openGroups.length})
            </TabButton>
          </div>

          {activeTab === "errors" &&
            (errorItems.length === 0 ? (
              <p className="text-sm text-stone-500">{tr("Không có ảnh mờ, nhắm mắt, quá tối hay cháy sáng.", "No blurry, closed-eye, dark or blown-out photos.")}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" aria-pressed={errFilter === "all"} onClick={() => setErrFilter("all")} className={chip(errFilter === "all")}>
                    {tr("Tất cả", "All")} ({errorItems.length})
                  </button>
                  {errCounts.map(([f, n]) => (
                    <button key={f} type="button" aria-pressed={errFilter === f} onClick={() => setErrFilter(f)} className={chip(errFilter === f)}>
                      {QL[f]} ({n})
                    </button>
                  ))}
                  {visibleErrors.length > 0 && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => confirm(tr(`Ẩn ${visibleErrors.length} ảnh này khỏi khách? Bạn hiện lại được bất cứ lúc nào.`, `Hide these ${visibleErrors.length} photos from clients? You can show them again any time.`)) && setHidden(visibleErrors, true)}
                      className="ml-auto whitespace-nowrap rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {tr(`Ẩn ${visibleErrors.length} ảnh khỏi khách`, `Hide ${visibleErrors.length} photos from clients`)}
                    </button>
                  )}
                </div>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {shownErrors.map((it) => {
                    const hidden = isHidden(it.id);
                    return (
                      <li key={it.id} className={`overflow-hidden rounded-xl bg-white ring-1 ring-stone-200 ${hidden ? "opacity-60" : ""}`}>
                        <button type="button" onClick={() => setViewer({ group: { ids: shownErrors.map((x) => x.id), keep: "" }, index: shownErrors.indexOf(it) })} className="relative block w-full">
                          <img src={studioMediaUrl(it.id, "thumb")} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                          {hidden && <Badge className="left-1.5 top-1.5 bg-stone-900/80 text-white">{tr("Đã ẩn", "Hidden")}</Badge>}
                          {it.picked && <Badge className="right-1.5 top-1.5 bg-emerald-600 text-white">{tr("Khách chọn", "Client pick")}</Badge>}
                        </button>
                        <div className="space-y-1.5 p-2">
                          <div className="flex flex-wrap gap-1">
                            {errorsOf(it.id).map((f) => (
                              <span key={f} className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                                {QL[f]}
                              </span>
                            ))}
                          </div>
                          <p className="truncate text-[10px] text-stone-500">{it.fileName ?? ""}</p>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => setHidden([it.id], !hidden)}
                            className={`w-full rounded-full py-1 text-xs font-semibold ${hidden ? "bg-white text-stone-700 ring-1 ring-stone-300" : "bg-stone-900 text-white"}`}
                          >
                            {hidden ? tr("Hiện lại", "Show again") : tr("Ẩn khỏi khách", "Hide from clients")}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-stone-500">
                  {tr(
                    "Bộ lọc chỉ gợi ý: ảnh xóa phông mạnh, ảnh cố ý tối (low-key) hay khoảnh khắc nhắm mắt cười vẫn có thể bị đánh dấu. Bấm vào ảnh để xem to trước khi ẩn.",
                    "These are only suggestions: strong bokeh, intentionally dark (low-key) photos or laughing with eyes closed may still be flagged. Tap a photo to view it large before hiding.",
                  )}
                </p>
              </>
            ))}

          {activeTab === "groups" && (
            <div className="space-y-3">
              {openGroups.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2.5">
                  <p className="text-sm text-stone-700">
                    {tr(
                      `${openGroups.length} nhóm ảnh chụp gần giống nhau. Bấm vào ảnh để chọn tấm giữ (chọn được nhiều tấm), các tấm còn lại sẽ ẩn khỏi khách.`,
                      `${openGroups.length} groups of near-identical shots. Tap photos to choose the keepers (several allowed); the rest are hidden from clients.`,
                    )}
                  </p>
                  {canHideInGroups > 0 && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => confirm(tr(`Áp dụng cho ${openGroups.length} nhóm: ẩn ${canHideInGroups} ảnh, giữ các tấm đã chọn?`, `Apply to ${openGroups.length} groups: hide ${canHideInGroups} photos and keep the chosen ones?`)) && applyGroups(openGroups)}
                      className="whitespace-nowrap rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {tr(`Áp dụng tất cả · ẩn ${canHideInGroups} ảnh`, `Apply all · hide ${canHideInGroups}`)}
                    </button>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><Icon name="check" /> {tr("Đã chọn xong mọi nhóm ảnh giống nhau.", "Every look-alike group is done.")}</p>
              )}

              {openGroups.map((g, gi) => (
                <GroupCard
                  key={groupKey(g)}
                  title={tr(`Nhóm ${gi + 1} · ${g.ids.length} ảnh`, `Group ${gi + 1} · ${g.ids.length} photos`)}
                  g={g}
                  keep={keepOf(g)}
                  hideCount={changesOf(g).hide.length}
                  pending={pending}
                  item={(id) => byId.get(id)}
                  isHidden={isHidden}
                  errorsOf={(id) => errorsOf(id).map((f) => QL[f])}
                  onToggle={(id) => toggleKeep(g, id)}
                  onView={(index) => setViewer({ group: g, index })}
                  onApply={() => applyGroups([g])}
                  onDismiss={() => setDismissed((prev) => new Set(prev).add(groupKey(g)))}
                />
              ))}

              {doneGroups.length > 0 && (
                <div>
                  <button type="button" onClick={() => setShowResolved((v) => !v)} className="text-sm font-semibold text-stone-600 hover:text-stone-900">
                    {showResolved ? "▾" : "▸"} {tr(`${doneGroups.length} nhóm đã chọn xong`, `${doneGroups.length} groups done`)}
                  </button>
                  {showResolved && (
                    <div className="mt-3 space-y-3">
                      {doneGroups.map((g) => (
                        <GroupCard
                          key={groupKey(g)}
                          done
                          title={tr(`${g.ids.length} ảnh · giữ ${keepOf(g).size}`, `${g.ids.length} photos · keeping ${keepOf(g).size}`)}
                          g={g}
                          keep={keepOf(g)}
                          hideCount={0}
                          pending={pending}
                          item={(id) => byId.get(id)}
                          isHidden={isHidden}
                          errorsOf={(id) => errorsOf(id).map((f) => QL[f])}
                          onToggle={(id) => toggleKeep(g, id)}
                          onView={(index) => setViewer({ group: g, index })}
                          onApply={() => setHidden(g.ids, false)}
                          onDismiss={() => setDismissed((prev) => new Set(prev).add(groupKey(g)))}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
              <p className="text-xs text-stone-500">
                {tr(
                  "Tấm có viền hồng là tấm giữ; mặc định là tấm nét nhất, ít lỗi nhất và mọi tấm khách đã chọn. Nhóm theo thứ tự tên file nên các tấm chụp liên tiếp được gom cùng nhau.",
                  "Pink-outlined photos are kept; by default the sharpest one with the fewest problems, plus anything a client picked. Groups follow file-name order, so burst shots stay together.",
                )}
              </p>
            </div>
          )}
        </>
      )}

      {viewer && (
        <Viewer
          ids={viewer.group.ids}
          index={viewer.index}
          isGroup={!!viewer.group.keep}
          keep={viewer.group.keep ? keepOf(viewer.group) : null}
          item={(id) => byId.get(id)}
          isHidden={isHidden}
          errorsOf={(id) => errorsOf(id).map((f) => QL[f])}
          onIndex={(index) => setViewer((v) => v && { ...v, index })}
          onToggleKeep={(id) => toggleKeep(viewer.group, id)}
          onToggleHidden={(id) => setHidden([id], !isHidden(id))}
          onClose={() => setViewer(null)}
        />
      )}
    </section>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: "red" | "amber" | "ok" }) {
  const c = tone === "red" ? "bg-red-50 text-red-700" : tone === "amber" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700";
  return (
    <div className={`rounded-xl px-3 py-1.5 ${c}`}>
      <p className="text-lg font-bold leading-tight">{n}</p>
      <p className="text-[11px] font-semibold">{label}</p>
    </div>
  );
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={on} onClick={onClick} className={`flex-1 rounded-md px-3 py-1.5 transition ${on ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}>
      {children}
    </button>
  );
}

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`absolute rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${className}`}>{children}</span>;
}

function GroupCard(props: {
  title: string;
  g: QcGroup;
  keep: Set<string>;
  hideCount: number;
  pending: boolean;
  done?: boolean;
  item: (id: string) => QcItem | undefined;
  isHidden: (id: string) => boolean;
  errorsOf: (id: string) => string[];
  onToggle: (id: string) => void;
  onView: (index: number) => void;
  onApply: () => void;
  onDismiss: () => void;
}) {
  const tr = useTr();
  const { g, keep } = props;
  return (
    <div className={`rounded-2xl p-3 ring-1 ${props.done ? "bg-stone-50 ring-stone-200" : "bg-white ring-stone-200"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {props.title}
          {!props.done && (
            <span className="font-normal text-stone-500">
              {" "}
              · {tr(`giữ ${keep.size}, ẩn ${props.hideCount}`, `keep ${keep.size}, hide ${props.hideCount}`)}
            </span>
          )}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={props.onDismiss} className="rounded-md px-3 py-1 text-xs font-semibold text-stone-500 hover:text-stone-900">
            {tr("Bỏ qua", "Skip")}
          </button>
          {props.done ? (
            <button type="button" disabled={props.pending} onClick={props.onApply} className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300 disabled:opacity-60">
              {tr("Hiện lại cả nhóm", "Show the whole group")}
            </button>
          ) : (
            <button type="button" disabled={props.pending || props.hideCount === 0} onClick={props.onApply} className="rounded-md bg-stone-900 px-3 py-1 text-xs font-semibold text-white disabled:opacity-40">
              {tr(`Giữ ${keep.size} · ẩn ${props.hideCount}`, `Keep ${keep.size} · hide ${props.hideCount}`)}
            </button>
          )}
        </div>
      </div>
      <ul className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
        {g.ids.map((id, i) => {
          const it = props.item(id);
          const kept = keep.has(id);
          const hidden = props.isHidden(id);
          return (
            <li key={id} className="w-24 shrink-0 sm:w-28">
              <div className={`relative overflow-hidden rounded-xl ring-2 transition ${kept ? "ring-rose-500" : "ring-transparent"}`}>
                <button type="button" onClick={() => props.onToggle(id)} aria-pressed={kept} aria-label={kept ? tr("Bỏ giữ tấm này", "Unkeep") : tr("Giữ tấm này", "Keep this one")} className="block w-full">
                  <img src={studioMediaUrl(id, "thumb")} alt="" loading="lazy" className={`aspect-square w-full object-cover transition ${kept ? "" : "opacity-55 grayscale-[40%]"}`} />
                </button>
                {kept && <Badge className="left-1 top-1 bg-rose-500 text-white"><Icon name="check" /> {tr("Giữ", "Keep")}</Badge>}
                {!kept && hidden && <Badge className="left-1 top-1 bg-stone-900/80 text-white">{tr("Đã ẩn", "Hidden")}</Badge>}
                {it?.picked && <Badge className="bottom-1 left-1 bg-emerald-600 text-white">{tr("Khách chọn", "Client pick")}</Badge>}
                <button
                  type="button"
                  onClick={() => props.onView(i)}
                  aria-label={tr("Xem to", "View large")}
                  className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/45 text-xs text-white backdrop-blur transition hover:bg-black/70"
                >
                  <Icon name="search" />
                </button>
              </div>
              <p className="mt-1 truncate text-[10px] text-stone-500">
                {id === g.keep && <span className="font-semibold text-rose-600">{tr("Nét nhất · ", "Sharpest · ")}</span>}
                {it?.fileName ?? ""}
              </p>
              {props.errorsOf(id).length > 0 && <p className="truncate text-[10px] font-semibold text-red-600">{props.errorsOf(id).join(" · ")}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Xem ảnh to để so biểu cảm trước khi chọn; ← → chuyển ảnh, Esc đóng */
function Viewer(props: {
  ids: string[];
  index: number;
  isGroup: boolean;
  keep: Set<string> | null;
  item: (id: string) => QcItem | undefined;
  isHidden: (id: string) => boolean;
  errorsOf: (id: string) => string[];
  onIndex: (i: number) => void;
  onToggleKeep: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const id = props.ids[props.index];
  if (!id) return null;
  const it = props.item(id);
  const kept = props.keep?.has(id) ?? false;
  const hidden = props.isHidden(id);
  const errors = props.errorsOf(id);
  const go = (d: number) => props.onIndex(Math.min(props.ids.length - 1, Math.max(0, props.index + d)));
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/90 text-white" role="dialog" aria-modal="true" onClick={props.onClose}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm" onClick={(e) => e.stopPropagation()}>
        <p className="min-w-0 truncate">
          {props.index + 1}/{props.ids.length} · {it?.fileName ?? ""}
          {errors.length > 0 && <span className="ml-2 text-red-300">{errors.join(" · ")}</span>}
          {it?.picked && <span className="ml-2 text-emerald-300">{tr("Khách đã chọn", "Picked by a client")}</span>}
        </p>
        <button type="button" onClick={props.onClose} className="rounded-md px-3 py-1 text-lg leading-none hover:bg-white/10" aria-label={tr("Đóng", "Close")}>
          <Icon name="close" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1" onClick={(e) => e.stopPropagation()}>
        <img key={id} src={studioMediaUrl(id, "preview")} alt="" className="absolute inset-0 h-full w-full object-contain" />
        {props.index > 0 && (
          <button type="button" onClick={() => go(-1)} aria-label={tr("Ảnh trước", "Previous")} className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-xl hover:bg-black/70">
            <Icon name="back" />
          </button>
        )}
        {props.index < props.ids.length - 1 && (
          <button type="button" onClick={() => go(1)} aria-label={tr("Ảnh sau", "Next")} className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-xl hover:bg-black/70">
            <Icon name="next" />
          </button>
        )}
      </div>
      <div className="space-y-3 px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center gap-2">
          {props.isGroup ? (
            <button type="button" onClick={() => props.onToggleKeep(id)} className={`rounded-lg px-5 py-2 text-sm font-semibold ${kept ? "bg-rose-500 text-white" : "bg-white text-stone-900"}`}>
              {kept ? `✓ ${tr("Đang giữ tấm này", "Keeping this one")}` : tr("Giữ tấm này", "Keep this one")}
            </button>
          ) : (
            <button type="button" onClick={() => props.onToggleHidden(id)} className="rounded-lg bg-white px-5 py-2 text-sm font-semibold text-stone-900">
              {hidden ? tr("Hiện lại với khách", "Show to clients") : tr("Ẩn khỏi khách", "Hide from clients")}
            </button>
          )}
        </div>
        <ul className="mx-auto flex max-w-full justify-center gap-1.5 overflow-x-auto">
          {props.ids.map((x, i) => (
            <li key={x} className="shrink-0">
              <button type="button" onClick={() => props.onIndex(i)} className={`block overflow-hidden rounded-md ring-2 ${i === props.index ? "ring-white" : props.keep?.has(x) ? "ring-rose-500" : "ring-transparent opacity-60"}`}>
                <img src={studioMediaUrl(x, "thumb")} alt="" className="h-12 w-12 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const chip = (on: boolean) =>
  `whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ring-1 transition ${on ? "bg-rose-500 text-white ring-rose-500" : "bg-white text-stone-700 ring-stone-200 hover:ring-rose-300"}`;

/** Nút Ẩn / Hiện trên từng ảnh ở lưới quản lý album */
export function HideButton({ albumId, id, hidden }: { albumId: string; id: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await setMediaHidden(albumId, [id], !hidden)))}
      className="rounded-full bg-black/40 px-2.5 py-1 backdrop-blur transition hover:bg-black/60"
    >
      {pending ? "…" : hidden ? tr("Hiện", "Show") : tr("Ẩn", "Hide")}
    </button>
  );
}
