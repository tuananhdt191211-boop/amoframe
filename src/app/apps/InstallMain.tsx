"use client";

import { Icon } from "@/components/MenuIcon";
import { InstallApp } from "@/components/pwa/InstallApp";
import { useInstallState } from "@/components/pwa/install";
import { T } from "@/components/T";

/** Nút cài app Amoframe; đang mở trong app thì báo đã cài thay vì để trống */
export function InstallMain() {
  const state = useInstallState();
  if (state === "installed") {
    return <p className="py-3 text-center font-semibold text-emerald-700"><Icon name="check" /> <T vi="Đã cài trên máy này" en="Installed on this device" /></p>;
  }
  // Lúc dựng trang chưa biết trình duyệt: giữ chỗ để nút hiện ra không đẩy trang
  return (
    <div className="min-h-[50px]">
      <InstallApp
        render={(open) => (
          <button type="button" onClick={open} className="hm-btn hm-btn-primary w-full">
            <T vi="Cài app" en="Get the app" />
          </button>
        )}
      />
    </div>
  );
}
