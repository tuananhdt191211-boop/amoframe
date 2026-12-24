"use client";

import { useSyncExternalStore } from "react";
import { daysTogether } from "./model";

const never = () => () => {};

/** Số ngày bên nhau tính theo đồng hồ của người xem; HTML dựng sẵn để trống vì mỗi ngày một số khác */
export function Days({ since, className }: { since: string; className?: string }) {
  const days = useSyncExternalStore(never, () => daysTogether(since, Date.now()), () => null);
  return <span className={className}>{days?.toLocaleString("vi-VN") ?? "\u00a0"}</span>;
}
