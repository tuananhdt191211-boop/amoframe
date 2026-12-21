"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DriveImport, type DriveSource } from "./DriveImport";
import type { PickerConfig } from "./drive-picker";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { STUDIO_LIMITS } from "@/lib/studio-tags";
import { forgetPending, pendingFromLastTime } from "./upload-resume";
import { enqueueUploads, getUploads, getUploadsServer, onAlbumUploaded, retryFailed, subscribeUploads, type UploadTask } from "./upload-queue";
import { taskLabel, taskTone } from "./upload-labels";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const noop = () => () => {};
const MAX_MB = STUDIO_LIMITS.MAX_FILE_BYTES / 1024 / 1024;

type Job = Pick<UploadTask, "name" | "status" | "error" | "pct" | "phase" | "stalled"> & { id?: number; attempt?: number };

export type DriveOptions = { link: boolean; picker: PickerConfig | null };

/**
 * Tải nhiều ảnh lên một album, lần lượt từng file (route handler, không qua server action vì giới hạn 1MB).
 * Ảnh ≤ 4MB gửi một request như cũ; ảnh lớn hơn (tới 100MB) đẩy thẳng lên kho file rồi máy chủ xử lý
 * (start → PUT ký sẵn / từng khúc → finish, xem src/lib/studio-photo-upload.ts), có phần trăm tiến độ.
 * Họa sĩ (ARTIST) điền thêm thông số tranh; nhiếp ảnh gia để server tự đọc EXIF.
 */
