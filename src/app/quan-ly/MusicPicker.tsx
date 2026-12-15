"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteOwnTrack, renameOwnTrack } from "@/app/actions/music";
import { JamendoSearch } from "@/components/music/JamendoSearch";
import { stopPreview, togglePreview, usePreview } from "@/components/music/preview";
import { FieldErrors } from "@/components/ui";
import { MAX_MUSIC_MB, MUSIC_ACCEPT, type JamendoResult, type PickerTrack } from "@/lib/tracks";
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
 * Chọn nhạc cho Trạm phát nhạc: danh sách phát (sắp xếp, bỏ bài), kho nhạc có sẵn (lọc theo nhóm, tìm, nghe thử)
 * và nhạc riêng tự tải lên. Gửi lên form qua input ẩn name="tracks".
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
  // Tab "Kho nhạc Jamendo": chỉ hiện khi admin đã nhập JAMENDO_CLIENT_ID
  const [jamendoOn, setJamendoOn] = useState(false);
  const [tab, setTab] = useState<"library" | "jamendo">("library");
  // Bài kho chung vừa thêm qua Jamendo mà danh sách kho (tải lúc mở trang) chưa có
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

  // Báo form cha sau khi danh sách phát đổi (input ẩn đã có giá trị mới)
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

  /** Thêm 1 chạm từ Jamendo: tạo bài cho thiệp (hoặc dùng lại bài sẵn có) và đưa vào danh sách phát */
  async function addJamendo(r: JamendoResult) {
    if (!weddingId) return { ok: false, message: tr("Tạo thiệp xong là thêm được bài từ Jamendo.", "Create the invitation first, then you can add Jamendo tracks.") };
    const res = await fetch("/api/nhac/jamendo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jamendoId: r.jamendoId, scope: "wedding", weddingId }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.track) return { ok: false, message: data?.error ?? tr("Không thêm được, thử lại nhé", "Could not add it, please try again") };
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

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    const added: string[] = [];
    try {
      for (const [i, file] of [...files].entries()) {
        setStatus({ text: tr(`Đang tải ${file.name} (${i + 1}/${files.length})…`, `Uploading ${file.name} (${i + 1}/${files.length})…`), busy: true });
        const body = new FormData();
        body.append("file", file);
        if (weddingId) body.append("weddingId", weddingId);
        const res = await fetch("/api/music/upload", { method: "POST", body });
        if (res.status === 413) {
          setStatus({
            text: tr("File nhạc vượt quá 4.5MB giới hạn máy chủ. Hãy nén nhẹ file (128kbps) rồi thử lại.", "Audio file exceeds the 4.5MB server limit. Please compress it and try again."),
            error: true,
          });
          break;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setStatus({ text: data?.error ?? tr("Tải lên thất bại", "Upload failed"), error: true });
          break;
        }
        const track = data.track as PickerTrack;
        setOwn((o) => [...o, track]);
        if (data.added) added.push(track.id);
        setStatus({ text: data.added ? tr("Đã tải lên và thêm vào danh sách phát.", "Uploaded and added to the playlist.") : tr("Đã tải lên (danh sách phát đã đầy).", "Uploaded (the playlist is full).") });
      }
    } catch {
      setStatus({ text: tr("Mất kết nối khi tải nhạc lên, vui lòng thử lại.", "Connection lost while uploading, please try again."), error: true });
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
      {listening === t.id ? "■" : "▶"}
    </button>
  );
  const name = (t: PickerTrack) => (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium">{t.title}</span>
      <span className="block truncate text-xs text-stone-500">
        {[t.artist, t.jamendoId && t.own ? "Jamendo" : t.own ? tr("Nhạc của bạn", "Your music") : t.category].filter(Boolean).join(" · ") || " "}
      </span>
    </span>
  );

  return (
    <div className="space-y-6">
      <input type="hidden" name="tracks" value={ids.join(",")} />

      {/* Danh sách phát */}
      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="field-label mb-0">{tr("Danh sách phát trên thiệp", "Invitation playlist")}</p>
          <span className={`text-xs ${full ? "font-semibold text-amber-700" : "text-stone-500"}`}>
            {playlist.length}/{maxTracks} {tr("bài", "tracks")}
          </span>
        </div>
        {playlist.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-500">
            {tr("Chưa có bài nào. Chọn từ kho nhạc bên dưới hoặc tải nhạc của bạn lên.", "No tracks yet. Pick from the library below or upload your own.")}
          </p>
        ) : (
          <ol className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {playlist.map((t, i) => (
              <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                <span className="w-4 text-center text-xs text-stone-400">{i + 1}</span>
                {playBtn(t)}
                {name(t)}
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 text-stone-500 disabled:opacity-30" aria-label={tr("Lên trên", "Move up")}>
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === playlist.length - 1}
                  className="px-1 text-stone-500 disabled:opacity-30"
                  aria-label={tr("Xuống dưới", "Move down")}
                >
                  ↓
                </button>
                <button type="button" onClick={() => remove(t.id)} className="px-1 text-red-500" aria-label={tr(`Bỏ ${t.title} khỏi danh sách`, `Remove ${t.title} from the playlist`)}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
        )}
        <FieldErrors errors={errors} />
        {full && upgradeHint && <p className="mt-2 text-xs text-amber-700">{upgradeHint}</p>}
        {playlist.length > 0 && (
          <p className="mt-2 text-xs text-stone-500">{tr("Bài đầu tiên tự phát khi khách mở thiệp; hết bài tự chuyển bài tiếp.", "The first track plays when a guest opens the invitation, then the next one.")}</p>
        )}
      </div>

      {/* Kho nhạc: có sẵn | Jamendo */}
      <div>
        {jamendoOn ? (
          <div className="mb-3 inline-flex rounded-full bg-stone-100 p-1 text-sm" role="tablist" aria-label={tr("Nguồn nhạc", "Music source")}>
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
                className={`rounded-full px-3.5 py-1.5 font-medium transition ${tab === k ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}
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
                  className={`rounded-full px-3 py-1 text-xs ${category === c ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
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
                  <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                    {playBtn(t)}
                    {name(t)}
                    <button
                      type="button"
                      onClick={() => (inList ? remove(t.id) : add(t.id))}
                      disabled={!inList && full}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${inList ? "bg-emerald-50 text-emerald-700" : "bg-brand/10 text-brand hover:bg-brand/20"} disabled:opacity-40`}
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
            `MP3, M4A, OGG hoặc WAV, tối đa ${MAX_MUSIC_MB}MB mỗi bài (có thể chọn nhiều bài cùng lúc).`,
            `MP3, M4A, OGG or WAV, up to ${MAX_MUSIC_MB}MB each (multiple files allowed).`,
          )}
        </p>
        {own.length > 0 && (
          <ul className="mb-3 divide-y divide-stone-100 rounded-xl border border-stone-200">
            {own.map((t) => {
              const inList = ids.includes(t.id);
              return (
                <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                  {playBtn(t)}
                  {name(t)}
                  <button type="button" onClick={() => rename(t)} disabled={pending} className="text-xs text-stone-500 hover:text-stone-900">
                    {tr("Đổi tên", "Rename")}
                  </button>
                  <button
                    type="button"
                    onClick={() => (inList ? remove(t.id) : add(t.id))}
                    disabled={!inList && full}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${inList ? "bg-emerald-50 text-emerald-700" : "bg-brand/10 text-brand"} disabled:opacity-40`}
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
        <div>
          <input
            ref={fileInput}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => onUpload(e.target.files)}
          />
          <button
            type="button"
            disabled={!!status?.busy}
            onClick={() => fileInput.current?.click()}
            className="btn-secondary disabled:opacity-50"
          >
            <Icon name="music" /> {status?.busy ? tr("Đang tải lên…", "Uploading…") : tr("Tải nhạc lên", "Upload music")}
          </button>
        </div>
        {status && <p className={`mt-2 text-sm ${status.error ? "text-red-600" : "text-brand"}`}>{status.text}</p>}
      </div>
    </div>
  );
}
