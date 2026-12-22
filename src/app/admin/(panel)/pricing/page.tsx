import Link from "next/link";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { currentPlanPrices } from "@/lib/plan-prices";
import { orderCutoff } from "@/lib/payments";
import { PageHeader } from "../ui";
import { PlanPricesForm } from "./PlanPricesForm";

export const metadata = { title: "Giá gói" };

export default async function AdminPricingPage() {
  await requirePermission("settings:manage");
  const [prices, pending] = await Promise.all([
    currentPlanPrices(),
    db.order.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  ]);

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Giá gói" sub="Giá trả một lần cho mỗi đám cưới. Lưu là trang chủ, trang nâng cấp, điều khoản và email nhắc đổi theo ngay." />
      <PlanPricesForm initial={{ PRICE_PREMIUM: String(prices.PREMIUM), PRICE_VIP: String(prices.VIP) }} />
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone-500">
        <li>Thiệp đã nâng gói không bị ảnh hưởng.</li>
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
