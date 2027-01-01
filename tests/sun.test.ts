import { expect, it } from "vitest";
import { findPlace, sunTimes } from "@/lib/sun";

const vn = (d: Date) => new Date(+d + 7 * 3600_000).toISOString().slice(11, 16);
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const near = (d: Date, hm: string) => expect(Math.abs(mins(vn(d)) - mins(hm)), `${vn(d)} so với ${hm}`).toBeLessThanOrEqual(4);

it("giờ mọc, lặn khớp bảng thiên văn ở hai đầu đất nước", () => {
  const hn = { lat: 21.03, lng: 105.85 };
  const sg = { lat: 10.78, lng: 106.7 };
  near(sunTimes("2026-06-21", hn).sunrise, "05:16");
  near(sunTimes("2026-06-21", hn).sunset, "18:42");
  near(sunTimes("2026-12-21", hn).sunset, "17:20");
  near(sunTimes("2026-12-21", sg).sunrise, "06:07");
  near(sunTimes("2026-12-21", sg).sunset, "17:36");
  const s = sunTimes("2026-12-21", sg);
  expect(+s.eveningStart).toBeLessThan(+s.sunset);
  expect(+s.blueEnd).toBeGreaterThan(+s.sunset);
});
it("nhận tỉnh thành từ địa chỉ gõ tự do", () => {
  expect(findPlace("Nhà hàng Riverside, Q.7")?.name).toBe("TP.HCM");
  expect(findPlace("doi che cau dat, da lat")?.name).toBe("Đà Lạt");
  expect(findPlace("Khách sạn Hà Nội, 5 Trần Phú, Nha Trang")?.name).toBe("Nha Trang");
  expect(findPlace("Vườn hoa huệ")).toBeNull();
  expect(findPlace("Nhà hàng ABC", "Hà Nội · nhận chụp toàn quốc")?.name).toBe("Hà Nội");
  expect(findPlace(null, undefined)).toBeNull();
});
