import { describe, expect, it } from "vitest";
import { PLAN_SUGGESTIONS, PHASE_KEYS, currentPhase, nextUp, planStats, resolveLink, suggestedDue, type PlanTaskData } from "@/lib/wedding-plan";

const task = (o: Partial<PlanTaskData>): PlanTaskData => ({ id: "t", phase: "m2", title: "x", done: false, dueOn: null, customDue: false, who: "both", note: null, key: null, sortOrder: 0, ...o });

describe("kế hoạch cưới", () => {
  it("khóa gợi ý không trùng và giai đoạn hợp lệ", () => {
    const keys = PLAN_SUGGESTIONS.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const x of PLAN_SUGGESTIONS) expect(PHASE_KEYS).toContain(x.phase);
  });

  it("hạn gợi ý = ngày cưới + offset khi còn kịp", () => {
    expect(suggestedDue("2027-06-01", -30, "2027-01-01")).toBe("2027-05-02");
    expect(suggestedDue("2027-06-01", 3, "2027-01-01")).toBe("2027-06-04");
    expect(suggestedDue(null, -30, "2027-01-01")).toBeNull();
  });

  it("lập kế hoạch muộn: việc đã lỡ hạn rải trong tối đa 14 ngày tới, giữ thứ tự, không quá ngày cưới", () => {
    const today = "2027-01-01";
    const on = "2027-03-02"; // còn 60 ngày
    const late = PLAN_SUGGESTIONS.filter((x) => x.offset < -60);
    const dues = late.map((x) => suggestedDue(on, x.offset, today)!);
    for (const d of dues) {
      expect(d >= today).toBe(true);
      expect(d <= "2027-01-15").toBe(true);
    }
    expect([...dues].sort()).toEqual(dues);
    expect(new Set(dues).size).toBeGreaterThan(3);
  });

  it("đám cưới đã qua: việc trước cưới chưa làm có hạn hôm nay", () => {
    expect(suggestedDue("2026-12-01", -30, "2027-01-01")).toBe("2027-01-01");
  });

  it("giai đoạn hiện tại theo số ngày còn lại", () => {
    expect(currentPhase("2027-12-01", "2027-01-01")).toBe("m12");
    expect(currentPhase("2027-04-01", "2027-01-01")).toBe("m6");
    expect(currentPhase("2027-01-20", "2027-01-01")).toBe("w4");
    expect(currentPhase("2027-01-01", "2027-01-01")).toBe("day");
    expect(currentPhase("2026-12-20", "2027-01-01")).toBe("after");
    expect(currentPhase(null, "2027-01-01")).toBeNull();
  });

  it("thống kê và việc nên làm ngay", () => {
    const today = "2027-01-10";
    const list = [
      task({ id: "a", dueOn: "2027-01-05" }),
      task({ id: "b", dueOn: "2027-01-12" }),
      task({ id: "c", dueOn: "2027-03-01" }),
      task({ id: "d", dueOn: "2027-01-01", done: true }),
    ];
    expect(planStats(list, today)).toEqual({ total: 4, done: 1, pct: 25, overdue: 1, soon: 1 });
    expect(nextUp(list, today).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("link @w trỏ tới thiệp, chưa có thiệp thì tới trang tạo thiệp", () => {
    expect(resolveLink("@w/guests", "abc")).toBe("/dashboard/abc/guests");
    expect(resolveLink("@w", null)).toBe("/dashboard/new");
    expect(resolveLink("/vendors", null)).toBe("/vendors");
  });
});
