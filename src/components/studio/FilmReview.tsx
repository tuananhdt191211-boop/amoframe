"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { approveFilm, deleteFilmNote, replyNote, saveFilmNote, sendFilmNotes, setNoteDone, type FilmResult } from "@/app/actions/films";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { FILM_LIMITS, FILM_TAGS, filmSpan, filmTag, filmTime } from "@/lib/film-rules";

export type FilmNoteView = { id: string; startSec: number; endSec: number | null; tag: string | null; body: string; name: string; reply: string | null; done: boolean; mine: boolean };
type Draft = { id: string | null; startSec: number; endSec: number | null; tag: string | null; body: string };

/** Khách: ghi chú, gửi, duyệt. Thợ: đánh dấu đã sửa, trả lời */
type Mode = { kind: "guest"; token: string; versionId: string; open: boolean; unsent: number; sent: boolean } | { kind: "studio" };

const NAME_KEY = "film-name";
const savedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

/** Trình phát kèm dải mốc ghi chú, ô ghi chú và danh sách góp ý của một bản dựng */
export function FilmReview({ src, poster, duration, ratio, notes, mode, children }: { src: string | null; poster: string | null; duration: number | null; ratio: number | null; notes: FilmNoteView[]; mode: Mode; children?: ReactNode }) {
  const tr = useTr();
  const video = useRef<HTMLVideoElement>(null);
  const stopAt = useRef<number | null>(null);
  const [now, setNow] = useState(0);
  const [total, setTotal] = useState(duration ?? 0);
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [broken, setBroken] = useState(false);
  const canNote = mode.kind === "guest" && mode.open && !!src;

  // Tua tới mốc; iPhone chưa nạp video thì phải chờ có thông tin phim mới tua được
  function seek(sec: number, play = false, until: number | null = null) {
    const v = video.current;
    if (!v) return;
    stopAt.current = until;
    setNow(sec);
    const go = () => {
      v.currentTime = Math.min(sec, Number.isFinite(v.duration) ? v.duration : sec);
    };
    if (v.readyState >= 1) go();
    else {
      v.addEventListener("loadedmetadata", go, { once: true });
      if (!play) v.load();
    }
    if (play) v.play().catch(() => undefined);
  }

  function tick() {
    const v = video.current;
    if (!v) return;
    setNow(v.currentTime);
    if (stopAt.current !== null && v.currentTime >= stopAt.current) {
      stopAt.current = null;
      v.pause();
    }
  }

  function openNote(n: FilmNoteView) {
    setActive(n.id);
    seek(n.startSec, true, n.endSec);
    video.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function startNote() {
    const v = video.current;
    v?.pause();
    setActive(null);
    setDraft({ id: null, startSec: Math.floor((v?.currentTime ?? 0) * 10) / 10, endSec: null, tag: null, body: "" });
  }

  return (
    // Điện thoại: một cột flex (cột trái là "contents") để phim dính đầu màn suốt cả danh sách góp ý; máy tính: hai cột
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-5">
      <div className="contents lg:block lg:min-w-0 lg:space-y-4">
        {src ? (
          // Điện thoại: phim dính trên đầu để vừa xem vừa đọc, viết góp ý bên dưới
          <div className={`sticky z-20 bg-stone-950 sm:mx-0 sm:overflow-hidden sm:rounded-2xl lg:static ${mode.kind === "studio" ? "under-header top-[68px] -mx-5" : "top-0 -mx-4"}`}>
            <video
              ref={video}
              src={src}
              poster={poster ?? undefined}
              controls
              playsInline
              preload="metadata"
              controlsList="nodownload"
              onTimeUpdate={tick}
              onSeeked={tick}
              onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setTotal(e.currentTarget.duration)}
              onError={() => setBroken(true)}
              className="mx-auto block max-h-[42svh] w-full bg-black object-contain lg:max-h-[68vh]"
              style={{ aspectRatio: ratio ?? 16 / 9 }}
            />
            <Timeline total={total} now={now} notes={notes} draft={draft} active={active} onSeek={(s) => seek(s)} onPick={openNote} />
          </div>
        ) : (
          <p className="rounded-2xl bg-stone-100 px-5 py-8 text-center text-sm text-stone-600">{tr("File video của bản này đã được xóa, góp ý vẫn còn bên dưới.", "This cut's video file was deleted; its notes are kept below.")}</p>
        )}
        {broken && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            {tr("Trình duyệt này không mở được video. Thử tải lại trang hoặc mở bằng Safari / Chrome; nếu vẫn không được, file cần xuất lại bằng H.264.", "This browser can't play the video. Reload, or open it in Safari / Chrome; if it still fails, the file needs to be exported as H.264.")}
          </p>
        )}

        {canNote &&
          (draft ? (
            <Composer
              key={draft.id ?? "new"}
              draft={draft}
              total={total}
              token={mode.token}
              versionId={mode.versionId}
              setDraft={setDraft}
              here={() => video.current?.currentTime ?? now}
              now={now}
              preview={() => seek(draft.startSec, true, draft.endSec)}
            />
          ) : (
            <div className="grid grid-cols-[auto_1fr_auto] gap-2">
              <button type="button" onClick={() => seek(Math.max(0, now - 5))} className="btn-secondary !px-4" aria-label={tr("Lùi 5 giây", "Back 5 seconds")}>
                −5s
              </button>
              <button type="button" onClick={startNote} className="btn-primary !px-3">
                <Icon name="comment" /> {tr("Ghi chú ở", "Add note at")} <span className="ml-1 tabular-nums">{filmTime(now)}</span>
              </button>
              <button type="button" onClick={() => seek(Math.min(total || now + 5, now + 5))} className="btn-secondary !px-4" aria-label={tr("Tới 5 giây", "Forward 5 seconds")}>
                +5s
              </button>
            </div>
          ))}
        {children}
      </div>

      <div className="min-w-0 space-y-4">
        <NoteList
          notes={notes}
          active={active}
          mode={mode}
          onOpen={src ? openNote : undefined}
          onEdit={(n) => {
            video.current?.pause();
            setDraft({ id: n.id, startSec: n.startSec, endSec: n.endSec, tag: n.tag, body: n.body });
            seek(n.startSec);
          }}
        />
        {mode.kind === "guest" && mode.open && !draft && <Finish token={mode.token} versionId={mode.versionId} count={notes.length} unsent={mode.unsent} sent={mode.sent} />}
      </div>
    </div>
  );
}

