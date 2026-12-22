import { describe, expect, it } from "vitest";
import { DEFAULT_STORAGE_GB, STORAGE_GB_MAX, STUDIO_LIMITS, storageLimitOf } from "@/lib/studio-tags";

const GB = BigInt(1024 ** 3);
const none = { studioPlan: null, studioPlanUntil: null };

describe("storageLimitOf: dung lượng từng Studio", () => {
  it("mặc định 20GB khi admin chưa mở", () => {
    expect(DEFAULT_STORAGE_GB).toBe(20);
    expect(storageLimitOf({ ...none, storageLimitGb: null })).toBe(STUDIO_LIMITS.MAX_STORAGE_BYTES);
    expect(storageLimitOf({ ...none, storageLimitGb: null })).toBe(BigInt(20) * GB);
    expect(storageLimitOf({ ...none, storageLimitGb: 0 })).toBe(BigInt(20) * GB);
  });
  it("theo số GB admin đặt, chặn ở mức tối đa", () => {
    expect(storageLimitOf({ ...none, storageLimitGb: 100 })).toBe(BigInt(100) * GB);
    expect(storageLimitOf({ ...none, storageLimitGb: 5 })).toBe(BigInt(5) * GB);
    expect(storageLimitOf({ ...none, storageLimitGb: STORAGE_GB_MAX + 1 })).toBe(BigInt(STORAGE_GB_MAX) * GB);
  });
  it("gói còn hạn: lấy mức lớn hơn giữa gói và mức admin mở; hết hạn thì về mức cũ", () => {
    const on = new Date(Date.now() + 60_000);
    const off = new Date(Date.now() - 60_000);
    expect(storageLimitOf({ storageLimitGb: null, studioPlan: "PRO", studioPlanUntil: on })).toBe(BigInt(100) * GB);
    expect(storageLimitOf({ storageLimitGb: 500, studioPlan: "MAX", studioPlanUntil: on })).toBe(BigInt(500) * GB);
    expect(storageLimitOf({ storageLimitGb: null, studioPlan: "MAX", studioPlanUntil: off })).toBe(BigInt(20) * GB);
    expect(storageLimitOf({ storageLimitGb: 50, studioPlan: "MAX", studioPlanUntil: off })).toBe(BigInt(50) * GB);
  });
  it("mỗi ảnh tối đa 100MB", () => {
    expect(STUDIO_LIMITS.MAX_FILE_BYTES).toBe(100 * 1024 * 1024);
  });
});
