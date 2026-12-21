import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/site/StatusPage";
import { T } from "@/components/T";

export const metadata: Metadata = { title: "Không tìm thấy trang · Page not found", robots: { index: false } };

/** 404 cho mọi đường dẫn không có và mọi notFound() (thiệp đã ẩn / đổi link, album riêng tư…) */
export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title={{ vi: "Không tìm thấy trang này", en: "We couldn't find this page" }}
      text={{
        vi: "Đường dẫn có thể đã đổi, thiệp hoặc album đã được chủ ẩn đi, hoặc địa chỉ bị gõ nhầm. Nếu bạn nhận link từ cô dâu chú rể, hãy nhờ họ gửi lại.",
        en: "The link may have changed, the invitation or album may have been hidden by its owner, or the address was mistyped. If the couple sent you this link, ask them to send it again.",
      }}
    >
      <Link href="/" prefetch={false} className="btn-primary px-6">
        <T vi="Về trang chủ" en="Go to the home page" />
      </Link>
      <Link href="/templates" prefetch={false} className="btn-secondary px-6">
        <T vi="Xem mẫu thiệp" en="Browse templates" />
      </Link>
    </StatusPage>
  );
}
