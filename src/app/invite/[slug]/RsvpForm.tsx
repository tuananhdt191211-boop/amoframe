"use client";

import { useActionState } from "react";
import { HoneyPot } from "./HoneyPot";
import { submitRsvp } from "@/app/actions/wedding";
import { FieldErrors } from "@/components/ui";
import { useInvLang, useInvText } from "@/templates/InvLang";

const OPTIONS = ["ATTENDING", "MAYBE", "DECLINED"] as const;

/** Form RSVP dùng màu của mẫu thiệp qua các biến CSS --accent, --text... */
export function RsvpForm({
  slug,
  guestName,
  guestToken,
  closed,
  events = [],
  replyBy,
}: {
  slug: string;
  guestName?: string;
  guestToken?: string;
  /** Đã đóng: lễ cưới đã qua ("past") hay chủ thiệp đã chốt danh sách ("early") */
  closed?: "past" | "early" | null;
  /** Các lễ khách được mời khi thiệp có nhiều lễ; rỗng = thiệp một lễ, không hỏi */
  events?: { id: string; title: string; when: string }[];
  /** Hạn trả lời chủ thiệp đặt, đã viết theo ngôn ngữ thiệp */
  replyBy?: string;
}) {
  const [state, action, pending] = useActionState(submitRsvp.bind(null, slug), {});
  const tx = useInvText();
  const lang = useInvLang();
  const e = state.errors ?? {};
  const v = state.values ?? {};

  if (closed) {
    return <p className="py-6 text-center text-[var(--muted)]">{closed === "early" ? tx.rsvpClosedEarly : tx.rsvpClosed}</p>;
  }

  if (state.ok) {
    return <p className="py-6 text-center text-lg text-[var(--accent)]">{state.message}</p>;
  }

  const input =
    "w-full rounded-lg border border-[var(--muted)]/40 bg-transparent px-3 py-2 outline-none focus:border-[var(--accent)]";

  return (
    <form action={action} className="group/rsvp space-y-4">
      {replyBy && (
        <p className="text-center text-sm text-[var(--muted)]">
          {tx.rsvpBy} <span className="whitespace-nowrap">{replyBy}</span>
        </p>
      )}
      {guestToken && <input type="hidden" name="k" value={guestToken} />}
      <input type="hidden" name="lang" value={lang} />
      <HoneyPot />
      <label className="block">
        <span className="mb-1 block text-sm">{tx.fullName}</span>
        <input name="name" required maxLength={80} defaultValue={v.name ?? guestName} className={input} />
        <FieldErrors errors={e.name} />
      </label>

      <fieldset>
        <legend className="mb-1 text-sm">{tx.willYouCome}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {OPTIONS.map((value) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="attendance"
                value={value}
                required
                defaultChecked={v.attendance === value}
                className="peer sr-only"
              />
              <span className="block rounded-lg border border-[var(--muted)]/40 px-3 py-2 text-center text-sm transition peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-checked:text-[var(--surface)]">
                {tx.rsvpOptions[value]}
              </span>
            </label>
          ))}
        </div>
        <FieldErrors errors={e.attendance} />
      </fieldset>

      {events.length === 1 && <input type="hidden" name="events" value={events[0].id} />}
      {events.length > 1 && (
        <fieldset className="group-has-[input[value=DECLINED]:checked]/rsvp:hidden">
          <legend className="mb-1 text-sm">{tx.whichEvents}</legend>
          <input type="hidden" name="askEvents" value="1" />
          <div className="space-y-2">
            {events.map((ev) => (
              <label key={ev.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--muted)]/40 px-3 py-2 text-left transition has-checked:border-[var(--accent)]">
                <input
                  type="checkbox"
                  name="events"
                  value={ev.id}
                  defaultChecked={(v.events ?? "").split(",").includes(ev.id)}
                  className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                />
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold">{ev.title}</span>
                  <span className="block text-xs text-[var(--muted)]">{ev.when}</span>
                </span>
              </label>
            ))}
          </div>
          <FieldErrors errors={e.events} />
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm">{tx.partySize}</span>
          <input
            name="guestCount"
            type="number"
            min={1}
            max={20}
            defaultValue={v.guestCount ?? "1"}
            className={input}
          />
          <FieldErrors errors={e.guestCount} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm">{tx.phone}</span>
          <input name="phone" type="tel" maxLength={20} defaultValue={v.phone} className={input} />
          <FieldErrors errors={e.phone} />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm">{tx.noteForCouple}</span>
        <textarea name="note" rows={3} maxLength={500} defaultValue={v.note} className={input} />
      </label>

      {state.message && <p className="text-sm text-red-600">{state.message}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--surface)] transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? tx.sending : tx.sendRsvp}
      </button>
    </form>
  );
}
