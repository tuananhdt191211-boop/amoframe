"use client";

import { useEffect, useState } from "react";
import { pickFromDrive, preloadPicker, type PickerConfig } from "./drive-picker";
import { useSiteLang, useTr } from "@/components/useSiteLang";

export type DriveSource = { id: string; name: string; size: number; resourceKey?: string };
type Listed = DriveSource & { mime: string; ok: boolean; done: boolean };

const mb = (n: number, en: boolean) =>
  n < 1024 * 1024
    ? en
      ? "under 1MB"
      : "dưới 1MB"
    : n >= 1024 ** 3
      ? `${(n / 1024 ** 3).toLocaleString(en ? "en-US" : "vi-VN", { maximumFractionDigits: 1 })}GB`
      : `${Math.round(n / 1024 / 1024)}MB`;

/**
 * Nhập ảnh từ Google Drive: dán link thư mục công khai (link) hoặc chọn bằng Google Picker (picker).
 * Nằm trong form của StudioUploader nên mọi nút là type="button"; tùy chọn (bản gốc, Khám phá, chú thích) dùng chung.
 */
export function DriveImport({
  albumId,
  link,
  picker,
  onImport,
}: {
  albumId: string;
  link: boolean;
  picker: PickerConfig | null;
  onImport: (files: DriveSource[], token?: string) => void;
}) {
  const tr = useTr();
  const lang = useSiteLang();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [list, setList] = useState<{ folderName: string | null; truncated: boolean; files: Listed[] } | null>(null);
  const [ready, setReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!picker) return;
    preloadPicker().then(
      () => setReady(true),
      () => setBlocked(true),
    );
  }, [picker, tries]);

  async function load() {
    if (!url.trim()) return;
    setLoading(true);
    setError("");
    setList(null);
    try {
      const res = await fetch(`/api/studio/drive?album=${encodeURIComponent(albumId)}&link=${encodeURIComponent(url.trim())}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? tr("Không đọc được thư mục", "Could not read the folder"));
      setList(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Không đọc được thư mục", "Could not read the folder"));
    } finally {
      setLoading(false);
    }
  }

  async function pick() {
    if (!picker) return;
    setError("");
    try {
      const r = await pickFromDrive(picker);
      if (!r || !r.files.length) return;
      const ok = r.files.filter((f) => /^image\/(jpeg|png|webp|avif)$/.test(f.mime));
      const bad = r.files.length - ok.length;
      if (bad) setError(tr(`Bỏ qua ${bad} file không phải ảnh JPG/PNG/WebP/AVIF (HEIC, RAW, video…).`, `Skipped ${bad} files that are not JPG/PNG/WebP/AVIF photos (HEIC, RAW, video…).`));
      onImport(ok, r.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Không mở được Google Drive", "Could not open Google Drive"));
    }
  }

  const todo = list?.files.filter((f) => f.ok && !f.done) ?? [];
  const already = list?.files.filter((f) => f.done).length ?? 0;
  const unsupported = list?.files.filter((f) => !f.ok) ?? [];
  const todoBytes = todo.reduce((n, f) => n + f.size, 0);

  return (
    <div className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-stone-800">
          <DriveLogo /> {tr("Hoặc nhập từ Google Drive", "Or import from Google Drive")}
        </p>
        {picker && (
          <button
            type="button"
            onClick={() => {
              if (!blocked) return void pick();
              // Lần nạp trước hỏng (mất mạng, trình chặn quảng cáo): thử nạp lại
              setBlocked(false);
              setTries((n) => n + 1);
            }}
            disabled={!ready && !blocked}
            className="whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-semibold text-stone-800 shadow-sm ring-1 ring-stone-200 transition hover:bg-stone-50 disabled:opacity-50"
          >
            {blocked ? tr("Chưa nối được Google, thử lại", "Could not reach Google, retry") : ready ? tr("Chọn từ Google Drive", "Pick from Google Drive") : tr("Đang tải Google Drive…", "Loading Google Drive…")}
          </button>
        )}
      </div>

      {link && (
        <div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  load();
                }
              }}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              aria-label={tr("Dán link thư mục: drive.google.com/drive/folders/…", "Paste a folder link: drive.google.com/drive/folders/…")} placeholder={tr("Dán link thư mục: drive.google.com/drive/folders/…", "Paste a folder link: drive.google.com/drive/folders/…")}
              className="field-input min-w-0 flex-1 bg-white text-sm"
            />
            <button type="button" onClick={load} disabled={loading || !url.trim()} className="btn-secondary whitespace-nowrap">
              {loading ? tr("Đang đọc…", "Reading…") : tr("Xem ảnh", "List photos")}
            </button>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            {tr("Thư mục cần chia sẻ", "Share the folder with")} <b>{tr("“Bất kỳ ai có đường liên kết”", "“Anyone with the link”")}</b> ({tr("Người xem", "Viewer")}).{" "}
            {tr("Lấy cả thư mục con. Nhập xong có thể tắt chia sẻ.", "Subfolders are included. You can stop sharing after importing.")}
          </p>
        </div>
      )}

      {list && (
        <div className="rounded-xl bg-white p-3 text-sm">
          <p className="font-semibold">
            {list.folderName ? `${list.folderName}: ` : ""}
            {list.files.length} {tr("ảnh", "photos")}
            {list.truncated && tr(" (chỉ lấy phần đầu, thư mục quá lớn)", " (first part only, the folder is too large)")}
          </p>
          <ul className="mt-1 space-y-0.5 text-xs text-stone-600">
            <li>
              {tr("Sẽ nhập", "To import")}: <b>{todo.length}</b> {tr("ảnh", "photos")}
              {todoBytes > 0 && ` · ${tr("khoảng", "about")} ${mb(todoBytes, lang === "en")}`}
            </li>
            {already > 0 && <li>
                {tr("Đã có trong album (bỏ qua)", "Already in album (skipped)")}: {already}
              </li>}
            {unsupported.length > 0 && (
              <li title={unsupported.slice(0, 20).map((f) => f.name).join(", ")}>
                {tr("Không hỗ trợ (HEIC, RAW…), bỏ qua", "Not supported (HEIC, RAW…), skipped")}: {unsupported.length}
              </li>
            )}
          </ul>
          <button
            type="button"
            disabled={!todo.length}
            onClick={() => {
              onImport(todo);
              setList(null);
            }}
            className="btn-primary mt-3 w-full"
          >
            {todo.length ? tr(`Nhập ${todo.length} ảnh vào album`, `Import ${todo.length} photos into the album`) : tr("Không còn ảnh mới để nhập", "No new photos to import")}
          </button>
        </div>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}
      <p className="text-xs text-stone-500">
        {tr(
          "Ảnh được chép về Studio của bạn, sau đó không phụ thuộc Google Drive. Tùy chọn bên dưới áp dụng cho cả ảnh nhập từ Drive.",
          "Photos are copied into your Studio and no longer depend on Google Drive. The options below apply to Drive imports too.",
        )}
      </p>
    </div>
  );
}

function DriveLogo() {
  return (
    <svg viewBox="0 0 87.3 78" className="h-4 w-4" aria-hidden>
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  );
}
