"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { T } from "@/components/T";

/**
 * Hỏi trạng thái đơn mỗi vài giây trong lúc khách chuyển khoản; tiền về (webhook SePay hoặc admin xác nhận)
 * thì tải lại trang để hiện màn hình "đã nâng cấp". Thôi hỏi khi tab bị ẩn để đỡ tốn tài nguyên.
 */
export function PaymentWatcher({
  code,
  initialPaid,
  statusUrl = `/api/thanh-toan/don/${code}`,
}: {
  code: string;
  initialPaid: number;
  /** Đơn mở khóa của Creator Studio hỏi /api/studio/don/{code} */
  statusUrl?: string;
}) {
  const router = useRouter();
  const [partial, setPartial] = useState<number | null>(initialPaid || null);

  useEffect(() => {
    let stop = false;
    let seen = initialPaid;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop) return;
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(statusUrl, { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as { status: string; paidAmount: number | null };
            if (data.status !== "PENDING") {
              router.refresh();
              return;
            }
            // Khách chuyển thiếu: tải lại để mã QR và số tiền đổi thành phần còn lại
            if (data.paidAmount && data.paidAmount !== seen) {
              seen = data.paidAmount;
              setPartial(data.paidAmount);
              router.refresh();
            }
          }
        } catch {
          /* mạng chập chờn: thử lại lượt sau */
        }
      }
      timer = setTimeout(tick, 4000);
    };
    timer = setTimeout(tick, 4000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [statusUrl, initialPaid, router]);

  return (
    <div className="flex items-center gap-2 text-sm text-stone-600" role="status">
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      {partial ? (
        <T
          vi={`Đã nhận ${partial.toLocaleString("vi-VN")}đ, chưa đủ số tiền của đơn. Vui lòng chuyển nốt phần còn lại với cùng nội dung.`}
          en={`Received ${partial.toLocaleString("en-US")} VND, less than the order total. Please transfer the rest with the same description.`}
        />
      ) : (
        <T vi="Đang chờ tiền về… trang tự cập nhật sau khi bạn chuyển khoản." en="Waiting for your transfer… this page updates by itself once it arrives." />
      )}
    </div>
  );
}
