import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { Logo, display } from "@/components/site/Brand";
import { AdminLoginForm } from "./AdminLoginForm";

export const metadata: Metadata = { title: "Đăng nhập quản trị", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden bg-[#1a0b11] px-6 py-16">
      {/* Admin đã đăng nhập thì vào thẳng /admin */}
      <Suspense>
        <RedirectIfSignedIn area="admin" />
      </Suspense>
      <div className="ui-backdrop" aria-hidden>
        <span className="ui-blob left-[-10%] top-[-15%] h-[460px] w-[460px] bg-[#8f3550] opacity-40" />
        <span className="ui-blob bottom-[-20%] right-[-10%] h-[420px] w-[420px] bg-[#c9a36a] opacity-25" style={{ animationDelay: "-8s" }} />
        <span className="absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.06)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      </div>
      <div className="w-full max-w-sm">
        <div className="ui-in flex justify-center">
          <Logo light size="lg" />
        </div>
        <h1 className={`${display.className} ui-in mt-4 text-center text-3xl font-semibold text-white`} style={{ "--d": "0.1s" } as CSSProperties}>
          Khu quản trị
        </h1>
        <div className="ui-in ui-glow-border mt-8 rounded-3xl p-7 shadow-2xl" style={{ "--d": "0.2s" } as CSSProperties}>
          <AdminLoginForm />
        </div>
        <p className="ui-in mt-6 text-center text-xs text-white/40" style={{ "--d": "0.35s" } as CSSProperties}>
          Tài khoản quản trị được tạo trên server bằng lệnh <code className="text-white/60">npm run admin:create</code>.
        </p>
      </div>
    </main>
  );
}
