"use client";

/* eslint-disable @next/next/no-img-element -- ảnh đã nén hai cỡ lúc tải lên */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { saveBook } from "@/app/actions/photobooks";
import { Icon } from "@/components/MenuIcon";
import { PhotoAdjuster } from "@/components/PhotoAdjuster";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";
import { prepareImage, uploadErrorText } from "@/lib/client-image";
import { photoUrl } from "@/lib/media";
import { BookCover, BookPage } from "./BookPage";
import { BookReader } from "./BookReader";
import { DESIGNS, LAYOUTS, LAYOUT_KEYS, coverSlots, designId as idOf, designOf, type LayoutKey } from "./designs";
import { LIMITS, MAX_PAGES, MAX_PHOTOS, arrange, captionLimit, coverShots, facesOf, photoMap, usedIds, withLayout, type Book, type BookPhoto, type Face, type Shot } from "./model";
import { SAMPLE_PHOTOS, isSample } from "./sample";

export type BookTrack = { id: string; title: string; artist: string | null; src: string };
type Draft = { book: Book; photos: BookPhoto[]; trackId: string | null };
const DRAFT = "amo-photobook";

/**
 * Trang làm photobook: tải nhiều ảnh một lần thì sách tự xếp, sau đó bấm từng trang để đổi cách xếp, đổi ảnh, viết lời.
 * Sách mới được giữ nháp trong sessionStorage (kể cả qua bước đăng ký) cho tới khi lưu.
 * Ảnh mẫu (`mau:`) chỉ để xem; tải ảnh thật lên là toàn bộ ảnh mẫu biến mất.
 */
