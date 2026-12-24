"use client";

import { useEffect, useState, type ReactNode } from "react";
import { stopPreview, togglePreview, usePreview } from "@/components/music/preview";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import type { PlayerTrack } from "@/lib/tracks";
import type { CardTemplate } from "./catalog";
import { TUNES, TUNE_KEYS, tuneOf, tuneSrc, type MusicChoice, type TuneKey } from "./music";

/** Chọn nhạc nền: theo mẫu, không nhạc, bài không lời có sẵn, hoặc bài trong kho nhạc của trang (tải khi mở danh sách) */
export function TunePicker({ template, value, track, onChange }: { template: CardTemplate; value: MusicChoice; track: PlayerTrack | null; onChange: (value: MusicChoice, track: PlayerTrack | null) => void }) {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<PlayerTrack[]>([]);
  const listening = usePreview();
  const auto = tuneOf(template);
  const name = (k: TuneKey) => tr(TUNES[k][0], TUNES[k][1]);

  useEffect(() => () => stopPreview(), []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch("/api/nhac/thu-tay")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.tracks && setLibrary(d.tracks))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open]);

  const chosen = value?.startsWith("t:") ? (value.slice(2) as TuneKey) : null;
  const now = value === "off" ? tr("Không có nhạc", "No music") : track && value?.startsWith("k:") ? track.title : chosen && chosen in TUNES ? name(chosen) : name(auto);
  const nowSrc = value === "off" ? null : track && value?.startsWith("k:") ? track.src : tuneSrc(chosen && chosen in TUNES ? chosen : auto);

  const listen = (src: string) => (
    <button
      type="button"
      onClick={() => togglePreview(src, src)}
      aria-label={listening === src ? tr("Dừng", "Stop") : tr("Nghe thử", "Listen")}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-stone-700 ring-1 ring-stone-300 hover:ring-stone-900"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>{listening === src ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5l11 7-11 7z" />}</svg>
    </button>
  );
  const row = (v: MusicChoice, title: ReactNode, sub: string, src: string | null, t: PlayerTrack | null = null) => (
    <li key={v ?? "auto"} className="flex items-center gap-2 rounded-lg bg-white p-1.5 ring-1 ring-stone-100">
      <button type="button" aria-pressed={value === v} onClick={() => onChange(v, t)} className={`min-w-0 flex-1 rounded-md px-2 py-1 text-left ${value === v ? "text-rose-700" : "text-stone-900"}`}>
        <span className="block truncate text-sm font-semibold">{value === v && "✓ "}{title}</span>
        {sub && <span className="block truncate text-xs text-stone-500">{sub}</span>}
      </button>
      {src && listen(src)}
    </li>
  );

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70">
      <div className="flex items-center gap-3">
        {nowSrc && listen(nowSrc)}
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-stone-900"><T vi="Nhạc nền" en="Music" /></h2>
          <p className="truncate text-sm text-stone-600">{now}</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 hover:ring-stone-900">
          {open ? <T vi="Xong" en="Done" /> : <T vi="Đổi nhạc" en="Change" />}
        </button>
      </div>
      {open && (
        <ul className="mt-4 max-h-80 space-y-1.5 overflow-y-auto rounded-xl bg-stone-50 p-2 ring-1 ring-stone-200">
          {row(null, <T vi="Theo mẫu thiệp" en="Matched to the design" />, name(auto), tuneSrc(auto))}
          {row("off", <T vi="Không có nhạc" en="No music" />, "", null)}
          {library.length > 0 && <li className="px-2 pt-2 text-xs font-semibold text-stone-500"><T vi="Kho nhạc Amoframe" en="Amoframe library" /></li>}
          {library.map((t) => row(`k:${t.id}`, t.title, t.artist ?? "", t.src, t))}
          <li className="px-2 pt-2 text-xs font-semibold text-stone-500"><T vi="Nhạc không lời" en="Instrumental" /></li>
          {TUNE_KEYS.map((k) => row(`t:${k}`, name(k), TUNES[k][2], tuneSrc(k)))}
        </ul>
      )}
    </section>
  );
}
