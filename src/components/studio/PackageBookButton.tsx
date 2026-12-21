"use client";

import { PICK_PACKAGE_EVENT } from "./BookingWidget";
import { T } from "@/components/T";

/** "Đặt gói này" trong bảng giá: chọn sẵn gói ở form đặt lịch rồi cuộn xuống form */
export function PackageBookButton({ name }: { name: string }) {
  return (
    <a
      href="#dat-lich"
      onClick={() => window.dispatchEvent(new CustomEvent(PICK_PACKAGE_EVENT, { detail: name.slice(0, 80) }))}
      className="btn-primary mt-4 w-full justify-center px-4 py-2 text-sm"
    >
      <T vi="Đặt gói này" en="Book this package" />
    </a>
  );
}
