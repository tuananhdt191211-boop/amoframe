"use client";

import { useActionState, useState, useTransition } from "react";
import { createFilm, deleteFilm, deleteFilmVersion, finishFilmVersion, purgeFilmVersion, renameFilm, reopenFilm, resetFilmLink, startFilmVersion } from "@/app/actions/films";
import { VideoUpload } from "@/app/dashboard/studio/[albumId]/VideoUpload";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { FILM_LIMITS, notesSrt, notesText, type ExportNote } from "@/lib/film-rules";
import { CopyButton } from "@/templates/CopyButton";

export function NewFilmForm() {
  const tr = useTr();
  const [state, action, pending] = useActionState(createFilm, {});
  return (
    <form action={action} className="card !p-4 sm:!p-5">
      <label className="block">
        <span className="field-label">{tr("Tên phim", "Film title")}</span>
        <span className="flex flex-col gap-2 sm:flex-row">
          <input name="title" required maxLength={FILM_LIMITS.title} placeholder={tr("VD: Phóng sự cưới Minh & Lan", "E.g. Minh & Lan's wedding film")} className="field-input text-base" />
          <button disabled={pending} className="btn-primary shrink-0">
            {pending ? tr("Đang tạo…", "Creating…") : tr("Tạo phim", "Create film")}
          </button>
        </span>
      </label>
      {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

/** Tải bản dựng lên; bản thứ hai trở đi thay bản cũ ngay trên link khách đang giữ */
export function CutUpload({ filmId, next }: { filmId: string; next: number }) {
  const tr = useTr();
  return (
    <VideoUpload
      disabled={false}
      target={{
        intro:
          next === 1
            ? tr("MP4 / MOV / WebM, tối đa 1GB, tính vào dung lượng Studio. Bản để duyệt nên xuất 1080p H.264 cho nhẹ, điện thoại nào cũng xem được.", "MP4 / MOV / WebM, up to 1GB, counted in your Studio's storage. For review, export a light 1080p H.264 file that plays on any phone.")
            : tr(`Đăng bản ${next}: khách mở lại link cũ là thấy bản mới, kèm danh sách chỗ bạn đã sửa.`, `Upload cut ${next}: the same link shows the new cut, with the list of what you fixed.`),
        label: tr("Lời nhắn cho khách (không bắt buộc)", "Message to the client (optional)"),
        placeholder: next === 1 ? tr("VD: Bản thô, màu và tiếng chưa chỉnh", "E.g. Rough cut, color and sound not final") : tr("VD: Đã đổi nhạc và bỏ cảnh 1:15", "E.g. New music, removed the shot at 1:15"),
        doneText: tr("Đã đăng bản mới. Gửi link cho khách nhé.", "The cut is up. Send the link to your client."),
        start: ({ text, ...info }) => startFilmVersion({ ...info, filmId, message: text }),
        posterUrl: (id) => `/api/studio/films/${id}/poster`,
        finish: finishFilmVersion,
        discard: deleteFilmVersion,
      }}
    />
  );
}

/** Mang góp ý sang phần mềm dựng: chép danh sách, hoặc file .srt nằm đúng chỗ trên timeline */
export function ExportNotes({ notes, fileName }: { notes: ExportNote[]; fileName: string }) {
  const tr = useTr();
  const lang = tr("vi", "en") as "vi" | "en";
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
      <h2 className="font-bold">{tr("Mang góp ý sang phần mềm dựng", "Take the notes into your editor")}</h2>
      <p className="mt-1 text-sm text-stone-600">
        {tr("Nhập file .srt như phụ đề vào Premiere, CapCut, DaVinci hay Final Cut: từng góp ý nằm đúng chỗ trên timeline. Sửa xong thì xóa rãnh phụ đề.", "Import the .srt as captions in Premiere, CapCut, DaVinci or Final Cut: each note sits at its moment on the timeline. Delete the caption track when done.")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([notesSrt(notes, lang)], { type: "application/x-subrip;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
          }}
          className="btn-secondary !px-4 !py-2 text-sm"
        >
          <Icon name="download" /> {tr("Tải file .srt", "Download .srt")}
        </button>
        <CopyButton text={notesText(notes, lang)} label={tr("Chép danh sách", "Copy list")} copiedLabel={tr("Đã chép", "Copied")} className="!mt-0 !rounded-lg !border-stone-300 !py-2 !text-sm font-semibold text-stone-700" />
      </div>
    </div>
  );
}

export function ReopenButton({ filmId }: { filmId: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => reopenFilm(filmId))} className="font-semibold underline disabled:opacity-50">
      {tr("Mở lại góp ý", "Reopen for notes")}
    </button>
  );
}

export function CutButtons({ id, number, canPurge }: { id: string; number: number; canPurge: boolean }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const cls = "py-1.5 text-sm font-semibold text-stone-600 disabled:opacity-50";
  return (
    <span className="flex flex-wrap gap-x-4">
      {canPurge && (
        <button type="button" disabled={pending} onClick={() => confirm(tr(`Xóa file video bản ${number}? Góp ý vẫn được giữ.`, `Delete the video file of cut ${number}? Its notes are kept.`)) && start(() => purgeFilmVersion(id))} className={`${cls} hover:text-stone-900`}>
          {tr("Xóa file, giữ góp ý", "Delete file, keep notes")}
        </button>
      )}
      <button type="button" disabled={pending} onClick={() => confirm(tr(`Xóa hẳn bản ${number} và mọi góp ý của bản này?`, `Delete cut ${number} and all its notes?`)) && start(() => deleteFilmVersion(id))} className={`${cls} hover:text-red-600`}>
        {tr("Xóa bản này", "Delete cut")}
      </button>
    </span>
  );
}

/** Đổi tên, đổi link, xóa phim */
export function FilmSettings({ filmId, title }: { filmId: string; title: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <details className="rounded-2xl bg-white ring-1 ring-stone-200">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{tr("Đổi tên, đổi link, xóa phim", "Rename, change link, delete")}</summary>
      <div className="space-y-4 border-t border-stone-100 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = String(new FormData(e.currentTarget).get("title") ?? "");
            start(async () => {
              const r = await renameFilm(filmId, v);
              setMsg(r.ok ? { ok: true, text: tr("Đã lưu", "Saved") } : { ok: false, text: r.error });
            });
          }}
          className="flex gap-2"
        >
          <input name="title" defaultValue={title} required maxLength={FILM_LIMITS.title} aria-label={tr("Tên phim", "Film title")} className="field-input text-base" />
          <button disabled={pending} className="btn-secondary shrink-0 !px-4">
            {tr("Lưu", "Save")}
          </button>
        </form>
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          <button type="button" disabled={pending} onClick={() => confirm(tr("Tạo link mới? Link cũ sẽ ngừng chạy ngay.", "Create a new link? The old one stops working right away.")) && start(() => resetFilmLink(filmId))} className="py-1.5 text-stone-700">
            {tr("Đổi link khách", "Change client link")}
          </button>
          <button type="button" disabled={pending} onClick={() => confirm(tr("Xóa phim này cùng mọi bản dựng và góp ý? Không khôi phục được.", "Delete this film with all cuts and notes? This cannot be undone.")) && start(() => deleteFilm(filmId))} className="py-1.5 text-red-600">
            {tr("Xóa phim", "Delete film")}
          </button>
        </div>
      </div>
    </details>
  );
}
