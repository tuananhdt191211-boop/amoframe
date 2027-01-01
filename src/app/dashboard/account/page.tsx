import type { Metadata } from "next";
import Link from "next/link";
import { PushSettings } from "@/components/pwa/PushSettings";
import { userAvatarUrl } from "@/lib/avatar";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { vapidKeys } from "@/lib/push";
import { AccountForm } from "./AccountForm";
import { AvatarUploader } from "./AvatarUploader";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Tài khoản" };

export default async function AccountPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [studio, push, keys, books] = await Promise.all([
    db.creatorProfile.findUnique({ where: { userId: user.id }, select: { username: true, isPublic: true } }),
    db.user.findUnique({
      where: { id: user.id },
      select: { pushOff: true, pushSubs: { orderBy: { createdAt: "desc" }, select: { id: true, device: true, createdAt: true } } },
    }),
    vapidKeys(),
    // Photobook đã ngừng và không còn trong menu: người từng làm sách vào xem, xóa từ đây
    db.photobook.count({ where: { userId: user.id } }),
  ]);
  const name = user.name ?? user.email;
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="mt-1 text-3xl font-normal tracking-tight text-stone-900">{t("Hồ sơ của bạn", "Your profile")}</h1>
        <p className="mt-2 text-stone-500">{t("Ảnh và tên này hiện ở bình luận trong Cộng đồng, Blog, Studio và ở góc trên khu quản lý.", "This photo and name show on your comments in Community, Blog and Studio, and at the top of your dashboard.")}</p>
      </div>

      <section className="rounded-3xl border border-stone-200 bg-white/80 p-6 shadow-sm">
        <h2 className="mb-4 font-bold text-stone-900">{t("Ảnh đại diện", "Profile photo")}</h2>
        <AvatarUploader url={userAvatarUrl(user.avatarKey)} name={name} />
        {studio && (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-stone-600">
            {t("Ảnh này cũng là ảnh đại diện", "This photo is also the profile photo of")}{" "}
            <Link href={`/studio/${studio.username}`} className="font-semibold text-rose-600 hover:underline">
              {t("Studio của bạn", "your Studio")}
            </Link>
            {t(": đổi ở đây hay ở Studio thì cả hai nơi cùng đổi.", ": change it here or in Studio and both update.")}
          </p>
        )}
      </section>

      <section id="thong-bao" className="scroll-mt-24 rounded-3xl border border-stone-200 bg-white/80 p-6 shadow-sm">
        <h2 className="font-bold text-stone-900"><Icon name="bell" /> {t("Thông báo trên điện thoại", "Phone notifications")}</h2>
        <p className="mb-4 mt-1 text-sm text-stone-500">{t("Khách xác nhận tham dự và lời chúc trên thiệp của bạn; lịch chụp, người theo dõi, lượt thích, bình luận và tác phẩm mới nếu bạn dùng Studio.", "Guests RSVPing and leaving wishes on your invitation; bookings, followers, likes, comments and new work if you use Studio.")}</p>
        <PushSettings
          publicKey={keys.publicKey}
          off={push?.pushOff ?? []}
          devices={(push?.pushSubs ?? []).map((d) => ({
            id: d.id,
            device: d.device,
            since: d.createdAt.toLocaleDateString(t.lang === "en" ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
          }))}
        />
      </section>

      <section className="rounded-3xl border border-stone-200 bg-white/80 p-6 shadow-sm">
        <h2 className="mb-4 font-bold text-stone-900">{t("Thông tin", "Details")}</h2>
        <AccountForm name={user.name ?? ""} email={user.email} />
      </section>

      {books > 0 && (
        <p className="px-1 text-sm text-stone-600">
          {t("Bạn có photobook đã lưu:", "You have saved photobooks:")}{" "}
          <Link href="/dashboard/photobook" className="font-semibold text-rose-700 hover:underline">{t("xem hoặc xóa", "view or delete")}</Link>
        </p>
      )}
    </div>
  );
}