/** Dải thời gian: chạm để tua, vạch / khoảng màu là chỗ có góp ý */
function Timeline({ total, now, notes, draft, active, onSeek, onPick }: { total: number; now: number; notes: FilmNoteView[]; draft: Draft | null; active: string | null; onSeek: (s: number) => void; onPick: (n: FilmNoteView) => void }) {
  const tr = useTr();
  const bar = useRef<HTMLDivElement>(null);
  const scrub = useRef(false);
  const pct = (s: number) => (total ? Math.min(100, (s / total) * 100) : 0);
  const at = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total;
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (!step) return;
    e.preventDefault();
    onSeek(Math.min(total, Math.max(0, now + step)));
  };
  const span = (n: { startSec: number; endSec: number | null }) => ({ left: `${pct(n.startSec)}%`, width: n.endSec === null ? undefined : `${pct(n.endSec) - pct(n.startSec)}%` });
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-xs tabular-nums text-stone-300">
      <span>{filmTime(now)}</span>
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label={tr("Tua phim", "Seek")}
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(now)}
        aria-valuetext={filmTime(now)}
        onKeyDown={key}
        onPointerDown={(e) => {
          if (!total) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          // Chạm đúng đầu một góp ý thì mở góp ý đó, chỗ khác thì tua (kéo để dò)
          const s = at(e);
          const near = (total / bar.current!.clientWidth) * 8;
          const hit = notes.find((n) => Math.abs(s - n.startSec) <= near);
          scrub.current = !hit || !!draft;
          if (hit && !draft) onPick(hit);
          else onSeek(s);
        }}
        onPointerMove={(e) => e.buttons === 1 && scrub.current && total && onSeek(at(e))}
        className="relative h-9 flex-1 cursor-pointer touch-none outline-offset-2"
      >
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20" />
        <span className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/50" style={{ width: `${pct(now)}%` }} />
        {notes.map((n) => (
          <span
            key={n.id}
            style={span(n)}
            className={`absolute top-1/2 h-3.5 min-w-1.5 -translate-y-1/2 rounded-sm ${n.done ? "bg-emerald-400" : n.tag === "love" ? "bg-rose-300" : "bg-amber-400"} ${active === n.id ? "outline-2 outline-white" : "opacity-85"}`}
          />
        ))}
        {draft && <span style={span(draft)} className="absolute top-1/2 h-6 min-w-1.5 -translate-y-1/2 rounded-sm bg-rose-500 ring-2 ring-white" />}
        <span className="absolute top-1/2 h-7 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-white" style={{ left: `${pct(now)}%` }} />
      </div>
      <span>{filmTime(total)}</span>
    </div>
  );
}

