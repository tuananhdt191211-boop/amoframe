import type { Book, BookPhoto } from "./model";

/** Sách mẫu cho trang giới thiệu và lúc mới mở trình làm sách. Ảnh trong public/mau (nguồn ở CREDITS.md); không lưu được ảnh mẫu vào sách thật. */
export const SAMPLE_PHOTOS: BookPhoto[] = (
  [
    ["red", 1200, 1800],
    ["white", 1200, 1800],
    ["letter", 1201, 1800],
    ["bride", 890, 1187],
    ["groom", 1080, 1440],
    ["bouquet", 1200, 1800],
    ["tea", 1800, 1204],
    ["roses", 1800, 1200],
    ["rings", 1440, 1800],
  ] as const
).map(([k, width, height]) => ({ id: `mau:${k}`, key: `/mau/${k}`, width, height }));
export const isSample = (id: string) => id.startsWith("mau:");

const m = (id: string, x?: number, y?: number, z?: number) => ({ id: `mau:${id}`, x, y, z });
/** Ảnh bìa từng kiểu, để bộ sưu tập không lặp một tấm */
const COVER: Record<string, ReturnType<typeof m>> = {
  linen: m("letter"),
  magazine: m("red", 50, 0),
  scrap: m("bouquet"),
  polaroid: m("bride", 50, 40),
  film: m("white", 50, 40, 1.3),
  news: m("white", 50, 42, 1.3),
  heart: m("red", 60, 14, 1.25),
  minimal: m("rings", 50, 60),
  floral: m("white", 50, 82, 1.4),
  silk: m("red", 50, 16),
  music: m("groom", 50, 30),
};

export function sampleBook(designId: string): Book {
  const key = designId.split(".")[0];
  return {
    designId,
    title: "Chuyện của mình",
    nameA: "Minh",
    nameB: "Linh",
    since: "2023-09-12",
    note: "Gửi em, người ở trong mọi tấm ảnh đẹp nhất của anh.",
    cover: key === "booth" ? [m("bride", 50, 40), m("groom", 50, 25), m("red", 50, 14, 1.3), m("white", 50, 41, 1.6)] : [COVER[key] ?? m("red"), null, null, null],
    pages: [
      { k: "one", s: [m("white", 50, 70)], t: "Ngày đầu tiên nắm tay nhau đi hết con phố." },
      { k: "duo", s: [m("bride", 50, 40), m("groom", 50, 30)], t: "Em cười, anh cũng cười." },
      { k: "wide", s: [m("tea")], t: "Hôm hai nhà gặp nhau, ai cũng hồi hộp hơn tụi mình." },
      { k: "full", s: [m("red", 50, 20)], t: "Và mình chọn đi cùng nhau." },
      { k: "strip", s: [m("bouquet"), m("groom", 50, 25), m("bride", 50, 40), m("rings", 50, 62)], t: "Bốn tấm, bốn kiểu, một người thương." },
      { k: "three", s: [m("roses"), m("letter"), m("bouquet")], t: "Những điều nhỏ xíu mà nhớ hoài." },
    ],
    letter: "Cảm ơn em vì đã ở lại, cả những ngày anh vụng về nhất.\n\nCuốn sách này còn nhiều trang trống. Mình cùng chụp tiếp nhé, từ quán cà phê đầu ngõ đến những nơi chưa đặt chân tới.",
  };
}
