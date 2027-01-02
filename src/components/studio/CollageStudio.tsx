"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { addCollages, collageToTop, deleteCollage, setCollageHidden, type CollageResult } from "@/app/actions/collages";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { COLLAGE_MAX, COLLAGE_MIN, suggestGroups, type ShotInfo } from "@/lib/collage";
import { DEFAULT_LOOK, collageOptions, designFrom, type CollageDesign } from "@/lib/studio-collage";
import { studioMediaUrl } from "@/lib/studio-tags";
import { CollageEditor } from "./CollageEditor";
import { CollageSave } from "./CollageSave";
import { CollageView } from "./CollageView";

export type StudioShot = ShotInfo & { picked: boolean; original: boolean };
type Saved = { id: string; design: CollageDesign; hidden: boolean };
const NONE: Saved[] = [];
/** `key` đổi mỗi lần mở để trình sửa bắt đầu lại từ đầu */
type Editing = { key: number; ids: string[]; saved?: Saved };

/**
 * Ghép ảnh của một album. Chủ album (`owner`): xem các tấm đã lưu, lưu vào album cho khách. Khách được tải ảnh (không có `owner`):
 * tự ghép rồi tải về máy mình, không lưu gì lên máy chủ.
 */
export function CollageStudio({ slug, shots, owner }: { slug: string; shots: StudioShot[]; owner?: { albumId: string; albumPath: string; saved: Saved[] } }) {
  const saved = owner?.saved ?? NONE;
  const tr = useTr();
  const [chosen, setChosen] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const top = useRef<HTMLDivElement>(null);
  const originals = useMemo(() => shots.filter((s) => s.original).map((s) => s.id), [shots]);
  const byId = useMemo(() => new Map(shots.map((s) => [s.id, s])), [shots]);

  // Gợi ý từ những ảnh chưa nằm trong tấm ghép nào (lưu xong thì gợi ý tự đổi sang nhóm khác)
  const ideas = useMemo(() => {
    const used = new Set(saved.flatMap((s) => s.design.ids));
    return suggestGroups(shots.map((s) => ({ ...s, skip: s.skip || used.has(s.id) })), 6).flatMap((g) => {
      const a = collageOptions(g, "free", false)[0];
      return a ? [designFrom(a, g, DEFAULT_LOOK)] : [];
    });
  }, [shots, saved]);

  const open = (ids: string[], s?: Saved) => {
    setError(null);
    setEditing((e) => ({ key: (e?.key ?? 0) + 1, ids, saved: s }));
    setTimeout(() => top.current?.scrollIntoView({ block: "start" }), 0);
  };
  const close = (keep?: string[]) => {
    setEditing(null);
    setChosen(keep ?? []);
  };
  const run = (job: (albumId: string) => Promise<CollageResult>) =>
    start(async () => {
      if (!owner) return;
      const r = await job(owner.albumId).catch(() => null);
      setError(r?.ok ? null : (r?.error ?? tr("Chưa lưu được, thử lại sau", "Could not save, try again")));
    });
  const remove = (id: string) => {
    if (window.confirm(tr("Xóa ảnh ghép này? Các ảnh trong đó vẫn còn nguyên trong album.", "Delete this collage? Its photos stay in the album."))) run((a) => deleteCollage(a, id));
  };
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < COLLAGE_MAX ? [...c, id] : c));

  if (shots.length < COLLAGE_MIN)
    return <p className="card mt-6 text-center text-sm text-stone-500">{tr("Album cần ít nhất 2 ảnh đang hiện để ghép. Tải thêm ảnh rồi quay lại đây.", "The album needs at least 2 visible photos. Upload more and come back.")}</p>;

  const list = onlyPicked ? shots.filter((s) => s.picked) : shots;
  const hasPicks = shots.some((s) => s.picked);

  return (
    <div ref={top} className="scroll-mt-24" data-mo="off">
      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {editing ? (
        <CollageEditor
          key={editing.key}
          albumId={owner?.albumId}
          slug={slug}
          photos={editing.ids.flatMap((id) => byId.get(id) ?? [])}
          originals={originals}
          saved={editing.saved}
          onClose={() => close()}
          onRepick={(ids) => close(ids)}
        />
      ) : (
        <>
          {owner && saved.length > 0 && (
            <section className="mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {tr("Ảnh ghép đã lưu", "Saved collages")} <span className="font-normal text-stone-500">· {saved.length}</span>
                </h2>
                <Link href={owner.albumPath} className="text-sm font-semibold text-rose-600 hover:underline">
                  {tr("Xem trong album", "See it in the album")} <Icon name="arrowRight" />
                </Link>
              </div>
              <ul className="mt-4 columns-1 gap-4 sm:columns-2 lg:columns-3">
                {saved.map((s, n) => (
                  <li key={s.id} className="mb-4 break-inside-avoid">
                    <button type="button" onClick={() => open(s.design.ids, s)} aria-label={tr(`Sửa ảnh ghép ${n + 1}`, `Edit collage ${n + 1}`)} className="block w-full overflow-hidden rounded-lg ring-1 ring-stone-200 transition hover:ring-rose-400">
                      <span className={s.hidden ? "block opacity-40" : "block"}>
                        <CollageView design={s.design} />
                      </span>
                    </button>
                    <div className="mt-2 flex items-center gap-2 text-sm">
                      <button type="button" onClick={() => open(s.design.ids, s)} className="rounded-lg border border-stone-300 px-3 py-1.5 font-semibold text-stone-700 hover:border-stone-400">
                        <Icon name="edit" /> {tr("Sửa", "Edit")}
                      </button>
                      <CollageSave design={s.design} originals={originals} name={`${slug}-ghep-${n + 1}`} className="rounded-lg border border-stone-300 px-3 py-1.5 font-semibold text-stone-700 hover:border-stone-400" />
                      {n > 0 && (
                        <button type="button" disabled={pending} onClick={() => run((a) => collageToTop(a, s.id))} aria-label={tr("Đưa lên đầu", "Move to the top")} title={tr("Đưa lên đầu", "Move to the top")} className="ml-auto rounded-lg px-2 py-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50">
                          <Icon name="arrowUp" />
                        </button>
                      )}
                      <button type="button" disabled={pending} onClick={() => remove(s.id)} aria-label={tr("Xóa ảnh ghép", "Delete collage")} className={`${n > 0 ? "" : "ml-auto"} rounded-lg px-2 py-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50`}>
                        <Icon name="trash" />
                      </button>
                    </div>
                    <label className="mt-2 flex items-center gap-2 text-sm text-stone-600">
                      <input type="checkbox" checked={!s.hidden} disabled={pending} onChange={(e) => run((a) => setCollageHidden(a, s.id, !e.target.checked))} className="size-4 accent-rose-600" />
                      {tr("Cho khách xem", "Visible to clients")}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {ideas.length > 0 && (
            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">{tr("Gợi ý từ album", "Ideas from this album")}</h2>
                  <p className="text-sm text-stone-500">{tr("Ảnh chụp liền nhau, bỏ qua ảnh lỗi. Bấm một tấm để sửa rồi lưu.", "Consecutive shots, flagged photos left out. Tap one to adjust and save it.")}</p>
                </div>
                {owner && ideas.length > 1 && (
                  <button type="button" disabled={pending} onClick={() => run((a) => addCollages(a, ideas))} className="btn-secondary text-sm disabled:opacity-60">
                    {pending ? tr("Đang lưu…", "Saving…") : tr(`Lưu cả ${ideas.length} tấm`, `Save all ${ideas.length}`)}
                  </button>
                )}
              </div>
              <ul className="mt-4 columns-2 gap-3 lg:columns-3">
                {ideas.map((d) => (
                  <li key={d.ids.join()} className="mb-3 break-inside-avoid">
                    <button type="button" onClick={() => open(d.ids)} aria-label={tr(`Mở gợi ý ${d.ids.length} ảnh`, `Open this ${d.ids.length}-photo idea`)} className="block w-full overflow-hidden rounded-lg ring-1 ring-stone-200 transition hover:ring-rose-400">
                      <CollageView design={d} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10 pb-24">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">{tr("Tự chọn ảnh để ghép", "Pick photos yourself")}</h2>
              {hasPicks && (
                <button type="button" aria-pressed={onlyPicked} onClick={() => setOnlyPicked((v) => !v)} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${onlyPicked ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700"}`}>
                  {tr("Ảnh khách đã chọn", "Client picks")}
                </button>
              )}
            </div>
            <p className="text-sm text-stone-500">{tr(`Chạm từ ${COLLAGE_MIN} đến ${COLLAGE_MAX} ảnh.`, `Tap ${COLLAGE_MIN} to ${COLLAGE_MAX} photos.`)}</p>
            <ul className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-7">
              {list.map((s, i) => {
                const n = chosen.indexOf(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={n >= 0}
                      aria-label={tr(`Ảnh ${i + 1}`, `Photo ${i + 1}`)}
                      disabled={n < 0 && chosen.length >= COLLAGE_MAX}
                      onClick={() => toggle(s.id)}
                      className="relative block aspect-square w-full overflow-hidden rounded-md bg-stone-200 disabled:opacity-40"
                    >
                      <img src={studioMediaUrl(s.id)} alt="" loading="lazy" className="size-full object-cover" style={{ objectPosition: "50% 30%" }} />
                      {n >= 0 && (
                        <span className="absolute inset-0 rounded-md ring-4 ring-inset ring-rose-600">
                          <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-rose-600 text-xs font-bold text-white">{n + 1}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {chosen.length > 0 && (
            <div className="above-tabbar sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-2.5 pl-4 shadow-lg">
              <p className="text-sm text-stone-600">
                {tr(`Đã chọn ${chosen.length} ảnh`, `${chosen.length} selected`)}
                <button type="button" onClick={() => setChosen([])} className="ml-3 font-semibold text-stone-500 underline">
                  {tr("Bỏ chọn", "Clear")}
                </button>
              </p>
              <button type="button" disabled={chosen.length < COLLAGE_MIN} onClick={() => open(chosen)} className="btn-primary !px-5 !py-2 text-sm disabled:opacity-50">
                {chosen.length < COLLAGE_MIN ? tr("Chọn thêm 1 ảnh", "Pick 1 more") : tr("Ghép ảnh", "Make the collage")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
