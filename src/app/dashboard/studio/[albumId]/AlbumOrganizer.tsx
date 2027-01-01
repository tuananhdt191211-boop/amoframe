"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import { useState, useTransition } from "react";
import { saveSections, setCameraShift, setPhotoOrder } from "@/app/actions/studio-arrange";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { MAX_SECTIONS, SECTION_IDEAS, suggestSections, type PhotoOrder, type Section } from "@/lib/album-order";
import { studioMediaUrl } from "@/lib/studio-tags";

type OrgPhoto = { id: string; v: string; at: number | null; camera: string | null; sectionId: string | null };
export type OrganizerProps = { albumId: string; order: PhotoOrder; sections: Section[]; shifts: Record<string, number>; photos: OrgPhoto[] };

type Draft = Section & { count: number; to: number | null; sample: string[] };

const clock = (t: number) => new Date(t).toISOString().slice(11, 16);
const dayOf = (t: number) => `${new Date(t).getUTCDate()}/${new Date(t).getUTCMonth() + 1}`;
const range = (a: number, b: number) => (dayOf(a) === dayOf(b) ? `${dayOf(a)}, ${clock(a)} - ${clock(b)}` : `${dayOf(a)} ${clock(a)} - ${dayOf(b)} ${clock(b)}`);

/** Xếp ảnh: thứ tự, chia phần theo buổi chụp, chỉnh lệch giờ giữa các máy */
export function AlbumOrganizer({ albumId, order, sections, shifts, photos }: OrganizerProps) {
  const tr = useTr();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft[] | null>(null);
  /** Bản nháp chia lại từ đầu theo giờ chụp (khác với chỉ đổi tên, gộp phần đang có) */
  const [fresh, setFresh] = useState(false);

  const at = (p: OrgPhoto) => (p.at === null ? null : p.at + (p.camera ? (shifts[p.camera] ?? 0) : 0) * 1000);
  const timed = photos.filter((p) => p.at !== null).length;
  const byId = new Map(photos.map((p) => [p.id, p]));
  const cameras = [...new Set(photos.flatMap((p) => (p.at !== null && p.camera ? [p.camera] : [])))].map((name) => {
    const times = photos.filter((p) => p.camera === name && p.at !== null).map((p) => at(p)!);
    return { name, count: times.length, from: times.reduce((a, b) => Math.min(a, b)), to: times.reduce((a, b) => Math.max(a, b)) };
  });

  const run = (work: () => Promise<{ ok: boolean }>, after?: () => void) =>
    start(async () => {
      setError("");
      const r = await work().catch(() => ({ ok: false }));
      if (r.ok) after?.();
      else setError(tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."));
    });

  const suggest = () => {
    const found = suggestSections(photos.map((p) => ({ id: p.id, at: at(p) })));
    if (!found.length) return setError(tr("Chưa thấy quãng nghỉ nào đủ dài để tách phần. Bạn vẫn tự chia được: bấm Chọn nhiều ảnh, rồi Chuyển sang phần.", "No break is long enough to split on. You can still do it by hand: Select photos, then Move to section."));
    setError("");
    setFresh(true);
    setDraft(found);
  };
  const edit = () => {
    setError("");
    setFresh(false);
    setDraft(
      sections.map((s) => {
        const mine = photos.filter((p) => p.sectionId === s.id);
        const times = mine.flatMap((p) => at(p) ?? []);
        return { ...s, count: mine.length, to: times.length ? times.reduce((a, b) => Math.max(a, b)) : null, sample: mine.slice(0, 4).map((p) => p.id) };
      }),
    );
  };
  const rename = (i: number, title: string) => setDraft((d) => d!.map((s, k) => (k === i ? { ...s, title } : s)));
  const move = (i: number, by: number) =>
    setDraft((d) => {
      const next = [...d!];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  /** Gộp vào phần đứng trên: phần trên giữ tên, nhận thêm ảnh */
  const merge = (i: number) =>
    setDraft((d) => d!.flatMap((s, k) => (k === i ? [] : k === i - 1 ? [{ ...s, count: s.count + d![i].count, to: d![i].to ?? s.to, sample: [...s.sample, ...d![i].sample].slice(0, 4) }] : [s])));

  const orders: [PhotoOrder, string][] = [
    ["SHOT", tr("Giờ chụp", "Capture time")],
    ["NAME", tr("Tên file", "File name")],
    ["NEW", tr("Mới tải lên trước", "Newest upload first")],
    ["MANUAL", tr("Tự xếp", "By hand")],
  ];

  return (
    <div className="card mt-4 space-y-4 !p-4 sm:!p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-stone-700">
          {tr("Xếp ảnh theo", "Order by")}
          <select value={order} disabled={busy} onChange={(e) => run(() => setPhotoOrder(albumId, e.target.value))} className="h-10 rounded-lg bg-white px-2 ring-1 ring-stone-200">
            {orders.map(([k, label]) => (
              <option key={k} value={k} disabled={k === "NEW" && sections.length > 0}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {timed >= 6 && (
          <button type="button" onClick={suggest} disabled={busy} className="btn-secondary">
            <Icon name="wand" /> {sections.length ? tr("Chia phần lại theo giờ chụp", "Split again by capture time") : tr("Tự chia phần theo buổi", "Split into sections")}
          </button>
        )}
        {sections.length > 0 && !draft && (
          <button type="button" onClick={edit} disabled={busy} className="text-sm font-semibold text-rose-600 hover:underline">
            {tr("Đổi tên, gộp phần", "Rename or merge sections")}
          </button>
        )}
        {busy && <span className="text-sm text-stone-500" role="status">{tr("Đang xếp…", "Arranging…")}</span>}
      </div>

      {order === "NEW" && (
        <p className="text-sm text-amber-800">
          {tr("Khách đang thấy ảnh tải lên sau cùng trước tiên, nghĩa là buổi chụp bị ngược. Chọn Giờ chụp hoặc Tên file để ảnh chạy từ đầu buổi tới cuối buổi.", "Clients now see the last upload first, so the day runs backwards. Choose Capture time or File name to show it from start to finish.")}
        </p>
      )}
      {order === "SHOT" && timed < photos.length && (
        <p className="text-xs text-stone-500">
          {timed === 0
            ? tr("Ảnh trong album không lưu giờ chụp nên đang xếp theo tên file.", "These photos carry no capture time, so they follow file names.")
            : tr(`${photos.length - timed} ảnh không lưu giờ chụp, được đặt cạnh ảnh liền trước theo tên file.`, `${photos.length - timed} photos have no capture time; each sits after the one before it by file name.`)}
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {draft && (
        <div className="space-y-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200/70 sm:p-4">
          <p className="text-sm text-stone-600">
            {fresh
              ? tr("Tách theo những quãng nghỉ dài giữa buổi. Tên chỉ là gợi ý theo giờ, bạn sửa lại cho đúng rồi lưu.", "Split at the long breaks of the day. The names are only guesses from the time; fix them, then save.")
              : tr("Khách thấy tên phần trên album và bấm để nhảy tới.", "Clients see these names in the album and tap to jump.")}
          </p>
          <datalist id="section-ideas">
            {SECTION_IDEAS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <ol className="space-y-2">
            {draft.map((s, i) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-stone-200/70">
                <span className="flex shrink-0 gap-1">
                  {s.sample.map((id) => (
                    <img key={id} src={studioMediaUrl(id, "thumb", byId.get(id)?.v)} alt="" loading="lazy" className="size-10 rounded-md object-cover" />
                  ))}
                </span>
                <span className="min-w-40 flex-1">
                  <input value={s.title} onChange={(e) => rename(i, e.target.value)} maxLength={60} list="section-ideas" aria-label={tr(`Tên phần ${i + 1}`, `Section ${i + 1} name`)} className="field-input !py-1.5 text-sm" />
                  <span className="mt-1 block text-xs text-stone-500">
                    {s.count} {tr("ảnh", "photos")}
                    {s.from !== null && s.to !== null && ` · ${range(Math.min(s.from, s.to), s.to)}`}
                  </span>
                </span>
                <span className="flex gap-3 text-xs font-semibold text-stone-500">
                  {!fresh && i > 0 && (
                    <button type="button" onClick={() => move(i, -1)} aria-label={tr("Đưa lên", "Move up")} className="px-1 hover:text-stone-900">
                      ↑
                    </button>
                  )}
                  {!fresh && i < draft.length - 1 && (
                    <button type="button" onClick={() => move(i, 1)} aria-label={tr("Đưa xuống", "Move down")} className="px-1 hover:text-stone-900">
                      ↓
                    </button>
                  )}
                  {fresh && i > 0 && (
                    <button type="button" onClick={() => merge(i)} className="hover:text-rose-600">
                      {tr("Gộp lên phần trên", "Merge up")}
                    </button>
                  )}
                  {!fresh && (
                    <button type="button" onClick={() => setDraft((d) => d!.filter((x) => x.id !== s.id))} className="hover:text-red-600">
                      {tr("Bỏ phần", "Remove")}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || draft.some((s) => !s.title.trim()) || draft.length > MAX_SECTIONS}
              onClick={() => run(() => saveSections(albumId, draft.map(({ id, title, from }) => ({ id, title, from })), fresh), () => setDraft(null))}
              className="btn-primary"
            >
              {tr("Lưu các phần", "Save sections")}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
              {tr("Hủy", "Cancel")}
            </button>
            {sections.length > 0 && !fresh && (
              <button type="button" disabled={busy} onClick={() => confirm(tr("Bỏ hết các phần? Ảnh vẫn giữ nguyên.", "Remove all sections? The photos stay.")) && run(() => saveSections(albumId, []), () => setDraft(null))} className="text-sm font-semibold text-red-700 hover:underline sm:ml-auto">
                {tr("Bỏ chia phần", "Remove all sections")}
              </button>
            )}
          </div>
        </div>
      )}

      {cameras.length > 1 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-stone-700">
            <Icon name="camera" /> {tr(`${cameras.length} máy chụp: chỉnh giờ nếu có máy chạy lệch`, `${cameras.length} cameras: fix one whose clock is off`)}
          </summary>
          <p className="mt-2 text-stone-600">
            {tr(
              "Cách nhanh nhất: bấm Chọn nhiều ảnh, chọn hai ảnh của hai máy chụp cùng một khoảnh khắc, rồi bấm Hai ảnh này chụp cùng lúc. Hoặc nhập số phút cần cộng thêm cho từng máy.",
              "Quickest way: Select photos, pick two shots of the same moment from two cameras, then press Taken at the same moment. Or enter the minutes to add for each camera.",
            )}
          </p>
          <ul className="mt-3 space-y-2">
            {cameras.map((c) => (
              <li key={`${c.name}:${shifts[c.name] ?? 0}`}>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = Number(String(new FormData(e.currentTarget).get("min") ?? "").replace(",", "."));
                    if (Number.isFinite(v)) run(() => setCameraShift(albumId, c.name, Math.round(v * 60)));
                  }}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-stone-50 p-2.5"
                >
                  <span className="min-w-44 flex-1">
                    <b className="block break-words">{c.name}</b>
                    <span className="text-xs text-stone-500">
                      {c.count} {tr("ảnh", "photos")} · {range(c.from, c.to)}
                    </span>
                  </span>
                  <label className="flex items-center gap-2 text-xs font-semibold text-stone-600">
                    {tr("Cộng", "Add")}
                    <input name="min" type="number" step="any" defaultValue={Math.round(((shifts[c.name] ?? 0) / 60) * 100) / 100} className="field-input !w-24 !py-1.5 text-sm" />
                    {tr("phút", "min")}
                  </label>
                  <button disabled={busy} className="h-9 rounded-lg px-3 font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300 disabled:opacity-40">
                    {tr("Chỉnh", "Apply")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
