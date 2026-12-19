"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { updateLibraryTrack } from "@/app/actions/admin";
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
