"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteOwnTrack, renameOwnTrack } from "@/app/actions/music";
import { JamendoSearch } from "@/components/music/JamendoSearch";
import { stopPreview, togglePreview, usePreview } from "@/components/music/preview";
import { FieldErrors } from "@/components/ui";
import { MAX_MUSIC_MB, type JamendoResult, type PickerTrack } from "@/lib/tracks";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

/** Chip gợi ý nhanh cho tab Jamendo (tag tiếng Anh của Jamendo) */
const JAMENDO_CHIPS = [
  { label: "Lãng mạn", tag: "romantic" },
  { label: "Piano nhẹ", tag: "piano" },
  { label: "Acoustic", tag: "acoustic" },
  { label: "Vui tươi", tag: "happy" },
];
const JAMENDO_CHIPS_EN = [
  { label: "Romantic", tag: "romantic" },
  { label: "Soft piano", tag: "piano" },
  { label: "Acoustic", tag: "acoustic" },
  { label: "Happy", tag: "happy" },
];

type Props = {
  /** Có khi đang sửa thiệp: cho tải nhạc riêng */
  weddingId?: string;
  library: PickerTrack[];
  ownTracks: PickerTrack[];
  /** Danh sách phát ban đầu "id1,id2" */
  defaultValue: string;
  maxTracks: number;
  upgradeHint?: string;
  errors?: string[];
  /** Báo form cha làm mới khung xem trước */
  onChange: () => void;
};

/**
 * Chọn nhạc cho Trạm phát nhạc: danh sách phát (kéo thả sắp xếp, bỏ bài), kho nhạc có sẵn
 * và nhạc riêng tự tải lên (kéo thả file hoặc chọn từ máy). Gửi lên form qua input ẩn name="tracks".
 */
