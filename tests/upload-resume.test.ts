import { beforeEach, describe, expect, it } from "vitest";
import { beginBatch, finishBatch, forgetPending, markDone, pendingFromLastTime } from "@/components/studio/upload-resume";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const file = (name: string, size = 100) => new File([new Uint8Array(size)], name, { lastModified: 1_700_000_000_000 });

describe("tải tiếp ảnh còn dở", () => {
  beforeEach(() => store.clear());

  it("tải lại trang giữa chừng: chọn lại thì bỏ qua ảnh đã lên", () => {
    const files = [file("a.jpg"), file("b.jpg"), file("c.jpg")];
    beginBatch("al1", files);
    markDone("al1", files[0]);
    // trang tải lại ở đây: không gọi finishBatch
    expect(pendingFromLastTime("al1")).toMatchObject({ left: 2, total: 3, names: ["b.jpg", "c.jpg"] });
    const again = beginBatch("al1", [file("a.jpg"), file("b.jpg"), file("c.jpg")]);
    expect(again.alreadyDone(file("a.jpg"))).toBe(true);
    expect(again.alreadyDone(file("b.jpg"))).toBe(false);
  });

  it("cùng tên nhưng khác file thì không bỏ qua", () => {
    beginBatch("al1", [file("a.jpg")]);
    markDone("al1", file("a.jpg"));
    beginBatch("al1", [file("b.jpg")]);
    const again = beginBatch("al1", [file("a.jpg", 999)]);
    expect(again.alreadyDone(file("a.jpg", 999))).toBe(false);
  });

  it("lượt xong hết thì quên hẳn: xóa ảnh rồi tải lại vẫn được", () => {
    const files = [file("a.jpg"), file("b.jpg")];
    beginBatch("al1", files);
    files.forEach((f) => markDone("al1", f));
    finishBatch("al1");
    expect(pendingFromLastTime("al1")).toBeNull();
    expect(beginBatch("al1", [file("a.jpg")]).alreadyDone(file("a.jpg"))).toBe(false);
  });

  it("còn ảnh lỗi thì giữ lại để lần sau tải tiếp; Bỏ qua thì quên", () => {
    const files = [file("a.jpg"), file("b.jpg")];
    beginBatch("al1", files);
    markDone("al1", files[0]);
    finishBatch("al1");
    expect(pendingFromLastTime("al1")?.left).toBe(1);
    forgetPending("al1");
    expect(pendingFromLastTime("al1")).toBeNull();
  });

  it("mỗi album nhớ riêng", () => {
    beginBatch("al1", [file("a.jpg")]);
    expect(pendingFromLastTime("al2")).toBeNull();
  });
});
