"use client";

import { useMemo, useRef, useState } from "react";
import { saveMusicPlan } from "@/app/actions/music-plan";
import { Icon } from "@/components/MenuIcon";
import type { SiteLang } from "@/lib/site-lang";
import {
  MAX_PER_MOMENT,
  MOMENT_KEYS,
  SONG_ARTIST_MAX,
  SONG_MOMENTS,
  SONG_STYLES,
  SONG_TITLE_MAX,
  STYLE_KEYS,
  listenUrl,
  planText,
  songKey,
  songsFor,
  suggestPlan,
  type MusicPlan,
  type PlanSong,
  type Song,
  type SongMoment,
  type SongStyle,
} from "@/lib/wedding-songs";

type Request = { id: string; name: string; song: string };
type Status = "idle" | "saving" | "saved" | "error";

const ICON_BTN = "grid size-10 shrink-0 place-items-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-25 disabled:hover:bg-transparent";

export function MusicPlanner({ weddingId, songs, initial, requests, heading, lang }: {
  weddingId: string;
  songs: readonly Song[];
  initial: MusicPlan | null;
  requests: Request[];
  /** Hai dòng đầu của bản gửi MC: tên hai bạn, ngày cưới */
  heading: string;
  lang: SiteLang;
}) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const byId = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const [plan, setPlan] = useState(initial);
  const [styles, setStyles] = useState<SongStyle[]>(initial?.styles ?? []);
  const [before, setBefore] = useState<MusicPlan | null>(null);
  const [turn, setTurn] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Lưu lần lượt: đang lưu mà có thay đổi mới thì lưu tiếp bản mới nhất, không để bản cũ về sau đè lên
  const queue = useRef<{ next: MusicPlan | null; busy: boolean }>({ next: null, busy: false });
  async function save(next: MusicPlan) {
    const q = queue.current;
    q.next = next;
    setStatus("saving");
    if (q.busy) return;
    q.busy = true;
    let fail = "";
    while (q.next) {
      const sending: MusicPlan = q.next;
      q.next = null;
      try {
        const r = await saveMusicPlan(weddingId, sending);
        fail = r.ok ? "" : (r.message ?? "");
        if (!r.ok && !fail) fail = t("Chưa lưu được, thử lại nhé.", "Not saved, please try again.");
      } catch {
        fail = t("Chưa lưu được. Kiểm tra mạng rồi thử lại.", "Not saved. Check your connection and try again.");
      }
    }
    q.busy = false;
    setError(fail);
    setStatus(fail ? "error" : "saved");
  }

  function change(next: MusicPlan) {
    setPlan(next);
    setBefore(null);
    void save(next);
  }

  function suggest() {
    const again = plan ? turn + 1 : 0;
    const next = suggestPlan(songs, styles, again);
    setTurn(again);
    setBefore(plan);
    setPlan(next);
    void save(next);
  }

  const setMoment = (k: SongMoment, list: PlanSong[]) => plan && change({ ...plan, moments: { ...plan.moments, [k]: list } });
  const total = plan ? MOMENT_KEYS.reduce((n, k) => n + plan.moments[k].length, 0) : 0;
  const text = () => (plan ? planText(plan, byId, heading, lang) : "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus("error");
      setError(t("Trình duyệt không cho chép. Hãy dùng nút Gửi cho MC.", "The browser blocked copying. Use the send button instead."));
    }
  }

  async function send() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text: text() });
    } catch (e) {
      // Người dùng đóng bảng chia sẻ thì thôi
      if ((e as Error).name !== "AbortError") await copy();
    }
  }

  return (
    <>
      <section className="card">
        <h2 className="text-lg font-semibold">{t("Gu nhạc của hai bạn", "Your taste in music")}</h2>
        <p className="mt-1 text-sm text-stone-500">{t("Chọn một hoặc nhiều. Để trống thì gợi ý đủ các kiểu.", "Pick one or more. Leave empty for a mix of everything.")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {STYLE_KEYS.map((k) => {
            const on = styles.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setStyles(on ? styles.filter((x) => x !== k) : [...styles, k])}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium transition ${on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-stone-500"}`}
              >
                {SONG_STYLES[k][lang]}
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
          <button type="button" onClick={suggest} className={plan ? "btn-secondary" : "btn-primary"}>
            {plan ? t("Gợi ý danh sách khác", "Suggest another list") : t("Gợi ý danh sách nhạc", "Suggest my songs")}
          </button>
          {before && (
            <p className="text-sm text-stone-600">
              {t("Đã thay danh sách cũ.", "Your old list was replaced.")}{" "}
              <button type="button" onClick={() => change(before)} className="min-h-10 font-semibold text-rose-700 underline underline-offset-2">
                {t("Lấy lại danh sách cũ", "Bring it back")}
              </button>
            </p>
          )}
        </div>
      </section>

      {plan && (
        <section className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{t(`Danh sách có ${total} bài`, `${total} song${total === 1 ? "" : "s"} on your list`)}</h2>
            <p role="status" className={`mt-1 text-sm ${status === "error" ? "text-red-600" : "text-stone-500"}`}>
              {status === "saving" ? t("Đang lưu…", "Saving…") : status === "saved" ? t("Đã lưu", "Saved") : status === "error" ? error : t("Tự lưu sau mỗi lần sửa.", "Saves by itself after every change.")}
              {status === "error" && plan && (
                <button type="button" onClick={() => void save(plan)} className="ml-2 font-semibold underline">
                  {t("Lưu lại", "Save again")}
                </button>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={send} disabled={!total} className="btn-primary gap-2">
              <Icon name="share" /> {t("Gửi cho MC", "Send to the MC")}
            </button>
            <button type="button" onClick={copy} disabled={!total} className="btn-secondary">
              {copied ? t("Đã chép", "Copied") : t("Chép danh sách", "Copy the list")}
            </button>
          </div>
        </section>
      )}

      {plan && MOMENT_KEYS.map((k) => <Moment key={k} k={k} list={plan.moments[k]} onChange={(l) => setMoment(k, l)} songs={songs} byId={byId} styles={styles} lang={lang} />)}

      {plan && requests.length > 0 && <Requests requests={requests} plan={plan} onAdd={(k, song) => setMoment(k, [...plan.moments[k], { title: song, artist: "" }])} lang={lang} />}

      {plan && (
        <p className="text-sm text-stone-500">
          {t("Nút nghe mở YouTube để nghe thử. Amoframe chỉ gợi ý tên bài, không phát hay lưu file nhạc.", "The listen button opens YouTube. Amoframe only suggests titles and does not play or store the music.")}
        </p>
      )}
    </>
  );
}

function Moment({ k, list, onChange, songs, byId, styles, lang }: {
  k: SongMoment;
  list: PlanSong[];
  onChange: (list: PlanSong[]) => void;
  songs: readonly Song[];
  byId: ReadonlyMap<string, Song>;
  styles: SongStyle[];
  lang: SiteLang;
}) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const m = SONG_MOMENTS[k];
  const has = new Set(list.map(songKey));
  const full = list.length >= MAX_PER_MOMENT;
  // Bài hợp gu đứng trước, sau đó là các gu còn lại
  const wanted = songsFor(songs, k, styles);
  const more = open ? [...wanted, ...songsFor(songs, k, []).filter((s) => !wanted.includes(s))].filter((s) => !has.has(`#${s.id}`)) : [];

  const move = (i: number, by: number) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };

  return (
    <section className="card !p-4 sm:!p-6" aria-label={m[lang]}>
      <h2 className="text-lg font-semibold">{m[lang]}</h2>
      <p className="mt-1 max-w-2xl text-sm text-stone-500">{m.tip[lang]}</p>
      {list.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500">{t("Chưa có bài nào cho phần này.", "No songs for this part yet.")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-stone-100">
          {list.map((x, i) => {
            const song = "id" in x ? byId.get(x.id) : x;
            if (!song) return null;
            return (
              <li key={songKey(x)} className="flex items-center gap-0.5 py-1.5 sm:gap-1">
                <SongName title={song.title} artist={song.artist} />
                <Listen title={song.title} artist={song.artist} lang={lang} />
                {list.length > 1 && (
                  <>
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className={ICON_BTN} aria-label={t(`Đưa ${song.title} lên`, `Move ${song.title} up`)}>
                      <Icon name="arrowUp" />
                    </button>
                    <button type="button" disabled={i === list.length - 1} onClick={() => move(i, 1)} className={`${ICON_BTN} max-sm:hidden`} aria-label={t(`Đưa ${song.title} xuống`, `Move ${song.title} down`)}>
                      <Icon name="arrowDown" />
                    </button>
                  </>
                )}
                <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} className={ICON_BTN} aria-label={t(`Bỏ ${song.title}`, `Remove ${song.title}`)}>
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-700">
        <Icon name={open ? "close" : "plus"} /> {open ? t("Đóng", "Close") : t("Thêm bài", "Add songs")}
      </button>

      {open && (
        <div className="mt-1 rounded-xl bg-rose-50 p-3 sm:p-4">
          {full && <p className="mb-2 text-sm text-stone-600">{t(`Mỗi phần tối đa ${MAX_PER_MOMENT} bài.`, `Up to ${MAX_PER_MOMENT} songs per part.`)}</p>}
          {more.length > 0 && (
            <ul className="divide-y divide-stone-200/70">
              {more.map((s) => (
                <li key={s.id} className="flex items-center gap-0.5 py-1.5 sm:gap-1">
                  <SongName title={s.title} artist={`${s.artist} · ${SONG_STYLES[s.style][lang]}`} />
                  <Listen title={s.title} artist={s.artist} lang={lang} />
                  <button type="button" disabled={full} onClick={() => onChange([...list, { id: s.id }])} className="min-h-10 shrink-0 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-700 transition hover:border-rose-400 disabled:opacity-40" aria-label={t(`Thêm ${s.title}`, `Add ${s.title}`)}>
                    {t("Thêm", "Add")}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className={`grid gap-2 sm:grid-cols-[1fr_1fr_auto] ${more.length ? "mt-4" : ""}`}
            onSubmit={(e) => {
              e.preventDefault();
              const song = { title: title.replace(/\s+/g, " ").trim(), artist: artist.replace(/\s+/g, " ").trim() };
              if (!song.title || full) return;
              if (!has.has(songKey(song))) onChange([...list, song]);
              setTitle("");
              setArtist("");
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={SONG_TITLE_MAX} aria-label={t("Tên bài của bạn", "Your own song")} placeholder={t("Tên bài của bạn", "Your own song")} className="field-input" />
            <input value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={SONG_ARTIST_MAX} aria-label={t("Ca sĩ", "Artist")} placeholder={t("Ca sĩ (không bắt buộc)", "Artist (optional)")} className="field-input" />
            <button disabled={!title.trim() || full} className="btn-secondary">{t("Thêm bài này", "Add this song")}</button>
          </form>
        </div>
      )}
    </section>
  );
}

function SongName({ title, artist }: { title: string; artist: string }) {
  return (
    <span className="min-w-0 flex-1 pr-1">
      <span className="block break-words font-medium leading-snug">{title}</span>
      {artist && <span className="block break-words text-sm text-stone-500">{artist}</span>}
    </span>
  );
}

function Listen({ title, artist, lang }: { title: string; artist: string; lang: SiteLang }) {
  return (
    <a href={listenUrl(title, artist)} target="_blank" rel="noopener noreferrer" className={`${ICON_BTN} text-rose-700`} aria-label={lang === "en" ? `Listen to ${title} on YouTube` : `Nghe ${title} trên YouTube`}>
      <Icon name="play" />
    </a>
  );
}

/** Bài khách yêu cầu qua thiệp: đưa vào một phần của tiệc */
function Requests({ requests, plan, onAdd, lang }: { requests: Request[]; plan: MusicPlan; onAdd: (k: SongMoment, song: string) => void; lang: SiteLang }) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, SONG_TITLE_MAX);
  const inPlan = (song: string) => MOMENT_KEYS.find((k) => plan.moments[k].some((x) => songKey(x) === songKey({ title: clean(song), artist: "" })));
  return (
    <section className="card !p-4 sm:!p-6">
      <h2 className="text-lg font-semibold">{t("Bài khách yêu cầu", "Songs your guests asked for")}</h2>
      <p className="mt-1 text-sm text-stone-500">{t("Khách gửi qua thiệp. Chọn phần muốn phát để thêm vào danh sách.", "Sent from your invitation. Choose a part to add a song to your list.")}</p>
      <ul className="mt-3 divide-y divide-stone-100">
        {requests.map((r) => {
          const at = inPlan(r.song);
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <SongName title={r.song} artist={r.name} />
              {at ? (
                <span className="text-sm text-stone-500"><Icon name="check" /> {SONG_MOMENTS[at][lang]}</span>
              ) : (
                <select
                  value=""
                  onChange={(e) => onAdd(e.target.value as SongMoment, clean(r.song))}
                  aria-label={t(`Thêm ${r.song} vào phần`, `Add ${r.song} to`)}
                  className="field-input !w-auto max-w-full"
                >
                  <option value="" disabled>{t("Thêm vào phần…", "Add to…")}</option>
                  {MOMENT_KEYS.filter((k) => plan.moments[k].length < MAX_PER_MOMENT).map((k) => <option key={k} value={k}>{SONG_MOMENTS[k][lang]}</option>)}
                </select>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
