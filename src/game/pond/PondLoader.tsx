"use client";

import dynamic from "next/dynamic";
import { PondSplash } from "./PondSplash";

/** Ao cá tính theo đồng hồ máy: chỉ render trên trình duyệt */
const PondClient = dynamic(() => import("./PondClient"), { ssr: false, loading: () => <PondSplash /> });

export function PondLoader({ sprites }: { sprites: Record<string, string> }) {
  return <PondClient sprites={sprites} />;
}
