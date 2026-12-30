"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { unlockAlbumWithPasscode, type StudioActionState } from "@/app/actions/studio";
import { SubmitButton } from "@/components/ui";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/** Màn khóa album PASSCODE: nhập đúng mã PIN thì server cấp cookie và trang tải lại với ảnh. */
export function PasscodeGate({ albumId, title, studioName }: { albumId: string; title: string; studioName: string }) {
  const router = useRouter();
  const tr = useTr();
  const [state, action] = useActionState<StudioActionState, FormData>(unlockAlbumWithPasscode.bind(null, albumId), {});

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  return (
    <div className="mx-auto max-w-sm rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-stone-200/70">
      <p className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl" aria-hidden>
        <Icon name="lock" />
      </p>
      <h1 className="mt-4 text-xl font-normal">{title}</h1>
      <p className="mt-1 text-sm text-stone-600">
        {tr("Album riêng của", "A private album by")} <b>{studioName}</b>. {tr("Nhập mã PIN được gửi cho bạn để xem ảnh.", "Enter the PIN you were given to see the photos.")}
      </p>
      <form action={action} className="mt-6 space-y-3">
        <input
          name="passcode"
          type="password"
          inputMode="text"
          autoComplete="off"
          required
          maxLength={32}
          placeholder={tr("Mã PIN", "PIN")}
          aria-label={tr("Mã PIN", "PIN")}
          className="field-input text-center text-lg tracking-[0.4em]"
          aria-invalid={!!state.error}
        />
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-700">{tr("Đã mở khóa, đang tải ảnh…", "Unlocked, loading photos…")}</p>}
        <SubmitButton className="w-full">{tr("Mở album", "Open album")}</SubmitButton>
      </form>
    </div>
  );
}
