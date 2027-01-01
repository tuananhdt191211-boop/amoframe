import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHOTO_OPENINGS } from "@/templates/photo-openings";

// Nút "Đóng thiệp" phát close.mp4 (phim mở chạy ngược). Chỉ các bộ làm mới có phim đóng; bộ cũ giữ nguyên
// (chủ dự án, tháng 1/2027: "không động vào thiệp có sẵn chỉ tạo thêm thôi"). Thiếu phim thì chạy
// python3 scripts/make-close-videos.py
const CLOSABLE = ["mat-"];

describe("phim đóng thiệp", () => {
  const specs = Object.entries(PHOTO_OPENINGS) as [string, { video?: string; close?: string }][];

  it("bộ nào có phim đóng thì có file close.mp4 cạnh open.mp4", () => {
    for (const [id, spec] of specs.filter(([, s]) => s.close)) {
      expect(spec.close, id).toBe(spec.video?.replace(/open\.mp4$/, "close.mp4"));
      expect(existsSync(join("public", spec.close!)), id).toBe(true);
    }
  });

  it("chỉ bộ làm mới có phim đóng, bộ cũ không đổi", () => {
    const closable = specs.filter(([, s]) => s.close).map(([id]) => id);
    expect(closable.length).toBeGreaterThan(0);
    expect(closable.filter((id) => !CLOSABLE.some((p) => id.startsWith(p)))).toEqual([]);
    const made = specs.filter(([id, s]) => CLOSABLE.some((p) => id.startsWith(p)) && s.video && !s.close).map(([id]) => id);
    expect(made).toEqual([]);
  });
});
