import { describe, expect, it } from "vitest";
import { UNSORTED, arrange, readSections, readShifts, sectionAt, suggestSections, type Shot } from "@/lib/album-order";

const at = (hm: string, day = 20) => Date.parse(`2026-12-${day}T${hm}:00Z`);
let n = 0;
const shot = (fileName: string, time: string | null, more: Partial<Shot> = {}): Shot => ({ id: fileName, fileName, at: time ? at(time) : null, camera: "A", sortOrder: 0, createdAt: ++n, sectionId: null, ...more });
const ids = (l: Shot[]) => l.map((s) => s.id);

describe("xếp ảnh album", () => {
  it("theo giờ chụp, ảnh hai máy xen nhau sau khi chỉnh lệch giờ", () => {
    const shots = [shot("A1", "08:00"), shot("A2", "08:10"), shot("B1", "09:05", { camera: "B" })];
    expect(ids(arrange(shots, { order: "SHOT", sections: [], shifts: {} }))).toEqual(["A1", "A2", "B1"]);
    expect(ids(arrange(shots, { order: "SHOT", sections: [], shifts: { B: -3600 } }))).toEqual(["A1", "B1", "A2"]);
  });
  it("ảnh không có giờ đứng sau ảnh liền trước theo tên; không có ai thì đứng cuối", () => {
    const shots = [shot("DSC_3", "10:00"), shot("DSC_2", null), shot("DSC_1", "08:00"), shot("AAA", null)];
    expect(ids(arrange(shots, { order: "SHOT", sections: [], shifts: {} }))).toEqual(["DSC_1", "DSC_2", "DSC_3", "AAA"]);
  });
  it("tên file so theo số", () => {
    expect(ids(arrange([shot("IMG_10", null), shot("IMG_9", null)], { order: "NAME", sections: [], shifts: {} }))).toEqual(["IMG_9", "IMG_10"]);
  });
  it("kiểu cũ: mới tải lên trước", () => {
    expect(ids(arrange([shot("x", null), shot("y", null)], { order: "NEW", sections: [], shifts: {} }))).toEqual(["y", "x"]);
  });
  it("tự xếp: giữ chỗ cũ, ảnh mới xuống cuối", () => {
    const shots = [shot("moi", "01:00", { sortOrder: UNSORTED }), shot("b", "09:00", { sortOrder: 1 }), shot("a", "08:00", { sortOrder: 2 })];
    expect(ids(arrange(shots, { order: "MANUAL", sections: [], shifts: {} }))).toEqual(["b", "a", "moi"]);
  });
  it("phần: ảnh mới vào đúng phần theo giờ, phần thợ đã gán được giữ, phần đã xóa thì tính lại", () => {
    const sections = readSections([{ id: "s1", title: "Lễ", from: at("08:00") }, { id: "s2", title: "Tiệc", from: at("18:00") }]);
    const r = arrange([shot("toi", "19:00"), shot("sang", "09:00"), shot("gan", "19:30", { sectionId: "s1" }), shot("cu", "18:30", { sectionId: "mat" }), shot("zz", null)], { order: "SHOT", sections, shifts: {} });
    expect(r.map((s) => [s.id, s.sectionId])).toEqual([["sang", "s1"], ["gan", "s1"], ["cu", "s2"], ["toi", "s2"], ["zz", null]]);
    expect(sectionAt(at("06:00"), sections)).toBe("s1");
  });
});

describe("gợi ý chia phần", () => {
  const list = (times: string[], day = 20) => times.map((t, i) => ({ id: `${day}-${t}-${i}`, at: at(t, day) }));
  it("tách ở quãng nghỉ dài, đặt tên theo giờ", () => {
    const r = suggestSections(list(["08:00", "08:04", "08:09", "08:20", "18:05", "18:20", "18:44", "19:10"]));
    expect(r.map((s) => [s.title, s.count])).toEqual([["Lễ gia tiên", 4], ["Tiệc tối", 4]]);
  });
  it("ảnh lẻ giữa buổi gộp vào phần gần hơn", () => {
    const r = suggestSections(list(["08:00", "08:02", "08:04", "08:06", "12:00", "18:00", "18:02", "18:04", "18:06"]));
    expect(r.map((s) => s.count)).toEqual([5, 4]);
  });
  it("nhiều ngày thì ghi ngày; chụp liền mạch hoặc thiếu giờ thì không chia", () => {
    expect(suggestSections([...list(["08:00", "08:02", "08:04"]), ...list(["08:00", "08:02", "08:04"], 21)]).map((s) => s.title)).toEqual(["Ngày 1 · Lễ gia tiên", "Ngày 2 · Lễ gia tiên"]);
    expect(suggestSections(list(["08:00", "08:02", "08:04", "08:06", "08:08", "08:10"]))).toEqual([]);
    expect(suggestSections([{ id: "a", at: null }])).toEqual([]);
  });
});

it("đọc dữ liệu lưu: bỏ phần thiếu tên, trùng id, độ lệch lạ", () => {
  expect(readSections([{ id: "a", title: " Lễ  cưới " }, { id: "a", title: "x" }, { id: "b", title: "" }, null, { id: "B!", title: "y" }])).toEqual([{ id: "a", title: "Lễ cưới", from: null }]);
  expect(readShifts({ A: 60, B: "x", C: 0, D: 1e12 })).toEqual({ A: 60 });
});
