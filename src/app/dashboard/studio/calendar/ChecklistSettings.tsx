"use client";

import { useActionState } from "react";
import { saveAppointmentChecklist } from "@/app/actions/appointment";
import { APPOINTMENT_LIMITS, DEFAULT_CHECKLIST } from "@/lib/appointment-rules";
import type { FormState } from "@/lib/validation";
import { useTr } from "@/components/useSiteLang";

/** Việc khách cần chuẩn bị, hiện trên mọi link lịch hẹn ("Link cho khách") */
export function ChecklistSettings({ initial }: { initial: string }) {
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(saveAppointmentChecklist, {});
  const v = (state.values as Record<string, string> | undefined)?.checklist;
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="field-label">{tr("Khách cần chuẩn bị gì (mỗi dòng một ý)", "What clients should prepare (one per line)")}</span>
        <textarea name="checklist" rows={5} maxLength={APPOINTMENT_LIMITS.checklist} defaultValue={v ?? initial} placeholder={DEFAULT_CHECKLIST} className="field-input resize-y" />
        <span className="mt-1 block text-xs text-stone-500">
          {tr(
            `Để trống thì khách thấy danh sách gợi ý sẵn (như chữ mờ ở trên). Tối đa ${APPOINTMENT_LIMITS.checklistLines} dòng.`,
            `Leave empty to show the suggested list (the grey text above). Up to ${APPOINTMENT_LIMITS.checklistLines} lines.`,
          )}
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn-primary px-5 py-2 text-sm">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu danh sách", "Save list")}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
