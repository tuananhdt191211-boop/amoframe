"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState, useState, useTransition } from "react";
import { removeStudioDomain, saveStudioDomain, verifyStudioDomain, type DomainState } from "@/app/actions/studio";
import { useTr } from "@/components/useSiteLang";

export function DomainForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState<DomainState, FormData>(saveStudioDomain, {});
  const tr = useTr();
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input
        name="host"
        defaultValue={current}
        aria-label="album.tenstudio.vn" placeholder="album.tenstudio.vn"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        inputMode="url"
        required
        className="field-input min-w-0 flex-1"
      />
      <button className="btn-primary whitespace-nowrap" disabled={pending}>
        {pending ? tr("Đang lưu…", "Saving…") : current ? tr("Đổi tên miền", "Change domain") : tr("Lưu", "Save")}
      </button>
      {state.error && <p className="text-sm text-rose-600 sm:basis-full">{state.error}</p>}
    </form>
  );
}

export function DomainActions({ verified }: { verified: boolean }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  const [msg, setMsg] = useState<DomainState>({});
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn-primary whitespace-nowrap"
        disabled={pending}
        onClick={() => start(async () => setMsg(await verifyStudioDomain()))}
      >
        {pending ? tr("Đang kiểm tra DNS…", "Checking DNS…") : verified ? tr("Kiểm tra lại", "Check again") : tr("Kiểm tra & kích hoạt", "Check & activate")}
      </button>
      <button
        type="button"
        className="whitespace-nowrap rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100"
        disabled={pending}
        onClick={() => {
          if (confirm(tr("Gỡ tên miền riêng? Link cũ trên tên miền này sẽ ngừng hoạt động.", "Remove the custom domain? Links on it will stop working."))) start(() => removeStudioDomain());
        }}
      >
        {tr("Gỡ tên miền", "Remove domain")}
      </button>
      {msg.ok && <span className="text-sm font-semibold text-emerald-600"><Icon name="check" /> {tr("Đã kích hoạt", "Activated")}</span>}
    </div>
  );
}
