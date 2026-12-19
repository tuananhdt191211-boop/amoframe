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

export const PHOTO_OPENINGS = {
  "thu-hong-sap-do": {
    still: `${DIR}/thu-hong-sap-do/still.webp`,
    envelope: { top: 34, bottom: 68.5 },
    seal: { x: 50.2, y: 57.5, size: 10.5 },
    backdrop: "#4a1015",
    accent: "#e8c9a0",
  },
  "bo-cau-sap-vang": {
    still: `${DIR}/bo-cau-sap-vang/still.webp`,
    envelope: { top: 31, bottom: 70 },
    seal: { x: 50, y: 53.7, size: 23 },
    backdrop: "#4a1a26",
    accent: "#e2c07a",
  },
} satisfies Record<string, PhotoOpeningSpec>;

export type PhotoOpeningId = keyof typeof PHOTO_OPENINGS;
