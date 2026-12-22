import type { AppPush } from "@web/app-types";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { errorText, request } from "./api";
import { useInstallState } from "./install";

/**
 * Thông báo trên bản cài từ web (Web Push). App có service worker riêng (public/sw.js của mobile, phạm vi /studio-app/) nên
 * thông báo mang tên và biểu tượng Amoframe Studio, tách khỏi app Amoframe Thiệp trên cùng máy. Bản đóng gói iOS / Android chưa có.
 */
const SCOPE = "/studio-app/";
/** Người dùng tự tắt trên máy này: không tự bật lại */
const OFF = "studio-push-off";

export type PushState = "checking" | "none" | "install" | "off" | "on" | "denied";

const supported = () => Platform.OS === "web" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const bytes = (base64: string) => Uint8Array.from(atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** getRegistration trả cả bản của trang chính (phạm vi rộng hơn): chỉ nhận đúng bản của app này */
async function registration() {
  const reg = await navigator.serviceWorker.getRegistration(SCOPE);
  return reg && new URL(reg.scope).pathname === SCOPE ? reg : undefined;
}

async function activeRegistration() {
  const reg = (await registration()) ?? (await navigator.serviceWorker.register("/studio-app/sw.js", { scope: SCOPE, updateViaCache: "none" }));
  const worker = reg.installing ?? reg.waiting;
  if (!reg.active && worker) {
    await new Promise<void>((done) => {
      const check = () => worker.state === "activated" && done();
      worker.addEventListener("statechange", check);
      check();
    });
  }
  return reg;
}

async function subscribe() {
  const reg = await activeRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await request<AppPush>("GET", "/api/app/push");
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  }
  await request("POST", "/api/push/subscribe", { ...sub.toJSON(), app: "studio" });
}

/** Gỡ máy này khỏi danh sách nhận (tắt thông báo, hoặc đăng xuất) */
export async function disablePush() {
  if (!supported()) return;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return;
  await request("DELETE", "/api/push/subscribe", { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

export function usePush() {
  const install = useInstallState();
  const [state, setState] = useState<PushState>("checking");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async (): Promise<PushState> => {
      // iPhone chỉ cho app đã cài nhận thông báo; Safari thường không có PushManager
      if (!supported()) return Platform.OS === "web" && install === "ios" ? "install" : "none";
      if (Notification.permission === "denied") return "denied";
      if (Notification.permission !== "granted" || localStorage.getItem(OFF)) return "off";
      if (await (await registration())?.pushManager.getSubscription()) {
        // Gắn lại máy vào tài khoản đang đăng nhập
        await subscribe().catch(() => {});
        return "on";
      }
      // Máy đã cho phép Amoframe gửi thông báo từ trước: app đã cài thì tự bật, không hỏi lại
      if (install !== "installed") return "off";
      return subscribe().then(() => "on" as const, () => "off" as const);
    })()
      .catch(() => "none" as const)
      .then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, [install]);

  /** Phải gọi ngay trong cú chạm: iPhone chỉ hiện hộp xin phép khi đó */
  const enable = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      await subscribe();
      localStorage.removeItem(OFF);
      setState("on");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    localStorage.setItem(OFF, "1");
    await disablePush().catch(() => {});
    setState("off");
    setBusy(false);
  }, []);

  return { state, error, busy, enable, disable };
}
