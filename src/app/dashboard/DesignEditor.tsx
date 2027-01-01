"use client";
/* eslint-disable @next/next/no-img-element -- ảnh hoa cắt nền nhỏ trong /public, không cần next/image */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { Icon } from "@/components/MenuIcon";
import { getTemplate, openingLabel, type Decor, type Effect, type Opening, type Template } from "@/templates";
import {
  COLOR_FIELDS,
  DECOR_STYLE_LABEL,
  EFFECT_LABEL,
  FLOWER_CHOICES,
  FONT_CHOICES,
  HIDE_CHOICES,
  OPENING_GROUPS,
  ORNAMENT_LABEL,
  PALETTES,
  REVEAL_LABEL,
  SEAL_DESIGN_LABEL,
  SEAL_FINISH_LABEL,
  TEXTFX_LABEL,
  applyDesign,
  contrast,
  fontKeyOf,
  openingTones,
  parseDesign,
  type ColorKey,
  type Design,
  type FontKey,
  type HideKey,
} from "@/templates/design";
import { flowerUrl, type Flower } from "@/templates/flowers";
import type { SealDesign, SealFinish } from "@/templates/Europe";
import { PHOTO_FAMILIES, familyOf, familySets, openingColors, openingThumb, type PhotoFamily } from "@/templates/photo-families";

/**
 * Bước "Thiết kế" của form thiệp: chỉnh màu, phông, màn mở, hiệu ứng, hoa, ẩn mục trên nền mẫu đang chọn.
 * Ghi JSON vào input ẩn name="design" (src/templates/design.ts); đổi giá trị bằng code nên phải gọi `onChange`
 * (form không nhận sự kiện input). Gói chưa có PLANS.customDesign vẫn chỉnh và xem thử được.
 * `onOpening`: bật khung xem trước kèm màn mở khi vừa chọn màn mở, tắt khi chỉnh thứ khác; `open` = mở lớp xem trước trên điện thoại.
 */
