"use client";

import { useState, useTransition } from "react";
import { appointmentLink, resolveReschedule } from "@/app/actions/appointment";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

async function copyText(text: string, ask: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    prompt(ask, text);
    return false;
  }
}

/**
 * "Link cho khách": tạo (lần đầu) link lịch hẹn và chép sẵn tin nhắn Zalo kèm link, để khách xem giờ,
 * địa điểm, việc cần chuẩn bị, bấm xác nhận có mặt hoặc xin dời lịch.
 */
export function AppointmentLinkButton({ id, intro }: { id: string; intro: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "copied" | string>("idle");
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await appointmentLink(id);
            if (!r.ok) return setState(r.error);
            const text = `${intro}\n${tr("Xem chi tiết, việc cần chuẩn bị và xác nhận giúp mình nhé:", "Details, what to prepare, and please confirm here:")} ${r.url}`;
            await copyText(text, tr("Sao chép tin nhắn này:", "Copy this message:"));
            setState("copied");
            setTimeout(() => setState("idle"), 2500);
          })
        }
        className="text-sky-700 hover:text-sky-900 disabled:opacity-50"
      >
        <Icon name="link" /> {state === "copied" ? tr("Đã chép tin nhắn + link", "Message + link copied") : tr("Link cho khách", "Client link")}
      </button>
      {state !== "idle" && state !== "copied" && <span className="text-red-600">{state}</span>}
    </span>
  );
}

/** Khách xin dời lịch: hiện lời nhắn, thợ bấm "Đã xử lý" sau khi liên hệ (đổi giờ thì sửa lịch) */
export function RescheduleNotice({ id, note, at }: { id: string; note: string; at: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  return (
    <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
      <p className="font-semibold">
        <Icon name="calendar" /> {tr("Khách xin dời lịch", "Client asked to reschedule")} <span className="font-normal text-amber-700">· {at}</span>
      </p>
      <p className="mt-0.5 whitespace-pre-line">“{note}”</p>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => resolveReschedule(id))}
        className="mt-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
      >
        {tr("Đã xử lý", "Handled")}
      </button>
    </div>
  );
}
