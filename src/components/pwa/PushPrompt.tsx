"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { currentSubscription, pushSupport, subscribeHere } from "./push-client";

const SNOOZE_KEY = "push-prompt-snooze";
const SYNC_KEY = "push-synced";
const SNOOZE_DAYS = 7;
const noop = () => () => {};

/**
 * Thông báo mặc định là bật (User.pushOff rỗng = nhận mọi loại); người dùng tự tắt ở /dashboard/account#thong-bao.
 * Trình duyệt chỉ cho bật khi người dùng bấm "Cho phép" một lần, nên:
 * - Đã cho phép trên máy này: tự đăng ký lại / gắn máy vào tài khoản đang đăng nhập, không hỏi gì.
 * - Chưa hỏi bao giờ: hiện thẻ "Bật thông báo" ở đầu khu quản lý (đóng thì 7 ngày sau mới hỏi lại).
 * - Đã chặn, trình duyệt không hỗ trợ, iPhone chưa cài app (InstallBanner lo): không hiện gì.
 */
export function PushPrompt({ publicKey, className = "mb-6" }: { publicKey: string; className?: string }) {
  const tr = useTr();
  const path = usePathname();
  const sup = useSyncExternalStore(noop, pushSupport, () => "server" as const);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (sup !== "ok") return;
    let alive = true;
    const perm = Notification.permission;
    if (perm === "granted") {
      // Mỗi phiên làm một lần: bảo đảm máy này đang nhận tin cho tài khoản đang đăng nhập
      if (sessionStorage.getItem(SYNC_KEY) === "1") return;
      subscribeHere(publicKey, "")
        .then(() => sessionStorage.setItem(SYNC_KEY, "1"))
        .catch(() => {});
      return;
    }
    if (perm !== "default") return;
    const until = Number(localStorage.getItem(SNOOZE_KEY) ?? 0);
    if (until > Date.now()) return;
    currentSubscription()
      .then((sub) => alive && !sub && setShow(true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sup, publicKey]);

  // Trang Tài khoản đã có đầy đủ phần cài đặt thông báo
  if (!show || path.startsWith("/dashboard/account")) return null;

  const snooze = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000));
    setShow(false);
  };

  const enable = () =>
    start(async () => {
      setError(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          // Bấm "Chặn" hay đóng hộp hỏi: thôi không nhắc nữa trong 7 ngày
          snooze();
          return;
        }
        await subscribeHere(publicKey, tr("Không bật được thông báo", "Could not turn on notifications"));
        sessionStorage.setItem(SYNC_KEY, "1");
        setShow(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("Không bật được thông báo", "Could not turn on notifications"));
      }
    });

  return (
    <div className={`${className} flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50 p-4 ring-1 ring-rose-100`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-xl text-rose-500 shadow-sm" aria-hidden>
        <Icon name="bell" />
      </span>
      <div className="min-w-0 flex-1 basis-56 leading-snug">
        <p className="text-sm font-semibold text-stone-900">{tr("Bật thông báo để không bỏ lỡ tin nào", "Turn on notifications so you never miss a thing")}</p>
        <p className="text-xs text-stone-600">
          {tr(
            "Khách xác nhận tham dự, lời chúc mới, nhắc hạn thiệp, lịch chụp. Tắt từng loại bất cứ lúc nào trong ",
            "RSVPs, new wishes, invitation expiry, bookings. Turn any of them off anytime in ",
          )}
          <Link href="/dashboard/account#thong-bao" className="font-medium text-rose-600 underline-offset-2 hover:underline">
            {tr("Tài khoản", "Account")}
          </Link>
          .
        </p>
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1 max-sm:ml-[52px]">
        <button type="button" onClick={enable} disabled={busy} className="btn-primary px-4 py-2 text-sm">
          {busy ? tr("Đang bật…", "Turning on…") : tr("Bật", "Turn on")}
        </button>
        <button type="button" onClick={snooze} className="rounded-full px-3 py-2 text-sm text-stone-500 hover:bg-white/70">
          {tr("Để sau", "Later")}
        </button>
      </div>
    </div>
  );
}
