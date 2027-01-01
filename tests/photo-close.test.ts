import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHOTO_OPENINGS, closeVideoOf } from "@/templates/photo-openings";

// Nút "Đóng thiệp" phát close.mp4 (phim mở chạy ngược): bộ nào có phim mở thì phải có phim đóng.
// Thiếu thì chạy: python3 scripts/make-close-videos.py
describe("phim đóng thiệp", () => {
  it("mọi bộ có open.mp4 đều có close.mp4 cạnh nó", () => {
    const missing = Object.entries(PHOTO_OPENINGS)
      .map(([id, spec]) => [id, closeVideoOf(spec)] as const)
      .filter(([, close]) => close && !existsSync(join("public", close)))
      .map(([id]) => id);
    expect(missing).toEqual([]);
  });

  it("chỉ tìm phim đóng cạnh open.mp4", () => {
    expect(closeVideoOf({ video: "/mo-thiep/giay-paris/open.mp4" })).toBe("/mo-thiep/giay-paris/close.mp4");
    expect(closeVideoOf({ video: undefined })).toBeUndefined();
    expect(closeVideoOf({ video: "/mo-thiep/khac/phim.mp4" })).toBeUndefined();
  });
});
