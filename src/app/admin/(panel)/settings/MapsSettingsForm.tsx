"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState } from "react";
import { updateMapsSettings } from "@/app/actions/admin";

/** Khóa Google Places API cho trang Dịch vụ cưới (sao đánh giá + gợi ý địa điểm theo khu vực) */
export function MapsSettingsForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(updateMapsSettings, {});
  const value = state.values?.GOOGLE_MAPS_API_KEY ?? initial;
  return (
    <form key={value} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="space-y-2 text-sm text-stone-500">
        <p>
          Vào console.cloud.google.com → chọn (hoặc tạo) project <Icon name="arrowRight" /> <b>Billing</b>: gắn thẻ thanh toán (Google có hạn mức miễn phí mỗi tháng, vượt
          mới tính phí) <Icon name="arrowRight" /> <b>APIs &amp; Services → Library</b>: bật <b>Places API (New)</b> <Icon name="arrowRight" /> <b>Credentials → Create credentials → API key</b>.
        </p>
        <p>
          Bấm vào khóa vừa tạo <Icon name="arrowRight" /> <b>API restrictions</b>: chọn <i>Restrict key</i> và chỉ tích <b>Places API (New)</b>. Ở <i>Application
          restrictions</i> để <b>None</b> (máy chủ gọi Google, không qua trình duyệt). Nên đặt thêm <b>Quotas</b> và <b>Budget alert</b> để không
          bị tính phí bất ngờ.
        </p>
        <p>Web lưu tạm kết quả vài ngày để giảm số lượt gọi. Để trống thì trang Dịch vụ cưới chỉ hiện danh bạ riêng, không có phần Google.</p>
      </div>
      <label className="block">
        <span className="field-label">Google Maps API key</span>
        <input
          name="GOOGLE_MAPS_API_KEY"
          defaultValue={value}
          type="password"
          spellCheck={false}
          autoComplete="off"
          placeholder="AIza…"
          className="field-input font-mono text-sm"
        />
        {state.errors?.GOOGLE_MAPS_API_KEY && <span className="mt-1 block text-xs text-red-600">{state.errors.GOOGLE_MAPS_API_KEY[0]}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu khóa Google Maps"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
