"use client";

import { useState } from "react";
import { SIDE_PARAM, type Side } from "@/lib/events";
import { CopyButton } from "@/templates/CopyButton";
import { useTr } from "@/components/useSiteLang";

/**
 * Tạo link mời riêng: có tên khách (bìa thiệp ghi "Trân trọng kính mời {tên}") và/hoặc chỉ cho khách một bên
 * (?ben=nha-trai | nha-gai) khi hai họ tổ chức lễ khác ngày, khác nơi.
 * `sides`: các bên đang có lễ riêng; rỗng thì không hiện lựa chọn bên.
 */
export function GuestLink({ baseUrl, sides = [] }: { baseUrl: string; sides?: Exclude<Side, "both">[] }) {
  const [name, setName] = useState("");
  const tr = useTr();
  const [side, setSide] = useState<Exclude<Side, "both"> | "">("");
  const params = new URLSearchParams();
  if (side) params.set("ben", SIDE_PARAM[side]);
  if (name.trim()) params.set("khach", name.trim());
  const query = params.toString();
  const url = query ? `${baseUrl}?${query}` : baseUrl;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="field-label">{tr("Tên khách mời", "Guest name")}</span>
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
      <code className="mt-3 block break-all rounded-lg bg-stone-100 px-3 py-2 text-sm">{url}</code>
      <CopyButton text={url} label={tr("Sao chép link", "Copy link")} copiedLabel={tr("Đã chép", "Copied")} className="!rounded-lg text-brand" />
    </div>
  );
}
