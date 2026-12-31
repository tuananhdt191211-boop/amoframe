import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

vi.mock("@/lib/custom-domain", () => ({ mainHost: () => "example.test" }));

it("đích trang chủ cá nhân không chuyển ngược về chính URL vừa viết lại", async () => {
  const headers = { host: "example.test", cookie: "session=test" };
  const result = await proxy(new NextRequest("https://example.test/?ref=test", {headers}));
  const target = result.headers.get("x-middleware-rewrite");
  expect(target).toBe("https://example.test/home?ref=test");
  const page = await proxy(new NextRequest(target!, {headers}));
  expect(page.headers.has("location")).toBe(false);
  expect(page.headers.get("x-middleware-next")).toBe("1");
});
