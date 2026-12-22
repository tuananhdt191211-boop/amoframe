import { describe, expect, it } from "vitest";
import { routePush, studioAppUrl } from "@/lib/push-route";

const sub = (id: string, app: string | null, device: string, userId = "u1") => ({ id, app, device, userId });
const ids = (l: { id: string }[]) => l.map((s) => s.id);

describe("thông báo vào đúng app", () => {
  const subs = [sub("thiep", null, "iPhone · Safari"), sub("studio", "studio", "iPhone · Safari"), sub("pc", null, "Windows · Chrome"), sub("khac", null, "iPhone · Safari", "u2")];

  it("tin Studio chỉ hiện một lần trên máy cài cả hai app, máy khác vẫn nhận", () => {
    expect(ids(routePush(subs, "booking", "/dashboard/studio/calendar"))).toEqual(["studio", "pc", "khac"]);
  });
  it("tin thiệp và lượt thích không vào app Studio", () => {
    expect(ids(routePush(subs, "rsvp"))).toEqual(["thiep", "pc", "khac"]);
    expect(ids(routePush(subs, "like"))).toEqual(["thiep", "pc", "khac"]);
  });
  it("hạn gói: dung lượng vào Studio, hạn thiệp thì không", () => {
    expect(ids(routePush(subs, "plan", "/dashboard/studio/plan"))).toContain("studio");
    expect(ids(routePush(subs, "plan", "/dashboard/abc/upgrade"))).not.toContain("studio");
  });
});

describe("đổi đường dẫn web sang màn trong app", () => {
  it.each([
    ["/dashboard/studio", "/studio-app"],
    ["/dashboard/studio/calendar?ngay=2026-12-24#chi-tiet", "/studio-app/calendar?day=2026-12-24"],
    ["/dashboard/studio/contracts/c1", "/studio-app/contract/c1"],
    ["/dashboard/studio/a1#anh-khach-chon", "/studio-app/album/a1?tab=picks"],
    ["/dashboard/studio/a1#thong-ke", "/studio-app/album/a1"],
    ["/dashboard/studio/prints/p1", "/studio-app/print/p1"],
    ["/dashboard/studio/reviews#r-1", "/studio-app/reviews"],
    ["/dashboard/studio/plan", "/dashboard/studio/plan"],
    ["/studio/may", "/studio/may"],
  ])("%s", (from, to) => expect(studioAppUrl(from)).toBe(to));
});
