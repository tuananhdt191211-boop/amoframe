"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./MenuIcon";

/** Keep the editor mounted. Only the viewer gets a history entry, never the guest link. */
export function InvitationViewer({ src, title, back, className, children }: {
  src: string;
  title: string;
  back: string;
  className: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const panel = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new Event("amoframe:viewer"));
    panel.showModal();
    const onBack = () => setOpen(false);
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      panel.close();
      window.dispatchEvent(new Event("amoframe:viewer-closed"));
      document.body.style.overflow = previous;
    };
  }, [open]);

  function show() {
    if (open) return;
    window.history.pushState({ invitationViewer: src }, "");
    setOpen(true);
  }

  function close() {
    if (!open) return;
    setOpen(false);
    if (window.history.state?.invitationViewer === src) window.history.back();
  }

  return (
    <>
      <button type="button" onClick={show} className={className} aria-haspopup="dialog">
        {children}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onCancel={(event) => { event.preventDefault(); close(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-white p-0 text-stone-900 open:flex open:flex-col"
      >
        <div className="flex shrink-0 items-center border-b border-stone-200 px-3 pt-[env(safe-area-inset-top)] text-sm">
          <button type="button" onClick={close} className="inline-flex min-h-12 items-center gap-1 px-2 font-semibold">
            <Icon name="back" /> {back}
          </button>
          <span className="ml-auto truncate px-2 text-stone-500">{title}</span>
        </div>
        {open && <iframe title={title} src={src} allow="autoplay; fullscreen; clipboard-write" className="min-h-0 w-full flex-1 border-0" />}
      </dialog>
    </>
  );
}
