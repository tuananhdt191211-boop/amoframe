"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { cancelWaiting, clearFinished, getOffline, getOfflineServer, getUploads, getUploadsServer, retryFailed, subscribeUploads } from "./upload-queue";
import { taskLabel, taskTone } from "./upload-labels";

/**
 * Ô tiến độ nổi của hàng đợi tải ảnh Studio (upload-queue): hiện ở mọi trang khi có ảnh trong hàng đợi.
 * Luôn cho biết đang ở đâu: ảnh nào đang tải (phần trăm / máy chủ đang xử lý / mạng chậm), số xong / chờ / lỗi,
 * mất mạng thì báo đang chờ có mạng; ảnh lỗi bấm thử lại; tải xong báo kết quả và có nút đóng.
 */
export function UploadDock() {
  const tr = useTr();
  const tasks = useSyncExternalStore(subscribeUploads, getUploads, getUploadsServer);
  const offline = useSyncExternalStore(subscribeUploads, getOffline, getOfflineServer);
  const [open, setOpen] = useState(false);
  if (!tasks.length) return null;

  const sending = tasks.filter((t) => t.status === "up");
  // Ba ảnh tải cùng lúc: hiện ảnh đang chậm trước, không thì ảnh gần xong nhất
  const current = sending.find((t) => t.stalled) ?? [...sending].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0];
  const waiting = tasks.filter((t) => t.status === "wait").length;
  const done = tasks.filter((t) => t.status === "done" || t.status === "skip").length;
  const failed = tasks.filter((t) => t.status === "error").length;
  const active = !!current || waiting > 0;
  const pct = Math.round(((done + failed + sending.reduce((n, t) => n + (t.pct ?? 0), 0) / 100) / tasks.length) * 100);
  const albums = [...new Map(tasks.map((t) => [t.albumId, t.albumTitle])).entries()];
  const position = done + failed + sending.length;

  return (
    <div data-upload-dock={active || failed ? "busy" : "done"} className="above-tabbar fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-stone-200" role="status" aria-live="polite">
      <div className="flex items-center gap-3 p-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-content-center rounded-full ${
            offline || current?.stalled ? "bg-amber-50 text-amber-600" : active ? "bg-rose-50 text-rose-500" : failed ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
          }`}
          aria-hidden
        >
          <Icon name={offline || current?.stalled || (!active && failed) ? "warning" : active ? "upload" : "check"} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-stone-900">
            {active
              ? tr(`Đang tải ảnh ${position}/${tasks.length} · ${pct}%`, `Uploading ${position}/${tasks.length} · ${pct}%`)
              : failed
                ? tr(`Xong ${done} ảnh, ${failed} ảnh lỗi`, `${done} done, ${failed} failed`)
                : tr(`Đã tải xong ${done} ảnh`, `${done} photos uploaded`)}
          </p>
          <p className="truncate text-xs text-stone-500">{albums.map(([, title]) => title || tr("Album", "Album")).join(", ")}</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100" aria-expanded={open}>
          {open ? tr("Thu gọn", "Less") : tr("Hàng chờ", "Queue")}
        </button>
        {!active && (
          <button type="button" onClick={clearFinished} aria-label={tr("Đóng", "Close")} className="shrink-0 rounded-full px-2 py-1 text-lg leading-none text-stone-400 hover:bg-stone-100">
            ×
          </button>
        )}
      </div>

      {active && (
        <div className="h-1 bg-stone-100">
          <div className={`h-full transition-[width] duration-500 ${offline || current?.stalled ? "bg-amber-400" : "bg-rose-500"}`} style={{ width: `${pct}%` }} />
        </div>
      )}

      {/* Ảnh đang tải + trạng thái (luôn hiện, kể cả khi thu gọn) */}
      {(current || offline) && (
        <div className="border-t border-stone-100 px-3 py-2 text-xs">
          {offline ? (
            <p className="font-semibold text-amber-700">{tr("Mất mạng: hàng chờ tạm dừng, có mạng lại sẽ tự tải tiếp.", "Offline: the queue is paused and resumes when you're back online.")}</p>
          ) : (
            current && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-stone-700">{current.name}</span>
                  <span className={`shrink-0 font-semibold ${taskTone(current)}`}>{taskLabel(current, tr)}</span>
                </div>
                {current.stalled && (
                  <p className="mt-1 text-amber-700">
                    {tr(
                      "Ảnh này lâu chưa nhích. Hàng chờ sẽ tự thử lại; bạn có thể kiểm tra mạng (Wi-Fi / 4G).",
                      "This photo hasn't moved for a while. It will retry by itself; check your Wi-Fi / mobile data.",
                    )}
                  </p>
                )}
              </>
            )
          )}
          <p className="mt-1 text-stone-400">
            {tr(`Xong ${done} · Chờ ${waiting} · Lỗi ${failed}`, `Done ${done} · Waiting ${waiting} · Failed ${failed}`)}
          </p>
        </div>
      )}

      {failed > 0 && !active && (
        <div className="border-t border-stone-100 px-3 py-2">
          <button type="button" onClick={() => retryFailed()} className="w-full rounded-full bg-rose-50 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
            {tr(`Thử lại ${failed} ảnh lỗi`, `Retry ${failed} failed`)}
          </button>
        </div>
      )}

      {open && (
        <div className="max-h-64 overflow-y-auto border-t border-stone-100 p-2">
          <ul className="space-y-1 text-xs">
            {tasks.map((t, i) => (
              <li key={t.id} className={`rounded-lg px-2.5 py-1.5 ${t.status === "up" ? "bg-rose-50/70 ring-1 ring-rose-100" : "bg-stone-50"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    <span className="mr-1 tabular-nums text-stone-400">{i + 1}.</span>
                    {t.name}
                  </span>
                  <span className={`shrink-0 font-semibold ${taskTone(t)}`}>{taskLabel(t, tr)}</span>
                </div>
                {t.status === "error" && t.error && <p className="mt-0.5 break-words text-red-600">{t.error}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            {waiting > 0 && (
              <button type="button" onClick={() => cancelWaiting()} className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                {tr(`Dừng, bỏ ${waiting} ảnh đang chờ`, `Stop, drop ${waiting} waiting`)}
              </button>
            )}
            {albums.map(([id, title]) => (
              <Link key={id} href={`/dashboard/studio/${id}`} className="rounded-md bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200">
                {tr("Mở album", "Open album")} {title} <Icon name="arrowRight" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {active && !open && !offline && !current?.stalled && (
        <p className="border-t border-stone-100 px-3 py-1.5 text-[11px] text-stone-500">{tr("Cứ dùng web bình thường, đừng đóng tab hay tải lại trang.", "Keep using the site; don't close the tab or reload.")}</p>
      )}
    </div>
  );
}
