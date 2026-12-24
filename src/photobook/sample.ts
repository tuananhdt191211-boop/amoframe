import type { Book, BookPhoto } from "./model";

/**
 * Sách mẫu cho trang giới thiệu và lúc mới mở trình làm sách. Photobook dành cho mọi cặp đôi, KHÔNG dính tới đám cưới:
 * ảnh mẫu là cảnh hẹn hò tự vẽ (public/photobook, scripts/gen-photobook-samples.mjs), đừng dùng ảnh cưới trong public/mau.
 * Ảnh mẫu không lưu được vào sách thật.
 */
export const SAMPLE_PHOTOS: BookPhoto[] = (
  [
    ["hoang-hon", 1200, 1800],
    ["mua-dem", 1200, 1800],
    ["ca-phe", 1200, 1800],
    ["vong-quay", 1200, 1800],
    ["hoa", 1200, 1800],
    ["cua-so", 1200, 1800],
    ["tim-den", 1200, 1800],
    ["da-ngoai", 1800, 1200],
    ["nui", 1800, 1200],
  ] as const
).map(([k, width, height]) => ({ id: `mau:${k}`, key: `/photobook/${k}`, width, height }));
export const isSample = (id: string) => id.startsWith("mau:");

const m = (id: string, x?: number, y?: number, z?: number) => ({ id: `mau:${id}`, x, y, z });
/** Ảnh bìa từng kiểu, để bộ sưu tập không lặp một tấm */
const COVER: Record<string, ReturnType<typeof m>> = {
  linen: m("hoang-hon", 50, 85),
  magazine: m("mua-dem"),
  scrap: m("ca-phe", 50, 30),
  polaroid: m("vong-quay", 50, 60),
  film: m("mua-dem", 50, 72),
  news: m("nui"),
  heart: m("hoang-hon", 50, 78),
  minimal: m("cua-so", 50, 50),
  floral: m("da-ngoai", 52, 100, 1.5),
  silk: m("tim-den", 50, 75),
  music: m("da-ngoai", 52, 90, 1.2),
};

export function sampleBook(designId: string): Book {
  const key = designId.split(".")[0];
  return {
    designId,
    title: "Chuyện của mình",
    nameA: "Minh",
    nameB: "Linh",
    since: "2023-09-12",
    note: "Gửi em, người ở trong mọi ngày vui của anh.",
    cover: key === "booth" ? [m("hoang-hon", 50, 80), m("mua-dem", 50, 72), m("vong-quay", 50, 90), m("tim-den", 50, 80)] : [COVER[key] ?? m("hoang-hon"), null, null, null],
    pages: [
      { k: "one", s: [m("ca-phe")], t: "Buổi hẹn đầu tiên, hai đứa ngồi tới lúc quán đóng cửa." },
      { k: "duo", s: [m("mua-dem", 50, 80), m("cua-so")], t: "Mưa, chung một cái ô." },
      { k: "wide", s: [m("da-ngoai", 50, 70)], t: "Chủ nhật trốn thành phố, mang theo mỗi cái giỏ." },
      { k: "full", s: [m("hoang-hon", 50, 60)], t: "Mình đã đứng đây tới khi mặt trời lặn hẳn." },
      { k: "strip", s: [m("vong-quay", 50, 40), m("hoa", 50, 30), m("tim-den", 50, 80), m("nui")], t: "Bốn tấm, bốn nơi, một người thương." },
      { k: "three", s: [m("nui"), m("hoa"), m("vong-quay")], t: "Những điều nhỏ xíu mà nhớ hoài." },
    ],
    letter: "Cảm ơn em vì đã ở lại, cả những ngày anh vụng về nhất.\n\nCuốn sách này còn nhiều trang trống. Mình cùng chụp tiếp nhé, từ quán cà phê đầu ngõ đến những nơi chưa đặt chân tới.",
  };
}
