"use client";

import { useState } from "react";
import { SIDE_PARAM, type Side } from "@/lib/events";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/**
 * Tạo link mời riêng: có tên khách (bìa thiệp ghi "Trân trọng kính mời {tên}") và/hoặc chỉ cho khách một bên
 * (?ben=nha-trai | nha-gai) khi hai họ tổ chức lễ khác ngày, khác nơi.
 * `sides`: các bên đang có lễ riêng; rỗng thì không hiện lựa chọn bên.
 */
export function GuestLink({ baseUrl, sides = [] }: { baseUrl: string; sides?: Exclude<Side, "both">[] }) {
  const [name, setName] = useState("");
  const tr = useTr();
  const [copied, setCopied] = useState("");
  const [failed, setFailed] = useState(false);
  const [side, setSide] = useState<Exclude<Side, "both"> | "">("");
  const params = new URLSearchParams();
  if (side) params.set("ben", SIDE_PARAM[side]);
  if (name.trim()) params.set("khach", name.trim());
  const query = params.toString();
  const url = query ? `${baseUrl}?${query}` : baseUrl;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block">
          <span className="field-label">{tr("Tên khách mời", "Guest name")} <span className="font-normal text-stone-500">({tr("tùy chọn", "optional")})</span></span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={tr("VD: Anh Nam và gia đình", "e.g. Nam and family")}
            className="field-input"
          />
        </label>
        {sides.length > 0 && (
          <label className="block">
            <span className="field-label">{tr("Khách của", "Guest of")}</span>
            <select value={side} onChange={(e) => setSide(e.target.value as typeof side)} className="field-input">
              <option value="">{tr("Cả hai họ (mọi lễ)", "Both families (all ceremonies)")}</option>
              {sides.includes("groom") && <option value="groom">{tr("Nhà trai", "Groom's family")}</option>}
              {sides.includes("bride") && <option value="bride">{tr("Nhà gái", "Bride's family")}</option>}
            </select>
          </label>
        )}
      </div>
      {side && (
        <p className="mt-2 text-xs text-stone-500">
          {side === "groom"
            ? tr("Khách mở link này chỉ thấy lễ của nhà trai và các lễ chung của hai họ.", "Guests with this link only see the groom's family ceremonies and the shared ones.")
            : tr("Khách mở link này chỉ thấy lễ của nhà gái và các lễ chung của hai họ.", "Guests with this link only see the bride's family ceremonies and the shared ones.")}
        </p>
      )}
      <p className="mt-2 text-xs leading-5 text-stone-500">
        {name.trim() ? tr("Tên khách sẽ hiện trên thiệp.", "This name will appear on the invitation.") : tr("Để trống để gửi link chung.", "Leave blank for a general link.")}
      </p>
      <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-stone-200 p-1.5 pl-3">
        <Icon name="link" className="text-stone-500" />
        <input readOnly value={url} onFocus={(event) => event.target.select()} aria-label={tr("Link thiệp", "Invitation link")}
          className="min-w-0 flex-1 truncate bg-transparent text-sm text-stone-600" />
        <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#95142e] px-3 text-sm font-semibold text-white"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(url);
              setFailed(false);
              window.setTimeout(() => setCopied(""), 2000);
            } catch {
              setFailed(true);
            }
          }}>
          <Icon name={copied === url ? "check" : "clipboard"} />
          <span aria-live="polite">{copied === url ? tr("Đã chép", "Copied") : tr("Sao chép", "Copy")}</span>
        </button>
      </div>
      {failed && <p role="alert" className="mt-2 text-sm text-brand">{tr("Chạm vào link và chọn Sao chép.", "Tap the link and choose Copy.")}</p>}
    </div>
  );
}
