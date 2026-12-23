import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/dal", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/site-lang-server", () => ({ getSiteLang: async () => "vi" }));

const { POST } = await import("@/app/api/guests/import-url/route");
const post = (url: string) => POST(new Request("http://localhost/api/guests/import-url", { method: "POST", body: JSON.stringify({ url }) }));
const google = (body: string, status = 200) => {
  const f = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", f);
  return f;
};

afterEach(() => vi.unstubAllGlobals());

describe("nhập khách từ link Google", () => {
  it("đọc đúng tab của Google Sheets", async () => {
    const f = google("Tên,Nhóm\nAnh Nam,Bạn học");
    const res = await post("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMn/edit#gid=42");
    expect((await res.json()).guests).toEqual([{ name: "Anh Nam", group: "Bạn học" }]);
    expect(f).toHaveBeenCalledWith("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMn/export?format=csv&gid=42", expect.anything());
  });

  it("file chưa chia sẻ (Google trả trang đăng nhập) thì chỉ cách mở quyền", async () => {
    google("<!DOCTYPE html><html>Đăng nhập</html>");
    const res = await post("https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("Bất kỳ ai có đường liên kết");
  });

  it("không gọi máy chủ nào ngoài docs.google.com", async () => {
    const f = google("");
    for (const url of ["https://evil.example/spreadsheets/d/1AbCdEfGhIjKlMn", "https://docs.google.com@evil.example/spreadsheets/d/1AbCdEfGhIjKlMn", "http://169.254.169.254/"])
      expect((await post(url)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});
