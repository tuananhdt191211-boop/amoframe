"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Link cũ dạng /admin/settings#jamendo (trước khi chia tab): mở đúng tab chứa mục đó rồi cuộn tới */
const HASH_TAB: Record<string, string> = {
  "google-maps": "tich-hop",
  jamendo: "tich-hop",
  "google-drive": "tich-hop",
  "ten-mien": "tich-hop",
  ai: "ai",
};

export function HashTab({ current }: { current: string }) {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    const tab = HASH_TAB[hash];
    if (tab && tab !== current && !new URLSearchParams(window.location.search).has("tab")) {
      router.replace(`/admin/settings?tab=${tab}#${hash}`);
    }
  }, [current, router]);
  return null;
}