export function MusicPicker({ weddingId, library, ownTracks, defaultValue, maxTracks, upgradeHint, errors, onChange }: Props) {
  const [ids, setIds] = useState(() => defaultValue.split(",").filter(Boolean));
  const tr = useTr();
  const ui = useSiteLang();
  const [own, setOwn] = useState(ownTracks);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const listening = usePreview();
  const [status, setStatus] = useState<{ text: string; error?: boolean; busy?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  // Kéo thả sắp xếp thứ tự & kéo thả thêm bài / upload file
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [fileDragOver, setFileDragOver] = useState(false);
  const [playlistDragOver, setPlaylistDragOver] = useState(false);

  // Tab "Kho nhạc Jamendo": chỉ hiện khi admin đã nhập JAMENDO_CLIENT_ID
  const [jamendoOn, setJamendoOn] = useState(false);
  const [tab, setTab] = useState<"library" | "jamendo">("library");
  const [extra, setExtra] = useState<PickerTrack[]>([]);

  const byId = useMemo(() => new Map([...library, ...extra, ...own].map((t) => [t.id, t])), [library, extra, own]);
  const playlist = ids.map((id) => byId.get(id)).filter((t) => t !== undefined);
  const full = playlist.length >= maxTracks;
  const categories = useMemo(
    () => [...new Set(library.map((t) => t.category).filter((c): c is string => !!c))],
    [library],
  );
  const q = query.trim().toLowerCase();
  const shown = library.filter(
    (t) =>
      (!category || t.category === category) &&
      (!q || t.title.toLowerCase().includes(q) || t.artist?.toLowerCase().includes(q)),
  );

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onChange();
  }, [ids, onChange]);

  useEffect(() => () => stopPreview(), []);

  useEffect(() => {
    let live = true;
    fetch("/api/nhac/jamendo")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.enabled && setJamendoOn(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const listen = (t: PickerTrack) => togglePreview(t.id, t.src);

  async function addJamendo(r: JamendoResult) {
    if (!weddingId) {
      return {
        ok: false,
        message: tr("Tạo thiệp xong là thêm được bài từ Jamendo.", "Create the invitation first, then you can add Jamendo tracks."),
      };
    }
    const res = await fetch("/api/nhac/jamendo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jamendoId: r.jamendoId, scope: "wedding", weddingId }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.track) {
      return { ok: false, message: data?.error ?? tr("Không thêm được, thử lại nhé", "Could not add it, please try again") };
    }
    const track = data.track as PickerTrack;
    if (track.own) setOwn((o) => (o.some((x) => x.id === track.id) ? o : [...o, track]));
    else if (!byId.has(track.id)) setExtra((x) => [...x, track]);
    if (data.inPlaylist) setIds((cur) => (cur.includes(track.id) ? cur : [...cur, track.id]));
    return data.inPlaylist
      ? { ok: true, message: tr(`Đã thêm "${track.title}" vào danh sách phát.`, `Added "${track.title}" to the playlist.`) }
      : {
          ok: false,
          message: tr(
            `Đã lưu "${track.title}" vào Nhạc của bạn, nhưng danh sách phát đã đủ ${maxTracks} bài.`,
            `Saved "${track.title}" to Your music, but the playlist already has ${maxTracks} tracks.`,
          ),
        };
  }

  const add = (id: string) => !full && !ids.includes(id) && setIds([...ids, id]);
  const remove = (id: string) => setIds(ids.filter((x) => x !== id));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setIds(next);
  };
  const reorder = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setIds(next);
  };
  const insertAt = (trackId: string, index: number) => {
    if (full || ids.includes(trackId)) return;
    const next = [...ids];
    next.splice(Math.max(0, Math.min(index, next.length)), 0, trackId);
    setIds(next);
  };

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    const added: string[] = [];
    try {
      for (const [i, file] of [...files].entries()) {
        setStatus({
          text: tr(`Đang tải ${file.name} (${i + 1}/${files.length})…`, `Uploading ${file.name} (${i + 1}/${files.length})…`),
          busy: true,
        });

        const preRes = await fetch("/api/music/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            sizeBytes: file.size,
            contentType: file.type,
            weddingId: weddingId ?? null,
          }),
        });
        const pre = await preRes.json().catch(() => null);
        if (!preRes.ok || !pre) {
          setStatus({ text: pre?.error ?? tr("Không khởi tạo được phiên tải lên", "Could not start upload"), error: true });
          break;
        }

        let data: { track?: PickerTrack; added?: boolean; error?: string } | null = null;

        if (pre.mode === "presigned") {
          let putOk = false;
          let r2Detail = "";
          try {
            const putRes = await fetch(pre.uploadUrl, {
              method: "PUT",
              body: file,
              headers: { "Content-Type": pre.contentType || file.type || "application/octet-stream" },
            });
            putOk = putRes.ok;
            if (!putOk) {
              const xml = await putRes.text().catch(() => "");
              const code = xml.match(/<Code>([^<]+)<\/Code>/)?.[1] ?? "";
              r2Detail = "HTTP " + putRes.status + (code ? " (" + code + ")" : "");
            }
          } catch {
            putOk = false;
            r2Detail = "CORS / Network blocked";
          }

          if (putOk) {
            const doneRes = await fetch("/api/music/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                key: pre.key,
                filename: file.name,
                sizeBytes: file.size,
                weddingId: weddingId ?? null,
              }),
            });
            data = await doneRes.json().catch(() => null);
            if (!doneRes.ok || !data?.track) {
              setStatus({ text: data?.error ?? tr("Lưu thông tin bài hát thất bại", "Failed to save track"), error: true });
              break;
            }
          } else if (file.size > 4.4 * 1024 * 1024) {
            setStatus({
              text: tr(
                "Không đẩy được file lên R2 (" + r2Detail + "). Kiểm tra CORS Policy (PUT, Origins: *) hoặc biến S3 trên Vercel.",
                "Direct R2 upload failed (" + r2Detail + "). Check R2 CORS Policy (PUT, Origins: *) or S3 env vars.",
              ),
              error: true,
            });
            break;
          }
        }

        if (!data?.track) {
          const body = new FormData();
          body.append("file", file);
          if (weddingId) body.append("weddingId", weddingId);
          const res = await fetch("/api/music/upload", { method: "POST", body });
          if (res.status === 413) {
            setStatus({
              text: tr("File nhạc vượt quá 4.5MB giới hạn máy chủ.", "Audio file exceeds the 4.5MB server limit."),
              error: true,
            });
            break;
          }
          data = await res.json().catch(() => null);
          if (!res.ok || !data?.track) {
            setStatus({ text: data?.error ?? tr("Tải lên thất bại", "Upload failed"), error: true });
            break;
          }
        }

        const track = data.track;
        setOwn((o) => [...o, track]);
        if (data.added) added.push(track.id);
        setStatus({
          text: data.added
            ? tr("Đã tải lên và thêm vào danh sách phát.", "Uploaded and added to the playlist.")
            : tr("Đã tải lên (danh sách phát đã đầy).", "Uploaded (the playlist is full)."),
        });
      }
    } catch {
      setStatus({
        text: tr("Mất kết nối khi tải nhạc lên, vui lòng thử lại.", "Connection lost while uploading, please try again."),
        error: true,
      });
    } finally {
      if (added.length) setIds((cur) => [...cur, ...added.filter((id) => !cur.includes(id))]);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const rename = (t: PickerTrack) => {
    const title = prompt(tr("Tên bài hát", "Song title"), t.title)?.trim();
    if (!title) return;
    const artist = prompt(tr("Ca sĩ (có thể bỏ trống)", "Artist (optional)"), t.artist ?? "")?.trim() ?? "";
    startTransition(async () => {
      const r = await renameOwnTrack(weddingId ?? null, t.id, title, artist);
      if ("error" in r) return setStatus({ text: r.error ?? tr("Không đổi được tên", "Could not rename"), error: true });
      setOwn((o) => o.map((x) => (x.id === t.id ? { ...x, title, artist: artist || null } : x)));
      onChange();
    });
  };

  const removeOwn = (t: PickerTrack) => {
    if (!confirm(tr(`Xóa hẳn bài "${t.title}"?`, `Delete "${t.title}" for good?`))) return;
    startTransition(async () => {
      await deleteOwnTrack(weddingId ?? null, t.id);
      setOwn((o) => o.filter((x) => x.id !== t.id));
      setIds((cur) => cur.filter((id) => id !== t.id));
    });
  };

  const playBtn = (t: PickerTrack) => (
    <button
      type="button"
      onClick={() => listen(t)}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs ${listening === t.id ? "bg-brand text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
      aria-label={listening === t.id ? tr("Dừng nghe thử", "Stop preview") : tr(`Nghe thử ${t.title}`, `Preview ${t.title}`)}
    >
      <Icon name={listening === t.id ? "stop" : "play"} />
    </button>
  );
  const name = (t: PickerTrack) => (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium">{t.title}</span>
      <span className="block truncate text-xs text-stone-500">
        {[t.artist, t.jamendoId && t.own ? "Jamendo" : t.own ? tr("Nhạc của bạn", "Your music") : t.category].filter(Boolean).join(" · ") || "\u00a0"}
      </span>
    </span>
  );

  return (
    <div className="space-y-6">
      <input type="hidden" name="tracks" value={ids.join(",")} />

      {/* Danh sách phát */}
      <div
        onDragOver={(e) => {
          if (dragTrackId || e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setPlaylistDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setPlaylistDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setPlaylistDragOver(false);
          if (dragTrackId) {
            add(dragTrackId);
            setDragTrackId(null);
            setOverIdx(null);
          } else if (e.dataTransfer.files?.length && !status?.busy) {
            void onUpload(e.dataTransfer.files);
          }
        }}
      >
        <div className="mb-2 flex items-baseline justify-between">
          <p className="field-label mb-0">{tr("Danh sách phát trên thiệp", "Invitation playlist")}</p>
          <span className={`text-xs ${full ? "font-semibold text-amber-700" : "text-stone-500"}`}>
            {playlist.length}/{maxTracks} {tr("bài", "tracks")}
          </span>
        </div>
        {playlist.length === 0 ? (
          <p
            className={`rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition ${
              playlistDragOver ? "border-brand bg-brand/5 text-brand" : "border-stone-200 text-stone-500"
            }`}
          >
            {tr(
              "Chưa có bài nào. Kéo thả file nhạc vào đây, kéo bài từ kho hoặc bấm + Thêm bên dưới.",
              "No tracks yet. Drag & drop audio files here, drag tracks from below, or click + Add.",
            )}
          </p>
        ) : (
          <ol
            className={`divide-y divide-stone-100 rounded-xl border transition ${
              playlistDragOver ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-stone-200"
            }`}
          >
            {playlist.map((t, i) => {
              const isDragging = dragIdx === i;
              const isOver = overIdx === i && (dragIdx !== null || dragTrackId !== null) && dragIdx !== i;
              return (
                <li
                  key={t.id}
                  draggable
                  onDragStart={() => {
                    setDragIdx(i);
                    setDragTrackId(null);
                  }}
                  onDragOver={(e) => {
                    if (dragIdx !== null || dragTrackId !== null) {
                      e.preventDefault();
                      if (overIdx !== i) setOverIdx(i);
                    }
                  }}
                  onDragLeave={() => {
                    if (overIdx === i) setOverIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPlaylistDragOver(false);
                    if (dragIdx !== null) {
                      reorder(dragIdx, i);
                    } else if (dragTrackId !== null) {
                      insertAt(dragTrackId, i);
                    }
                    setDragIdx(null);
                    setDragTrackId(null);
                    setOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  className={`flex cursor-grab items-center gap-2 px-3 py-2 transition active:cursor-grabbing ${
                    isDragging ? "bg-stone-100 opacity-45" : isOver ? "border-t-2 border-t-brand bg-brand/5" : "bg-white"
                  }`}
                >
                  <span className="select-none text-xs text-stone-400" title={tr("Kéo để đổi thứ tự", "Drag to reorder")}>
                    ⋮⋮
                  </span>
                  <span className="w-4 text-center text-xs text-stone-400">{i + 1}</span>
                  {playBtn(t)}
                  {name(t)}
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 text-stone-500 disabled:opacity-30" aria-label={tr("Lên trên", "Move up")}>
                    <Icon name="arrowUp" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === playlist.length - 1}
                    className="px-1 text-stone-500 disabled:opacity-30"
                    aria-label={tr("Xuống dưới", "Move down")}
                  >
                    <Icon name="arrowDown" />
                  </button>
                  <button type="button" onClick={() => remove(t.id)} className="px-1 text-red-500" aria-label={tr(`Bỏ ${t.title} khỏi danh sách`, `Remove ${t.title} from the playlist`)}>
                    <Icon name="close" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <FieldErrors errors={errors} />
        {full && upgradeHint && <p className="mt-2 text-xs text-amber-700">{upgradeHint}</p>}
        {playlist.length > 0 && (
          <p className="mt-2 text-xs text-stone-500">
            {tr("Kéo thả để đổi thứ tự phát. Bài #1 tự phát khi khách mở thiệp.", "Drag to reorder. Track #1 plays automatically when guests open the invitation.")}
          </p>
        )}
      </div>

      {/* Kho nhạc: có sẵn | Jamendo */}
      <div>
        {jamendoOn ? (
          <div className="mb-3 inline-flex rounded-lg bg-stone-100 p-1 text-sm" role="tablist" aria-label={tr("Nguồn nhạc", "Music source")}>
            {(
              [
                ["library", tr("Kho nhạc có sẵn", "Music library")],
                ["jamendo", tr("Kho nhạc Jamendo", "Jamendo library")],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-1.5 font-medium transition ${tab === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <p className="field-label">{tr("Kho nhạc có sẵn", "Music library")}</p>
        )}
        {jamendoOn && tab === "jamendo" ? (
          <JamendoSearch
            chips={ui === "en" ? JAMENDO_CHIPS_EN : JAMENDO_CHIPS}
            addLabel={tr("+ Thêm vào thiệp", "+ Add to invitation")}
            placeholder={tr("Tìm bằng tiếng Anh: love, piano, wedding, happy…", "Search: love, piano, wedding, happy…")}
            isAdded={(id) => playlist.some((t) => t.jamendoId === id)}
            onAdd={addJamendo}
            disabledReason={
              !weddingId
                ? tr("Nghe thử thoải mái; bấm Tạo thiệp xong là thêm được bài từ Jamendo vào thiệp.", "Preview freely; once the invitation is created you can add Jamendo tracks.")
                : full
                  ? tr(`Danh sách phát đã đủ ${maxTracks} bài, bỏ bớt một bài để thêm.`, `The playlist already has ${maxTracks} tracks, remove one to add more.`)
                  : undefined
            }
          />
        ) : library.length === 0 ? (
          <p className="text-sm text-stone-500">{tr("Kho nhạc đang được cập nhật.", "The library is being updated.")}</p>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {[null, ...categories].map((c) => (
                <button
                  key={c ?? "all"}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`rounded-md px-3 py-1 text-xs ${category === c ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
                >
                  {c ?? tr("Tất cả", "All")}
                </button>
              ))}
            </div>
            {library.length > 8 && (
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Tìm tên bài, ca sĩ…", "Search title, artist…")}
                className="field-input mb-2"
                aria-label={tr("Tìm trong kho nhạc", "Search the library")}
              />
            )}
            <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
              {shown.map((t) => {
                const inList = ids.includes(t.id);
                return (
                  <li
                    key={t.id}
                    draggable={!inList && !full}
                    onDragStart={() => {
                      setDragTrackId(t.id);
                      setDragIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragTrackId(null);
                      setOverIdx(null);
                    }}
                    className={`flex items-center gap-2 px-3 py-2 ${!inList && !full ? "cursor-grab active:cursor-grabbing" : ""}`}
                  >
                    {playBtn(t)}
                    {name(t)}
                    <button
                      type="button"
                      onClick={() => (inList ? remove(t.id) : add(t.id))}
                      disabled={!inList && full}
                      className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold ${inList ? "bg-emerald-50 text-emerald-700" : "bg-brand/10 text-brand hover:bg-brand/20"} disabled:opacity-40`}
                    >
                      {inList ? `✓ ${tr("Đã chọn", "Added")}` : `+ ${tr("Thêm", "Add")}`}
                    </button>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-stone-500">{tr("Không có bài phù hợp.", "No matching tracks.")}</li>}
            </ul>
          </>
        )}
      </div>

      {/* Nhạc riêng */}
      <div>
        <p className="field-label">{tr("Nhạc của bạn", "Your music")}</p>
        <p className="mb-2 text-xs text-stone-500">
          {tr(
            `MP3, M4A, OGG hoặc WAV, tối đa ${MAX_MUSIC_MB}MB mỗi bài (có thể chọn hoặc kéo thả nhiều bài cùng lúc).`,
            `MP3, M4A, OGG or WAV, up to ${MAX_MUSIC_MB}MB each (select or drag & drop multiple files).`,
          )}
        </p>
        {own.length > 0 && (
          <ul className="mb-3 divide-y divide-stone-100 rounded-xl border border-stone-200">
            {own.map((t) => {
              const inList = ids.includes(t.id);
              return (
                <li
                  key={t.id}
                  draggable={!inList && !full}
                  onDragStart={() => {
                    setDragTrackId(t.id);
                    setDragIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragTrackId(null);
                    setOverIdx(null);
                  }}
                  className={`flex items-center gap-2 px-3 py-2 ${!inList && !full ? "cursor-grab active:cursor-grabbing" : ""}`}
                >
                  {playBtn(t)}
                  {name(t)}
                  <button type="button" onClick={() => rename(t)} disabled={pending} className="text-xs text-stone-500 hover:text-stone-900">
                    {tr("Đổi tên", "Rename")}
                  </button>
                  <button
                    type="button"
                    onClick={() => (inList ? remove(t.id) : add(t.id))}
                    disabled={!inList && full}
                    className={`rounded-md px-3 py-1 text-xs font-semibold ${inList ? "bg-emerald-50 text-emerald-700" : "bg-brand/10 text-brand"} disabled:opacity-40`}
                  >
                    {inList ? `✓ ${tr("Đã chọn", "Added")}` : `+ ${tr("Thêm", "Add")}`}
                  </button>
                  <button type="button" onClick={() => removeOwn(t)} disabled={pending} className="px-1 text-red-500" aria-label={tr(`Xóa ${t.title}`, `Delete ${t.title}`)}>
                    <Icon name="trash" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setFileDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setFileDragOver(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFileDragOver(false);
            if (!status?.busy && e.dataTransfer.files?.length) {
              void onUpload(e.dataTransfer.files);
            }
          }}
          onClick={() => !status?.busy && fileInput.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !status?.busy) {
              e.preventDefault();
              fileInput.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
            fileDragOver
              ? "border-brand bg-brand/10 text-brand"
              : "border-stone-300 bg-stone-50/70 text-stone-600 hover:border-brand hover:bg-stone-50"
          } ${status?.busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <input
            ref={fileInput}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => onUpload(e.target.files)}
          />
          <span className="text-xl text-brand">
            <Icon name="music" />
          </span>
          <span className="text-sm font-semibold text-stone-800">
            {status?.busy
              ? tr("Đang tải nhạc lên…", "Uploading music…")
              : fileDragOver
                ? tr("Thả file nhạc vào đây để tải lên", "Drop audio files here to upload")
                : tr("Kéo thả file nhạc vào đây hoặc bấm để chọn file", "Drag & drop audio files here or click to browse")}
          </span>
          <span className="text-xs text-stone-500">
            {tr("MP3, M4A, OGG, WAV · Hỗ trợ chọn nhiều bài cùng lúc", "MP3, M4A, OGG, WAV · Multiple files supported")}
          </span>
        </div>
        {status && <p className={`mt-2 text-sm ${status.error ? "text-red-600" : "text-brand"}`}>{status.text}</p>}
      </div>
    </div>
  );
}
