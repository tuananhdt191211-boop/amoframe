/* eslint-disable @next/next/no-img-element -- biểu tượng app tĩnh */
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import type { ReactNode } from "react";
import QRCode from "qrcode";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T, TL, type L } from "@/components/T";
import { APP_NAME, STUDIO_APP_NAME, siteUrl } from "@/lib/site";
import { InstallMain } from "./InstallMain";
import "../luxe.css";
import "../landing.css";
import "../home.css";

/*
 * /apps: nơi tải hai app, cài thẳng từ web, không qua cửa hàng ứng dụng.
 * - Amoframe Thiệp: chính trang web này (src/app/manifest.ts), đủ mọi chức năng.
 * - Amoframe Studio: app riêng ở /studio-app (mã nguồn mobile/, docs/agents/app.md). Trình duyệt chỉ cài được app của trang
 *   đang mở, nên nút của Studio mở /studio-app và lời mời cài nằm ngay trong đó.
 */

export const metadata: Metadata = pageMeta("/apps", {
  title: "Tải app làm thiệp cưới miễn phí",
  description: `Hai app cài thẳng từ web, miễn phí: ${APP_NAME} để làm thiệp cưới và ${STUDIO_APP_NAME} để studio, nhiếp ảnh gia, họa sĩ quản lý công việc.`,
});

const MAIN_POINTS: L[] = [
  { vi: "Tạo và sửa thiệp, xem khách xác nhận, đọc lời chúc", en: "Create and edit invitations, see RSVPs, read wishes" },
  { vi: "Kế hoạch cưới, thu chi và sổ tiền mừng", en: "Wedding plan, budget and gift book" },
  { vi: "Tìm studio, dịch vụ cưới, xem Khám phá và Cộng đồng", en: "Find studios and vendors, browse Explore and Community" },
];
const STUDIO_POINTS: L[] = [
  { vi: "Lịch làm việc có ngày âm, báo trùng lịch, yêu cầu đặt lịch mới", en: "Calendar with lunar dates, clash warnings and new booking requests" },
  { vi: "Tạo album, tải ảnh từ điện thoại, gửi khách link kèm mã PIN", en: "Create albums, upload from your phone, send clients a PIN link" },
  { vi: "Hồ sơ khách, hợp đồng, thu chi và công nợ", en: "Client records, contracts, income and debts" },
];

export default function AppsPage() {
  return (
    <div className="lx-page lp hm flex min-h-screen flex-col">
      <SiteHeader />
      <main className="hm-blush flex-1 py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-5">
          <h1 className={`${display.className} text-[2.4rem] font-normal leading-[1.1] sm:text-6xl`}>
            <T vi="Hai app, chọn app của bạn" en="Two apps, pick yours" />
          </h1>
          <p className="mt-5 max-w-xl text-[16.5px] leading-relaxed text-[var(--lx-dim)]">
            <T vi="Miễn phí, cài thẳng từ web, không cần cửa hàng ứng dụng. Hai app dùng chung một tài khoản và cài cùng lúc được." en="Free, installed straight from the web, no app store. Both use the same account and can sit side by side." />
          </p>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <AppCard
              id="amoframe"
              icon="/app/thiep-192.png"
              name={APP_NAME}
              who={{ vi: "Cho cô dâu chú rể", en: "For couples" }}
              points={MAIN_POINTS}
              qr={<Qr path="/apps#amoframe" />}
            >
              <InstallMain />
            </AppCard>
            <AppCard
              id="studio"
              icon="/studio-app/pwa/icon-192.png"
              name={STUDIO_APP_NAME}
              who={{ vi: "Cho studio, nhiếp ảnh gia, họa sĩ", en: "For studios, photographers and artists" }}
              points={STUDIO_POINTS}
              qr={<Qr path="/studio-app" />}
            >
              {/* Không phải trang của Next: tải lại cả trang */}
              <a href="/studio-app" className="hm-btn hm-btn-primary w-full">
                <T vi="Mở để cài app" en="Open to install" />
              </a>
            </AppCard>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function AppCard({ id, icon, name, who, points, qr, children }: { id: string; icon: string; name: string; who: L; points: L[]; qr: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col rounded-3xl bg-white p-6 shadow-sm ring-1 ring-[var(--lx-line)] sm:p-8">
      <div className="flex items-center gap-4">
        <img src={icon} alt="" width={64} height={64} className="size-16 shrink-0 rounded-2xl shadow-md" />
        <div className="min-w-0">
          <h2 className={`${display.className} text-[1.7rem] leading-tight`}>{name}</h2>
          <p className="mt-1 text-sm text-[var(--lx-dim)]"><TL t={who} /></p>
        </div>
      </div>
      <ul className="mt-6 flex-1">
        {points.map((p) => (
          <li key={p.vi} className="hm-rule py-3 text-[15px] leading-relaxed"><TL t={p} /></li>
        ))}
      </ul>
      <div className="mt-6">{children}</div>
      <div className="mt-6 flex items-center gap-4 text-sm text-[var(--lx-dim)] max-md:hidden">
        {qr}
        <p><T vi="Đang dùng máy tính? Quét mã bằng điện thoại để cài." en="On a computer? Scan with your phone to install." /></p>
      </div>
    </section>
  );
}

async function Qr({ path }: { path: string }) {
  "use cache";
  const svg = await QRCode.toString(`${siteUrl()}${path}`, { type: "svg", margin: 0 });
  return <span className="size-20 shrink-0 [&>svg]:size-full" role="img" aria-label="QR" dangerouslySetInnerHTML={{ __html: svg }} />;
}
