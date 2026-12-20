"use client";

import dynamic from "next/dynamic";
import { FarmSplash } from "./FarmSplash";

/** Nông trại tính theo đồng hồ máy: chỉ render trên trình duyệt */
const FarmClient = dynamic(() => import("./FarmClient"), { ssr: false, loading: () => <FarmSplash /> });

export function FarmLoader({ sprites }: { sprites: Record<string, string> }) {
  return <FarmClient sprites={sprites} />;
}
