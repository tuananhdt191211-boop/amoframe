import { describe, expect, it } from "vitest";
import { parseVietnamDateTime, toVietnamInputValue } from "@/lib/dates";
import { canChiYear, formatLunarDate, solarToLunar } from "@/lib/lunar";

describe("giờ Việt Nam", () => {
  it("datetime-local hiểu là UTC+7", () => {
    expect(parseVietnamDateTime("2027-01-15T17:30")!.toISOString()).toBe("2027-01-15T10:30:00.000Z");
    expect(parseVietnamDateTime("2027-01-15T03:00")!.toISOString()).toBe("2027-01-14T20:00:00.000Z");
  });

  it("chuỗi hỏng trả null", () => {
    expect(parseVietnamDateTime("")).toBeNull();
    expect(parseVietnamDateTime("abc")).toBeNull();
  });

  it("đổi qua lại không lệch giờ", () => {
    for (const v of ["2027-01-15T17:30", "2027-12-31T23:59", "2028-02-29T00:00"]) {
      expect(toVietnamInputValue(parseVietnamDateTime(v)!)).toBe(v);
    }
  });
});

describe("âm lịch", () => {
  // Mùng 1 Tết đã biết
  const TET: [number, number, number][] = [
    [22, 1, 2023],
    [10, 2, 2024],
    [29, 1, 2025],
    [17, 2, 2026],
    [6, 2, 2027],
  ];
  it.each(TET)("Tết %i/%i/%i là mùng 1 tháng Giêng", (d, m, y) => {
    expect(solarToLunar(d, m, y)).toEqual({ day: 1, month: 1, year: y, leap: false });
  });

  it("ngày trước Tết thuộc năm âm lịch cũ", () => {
    expect(solarToLunar(16, 2, 2026)).toMatchObject({ month: 12, year: 2025 });
  });

  it("tháng nhuận: tháng 6 nhuận năm Ất Tỵ 2025 bắt đầu 25/7/2025", () => {
    expect(solarToLunar(25, 7, 2025)).toEqual({ day: 1, month: 6, year: 2025, leap: true });
    expect(solarToLunar(24, 7, 2025)).toMatchObject({ month: 6, leap: false });
  });

  it("can chi năm", () => {
    expect(canChiYear(2025)).toBe("Ất Tỵ");
    expect(canChiYear(2026)).toBe("Bính Ngọ");
    expect(canChiYear(2027)).toBe("Đinh Mùi");
  });

  it("formatLunarDate tính theo ngày Việt Nam, không theo UTC", () => {
    // 17/02/2026 00:30 giờ VN = 16/02 17:30 UTC
    expect(formatLunarDate(new Date("2026-02-16T17:30:00Z"))).toBe("ngày 01 tháng 01 năm Bính Ngọ");
  });
});
