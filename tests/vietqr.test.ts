import { describe, expect, it } from "vitest";
import { vietQrPayload } from "@/lib/vietqr";

/** Đọc chuỗi TLV của EMVCo thành map id → value */
function parseTlv(s: string) {
  const out = new Map<string, string>();
  for (let i = 0; i < s.length; ) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

/** CRC-16/CCITT-FALSE viết lại độc lập để đối chiếu */
function crc(data: string) {
  let c = 0xffff;
  for (const ch of Buffer.from(data, "utf8")) {
    for (let b = 0; b < 8; b++) {
      const bit = ((ch >> (7 - b)) & 1) ^ ((c >> 15) & 1);
      c = ((c << 1) & 0xffff) ^ (bit ? 0x1021 : 0);
    }
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

describe("mã QR VietQR", () => {
  it("bộ CRC đối chiếu đúng chuẩn (vector 123456789 → 29B1)", () => {
    expect(crc("123456789")).toBe("29B1");
  });

  it("QR có số tiền: đủ trường và CRC khớp", () => {
    const p = vietQrPayload("970436", "0123456789", "WDLABC234", 110000);
    const f = parseTlv(p);
    expect(f.get("00")).toBe("01");
    expect(f.get("01")).toBe("12");
    expect(f.get("53")).toBe("704");
    expect(f.get("54")).toBe("110000");
    expect(f.get("58")).toBe("VN");
    const merchant = parseTlv(f.get("38")!);
    expect(merchant.get("00")).toBe("A000000727");
    expect(merchant.get("02")).toBe("QRIBFTTA");
    const bene = parseTlv(merchant.get("01")!);
    expect(bene.get("00")).toBe("970436");
    expect(bene.get("01")).toBe("0123456789");
    expect(parseTlv(f.get("62")!).get("08")).toBe("WDLABC234");
    expect(p.slice(-4)).toBe(crc(p.slice(0, -4)));
  });

  it("QR tĩnh (không số tiền) và nội dung dài bị cắt 25 ký tự", () => {
    const p = vietQrPayload("970418", "999888777", "x".repeat(40));
    const f = parseTlv(p);
    expect(f.get("01")).toBe("11");
    expect(f.has("54")).toBe(false);
    expect(parseTlv(f.get("62")!).get("08")).toHaveLength(25);
    expect(p.slice(-4)).toBe(crc(p.slice(0, -4)));
  });
});
