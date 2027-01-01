"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { studioMediaUrl } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/**
 * "Lưu cả album vào điện thoại" một chạm. Web không ghi thẳng vào thư viện ảnh được, nên mỗi máy một cách:
 * - iPhone/iPad: tải ảnh vào bộ nhớ theo đợt rồi mở bảng chia sẻ (navigator.share với files) có nút "Lưu N hình ảnh".
 *   share() phải chạy ngay trong cú chạm, nên tải trước, chạm lần nữa mới mở bảng; mỗi đợt giới hạn số ảnh và dung lượng
 *   để Safari không hết bộ nhớ.
 * - Android: tải lần lượt từng ảnh (vào Download, hiện ngay trong Thư viện / Google Photos).
 * - Máy tính: gói thành một file .zip (không nén, ảnh vốn đã nén).
 */

export type SaveItem = { id: string; hasOriginal?: boolean };
type Platform = "ios" | "android" | "desktop";

const BATCH_FILES = 30;
const BATCH_BYTES = 120 * 1024 * 1024;
const CONCURRENCY = 4;

export function detect(): Platform {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}
const usePlatform = () =>
  useSyncExternalStore(
    () => () => {},
    detect,
    () => null,
  );

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };

async function fetchPhoto(item: SaveItem, n: number, prefix: string): Promise<File> {
  // dl=1: tính là lượt tải trong thống kê album của thợ
  const res = await fetch(`${studioMediaUrl(item.id, item.hasOriginal ? "original" : "preview")}&dl=1`, { cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  const type = blob.type || res.headers.get("content-type") || "image/jpeg";
  const fromHeader = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1];
  const name = fromHeader ?? `${prefix}-${String(n).padStart(3, "0")}.${EXT[type] ?? "jpg"}`;
  return new File([blob], name, { type, lastModified: Date.now() });
}

/** Tải một nhóm ảnh, vài ảnh song song, giữ đúng thứ tự */
async function fetchMany(list: { item: SaveItem; n: number }[], prefix: string, onOne: () => void) {
  const out: (File | null)[] = new Array(list.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      try {
        out[i] = await fetchPhoto(list[i].item, list[i].n, prefix);
      } catch {
        // Thử lại một lần (mạng chập chờn)
        out[i] = await fetchPhoto(list[i].item, list[i].n, prefix).catch(() => null);
      }
      onOne();
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));
  return out;
}

