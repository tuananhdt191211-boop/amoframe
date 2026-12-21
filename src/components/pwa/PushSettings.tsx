"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { removePushDevice, sendTestPush, setPushType } from "@/app/actions/push";
import { PUSH_TYPES } from "@/lib/push-types";
import { InstallApp } from "./InstallApp";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { pushSupport, subscribeHere, type Support } from "./push-client";

/** `since`: ngày bật, đã định dạng ở server (tránh lệch múi giờ khi hydrate) */
type Device = { id: string; device: string | null; since: string };

const noop = () => () => {};

/**
 * Bật thông báo đẩy trên thiết bị đang dùng, chọn loại tin muốn nhận, gửi thử và gỡ thiết bị cũ.
 * Quyền thông báo chỉ xin được bên trong một cú bấm của người dùng (iPhone bắt buộc vậy).
 */
export function PushSettings({ publicKey, off, devices }: { publicKey: string; off: string[]; devices: Device[] }) {
  const router = useRouter();
  const tr = useTr();
  const sup = useSyncExternalStore(noop, pushSupport, () => "server" as Support);
  const [here, setHere] = useState<"checking" | "on" | "off" | "denied">("checking");
  const [offSet, setOffSet] = useState(() => new Set(off));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startBusy] = useTransition();

  useEffect(() => {
    if (sup !== "ok") return;
    let alive = true;
    (async () => {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (!alive) return;
      setHere(Notification.permission === "denied" ? "denied" : sub ? "on" : "off");
    })().catch(() => alive && setHere("off"));
    return () => {
      alive = false;
    };
  }, [sup]);

  const enable = () =>
    startBusy(async () => {
      setMsg(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setHere(perm === "denied" ? "denied" : "off");
          setMsg({ ok: false, text: tr("Bạn chưa cho phép thông báo.", "You have not allowed notifications.") });
          return;
        }
        await subscribeHere(publicKey, tr("Không lưu được", "Could not save"));
        setHere("on");
        setMsg({ ok: true, text: tr("Đã bật thông báo trên thiết bị này.", "Notifications are on for this device.") });
        router.refresh();
      } catch (e) {
        setMsg({ ok: false, text: e instanceof Error ? e.message : tr("Không bật được thông báo", "Could not turn on notifications") });
      }
    });

  const disable = () =>
    startBusy(async () => {
      setMsg(null);
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      setHere("off");
      router.refresh();
    });

  const test = () =>
    startBusy(async () => {
      const r = await sendTestPush();
      setMsg(r.ok ? { ok: true, text: tr("Đã gửi. Thông báo sẽ hiện trong vài giây.", "Sent. The notification will show up in a few seconds.") } : { ok: false, text: r.error ?? tr("Chưa gửi được", "Could not send") });
    });

  const toggle = (key: string, on: boolean) => {
    setOffSet((cur) => {
      const next = new Set(cur);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
    setPushType(key, on).catch(() => setMsg({ ok: false, text: tr("Chưa lưu được, thử lại", "Could not save, try again") }));
  };

  return (
    <div className="space-y-5">
      {/* Thiết bị đang dùng */}
      <div className="rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50 p-4 ring-1 ring-rose-100">
        {sup === "server" || (sup === "ok" && here === "checking") ? (
          <p className="text-sm text-stone-500">{tr("Đang kiểm tra thiết bị…", "Checking this device…")}</p>
        ) : sup === "ios-browser" ? (
          <div className="space-y-3 text-sm text-stone-700">
            <p>
              <b>{tr("iPhone chỉ nhận thông báo khi đã cài app", "iPhone only gets notifications from an installed app")}</b>{" "}
              {tr(
                "lên màn hình chính (iOS 16.4 trở lên). Cài xong, mở app từ biểu tượng rồi quay lại trang này để bật.",
                "on the Home Screen (iOS 16.4 or later). Once installed, open the app from its icon and come back to this page to turn them on.",
              )}
            </p>
            <InstallApp
              render={(open, label) => (
                <button type="button" onClick={open} className="btn-primary px-4 py-2 text-sm">
                  <Icon name="install" /> {label}
                </button>
              )}
            />
          </div>
        ) : sup === "none" ? (
          <p className="text-sm text-stone-600">{tr("Trình duyệt này chưa hỗ trợ thông báo. Hãy dùng Chrome trên Android, hoặc app đã cài trên iPhone.", "This browser does not support notifications. Use Chrome on Android, or the installed app on iPhone.")}</p>
        ) : here === "denied" ? (
          <p className="text-sm text-stone-700">
            <b>{tr("Thông báo đang bị chặn.", "Notifications are blocked.")}</b> {tr("Mở cài đặt trang (biểu tượng", "Open the site settings (the")} <Icon name="lock" />{" "}
            {tr(
              "cạnh địa chỉ web, hoặc Cài đặt → Thông báo → app) và cho phép, rồi tải lại trang.",
              "icon next to the address, or Settings → Notifications → the app), allow them, then reload the page.",
            )}
          </p>
        ) : here === "on" ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-sm font-semibold text-emerald-700">✓ {tr("Thiết bị này đang nhận thông báo", "This device gets notifications")}</p>
            <button type="button" onClick={test} disabled={busy} className="btn-secondary px-4 py-1.5 text-sm">
              {tr("Gửi thử", "Send a test")}
            </button>
            <button type="button" onClick={disable} disabled={busy} className="px-2 py-1.5 text-sm font-semibold text-stone-500 hover:text-rose-600">
              {tr("Tắt", "Turn off")}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-sm text-stone-700">{tr("Nhận tin ngay trên màn hình khóa, kể cả khi đã đóng app.", "Get alerts on the lock screen, even when the app is closed.")}</p>
            <button type="button" onClick={enable} disabled={busy} className="btn-primary px-5 py-2 text-sm">
              {busy ? tr("Đang bật…", "Turning on…") : tr("Bật thông báo", "Turn on notifications")}
            </button>
          </div>
        )}
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
      </div>

      {/* Loại tin */}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-stone-800">{tr("Nhận thông báo khi", "Notify me about")}</legend>
        <ul className="divide-y divide-stone-100 rounded-2xl ring-1 ring-stone-200">
          {PUSH_TYPES.map((t) => {
            const on = !offSet.has(t.key);
            return (
              <li key={t.key}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                  <span className="text-xl" aria-hidden>
                    <Icon name={t.icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-stone-900">{tr(t.label, t.en)}</span>
                    <span className="block text-xs text-stone-500">{tr(t.hint, t.hintEn)}</span>
                  </span>
                  <input type="checkbox" checked={on} onChange={(e) => toggle(t.key, e.target.checked)} className="peer sr-only" />
                  <span
                    aria-hidden
                    className="relative h-6 w-11 shrink-0 rounded-full bg-stone-300 transition peer-checked:bg-rose-500 peer-focus-visible:ring-2 peer-focus-visible:ring-rose-300 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {/* Thiết bị đã bật */}
      {devices.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-stone-800">{tr("Thiết bị đang nhận", "Devices receiving")} ({devices.length})</p>
          <ul className="space-y-2">
            {devices.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2 text-sm">
                <span aria-hidden><Icon name="phone" /></span>
                <span className="min-w-0 flex-1 truncate">
                  {d.device ?? tr("Thiết bị", "Device")} <span className="text-xs text-stone-500">· {tr("bật từ", "since")} {d.since}</span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => startBusy(async () => void (await removePushDevice(d.id)))}
                  className="text-xs font-semibold text-stone-500 hover:text-rose-600"
                >
                  {tr("Gỡ", "Remove")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
