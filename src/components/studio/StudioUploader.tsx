"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { DriveImport, type DriveSource } from "./DriveImport";
import type { PickerConfig } from "./drive-picker";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { STUDIO_LIMITS, formatBytes } from "@/lib/studio-tags";
import { forgetPending, pendingFromLastTime } from "./upload-resume";
import { filesFromDrop, findSameFiles, isPhotoFile, typed, type AlbumFile } from "./upload-pick";
import { cancelWaiting, enqueueUploads, getUploads, getUploadsServer, onAlbumUploaded, retryFailed, subscribeUploads, type UploadSource, type UploadTask } from "./upload-queue";
import { taskLabel, taskTone } from "./upload-labels";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const THUMBS = 6;
const noop = () => () => {};
const MAX_MB = STUDIO_LIMITS.MAX_FILE_BYTES / 1024 / 1024;

/** Ảnh đã chọn, chờ bấm tải lên; same = file nào trùng ảnh đang có trong album (chỉ số trong files → id ảnh) */
type Picked = { files: File[]; rejected: string[]; same: Map<number, string> };
type SameMode = "skip" | "replace" | "add";

export type DriveOptions = { link: boolean; picker: PickerConfig | null };

/**
 * Chọn hoặc kéo thả ảnh (cả thư mục), xem lại rồi mới tải. Ảnh trùng với ảnh đang có: bỏ qua, thay bản đã chỉnh, hoặc tải thêm.
 * Mỗi file một request (route handler, không qua server action vì giới hạn 1MB).
 * Ảnh ≤ 4MB gửi một request như cũ; ảnh lớn hơn (tới 100MB) đẩy thẳng lên kho file rồi máy chủ xử lý
 * (start → PUT ký sẵn / từng khúc → finish, xem src/lib/studio-photo-upload.ts), có phần trăm tiến độ.
 * Họa sĩ (ARTIST) điền thêm thông số tranh; nhiếp ảnh gia để server tự đọc EXIF.
 */