/* ── Zip "store" (không nén) tối giản: đủ cho ảnh, tên file UTF-8 ── */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function makeZip(files: File[]) {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  const used = new Set<string>();
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    let name = f.name;
    for (let i = 2; used.has(name); i++) name = f.name.replace(/(\.[^.]+)?$/, `-${i}$1`);
    used.add(name);
    const data = new Uint8Array(await f.arrayBuffer());
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true); // tên file UTF-8
    head.setUint16(10, dosTime, true);
    head.setUint16(12, dosDate, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, nameBytes.length, true);
    parts.push(head.buffer, nameBytes, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const cenSize = central.reduce((n, b) => n + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Chia ảnh thành các đợt cho iPhone: tối đa BATCH_FILES ảnh và khoảng BATCH_BYTES mỗi đợt (ước theo bản gốc ~8MB) */
function batchesOf(items: SaveItem[]) {
  const out: { item: SaveItem; n: number }[][] = [];
  let cur: { item: SaveItem; n: number }[] = [];
  let bytes = 0;
  items.forEach((item, i) => {
    const est = item.hasOriginal ? 8 * 1024 * 1024 : 1024 * 1024;
    if (cur.length && (cur.length >= BATCH_FILES || bytes + est > BATCH_BYTES)) {
      out.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push({ item, n: i + 1 });
    bytes += est;
  });
  if (cur.length) out.push(cur);
  return out;
}

type Phase =
  | { kind: "idle" }
  | { kind: "loading"; done: number; total: number; batch: number; of: number }
  | { kind: "ready"; batch: number; of: number; files: File[]; failed: number }
  | { kind: "finished"; saved: number; failed: number }
  | { kind: "error"; text: string };

export function SaveAlbum({ items, title, slug }: { items: SaveItem[]; title: string; slug: string }) {
  const platform = usePlatform();
  const tr = useTr();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const savedRef = useRef(0);
  const failedRef = useRef(0);
  const batches = useRef<ReturnType<typeof batchesOf>>([]);
  /** Tăng mỗi lần bắt đầu hoặc đóng: kết quả của lượt cũ (đã đóng) bị bỏ qua */
  const run = useRef(0);
  const prefix = slug.slice(0, 40) || "album";

  if (!platform || items.length === 0) return null;
  const withOriginal = items.filter((i) => i.hasOriginal).length;
  const busy = phase.kind === "loading";

  const loadBatch = async (b: number) => {
    const me = run.current;
    const list = batches.current[b];
    let done = 0;
    setPhase({ kind: "loading", done, total: list.length, batch: b, of: batches.current.length });
    const files = await fetchMany(list, prefix, () => me === run.current && setPhase({ kind: "loading", done: ++done, total: list.length, batch: b, of: batches.current.length }));
    if (me !== run.current) return;
    const ok = files.filter((f): f is File => !!f);
    if (!ok.length) return setPhase({ kind: "error", text: tr("Không tải được ảnh. Kiểm tra mạng rồi thử lại.", "Could not download the photos. Check your connection and try again.") });
    if (navigator.canShare && !navigator.canShare({ files: ok })) {
      return setPhase({ kind: "error", text: tr("Trình duyệt này không lưu ảnh hàng loạt được. Hãy mở link bằng Safari.", "This browser cannot save photos in bulk. Open the link in Safari.") });
    }
    setPhase({ kind: "ready", batch: b, of: batches.current.length, files: ok, failed: list.length - ok.length });
  };

  const startIos = () => {
    run.current++;
    batches.current = batchesOf(items);
    savedRef.current = 0;
    failedRef.current = 0;
    loadBatch(0);
  };

  // Chạy ngay trong cú chạm (iOS yêu cầu)
  const shareReady = async () => {
    if (phase.kind !== "ready") return;
    try {
      await navigator.share({ files: phase.files });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // khách đóng bảng chia sẻ: giữ đợt này để thử lại
      return setPhase({ kind: "error", text: tr("Không mở được bảng lưu ảnh. Thử lại, hoặc lưu từng ảnh trong khung xem ảnh.", "Could not open the save sheet. Try again, or save photos one by one from the viewer.") });
    }
    savedRef.current += phase.files.length;
    failedRef.current += phase.failed;
    const next = phase.batch + 1;
    if (next < batches.current.length) loadBatch(next);
    else setPhase({ kind: "finished", saved: savedRef.current, failed: failedRef.current });
  };

  const downloadEach = async () => {
    const me = ++run.current;
    const list = items.map((item, i) => ({ item, n: i + 1 }));
    let done = 0;
    let failed = 0;
    setPhase({ kind: "loading", done, total: list.length, batch: 0, of: 1 });
    // Từng ảnh một: tải xong lưu ngay, không giữ cả album trong bộ nhớ
    for (const one of list) {
      if (me !== run.current) return;
      const f = await fetchPhoto(one.item, one.n, prefix).catch(() => fetchPhoto(one.item, one.n, prefix).catch(() => null));
      if (f) saveBlob(f, f.name);
      else failed++;
      setPhase({ kind: "loading", done: ++done, total: list.length, batch: 0, of: 1 });
      await new Promise((r) => setTimeout(r, 250));
    }
    setPhase({ kind: "finished", saved: list.length - failed, failed });
  };

  const downloadZip = async () => {
    const me = ++run.current;
    const list = items.map((item, i) => ({ item, n: i + 1 }));
    let done = 0;
    setPhase({ kind: "loading", done, total: list.length, batch: 0, of: 1 });
    const files = (await fetchMany(list, prefix, () => me === run.current && setPhase({ kind: "loading", done: ++done, total: list.length, batch: 0, of: 1 }))).filter((f): f is File => !!f);
    if (me !== run.current) return;
    if (!files.length) return setPhase({ kind: "error", text: tr("Không tải được ảnh. Kiểm tra mạng rồi thử lại.", "Could not download the photos. Check your connection and try again.") });
    saveBlob(await makeZip(files), `${prefix}.zip`);
    setPhase({ kind: "finished", saved: files.length, failed: list.length - files.length });
  };

  const start = platform === "ios" ? startIos : platform === "android" ? downloadEach : downloadZip;
  const label =
    platform === "desktop"
      ? tr(`Tải cả album .zip (${items.length} ảnh)`, `Download album .zip (${items.length} photos)`)
      : tr(`Lưu cả album (${items.length} ảnh)`, `Save whole album (${items.length} photos)`);
  const open = phase.kind !== "idle";

  return (
    <>
      <div className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
        <p className="min-w-0 text-sm text-stone-700">
          <b>{tr("Lưu ảnh về máy", "Save photos to your device")}</b>
          <span className="block text-xs text-stone-500">
            {withOriginal === items.length
              ? tr("Bản gốc chất lượng cao", "High-quality originals")
              : withOriginal > 0
                ? tr(`${withOriginal} ảnh bản gốc, còn lại bản xem trước`, `${withOriginal} originals, previews for the rest`)
                : tr("Bản xem trước chất lượng cao", "High-quality previews")}
            {platform === "ios" ? tr(" · vào thẳng app Ảnh", " · straight into Photos") : platform === "android" ? tr(" · vào Thư viện ảnh", " · into your gallery") : ""}
          </span>
        </p>
        <button type="button" onClick={start} disabled={busy} className="btn-primary whitespace-nowrap !px-5 !py-2.5 text-sm">
          {label}
        </button>
      </div>

      {open &&
        createPortal(
          <div role="dialog" aria-modal aria-label={tr("Lưu album", "Save album")} className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-3 sm:items-center">
            <div className="w-full max-w-md rounded-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-stone-800 shadow-2xl">
              <p className="text-base font-bold">{title}</p>
              {phase.kind === "loading" && (
                <>
                  <p className="mt-2 text-sm text-stone-600">
                    {phase.of > 1 ? `${tr("Đợt", "Batch")} ${phase.batch + 1}/${phase.of} · ` : ""}
                    {tr(`Đang tải ${phase.done}/${phase.total} ảnh…`, `Downloading ${phase.done}/${phase.total} photos…`)}
                  </p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-rose-600 transition-[width]" style={{ width: `${(phase.done / Math.max(1, phase.total)) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-stone-500">{tr("Giữ màn hình mở cho tới khi xong.", "Keep the screen on until it finishes.")}</p>
                </>
              )}
              {phase.kind === "ready" && (
                <>
                  <p className="mt-2 text-sm text-stone-600">
                    {phase.of > 1 ? `${tr("Đợt", "Batch")} ${phase.batch + 1}/${phase.of}: ` : ""}
                    {tr(`${phase.files.length} ảnh đã sẵn sàng. Bấm nút dưới rồi chọn`, `${phase.files.length} photos are ready. Tap the button below, then choose`)}{" "}
                    <b>{tr(`“Lưu ${phase.files.length} hình ảnh”`, `“Save ${phase.files.length} Images”`)}</b> {tr("trong bảng chia sẻ.", "in the share sheet.")}
                  </p>
                  {phase.failed > 0 && <p className="mt-1 text-xs text-amber-700">{tr(`${phase.failed} ảnh chưa tải được, sẽ bỏ qua.`, `${phase.failed} photos could not be downloaded and will be skipped.`)}</p>}
                  <button type="button" onClick={shareReady} className="btn-primary mt-4 w-full !py-3">
                    <Icon name="save" /> {tr(`Lưu ${phase.files.length} ảnh vào app Ảnh`, `Save ${phase.files.length} photos to Photos`)}
                  </button>
                </>
              )}
              {phase.kind === "finished" && (
                <>
                  <p className="mt-2 text-sm text-emerald-700">
                    <Icon name="check" />{" "}
                    {platform === "desktop"
                      ? tr(`Đã tải file .zip gồm ${phase.saved} ảnh.`, `Downloaded a .zip with ${phase.saved} photos.`)
                      : platform === "android"
                        ? tr(`Đã tải ${phase.saved} ảnh, mở Thư viện ảnh hoặc Google Photos (mục Download) để xem.`, `Downloaded ${phase.saved} photos. Open your gallery or Google Photos (Download folder) to see them.`)
                        : tr(`Đã lưu ${phase.saved} ảnh vào app Ảnh.`, `Saved ${phase.saved} photos to Photos.`)}
                  </p>
                  {phase.failed > 0 && <p className="mt-1 text-xs text-amber-700">{tr(`${phase.failed} ảnh chưa tải được, bạn mở từng ảnh để tải lại.`, `${phase.failed} photos could not be downloaded; open them one by one to retry.`)}</p>}
                </>
              )}
              {phase.kind === "error" && <p className="mt-2 text-sm text-red-700">{phase.text}</p>}
              {platform === "android" && phase.kind === "loading" && phase.done <= 2 && (
                <p className="mt-2 text-xs text-stone-500">{tr("Nếu Chrome hỏi “Cho phép tải nhiều tệp”, hãy bấm Cho phép.", "If Chrome asks to allow multiple downloads, tap Allow.")}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  run.current++;
                  setPhase({ kind: "idle" });
                }}
                className="mt-3 w-full rounded-full py-2 text-sm font-semibold text-stone-500 hover:text-stone-800 disabled:opacity-40"
              >
                {phase.kind === "finished" || phase.kind === "error" ? tr("Đóng", "Close") : busy ? tr("Dừng lại", "Stop") : tr("Để sau", "Later")}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
