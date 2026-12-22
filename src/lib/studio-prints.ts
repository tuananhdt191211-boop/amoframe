import "server-only";
import { db } from "./db";
import { formatVnd } from "./plans";
import { notify } from "./push";

/**
 * Đặt in ảnh trong album (luật ở studio-print-rules.ts, thao tác ở src/app/actions/prints.ts).
 * Khách không cần đăng nhập: đơn gắn cookie `vid` và một khóa riêng trong link xem đơn.
 */

export * from "./studio-print-rules";

/** Đường dẫn trang đặt in của album; `don` = khóa đơn để mở thẳng đơn vừa đặt */
export const printPath = (username: string, slug: string, token?: string) => `/studio/${username}/${slug}/print${token ? `?don=${token}` : ""}`;

/** Báo thợ có đơn in mới */
export async function pushNewPrintOrder(orderId: string) {
  try {
    const o = await db.studioPrintOrder.findUnique({
      where: { id: orderId },
      select: { id: true, code: true, customerName: true, totalVnd: true, _count: { select: { items: true } }, profile: { select: { userId: true } } },
    });
    if (!o) return;
    await notify(
      [o.profile.userId],
      "print",
      {
        title: `🖨️ Đơn in mới · ${o.customerName}`,
        body: `${o._count.items} dòng · ${formatVnd(o.totalVnd)} · mã ${o.code}`,
        url: `/dashboard/studio/prints/${o.id}`,
        tag: `print-${o.id}`,
      },
      { once: `print:${o.id}` },
    );
  } catch (e) {
    console.warn("[push] đơn in lỗi", (e as Error).message);
  }
}
