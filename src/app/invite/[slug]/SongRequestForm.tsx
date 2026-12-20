"use client";

import { useActionState } from "react";
import { HoneyPot } from "./HoneyPot";
import { submitSongRequest } from "@/app/actions/music";
import { FieldErrors } from "@/components/ui";
import type { FormState } from "@/lib/validation";
import { useInvLang, useInvText } from "@/templates/InvLang";

const noop = async (): Promise<FormState> => ({ message: "preview" });

/**
 * Khách gửi yêu cầu bài hát (Trạm phát nhạc). Gửi xong form trống lại để gửi tiếp bài khác, tên được giữ.
 * Không có `slug` (trang xem trước): form hiện đủ nhưng không gửi thật.
 */
export function SongRequestForm({ slug, guestName }: { slug?: string; guestName?: string }) {
  const [state, action, pending] = useActionState(slug ? submitSongRequest.bind(null, slug) : noop, {});
  const tx = useInvText();
  const lang = useInvLang();
  const e = state.errors ?? {};
  const v = state.values ?? {};

  const input =
    "w-full rounded-lg border border-[var(--muted)]/40 bg-transparent px-3 py-2 outline-none focus:border-[var(--accent)]";

  return (
    <form action={action} className="space-y-3" data-no-tap>
      <input type="hidden" name="lang" value={lang} />
      <HoneyPot />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm">{tx.yourName}</span>
          <input name="name" required maxLength={60} defaultValue={v.name ?? guestName} className={input} />
          <FieldErrors errors={e.name} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm">{tx.song}</span>
          <input
            name="song"
            required
            maxLength={120}
            placeholder={tx.songPlaceholder}
            defaultValue={state.ok ? "" : v.song}
            className={input}
          />
          <FieldErrors errors={e.song} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm">{tx.dedication}</span>
        <input
          name="message"
          maxLength={300}
          placeholder={tx.dedicationPlaceholder}
          defaultValue={state.ok ? "" : v.message}
          className={input}
        />
        <FieldErrors errors={e.message} />
      </label>

      {state.message && (
        <p className={`text-sm ${state.ok ? "text-center text-[var(--accent)]" : "text-red-600"}`}>{state.message === "preview" ? tx.previewNoSend : state.message}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full border border-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--surface)] disabled:opacity-60"
      >
        {pending ? tx.sending : state.ok ? tx.sendAnother : tx.sendRequest}
      </button>
    </form>
  );
}
