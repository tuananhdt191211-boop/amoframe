"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { saveLetter } from "@/app/actions/letter-cards";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { stopPreview } from "@/components/music/preview";
import { useTr } from "@/components/useSiteLang";
import { ShareLetter } from "@/app/dashboard/cards/ShareLetter";
import { moneyIn } from "@/lib/site-lang";
import type { PlayerTrack } from "@/lib/tracks";
import { LIMITS, cardName, getCardTemplate, templatesOf, themeOf, type LetterText } from "./catalog";
import { LetterCard } from "./LetterCard";
import { LetterReveal } from "./LetterReveal";
import type { Letter } from "./letters/types";
import { tuneFor, tuneSrc, type MusicChoice } from "./music";
import { TunePicker } from "./TunePicker";

const DRAFT = "amo-thu-tay";
const STRIP = 12;
type Draft = { templateId: string; text: LetterText; music?: MusicChoice; track?: PlayerTrack | null };

/**
 * Trang viết thư: xem trước đổi theo từng chữ, đổi lời thư mẫu, đổi mẫu mà không mất chữ, chọn nhạc nền.
 * Lưu lần đầu thì sang trang trả tiền để lấy link gửi (url null = chưa trả); thư đã trả thì sửa thoải mái.
 * Chưa đăng nhập vẫn viết được; bấm lưu thì bản nháp nằm trong sessionStorage và khôi phục sau khi đăng ký / đăng nhập.
 */
