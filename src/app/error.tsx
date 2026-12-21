"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StatusPage } from "@/components/site/StatusPage";
import { T } from "@/components/T";
import { reportError } from "@/lib/report-error";

/**
 * Lỗi khi tải một trang (giữ layout gốc). `retry` tải lại phần bị lỗi; mã `digest` khớp với log máy chủ
 * để khách gửi cho hỗ trợ.
 */
export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    // Lỗi có digest đến từ máy chủ, đã ghi qua instrumentation.ts; chỉ gửi lỗi xảy ra trong trình duyệt
    if (!error.digest) reportError(error, "boundary");
  }, [error]);

  return (
    <StatusPage
      code={<T vi="Ôi!" en="Oops!" />}
      title={{ vi: "Có lỗi khi tải trang", en: "Something went wrong" }}
      text={{
        vi: (
          <>
            Lỗi này thường chỉ thoáng qua, bạn bấm Thử lại nhé. Nếu vẫn lỗi, hãy báo cho chúng tôi
            {error.digest ? (
              <>
                {" "}
                kèm mã <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">{error.digest}</code>
              </>
            ) : null}
            .
          </>
        ),
        en: (
          <>
            This is usually temporary, so please try again. If it keeps happening, let us know
            {error.digest ? (
              <>
                {" "}
                and include the code <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">{error.digest}</code>
              </>
            ) : null}
            .
          </>
        ),
      }}
    >
      <button type="button" onClick={() => retry()} className="btn-primary px-6">
        <T vi="Thử lại" en="Try again" />
      </button>
      <Link href="/" prefetch={false} className="btn-secondary px-6">
        <T vi="Về trang chủ" en="Go to the home page" />
      </Link>
    </StatusPage>
  );
}
