import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * Cài bản web của app lên màn hình chính. Android / Chrome cho mở hộp cài (public/index.html giữ sự kiện lại),
 * iPhone phải tự thêm qua Safari. Bản iOS / Android đóng gói luôn là "installed".
 */
type PromptEvent = Event & { prompt: () => Promise<void> };
type Win = Window & { __installPrompt?: PromptEvent | null };
export type InstallState = "installed" | "prompt" | "ios" | "inapp" | "manual";

const EVENTS = ["installready", "appinstalled"];
let installed = false;

function snapshot(): InstallState {
  if (Platform.OS !== "web" || installed) return "installed";
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone) return "installed";
  if ((window as Win).__installPrompt) return "prompt";
  const ua = navigator.userAgent;
  if (/\bZalo\b|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview/i.test(ua)) return "inapp";
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : "manual";
}

function subscribe(cb: () => void) {
  if (Platform.OS !== "web") return () => {};
  const on = (e: Event) => {
    if (e.type === "appinstalled") installed = true;
    cb();
  };
  EVENTS.forEach((n) => window.addEventListener(n, on));
  return () => EVENTS.forEach((n) => window.removeEventListener(n, on));
}

export const useInstallState = () => useSyncExternalStore(subscribe, snapshot, () => "installed" as const);

/** Mỗi sự kiện chỉ mở được hộp cài một lần */
export async function promptInstall() {
  const w = window as Win;
  const e = w.__installPrompt;
  w.__installPrompt = null;
  window.dispatchEvent(new Event("installready"));
  await e?.prompt();
}
