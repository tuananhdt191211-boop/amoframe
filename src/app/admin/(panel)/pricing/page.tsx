import Link from "next/link";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { currentPlanPrices, currentStudioPrices } from "@/lib/plan-prices";
import { orderCutoff } from "@/lib/payments";
import { PageHeader } from "../ui";
import { PlanPricesForm, StudioPricesForm } from "./PlanPricesForm";

export const metadata = { title: "Giá gói" };

export default async function AdminPricingPage() {
  await requirePermission("settings:manage");
  const [prices, studio, pending] = await Promise.all([
    currentPlanPrices(),
    currentStudioPrices(),
    db.order.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  ]);

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Giá gói" sub="Lưu là mọi trang có ghi giá đổi theo ngay." />
      <h2 className="text-lg font-semibold">Gói thiệp cưới, trả một lần cho mỗi đám cưới</h2>
      <PlanPricesForm initial={{ PRICE_PREMIUM: String(prices.PREMIUM), PRICE_VIP: String(prices.VIP) }} />
      <h2 className="text-lg font-semibold">Gói dung lượng Studio, trả theo tháng hoặc năm</h2>
      <StudioPricesForm initial={{ STUDIO_PRICE_PRO: String(studio.PRO), STUDIO_PRICE_MAX: String(studio.MAX) }} />
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone-500">
        <li>Thiệp đã nâng gói và gói Studio đang còn hạn không bị ảnh hưởng.</li>
        <li>
          Đơn đang chờ thanh toán giữ số tiền cũ, khách chuyển theo mã QR cũ vẫn được nâng gói
          {pending > 0 && (
            <>
              {" "}
              (hiện có <b>{pending}</b> đơn, xem ở{" "}
              <Link href="/admin/orders" className="underline underline-offset-2">
                Đơn hàng
              </Link>
              )
            </>
          )}
          .
        </li>
        <li>Mỗi lần đổi giá được ghi vào Nhật ký kèm giá cũ và giá mới.</li>
      </ul>
    </div>
  );
}
