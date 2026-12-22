import type { AppDebt } from "@web/app-types";
import type { Href } from "expo-router";

/** Chạm vào một khoản nợ thì mở đơn in, hợp đồng hoặc lịch của khoản đó */
export const debtHref = (d: AppDebt): Href => (d.printId ? `/print/${d.printId}` : d.contractId ? `/contract/${d.contractId}` : `/booking/${d.bookingId}`);
