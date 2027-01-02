import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { usesSiteMusic, randomTrack, readHomePlaylist, STARTER_TRACKS } from "@/lib/home-playlist";

describe("Nhạc nền website", () => {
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

it("plays throughout the site and leaves personal soundtracks alone", () => {
  for (const path of ["/", "/home", "/en/templates", "/templates/rose", "/dashboard/new", "/admin/music", "/blog", "/studio/mai", "/login"]) {
    expect(usesSiteMusic(path), path).toBe(true);
  }
  for (const path of ["/invite/an", "/letter/thu", "/preview", "/book/x", "/slideshow/id", "/templates/rose/frame", "/en/templates/rose/frame", "/templates/rose/cover"]) {
    expect(usesSiteMusic(path), path).toBe(false);
  }
});