function Nudge({ label, value, onChange }: { label: string; value: number; onChange: (d: number) => void }) {
  const tr = useTr();
  const cls = "grid size-9 place-items-center rounded-lg text-stone-600 hover:bg-stone-100";
  return (
    <span className="inline-flex items-center rounded-xl bg-white pl-3 text-sm ring-1 ring-stone-300">
      <span className="mr-1 text-stone-500">{label}</span>
      <button type="button" onClick={() => onChange(-1)} className={cls} aria-label={`${label}: ${tr("sớm hơn 1 giây", "1 second earlier")}`}>
        −
      </button>
      <b className="min-w-10 text-center tabular-nums">{filmTime(value)}</b>
      <button type="button" onClick={() => onChange(1)} className={cls} aria-label={`${label}: ${tr("trễ hơn 1 giây", "1 second later")}`}>
        +
      </button>
    </span>
  );
}

function Composer({ draft, setDraft, total, now, here, preview, token, versionId }: { draft: Draft; setDraft: (d: Draft | null) => void; total: number; now: number; here: () => number; preview: () => void; token: string; versionId: string }) {
  const tr = useTr();
  const [name, setName] = useState(savedName);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const clamp = (v: number) => Math.min(total || v, Math.max(0, v));
  const canEnd = now - draft.startSec >= FILM_LIMITS.minRange;

  function save() {
    setError(null);
    start(async () => {
      const r = await saveFilmNote(token, versionId, { ...draft, name }).catch((): FilmResult => ({ ok: false, error: tr("Chưa lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again.") }));
      if (!r.ok) return setError(r.error);
      try {
        localStorage.setItem(NAME_KEY, name.trim());
      } catch {}
      setDraft(null);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-300"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Nudge label={tr("Từ", "From")} value={draft.startSec} onChange={(d) => setDraft({ ...draft, startSec: clamp(draft.endSec === null ? draft.startSec + d : Math.min(draft.startSec + d, draft.endSec - 1)) })} />
        {draft.endSec !== null ? (
          <>
            <Nudge label={tr("đến", "to")} value={draft.endSec} onChange={(d) => setDraft({ ...draft, endSec: clamp(Math.max(draft.endSec! + d, draft.startSec + 1)) })} />
            <button type="button" onClick={preview} className="px-2 py-2 text-sm font-semibold text-stone-600 hover:text-stone-900">
              <Icon name="play" /> {tr("Xem đoạn", "Play")}
            </button>
            <button type="button" onClick={() => setDraft({ ...draft, endSec: null })} className="px-2 py-2 text-sm font-semibold text-stone-500 hover:text-stone-900">
              {tr("Bỏ điểm cuối", "Clear end")}
            </button>
          </>
        ) : (
          <button type="button" disabled={!canEnd} onClick={() => setDraft({ ...draft, endSec: Math.round(here() * 10) / 10 })} className="rounded-xl px-3 py-2 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 disabled:text-stone-500 disabled:ring-stone-200">
            {canEnd ? `${tr("Đoạn kết thúc ở", "End the part at")} ${filmTime(now)}` : tr("Cả đoạn: phát tiếp tới chỗ hết đoạn", "A whole part: play on to where it ends")}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Loại góp ý", "Kind of note")}>
        {FILM_TAGS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={draft.tag === t.key}
            onClick={() => setDraft({ ...draft, tag: draft.tag === t.key ? null : t.key })}
            className={`rounded-lg px-3 py-2 text-sm ring-1 ${draft.tag === t.key ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-200"}`}
          >
            <Icon name={t.icon} /> {tr(t.vi, t.en)}
          </button>
        ))}
      </div>
      <textarea
        value={draft.body}
        onChange={(e) => setDraft({ ...draft, body: e.target.value })}
        rows={3}
        maxLength={FILM_LIMITS.body}
        aria-label={tr("Nội dung góp ý", "Your note")}
        placeholder={tr("VD: Bỏ cảnh này, thay bằng lúc ba dắt con vào lễ đường", "E.g. Drop this shot, use the walk down the aisle instead")}
        className="field-input resize-y text-base"
      />
      <label className="flex items-center gap-3 text-sm">
        <span className="shrink-0 font-semibold text-stone-700">{tr("Tên bạn", "Your name")}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={FILM_LIMITS.name} autoComplete="given-name" className="field-input text-base" />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button disabled={pending || (!draft.body.trim() && !draft.tag)} className="btn-primary flex-1 disabled:cursor-default sm:flex-none">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu góp ý", "Save note")}
        </button>
        <button type="button" onClick={() => setDraft(null)} className="px-4 py-2 text-sm font-semibold text-stone-600 hover:text-stone-900">
          {tr("Bỏ", "Discard")}
        </button>
      </div>
    </form>
  );
}

function NoteList({ notes, active, mode, onOpen, onEdit }: { notes: FilmNoteView[]; active: string | null; mode: Mode; onOpen?: (n: FilmNoteView) => void; onEdit: (n: FilmNoteView) => void }) {
  const tr = useTr();
  const done = notes.filter((n) => n.done).length;
  const [hideDone, setHideDone] = useState(false);
  if (!notes.length) {
    return (
      <p className="rounded-2xl bg-stone-50 px-4 py-5 text-sm leading-relaxed text-stone-600 ring-1 ring-stone-200">
        {mode.kind === "studio"
          ? tr("Khách chưa ghi chú gì ở bản này. Góp ý sẽ hiện ở đây, bấm vào là phim nhảy tới đúng chỗ.", "No notes on this cut yet. They will show here; tap one to jump to that moment.")
          : mode.open
            ? tr("Bấm phát và xem. Tới chỗ muốn sửa, bấm “Ghi chú ở…”: phim tự dừng để bạn viết.", "Press play and watch. When something needs changing, tap “Add note at…”: the film pauses while you write.")
            : tr("Bản này không có góp ý nào.", "There are no notes on this cut.")}
      </p>
    );
  }
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">
          {notes.length} {tr("góp ý", notes.length === 1 ? "note" : "notes")}
          {done > 0 && (
            <span className="text-sm font-normal text-emerald-700">
              {" "}
              · {tr("đã sửa", "fixed")} {done}
            </span>
          )}
        </h2>
        {mode.kind === "studio" && done > 0 && (
          <button type="button" onClick={() => setHideDone(!hideDone)} className="text-sm font-semibold text-stone-600 hover:text-stone-900">
            {hideDone ? tr("Hiện tất cả", "Show all") : tr("Ẩn chỗ đã sửa", "Hide fixed")}
          </button>
        )}
      </div>
      <ul className="mt-3 space-y-2">
        {notes
          .filter((n) => !hideDone || !n.done)
          .map((n) => (
            <NoteRow key={n.id} n={n} active={active === n.id} mode={mode} onOpen={onOpen} onEdit={onEdit} />
          ))}
      </ul>
    </section>
  );
}

function NoteRow({ n, active, mode, onOpen, onEdit }: { n: FilmNoteView; active: boolean; mode: Mode; onOpen?: (n: FilmNoteView) => void; onEdit: (n: FilmNoteView) => void }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tag = filmTag(n.tag);
  const main = (
    <>
      <span className="flex flex-wrap items-center gap-x-2 text-sm">
        <b className="tabular-nums text-rose-700">{filmSpan(n)}</b>
        {tag && (
          <span className="text-stone-700">
            <Icon name={tag.icon} /> {tr(tag.vi, tag.en)}
          </span>
        )}
        <span className="text-stone-500">{n.name}</span>
      </span>
      {n.body && <span className={`mt-1 block whitespace-pre-line break-words ${n.done ? "text-stone-500" : "text-stone-900"}`}>{n.body}</span>}
    </>
  );
  return (
    <li className={`rounded-2xl bg-white p-3.5 ring-1 ${active ? "ring-2 ring-rose-500" : "ring-stone-200"}`}>
      {onOpen ? (
        <button type="button" onClick={() => onOpen(n)} className="block w-full text-left">
          {main}
        </button>
      ) : (
        main
      )}
      {n.reply && !replying && (
        <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-800">
          <b>Studio:</b> {n.reply}
        </p>
      )}
      {mode.kind === "guest" && n.done && (
        <p className="mt-1.5 text-sm font-semibold text-emerald-700">
          <Icon name="check" /> {tr("Studio đã sửa", "Fixed by the studio")}
        </p>
      )}
      {mode.kind === "guest" && mode.open && n.mine && !n.done && (
        <div className="-mb-1 mt-1 flex gap-4 text-sm font-semibold text-stone-600">
          <button type="button" onClick={() => onEdit(n)} className="py-1.5 hover:text-stone-900">
            {tr("Sửa", "Edit")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              confirm(tr("Xóa góp ý này?", "Delete this note?")) &&
              start(async () => {
                const r = await deleteFilmNote(mode.token, mode.versionId, n.id);
                setError(r.ok ? null : r.error);
              })
            }
            className="py-1.5 hover:text-red-600"
          >
            {tr("Xóa", "Delete")}
          </button>
        </div>
      )}
      {mode.kind === "studio" && !replying && (
        <div className="-mb-1 mt-1 flex flex-wrap items-center gap-x-4 text-sm font-semibold">
          <button type="button" aria-pressed={n.done} disabled={pending} onClick={() => start(() => setNoteDone(n.id, !n.done))} className={`py-1.5 disabled:opacity-50 ${n.done ? "text-emerald-700" : "text-stone-700 hover:text-stone-900"}`}>
            <Icon name={n.done ? "checkCircle" : "check"} /> {n.done ? tr("Đã sửa", "Fixed") : tr("Đánh dấu đã sửa", "Mark as fixed")}
          </button>
          <button type="button" onClick={() => setReplying(true)} className="py-1.5 text-stone-600 hover:text-stone-900">
            {n.reply ? tr("Sửa trả lời", "Edit reply") : tr("Trả lời", "Reply")}
          </button>
        </div>
      )}
      {replying && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = String(new FormData(e.currentTarget).get("reply") ?? "");
            start(async () => {
              const r = await replyNote(n.id, text);
              setError(r.ok ? null : r.error);
              if (r.ok) setReplying(false);
            });
          }}
          className="mt-2 space-y-2"
        >
          <textarea name="reply" rows={2} autoFocus defaultValue={n.reply ?? ""} maxLength={FILM_LIMITS.reply} aria-label={tr("Trả lời khách", "Reply to the client")} className="field-input text-base" />
          <div className="flex gap-2">
            <button disabled={pending} className="btn-primary !px-4 !py-1.5 text-sm">
              {tr("Lưu", "Save")}
            </button>
            <button type="button" onClick={() => setReplying(false)} className="px-3 text-sm font-semibold text-stone-600">
              {tr("Thôi", "Cancel")}
            </button>
          </div>
        </form>
      )}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </li>
  );
}

