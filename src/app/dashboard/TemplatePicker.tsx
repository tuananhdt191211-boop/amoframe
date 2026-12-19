"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Plan } from "@/generated/prisma/enums";
import { FieldErrors } from "@/components/ui";
import { PLANS } from "@/lib/plans";
import { CATEGORY_LABEL, OPENING_LABEL, TEMPLATES, categoryLabel, categoryOf, openingLabel, type Category, type Opening, type Template } from "@/templates";
import { COLOR_FAMILIES, colorFamily, type ColorFamily } from "@/templates/palette";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { TemplateThumb } from "@/templates/TemplateThumb";
import { Icon } from "@/components/MenuIcon";

/**
 * Bước "Chọn mẫu" của form thiệp. Render radio name="templateId" (không điều khiển, defaultChecked):
 * form cha đọc giá trị qua FormData và tự bắt sự kiện change (nổi bọt) để làm mới khung xem trước.
 * Giữ nguyên props và name="templateId" khi đổi giao diện bên trong.
 *
 * Bộ lọc chỉ ẩn bằng CSS: mọi radio luôn được render, nên mẫu đang chọn vẫn nằm trong FormData
 * kể cả khi bị lọc khuất. Chọn mẫu bằng nút (ngẫu nhiên, gợi ý, "Chọn mẫu này" trong cửa sổ xem thử)
 * đi qua `pick()`: đánh dấu radio rồi phát sự kiện change như khi khách bấm.
 *
 * Thông minh hơn lưới cũ: thẻ "Đang dùng" ở đầu, gợi ý cùng phong cách, lọc theo phong cách, màu chủ đạo,
 * màn mở đầu và gói, thử ngẫu nhiên, xem thử màn mở đầu ngay trong form (iframe /templates/[id]/frame),
 * và ảnh thu nhỏ dùng ảnh cưới của chính khách (`photo`) khi đã có.
 */
const PAGE = 24;
const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const OPENINGS = Object.keys(OPENING_LABEL) as Opening[];
type PlanFilter = "all" | "free" | "premium";

function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
}

const FAMILY = new Map(TEMPLATES.map((t) => [t.id, colorFamily(t.colors.accent)]));

