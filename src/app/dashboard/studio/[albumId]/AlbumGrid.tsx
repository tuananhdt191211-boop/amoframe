"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { editPhotos, setCameraShift, type BulkOp } from "@/app/actions/studio-arrange";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import type { Section } from "@/lib/album-order";
import type { SavedLook } from "@/lib/photo-edit";
import { QC_LABEL, QC_LABEL_EN, type QcFlag } from "@/lib/photo-qc";
import { studioMediaUrl } from "@/lib/studio-tags";
import { BeforeButton } from "./BeforeButton";
import { DeletePhotoButton } from "./DeletePhotoButton";
import { HideButton } from "./QualityCheck";
import { AlbumOrganizer, type OrganizerProps } from "./AlbumOrganizer";

// Trình chỉnh ảnh nặng hơn lưới: chỉ tải khi mở
const PhotoEditor = dynamic(() => import("@/components/studio/PhotoEditor").then((m) => m.PhotoEditor), { ssr: false });

export type GridPhoto = {
  id: string;
  v: string;
  width: number;
  height: number;
  caption: string | null;
  fileName: string | null;
  likeCount: number;
  hidden: boolean;
  flags: string[];
  original: boolean;
  onFeed: boolean;
  before: boolean;
  /** Khách đã chọn ảnh này */
  picked: boolean;
  cover: boolean;
  sectionId: string | null;
  /** Giờ trên máy ảnh, chưa chỉnh lệch */
  at: number | null;
  camera: string | null;
  /** Công thức chỉnh đang áp dụng (photo-edit.ts), null = chưa chỉnh */
  edit: unknown;
  /** Phiên bản file chưa chỉnh */
  baseV: string;
};

type Props = Omit<OrganizerProps, "photos"> & { photos: GridPhoto[]; looks: SavedLook[]; hasLogo: boolean; /** ?chinh=: mở sẵn trình chỉnh ảnh này */ open?: string };

/**
 * Lưới ảnh của chủ album: xem theo phần, và chế độ "Chọn nhiều ảnh" để ẩn, xóa, chuyển phần, đổi bìa… một lượt.
 * Giữ Shift khi bấm để chọn cả dãy.
 */