/** Cuối lượt xem: gửi góp ý cho thợ, hoặc duyệt bản này */
function Finish({ token, versionId, count, unsent, sent }: { token: string; versionId: string; count: number; unsent: number; sent: boolean }) {
  const tr = useTr();
  const [ask, setAsk] = useState<"send" | "approve" | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = (k: "send" | "approve") => {
    setName(savedName());
    setError(null);
    setAsk(k);
  };

  if (ask) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const run = ask === "send" ? sendFilmNotes : approveFilm;
            const r = await run(token, versionId, name).catch((): FilmResult => ({ ok: false, error: tr("Chưa gửi được, kiểm tra mạng rồi thử lại.", "Could not send. Check your connection and try again.") }));
            if (!r.ok) return setError(r.error);
            try {
              localStorage.setItem(NAME_KEY, name.trim());
            } catch {}
            setAsk(null);
          });
        }}
        className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-300"
      >
        <p className="text-sm text-stone-700">
          {ask === "send"
            ? tr(`Gửi ${count} góp ý để studio bắt đầu sửa. Nhớ thêm gì nữa, bạn vẫn ghi chú và gửi lại được.`, `Send ${count} notes so the studio can start editing. You can still add more and send again.`)
            : count > 0
              ? tr(`Còn ${count} góp ý ở bản này. Duyệt nghĩa là bạn đồng ý bản này là bản cuối, studio sẽ không sửa thêm.`, `This cut still has ${count} notes. Approving means you accept it as final, with no more changes.`)
              : tr("Duyệt nghĩa là bạn đồng ý bản này là bản cuối để studio xuất phim.", "Approving means you accept this cut as final and the studio will export it.")}
        </p>
        <label className="block">
          <span className="field-label">{tr("Tên bạn", "Your name")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={FILM_LIMITS.name} autoComplete="given-name" className="field-input text-base" />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button disabled={pending} className="btn-primary flex-1">
            {pending ? tr("Đang gửi…", "Sending…") : ask === "send" ? tr("Gửi cho studio", "Send to the studio") : tr("Duyệt bản này", "Approve this cut")}
          </button>
          <button type="button" onClick={() => setAsk(null)} className="px-4 text-sm font-semibold text-stone-600">
            {tr("Thôi", "Cancel")}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-2">
      {sent && unsent === 0 && count > 0 && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <Icon name="check" /> {tr("Studio đã nhận góp ý. Bản sửa sẽ hiện ở chính link này.", "The studio has your notes. The new cut will appear at this same link.")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {unsent > 0 && (
          <button type="button" onClick={() => open("send")} className="btn-primary flex-1 whitespace-nowrap">
            {tr("Gửi góp ý cho studio", "Send notes to the studio")}
          </button>
        )}
        <button type="button" onClick={() => open("approve")} className="btn-secondary flex-1 whitespace-nowrap">
          <Icon name="checkCircle" /> {tr("Duyệt bản này", "Approve this cut")}
        </button>
      </div>
    </div>
  );
}

/** Quay lại tab sau hơn 20 giây: nạp lại góp ý, bản mới (trình phát giữ nguyên chỗ đang xem) */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt = 0;
    const on = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20_000 && navigator.onLine) router.refresh();
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [router]);
  return null;
}
