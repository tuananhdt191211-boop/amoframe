"use client";

import { useSyncExternalStore, useState } from "react";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/site";
import { InstallApp } from "./InstallApp";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

const KEY = "pwa-banner-closed";

/** Dải mời cài app ở đầu khu quản lý, chỉ trên điện thoại; tắt một lần là không hiện lại */
export function InstallBanner() {
  const closedStored = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(KEY) === "1",
    () => true,
  );
  const [closed, setClosed] = useState(false);
  const tr = useTr();
  const path = usePathname();
  // Chỉ mời ở trang "Thiệp của tôi", không lặp lại ở mọi trang quản lý
  if (closedStored || closed || path !== "/dashboard") return null;
  return (
    <InstallApp
      render={(open) => (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-white/90 p-3 shadow-sm ring-1 ring-rose-100 md:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- biểu tượng app tĩnh */}
          <img src="/app/thiep-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl shadow" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold text-stone-900"><T vi={`Cài app ${APP_NAME}`} en={`Get the ${APP_NAME} app`} /></p>
            <p className="text-xs text-stone-500"><T vi="Mở nhanh từ màn hình chính, miễn phí" en="Opens fast from your home screen, free" /></p>
          </div>
          <button type="button" onClick={open} className="btn-primary shrink-0 px-4 py-2 text-sm">
            <T vi="Cài" en="Install" />
          </button>
          <button
            type="button"
            aria-label={tr("Đóng", "Close")}
            onClick={() => {
              localStorage.setItem(KEY, "1");
              setClosed(true);
            }}
            className="h-10 w-10 shrink-0 rounded-lg text-xl leading-none text-stone-400 hover:bg-stone-100"
          >
            ×
          </button>
        </div>
      )}
    />
  );
}
