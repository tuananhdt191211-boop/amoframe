"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { clearFinished, getUploads, getUploadsServer, subscribeUploads } from "./upload-queue";

/**
 * Ô tiến độ nổi của hàng đợi tải ảnh Studio (upload-queue): hiện ở mọi trang khi đang có ảnh tải ngầm,
 * thu gọn được, bấm mở album; tải xong thì báo kết quả và có nút đóng. Không có gì trong hàng đợi thì không vẽ gì.
 */
export function UploadDock() {
  const tr = useTr();
  const path = usePathname();
  const tasks = useSyncExternalStore(subscribeUploads, getUploads, getUploadsServer);
  const [open, setOpen] = useState(false);
  if (!tasks.length) return null;

  const active = tasks.filter((t) => t.status === "wait" || t.status === "up");
  const done = tasks.filter((t) => t.status === "done" || t.status === "skip").length;
  const failed = tasks.filter((t) => t.status === "error").length;
  const current = tasks.find((t) => t.status === "up");
  const pct = Math.round(((done + failed + (current?.pct ?? 0) / 100) / tasks.length) * 100);
  const albums = [...new Map(tasks.map((t) => [t.albumId, t.albumTitle])).entries()];
  // Đang đứng ở trang album đó: danh sách chi tiết đã có ngay trên trang, ô nổi chỉ cần gọn
  const onAlbumPage = albums.length === 1 && path === `/dashboard/studio/${albums[0][0]}`;
  if (onAlbumPage && active.length) return null;

  return (
    <div className="above-tabbar fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-stone-200" role="status" aria-live="polite">
      <div className="flex items-center gap-3 p-3">
        <span className={`grid h-9 w-9 shrink-0 place-content-center rounded-full ${active.length ? "bg-rose-50 text-rose-500" : failed ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"}`} aria-hidden>
          <Icon name={active.length ? "upload" : failed ? "warning" : "check"} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-stone-900">
            {active.length
              ? tr(`Đang tải ảnh lên ${done + failed}/${tasks.length}`, `Uploading ${done + failed}/${tasks.length}`)
              : failed
                ? tr(`Xong, ${failed} ảnh lỗi`, `Done, ${failed} failed`)
                : tr(`Đã tải xong ${done} ảnh`, `${done} photos uploaded`)}
          </p>
          <p className="truncate text-xs text-stone-500">{albums.map(([, title]) => title || tr("Album", "Album")).join(", ")}</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100" aria-expanded={open}>
          {open ? tr("Thu gọn", "Less") : tr("Chi tiết", "Details")}
        </button>
        {!active.length && (
          <button type="button" onClick={clearFinished} aria-label={tr("Đóng", "Close")} className="shrink-0 rounded-full px-2 py-1 text-lg leading-none text-stone-400 hover:bg-stone-100">
            ×
          </button>
        )}
      </div>
      {active.length > 0 && (
        <div className="h-1 bg-stone-100">
          <div className="h-full bg-rose-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      )}
      {open && (
        <div className="max-h-64 overflow-y-auto border-t border-stone-100 p-2">
          <ul className="space-y-1 text-xs">
            {tasks.map((t) => (
              <li key={t.id} className="rounded-lg bg-stone-50 px-2.5 py-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{t.name}</span>
                  <span className={`shrink-0 font-semibold ${t.status === "done" ? "text-emerald-700" : t.status === "error" ? "text-red-600" : "text-stone-500"}`}>
                    {t.status === "up"
                      ? `${t.pct ?? 0}%`
                      : t.status === "done"
                        ? tr("Xong", "Done")
                        : t.status === "skip"
                          ? tr("Đã có", "Already in")
                          : t.status === "error"
                            ? tr("Lỗi", "Error")
                            : tr("Chờ", "Waiting")}
                  </span>
                </div>
                {t.status === "error" && t.error && <p className="mt-0.5 break-words text-red-600">{t.error}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            {albums.map(([id, title]) => (
              <Link key={id} href={`/dashboard/studio/${id}`} className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200">
                {tr("Mở album", "Open album")} {title} →
              </Link>
            ))}
          </div>
        </div>
      )}
      {active.length > 0 && !open && (
        <p className="border-t border-stone-100 px-3 py-1.5 text-[11px] text-stone-500">{tr("Cứ dùng web bình thường, đừng đóng tab hay tải lại trang.", "Keep using the site; don't close the tab or reload.")}</p>
      )}
    </div>
  );
}
