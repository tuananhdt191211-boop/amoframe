"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Google Maps qua chuyển hướng, không tối ưu bằng next/image */

import { useState } from "react";
import { Icon, type IconName } from "@/components/MenuIcon";

/** Ảnh địa điểm Google; lỗi hoặc không có ảnh thì hiện nền gradient + biểu tượng */
export function PlacePhoto({ name, icon }: { name: string | null; icon: IconName }) {
  const [failed, setFailed] = useState(false);
  if (!name || failed)
    return (
      <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-100 via-pink-50 to-amber-100 text-5xl" aria-hidden>
        <Icon name={icon} className="text-rose-300" />
      </span>
    );
  return (
    <img
      src={`/api/dich-vu-cuoi/anh-google?n=${encodeURIComponent(name)}`}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
    />
  );
}