export function DesignEditor({ defaultValue, templateId, allowed, upgradeHref, onChange, onOpening }: { defaultValue: string; templateId: string; allowed: boolean; upgradeHref?: string; onChange: () => void; onOpening: (on: boolean, open?: boolean) => void }) {
  const tr = useTr();
  const ui = useSiteLang();
  const L = (x: { vi: string; en: string }) => (ui === "en" ? x.en : x.vi);
  const [d, setD] = useState<Design>(() => parseDesign(defaultValue) ?? {});
  const [tid, setTid] = useState(templateId);
  const root = useRef<HTMLDivElement>(null);
  const json = Object.keys(d).length ? JSON.stringify(d) : "";

  // Mẫu đang chọn ở bước Mẫu thiệp (radio templateId cùng form)
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const on = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.name === "templateId" && t.checked) setTid(t.value);
    };
    form.addEventListener("change", on);
    return () => form.removeEventListener("change", on);
  }, []);

  // Báo form đọc lại (xem trước + nháp) sau khi input ẩn đã có giá trị mới
  const notify = useRef(onChange);
  useEffect(() => {
    notify.current = onChange;
  }, [onChange]);
  // Chỉ báo khi giá trị thật sự đổi (Strict Mode chạy effect hai lần lúc mở)
  const last = useRef(json);
  useEffect(() => {
    if (last.current === json) return;
    last.current = json;
    notify.current();
  }, [json]);

  const base: Template = getTemplate(tid);
  const eff = useMemo(() => applyDesign(base, d), [base, d]);
  const set = (patch: Partial<Design>) => {
    onOpening("opening" in patch || "photoOpening" in patch);
    setD((cur) => {
      const next = { ...cur, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      return parseDesign(next) ?? {};
    });
  };
  const setColor = (k: ColorKey, v: string | undefined) => set({ colors: { ...d.colors, [k]: v } });

  // Mẫu không đặt màu khung ngày lễ thì nó pha từ màu nhấn: hiện màu nhấn
  const col = (k: ColorKey) => (k === "panel" ? (eff.colors.panel ?? eff.colors.accent) : eff.colors[k]);
  const hexOr = (v: string, f = "#000000") => (/^#[0-9a-f]{6}$/i.test(v) ? v : f);

  // Cảnh báo chữ khó đọc
  const warns: { text: string; fix?: () => void }[] = [];
  const pairs: [ColorKey, ColorKey, number, string, string][] = [
    ["text", "bg", 4.5, "Chữ chính khó đọc trên nền trang", "Main text is hard to read on the page background"],
    ["text", "surface", 4.5, "Chữ chính khó đọc trên nền khung", "Main text is hard to read on the card background"],
    ["muted", "bg", 3, "Chữ phụ quá nhạt so với nền", "Secondary text is too faint on the background"],
  ];
  for (const [fg, bg, min, vi, en] of pairs) {
    const r = contrast(col(fg), col(bg));
    if (r !== null && r < min) {
      const dark = (contrast("#1c1917", col(bg)) ?? 0) >= (contrast("#fafaf9", col(bg)) ?? 0);
      warns.push({ text: `${tr(vi, en)} (${r.toFixed(1)}, ${tr("nên từ", "aim for")} ${min})`, fix: () => setColor(fg, fg === "muted" ? (dark ? "#57534e" : "#d6d3d1") : dark ? "#1c1917" : "#fafaf9") });
    }
  }

  // Màn mở: nhóm dựng thật chọn thêm bộ màu; nhóm khác chỉ chọn kiểu
  const family = eff.photoOpening && familyOf(eff.photoOpening);
  const sets = family ? familySets(family, ...openingTones(eff)) : [];
  const pickOpening = (v: string) => {
    if (!v.startsWith("photo:")) return set({ opening: (v || undefined) as Opening | undefined, photoOpening: undefined });
    const f = v.slice(6) as PhotoFamily;
    const own = base.photoOpening && familyOf(base.photoOpening) === f ? base.photoOpening : undefined;
    set({ opening: undefined, photoOpening: own ?? familySets(f, ...openingTones(eff))[0] });
  };

  const decorMode: "template" | "none" | "custom" = d.decor === undefined ? "template" : d.decor === "none" ? "none" : "custom";
  const customDecor: Decor | undefined = typeof d.decor === "object" ? d.decor : undefined;
  const toggleFlower = (f: Flower) => {
    const cur = customDecor?.flowers ?? [];
    const flowers = cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f].slice(0, 4);
    set({ decor: flowers.length ? { flowers, style: customDecor?.style ?? base.decor?.style ?? "corners", ...(customDecor?.frame && { frame: true }) } : "none" });
  };
  const hidden = new Set(d.hide ?? []);

  const sel = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";
  const box = "rounded-2xl border border-stone-200 p-4";
  const lbl = "mb-2 flex items-center justify-between gap-2 text-sm font-semibold";
  const reset = (onClick: () => void) => (
    <button type="button" onClick={onClick} className="text-xs font-medium text-stone-500 underline-offset-2 hover:text-brand hover:underline">
      {tr("Theo mẫu", "Template default")}
    </button>
  );
  const fallback = (s: string) => `${tr("Theo mẫu", "Template")}: ${s}`;

  return (
    <div ref={root} className="space-y-5">
      <input type="hidden" name="design" value={json} />

      {!allowed && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {tr(
            "Tự thiết kế là tính năng Premium. Bạn chỉnh và xem thử thoải mái ở khung xem trước; khách chỉ thấy bản tự thiết kế sau khi nâng cấp.",
            "Custom design is a Premium feature. Try anything in the live preview; guests see your design after you upgrade.",
          )}{" "}
          {upgradeHref && (
            <Link href={upgradeHref} className="font-semibold underline">
              {tr("Nâng cấp", "Upgrade")}
            </Link>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
        <span>
          {tr("Đang chỉnh trên mẫu", "Editing on template")} <b className="text-stone-900">{base.name}</b>. {tr("Bố cục giữ theo mẫu để thiệp luôn đẹp trên điện thoại.", "The layout stays as designed so it always reads well on phones.")}
        </span>
        {json && (
          <button type="button" onClick={() => setD({})} className="rounded-md border border-stone-300 px-3 py-1 text-xs font-semibold hover:border-brand hover:text-brand">
            {tr("Đặt lại toàn bộ", "Reset everything")}
          </button>
        )}
      </div>

      {/* Màu sắc */}
      <section className={box}>
        <p className={lbl}>
          <span>
            <Icon name="palette" /> {tr("Màu sắc", "Colors")}
          </span>
          {d.colors && reset(() => set({ colors: undefined }))}
        </p>
        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
          {PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => set({ colors: p.colors })}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 py-1 pl-1 pr-2.5 text-xs font-medium hover:border-brand"
              title={L(p)}
            >
              <span className="flex overflow-hidden rounded-full ring-1 ring-stone-200">
                {(["bg", "accent", "text"] as const).map((k) => (
                  <span key={k} className="size-4" style={{ background: p.colors[k] }} />
                ))}
              </span>
              {L(p)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {COLOR_FIELDS.map((c) => (
            <label key={c.value} className="flex items-center gap-2 rounded-xl border border-stone-200 px-2 py-1.5 text-xs">
              <input type="color" value={hexOr(col(c.value))} onChange={(e) => setColor(c.value, e.target.value)} className="size-8 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-stone-800">{L(c)}</span>
                <span className="block truncate font-mono text-[10px] text-stone-500">{d.colors?.[c.value] ?? tr("theo mẫu", "template")}</span>
              </span>
            </label>
          ))}
        </div>
        {warns.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {warns.map((w) => (
              <li key={w.text} className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                {w.text}
                {w.fix && (
                  <button type="button" onClick={w.fix} className="font-semibold underline">
                    {tr("Tự sửa", "Fix it")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Phông chữ */}
      <section className={box}>
        <p className={lbl}>
          <span>{tr("Phông chữ", "Fonts")}</span>
          {(d.nameFont || d.headingFont) && reset(() => set({ nameFont: undefined, headingFont: undefined }))}
        </p>
        <FontRow
          title={tr("Tên cô dâu chú rể", "Couple's names")}
          sample="Minh Anh & Thu Hà"
          value={d.nameFont ?? fontKeyOf(base.nameFont)}
          kinds={["script", "hand", "serif"]}
          onPick={(k) => set({ nameFont: k })}
          big
        />
        <FontRow title={tr("Tiêu đề các mục", "Section headings")} sample={tr("Trân trọng kính mời", "Together with their families")} value={d.headingFont ?? fontKeyOf(base.headingFont)} kinds={["serif", "sans", "mono", "hand"]} onPick={(k) => set({ headingFont: k })} />
      </section>

      {/* Màn mở, hiệu ứng */}
      <section className={`${box} grid gap-4 sm:grid-cols-2`}>
        <div className="min-w-0 text-sm sm:col-span-2">
          <label className="block">
            <span className={lbl}>{tr("Màn mở thiệp", "Opening screen")}</span>
            <select value={d.photoOpening ? `photo:${familyOf(d.photoOpening)}` : d.opening ? (family ? `photo:${family}` : d.opening) : ""} onChange={(e) => pickOpening(e.target.value)} className={sel}>
              <option value="">{fallback(base.photoOpening ? L(PHOTO_FAMILIES.find((f) => f.key === familyOf(base.photoOpening!))!) : openingLabel(base.opening, ui))}</option>
              <optgroup label={tr("Giống thật, chọn được màu", "Lifelike, pick a colour")}>
                {PHOTO_FAMILIES.map((f) => (
                  <option key={f.key} value={`photo:${f.key}`}>
                    {L(f)}
                  </option>
                ))}
              </optgroup>
              {OPENING_GROUPS.map((g) => (
                <optgroup key={g.vi} label={L(g)}>
                  {g.items.map((o) => (
                    <option key={o} value={o}>
                      {openingLabel(o, ui)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => onOpening(true, true)} className="mt-2 rounded-md border border-stone-300 px-3 py-1 text-xs font-semibold hover:border-brand hover:text-brand">
            <Icon name="play" /> {tr("Xem thử màn mở", "Try the opening")}
          </button>
          {eff.photoOpening && (
            <div className="mt-3">
              <p className="mb-2 text-xs text-stone-500">
                {sets.length > 1 && <>{tr("Chọn màu, màu hợp với thiệp của bạn đứng trước.", "Pick a colour; the closest match to your invitation comes first.")} </>}
                <span className="font-semibold text-stone-700">{openingColors(eff.photoOpening, ui)}</span>
              </p>
              <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto p-0.5 sm:grid-cols-7">
                {sets.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => set({ opening: undefined, photoOpening: id })}
                    aria-pressed={id === eff.photoOpening}
                    aria-label={openingColors(id, ui)}
                    title={openingColors(id, ui)}
                    className={`overflow-hidden rounded-xl ring-offset-1 ${id === eff.photoOpening ? "ring-2 ring-brand" : "ring-1 ring-stone-200 hover:ring-stone-400"}`}
                  >
                    <img src={openingThumb(id)} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="block text-sm">
          <span className={lbl}>{tr("Hiệu ứng rơi", "Particle effect")}</span>
          <div className="flex gap-2">
            <select aria-label={tr("Hiệu ứng rơi", "Particle effect")} value={d.effect ?? ""} onChange={(e) => set({ effect: (e.target.value || undefined) as Effect | undefined })} className={sel}>
              <option value="">{fallback(L(EFFECT_LABEL[base.effect]))}</option>
              {(Object.keys(EFFECT_LABEL) as Effect[]).map((x) => (
                <option key={x} value={x}>
                  {L(EFFECT_LABEL[x])}
                </option>
              ))}
            </select>
            <input
              type="color"
              aria-label={tr("Màu hiệu ứng", "Effect color")}
              value={hexOr(eff.effectColor ?? eff.colors.accent)}
              onChange={(e) => set({ effectColor: e.target.value })}
              className="h-9 w-10 shrink-0 cursor-pointer rounded border border-stone-300 bg-white p-0.5"
            />
          </div>
        </div>
        <label className="block text-sm">
          <span className={lbl}>{tr("Các mục hiện ra khi cuộn", "Sections appear by")}</span>
          <select value={d.reveal ?? ""} onChange={(e) => set({ reveal: (e.target.value || undefined) as Template["reveal"] | undefined })} className={sel}>
            <option value="">{fallback(L(REVEAL_LABEL[base.reveal]))}</option>
            {(Object.keys(REVEAL_LABEL) as Template["reveal"][]).map((x) => (
              <option key={x} value={x}>
                {L(REVEAL_LABEL[x])}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className={lbl}>{tr("Chữ tên hiện ra", "Names appear by")}</span>
          <select value={d.textFx ?? ""} onChange={(e) => set({ textFx: (e.target.value || undefined) as Template["textFx"] | undefined })} className={sel}>
            <option value="">{fallback(L(TEXTFX_LABEL[base.textFx]))}</option>
            {(Object.keys(TEXTFX_LABEL) as Template["textFx"][]).map((x) => (
              <option key={x} value={x}>
                {L(TEXTFX_LABEL[x])}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* Hoa trang trí */}
      <section className={box}>
        <p className={lbl}>
          <span>{tr("Hoa trang trí và hoa văn", "Flowers and ornaments")}</span>
        </p>
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {(
            [
              ["template", tr("Theo mẫu", "Template default")],
              ["none", tr("Không dùng hoa", "No flowers")],
              ["custom", tr("Tự chọn hoa", "Choose flowers")],
            ] as const
          ).map(([m, label]) => (
            <label key={m} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 px-3 py-1 has-[:checked]:border-brand has-[:checked]:bg-brand/5">
              <input
                type="radio"
                name="design-decor-mode"
                className="accent-brand"
                checked={decorMode === m}
                onChange={() =>
                  set({
                    decor: m === "template" ? undefined : m === "none" ? "none" : { flowers: base.decor?.flowers.slice(0, 4) ?? ["peony-blush"], style: base.decor?.style ?? "corners" },
                  })
                }
              />
              {label}
            </label>
          ))}
        </div>
        {decorMode === "custom" && (
          <>
            <p className="mb-2 text-xs text-stone-500">{tr("Chọn tối đa 4 loại; hoa đầu tiên là hoa chính (to nhất).", "Pick up to 4; the first one is the main (largest) flower.")}</p>
            <div className="grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6">
              {FLOWER_CHOICES.map((f) => {
                const i = customDecor?.flowers.indexOf(f.value) ?? -1;
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => toggleFlower(f.value)}
                    aria-pressed={i >= 0}
                    className={`relative flex flex-col items-center rounded-xl border p-1 text-[10px] ${i >= 0 ? "border-brand bg-brand/5 ring-1 ring-brand" : "border-stone-200"}`}
                    title={f.label}
                  >
                    <img src={flowerUrl(f.value)} alt="" loading="lazy" className="h-12 w-full object-contain" />
                    <span className="w-full truncate">{f.label}</span>
                    {i >= 0 && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-white">{i + 1}</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className={lbl}>{tr("Cách đặt hoa", "Arrangement")}</span>
                <select value={customDecor?.style ?? "corners"} onChange={(e) => customDecor && set({ decor: { ...customDecor, style: e.target.value as Decor["style"] } })} className={sel}>
                  {(Object.keys(DECOR_STYLE_LABEL) as Decor["style"][]).map((x) => (
                    <option key={x} value={x}>
                      {L(DECOR_STYLE_LABEL[x])}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" className="accent-brand" checked={!!customDecor?.frame} onChange={(e) => customDecor && set({ decor: { ...customDecor, frame: e.target.checked || undefined } })} />
                {tr("Thêm cụm hoa nhỏ ở góc màn hình", "Small flowers in the screen corners")}
              </label>
            </div>
          </>
        )}
        <label className="mt-3 block text-sm">
          <span className={lbl}>{tr("Hoa văn ngăn cách (khi không dùng hoa)", "Divider ornament (without flowers)")}</span>
          <select value={d.ornament ?? ""} onChange={(e) => set({ ornament: (e.target.value || undefined) as Template["ornament"] | undefined })} className={sel}>
            <option value="">{fallback(L(ORNAMENT_LABEL[base.ornament]))}</option>
            {(Object.keys(ORNAMENT_LABEL) as Template["ornament"][]).map((x) => (
              <option key={x} value={x}>
                {L(ORNAMENT_LABEL[x])}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* Phong bì, dấu sáp */}
      <section className={`${box} space-y-3`}>
        <p className="text-sm font-semibold">
          {tr("Phong bì và dấu sáp", "Envelope and wax seal")}
          <span className="ml-1 font-normal text-stone-500">{tr("(cho các màn mở có phong bì, dấu sáp)", "(for openings with an envelope or seal)")}</span>
        </p>
        <div className="flex gap-3">
          <label className="flex items-center gap-2 text-xs">
            <input type="color" value={hexOr(eff.seal ?? eff.colors.accent)} onChange={(e) => set({ seal: e.target.value })} className="size-8 cursor-pointer rounded border-0 p-0" />
            {tr("Màu sáp", "Wax color")}
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input type="color" value={hexOr(eff.paper ?? eff.colors.surface, "#ffffff")} onChange={(e) => set({ paper: e.target.value })} className="size-8 cursor-pointer rounded border-0 p-0" />
            {tr("Màu giấy", "Paper color")}
          </label>
          {(d.seal || d.paper) && reset(() => set({ seal: undefined, paper: undefined }))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <select aria-label={tr("Hoa văn dấu sáp", "Seal design")} value={d.sealDesign ?? ""} onChange={(e) => set({ sealDesign: (e.target.value || undefined) as SealDesign | undefined })} className={sel}>
            <option value="">{fallback(L(SEAL_DESIGN_LABEL[base.sealDesign ?? "monogram"]))}</option>
            {(Object.keys(SEAL_DESIGN_LABEL) as SealDesign[]).map((x) => (
              <option key={x} value={x}>
                {L(SEAL_DESIGN_LABEL[x])}
              </option>
            ))}
          </select>
          <select aria-label={tr("Chất sáp", "Wax finish")} value={d.sealFinish ?? ""} onChange={(e) => set({ sealFinish: (e.target.value || undefined) as SealFinish | undefined })} className={sel}>
            <option value="">{fallback(L(SEAL_FINISH_LABEL[base.sealFinish ?? "pearl"]))}</option>
            {(Object.keys(SEAL_FINISH_LABEL) as SealFinish[]).map((x) => (
              <option key={x} value={x}>
                {L(SEAL_FINISH_LABEL[x])}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Ẩn mục */}
      <section className={box}>
        <p className={lbl}>
          <span>{tr("Ẩn bớt mục trên thiệp", "Hide sections")}</span>
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {HIDE_CHOICES.map((h) => (
            <label key={h.value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-brand"
                checked={hidden.has(h.value)}
                onChange={(e) => {
                  const next = new Set<HideKey>(hidden);
                  if (e.target.checked) next.add(h.value);
                  else next.delete(h.value);
                  set({ hide: next.size ? [...next] : undefined });
                }}
              />
              {L(h)}
            </label>
          ))}
        </div>
        {hidden.has("rsvp") && <p className="mt-2 text-xs text-amber-700">{tr("Ẩn xác nhận tham dự thì khách không báo được có đến hay không.", "Without RSVP, guests cannot tell you whether they are coming.")}</p>}
      </section>
    </div>
  );
}

function FontRow({ title, sample, value, kinds, onPick, big }: { title: string; sample: string; value?: FontKey; kinds: string[]; onPick: (k: FontKey) => void; big?: boolean }) {
  return (
    <div className="mb-3 last:mb-0">
      <p className="mb-1.5 text-xs font-semibold text-stone-500">{title}</p>
      <div className="flex gap-2 overflow-x-auto pb-1.5">
        {FONT_CHOICES.filter((f) => kinds.includes(f.kind))
          .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind))
          .map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => onPick(f.key)}
            aria-pressed={value === f.key}
            className={`shrink-0 rounded-xl border px-3 py-2 text-left ${value === f.key ? "border-brand bg-brand/5 ring-1 ring-brand" : "border-stone-200 hover:border-stone-400"}`}
          >
            <span className={`${f.className} block whitespace-nowrap ${big ? "text-2xl" : "text-lg"} leading-tight text-stone-900`}>{sample}</span>
            <span className="block text-[10px] text-stone-500">{f.label}</span>
          </button>
          ))}
      </div>
    </div>
  );
}