export function StudioUploader({
  albumId,
  albumTitle = "",
  role,
  drive,
}: {
  albumId: string;
  /** Tên album, hiện trong ô tiến độ nổi và thông báo tải xong */
  albumTitle?: string;
  role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT";
  /** Nhập từ Google Drive (admin bật ở /admin/settings?tab=tich-hop#google-drive) */
  drive?: DriveOptions;
}) {
  const router = useRouter();
  const tr = useTr();
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // Nhập Google Drive vẫn chạy ngay trên trang (máy chủ tải từ Google); ảnh từ máy đi qua hàng đợi chạy ngầm
  const [driveJobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const queued = useSyncExternalStore(subscribeUploads, getUploads, getUploadsServer).filter((t) => t.albumId === albumId);
  const uploading = queued.some((t) => t.status === "wait" || t.status === "up");
  const jobs: Job[] = busy || driveJobs.length ? driveJobs : queued;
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
  const pending = busy || uploading ? null : (JSON.parse(pendingRaw) as ReturnType<typeof pendingFromLastTime>);

  // Đang nhập Drive mà đóng / tải lại trang: trình duyệt hỏi lại cho chắc (hàng đợi ảnh từ máy tự lo phần này)
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const setJob = (i: number, patch: Partial<Job>) => setJobs((prev) => prev.map((j, k) => (k === i ? { ...j, ...patch } : j)));

  /** Xếp ảnh vào hàng đợi chạy ngầm (upload-queue): thợ đi sang trang khác trong web, ảnh vẫn tiếp tục lên */
  function start() {
    const files = [...(input.current?.files ?? [])];
    if (!files.length || !form.current) return;
    const fields = new FormData(form.current);
    const str = (k: string) => String(fields.get(k) ?? "").trim();
    enqueueUploads(
      albumId,
      albumTitle,
      files,
      {
        keepOriginal: fields.get("keepOriginal") === "on",
        showOnFeed: fields.get("showOnFeed") === "on",
        caption: str("caption"),
        artwork: { medium: str("medium"), dimensions: str("dimensions"), year: str("year"), status: str("status") },
      },
      {
        failed: tr("Tải lên thất bại", "Upload failed"),
        tooBig: tr("Ảnh quá lớn: máy chủ hiện chỉ nhận tối đa ~4,5MB mỗi ảnh", "Photo too large: the server accepts up to ~4.5MB per photo"),
        network: tr("Mạng chập chờn, chưa đẩy được ảnh lên. Thử lại.", "Network problem, the photo didn't upload. Try again."),
        overMax: tr(`Vượt quá ${MAX_MB}MB`, `Over ${MAX_MB}MB`),
        stuck: tr("Mạng treo quá lâu, chưa tải được. Bấm Thử lại.", "The network hung for too long. Tap Retry."),
        doneTitle: tr("Đã tải ảnh lên xong", "Upload finished"),
        doneBody: (n, album) => tr(`${n} ảnh đã lên album “${album}”.`, `${n} photos added to “${album}”.`),
      },
    );
    if (input.current) input.current.value = "";
  }

  /** Nhập lần lượt từng ảnh Drive (máy chủ tải thẳng từ Google, không qua máy của thợ) */
  async function importDrive(files: DriveSource[], token?: string): Promise<"ok" | "expired"> {
    if (!form.current || !files.length) return "ok";
    const fields = new FormData(form.current);
    const str = (k: string) => String(fields.get(k) ?? "").trim();
    setBusy(true);
    setJobs(files.map((f) => ({ name: f.name, status: "wait" })));
    let imported = 0;
    let expired = false;
    for (const [i, f] of files.entries()) {
      if (expired) {
        setJob(i, { status: "error", error: tr("Phiên Google hết hạn, chọn lại", "Google session expired, pick again") });
        continue;
      }
      setJob(i, { status: "up" });
      try {
        const res = await fetch(`/api/studio/albums/${albumId}/drive`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileId: f.id,
            size: f.size,
            token,
            keepOriginal: fields.get("keepOriginal") === "on",
            showOnFeed: fields.get("showOnFeed") === "on",
            caption: str("caption"),
            artwork: { medium: str("medium"), dimensions: str("dimensions"), year: str("year"), status: str("status") },
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.status === 401 && token) expired = true;
        if (!res.ok) throw new Error(data?.error ?? tr("Nhập thất bại", "Import failed"));
        if (data?.skipped) setJob(i, { status: "skip" });
        else {
          imported++;
          setJob(i, { status: "done" });
        }
      } catch (e) {
        setJob(i, { status: "error", error: e instanceof Error ? e.message : tr("Nhập thất bại", "Import failed") });
      }
    }
    setBusy(false);
    if (imported > 0) router.refresh();
    return expired ? "expired" : "ok";
  }

  const done = jobs.filter((j) => j.status === "done" || j.status === "skip").length;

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

      <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50/60 p-6 text-center transition hover:border-rose-400 hover:bg-rose-50/40">
        <span className="block text-3xl" aria-hidden>
          <Icon name="image" />
        </span>
        <span className="mt-2 block text-sm font-semibold text-stone-700">{tr("Chọn nhiều ảnh cùng lúc", "Choose several photos at once")}</span>
        <input ref={input} type="file" accept={ACCEPT} multiple className="sr-only" disabled={busy} onChange={() => setJobs([])} />
      </label>

      {drive && (drive.link || drive.picker) && <DriveImport albumId={albumId} busy={busy} link={drive.link} picker={drive.picker} onImport={importDrive} />}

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

      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy
          ? tr(`Đang nhập ${done}/${jobs.length}…`, `Importing ${done}/${jobs.length}…`)
          : uploading
            ? tr(`Đang tải ${done}/${jobs.length} · thêm ảnh vào hàng đợi`, `Uploading ${done}/${jobs.length} · add more to the queue`)
            : tr("Tải ảnh từ máy lên", "Upload from this device")}
      </button>
      {uploading && (
        <p className="-mt-2 text-center text-xs text-stone-500">
          {tr(
            "Ảnh đang tải ngầm: bạn có thể sang trang khác trong web, ô tiến độ ở góc màn hình. Đừng đóng tab hay tải lại trang.",
            "Uploading in the background: you can open other pages on the site, progress shows in the corner. Don't close the tab or reload.",
          )}
        </p>
      )}

      {!busy && !driveJobs.length && queued.length > 0 && (
        <QueueSummary tasks={queued} onRetry={() => retryFailed(albumId)} />
      )}

      {jobs.length > 0 && (
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {jobs.map((j, i) => (
            <li key={j.id != null ? `q${j.id}` : `${j.name}-${i}`} className={`rounded-lg px-3 py-1.5 ${j.status === "up" ? "bg-rose-50/70 ring-1 ring-rose-100" : "bg-stone-50"}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{j.name}</span>
                <span className={`shrink-0 text-xs font-semibold ${taskTone(j)}`}>{j.id == null && j.status === "up" ? tr("Đang nhập…", "Importing…") : taskLabel(j, tr)}</span>
              </div>
              {j.id != null && j.status === "up" && j.phase !== "server" && (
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

/** Tóm tắt hàng đợi của album: xong / đang tải / chờ / lỗi, nút thử lại ảnh lỗi */
function QueueSummary({ tasks, onRetry }: { tasks: UploadTask[]; onRetry: () => void }) {
  const tr = useTr();
  const count = (st: UploadTask["status"][]) => tasks.filter((t) => st.includes(t.status)).length;
  const done = count(["done", "skip"]);
  const failed = count(["error"]);
  const waiting = count(["wait"]);
  const active = tasks.find((t) => t.status === "up");
  const pct = Math.round(((done + failed + (active?.pct ?? 0) / 100) / tasks.length) * 100);
  return (
    <div className="space-y-2 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200/70" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm">
        <b className="text-stone-900">
          {tr(`Đã xong ${done}/${tasks.length} ảnh`, `${done}/${tasks.length} done`)} · {pct}%
        </b>
        {failed > 0 && !active && waiting === 0 && (
          <button type="button" onClick={onRetry} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50">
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