export function BookEditor({ initial, initialPhotos = SAMPLE_PHOTOS, tracks, initialTrack = null, bookId, url }: { initial: Book; initialPhotos?: BookPhoto[]; tracks: BookTrack[]; initialTrack?: string | null; bookId?: string; url?: string }) {
  const tr = useTr();
  const router = useRouter();
  const [book, setBook] = useState(initial);
  const [photos, setPhotos] = useState(initialPhotos);
  const [trackId, setTrackId] = useState(initialTrack);
  const [at, setAt] = useState(0);
  const [slot, setSlot] = useState(0);
  const [saved, setSaved] = useState<{ id: string; url: string } | null>(bookId && url ? { id: bookId, url } : null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [adjust, setAdjust] = useState(false);
  const [trying, setTrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [listen, setListen] = useState(false);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const share = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const { design, color } = designOf(book.designId);
  const map = useMemo(() => photoMap(photos), [photos]);
  const used = useMemo(() => usedIds(book), [book]);
  const sampling = photos.some((p) => isSample(p.id));
  // Mặt giấy sửa được: bỏ hai tờ lót và bìa sau
  const faces = useMemo(() => facesOf(book.pages.length).filter((f) => f.t !== "end" && f.t !== "back"), [book.pages.length]);
  const now = Math.min(at, faces.length - 1);
  const face = faces[now];
  const page = face.t === "page" ? book.pages[face.i] : null;

  const touch = () => {
    setDirty(true);
    setError("");
  };
  const set = (patch: Partial<Book>) => {
    setBook((b) => ({ ...b, ...patch }));
    touch();
  };
  const setPage = (i: number, patch: (p: Book["pages"][number]) => Book["pages"][number]) => {
    setBook((b) => ({ ...b, pages: b.pages.map((p, n) => (n === i ? patch(p) : p)) }));
    touch();
  };
  const go = (n: number) => {
    setAt(n);
    setSlot(0);
  };

  /* Nháp: lấy lại sách đang làm dở (vừa đăng nhập xong, lỡ tải lại trang); mẫu thì theo trang vừa chọn */
  useEffect(() => {
    if (bookId) return;
    try {
      const raw = sessionStorage.getItem(DRAFT);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      if (!Array.isArray(d.book?.pages) || !Array.isArray(d.photos)) return;
      setBook({ ...d.book, designId: initial.designId });
      setPhotos(d.photos);
      setTrackId(d.trackId);
      setDirty(true);
    } catch {
      // Trình duyệt chặn sessionStorage hoặc nháp hỏng: bắt đầu từ sách mẫu
    }
  }, [bookId, initial.designId]);
  const keep = () => {
    if (saved) return;
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({ book, photos, trackId } satisfies Draft));
    } catch {
      // Không giữ được nháp thì vẫn làm tiếp
    }
  };
  const keepRef = useRef(keep);
  useEffect(() => {
    keepRef.current = keep;
  });
  useEffect(() => {
    if (!dirty) return;
    const id = setTimeout(() => keepRef.current(), 500);
    return () => clearTimeout(id);
  }, [book, photos, trackId, dirty]);

  const signup = () => {
    keep();
    router.push(`/signup?next=${encodeURIComponent(`/photobook/make/${book.designId}`)}`);
  };

  const addPhotos = async (list: File[]) => {
    const mine = photos.filter((p) => !isSample(p.id));
    const files = list.slice(0, MAX_PHOTOS - mine.length);
    if (!files.length) return setError(tr(`Mỗi cuốn chứa tối đa ${MAX_PHOTOS} ảnh.`, `A book holds up to ${MAX_PHOTOS} photos.`));
    setError("");
    setUpload({ done: 0, total: files.length });
    const got: BookPhoto[] = [];
    let problem = list.length > files.length ? tr(`Mỗi cuốn chứa tối đa ${MAX_PHOTOS} ảnh, các ảnh còn lại chưa được thêm.`, `A book holds up to ${MAX_PHOTOS} photos, the rest were not added.`) : "";
    for (const [i, f] of files.entries()) {
      try {
        const { blob, name } = await prepareImage(f);
        const body = new FormData();
        body.append("file", blob, name);
        const res = await fetch("/api/photobook/photos", { method: "POST", body });
        if (res.status === 401) {
          setUpload(null);
          return signup();
        }
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error ?? uploadErrorText(res.status));
        got.push(json as BookPhoto);
      } catch (e) {
        problem = `${f.name}: ${e instanceof Error ? e.message : uploadErrorText(0)}`;
      }
      setUpload({ done: i + 1, total: files.length });
    }
    setUpload(null);
    if (problem) setError(problem);
    if (!got.length) return;
    setPhotos([...mine, ...got]);
    setBook((b) => {
      const fresh = arrange(got);
      // Lần đầu: thay trọn sách mẫu. Các lần sau: ảnh mới thành trang mới ở cuối.
      if (sampling) return { ...b, cover: [], pages: fresh.slice(0, MAX_PAGES) };
      return { ...b, pages: [...b.pages, ...fresh].slice(0, MAX_PAGES) };
    });
    setDirty(true);
  };

  const removePhoto = (id: string) => {
    const clear = (s: Shot | null) => (s?.id === id ? null : s);
    setPhotos((l) => l.filter((p) => p.id !== id));
    setBook((b) => ({ ...b, cover: b.cover.map(clear), pages: b.pages.map((p) => ({ ...p, s: p.s.map(clear) })) }));
    touch();
  };

  /* Ô ảnh đang chọn trên bìa hoặc trên trang */
  const slots: (Shot | null)[] = face.t === "cover" ? coverShots(book) : (page?.s ?? []);
  const shot = slots[slot] ?? null;
  const setShot = (v: Shot | null) => {
    if (face.t === "cover") {
      // Chốt cả các ô bìa đang tự lấy ảnh, để đổi một ô không làm xê dịch các ô khác
      set({ cover: Array.from({ length: 4 }, (_, i) => (i === slot ? v : i < slots.length ? slots[i] : (book.cover[i] ?? null))) });
    } else if (face.t === "page") setPage(face.i, (p) => ({ ...p, s: p.s.map((x, i) => (i === slot ? v : x)) }));
  };
  const place = (id: string) => {
    if (!slots.length) return;
    setShot({ id });
    // Điền tiếp ô trống kế bên
    const empty = slots.findIndex((x, i) => i !== slot && !x);
    if (empty >= 0) setSlot(empty);
  };

  const movePage = (d: number) => {
    if (face.t !== "page") return;
    const to = face.i + d;
    if (to < 0 || to >= book.pages.length) return;
    const pages = [...book.pages];
    [pages[face.i], pages[to]] = [pages[to], pages[face.i]];
    set({ pages });
    setAt(now + d);
  };
  const addPage = (k: LayoutKey) => {
    const i = face.t === "page" ? face.i + 1 : face.t === "letter" || face.t === "days" ? book.pages.length : 0;
    set({ pages: [...book.pages.slice(0, i), withLayout({ k, s: [], t: "" }, k), ...book.pages.slice(i)] });
    go(i + 2);
  };

  const save = () => {
    if (sampling) {
      setError(tr("Sách đang dùng ảnh mẫu. Thêm ảnh của hai bạn rồi lưu nhé.", "This book still has sample photos. Add your own first."));
      return file.current?.click();
    }
    start(async () => {
      setError("");
      const r = await saveBook({ ...book, id: saved?.id, trackId, photoIds: photos.map((p) => p.id) }).catch(() => ({ error: tr("Không lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again.") }));
      if ("login" in r) return signup();
      if ("error" in r) return setError(r.error);
      setSaved(r);
      setDirty(false);
      try {
        sessionStorage.removeItem(DRAFT);
      } catch {
        // Bị chặn: không có nháp để xóa
      }
      requestAnimationFrame(() => share.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(saved!.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(tr("Trình duyệt chặn sao chép, bạn giữ vào link để chép nhé.", "Copying is blocked, press and hold the link to copy it."));
    }
  };

  const faceName = (f: Face) =>
    f.t === "cover" ? tr("Bìa", "Cover") : f.t === "title" ? tr("Trang tên", "Title") : f.t === "days" ? tr("Đếm ngày", "Days") : f.t === "letter" ? tr("Lá thư", "Letter") : f.t === "page" ? String(f.i + 1) : "";
  const canPick = face.t === "cover" || !!page?.s.length;
  const track = tracks.find((t) => t.id === trackId) ?? null;
  const pill = "whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 hover:ring-stone-900 disabled:opacity-40";
  const card = "space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 sm:p-5";
  const input = (key: "title" | "nameA" | "nameB" | "note", label: string, hint?: string) => (
    <label className="block min-w-0">
      <span className="field-label">{label}</span>
      <input value={book[key]} onChange={(e) => set({ [key]: e.target.value })} maxLength={LIMITS[key]} placeholder={hint} className="field-input" />
    </label>
  );

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-10">
      <input
        ref={file}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = "";
          if (list.length) void addPhotos(list);
        }}
      />
      {trying && <FullScreen onClose={() => setTrying(false)}><BookReader book={book} photos={map} track={track} preview /></FullScreen>}
      {adjust && shot && map[shot.id] && (
        <PhotoAdjuster
          src={photoUrl(map[shot.id].key, "lg")}
          aspect={aspectOf(face, page?.k, slot, design.key)}
          label={tr("Chỉnh khung ảnh", "Adjust the photo")}
          initial={{ focalX: shot.x ?? 50, focalY: shot.y ?? 38, zoom: shot.z ?? 1 }}
          onSave={(f) => {
            setShot({ id: shot.id, x: f.focalX, y: f.focalY, z: f.zoom });
            setAdjust(false);
          }}
          onClose={() => setAdjust(false)}
        />
      )}

      <div ref={top} className="min-w-0 scroll-mt-24 lg:sticky lg:top-24">
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <Link href="/photobook" className="font-semibold text-rose-700">← <T vi="Mẫu photobook" en="Photobook designs" /></Link>
          <span className="truncate text-stone-500"><T vi={`${design.vi}, ${color.vi.toLowerCase()}`} en={`${design.en}, ${color.en.toLowerCase()}`} /></span>
        </div>
        <div className="rounded-2xl px-4 py-5 sm:py-7" style={{ background: color.desk }}>
          <div className="mx-auto flex max-w-[27rem] items-center justify-center gap-2 sm:gap-4">
            <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/90 text-lg shadow-sm disabled:opacity-30" disabled={now === 0} onClick={() => go(now - 1)} aria-label={tr("Trang trước", "Previous page")}>‹</button>
            <div className="w-full max-w-[15rem] overflow-hidden rounded shadow-xl sm:max-w-[21rem]">
              <BookPage book={book} photos={map} face={face} edit={canPick ? { active: slot, onPick: setSlot, label: (n) => tr(`Ô ảnh ${n + 1}`, `Photo spot ${n + 1}`) } : undefined} />
            </div>
            <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/90 text-lg shadow-sm disabled:opacity-30" disabled={now === faces.length - 1} onClick={() => go(now + 1)} aria-label={tr("Trang sau", "Next page")}>›</button>
          </div>
          <div className="mt-5 text-center">
            <button type="button" onClick={() => setTrying(true)} className={pill}><Icon name="book" /> <T vi="Mở thử cả cuốn" en="Open the whole book" /></button>
          </div>
        </div>
        <ul className="mt-3 flex gap-2 overflow-x-auto p-1 pb-2">
          {faces.map((f, n) => (
            <li key={n} className="w-14 shrink-0">
              <button type="button" onClick={() => go(n)} aria-pressed={n === now} aria-label={tr(`Sửa trang: ${faceName(f)}`, `Edit page: ${faceName(f)}`)} className={`block w-full overflow-hidden rounded ring-2 ${n === now ? "ring-rose-600" : "ring-transparent hover:ring-stone-300"}`}>
                <BookPage book={book} photos={map} face={f} thumb />
              </button>
              <span className="mt-1 block truncate text-center text-[11px] text-stone-500">{faceName(f)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-w-0 space-y-5">
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl text-stone-900"><T vi="Ảnh của hai bạn" en="Your photos" /></h1>
            {!sampling && photos.length > 1 && (
              <button
                type="button"
                className={pill}
                onClick={() => {
                  if (!confirm(tr("Xếp lại toàn bộ trang theo thứ tự ảnh? Lời đã viết trên các trang ảnh sẽ mất.", "Lay out every page again in photo order? Captions on photo pages will be lost."))) return;
                  set({ pages: arrange(photos).slice(0, MAX_PAGES) });
                  go(0);
                }}
              >
                <Icon name="shuffle" /> <T vi="Xếp lại" en="Re-arrange" />
              </button>
            )}
          </div>
          {sampling ? (
            <button type="button" disabled={!!upload} onClick={() => file.current?.click()} className="block w-full rounded-xl border-2 border-dashed border-stone-300 px-4 py-7 text-center transition hover:border-rose-400">
              <span className="block text-2xl text-rose-600"><Icon name="image" /></span>
              <span className="mt-2 block font-semibold text-stone-900"><T vi="Chọn nhiều ảnh cùng lúc" en="Pick several photos at once" /></span>
              <span className="mt-1 block text-sm text-stone-600"><T vi="Sách tự xếp trang theo ảnh dọc, ảnh ngang. Sửa lại sau thoải mái." en="The book lays itself out from your portrait and landscape shots. Change anything afterwards." /></span>
            </button>
          ) : (
            <>
              <p className="text-sm text-stone-600">
                {canPick ? <T vi="Bấm một ô ảnh trên trang, rồi bấm ảnh ở dưới để đổi." en="Tap a photo spot on the page, then tap a photo below to swap it in." /> : <T vi="Trang này không có ô ảnh." en="This page has no photo spots." />}
              </p>
              <ul className="grid max-h-72 grid-cols-5 gap-2 overflow-y-auto p-1">
                {photos.map((p) => (
                  <li key={p.id} className="group relative aspect-square">
                    <button type="button" disabled={!canPick} onClick={() => place(p.id)} className={`h-full w-full overflow-hidden rounded-lg ring-2 ${shot?.id === p.id ? "ring-rose-600" : "ring-transparent hover:ring-stone-300"}`} aria-label={tr("Đặt ảnh này vào ô đang chọn", "Put this photo in the selected spot")}>
                      <img src={photoUrl(p.key, "sm")} alt="" loading="lazy" className={`h-full w-full object-cover ${used.has(p.id) ? "" : "opacity-60"}`} />
                    </button>
                    {!used.has(p.id) && <span className="pointer-events-none absolute inset-x-1 bottom-1 truncate rounded bg-white/90 text-center text-[10px] font-semibold text-stone-700"><T vi="Chưa dùng" en="Unused" /></span>}
                    <button type="button" onClick={() => confirm(tr("Xóa ảnh này khỏi sách?", "Remove this photo from the book?")) && removePhoto(p.id)} className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-white text-xs text-stone-700 shadow ring-1 ring-stone-200" aria-label={tr("Xóa ảnh", "Remove photo")}>✕</button>
                  </li>
                ))}
              </ul>
              <button type="button" disabled={!!upload || photos.length >= MAX_PHOTOS} onClick={() => file.current?.click()} className={pill}>＋ <T vi="Thêm ảnh" en="Add photos" /></button>
              <span className="ml-3 text-sm text-stone-500">{photos.length}/{MAX_PHOTOS}</span>
            </>
          )}
          {upload && (
            <div role="status">
              <p className="text-sm text-stone-600"><T vi={`Đang tải ${upload.done}/${upload.total} ảnh…`} en={`Uploading ${upload.done}/${upload.total}…`} /></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200"><div className="h-full bg-rose-600 transition-[width]" style={{ width: `${(upload.done / upload.total) * 100}%` }} /></div>
            </div>
          )}
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-stone-900">
              {face.t === "page" ? <T vi={`Trang ${face.i + 1}`} en={`Page ${face.i + 1}`} /> : faceName(face)}
            </h2>
            {face.t === "page" && (
              <div className="flex gap-1.5">
                <IconButton label={tr("Đưa trang lên trước", "Move page earlier")} disabled={face.i === 0} onClick={() => movePage(-1)}>←</IconButton>
                <IconButton label={tr("Đưa trang ra sau", "Move page later")} disabled={face.i === book.pages.length - 1} onClick={() => movePage(1)}>→</IconButton>
                <IconButton
                  label={tr("Xóa trang", "Delete page")}
                  onClick={() => {
                    if (!confirm(tr("Xóa trang này? Ảnh vẫn còn trong khay.", "Delete this page? Its photos stay in the tray."))) return;
                    set({ pages: book.pages.filter((_, i) => i !== face.i) });
                    go(Math.max(0, now - 1));
                  }}
                >
                  <Icon name="trash" />
                </IconButton>
              </div>
            )}
          </div>

          {canPick && shot && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={pill} onClick={() => setAdjust(true)}><Icon name="edit" /> <T vi="Chỉnh khung ảnh" en="Adjust photo" /></button>
              {face.t === "page" && <button type="button" className={pill} onClick={() => setShot(null)}><T vi="Bỏ ảnh khỏi ô" en="Clear spot" /></button>}
            </div>
          )}

          {page && face.t === "page" && (
            <>
              <div>
                <span className="field-label"><T vi="Cách xếp" en="Layout" /></span>
                <div className="grid grid-cols-5 gap-2 sm:grid-cols-9 lg:grid-cols-5">
                  {LAYOUT_KEYS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={page.k === k}
                      aria-label={tr(LAYOUTS[k].vi, LAYOUTS[k].en)}
                      title={tr(LAYOUTS[k].vi, LAYOUTS[k].en)}
                      onClick={() => {
                        setPage(face.i, (p) => withLayout(p, k));
                        setSlot(0);
                      }}
                      className={`rounded-lg p-1 ring-2 ${page.k === k ? "ring-rose-600" : "ring-stone-200 hover:ring-stone-400"}`}
                    >
                      <LayoutIcon k={k} />
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="field-label">{page.k === "words" ? <T vi="Lời trên trang" en="Words" /> : <T vi="Lời cạnh ảnh" en="Caption" />}</span>
                <textarea value={page.t} rows={page.k === "words" ? 6 : 2} maxLength={captionLimit(page.k)} onChange={(e) => setPage(face.i, (p) => ({ ...p, t: e.target.value }))} placeholder={tr("Hôm đó mình đã…", "That day we…")} className="field-input" />
              </label>
            </>
          )}
          {(face.t === "cover" || face.t === "title") && (
            <>
              {input("title", tr("Tên cuốn sách", "Book title"))}
              <div className="grid grid-cols-2 gap-3">
                {input("nameA", tr("Tên bạn", "Your name"))}
                {input("nameB", tr("Tên người ấy", "Their name"))}
              </div>
              {face.t === "title" && input("note", tr("Lời đề tặng", "Dedication"))}
            </>
          )}
          {(face.t === "cover" || face.t === "title" || face.t === "days") && (
            <label className="block">
              <span className="field-label"><T vi="Ngày bắt đầu yêu nhau" en="Together since" /></span>
              <input type="date" value={book.since} onChange={(e) => set({ since: e.target.value })} className="field-input" />
              <span className="mt-1 block text-sm text-stone-500"><T vi="Để trống thì sách không ghi ngày." en="Leave empty to print no date." /></span>
            </label>
          )}
          {face.t === "letter" && (
            <label className="block">
              <span className="field-label"><T vi="Lá thư cuối sách" en="Closing letter" /></span>
              <textarea value={book.letter} rows={8} maxLength={LIMITS.letter} onChange={(e) => set({ letter: e.target.value })} className="field-input" />
              <span className="mt-1 block text-right text-xs text-stone-500">{book.letter.length}/{LIMITS.letter}</span>
            </label>
          )}
          {book.pages.length < MAX_PAGES && (
            <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
              <button type="button" className={pill} onClick={() => addPage("one")}>＋ <T vi="Trang ảnh" en="Photo page" /></button>
              <button type="button" className={pill} onClick={() => addPage("words")}>＋ <T vi="Trang chữ" en="Text page" /></button>
            </div>
          )}
        </section>

        <section className={card}>
          <h2 className="font-semibold text-stone-900"><T vi="Kiểu sách" en="Design" /></h2>
          <div className="flex flex-wrap gap-2">
            {design.colors.map((x) => (
              <button key={x.key} type="button" aria-pressed={x === color} onClick={() => set({ designId: idOf(design, x) })} className={`flex items-center gap-2 whitespace-nowrap rounded-full py-1.5 pl-1.5 pr-3.5 text-sm ring-1 ${x === color ? "font-semibold ring-2 ring-stone-900" : "ring-stone-300 hover:ring-stone-500"}`}>
                <span className="h-6 w-6 rounded-full ring-1 ring-black/10" style={{ background: `linear-gradient(135deg, ${x.cover} 60%, ${x.on} 60%)` }} /> <T vi={x.vi} en={x.en} />
              </button>
            ))}
          </div>
          <ul className="grid grid-cols-4 gap-3">
            {DESIGNS.map((d) => (
              <li key={d.key} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={d === design}
                  onClick={() => {
                    set({ designId: idOf(d) });
                    if (face.t === "cover") setSlot(0);
                  }}
                  className={`block w-full overflow-hidden rounded ring-2 ${d === design ? "ring-rose-600" : "ring-transparent hover:ring-stone-300"}`}
                >
                  <BookCover book={{ ...book, designId: d === design ? book.designId : idOf(d) }} photos={map} />
                </button>
                <span className="mt-1 block truncate text-center text-xs text-stone-600"><T vi={d.vi} en={d.en} /></span>
              </li>
            ))}
          </ul>
          {coverSlots(design) > 1 && <p className="text-sm text-stone-500"><T vi="Bìa kiểu này dùng bốn ảnh, bấm từng ô trên bìa để đổi." en="This cover takes four photos, tap each spot to change it." /></p>}
        </section>

        {tracks.length > 0 && (
          <section className={card}>
            <h2 className="font-semibold text-stone-900"><T vi="Nhạc nền" en="Music" /></h2>
            <div className="flex gap-2">
              <select
                value={trackId ?? ""}
                aria-label={tr("Nhạc nền", "Music")}
                onChange={(e) => {
                  setTrackId(e.target.value || null);
                  setListen(false);
                  touch();
                }}
                className="field-input min-w-0 flex-1"
              >
                <option value="">{tr("Không có nhạc", "No music")}</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>{t.artist ? `${t.title} · ${t.artist}` : t.title}</option>
                ))}
              </select>
              {track && <button type="button" className={pill} aria-pressed={listen} onClick={() => setListen((v) => !v)}>{listen ? <T vi="Dừng" en="Stop" /> : <T vi="Nghe thử" en="Listen" />}</button>}
            </div>
            {listen && track && <audio src={track.src} autoPlay onEnded={() => setListen(false)} />}
            <p className="text-sm text-stone-500"><T vi="Nhạc bật khi người ấy chạm mở sách." en="Music starts when they tap to open the book." /></p>
          </section>
        )}

        {saved && !dirty && (
          <section ref={share} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-emerald-200" role="status">
            <p className="font-semibold text-stone-900"><T vi="Photobook đã sẵn sàng để gửi" en="Your photobook is ready to send" /></p>
            <p className="text-sm text-stone-600"><T vi="Ai có link này đều xem được ảnh, nên chỉ gửi cho người bạn muốn." en="Anyone with this link can see the photos, so only send it to people you trust." /></p>
            <code className="block break-all rounded-lg bg-stone-100 px-3 py-2 text-sm">{saved.url}</code>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={copy} className="btn-primary whitespace-nowrap">{copied ? <T vi="Đã chép" en="Copied" /> : <T vi="Sao chép link" en="Copy link" />}</button>
              <button type="button" onClick={() => navigator.share?.({ title: book.title, url: saved.url }).catch(() => {})} className={`${pill} [@media(hover:hover)]:hidden`}><Icon name="share" /> <T vi="Chia sẻ" en="Share" /></button>
              <a href={new URL(saved.url).pathname} target="_blank" rel="noreferrer" className={`${pill} inline-flex items-center gap-1`}><Icon name="eye" /> <T vi="Xem như người nhận" en="View as recipient" /></a>
            </div>
            <Link href="/dashboard/photobook" className="block text-sm font-semibold text-rose-700"><T vi="Photobook của tôi" en="My photobooks" /> →</Link>
          </section>
        )}

        <div className="above-tabbar sticky bottom-0 z-30 -mx-4 border-t border-stone-200 bg-[#faf7f3]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-5 sm:px-5 lg:mx-0 lg:rounded-2xl lg:border">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          <button type="button" onClick={save} disabled={pending || !!upload || (!!saved && !dirty)} className="btn-primary w-full">
            {pending ? <T vi="Đang lưu…" en="Saving…" /> : sampling ? <T vi="Thêm ảnh của hai bạn" en="Add your photos" /> : saved ? dirty ? <T vi="Lưu thay đổi" en="Save changes" /> : <T vi="Đã lưu" en="Saved" /> : <T vi="Lưu và lấy link gửi" en="Save and get the link" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tỉ lệ ô ảnh đang chỉnh, gần đúng phần ảnh nhìn thấy (khung polaroid, phim ăn bớt mép) */
function aspectOf(face: Face, k: LayoutKey | undefined, slot: number, design: string) {
  if (face.t === "cover") return design === "booth" ? 1.35 : design === "magazine" ? 5 / 7 : design === "news" ? 86 / 58 : design === "film" ? 88 / 54 : design === "heart" ? 76 / 68 : 0.85;
  const box = k && LAYOUTS[k].boxes[slot];
  return box ? box[2] / box[3] : 1;
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-full text-stone-700 ring-1 ring-stone-300 hover:ring-stone-900 disabled:opacity-30">
      {children}
    </button>
  );
}

const LayoutIcon = ({ k }: { k: LayoutKey }) => (
  <svg viewBox="0 0 100 140" className="block w-full rounded bg-stone-50" aria-hidden>
    {LAYOUTS[k].boxes.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} fill="#a8a29e" stroke="#fafaf9" strokeWidth="3" />)}
    {k === "words" && [34, 50, 66, 82, 98].map((y, i) => <rect key={y} x="20" y={y} width={i === 4 ? 36 : 60} height="5" rx="2" fill="#a8a29e" />)}
  </svg>
);

/** Xem cả cuốn toàn màn hình. Đặt ở body để không bị khung trang (transform, sticky) cắt. */
function FullScreen({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return createPortal(
    <dialog ref={box} onClose={onClose} className="fixed inset-0 z-[80] m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-white p-0">
      {children}
      <button type="button" onClick={onClose} className="fixed right-3 top-[max(0.5rem,env(safe-area-inset-top))] z-[90] grid h-10 w-10 place-items-center rounded-full bg-white/90 text-stone-900 shadow-md ring-1 ring-black/10">
        ✕<span className="sr-only"><T vi="Đóng" en="Close" /></span>
      </button>
    </dialog>,
    document.body,
  );
}