export function AlbumGrid({ photos, looks, hasLogo, open, ...organizer }: Props) {
  const { albumId, sections, shifts } = organizer;
  const tr = useTr();
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const last = useRef<string | null>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const [editing, setEditing] = useState<{ start: string; chosen: string[] } | null>(() => (open && photos.some((p) => p.id === open) ? { start: open, chosen: [] } : null));
  const closeEditor = (changed: boolean) => {
    setEditing(null);
    // Bỏ ?chinh= để tải lại trang không mở lại trình chỉnh
    if (open) router.replace(`/dashboard/studio/${albumId}#anh`, { scroll: false });
    if (changed) router.refresh();
  };

  // Ảnh vừa bị xóa (ở đây hoặc tab khác) tự rời khỏi phần đang chọn
  const ids = useMemo(() => photos.filter((p) => chosen.has(p.id)).map((p) => p.id), [photos, chosen]);
  const groups: { section: Section | null; photos: GridPhoto[] }[] = sections.length
    ? [...sections, null].map((s) => ({ section: s, photos: photos.filter((p) => p.sectionId === (s?.id ?? null)) })).filter((g) => g.section || g.photos.length)
    : [{ section: null, photos }];
  const shown = groups.flatMap((g) => g.photos);

  const toggle = (id: string, range: boolean) => {
    const from = range && last.current ? shown.findIndex((p) => p.id === last.current) : -1;
    const to = shown.findIndex((p) => p.id === id);
    setChosen((prev) => {
      const next = new Set(prev);
      if (from >= 0) shown.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((p) => next.add(p.id));
      else if (!next.delete(id)) next.add(id);
      return next;
    });
    last.current = id;
  };
  const select = (test: (p: GridPhoto) => boolean) => setChosen(new Set(photos.filter(test).map((p) => p.id)));
  const close = () => {
    setSelecting(false);
    setChosen(new Set());
    setError("");
  };
  const run = (work: () => Promise<{ ok: boolean }>, keep = false) =>
    start(async () => {
      setError("");
      const r = await work().catch(() => ({ ok: false }));
      if (!r.ok) setError(tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again."));
      else if (!keep) setChosen(new Set());
    });
  const act = (op: BulkOp, keep = false) => run(() => editPhotos(albumId, ids, op), keep);

  const pickedCount = photos.filter((p) => p.picked).length;
  const flaggedCount = photos.filter((p) => p.flags.length && !p.hidden).length;
  const hiddenCount = photos.filter((p) => p.hidden).length;

  // Hai ảnh của hai máy khác nhau, chụp cùng khoảnh khắc: lấy chênh lệch làm độ lệch của máy thứ hai
  const two = ids.length === 2 ? photos.filter((p) => chosen.has(p.id)) : [];
  const pair = two.length === 2 && two.every((p) => p.at !== null && p.camera) && two[0].camera !== two[1].camera ? two : null;
  const sync = () => {
    if (!pair) return;
    // Giữ giờ của máy chụp nhiều ảnh hơn, chỉnh máy còn lại
    const count = (c: string | null) => photos.filter((p) => p.camera === c).length;
    const [keep, fix] = count(pair[0].camera) >= count(pair[1].camera) ? pair : [pair[1], pair[0]];
    const target = keep.at! + (shifts[keep.camera!] ?? 0) * 1000;
    run(() => setCameraShift(albumId, fix.camera!, Math.round((target - fix.at!) / 1000)));
  };

  return (
    <section id="anh" className="mt-10 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          {tr("Ảnh trong album", "Photos in this album")}
          {hiddenCount > 0 && <span className="ml-2 text-sm font-normal text-stone-500">· {tr(`${hiddenCount} ảnh đang ẩn khỏi khách`, `${hiddenCount} hidden from clients`)}</span>}
        </h2>
        {photos.length > 1 && (
          <button type="button" onClick={() => (selecting ? close() : setSelecting(true))} aria-pressed={selecting} className="btn-secondary">
            {selecting ? tr("Xong", "Done") : tr("Chọn nhiều ảnh", "Select photos")}
          </button>
        )}
      </div>

      {photos.length > 1 && <AlbumOrganizer {...organizer} photos={photos} />}

      {selecting && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-stone-500">{tr("Chọn nhanh:", "Quick select:")}</span>
          <Chip onClick={() => select(() => true)}>{tr(`Tất cả (${photos.length})`, `All (${photos.length})`)}</Chip>
          {pickedCount > 0 && <Chip onClick={() => select((p) => p.picked)}>{tr(`Khách đã chọn (${pickedCount})`, `Client picks (${pickedCount})`)}</Chip>}
          {pickedCount > 0 && pickedCount < photos.length && <Chip onClick={() => select((p) => !p.picked)}>{tr(`Khách không chọn (${photos.length - pickedCount})`, `Not picked (${photos.length - pickedCount})`)}</Chip>}
          {flaggedCount > 0 && <Chip onClick={() => select((p) => p.flags.length > 0 && !p.hidden)}>{tr(`Ảnh lỗi (${flaggedCount})`, `Flagged (${flaggedCount})`)}</Chip>}
          {hiddenCount > 0 && <Chip onClick={() => select((p) => p.hidden)}>{tr(`Đang ẩn (${hiddenCount})`, `Hidden (${hiddenCount})`)}</Chip>}
          {ids.length > 0 && <Chip onClick={() => setChosen(new Set())}>{tr("Bỏ chọn", "Clear")}</Chip>}
        </div>
      )}

      {photos.length === 0 && <p className="card mt-4 text-center text-sm text-stone-500">{tr("Album chưa có ảnh. Tải ảnh lên ở khung phía trên.", "No photos yet. Upload them in the box above.")}</p>}

      {groups.map((g) => (
        <div key={g.section?.id ?? "rest"} className="mt-4">
          {sections.length > 0 && (
            <div className="mb-3 mt-8 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="text-lg font-semibold">{g.section?.title ?? tr("Chưa xếp vào phần nào", "Not in a section yet")}</h3>
              <span className="text-sm text-stone-500">
                {g.photos.length} {tr("ảnh", "photos")}
              </span>
              {selecting && g.photos.length > 0 && (
                <button type="button" onClick={() => setChosen((prev) => new Set([...prev, ...g.photos.map((p) => p.id)]))} className="text-xs font-semibold text-rose-600 hover:underline">
                  {tr("Chọn cả phần", "Select section")}
                </button>
              )}
            </div>
          )}
          <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
            {g.photos.map((p) => (
              <Photo key={p.id} p={p} onEdit={() => setEditing({ start: p.id, chosen: [] })} albumId={albumId} selecting={selecting} on={chosen.has(p.id)} onToggle={toggle} />
            ))}
          </div>
        </div>
      ))}

      {selecting && (
        <div data-select-bar className="above-tabbar sticky bottom-4 z-30 mt-6 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-stone-200">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b className="mr-1 tabular-nums" role="status">
              {busy ? tr("Đang lưu…", "Saving…") : tr(`${ids.length} ảnh`, `${ids.length} selected`)}
            </b>
            <BarButton disabled={busy || !ids.length} onClick={() => setEditing({ start: ids[0], chosen: ids })}>{tr("Chỉnh ảnh", "Edit")}</BarButton>
            <BarButton disabled={busy || !ids.length} onClick={() => act({ op: "hide" })}>{tr("Ẩn", "Hide")}</BarButton>
            <BarButton disabled={busy || !ids.length} onClick={() => act({ op: "show" })}>{tr("Hiện", "Show")}</BarButton>
            <select
              value=""
              disabled={busy || !ids.length}
              aria-label={tr("Chuyển sang phần", "Move to section")}
              onChange={(e) => {
                const v = e.target.value;
                const title = v === "+" ? prompt(tr("Tên phần mới, vd Lễ gia tiên", "New section name, e.g. Ceremony"))?.trim() : "";
                if (v !== "+") act({ op: "section", id: v });
                else if (title) act({ op: "section", title });
              }}
              className="h-9 w-[calc(50%-4px)] rounded-lg bg-white px-2 text-sm sm:w-auto font-semibold text-stone-700 ring-1 ring-stone-200 disabled:opacity-40"
            >
              <option value="">{tr("Chuyển sang phần…", "Move to section…")}</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
              <option value="+">{tr("+ Phần mới", "+ New section")}</option>
            </select>
            <select
              value=""
              disabled={busy || !ids.length}
              aria-label={tr("Việc khác", "More actions")}
              onChange={(e) => {
                const v = e.target.value as "first" | "last" | "feedOn" | "feedOff" | "caption";
                if (v !== "caption") return act({ op: v });
                const caption = prompt(tr("Chú thích cho các ảnh đang chọn (để trống = xóa chú thích)", "Caption for the selected photos (empty = remove)"), photos.find((p) => p.id === ids[0])?.caption ?? "");
                if (caption !== null) act({ op: "caption", caption });
              }}
              className="h-9 w-[calc(50%-4px)] rounded-lg bg-white px-2 text-sm sm:w-auto font-semibold text-stone-700 ring-1 ring-stone-200 disabled:opacity-40"
            >
              <option value="">{tr("Việc khác…", "More…")}</option>
              <option value="first">{tr("Đưa lên đầu", "Move to the front")}</option>
              <option value="last">{tr("Đưa xuống cuối", "Move to the end")}</option>
              <option value="caption">{tr("Sửa chú thích", "Edit caption")}</option>
              <option value="feedOn">{tr("Hiện trên Khám phá", "Show on Explore")}</option>
              <option value="feedOff">{tr("Bỏ khỏi Khám phá", "Take off Explore")}</option>
            </select>
            {ids.length === 1 && <BarButton disabled={busy} onClick={() => act({ op: "cover" })}>{tr("Đặt làm ảnh bìa", "Use as cover")}</BarButton>}
            {pair && <BarButton disabled={busy} onClick={sync}>{tr("Hai ảnh này chụp cùng lúc", "Taken at the same moment")}</BarButton>}
            <button
              type="button"
              disabled={busy || !ids.length}
              onClick={() => confirm(tr(`Xóa hẳn ${ids.length} ảnh khỏi album? Ảnh (cả bản gốc) sẽ không lấy lại được.`, `Delete ${ids.length} photos for good? They (and their originals) cannot be recovered.`)) && act({ op: "delete" })}
              className="ml-auto h-9 rounded-lg px-3 font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-40"
            >
              {tr("Xóa", "Delete")}
            </button>
          </div>
          {pair && (
            <p className="mt-2 text-xs text-stone-500">
              {tr(
                "Hai ảnh từ hai máy khác nhau. Nếu chúng chụp cùng một khoảnh khắc, bấm nút trên để chỉnh giờ máy lệch: ảnh hai máy sẽ xen đúng thứ tự.",
                "These come from two cameras. If they show the same moment, use the button above to fix the camera that is off, so both sets interleave correctly.",
              )}
            </p>
          )}
          {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
        </div>
      )}
      {editing && <PhotoEditor albumId={albumId} photos={photos} sections={sections} start={editing.start} chosen={editing.chosen} looks={looks} hasLogo={hasLogo} onClose={closeEditor} />}
    </section>
  );
}

function Chip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg bg-white px-3 py-1.5 text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300">
      {children}
    </button>
  );
}

function BarButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-9 rounded-lg px-3 font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300 disabled:opacity-40">
      {children}
    </button>
  );
}

function Photo({ p, albumId, selecting, on, onToggle, onEdit }: { p: GridPhoto; onEdit: () => void; albumId: string; selecting: boolean; on: boolean; onToggle: (id: string, range: boolean) => void }) {
  const tr = useTr();
  const label = p.caption ?? p.fileName ?? tr("Ảnh", "Photo");
  return (
    <figure className={`group relative mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-stone-200 shadow-sm ${on ? "ring-4 ring-rose-500" : ""}`}>
      <img
        src={studioMediaUrl(p.id, "thumb", p.v)}
        alt={p.caption ?? ""}
        width={p.width}
        height={p.height}
        loading="lazy"
        className={`block h-auto w-full ${p.hidden ? "opacity-50" : ""}`}
        style={{ aspectRatio: `${p.width} / ${p.height}` }}
      />
      {!selecting && <BeforeButton id={p.id} has={p.before} />}
      {(p.hidden || p.cover || !!p.edit || p.flags.length > 0) && (
        <span className={`absolute top-2 flex flex-wrap gap-1 text-[10px] font-semibold ${selecting ? "left-11" : "left-2"}`}>
          {p.cover && <span className="rounded-full bg-white px-2 py-0.5 text-stone-900">{tr("Ảnh bìa", "Cover")}</span>}
          {p.hidden && <span className="rounded-full bg-stone-900/80 px-2 py-0.5 text-white">{tr("Đã ẩn", "Hidden")}</span>}
          {!!p.edit && <span className="rounded-full bg-stone-900/80 px-2 py-0.5 text-white">{tr("Đã chỉnh", "Edited")}</span>}
          {p.flags.map((f) => (
            <span key={f} className="rounded-full bg-red-600/90 px-2 py-0.5 text-white">
              {tr(QC_LABEL[f as QcFlag] ?? f, QC_LABEL_EN[f as QcFlag] ?? f)}
            </span>
          ))}
        </span>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex flex-col items-start justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-8 text-[11px] sm:flex-row sm:items-center sm:gap-2 font-semibold text-white">
        <span className="flex min-w-0 flex-wrap gap-x-1.5">
          <span><Icon name="heart" className="fill-current" /> {p.likeCount}</span>
          {p.picked && <span>· {tr("Khách chọn", "Picked")}</span>}
          {p.original && <span title={tr("Có bản gốc", "Has original")}>· {tr("Gốc", "Original")}</span>}
          {!p.onFeed && <span title={tr("Không hiện trên Khám phá", "Not shown on Explore")}>· {tr("Ẩn feed", "Off feed")}</span>}
        </span>
        {!selecting && (
          <span className="flex gap-1">
            <button type="button" onClick={onEdit} className="rounded-full bg-white px-2.5 py-1 text-stone-900 transition hover:bg-rose-100">{tr("Chỉnh", "Edit")}</button>
            <HideButton albumId={albumId} id={p.id} hidden={p.hidden} />
            <DeletePhotoButton id={p.id} />
          </span>
        )}
      </figcaption>
      {selecting && (
        <button type="button" aria-pressed={on} aria-label={`${on ? tr("Bỏ chọn", "Deselect") : tr("Chọn", "Select")}: ${label}`} onClick={(e) => onToggle(p.id, e.shiftKey)} className="absolute inset-0">
          <span className={`absolute left-2 top-2 grid size-7 place-content-center rounded-full text-sm shadow ${on ? "bg-rose-600 text-white ring-2 ring-white" : "bg-white/85 text-transparent"}`}>
            <Icon name="check" />
          </span>
        </button>
      )}
    </figure>
  );
}