export function TemplatePicker({
  value,
  plan,
  errors,
  photo,
}: {
  value: string;
  plan: Plan;
  errors?: string[];
  /** Ảnh cưới của khách (cỡ nhỏ) để ảnh thu nhỏ của mẫu dùng thay ảnh minh họa */
  photo?: string;
}) {
  const limits = PLANS[plan];
  const tr = useTr();
  const ui = useSiteLang();
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(value);
  const [cat, setCat] = useState<Category | "all">("all");
  const [planF, setPlanF] = useState<PlanFilter>("all");
  const [family, setFamily] = useState<ColorFamily | "all">("all");
  const [opening, setOpening] = useState<Opening | "all">("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [preview, setPreview] = useState<Template | null>(null);
  const [usePhoto, setUsePhoto] = useState(!!photo);

  const current = TEMPLATES.find((t) => t.id === selected) ?? TEMPLATES[0];
  const locked = (t: Template) => t.premium && !limits.premiumTemplates;
  const thumbPhoto = usePhoto ? photo : undefined;

  const query = norm(q.trim());
  const matches = (t: Template) =>
    (cat === "all" || categoryOf(t) === cat) &&
    (planF === "all" || (planF === "free" ? !t.premium : t.premium)) &&
    (family === "all" || FAMILY.get(t.id) === family) &&
    (opening === "all" || t.opening === opening) &&
    (!query || norm(`${t.name} ${t.description} ${CATEGORY_LABEL[categoryOf(t)]} ${OPENING_LABEL[t.opening]} ${openingLabel(t.opening, "en")} ${categoryLabel(categoryOf(t), "en")}`).includes(query));

  const matched = TEMPLATES.filter(matches);
  const total = matched.length;
  const visibleIds = new Set(matched.slice(0, limit).map((t) => t.id));
  const filtering = cat !== "all" || planF !== "all" || family !== "all" || opening !== "all" || !!query;

  // Số mẫu theo từng phong cách / màu (trong phạm vi các bộ lọc còn lại) để chip hiện số và ẩn nhóm rỗng
  const catCount = useMemo(() => {
    const m = new Map<Category, number>();
    for (const t of TEMPLATES) m.set(categoryOf(t), (m.get(categoryOf(t)) ?? 0) + 1);
    return m;
  }, []);
  const familyCount = useMemo(() => {
    const m = new Map<ColorFamily, number>();
    for (const f of FAMILY.values()) m.set(f, (m.get(f) ?? 0) + 1);
    return m;
  }, []);

  /** Gợi ý: cùng phong cách với mẫu đang dùng, rồi cùng màn mở đầu; bỏ mẫu bị khóa */
  const suggestions = useMemo(() => {
    const pool = TEMPLATES.filter((t) => t.id !== current.id && !(t.premium && !limits.premiumTemplates));
    const same = pool.filter((t) => categoryOf(t) === categoryOf(current));
    const i = TEMPLATES.indexOf(current);
    const rotate = (list: Template[]) => [...list.filter((t) => TEMPLATES.indexOf(t) > i), ...list.filter((t) => TEMPLATES.indexOf(t) < i)];
    const picked = rotate(same).slice(0, 6);
    if (picked.length < 6) picked.push(...rotate(pool.filter((t) => t.opening === current.opening && !picked.includes(t))).slice(0, 6 - picked.length));
    return picked;
  }, [current, limits.premiumTemplates]);

  // Khách bấm một radio: ghi nhận mẫu đang dùng (sự kiện change nổi bọt lên đây trước khi tới form)
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onChange = (e: Event) => {
      const input = e.target as HTMLInputElement;
      if (input.name === "templateId" && input.checked) setSelected(input.value);
    };
    el.addEventListener("change", onChange);
    return () => el.removeEventListener("change", onChange);
  }, []);

  function pick(id: string) {
    const input = root.current?.querySelector<HTMLInputElement>(`input[name="templateId"][value="${CSS.escape(id)}"]`);
    if (!input || input.disabled) return;
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    setSelected(id);
  }

  function pickRandom() {
    const pool = (filtering ? matched : TEMPLATES).filter((t) => !locked(t) && t.id !== current.id);
    if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)].id);
  }

  function reset() {
    setCat("all");
    setPlanF("all");
    setFamily("all");
    setOpening("all");
    setQ("");
    setLimit(PAGE);
  }

  const chip = (active: boolean, onClick: () => void, children: ReactNode, key: string) => (
    <button
      key={key}
      type="button"
      onClick={() => {
        onClick();
        setLimit(PAGE);
      }}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"
      }`}
    >
      {children}
    </button>
  );

  const previewHref = (t: Template) => `${ui === "en" ? "/en" : ""}/templates/${t.id}`;

  return (
    <div ref={root}>
      {/* ---------- Mẫu đang dùng ---------- */}
      <div className="flex gap-4 rounded-2xl border border-stone-200 bg-gradient-to-br from-rose-50/70 via-white to-orange-50/60 p-3 sm:p-4">
        <button
          type="button"
          onClick={() => setPreview(current)}
          className="group relative w-24 shrink-0 overflow-hidden rounded-xl shadow-md ring-1 ring-black/5 sm:w-28"
          aria-label={tr(`Xem thử mẫu ${current.name}`, `Preview ${current.name}`)}
        >
          <TemplateThumb template={current} photo={thumbPhoto} />
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/30 group-hover:opacity-100">
            <Icon name="eye" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-600">{tr("Đang dùng", "Current template")}</p>
          <p className="mt-0.5 truncate text-lg font-semibold">{current.name}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">
            {categoryLabel(categoryOf(current), ui)} · {openingLabel(current.opening, ui)}
            {ui === "vi" && ` · ${current.description}`}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            {[current.colors.bg, current.colors.accent, current.colors.text].map((c, k) => (
              <span key={k} className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10" style={{ background: c }} />
            ))}
            <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${current.premium ? "bg-gradient-to-r from-rose-500 to-orange-400 text-white" : "bg-emerald-50 text-emerald-700"}`}>
              {current.premium ? "Premium" : tr("Miễn phí", "Free")}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setPreview(current)} className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-700">
              <Icon name="eye" /> {tr("Xem màn mở đầu", "Watch the opening")}
            </button>
            <button type="button" onClick={pickRandom} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-stone-500">
              <Icon name="shuffle" /> {tr("Thử mẫu ngẫu nhiên", "Surprise me")}
            </button>
          </div>
        </div>
      </div>

      {/* ---------- Gợi ý ---------- */}
      {!filtering && suggestions.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-semibold">{tr("Gợi ý cùng phong cách", "Similar templates")}</p>
          <div className="-mx-1 mt-2 flex gap-3 overflow-x-auto px-1 pb-2">
            {suggestions.map((t) => (
              <button key={t.id} type="button" onClick={() => pick(t.id)} className="group w-24 shrink-0 text-left">
                <span className="block overflow-hidden rounded-lg ring-1 ring-stone-200 transition group-hover:ring-2 group-hover:ring-rose-400">
                  <TemplateThumb template={t} photo={thumbPhoto} />
                </span>
                <span className="mt-1 block truncate text-xs font-medium">{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---------- Bộ lọc ---------- */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400">
              <Icon name="search" />
            </span>
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setLimit(PAGE);
              }}
              // không có name: không lọt vào FormData của form thiệp
              placeholder={tr(`Tìm trong ${TEMPLATES.length} mẫu: hoa hồng, sen, vé máy bay…`, `Search ${TEMPLATES.length} templates: rose, lotus, boarding pass…`)}
              className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-stone-400"
            />
          </div>
          <div className="flex shrink-0 rounded-xl border border-stone-200 bg-white p-0.5 text-xs font-medium" role="group" aria-label={tr("Gói", "Plan")}>
            {(
              [
                ["all", tr("Tất cả", "All")],
                ["free", tr("Miễn phí", "Free")],
                ["premium", "Premium"],
              ] as [PlanFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={planF === k}
                onClick={() => {
                  setPlanF(k);
                  setLimit(PAGE);
                }}
                className={`rounded-lg px-3 py-2 transition ${planF === k ? "bg-stone-900 text-white" : "text-stone-600 hover:text-stone-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {chip(cat === "all", () => setCat("all"), tr("Mọi phong cách", "All styles"), "all")}
          {CATEGORIES.filter((c) => catCount.has(c)).map((c) =>
            chip(
              cat === c,
              () => setCat(cat === c ? "all" : c),
              <>
                {categoryLabel(c, ui)} <span className="opacity-50">{catCount.get(c)}</span>
              </>,
              c,
            ),
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1.5" role="group" aria-label={tr("Màu chủ đạo", "Main colour")}>
            <span className="mr-1 text-xs text-stone-500">{tr("Màu", "Colour")}</span>
            {COLOR_FAMILIES.filter((f) => familyCount.has(f.key)).map((f) => (
              <button
                key={f.key}
                type="button"
                title={tr(f.vi, f.en)}
                aria-label={tr(f.vi, f.en)}
                aria-pressed={family === f.key}
                onClick={() => {
                  setFamily(family === f.key ? "all" : f.key);
                  setLimit(PAGE);
                }}
                className={`h-6 w-6 rounded-full ring-offset-2 transition ${family === f.key ? "ring-2 ring-stone-900" : "ring-1 ring-black/10 hover:scale-110"}`}
                style={{ background: f.swatch }}
              />
            ))}
          </div>
          <select
            value={opening}
            onChange={(e) => {
              setOpening(e.target.value as Opening | "all");
              setLimit(PAGE);
            }}
            aria-label={tr("Màn mở đầu", "Opening")}
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-stone-400"
          >
            <option value="all">{tr("Mọi màn mở đầu", "Any opening")}</option>
            {OPENINGS.map((o) => (
              <option key={o} value={o}>
                {openingLabel(o, ui)}
              </option>
            ))}
          </select>
          {photo && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-stone-600">
              <input type="checkbox" checked={usePhoto} onChange={(e) => setUsePhoto(e.target.checked)} className="accent-rose-500" />
              {tr("Xem mẫu với ảnh của bạn", "Show templates with your photo")}
            </label>
          )}
          <span className="ml-auto text-xs text-stone-500">
            {total} {tr("mẫu", "templates")}
            {filtering && (
              <button type="button" onClick={reset} className="ml-2 font-semibold text-rose-600 hover:underline">
                {tr("Bỏ lọc", "Clear")}
              </button>
            )}
          </span>
        </div>
      </div>

      {/* ---------- Lưới mẫu ---------- */}
      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
        {TEMPLATES.map((t) => {
          const isLocked = locked(t);
          const visible = visibleIds.has(t.id);
          return (
            <label key={t.id} className={`${visible ? "block" : "hidden"} group ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
              <input type="radio" name="templateId" value={t.id} defaultChecked={value === t.id} disabled={isLocked} className="peer sr-only" />
              <div className="relative overflow-hidden rounded-2xl shadow-sm ring-1 ring-stone-200 transition group-hover:shadow-md peer-checked:ring-[3px] peer-checked:ring-rose-500 peer-focus-visible:ring-2 peer-focus-visible:ring-rose-400">
                {visible ? <TemplateThumb template={t} photo={thumbPhoto} /> : <div className="aspect-[3/4]" />}
                {isLocked && (
                  <span className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/55 via-black/10 to-transparent pb-3 text-[11px] font-semibold text-white">
                    <Icon name="lock" /> {tr("Cần gói Premium", "Needs Premium")}
                  </span>
                )}
                {t.premium && !isLocked && (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-gradient-to-r from-rose-500 to-orange-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">Premium</span>
                )}
                {t.id === selected && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-xs font-bold text-white shadow">✓</span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setPreview(t);
                  }}
                  className="absolute bottom-1.5 right-1.5 flex h-8 items-center gap-1 rounded-full bg-white/95 px-2.5 text-[11px] font-semibold text-stone-800 opacity-100 shadow transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  aria-label={tr(`Xem thử ${t.name}`, `Preview ${t.name}`)}
                >
                  <Icon name="eye" />
                  <span className="hidden sm:inline">{tr("Xem thử", "Preview")}</span>
                </button>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: t.colors.accent }} aria-hidden />
                <span className="truncate font-semibold">{t.name}</span>
              </p>
              <p className="truncate text-[11px] text-stone-500">{openingLabel(t.opening, ui)}</p>
            </label>
          );
        })}
      </div>

      {total === 0 && (
        <p className="py-8 text-center text-sm text-stone-500">
          {tr("Không có mẫu khớp bộ lọc.", "No templates match.")}{" "}
          <button type="button" onClick={reset} className="font-semibold text-rose-600 hover:underline">
            {tr("Bỏ lọc", "Clear filters")}
          </button>
        </p>
      )}
      {total > limit && (
        <button
          type="button"
          onClick={() => setLimit((l) => l + PAGE)}
          className="mt-5 w-full rounded-xl border border-stone-200 bg-white py-2.5 text-sm font-medium hover:border-stone-400"
        >
          {tr("Xem thêm mẫu", "More templates")} ({total - limit})
        </button>
      )}
      <FieldErrors errors={errors} />
      {!limits.premiumTemplates && (
        <p className="mt-3 text-xs text-stone-500">
          <Icon name="lock" /> {tr(`Mẫu Premium mở khóa khi nâng cấp gói ${PLANS.PREMIUM.label}.`, `Premium templates unlock when you upgrade to ${PLANS.PREMIUM.label}.`)}
        </p>
      )}

      {preview && (
        <TemplateQuickView
          t={preview}
          src={`${previewHref(preview)}/frame`}
          fullHref={previewHref(preview)}
          locked={locked(preview)}
          active={preview.id === selected}
          onPick={() => {
            pick(preview.id);
            setPreview(null);
          }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

/** Cửa sổ xem thử một mẫu trong khung điện thoại (đúng màn mở đầu, hiệu ứng như khách thấy), chọn ngay tại chỗ */
function TemplateQuickView({
  t,
  src,
  fullHref,
  locked,
  active,
  onPick,
  onClose,
}: {
  t: Template;
  src: string;
  fullHref: string;
  locked: boolean;
  active: boolean;
  onPick: () => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const ui = useSiteLang();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.name}
        className="flex max-h-[96dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[2rem] bg-stone-950 p-2 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 pb-2 pt-1 text-white">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{t.name}</p>
            <p className="truncate text-[11px] text-white/60">
              {categoryLabel(categoryOf(t), ui)} · {openingLabel(t.opening, ui)}
            </p>
          </div>
          <a href={fullHref} target="_blank" rel="noopener" className="rounded-lg px-2 py-1 text-xs text-white/70 hover:bg-white/10" title={tr("Mở trang xem thử", "Open preview page")}>
            ↗
          </a>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-white/70 hover:bg-white/10" aria-label={tr("Đóng", "Close")}>
            ✕
          </button>
        </div>
        <iframe key={t.id} src={src} title={t.name} className="h-[min(760px,calc(96dvh-8rem))] w-full rounded-[1.5rem] border-0" style={{ background: t.colors.bg }} allow="autoplay; fullscreen" />
        <div className="px-2 pb-1 pt-2">
          {locked ? (
            <p className="py-2 text-center text-xs text-white/70">
              <Icon name="lock" /> {tr(`Mẫu Premium: nâng cấp gói ${PLANS.PREMIUM.label} để dùng.`, `Premium template: upgrade to ${PLANS.PREMIUM.label} to use it.`)}
            </p>
          ) : (
            <button
              type="button"
              onClick={onPick}
              disabled={active}
              className="w-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {active ? tr("Đang dùng mẫu này", "This is your template") : tr("Chọn mẫu này", "Use this template")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
