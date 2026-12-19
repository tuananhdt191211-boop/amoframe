import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import QRCode from "qrcode";
import { getSlideshow } from "@/lib/slideshow";
import { siteUrl } from "@/lib/site";
import { SlideshowPlayer } from "./SlideshowPlayer";
import "../slideshow.css";

export const instant = false;

export const metadata: Metadata = { title: "Slideshow", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Màn chiếu tiệc cưới: link bí mật, không cần đăng nhập (src/lib/slideshow.ts) */
export default async function Page({ params }: PageProps<"/slideshow/[token]">) {
  const { token } = await params;
  return (
    <Suspense fallback={<div className="ss-root" />}>
      <Show token={token} />
    </Suspense>
  );
}

async function Show({ token }: { token: string }) {
  const data = await getSlideshow(token);
  if (!data) notFound();
  if (data.locked) {
    return (
      <div className="ss-root grid place-items-center p-8 text-center">
        <div>
          <p className="ss-serif text-3xl">Slideshow</p>
          <p className="mt-3 text-white/70">Slideshow tiệc cưới dành cho gói Premium trở lên. Chủ thiệp nâng cấp gói để bắt đầu trình chiếu.</p>
          <p className="mt-1 text-sm text-white/50">The reception slideshow needs the Premium plan or higher.</p>
        </div>
      </div>
    );
  }
  const inviteUrl = `${siteUrl()}/invite/${data.slug}`;
  const qr = data.showQr ? await QRCode.toDataURL(`${inviteUrl}#inv-wishes`, { margin: 1, width: 360, errorCorrectionLevel: "M" }) : null;
  const { weddingId: _omit, ...show } = data;
  void _omit;
  return <SlideshowPlayer token={token} show={show} qr={qr} inviteHost={inviteUrl.replace(/^https?:\/\//, "")} />;
}
