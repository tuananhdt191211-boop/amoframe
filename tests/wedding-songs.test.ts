import { describe, expect, it } from "vitest";
import { MAX_PER_MOMENT, MOMENT_KEYS, SONG_MOMENTS, STYLE_KEYS, planText, readMusicPlan, songsFor, suggestPlan } from "@/lib/wedding-songs";
import { SONG_IDS, WEDDING_SONGS } from "@/lib/wedding-songs-data";
import { PLANS } from "@/lib/plans";

const ids = (p: ReturnType<typeof suggestPlan>) => MOMENT_KEYS.flatMap((k) => p.moments[k].map((s) => ("id" in s ? s.id : s.title)));
const byId = new Map(WEDDING_SONGS.map((s) => [s.id, s]));

describe("kho bài hát", () => {
  it("mã không trùng, không trùng tên trong cùng một gu", () => {
    expect(SONG_IDS.size).toBe(WEDDING_SONGS.length);
    expect(new Set(WEDDING_SONGS.map((s) => `${s.style}|${s.title}`)).size).toBe(WEDDING_SONGS.length);
  });
});

describe("suggestPlan", () => {
  // Mọi tổ hợp gu, vài lượt gợi ý
  const combos = Array.from({ length: 2 ** STYLE_KEYS.length }, (_, n) => STYLE_KEYS.filter((_, i) => n & (1 << i)));
  it("phần nào cũng có bài, không lặp bài, không quá số bài của phần", () => {
    for (const styles of combos)
      for (let turn = 0; turn < 6; turn++) {
        const p = suggestPlan(WEDDING_SONGS, styles, turn);
        for (const k of MOMENT_KEYS) {
          expect(p.moments[k].length, `${styles}/${k}/${turn}`).toBeGreaterThan(0);
          expect(p.moments[k].length).toBeLessThanOrEqual(SONG_MOMENTS[k].count);
        }
        expect(new Set(ids(p)).size).toBe(ids(p).length);
      }
  });
  it("không chọn gu: đủ số bài ở mọi phần", () => {
    const p = suggestPlan(WEDDING_SONGS, []);
    for (const k of MOMENT_KEYS) expect(p.moments[k], k).toHaveLength(SONG_MOMENTS[k].count);
  });
  it("giữ đúng gu đã chọn khi gu đó có bài", () => {
    const p = suggestPlan(WEDDING_SONGS, ["que"]);
    for (const k of MOMENT_KEYS) for (const s of p.moments[k]) if ("id" in s) expect(byId.get(s.id)!.style, `${k}/${s.id}`).toBe("que");
  });
  it("gợi ý lại thì ra danh sách khác", () => {
    for (const styles of combos) expect(ids(suggestPlan(WEDDING_SONGS, styles, 1))).not.toEqual(ids(suggestPlan(WEDDING_SONGS, styles, 0)));
  });
  it("chỉ lấy bài hợp phần đó", () => {
    for (const k of MOMENT_KEYS) expect(songsFor(WEDDING_SONGS, k, []).every((s) => s.moments.includes(k))).toBe(true);
  });
});

describe("readMusicPlan", () => {
  it("dữ liệu hỏng trả null", () => {
    for (const bad of [null, undefined, "x", 1, []]) expect(readMusicPlan(bad, SONG_IDS)).toBeNull();
  });
  it("bỏ phần lạ, mã lạ, bài trùng, bài trống; cắt chữ dài", () => {
    const p = readMusicPlan(
      { styles: ["tre", "rock"], moments: { nhan: [{ id: "perfect" }, { id: "perfect" }, { id: "khong-co" }, { title: "  " }, { title: " Bài  riêng ", artist: 5 }, { title: "bài riêng" }, { title: "a".repeat(500) }, null], la: [{ id: "perfect" }] } },
      SONG_IDS,
    )!;
    expect(p.styles).toEqual(["tre"]);
    expect(Object.keys(p.moments)).toEqual(MOMENT_KEYS);
    expect(p.moments.nhan.slice(0, 2)).toEqual([{ id: "perfect" }, { title: "Bài riêng", artist: "" }]);
    expect(p.moments.nhan).toHaveLength(3);
    expect((p.moments.nhan[2] as { title: string }).title).toHaveLength(120);
  });
  it("giới hạn số bài mỗi phần", () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ title: `Bài ${i}` }));
    expect(readMusicPlan({ moments: { banbe: many } }, SONG_IDS)!.moments.banbe).toHaveLength(MAX_PER_MOMENT);
  });
});

it("planText: có tên phần và bài theo thứ tự, bỏ phần trống", () => {
  const p = readMusicPlan({ moments: { leduong: [{ id: "canon-in-d" }], tienkhach: [{ title: "Bài riêng" }] } }, SONG_IDS)!;
  expect(planText(p, byId, "An & Bình")).toBe("An & Bình\n\nVÀO LỄ ĐƯỜNG\n1. Canon in D (Pachelbel)\n\nTIỄN KHÁCH\n1. Bài riêng");
});

it("chỉ gói trả phí có gợi ý nhạc", () => {
  expect([PLANS.FREE.musicIdeas, PLANS.PREMIUM.musicIdeas, PLANS.VIP.musicIdeas]).toEqual([false, true, true]);
});
