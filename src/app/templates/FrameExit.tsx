"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { hrefIn, type SiteLang } from "@/lib/site-lang";

const subscribe = () => () => {};
const standalone = () => window.self === window.top;
const server = () => false;

export function FrameExit({ id, lang }: { id: string; lang: SiteLang }) {
  const visible = useSyncExternalStore(subscribe, standalone, server);
  if (!visible) return null;
  return (
    <Link replace href={hrefIn(lang, `/templates/${id}`)}
      className="fixed left-3 top-[calc(env(safe-area-inset-top)+12px)] z-[150] inline-flex min-h-11 items-center gap-1 rounded-full bg-white/95 px-4 text-sm font-semibold text-stone-900 shadow-md">
      <Icon name="back" /> {lang === "vi" ? "Quay lại" : "Back"}
    </Link>
  );
}
