/**
 * Bản nháp form thiệp cho khung xem trước trực tiếp: các giá trị form (chuỗi) -> JSON -> nén deflate-raw
 * -> base64url, đặt vào ?d= của /preview. Nén vì tiếng Việt có dấu tốn 2–3 byte mỗi ký tự và URL có giới hạn.
 * Giải nén ở server: src/lib/preview.ts.
 */
export async function encodeDraft(values: Record<string, string>) {
  const bytes = new TextEncoder().encode(JSON.stringify(values));
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
