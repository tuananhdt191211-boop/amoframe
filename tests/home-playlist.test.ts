import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { randomTrack, readHomePlaylist, STARTER_TRACKS } from "@/lib/home-playlist";

describe("Nhạc trang chủ", () => {
  it("chỉ dùng bài có sẵn khi chưa cấu hình", () => {
    expect(readHomePlaylist().ids).toEqual(STARTER_TRACKS.map((t) => t.id));
    for (const t of STARTER_TRACKS) expect(existsSync("public" + t.src)).toBe(true);
    expect(readHomePlaylist("bad")).toEqual({ enabled: false, ids: [] });
  });
  it("giữ danh sách khi tắt và loại bài trùng", () => {
    expect(readHomePlaylist('{"enabled":false,"ids":["a","a","b"]}')).toEqual({ enabled: false, ids: ["a", "b"] });
  });
  it("tránh bài mở đầu lần trước nếu có lựa chọn khác", () => {
    const [a, b] = STARTER_TRACKS;
    expect(randomTrack([a, b], a.id)).toBe(b);
    expect(randomTrack([a], a.id)).toBe(a);
  });
});