export function LetterEditor({ templateId, initial, letters, price, cardId, url = null, music: firstMusic = null, track: firstTrack = null }: { templateId: string; initial: LetterText; letters: Letter[]; /** giá mở link một lá thư, 0 = miễn phí */ price: number; cardId?: string; url?: string | null; music?: MusicChoice; track?: PlayerTrack | null }) {
  const tr = useTr();
  const router = useRouter();
  const [tplId, setTplId] = useState(templateId);
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState<{ id: string; url: string | null } | null>(cardId ? { id: cardId, url } : null);
  const [music, setMusic] = useState<MusicChoice>(firstMusic);
  const [track, setTrack] = useState(firstTrack);

  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(false);
  const [trying, setTrying] = useState(false);
  const [strip, setStrip] = useState(STRIP);
  const [pending, start] = useTransition();
  const share = useRef<HTMLDivElement>(null);
  const template = getCardTemplate(tplId)!;
  const theme = themeOf(template.theme);

  // Vừa đăng nhập xong: lấy lại lá thư đang viết dở
  useEffect(() => {
    if (cardId) return;
    try {
      const raw = sessionStorage.getItem(DRAFT);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      const t = getCardTemplate(d.templateId);
      if (t?.id !== templateId) return;
      sessionStorage.removeItem(DRAFT);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage chỉ có ở trình duyệt, đọc một lần sau khi mount
      setText(d.text);
      setMusic(d.music ?? null);
      setTrack(d.track ?? null);
      setDirty(true);
    } catch {
      // Trình duyệt chặn sessionStorage: bỏ qua, người dùng bắt đầu từ lời mẫu
    }
  }, [cardId, templateId]);

  const set = (patch: Partial<LetterText>) => {
    setText((t) => ({ ...t, ...patch }));
    setDirty(true);
    setError("");
  };
  const edited = (Object.keys(initial) as (keyof LetterText)[]).some((k) => text[k] !== initial[k]) && !letters.some((l) => l.body === text.body);

  const applyLetter = (l: Letter) => {
    if (edited && !confirm(tr("Thay lời bạn đang viết bằng lời mẫu này?", "Replace what you wrote with this letter?"))) return;
    set({ toName: l.to, title: l.title, body: l.body, closing: l.bye, fromName: l.from });
    setPicker(false);
  };

  const save = () =>
    start(async () => {
      setError("");
      const r = await saveLetter({ id: saved?.id, templateId: tplId, music, ...text }).catch(() => ({ error: tr("Không lưu được, kiểm tra mạng rồi thử lại.", "Could not save. Check your connection and try again.") }));
      if ("login" in r) {
        try {
          sessionStorage.setItem(DRAFT, JSON.stringify({ templateId: tplId, text, music, track } satisfies Draft));
        } catch {
          // Không lưu được nháp thì vẫn cho đăng nhập
        }
        router.push(`/signup?next=${encodeURIComponent(`/cards/write/${tplId}`)}`);
        return;
      }
      if ("error" in r) return setError(r.error);
      setSaved(r);
      setDirty(false);
      if (!r.url) return router.push(`/dashboard/cards/${r.id}/pay`);
      requestAnimationFrame(() => share.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });

  const tune = tuneFor(music, template);
  const musicSrc = music?.startsWith("k:") && track ? track.src : tune && tuneSrc(tune);

  const all = templatesOf(template.theme);
  // Mẫu đang dùng luôn đứng đầu dải để thấy mình đang ở đâu
  const others = [getCardTemplate(templateId)!, ...all.filter((t) => t.id !== templateId)];

  const field = (key: "toName" | "title" | "closing" | "fromName", label: string) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <input value={text[key]} onChange={(e) => set({ [key]: e.target.value })} maxLength={LIMITS[key]} className="field-input" />
    </label>
  );

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      {trying && <IntroPreview onClose={() => setTrying(false)}><LetterReveal template={template} text={text} music={musicSrc} preview /></IntroPreview>}
      <div className="min-w-0 lg:sticky lg:top-24">
        <p className="mb-3 text-sm text-stone-500">
          <Link href={`/cards/${template.theme}`} className="font-semibold text-rose-700">
            <Icon name="arrowLeft" /> <T vi={theme.vi} en={theme.en} />
          </Link>{" "}
          · <T vi={cardName(template)} en={cardName(template, "en")} />
        </p>
        <div className="mx-auto max-w-[27rem] overflow-hidden rounded-2xl shadow-xl">
          <LetterCard template={template} text={text} />
        </div>
        <div className="mt-4 text-center">
          <button type="button" onClick={() => (stopPreview(), setTrying(true))} className="whitespace-nowrap rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 shadow-sm ring-1 ring-stone-300 hover:ring-stone-900">
            <Icon name="eye" /> <T vi="Xem thử intro" en="Preview the intro" />
          </button>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-xl text-stone-900"><T vi="Viết thư" en="Write your letter" /></h1>
            <button type="button" onClick={() => setPicker((v) => !v)} aria-expanded={picker} className="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 hover:ring-stone-900">
              <Icon name="shuffle" /> <T vi="Đổi lời thư" en="Other letters" />
            </button>
          </div>
          {picker && (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto rounded-xl bg-stone-50 p-2 ring-1 ring-stone-200">
              {letters.map((l) => (
                <li key={l.title}>
                  <button type="button" onClick={() => applyLetter(l)} className="block w-full rounded-lg bg-white px-3 py-2.5 text-left ring-1 ring-stone-100 transition hover:ring-rose-300">
                    <span className="flex justify-between gap-3 text-sm font-semibold text-stone-900">
                      {l.title} <span className="shrink-0 text-xs font-normal text-stone-500">{l.who}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-stone-600">{l.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {field("toName", tr("Gửi ai", "To"))}
          {field("title", tr("Tiêu đề", "Title"))}
          <label className="block">
            <span className="field-label"><T vi="Nội dung thư" en="Letter" /></span>
            <textarea value={text.body} onChange={(e) => set({ body: e.target.value })} maxLength={LIMITS.body} rows={9} className="field-input" />
            <span className="mt-1 block text-right text-xs text-stone-500">{text.body.length}/{LIMITS.body}</span>
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field("closing", tr("Lời kết", "Closing"))}
            {field("fromName", tr("Ký tên", "Signed"))}
          </div>
        </section>

        <TunePicker
          template={template}
          value={music}
          track={track}
          onChange={(v, t) => {
            setMusic(v);
            setTrack(t);
            setDirty(true);
          }}
        />

        {saved?.url && !dirty ? (
          <section ref={share} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-emerald-200" role="status">
            <p className="font-semibold text-stone-900"><T vi="Thư đã sẵn sàng để gửi" en="Your letter is ready to send" /></p>
            <p className="text-sm text-stone-600"><T vi="Ai có link này đều đọc được thư, nên chỉ gửi cho người nhận." en="Anyone with this link can read the letter, so only send it to the recipient." /></p>
            <ShareLetter url={saved.url} />
            <Link href="/dashboard/cards" className="block text-sm font-semibold text-rose-700"><T vi="Thư tay của tôi" en="My letters" /> <Icon name="arrowRight" /></Link>
          </section>
        ) : null}

        <section>
          <h2 className="mb-3 font-semibold text-stone-900"><T vi="Đổi mẫu, giữ nguyên chữ" en="Change the design, keep your words" /></h2>
          <ul className="flex gap-3 overflow-x-auto p-1 pb-3">
            {others.slice(0, strip).map((t) => (
              <li key={t.id} className="w-28 shrink-0">
                <button
                  type="button"
                  aria-label={tr(cardName(t), cardName(t, "en"))}
                  aria-pressed={t.id === tplId}
                  onClick={() => {
                    setTplId(t.id);
                    setDirty(true);
                  }}
                  className={`block w-full overflow-hidden rounded-lg text-left ring-2 transition ${t.id === tplId ? "ring-rose-600" : "ring-transparent hover:ring-stone-300"}`}
                >
                  <LetterCard template={t} text={text} thumb />
                </button>
              </li>
            ))}
            {strip < others.length && (
              <li className="flex w-24 shrink-0 items-center justify-center">
                <button type="button" onClick={() => setStrip((n) => n + STRIP)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-stone-300"><T vi="Thêm" en="More" /></button>
              </li>
            )}
          </ul>
        </section>

        <div className="above-tabbar sticky bottom-0 z-30 -mx-4 border-t border-stone-200 bg-[#faf7f3]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          <button type="button" onClick={save} disabled={pending || (!!saved?.url && !dirty)} className="btn-primary w-full">
            {pending ? <T vi="Đang lưu…" en="Saving…" /> : saved?.url ? dirty ? <T vi="Lưu thay đổi" en="Save changes" /> : <T vi="Đã lưu" en="Saved" /> : price ? <T vi={`Lưu và lấy link gửi · ${moneyIn("vi", price)}`} en={`Save and get the link · ${moneyIn("en", price)}`} /> : <T vi="Lưu và lấy link gửi" en="Save and get the link" />}
          </button>
          {!saved?.url && price > 0 && <p className="mt-1.5 text-center text-xs text-stone-500"><T vi="Viết và xem thử miễn phí. Trả một lần cho mỗi lá, sửa lại không mất thêm." en="Writing and previewing are free. Pay once per letter, later edits are free." /></p>}
        </div>
      </div>
    </div>
  );
}

/** Xem thử toàn màn hình đúng như người nhận mở. Đặt ở body để không bị khung trang (transform, sticky) cắt. */
function IntroPreview({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Không gọi close() khi gỡ: sự kiện close sẽ tắt luôn màn xem thử (React gắn effect hai lần ở dev)
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return createPortal(
    <dialog ref={box} onClose={onClose} className="fixed inset-0 z-[80] m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-white p-0">
      {children}
      <button type="button" onClick={onClose} className="fixed right-3 top-[max(0.5rem,env(safe-area-inset-top))] z-[90] grid h-10 w-10 place-items-center rounded-full bg-white/90 text-stone-900 shadow-md ring-1 ring-black/10">
        <Icon name="close" /><span className="sr-only"><T vi="Đóng" en="Close" /></span>
      </button>
    </dialog>,
    document.body,
  );
}
