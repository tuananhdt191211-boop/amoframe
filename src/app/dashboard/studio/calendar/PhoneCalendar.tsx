"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { setCalendarFeed } from "@/app/actions/booking";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

type Platform = "ios" | "android" | "other";

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}
const noop = () => () => {};
/** Nền tảng máy đang dùng; lúc render trên server là "other" (HTML khớp, đổi ngay sau khi hydrate) */
export function usePlatform(): Platform {
  return useSyncExternalStore(noop, detect, () => "other");
}

/**
 * Lưu MỘT lịch vào app Lịch của máy:
 *  - iPhone / iPad: mở file .ics → iOS hiện bảng "Thêm vào Lịch" (có nhắc trước 1 ngày và 2 giờ)
 *  - Android: Google Lịch (lịch của máy Android chính là tài khoản Google, tự đồng bộ xuống điện thoại)
 *  - Máy tính: tải file .ics (Lịch Mac, Outlook) kèm link Google Calendar
 */
export function PhoneCalendarButton({ icsHref, googleHref, variant = "link" }: { icsHref: string; googleHref: string; variant?: "button" | "link" }) {
  const p = usePlatform();
  const android = p === "android";
  const tr = useTr();
  const label = p === "ios" ? tr("Thêm vào Lịch iPhone", "Add to iPhone Calendar") : android ? tr("Thêm vào Google Lịch", "Add to Google Calendar") : tr("Tải về lịch máy (.ics)", "Download calendar file (.ics)");
  const main = (
    <a
      href={android ? googleHref : icsHref}
      {...(android ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={
        variant === "button"
          ? "inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-stone-800"
          : "text-sky-600 hover:underline"
      }
    >
      <Icon name="phone" /> {label}
    </a>
  );
  if (android) return main;
  return (
    <>
      {main}
      <a href={googleHref} target="_blank" rel="noopener noreferrer" className={variant === "button" ? "text-sm font-semibold text-sky-700 hover:underline" : "text-sky-600 hover:underline"}>
        + Google Calendar
      </a>
    </>
  );
}

/** Link đăng ký cả Lịch làm việc: app Lịch của máy tự tải lại, lịch mới / đổi giờ / hủy tự cập nhật */
export function CalendarSync({ initialToken, siteUrl }: { initialToken: string | null; siteUrl: string }) {
  const [token, setToken] = useState(initialToken);
  const tr = useTr();
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const p = usePlatform();
  const run = (mode: "on" | "reset" | "off") =>
    start(async () => {
      setToken((await setCalendarFeed(mode)).token);
      setCopied(false);
    });

  if (!token) {
    return (
      <div className="space-y-3 text-sm text-stone-600">
        <p>
          {tr(
            "Bật một lần, mọi lịch hẹn (kể cả lịch mới, đổi giờ, hủy) tự hiện trong app Lịch trên iPhone hoặc Google Lịch trên Android, có nhắc trước 1 ngày và 2 giờ.",
            "Turn it on once and every booking (new, rescheduled, cancelled) shows up in Calendar on iPhone or Google Calendar on Android, with reminders 1 day and 2 hours before.",
          )}
        </p>
        <button type="button" disabled={pending} onClick={() => run("on")} className="btn-primary !px-5 !py-2 text-sm">
          {pending ? tr("Đang bật…", "Turning on…") : tr("Bật đồng bộ lịch", "Turn on calendar sync")}
        </button>
      </div>
    );
  }

  const https = `${siteUrl}/api/lich/${token}.ics`;
  const webcal = https.replace(/^https?:\/\//, "webcal://");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const ios = (
    <a key="ios" href={webcal} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800">
      <Icon name="phone" /> {tr("Thêm vào Lịch iPhone", "Add to iPhone Calendar")}
    </a>
  );
  const android = (
    <a
      key="android"
      href={google}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 hover:ring-stone-400"
    >
      <Icon name="bot" /> {tr("Thêm vào Google Lịch (Android)", "Add to Google Calendar (Android)")}
    </a>
  );

  return (
    <div className="space-y-4 text-sm text-stone-600">
      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800 ring-1 ring-emerald-200">
        <Icon name="check" /> {tr("Đã bật. Bấm nút của máy bạn để đăng ký (chỉ cần làm một lần).", "On. Tap the button for your device to subscribe (only once).")}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">{p === "android" ? [android, ios] : [ios, android]}</div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-stone-500">
        <li>
          <b>iPhone:</b>{" "}
          {tr(
            "bấm nút → Đăng ký → Thêm. Lịch tự tải lại khoảng mỗi giờ (Cài đặt → Lịch → Tài khoản → Tìm nạp dữ liệu mới).",
            "tap the button → Subscribe → Add. It refreshes about every hour (Settings → Calendar → Accounts → Fetch New Data).",
          )}
        </li>
        <li>
          <b>Android:</b>{" "}
          {tr(
            "bấm nút, đăng nhập đúng tài khoản Google của máy → Thêm. Rồi trong app Google Lịch: Cài đặt → chọn lịch “Lịch làm việc” → bật Đồng bộ hóa. Google tự tải lại vài giờ một lần.",
            "tap the button, sign in with the phone's Google account → Add. Then in Google Calendar: Settings → pick the calendar → turn on Sync. Google refreshes every few hours.",
          )}
        </li>
        <li>{tr("Lịch chỉ đọc: thêm, sửa, hủy vẫn làm ở đây, điện thoại tự cập nhật theo.", "Read only: add, edit and cancel here; your phone follows.")}</li>
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(https).then(() => setCopied(true))}
          className="text-stone-700 hover:text-stone-900"
        >
          {copied ? tr("✓ Đã chép link", "✓ Link copied") : tr("Chép link (Outlook, máy tính)", "Copy link (Outlook, desktop)")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(tr("Đổi link mới? Link cũ ngừng chạy, các máy đã đăng ký phải đăng ký lại.", "Make a new link? The old one stops working and subscribed devices must subscribe again.")) && run("reset")}
          className="text-amber-700 hover:underline"
        >
          {tr("Đổi link", "New link")}
        </button>
        <button type="button" disabled={pending} onClick={() => confirm(tr("Tắt đồng bộ? Lịch trên điện thoại sẽ không cập nhật nữa.", "Turn off sync? Your phone calendar will stop updating.")) && run("off")} className="text-stone-500 hover:underline">
          {tr("Tắt", "Turn off")}
        </button>
      </div>
      <p className="text-xs text-stone-500">
        <Icon name="lock" /> {tr("Link có tên và số điện thoại khách: đừng gửi cho người khác. Lỡ gửi thì bấm “Đổi link”.", "The link contains client names and phone numbers: do not share it. If you did, tap “New link”.")}
      </p>
    </div>
  );
}
