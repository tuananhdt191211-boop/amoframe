import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { Logo, display } from "@/components/site/Brand";
import { AdminLoginForm } from "./AdminLoginForm";

export const metadata: Metadata = { title: "Đăng nhập quản trị", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden bg-[#211a17] px-6 py-16">
      {/* Admin đã đăng nhập thì vào thẳng /admin */}
      <Suspense>
        <RedirectIfSignedIn area="admin" />
      </Suspense>
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Logo light size="lg" />
        </div>
        <h1 className={`${display.className} mt-4 text-center text-3xl font-normal text-white`}>
          Khu quản trị
        </h1>
        <div className="mt-8 rounded-lg bg-white p-7">
          <AdminLoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-white/40">
          Tài khoản quản trị được tạo trên server bằng lệnh <code className="text-white/60">npm run admin:create</code>.
        </p>
      </div>
    </main>
  );
}
