import { describe, expect, it } from "vitest";
import { DEFAULT_STORAGE_GB, STORAGE_GB_MAX, STUDIO_LIMITS, storageLimitOf } from "@/lib/studio-tags";

const GB = BigInt(1024 ** 3);

describe("storageLimitOf: dung lượng từng Studio", () => {
  it("mặc định 20GB khi admin chưa mở", () => {
    expect(DEFAULT_STORAGE_GB).toBe(20);
    expect(storageLimitOf({})).toBe(STUDIO_LIMITS.MAX_STORAGE_BYTES);
    expect(storageLimitOf({ storageLimitGb: null })).toBe(BigInt(20) * GB);
    expect(storageLimitOf({ storageLimitGb: 0 })).toBe(BigInt(20) * GB);
  });
  it("theo số GB admin đặt, chặn ở mức tối đa", () => {
    expect(storageLimitOf({ storageLimitGb: 100 })).toBe(BigInt(100) * GB);
    expect(storageLimitOf({ storageLimitGb: 5 })).toBe(BigInt(5) * GB);
    expect(storageLimitOf({ storageLimitGb: STORAGE_GB_MAX + 1 })).toBe(BigInt(STORAGE_GB_MAX) * GB);
  });
  it("mỗi ảnh tối đa 100MB", () => {
    expect(STUDIO_LIMITS.MAX_FILE_BYTES).toBe(100 * 1024 * 1024);
  });
});
