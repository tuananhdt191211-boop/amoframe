/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import type { ReactNode } from "react";
import "./auth-shell.css";
import { Logo } from "./Brand";
import { hrefIn, type SiteLang } from "@/lib/site-lang";
import { SiteLangSwitch } from "./SiteLangSwitch";

/**
 * Khung trang đăng nhập / đăng ký (bản tiếng Việt: src/app/(auth)/layout.tsx, tiếng Anh: src/app/en/(auth)/layout.tsx): màn hình chia đôi, trái là ảnh cưới thật
 * (public/mau, Unsplash License), phải là form trên nền giấy. Điện thoại chỉ thấy phần form.
 */
export function AuthShell({ lang, children }: { lang: SiteLang; children: ReactNode }) {
  return (
    <main className="br-theme auth-shell relative isolate grid flex-1 lg:min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* ---- Ảnh ---- */}
      <aside className="auth-photo relative hidden overflow-hidden lg:block">
        <img src="/mau/aodai-lg.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="auth-border" aria-hidden />
      </aside>

      {/* ---- Form ---- */}
      <section className="relative isolate flex flex-col items-center justify-center overflow-hidden px-5 py-14">
        <SiteLangSwitch lang={lang} className="absolute right-4 top-4 z-10" />
        <div>
          <Logo size="lg" href={hrefIn(lang, "/")} />
        </div>
        <div className="auth-form relative w-full max-w-md">
          {children}
        </div>
      </section>
    </main>
  );
}
