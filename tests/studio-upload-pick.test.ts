import { expect, it } from "vitest";
import { findSameFiles } from "@/components/studio/upload-pick";
import { parseDriveLink, resourcePair } from "@/lib/google-drive";

const f = (name: string) => new File(["x"], name, { type: "image/jpeg" });

it("ảnh trùng: cùng tên và cùng giờ chụp, không kể đuôi file", async () => {
  const have = [{ id: "1", name: "DSC_0001.JPG", at: 100 }, { id: "2", name: "DSC_0002.jpg", at: null }];
  const r = await findSameFiles([f("DSC_0001.webp"), f("DSC_0002.jpg"), f("DSC_0003.jpg")], have, async () => 100);
  expect([...r]).toEqual([[0, "1"], [1, "2"]]);
});
it("hai máy đánh số trùng nhau nhưng khác giờ chụp thì không phải ảnh trùng", async () => {
  expect((await findSameFiles([f("DSC_0001.jpg")], [{ id: "1", name: "DSC_0001.jpg", at: 100 }], async () => 999)).size).toBe(0);
});
it("hai ảnh cùng tên trong album: mỗi ảnh ghép đúng một file theo giờ", async () => {
  const have = [{ id: "1", name: "a.jpg", at: 1 }, { id: "2", name: "a.jpg", at: 2 }];
  const times = [2, 1];
  expect([...(await findSameFiles([f("a.jpg"), f("a.jpg")], have, async () => times.shift()!))]).toEqual([[0, "2"], [1, "1"]]);
});

const ID = "1AbCdEfGhIjKlMnOpQrStUv";
it("link Drive: thiếu https, kèm chữ, có resourcekey", () => {
  expect(parseDriveLink(`drive.google.com/drive/folders/${ID}`)).toMatchObject({ kind: "folder", id: ID });
  expect(parseDriveLink(`Ảnh cưới: https://drive.google.com/drive/u/0/folders/${ID}?usp=sharing nhé`)).toMatchObject({ kind: "folder", id: ID });
  expect(parseDriveLink(`https://drive.google.com/file/d/${ID}/view?resourcekey=0-ab_C`)).toEqual({ kind: "file", id: ID, resourceKey: "0-ab_C" });
  expect(parseDriveLink(`https://drive.google.com.evil.com/drive/folders/${ID}`)).toBeNull();
  expect(parseDriveLink("https://photos.google.com/abc")).toBeNull();
  expect(resourcePair(ID, "0-ab")).toBe(`${ID}/0-ab`);
  expect(resourcePair(ID, "a\r\nX: 1")).toBeNull();
});
