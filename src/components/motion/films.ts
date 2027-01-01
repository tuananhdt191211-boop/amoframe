/**
 * Các thước phim mở thiệp dùng để trang trí trang site (không phải thiệp): lấy đúng phim trong public/mo-thiep/<id>/open.mp4,
 * ảnh chờ nhẹ (khung hình đầu) ở public/phim/<id>.webp. Mọi số là % khung phim 9:16.
 *  - focus: chiều cao tâm vật, để khung cắt ngang vẫn thấy trọn vật;
 *  - print: chỗ trống trên vật ở khung cuối (tờ thiệp, ô ảnh, vòng ống kính), hiện sau `at` giây; `light`: nền phim tối, chữ in màu sáng.
 */
export type FilmSpec = { focus: number; print?: { x: number; y: number; w: number; h: number; at: number; round?: true; light?: true } };

export const FILMS = {
  "giay-song-hy": { focus: 47, print: { x: 50, y: 48.7, w: 62, h: 26, at: 3.3 } },
  "cuon-chieu-thu": { focus: 52, print: { x: 50, y: 48, w: 54, h: 33, at: 3.5 } },
  "cuon-sen-trang": { focus: 52, print: { x: 50, y: 48, w: 54, h: 33, at: 3.5 } },
  "lua-do": { focus: 50, print: { x: 50, y: 50, w: 50, h: 36, at: 2.4 } },
  "sach-ruou": { focus: 50, print: { x: 47.6, y: 50, w: 42, h: 36, at: 2.4 } },
  "kinh-dong": { focus: 50, print: { x: 50, y: 50, w: 37.4, h: 21, at: 1.4, round: true } },
  "pola-kem": { focus: 48, print: { x: 49.93, y: 47.35, w: 42.92, h: 24.06, at: 0.1 } },
  "nhan-do": { focus: 47, print: { x: 50, y: 80.5, w: 84, h: 10, at: 2 } },
  "quat-do": { focus: 53, print: { x: 50, y: 28.5, w: 84, h: 12, at: 2 } },
  "cua-do": { focus: 53, print: { x: 50, y: 55.3, w: 63.6, h: 77.2, at: 0.7 } },
  "cua-trang": { focus: 53 },
  "hoa-do": { focus: 50, print: { x: 50, y: 78, w: 84, h: 12, at: 2.2, light: true } },
  "hoa-dao": { focus: 50 },
  "rem-do": { focus: 50 },
} satisfies Record<string, FilmSpec>;

export type FilmId = keyof typeof FILMS;
