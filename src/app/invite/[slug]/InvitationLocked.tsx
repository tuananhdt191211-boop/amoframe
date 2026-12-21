import Link from "next/link";
import type { InvLang } from "@/templates/i18n";

/**
 * Trang khách thấy khi thiệp hết hạn dùng thử hoặc hết thời gian hiển thị của gói
 * (src/lib/wedding-access.ts). Dữ liệu thiệp vẫn giữ nguyên: chủ thiệp nâng cấp là mở lại ngay.
 */
export function InvitationLocked({ weddingId, lang }: { weddingId: string; lang: InvLang }) {
  const en = lang === "en";
  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[#faf7f2] px-6 py-16 text-center text-stone-800">
      <div className="max-w-sm">
        <svg viewBox="0 0 48 48" className="mx-auto h-12 w-12 text-rose-400" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
          <rect x="11" y="21" width="26" height="19" rx="3" />
          <path d="M16 21v-5a8 8 0 0 1 16 0v5" />
          <circle cx="24" cy="30" r="2" />
          <path d="M24 32v3" />
        </svg>
        <h1 className="mt-6 font-serif text-2xl">{en ? "This invitation is paused" : "Thiệp đang tạm khóa"}</h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          {en
            ? "This wedding invitation is not available right now. Please contact the couple for details."
            : "Thiệp cưới này tạm thời chưa xem được. Bạn vui lòng liên hệ cô dâu, chú rể để biết thêm thông tin."}
        </p>
        <div className="mt-10 border-t border-stone-200 pt-6 text-xs text-stone-500">
          {en ? "Are you the couple? " : "Bạn là chủ thiệp? "}
          <Link href={`/dashboard/${weddingId}/upgrade`} className="font-medium text-rose-600 underline-offset-2 hover:underline">
            {en ? "Upgrade to reopen it" : "Nâng cấp để mở lại thiệp"}
          </Link>
          <p className="mt-1">{en ? "Everything you made is kept." : "Mọi nội dung bạn đã làm vẫn được giữ nguyên."}</p>
        </div>
      </div>
    </main>
  );
}
