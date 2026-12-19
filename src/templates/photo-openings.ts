/**
 * Màn mở thiệp dựng từ ảnh / video thật (PhotoOpening.tsx), thay cho màn vẽ bằng code.
 * Mỗi bộ là các file trong public/mo-thiep/<id>/:
 *  - still.webp: ảnh phong bì đang đóng, khung dọc 9:16 (nên ≥ 1080×1920), phong bì ở giữa,
 *    còn khoảng nền trống phía trên và dưới để in tên, ngày cưới, tên khách;
 *  - open.mp4 (tùy chọn): video 3-6 giây, cùng khung hình đầu với still.webp
 *    (dấu sáp vỡ, nắp mở, thiệp trượt ra), H.264, không tiếng, không lặp. Không có thì màn mở
 *    phóng máy vào con dấu rồi lóe sáng sang thiệp.
 * Toạ độ tính theo phần trăm ảnh: đo trên ảnh gốc.
 * Ảnh phải có giấy phép thương mại (tự tạo hoặc mua), không lấy ảnh trên mạng.
 * Hai ảnh gốc (thu-hong-sap-do, bo-cau-sap-vang) do chủ dự án tạo bằng AI; các bộ còn lại là bản
 * đổi màu vải / sáp của hai ảnh đó (đổi sắc độ theo vùng, giữ nguyên thân phong bì giấy kem),
 * nên dùng chung toạ độ phong bì và con dấu với ảnh gốc.
 */
export type PhotoOpeningSpec = {
  still: string;
  video?: string;
  /** Mép trên / dưới của phong bì (% chiều cao ảnh): chữ nằm phía trên và phía dưới */
  envelope: { top: number; bottom: number };
  /** Tâm con dấu (% ảnh) và đường kính (% chiều rộng ảnh): vùng chạm, ánh lấp lánh, điểm phóng tới */
  seal: { x: number; y: number; size: number };
  /** Màu nền (lấy từ ảnh) cho vùng ngoài khung ảnh khi màn hình không đúng tỉ lệ 9:16 */
  backdrop: string;
  /** Màu chữ nhấn ("&", đường kẻ): thường là màu nhũ của con dấu */
  accent: string;
};

const DIR = "/mo-thiep";

/** Phong bì kem dập nổi hoa văn, dấu sáp hoa hồng, nền giấy vân nhung (dấu cùng màu nền) */
const rose = (id: string, backdrop: string, accent = "#ead6b4"): PhotoOpeningSpec => ({
  still: `${DIR}/${id}/still.webp`,
  envelope: { top: 34, bottom: 68.5 },
  seal: { x: 50.2, y: 58.6, size: 13 },
  backdrop,
  accent,
});

/** Phong bì giấy màu trơn, dấu sáp vàng hình bồ câu, nền giấy cùng màu */
const dove = (id: string, backdrop: string, extra?: Partial<PhotoOpeningSpec>): PhotoOpeningSpec => ({
  still: `${DIR}/${id}/still.webp`,
  envelope: { top: 31, bottom: 70 },
  seal: { x: 50, y: 53.7, size: 23 },
  backdrop,
  accent: "#e6c78a",
  ...extra,
});

export const PHOTO_OPENINGS = {
  "thu-hong-sap-do": rose("thu-hong-sap-do", "#4a1015", "#e8c9a0"),
  "thu-hong-navy": rose("thu-hong-navy", "#1a2338"),
  "thu-hong-luc-bao": rose("thu-hong-luc-bao", "#163024"),
  "thu-hong-tim": rose("thu-hong-tim", "#33243b"),
  "thu-hong-dat-nung": rose("thu-hong-dat-nung", "#5a2c18"),
  "thu-hong-than": rose("thu-hong-than", "#262422"),
  "thu-hong-nau": rose("thu-hong-nau", "#3b2a1e"),
  "bo-cau-sap-vang": dove("bo-cau-sap-vang", "#4a1a26", { accent: "#e2c07a" }),
  "bo-cau-navy": dove("bo-cau-navy", "#1a2034"),
  "bo-cau-xanh-rung": dove("bo-cau-xanh-rung", "#1c3326"),
  "bo-cau-den": dove("bo-cau-den", "#2a2826"),
  "bo-cau-hong": dove("bo-cau-hong", "#9c7a7e", { accent: "#f3dca6" }),
  "bo-cau-xanh-khoi": dove("bo-cau-xanh-khoi", "#5c6b7a"),
  "bo-cau-xanh-reu": dove("bo-cau-xanh-reu", "#66755a"),
} satisfies Record<string, PhotoOpeningSpec>;

export type PhotoOpeningId = keyof typeof PHOTO_OPENINGS;
