"use client";
/* eslint-disable @next/next/no-img-element -- xem trước ảnh vừa chọn bằng object URL */

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { submitVendorClaim } from "@/app/actions/vendor-claims";
import { CLAIM_LIMITS, CLAIM_ROLES } from "@/lib/vendors";
import type { FormState } from "@/lib/validation";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

type Proof = { key: string; preview: string };

function Field({ label, error, hint, children }: { label: string; error?: string[]; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {error?.length ? <span className="mt-1 block text-xs text-red-600">{error[0]}</span> : hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

/** Form nhận trang: liên hệ đối chiếu, link chính thức, ảnh chứng minh (riêng tư, chỉ admin xem) */
export function ClaimForm({ slug, defaultName }: { slug: string; defaultName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitVendorClaim.bind(null, slug), {});
  const v = state.values as Record<string, string> | undefined;
  const e = state.errors ?? {};
  const tr = useTr();
  const en = useSiteLang() === "en";
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploadError(null);
    setUploading(true);
    for (const file of [...files].slice(0, CLAIM_LIMITS.images - proofs.length)) {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/dich-vu-cuoi/claim-images", { method: "POST", body }).catch(() => null);
      const json = (await res?.json().catch(() => null)) as { key?: string; error?: string } | null;
      if (!res?.ok || !json?.key) {
        setUploadError(json?.error ?? tr("Không tải được ảnh, thử lại", "Could not upload the photo, try again"));
        break;
      }
      setProofs((p) => [...p, { key: json.key!, preview: URL.createObjectURL(file) }]);
    }
    setUploading(false);
  }

  if (state.ok)
    return (
      <div className="py-6 text-center">
        <p className="text-4xl"><Icon name="checkCircle" /></p>
        <p className="mt-3 font-semibold text-stone-900">{state.message}</p>
      </div>
    );

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-5"
    >
      {state.message && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.message}</p>}
      <input type="hidden" name="proofKeys" value={proofs.map((p) => p.key).join(",")} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("Họ tên của bạn", "Your full name")} error={e.contactName}>
          <input name="contactName" defaultValue={v?.contactName ?? defaultName} required maxLength={80} className="field-input" />
        </Field>
        <Field label={tr("Vai trò", "Your role")} error={e.roleInBusiness}>
          <select name="roleInBusiness" defaultValue={v?.roleInBusiness ?? "chu"} className="field-input">
            {CLAIM_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {en ? r.en : r.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field
        label={tr("Số điện thoại / Zalo để đối chiếu", "Phone / Zalo for verification")}
        error={e.contactPhone}
        hint={tr("Nên là số đang ghi trên biển hiệu, Fanpage hoặc Google Maps của cơ sở", "Ideally the number on the shop sign, Fanpage or Google Maps listing")}
      >
        <input name="contactPhone" defaultValue={v?.contactPhone} required inputMode="tel" className="field-input" placeholder="0901234567" />
      </Field>
      <Field
        label={tr("Link Fanpage / website chính thức", "Official Fanpage / website link")}
        error={e.officialUrl}
        hint={tr("Bạn cần quản trị được trang này (chúng tôi có thể nhắn tin xác minh qua đó)", "You must be able to manage this page (we may message you there to verify)")}
      >
        <input name="officialUrl" defaultValue={v?.officialUrl} maxLength={300} className="field-input" placeholder="facebook.com/tenstudio" />
      </Field>

      <div>
        <span className="field-label">
          {tr(`Ảnh chứng minh (không bắt buộc, tối đa ${CLAIM_LIMITS.images})`, `Proof images (optional, up to ${CLAIM_LIMITS.images})`)}
        </span>
        <p className="mt-0.5 text-xs text-stone-500">
          {tr(
            "Giấy phép kinh doanh, ảnh bạn tại cửa hàng, ảnh màn hình quyền quản trị Fanpage… Chỉ đội duyệt xem được.",
            "Business licence, a photo of you at the shop, a screenshot of your Fanpage admin rights… Only our review team sees them.",
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {proofs.map((p) => (
            <div key={p.key} className="relative h-20 w-20 overflow-hidden rounded-xl ring-1 ring-stone-200">
              <img src={p.preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setProofs((list) => list.filter((x) => x.key !== p.key))}
                className="absolute right-1 top-1 grid h-6 w-6 place-content-center rounded-full bg-black/60 text-xs text-white"
                aria-label={tr("Bỏ ảnh", "Remove photo")}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
          {proofs.length < CLAIM_LIMITS.images && (
            <label className="grid h-20 w-20 cursor-pointer place-content-center rounded-xl border-2 border-dashed border-stone-300 text-center text-xs font-semibold text-stone-500 hover:border-rose-300">
              {uploading ? tr("Đang tải…", "Uploading…") : tr("＋ Ảnh", "＋ Photo")}
              <input type="file" accept="image/*" multiple className="sr-only" disabled={uploading} onChange={(ev) => void upload(ev.target.files)} />
            </label>
          )}
        </div>
        {(uploadError || e.proofKeys) && <p className="mt-1 text-xs text-red-600">{uploadError ?? e.proofKeys![0]}</p>}
      </div>

      <Field label={tr("Ghi chú cho đội duyệt", "Note for the review team")} error={e.proofNote}>
        <textarea name="proofNote" defaultValue={v?.proofNote} rows={3} maxLength={CLAIM_LIMITS.note} className="field-input resize-y" placeholder={tr("VD: Tôi là chủ studio từ 2019, có thể gọi video tại cửa hàng để xác minh.", "E.g. I have owned the studio since 2019 and can video call from the shop to verify.")} />
      </Field>

      <button type="submit" disabled={pending || uploading} className="btn-primary w-full justify-center py-3">
        {pending ? tr("Đang gửi…", "Sending…") : tr("Gửi yêu cầu xác nhận", "Send claim request")}
      </button>
      <p className="text-center text-xs text-stone-400">
        {tr("Thông tin chỉ dùng để xác minh quyền sở hữu, không hiển thị công khai.", "This information is only used to verify ownership and is never shown publicly.")}
      </p>
    </form>
  );
}
