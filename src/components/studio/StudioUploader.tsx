"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DriveImport, type DriveSource } from "./DriveImport";
import type { PickerConfig } from "./drive-picker";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { STUDIO_DIRECT_UPLOAD_BYTES, STUDIO_LIMITS } from "@/lib/studio-tags";
import { putChunks, putWithProgress } from "@/lib/video-upload-client";
import { beginBatch, finishBatch, forgetPending, markDone, pendingFromLastTime } from "./upload-resume";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const noop = () => () => {};
const MAX_MB = STUDIO_LIMITS.MAX_FILE_BYTES / 1024 / 1024;

type Job = { name: string; status: "wait" | "up" | "done" | "skip" | "error"; error?: string; pct?: number };

type PhotoStart =
  | { ticket: string; mode: "presigned"; uploadUrl: string; contentType: string }
  | { ticket: string; mode: "chunks"; chunkUrl: string; chunkSize: number };

const STATUS_TEXT: Record<Job["status"], [string, string]> = {
  wait: ["Đang chờ", "Waiting"],
  up: ["Đang tải…", "Uploading…"],
  done: ["Xong", "Done"],
  skip: ["Đã có trong album", "Already in album"],
  error: ["Lỗi", "Error"],
};

export type DriveOptions = { link: boolean; picker: PickerConfig | null };

/**
 * Tải nhiều ảnh lên một album, lần lượt từng file (route handler, không qua server action vì giới hạn 1MB).
 * Ảnh ≤ 4MB gửi một request như cũ; ảnh lớn hơn (tới 100MB) đẩy thẳng lên kho file rồi máy chủ xử lý
 * (start → PUT ký sẵn / từng khúc → finish, xem src/lib/studio-photo-upload.ts), có phần trăm tiến độ.
 * Họa sĩ (ARTIST) điền thêm thông số tranh; nhiếp ảnh gia để server tự đọc EXIF.
 */
