"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PROVINCES } from "@/lib/vendors";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/**
 * Chọn khu vực: "Gần tôi" (định vị trình duyệt, chỉ gửi tọa độ làm tròn ~1km lên URL) hoặc một tỉnh/thành.
 * base: các tham số khác của trang cần giữ (danh mục).
 */
export function AreaBar({
  base,
  provinceValue,
  near,
  nearProvince,
  autoLocate = false,
}: {
  base: Record<string, string>;
  provinceValue: string;
  near: boolean;
  /** Tỉnh đoán từ tọa độ khi đang xem "Gần tôi" */
  nearProvince: string | null;
  /** Khách vừa hỏi "… gần đây": tự hỏi quyền vị trí một lần */
  autoLocate?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tr = useTr();

  const go = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ ...base, ...extra }).toString();
    start(() => router.push(q ? `/vendors?${q}` : "/vendors", { scroll: false }));
  };

  const locate = () => {
    setError(null);
    if (!("geolocation" in navigator)) return setError(tr("Trình duyệt không hỗ trợ định vị, hãy chọn tỉnh/thành.", "Your browser does not support location, choose a province instead."));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        go({ lat: pos.coords.latitude.toFixed(2), lng: pos.coords.longitude.toFixed(2) });
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? tr(
                "Bạn chưa cho phép định vị. Bật quyền vị trí cho trang này hoặc chọn tỉnh/thành bên cạnh.",
                "Location is not allowed. Turn on location for this site or choose a province next to it.",
              )
            : tr("Không lấy được vị trí lúc này, hãy chọn tỉnh/thành.", "Could not get your location right now, choose a province."),
        );
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 10 * 60_000 },
    );
  };

  const asked = useRef(false);
  useEffect(() => {
    if (!autoLocate || asked.current) return;
    asked.current = true;
    locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy một lần khi trang mở từ câu hỏi "gần đây"
  }, [autoLocate]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={locate}
          disabled={locating || pending}
          aria-pressed={near}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold shadow-sm transition disabled:opacity-60 ${
            near ? "bg-gradient-to-r from-rose-500 to-orange-400 text-white" : "border border-stone-200 bg-white text-stone-700 hover:border-rose-300"
          }`}
        >
          <span aria-hidden><Icon name="pin" /></span>
          {locating
            ? tr("Đang xác định vị trí…", "Finding your location…")
            : near && nearProvince
              ? `${tr("Gần tôi", "Near me")} · ${nearProvince}`
              : tr("Gần tôi", "Near me")}
        </button>
        <span className="text-xs text-stone-400">{tr("hoặc", "or")}</span>
        <select
          aria-label={tr("Chọn tỉnh / thành phố", "Choose a province / city")}
          value={near ? "" : provinceValue}
          onChange={(e) => go(e.target.value ? { tinh: e.target.value } : {})}
          className="rounded-full border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 shadow-sm outline-none transition focus:border-rose-300"
        >
          <option value="">{near ? tr("Chọn tỉnh / thành…", "Choose a province…") : tr("Toàn quốc", "All of Vietnam")}</option>
          {PROVINCES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.name}
            </option>
          ))}
        </select>
        {pending && <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose-300 border-t-transparent" aria-label={tr("Đang tải", "Loading")} />}
      </div>
      {error && <p className="mt-3 text-center text-sm text-rose-600">{error}</p>}
    </div>
  );
}

/** Ô nhập của "Tìm bằng câu hỏi" (gợi ý theo ngôn ngữ giao diện) */
export function AskInput({ defaultValue }: { defaultValue: string }) {
  const tr = useTr();
  return (
    <input
      name="q"
      defaultValue={defaultValue}
      maxLength={200}
      aria-label={tr("Tìm bằng câu hỏi", "Search with a question")}
      placeholder={tr("VD: studio chụp ngoại cảnh Đà Lạt, đánh giá cao", "E.g. outdoor shoot studio in Da Lat, top rated")}
      className="min-w-0 flex-1 bg-transparent py-2 text-sm text-stone-800 outline-none placeholder:text-stone-400 sm:text-base"
    />
  );
}
