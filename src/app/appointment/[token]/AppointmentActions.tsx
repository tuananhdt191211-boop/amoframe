"use client";

import { useActionState, useState, useTransition } from "react";
import { confirmAppointment, requestReschedule } from "@/app/actions/appointment";
import { APPOINTMENT_LIMITS } from "@/lib/appointment-rules";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/** "Tôi sẽ có mặt" + "Xin dời lịch" (mở form lời nhắn) */
export function AppointmentActions({ token, confirmed, canConfirm }: { token: string; confirmed: boolean; canConfirm: boolean }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [state, action, sending] = useActionState<FormState, FormData>(requestReschedule.bind(null, token), {});

  if (state.ok) {
    return <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">{state.message}</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {canConfirm &&
          (confirmed ? (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <Icon name="check" /> {tr("Bạn đã xác nhận sẽ có mặt", "You confirmed you'll be there")}
            </p>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const r = await confirmAppointment(token);
                  if (!r.ok) setError(r.error ?? tr("Chưa gửi được, thử lại", "Could not send, try again"));
                })
              }
              className="btn-primary px-5 py-2.5 text-sm"
            >
              <Icon name="checkCircle" /> {pending ? tr("Đang gửi…", "Sending…") : tr("Tôi sẽ có mặt", "I'll be there")}
            </button>
          ))}
        {!moving && (
          <button type="button" onClick={() => setMoving(true)} className="btn-secondary px-5 py-2.5 text-sm">
            <Icon name="calendar" /> {tr("Xin dời lịch", "Ask to reschedule")}
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {moving && (
        <form action={action} className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <label className="block">
            <span className="field-label">{tr("Bạn muốn dời sang khi nào, vì sao?", "When would you like to move it, and why?")}</span>
            <textarea
              name="note"
              rows={3}
              required
              maxLength={APPOINTMENT_LIMITS.rescheduleNote}
              defaultValue={(state.values as Record<string, string> | undefined)?.note ?? ""}
              placeholder={tr("VD: Nhà mình có việc, dời sang sáng Chủ nhật 12/1 được không ạ?", "E.g. Something came up, could we move to Sunday morning, Jan 12?")}
              className="field-input resize-y bg-white"
            />
          </label>
          {state.errors?.note && <p className="text-xs text-red-600">{state.errors.note[0]}</p>}
          {state.message && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}
          <div className="flex flex-wrap gap-2">
            <button disabled={sending} className="btn-primary px-5 py-2 text-sm">
              {sending ? tr("Đang gửi…", "Sending…") : tr("Gửi cho Studio", "Send to the Studio")}
            </button>
            <button type="button" onClick={() => setMoving(false)} className="px-3 py-2 text-sm font-semibold text-stone-500 hover:text-stone-800">
              {tr("Thôi", "Cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
