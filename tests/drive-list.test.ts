import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/settings", () => ({ getSettings: async () => ({}) }));
import { listPublicImages } from "@/lib/google-drive";

afterEach(() => vi.unstubAllGlobals());

it("liệt kê thư mục Drive: đi theo lối tắt, gửi resourcekey, mỗi file một lần", async () => {
  const F = "application/vnd.google-apps.folder";
  const S = "application/vnd.google-apps.shortcut";
  const inside: Record<string, unknown[]> = {
    rootroot00: [
      { id: "photo00001", name: "1.jpg", mimeType: "image/jpeg", size: "10" },
      { id: "short00001", name: "tắt", mimeType: S, shortcutDetails: { targetId: "photo00001", targetMimeType: "image/jpeg" } },
      { id: "short00002", name: "Máy 2", mimeType: S, shortcutDetails: { targetId: "folder0002", targetMimeType: F, targetResourceKey: "0-k2" } },
      { id: "short00003", name: "vòng", mimeType: S, shortcutDetails: { targetId: "rootroot00", targetMimeType: F } },
    ],
    folder0002: [{ id: "photo00002", name: "2.heic", mimeType: "image/heif" }],
  };
  const keys: (string | null)[] = [];
  vi.stubGlobal("fetch", async (u: URL, init: { headers: Record<string, string> }) => {
    keys.push(init.headers["X-Goog-Drive-Resource-Keys"] ?? null);
    const q = u.searchParams.get("q");
    return Response.json(q ? { files: inside[q.match(/'(.+?)'/)![1]] } : { id: "rootroot00", name: "Cưới", mimeType: F });
  });
  const r = await listPublicImages({ kind: "folder", id: "rootroot00", resourceKey: "0-k1" }, "key");
  expect(r.files.map((f) => [f.id, f.ok])).toEqual([["photo00001", true], ["photo00002", false]]);
  expect(keys).toEqual(["rootroot00/0-k1", "rootroot00/0-k1", "folder0002/0-k2"]);
  expect(r.truncated).toBe(false);
});
