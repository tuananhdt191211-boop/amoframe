"use client";

import { useSyncExternalStore } from "react";

/**
 * Trạng thái "có cài app được không", dùng chung cho mọi nút "Cài app".
 * Android/Chrome bắn sự kiện beforeinstallprompt (giữ lại để mở hộp cài khi khách bấm);
 * iPhone không có sự kiện này, khách tự thêm qua Safari → Chia sẻ → Thêm vào MH chính.
 */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: PromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function listenForInstall() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // tự hiện nút của mình thay cho thanh mặc định
    deferred = e as PromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

export type InstallState = "installed" | "prompt" | "ios" | "inapp" | "manual" | "server";

/**
 * Trình duyệt nằm trong app khác (bấm liên kết trong Zalo, Facebook, Messenger, Instagram, TikTok): không cài app được,
 * phải mở lại bằng Safari / Chrome.
 */
export function isInAppBrowser(ua: string) {
  return /\bZalo\b|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview/i.test(ua);
}

function snapshot(): InstallState {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // Đang chạy như app (PWA đã cài, app Google Play / App Store): không mời cài nữa
  if (installed || standalone || document.documentElement.hasAttribute("data-app")) return "installed";
  if (deferred) return "prompt";
  const ua = navigator.userAgent;
  if (isInAppBrowser(ua)) return "inapp";
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "manual";
}

/** "installed": đang mở trong app; "prompt": bấm là hiện hộp cài; "ios": cần hướng dẫn; "inapp": đang mở trong Zalo/Facebook…, phải chuyển sang trình duyệt; "manual": trình duyệt chưa hỗ trợ cài */
export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => "server",
  );
}

/** Mở hộp cài của Android/Chrome; true nếu khách đồng ý */
export async function promptInstall() {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  emit();
  return outcome === "accepted";
}
