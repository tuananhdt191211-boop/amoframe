"use client";

import type { PlayerTrack } from "@/lib/tracks";
import type { HomePlaylist } from "@/lib/home-playlist";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { saveHomePlaylist, updateLibraryTrack } from "@/app/actions/admin";
import { JamendoSearch } from "@/components/music/JamendoSearch";
import { MAX_MUSIC_MB, MUSIC_ACCEPT } from "@/lib/tracks";

/** Tải nhiều bài vào kho cùng lúc (gửi lần lượt từng file); tên bài lấy từ tên file, sửa sau */
export function LibraryUpload({ categories }: { categories: string[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const errs: string[] = [];
    for (const [i, file] of [...files].entries()) {
      setStatus(`Đang tải ${i + 1}/${files.length}: ${file.name}`);
      const body = new FormData();
      body.append("file", file);
      body.append("category", category);
      const res = await fetch("/api/admin/tracks", { method: "POST", body });
      if (!res.ok) errs.push(`${file.name}: ${(await res.json().catch(() => null))?.error ?? "Tải lên thất bại"}`);
    }
    setStatus(null);
    setErrors(errs);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="field-label">Nhóm (áp dụng cho các bài sắp tải)</span>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            list="track-categories"
            placeholder="VD: Nhạc cưới Việt, Không lời…"
            className="field-input w-72"
          />
        </label>
        <label className={`btn-primary cursor-pointer ${status ? "pointer-events-none opacity-50" : ""}`}>
          + Thêm bài (MP3/M4A, ≤{MAX_MUSIC_MB}MB)
          <input ref={input} type="file" accept={MUSIC_ACCEPT} multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      <datalist id="track-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {status && <p className="mt-2 text-sm text-brand">{status}</p>}
      {errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-red-600">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Sửa tên bài / ca sĩ / nhóm ngay trên dòng */
export function TrackEditor(props: { id: string; title: string; artist: string; category: string; categories: string[] }) {
  const [state, action, pending] = useActionState(updateLibraryTrack.bind(null, props.id), {});
  const v = { title: props.title, artist: props.artist, category: props.category, ...state.values };
  const err = state.errors?.title?.[0] ?? state.errors?.artist?.[0] ?? state.errors?.category?.[0];
  return (
    <form action={action} className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[2fr_1.5fr_1.5fr_auto]">
      <input name="title" defaultValue={v.title} required maxLength={120} placeholder="Tên bài" className="field-input py-1.5" aria-label="Tên bài" />
      <input name="artist" defaultValue={v.artist} maxLength={80} placeholder="Ca sĩ" className="field-input py-1.5" aria-label="Ca sĩ" />
      <input
        name="category"
        defaultValue={v.category}
        maxLength={60}
        list="track-categories"
        placeholder="Nhóm"
        className="field-input py-1.5"
        aria-label="Nhóm"
      />
      <button disabled={pending} className="rounded-lg border border-stone-300 px-3 text-xs font-semibold text-stone-700 hover:border-stone-500 disabled:opacity-50">
        {pending ? "…" : state.ok ? "✓ Đã lưu" : "Lưu"}
      </button>
      {(err || (state.message && !state.ok)) && <p className="text-xs text-red-600 sm:col-span-4">{err ?? state.message}</p>}
    </form>
  );
}

const ADMIN_CHIPS = ["wedding", "piano", "romantic", "acoustic", "guitar", "violin"].map((t) => ({ label: t, tag: t }));

/** Tìm bài Jamendo và thêm thẳng vào kho chung 1 lần bấm (phát từ Jamendo, không tải file về) */
export function JamendoLibraryAdd({ jamendoIds }: { jamendoIds: string[] }) {
  const router = useRouter();
  const [added, setAdded] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const have = new Set([...jamendoIds, ...added]);
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-semibold">Tìm &amp; thêm nhanh từ Jamendo</p>
          <p className="text-xs text-stone-500">Nghe thử rồi bấm thêm: bài vào kho ngay, phát trực tiếp từ Jamendo, không tốn dung lượng.</p>
        </div>
        <label className="block">
          <span className="field-label">Nhóm cho bài thêm từ Jamendo</span>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            list="track-categories"
            placeholder="VD: Không lời"
            className="field-input w-56"
          />
        </label>
      </div>
      <JamendoSearch
        chips={ADMIN_CHIPS}
        addLabel="+ Thêm vào thư viện"
        isAdded={(id) => have.has(id)}
        onAdd={async (r) => {
          const res = await fetch("/api/nhac/jamendo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jamendoId: r.jamendoId, scope: "library", category }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) return { ok: false, message: data?.error ?? "Không thêm được" };
          setAdded((a) => [...a, r.jamendoId]);
          router.refresh();
          return { ok: true, message: data.existed ? `"${r.title}" đã có trong kho.` : `Đã thêm "${r.title}" vào kho nhạc.` };
        }}
      />
    </div>
  );
}

export function HomePlaylistForm({ tracks, settings }: { tracks: PlayerTrack[]; settings: HomePlaylist }) {
  const [result, save, pending] = useActionState(saveHomePlaylist, {});
  const [enabled, setEnabled] = useState(settings.enabled);
  const [ids, setIds] = useState(() => new Set(settings.ids));
  const [query, setQuery] = useState("");
  const selected = tracks.filter((track) => ids.has(track.id));
  const [preview, setPreview] = useState("");
  return (
    <form action={save} id="home-music" className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Nhạc nền website · {selected.length} bài</h2>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="enabled" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Bật nhạc nền website
        </label>
      </div>
      <p className="text-sm text-stone-600">Nhạc tự phát ngẫu nhiên khi vào website và tiếp tục khi chuyển trang. Nếu trình duyệt chặn, nhạc bắt đầu khi khách chạm vào trang. Chọn nhạc có sẵn hoặc tải bài vào kho chung bên dưới. Thiệp cưới, thư tay, sách ảnh và trình chiếu dùng nhạc riêng.</p>
      <input type="search" aria-label="Tìm nhạc nền website" placeholder="Tìm tên bài, nghệ sĩ…" value={query} onChange={(e) => setQuery(e.target.value)} className="field-input" />
      {selected.map((track) => <input key={track.id} type="hidden" name="track" value={track.id} />)}
      <div className="max-h-72 divide-y divide-stone-100 overflow-auto">
        {tracks.filter((t) => `${t.title} ${t.artist ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <label className="flex flex-1 items-center gap-3 py-1">
              <input type="checkbox" checked={ids.has(t.id)} onChange={(e) => {
                const next = new Set(ids);
                if (e.target.checked) next.add(t.id);
                else next.delete(t.id);
                setIds(next);
              }} />
              <span>{t.title} <small className="text-stone-500">{t.artist} · {t.id.startsWith("local:") ? "Có sẵn" : "Kho chung"}</small></span>
            </label>
            <button type="button" className="shrink-0 text-brand" onClick={() => setPreview(preview === t.src ? "" : t.src)}>
              {preview === t.src ? "Dừng" : "Nghe thử"}
            </button>
          </div>
        ))}
      </div>
      {preview && <audio key={preview} src={preview} className="w-full" controls autoPlay onEnded={() => setPreview("")} />}
      <button type="submit" disabled={pending} className="btn-primary">{pending ? "Đang lưu…" : "Lưu nhạc nền website"}</button>
      <p role="status" className={result.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"}>{result.message}</p>
    </form>
  );
}
