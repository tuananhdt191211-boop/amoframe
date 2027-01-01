import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// next/font không chạy trong Vitest: thay mỗi font bằng tên của nó
vi.mock("@/templates/fonts", () => {
  const src = readFileSync("src/templates/fonts.ts", "utf8") + readFileSync("src/app/landing-fonts.ts", "utf8");
  const names = [...src.matchAll(/export const (\w+)/g)].map((m) => m[1]);
  return Object.fromEntries([...names, "playfair", "greatVibes"].map((k) => [k, { className: k }]));
});

import { FRONT, showOrder } from "@/app/templates/order";
import { playOf } from "@/app/templates/play-of";
import { TEMPLATES } from "@/templates";
import { TEMPLATE_COVERS } from "@/templates/covers";

describe("thư viện mẫu", () => {
  const order = showOrder(TEMPLATES);

  it("giữ đủ mọi mẫu, nhóm chọn tay đứng đầu", () => {
    expect(order.map((t) => t.id).sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
    expect(order.slice(0, FRONT.length).map((t) => t.id)).toEqual(FRONT);
  });

  it("hai mẫu cạnh nhau không cùng màn mở ở phần khách xem nhiều nhất", () => {
    const top = order.slice(0, 200);
    expect(top.filter((t, i) => i > 0 && t.opening === top[i - 1].opening).map((t) => t.id)).toEqual([]);
  });

  it("mẫu nào cũng có ảnh, và phim / mặt trong mà thẻ mở ra là file có thật", () => {
    const missing: string[] = [];
    for (const t of TEMPLATES) {
      if (!TEMPLATE_COVERS[t.id] || !existsSync(`public/thiep-mau/${t.id}.webp`)) missing.push(t.id);
      const play = Object.values(playOf(t))[0];
      if (play && !existsSync(`public${play}`)) missing.push(play);
    }
    expect(missing).toEqual([]);
  });
});
