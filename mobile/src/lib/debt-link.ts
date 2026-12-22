import type { AppDebt } from "@web/app-types";
import { useActions } from "./actions";
import { BASE } from "./api";

/** Chạm vào một khoản nợ thì mở đâu: hợp đồng và lịch có màn trong app, đơn in ảnh mở trang web */
export function useDebtLink() {
  const { web } = useActions();
  return (d: AppDebt) => (d.printId ? { onPress: () => void web(`${BASE}/dashboard/studio/prints/${d.printId}`) } : { href: d.contractId ? (`/contract/${d.contractId}` as const) : (`/booking/${d.bookingId}` as const) });
}
