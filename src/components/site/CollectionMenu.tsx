"use client";

import Link from "next/link";
import { useRef } from "react";
import type { SiteLang } from "@/lib/site-lang";
import { SiteLangSwitch } from "./SiteLangSwitch";

export function CollectionMenu({ links, lang, className }: { links: [string, string][]; lang: SiteLang; className: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <div className={className}>
      <button type="button" className="lx-menu-trigger" aria-label={lang === "vi" ? "Mở menu" : "Open menu"} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M2 6h20M2 12h20M2 18h14" />
        </svg>
      </button>
      <dialog ref={ref} className="lx-menu" aria-label="Menu" onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="p-6">
          <div className="mb-5 flex items-center justify-between">
            <SiteLangSwitch lang={lang} />
            <button className="lx-menu-trigger text-3xl" type="button" aria-label={lang === "vi" ? "Đóng" : "Close"} onClick={close}>×</button>
          </div>
          <nav>
            {links.map(([href, label]) => (
              <Link href={href} key={href} onClick={close} prefetch={false}>
                {label}<span aria-hidden>↗</span>
              </Link>
            ))}
          </nav>
        </div>
      </dialog>
    </div>
  );
}
