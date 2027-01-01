"use client";

import { useActionState, useRef } from "react";
import { HoneyPot } from "./HoneyPot";
import { submitWish } from "@/app/actions/wedding";
import { FieldErrors } from "@/components/ui";
import { useInvLang, useInvText } from "@/templates/InvLang";


export function WishForm({ slug, guestName }: { slug: string; guestName?: string }) {
  const [state, action, pending] = useActionState(submitWish.bind(null, slug), {});
  const message = useRef<HTMLTextAreaElement>(null);
  const tx = useInvText();
  const lang = useInvLang();
  /** Lời chúc gợi ý: bấm để điền nhanh rồi sửa tùy ý */
  const SUGGESTIONS = tx.wishIdeas;
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const input =
    "w-full rounded-lg border border-[var(--muted)]/40 bg-transparent px-3 py-2 outline-none focus:border-[var(--accent)]";

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={lang} />
      <HoneyPot />
      <input
        name="name"
        required
        maxLength={60}
        aria-label={tx.yourNamePlain} placeholder={tx.yourNamePlain}
        defaultValue={state.ok ? guestName : (v.name ?? guestName)}
        className={input}
      />
      <FieldErrors errors={e.name} />
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              if (message.current) message.current.value = s;
            }}
            className="rounded-full border border-[var(--accent)]/40 px-3 py-1 text-xs transition hover:bg-[var(--accent)] hover:text-[var(--surface)]"
          >
            {s}
          </button>
        ))}
      </div>
      <textarea
        ref={message}
        name="message"
        required
        maxLength={500}
        rows={3}
        placeholder={tx.wishPlaceholder}
        defaultValue={state.ok ? "" : v.message}
        className={input}
      />
      <FieldErrors errors={e.message} />
      {state.message && (
        <p className={`text-sm ${state.ok ? "text-[var(--accent)]" : "text-red-600"}`}>{state.message}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--surface)] transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? tx.sending : tx.sendWish}
      </button>
    </form>
  );
}