export function StudioUploader({
  albumId,
  albumTitle = "",
  role,
  drive,
  have,
  room,
}: {
  albumId: string;
  /** Tên album, hiện trong ô tiến độ nổi và thông báo tải xong */
  albumTitle?: string;
  role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT";
  /** Nhập từ Google Drive (admin bật ở /admin/settings?tab=tich-hop#google-drive) */
  drive?: DriveOptions;
  /** Ảnh đang có trong album, để nhận ra ảnh chọn trùng */
  have: AlbumFile[];
  /** Dung lượng Studio còn trống (byte) */
  room: number;
}) {
  const router = useRouter();
  const tr = useTr();
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [sameMode, setSameMode] = useState<SameMode>("skip");
  const [keepBefore, setKeepBefore] = useState(false);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const jobs = useSyncExternalStore(subscribeUploads, getUploads, getUploadsServer).filter((t) => t.albumId === albumId);
  const uploading = jobs.some((t) => t.status === "wait" || t.status === "up");
  // Ảnh vừa lên xong: làm mới danh sách ảnh của trang album (gộp dồn, tối đa 1 lần mỗi 3 giây).
  // Chỉ làm mới khi có mạng: router.refresh() lúc mất mạng khiến Next tải lại cả trang (mất hàng chờ đang tải),
  // nên mất mạng thì đợi có mạng lại mới làm mới.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let waitOnline = false;
    const refresh = () => {
      timer = null;
      if (navigator.onLine) router.refresh();
      else waitOnline = true;
    };
    const onOnline = () => {
      if (!waitOnline) return;
      waitOnline = false;
      timer ??= setTimeout(refresh, 3000);
    };
    const off = onAlbumUploaded(albumId, () => {
      timer ??= setTimeout(refresh, 3000);
    });
    window.addEventListener("online", onOnline);
    return () => {
      off();
      window.removeEventListener("online", onOnline);
      if (timer) clearTimeout(timer);
    };
  }, [albumId, router]);
  const isArtist = role === "ARTIST";
  // Lượt tải còn dở từ lần trước (tải lại trang, mất mạng): đọc localStorage, chuỗi JSON để snapshot ổn định
  const [, setForgot] = useState(0);
  const pendingRaw = useSyncExternalStore(
    noop,
    () => JSON.stringify(pendingFromLastTime(albumId)),
    () => "null",
  );
  const pending = uploading ? null : (JSON.parse(pendingRaw) as ReturnType<typeof pendingFromLastTime>);

  // Thả trượt ra ngoài khung thì trình duyệt mở ảnh đó thay cho trang (mất cả hàng đợi đang tải): chặn lại
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  /** Nhận ảnh vừa chọn / thả, cộng vào phần đã chọn trước đó, tìm ảnh trùng trong album */
  async function choose(chosen: File[]) {
    if (!chosen.length) return;
    const list = chosen.map(typed);
    setReading(true);
    const good = list.filter(isPhotoFile);
    const key = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
    const old = picked?.files ?? [];
    const known = new Set(old.map(key));
    const files = [...old, ...good.filter((f) => !known.has(key(f)))];
    const same = await findSameFiles(files, have);
    setPicked({ files, rejected: [...(picked?.rejected ?? []), ...list.filter((f) => !isPhotoFile(f)).map((f) => f.name)], same });
    setReading(false);
    if (input.current) input.current.value = "";
  }

  async function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    await choose(await filesFromDrop(e.dataTransfer));
  }

  const sources: UploadSource[] = (picked?.files ?? []).flatMap((file, i) => {
    const id = picked!.same.get(i);
    if (!id || sameMode === "add") return [{ file }];
    return sameMode === "replace" ? [{ file, replaceId: id }] : [];
  });
  const bytes = sources.reduce((n, x) => n + ("file" in x ? x.file.size : 0), 0);

  /** Xếp ảnh vào hàng đợi chạy ngầm (upload-queue): thợ đi sang trang khác trong web, ảnh vẫn tiếp tục lên */
  function send(list: UploadSource[]) {
    if (!list.length || !form.current) return;
    const fields = new FormData(form.current);
    const str = (k: string) => String(fields.get(k) ?? "").trim();
    enqueueUploads(
      albumId,
      albumTitle,
      list,
      {
        keepOriginal: fields.get("keepOriginal") === "on",
        showOnFeed: fields.get("showOnFeed") === "on",
        caption: str("caption"),
        artwork: { medium: str("medium"), dimensions: str("dimensions"), year: str("year"), status: str("status") },
        keepBefore,
      },
      {
        failed: tr("Tải lên thất bại", "Upload failed"),
        tooBig: tr("Ảnh quá lớn: máy chủ hiện chỉ nhận tối đa ~4,5MB mỗi ảnh", "Photo too large: the server accepts up to ~4.5MB per photo"),
        network: tr("Mạng chập chờn, chưa đẩy được ảnh lên. Thử lại.", "Network problem, the photo didn't upload. Try again."),
        overMax: tr(`Vượt quá ${MAX_MB}MB`, `Over ${MAX_MB}MB`),
        stuck: tr("Mạng treo quá lâu, chưa tải được. Bấm Thử lại.", "The network hung for too long. Tap Retry."),
        driveExpired: tr(
          "Phiên Google đã hết hạn. Bấm Chọn từ Google Drive để tiếp tục, ảnh đã nhập sẽ được bỏ qua.",
          "The Google session expired. Tap Pick from Google Drive to continue; photos already imported are skipped.",
        ),
        doneTitle: tr("Đã tải ảnh lên xong", "Upload finished"),
        doneBody: (n, album) => tr(`${n} ảnh đã lên album “${album}”.`, `${n} photos added to “${album}”.`),
      },
    );
  }

  function start() {
    if (!picked) return input.current?.click();
    send(sources);
    setPicked(null);
    setSameMode("skip");
    setKeepBefore(false);
  }

  const importDrive = (files: DriveSource[], token?: string) => send(files.map(({ id, name, size, resourceKey }) => ({ drive: { id, name, size, resourceKey }, token })));

  return (
    <form ref={form} onSubmit={(e) => (e.preventDefault(), start())} className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{tr("Tải ảnh lên", "Upload photos")}</h2>
        <span className="text-xs text-stone-500">JPG, PNG, WebP, AVIF · {tr(`tối đa ${MAX_MB}MB mỗi ảnh`, `up to ${MAX_MB}MB each`)}</span>
      </div>

      {pending && (
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
          <p className="font-semibold">
            {tr(`Lần tải trước còn ${pending.left}/${pending.total} ảnh chưa xong`, `${pending.left} of ${pending.total} photos from last time did not finish`)}
          </p>
          <p className="mt-1 text-amber-800">
            {tr(
              "Chọn lại các ảnh đó rồi bấm tải lên (chọn lại cả lô cũ cũng được): ảnh đã lên sẽ tự bỏ qua, chỉ tải tiếp phần còn lại.",
              "Pick those photos again and upload (picking the whole old batch is fine): photos already uploaded are skipped, only the rest are sent.",
            )}
          </p>
          <p className="mt-1 truncate text-xs text-amber-700">
            {pending.names.join(", ")}
            {pending.left > pending.names.length ? "…" : ""}
          </p>
          <button
            type="button"
            onClick={() => {
              forgetPending(albumId);
              setForgot((n) => n + 1);
            }}
            className="mt-2 text-xs font-semibold text-amber-800 underline-offset-2 hover:underline"
          >
            {tr("Bỏ qua, không tải tiếp", "Dismiss")}
          </button>
        </div>
      )}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`block cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition focus-within:border-rose-500 hover:border-rose-400 hover:bg-rose-50/40 ${over ? "border-rose-500 bg-rose-50" : "border-stone-300 bg-stone-50/60"}`}
      >
        <span className="block text-3xl" aria-hidden>
          <Icon name="image" />
        </span>
        <span className="mt-2 block text-sm font-semibold text-stone-700">
          {over ? tr("Thả ảnh vào đây", "Drop the photos here") : reading ? tr("Đang đọc ảnh…", "Reading photos…") : picked ? tr("Chọn thêm ảnh", "Add more photos") : tr("Chọn nhiều ảnh cùng lúc", "Choose several photos at once")}
        </span>
        <span className="mt-0.5 hidden text-xs text-stone-500 sm:block">{tr("hoặc kéo ảnh, kéo cả thư mục thả vào đây", "or drag photos or a whole folder here")}</span>
        <input ref={input} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => void choose([...(e.target.files ?? [])])} />
      </label>

      {picked && (
        <div className="space-y-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-stone-200" role="status">
          <div className="flex items-start justify-between gap-3">
            <p>
              <b>{tr(`Đã chọn ${picked.files.length} ảnh`, `${picked.files.length} photos chosen`)}</b>
              {bytes > 0 && <span className="text-stone-500"> · {formatBytes(bytes)}</span>}
            </p>
            <button type="button" onClick={() => setPicked(null)} className="shrink-0 text-xs font-semibold text-stone-500 hover:text-red-600">
              {tr("Bỏ chọn hết", "Clear")}
            </button>
          </div>
          {picked.files.length > 0 && <Thumbs files={picked.files} />}
          {picked.rejected.length > 0 && (
            <p className="text-xs text-amber-800">
              {tr(
                `Bỏ qua ${picked.rejected.length} file không hỗ trợ (HEIC, RAW, video…): `,
                `Skipped ${picked.rejected.length} unsupported files (HEIC, RAW, video…): `,
              )}
              {picked.rejected.slice(0, 3).join(", ")}
              {picked.rejected.length > 3 ? "…" : ""}
            </p>
          )}
          {picked.same.size > 0 && (
            <fieldset className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <legend className="sr-only">{tr("Ảnh trùng", "Matching photos")}</legend>
              <p className="font-semibold text-amber-900">
                {tr(`${picked.same.size} ảnh đã có trong album (cùng tên, cùng giờ chụp)`, `${picked.same.size} photos are already in the album (same name and capture time)`)}
              </p>
              {(
                [
                  ["skip", tr("Bỏ qua, chỉ tải ảnh mới", "Skip them, upload only new photos")],
                  ["replace", tr("Thay bằng bản vừa chọn (ảnh đã chỉnh): giữ nguyên lượt thích, ảnh khách chọn và bình luận", "Replace with these files (retouched): likes, client picks and comments stay")],
                  ["add", tr("Vẫn tải thêm thành ảnh mới", "Upload them as extra photos")],
                ] as const
              ).map(([v, label]) => (
                <label key={v} className="mt-1.5 flex items-start gap-2 text-amber-950">
                  <input type="radio" name="sameMode" checked={sameMode === v} onChange={() => setSameMode(v)} className="mt-1 accent-rose-500" />
                  <span>{label}</span>
                </label>
              ))}
              {sameMode === "replace" && (
                <label className="mt-2 flex items-start gap-2 border-t border-amber-200 pt-2 text-amber-950">
                  <input type="checkbox" checked={keepBefore} onChange={(e) => setKeepBefore(e.target.checked)} className="mt-1 accent-rose-500" />
                  <span>{tr("Giữ bản cũ để khách kéo so sánh Trước / Sau", "Keep the old version so clients can compare Before / After")}</span>
                </label>
              )}
            </fieldset>
          )}
          {bytes > room && (
            <p className="text-xs font-semibold text-red-600">
              {tr(
                `Studio còn trống ${formatBytes(Math.max(0, room))}, ít hơn số ảnh vừa chọn. Một số ảnh có thể không lên được.`,
                `Your Studio has ${formatBytes(Math.max(0, room))} left, less than these photos. Some may not upload.`,
              )}
            </p>
          )}
        </div>
      )}

      {drive && (drive.link || drive.picker) && <DriveImport albumId={albumId} link={drive.link} picker={drive.picker} onImport={importDrive} />}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="keepOriginal" className="mt-0.5 accent-rose-500" />
          <span>
            <b>{tr("Lưu kèm bản gốc", "Keep originals")}</b>
            <span className="block text-xs text-stone-500">{tr("Để khách tải file gốc chất lượng cao (tốn thêm dung lượng).", "Lets clients download high-quality originals (uses more storage).")}</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="showOnFeed" defaultChecked className="mt-0.5 accent-rose-500" />
          <span>
            <b>{tr("Hiện trên Khám phá", "Show on Explore")}</b>
            <span className="block text-xs text-stone-500">{tr("Chỉ áp dụng khi album đang công khai.", "Only while the album is public.")}</span>
          </span>
        </label>
      </div>

      <label className="block">
        <span className="field-label">{tr("Chú thích (áp dụng cho các ảnh lần này)", "Caption (for this upload)")}</span>
        <input name="caption" maxLength={500} className="field-input" placeholder={tr("VD: Bộ ảnh cưới Đà Lạt, nắng sớm", "E.g. Da Lat wedding, early sun")} />
      </label>

      {isArtist && (
        <fieldset className="grid gap-3 rounded-2xl bg-stone-50 p-4 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold text-stone-700">{tr("Thông số tranh", "Painting details")}</legend>
          <label className="block">
            <span className="field-label">{tr("Chất liệu", "Medium")}</span>
            <input name="medium" maxLength={80} className="field-input" placeholder={tr("Sơn dầu trên canvas", "Oil on canvas")} />
          </label>
          <label className="block">
            <span className="field-label">{tr("Kích thước", "Size")}</span>
            <input name="dimensions" maxLength={40} className="field-input" placeholder="60 × 80 cm" />
          </label>
          <label className="block">
            <span className="field-label">{tr("Năm sáng tác", "Year")}</span>
            <input name="year" maxLength={4} inputMode="numeric" pattern="\d{4}" className="field-input" placeholder="2026" />
          </label>
          <label className="block">
            <span className="field-label">{tr("Tình trạng", "Status")}</span>
            <select name="status" className="field-input" defaultValue="">
              <option value="">{tr("Không ghi", "Not set")}</option>
              <option value="Còn tranh">{tr("Còn tranh", "Available")}</option>
              <option value="Đã bán">{tr("Đã bán", "Sold")}</option>
              <option value="Nhận đặt vẽ">{tr("Nhận đặt vẽ", "Commissions open")}</option>
              <option value="Không bán">{tr("Không bán", "Not for sale")}</option>
            </select>
          </label>
        </fieldset>
      )}

      <button type="submit" disabled={reading || (!!picked && !sources.length)} className="btn-primary w-full disabled:opacity-50">
        {!picked
          ? tr("Chọn ảnh từ máy", "Choose photos from this device")
          : sources.length
            ? uploading
              ? tr(`Thêm ${sources.length} ảnh vào hàng đợi`, `Add ${sources.length} photos to the queue`)
              : tr(`Tải ${sources.length} ảnh lên`, `Upload ${sources.length} photos`)
            : tr("Không có ảnh mới để tải", "No new photos to upload")}
      </button>
      {uploading && (
        <p className="-mt-2 text-center text-xs text-stone-500">
          {tr(
            "Ảnh đang tải ngầm: bạn có thể sang trang khác trong web, ô tiến độ ở góc màn hình. Đừng đóng tab hay tải lại trang.",
            "Uploading in the background: you can open other pages on the site, progress shows in the corner. Don't close the tab or reload.",
          )}
        </p>
      )}

      {jobs.length > 0 && <QueueSummary tasks={jobs} onRetry={() => retryFailed(albumId)} onStop={() => cancelWaiting(albumId)} />}

      {jobs.length > 0 && (
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.id} className={`rounded-lg px-3 py-1.5 ${j.status === "up" ? "bg-rose-50/70 ring-1 ring-rose-100" : "bg-stone-50"}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{j.name}</span>
                <span className={`shrink-0 text-xs font-semibold ${taskTone(j)}`}>{taskLabel(j, tr)}</span>
              </div>
              {j.status === "up" && j.phase !== "server" && (
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-rose-100" aria-hidden>
                  <span className={`block h-full transition-[width] ${j.stalled ? "bg-amber-400" : "bg-rose-500"}`} style={{ width: `${j.pct ?? 0}%` }} />
                </span>
              )}
              {/* Lời báo lỗi dài (vd "thư mục cần chia sẻ…") xuống dòng riêng, không tràn khỏi hàng */}
              {j.status === "error" && j.error && <p className="mt-0.5 break-words text-xs text-red-600">{j.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

/** Vài ảnh đầu trong phần vừa chọn, để thợ chắc là chọn đúng thư mục */
function Thumbs({ files }: { files: File[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const list = files.slice(0, THUMBS).map((f) => URL.createObjectURL(f));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- link tạm của trình duyệt, phải tạo và thu hồi cùng vòng đời
    setUrls(list);
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return (
    <ul className="grid grid-cols-6 gap-1.5">
      {urls.map((u, i) => (
        <li key={u} className="relative aspect-square overflow-hidden rounded-lg bg-stone-100">
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh đang nằm trên máy người dùng */}
          <img src={u} alt="" decoding="async" className="h-full w-full object-cover" />
          {i === THUMBS - 1 && files.length > THUMBS && <span className="absolute inset-0 grid place-content-center bg-black/55 text-sm font-semibold text-white">+{files.length - THUMBS + 1}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Tóm tắt hàng đợi của album: xong / đang tải / chờ / lỗi, nút thử lại ảnh lỗi */
function QueueSummary({ tasks, onRetry, onStop }: { tasks: UploadTask[]; onRetry: () => void; onStop: () => void }) {
  const tr = useTr();
  const count = (st: UploadTask["status"][]) => tasks.filter((t) => st.includes(t.status)).length;
  const done = count(["done", "skip"]);
  const failed = count(["error"]);
  const waiting = count(["wait"]);
  const sending = tasks.filter((t) => t.status === "up");
  const active = sending[0];
  const pct = Math.round(((done + failed + sending.reduce((n, t) => n + (t.pct ?? 0), 0) / 100) / tasks.length) * 100);
  return (
    <div className="space-y-2 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200/70" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm">
        <b className="text-stone-900">
          {tr(`Đã xong ${done}/${tasks.length} ảnh`, `${done}/${tasks.length} done`)} · {pct}%
        </b>
        {waiting > 0 && (
          <button type="button" onClick={onStop} className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-stone-600 ring-1 ring-stone-200 hover:text-red-600">
            {tr("Dừng", "Stop")}
          </button>
        )}
        {failed > 0 && !active && waiting === 0 && (
          <button type="button" onClick={onRetry} className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50">
            {tr(`Thử lại ${failed} ảnh lỗi`, `Retry ${failed} failed`)}
          </button>
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full bg-rose-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-stone-500">
        {active || waiting
          ? (active ? tr(`Đang tải: ${active.name}`, `Now: ${active.name}`) + " · " : "") + tr(`còn chờ ${waiting}`, `${waiting} waiting`)
          : tr("Đã tải xong", "All done")}
        {failed > 0 ? tr(` · ${failed} lỗi`, ` · ${failed} failed`) : ""}
      </p>
    </div>
  );
}
