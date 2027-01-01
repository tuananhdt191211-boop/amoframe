"use client";

import { Icon } from "@/components/MenuIcon";
import { useEffect, useRef, useState } from "react";
import { formatDuration, type JamendoResult } from "@/lib/tracks";
import { togglePreview, usePreview } from "./preview";
import { useTr } from "@/components/useSiteLang";

type Chip = { label: string; tag: string };

type Props = {
  chips: Chip[];
  /** Nút thêm, vd "+ Thêm vào thiệp" */
  addLabel: string;
  /** Bài nào đã có (hiện "✓ Đã thêm") */
  isAdded: (jamendoId: string) => boolean;
  /** Thêm bài; trả thông báo để hiện dưới ô tìm */
  onAdd: (r: JamendoResult) => Promise<{ ok: boolean; message: string }>;
  /** Lý do chưa thêm được (vd thiệp chưa tạo): vẫn tìm và nghe thử được */
  disabledReason?: string;
  placeholder?: string;
};

/**
 * Tìm nhạc Jamendo (GET /api/nhac/jamendo), nghe thử tại chỗ bằng trình nghe thử dùng chung, thêm 1 chạm.
 * Dùng ở /admin/music (thêm vào kho chung) và MusicPicker (thêm vào thiệp).
 */
export function JamendoSearch({ chips, addLabel, isAdded, onAdd, disabledReason, placeholder }: Props) {
  const [query, setQuery] = useState("");
  const tr = useTr();
  const [tag, setTag] = useState(chips[0]?.tag ?? "");
  const [results, setResults] = useState<JamendoResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const listening = usePreview();
  const seq = useRef(0);

  async function search(q: string, t: string) {
    const n = ++seq.current;
    setLoading(true);
    setStatus(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (t) params.set("tag", t);
    const res = await fetch(`/api/nhac/jamendo?${params}`).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (n !== seq.current) return; // đã có lượt tìm mới hơn
    setLoading(false);
    if (!res?.ok || !data?.tracks) {
      setResults([]);
      setStatus({ text: data?.error ?? tr("Không tìm được, kiểm tra mạng rồi thử lại", "Search failed, check your network and try again"), error: true });
      return;
    }
    setResults(data.tracks);
  }

  // Mở ra là có sẵn gợi ý theo chip đầu tiên
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải gợi ý ban đầu từ API
    if (chips[0]) search("", chips[0].tag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add(r: JamendoResult) {
    setAdding(r.jamendoId);
    const out = await onAdd(r).catch(() => ({ ok: false, message: tr("Không thêm được, thử lại nhé", "Could not add it, please try again") }));
    setAdding(null);
    setStatus({ text: out.message, error: !out.ok });
  }

  const pickChip = (t: string) => {
    const next = tag === t ? "" : t;
    setTag(next);
    if (next || query.trim()) search(query, next);
  };

  return (
    <div className="space-y-3">
      {/* div, không phải form: khung này nằm trong <form> thiệp (form lồng nhau không hợp lệ) */}
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter = tìm, không gửi form thiệp bao ngoài
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation(); // WeddingForm bắt Enter để sang bước sau
              search(query, tag);
            }
          }}
          placeholder={placeholder ?? tr("Tìm bằng tiếng Anh: love, piano, wedding…", "Search: love, piano, wedding…")}
          className="field-input min-w-0 flex-1"
          aria-label={tr("Tìm nhạc Jamendo", "Search Jamendo")}
          enterKeyHint="search"
        />
        <button type="button" onClick={() => search(query, tag)} disabled={loading} className="btn-secondary shrink-0 px-4 disabled:opacity-50">
          {loading ? tr("Đang tìm…", "Searching…") : tr("Tìm", "Search")}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button
            key={c.tag}
            type="button"
            onClick={() => pickChip(c.tag)}
            aria-pressed={tag === c.tag}
            className={`rounded-md px-3 py-1 text-xs font-medium ${tag === c.tag ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {disabledReason && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{disabledReason}</p>}
      {status && <p className={`text-sm ${status.error ? "text-red-600" : "text-emerald-700"}`}>{status.text}</p>}

      <ul className={`max-h-96 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {results === null && <li className="px-3 py-6 text-center text-sm text-stone-500">{tr("Đang tải gợi ý…", "Loading suggestions…")}</li>}
        {results?.length === 0 && !status?.error && <li className="px-3 py-6 text-center text-sm text-stone-500">{tr("Không có bài phù hợp, thử từ khóa khác nhé.", "No matching tracks, try other words.")}</li>}
        {results?.map((r) => {
          const key = `jm:${r.jamendoId}`;
          const playing = listening === key;
          const added = isAdded(r.jamendoId);
          return (
            <li key={r.jamendoId} className="flex items-center gap-2.5 px-3 py-2">
              <button
                type="button"
                onClick={() => togglePreview(key, r.audioUrl)}
                className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-stone-100"
                aria-label={playing ? tr("Dừng nghe thử", "Stop preview") : tr(`Nghe thử ${r.title}`, `Preview ${r.title}`)}
              >
                {r.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh bìa nhỏ từ Jamendo
                  <img src={r.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
                <span className={`absolute inset-0 flex items-center justify-center text-xs text-white ${playing ? "bg-brand/80" : "bg-stone-900/35"}`}>
                  <Icon name={playing ? "stop" : "play"} />
                </span>
              </button>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block truncate text-xs text-stone-500">
                  {[r.artist, formatDuration(r.duration)].filter(Boolean).join(" · ")}
                  {r.licenseUrl && (
                    <>
                      {" · "}
                      <a href={r.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted hover:text-stone-800">
                        {tr("Giấy phép CC", "CC licence")}
                      </a>
                    </>
                  )}
                </span>
              </span>
              <button
                type="button"
                onClick={() => add(r)}
                disabled={added || !!disabledReason || adding !== null}
                className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold ${added ? "bg-emerald-50 text-emerald-700" : "bg-brand/10 text-brand hover:bg-brand/20"} disabled:cursor-default ${!added ? "disabled:opacity-40" : ""}`}
              >
                {added ? `✓ ${tr("Đã thêm", "Added")}` : adding === r.jamendoId ? tr("Đang thêm…", "Adding…") : addLabel}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-stone-500">
        Nhạc của nghệ sĩ độc lập trên{" "}
        <a href="https://www.jamendo.com" target="_blank" rel="noopener noreferrer" className="underline">
          Jamendo
        </a>{" "}
        theo giấy phép Creative Commons, phát trực tiếp từ Jamendo.
      </p>
    </div>
  );
}