export function StudioUploader({
  albumId,
  role,
  drive,
}: {
  albumId: string;
  role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT";
  /** Nhập từ Google Drive (admin bật ở /admin/settings?tab=tich-hop#google-drive) */
  drive?: DriveOptions;
}) {
  const router = useRouter();
  const tr = useTr();
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const isArtist = role === "ARTIST";
  // Lượt tải còn dở từ lần trước (tải lại trang, mất mạng): đọc localStorage, chuỗi JSON để snapshot ổn định
  const [, setForgot] = useState(0);
  const pendingRaw = useSyncExternalStore(
    noop,
    () => JSON.stringify(pendingFromLastTime(albumId)),
    () => "null",
  );
  const pending = busy ? null : (JSON.parse(pendingRaw) as ReturnType<typeof pendingFromLastTime>);

  // Đang tải mà đóng / tải lại trang: trình duyệt hỏi lại cho chắc
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const setJob = (i: number, patch: Partial<Job>) => setJobs((prev) => prev.map((j, k) => (k === i ? { ...j, ...patch } : j)));

  async function start() {
    const files = [...(input.current?.files ?? [])];
    if (!files.length || !form.current) return;
    const fields = new FormData(form.current);
    setBusy(true);
    // Ảnh đã lên trong lượt còn dở trước đó: bỏ qua, chỉ tải tiếp phần còn lại
    const batch = beginBatch(albumId, files);
    setJobs(files.map((f) => ({ name: f.name, status: batch.alreadyDone(f) ? "skip" : "wait" })));

    let uploaded = 0;
    for (const [i, file] of files.entries()) {
      if (batch.alreadyDone(file)) continue;
      if (file.size > MAX_MB * 1024 * 1024) {
        setJob(i, { status: "error", error: tr(`Vượt quá ${MAX_MB}MB`, `Over ${MAX_MB}MB`) });
        continue;
      }
      setJob(i, { status: "up" });
      if (file.size > STUDIO_DIRECT_UPLOAD_BYTES) {
        try {
          await uploadLarge(file, fields, (pct) => setJob(i, { pct }));
          markDone(albumId, file);
          uploaded++;
          setJob(i, { status: "done" });
        } catch (e) {
          setJob(i, { status: "error", error: e instanceof Error ? e.message : tr("Tải lên thất bại", "Upload failed") });
        }
        continue;
      }
      const body = new FormData();
      body.append("file", file);
      body.append("keepOriginal", fields.get("keepOriginal") === "on" ? "true" : "false");
      body.append("showOnFeed", fields.get("showOnFeed") === "on" ? "true" : "false");
      for (const key of ["caption", "medium", "dimensions", "year", "status"]) {
        const v = String(fields.get(key) ?? "").trim();
        if (v) body.append(key, v);
      }
      try {
        const res = await fetch(`/api/studio/albums/${albumId}/media`, { method: "POST", body });
        if (res.status === 413) throw new Error(tr("Ảnh quá lớn: máy chủ hiện chỉ nhận tối đa ~4,5MB mỗi ảnh", "Photo too large: the server accepts up to ~4.5MB per photo"));
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? tr("Tải lên thất bại", "Upload failed"));
        }
        markDone(albumId, file);
        uploaded++;
        setJob(i, { status: "done" });
      } catch (e) {
        setJob(i, { status: "error", error: e instanceof Error ? e.message : tr("Tải lên thất bại", "Upload failed") });
      }
    }

    finishBatch(albumId);
    setBusy(false);
    if (input.current) input.current.value = "";
    if (uploaded > 0) router.refresh();
  }

  /** Ảnh lớn: xin vé → đẩy thẳng file lên kho → máy chủ xử lý; lỗi giữa chừng thì xóa file tạm */
  async function uploadLarge(file: File, fields: FormData, onPct: (pct: number) => void) {
    const base = `/api/studio/albums/${albumId}/media`;
    const res = await fetch(`${base}/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, type: file.type, size: file.size }) });
    const start = (await res.json().catch(() => null)) as (PhotoStart & { error?: string }) | null;
    if (!res.ok || !start?.ticket) throw new Error(start?.error ?? tr("Tải lên thất bại", "Upload failed"));
    const t = encodeURIComponent(start.ticket);
    const progress = (sent: number) => onPct(Math.min(99, Math.round((sent / file.size) * 100)));
    const signal = new AbortController().signal;
    try {
      if (start.mode === "presigned") {
        await putWithProgress(start.uploadUrl, file, start.contentType, progress, signal).catch(() => {
          throw new Error(tr("Mạng chập chờn, chưa đẩy được ảnh lên. Thử lại.", "Network problem, the photo didn't upload. Try again."));
        });
      } else {
        await putChunks(`${start.chunkUrl}?t=${t}`, start.chunkSize, file, progress, signal);
      }
      const str = (k: string) => String(fields.get(k) ?? "").trim();
      const fin = await fetch(`${base}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket: start.ticket,
          keepOriginal: fields.get("keepOriginal") === "on",
          showOnFeed: fields.get("showOnFeed") === "on",
          caption: str("caption"),
          artwork: { medium: str("medium"), dimensions: str("dimensions"), year: str("year"), status: str("status") },
        }),
      });
      if (!fin.ok) {
        const data = await fin.json().catch(() => null);
        throw new Error(data?.error ?? tr("Tải lên thất bại", "Upload failed"));
      }
    } catch (e) {
      await fetch(`${base}/finish?t=${t}`, { method: "DELETE" }).catch(() => undefined);
      throw e;
    }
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
        {busy ? tr(`Đang tải ${done}/${jobs.length}…`, `Uploading ${done}/${jobs.length}…`) : tr("Tải ảnh từ máy lên", "Upload from this device")}
      </button>

      {jobs.length > 0 && (
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {jobs.map((j, i) => (
            <li key={`${j.name}-${i}`} className="flex items-center justify-between gap-3 rounded-lg bg-stone-50 px-3 py-1.5">
              <span className="truncate">{j.name}</span>
              <span
                className={`shrink-0 text-xs font-semibold ${
                  j.status === "done" ? "text-emerald-700" : j.status === "skip" ? "text-stone-400" : j.status === "error" ? "text-red-600" : "text-stone-500"
                }`}
              >
                {j.status === "error" ? j.error : j.status === "up" && j.pct ? `${tr(...STATUS_TEXT.up)} ${j.pct}%` : tr(...STATUS_TEXT[j.status])}
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
