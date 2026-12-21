import { describe, expect, it } from "vitest";
import { afterLogin, safeNext } from "@/lib/auth-redirect";

describe("safeNext: chống open redirect", () => {
  it("nhận đường dẫn nội bộ", () => {
    expect(safeNext("/dashboard/new", "USER")).toBe("/dashboard/new");
    expect(safeNext("/invite/abc?ben=nha-trai#xac-nhan", "USER")).toBe("/invite/abc?ben=nha-trai#xac-nhan");
  });

  it("từ chối link ra ngoài và giá trị lạ", () => {
    for (const v of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "", 42, null, "/" + "a".repeat(600)]) {
      expect(safeNext(v, "USER")).toBeNull();
    }
  });

  it("không quay lại trang đăng nhập / đăng ký", () => {
    expect(safeNext("/login", "USER")).toBeNull();
    expect(safeNext("/signup?next=/x", "USER")).toBeNull();
  });

  it("/admin chỉ cho admin và nhân viên", () => {
    expect(safeNext("/admin/orders", "USER")).toBeNull();
    expect(safeNext("/admin", "USER")).toBeNull();
    expect(safeNext("/admin/orders", "STAFF")).toBe("/admin/orders");
    expect(safeNext("/admin", "ADMIN")).toBe("/admin");
    expect(safeNext("/administrator", "USER")).toBe("/administrator");
  });

  it("afterLogin rơi về trang chính theo quyền khi next không hợp lệ", () => {
    expect(afterLogin("USER", "https://evil.com")).toBe("/");
    expect(afterLogin("ADMIN", undefined)).toBe("/admin");
    expect(afterLogin("USER", "/dashboard")).toBe("/dashboard");
  });
});
