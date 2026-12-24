/**
 * 25 kiểu màn mở "Ảnh cưới" vẽ bằng shader (shot-scenes.ts): nhãn, lời mời chạm, chỗ đặt chữ, thời gian.
 * Thuần dữ liệu: danh sách mẫu, i18n, bộ lọc và ShotOpening cùng đọc ở đây. Không đổi khoá đã phát hành.
 */
type Kind = {
  vi: string;
  en: string;
  /** Lời mời chạm */
  tap: [string, string];
  /** Chỗ đặt tên: giữa màn hình, hay nửa dưới (phần trên là ảnh / vật) */
  at: "mid" | "low";
  /** Chữ sáng trên nền ảnh tối; bỏ trống = theo nền của mẫu (--text) */
  light?: true;
  /** Hết màn là ảnh nét kín màn hình (canvas mờ dần), hay tự trong suốt để lộ thiệp */
  ends: "photo" | "clear";
  /** Giây từ lúc chạm tới lúc mở xong */
  s: number;
  /** Màn "clear": giây mà thiệp bên dưới bắt đầu chạy */
  from?: number;
  /** Biến thể mặc định khi cặp đôi chọn màn này cho mẫu khác */
  v: [number, number, number];
  /** Số điểm ảnh tối đa (nghìn); màn mềm không cần nét */
  px?: number;
  /** Cần thêm: ảnh bìa (màn "photo" luôn cần), giấy, vải, ảnh thứ hai và ba, bản chữ dập, chữ hỷ */
  needs?: ("T" | "P" | "W" | "photos" | "press" | "hy")[];
};

const def = <K extends string>(x: Record<K, Kind>) => x;

export const SCENE = def({
  cuachop: { vi: "Cửa chớp nhà xưa", en: "Old-house shutters", tap: ["Chạm để mở cửa", "Tap to open the shutters"], at: "low", ends: "photo", s: 2.2, v: [0.16, 0, 0] },
  manhtre: { vi: "Mành tre", en: "Bamboo blind", tap: ["Chạm để cuốn mành", "Tap to roll up the blind"], at: "low", ends: "photo", s: 1.9, v: [0.7, 0, 0] },
  giaydo: { vi: "Giấy dó", en: "Dó paper", tap: ["Chạm để soi giấy", "Tap to light the paper"], at: "low", ends: "photo", s: 2, v: [0.4, 0, 0], px: 900 },
  songhy: { vi: "Song hỷ", en: "Double happiness", tap: ["Chạm vào chữ hỷ", "Touch the double happiness"], at: "low", light: true, ends: "photo", s: 1.9, v: [1, 0, 0], needs: ["P", "hy"] },
  denlong: { vi: "Đèn lồng", en: "Silk lanterns", tap: ["Chạm để thả đèn lên", "Tap to raise the lanterns"], at: "low", light: true, ends: "photo", s: 2.1, v: [0, 0, 0], px: 700 },
  sonmai: { vi: "Sơn mài", en: "Lacquer", tap: ["Chạm để mài lớp sơn", "Tap to polish the lacquer"], at: "mid", light: true, ends: "photo", s: 2.1, v: [1.2, 0, 0], px: 1000 },
  gam: { vi: "Gấm hoa cúc", en: "Woven silk brocade", tap: ["Chạm để vén gấm", "Tap to draw the brocade"], at: "mid", light: true, ends: "clear", s: 1.9, from: 0.5, v: [4.6, 0, 0.3] },
  nonla: { vi: "Nón lá", en: "Conical leaf hat", tap: ["Chạm để nâng vành nón", "Tap to lift the hat"], at: "low", ends: "photo", s: 1.9, v: [0, 0.6, 0] },
  gachgio: { vi: "Gạch thông gió", en: "Breeze-block wall", tap: ["Chạm để bước qua", "Tap to step through"], at: "low", ends: "photo", s: 2, v: [0, 4, 0] },
  trongdong: { vi: "Trống đồng", en: "Bronze drum", tap: ["Chạm vào mặt trống", "Touch the drum"], at: "low", light: true, ends: "clear", s: 1.9, from: 0.5, v: [14, 10, 0.72] },
  bongcau: { vi: "Bóng cau", en: "Areca palm shadows", tap: ["Chạm để nắng lên", "Tap to let the sun in"], at: "mid", ends: "photo", s: 1.9, v: [0, 26, 0] },
  gachbong: { vi: "Gạch bông", en: "Cement tiles", tap: ["Chạm để lật gạch", "Tap to turn the tiles"], at: "mid", ends: "clear", s: 2, from: 0.5, v: [0, 6, 1] },
  lattrang: { vi: "Lật trang", en: "Turning page", tap: ["Chạm để lật trang", "Tap to turn the page"], at: "low", ends: "clear", s: 1.9, from: 0.6, v: [2, -0.35, 0.4], needs: ["T", "P"] },
  cuonphim: { vi: "Dải phim", en: "Film strip", tap: ["Chạm để dừng phim", "Tap to stop the film"], at: "low", ends: "photo", s: 2.2, v: [-0.1, 0, 0.5], needs: ["P", "photos"] },
  quatgiay: { vi: "Quạt giấy", en: "Paper fan", tap: ["Chạm để xoè quạt", "Tap to unfold the fan"], at: "low", ends: "photo", s: 1.9, v: [0.56, 1.28, 0.6], needs: ["P"] },
  bokeh: { vi: "Đốm đèn đêm", en: "Night lights", tap: ["Chạm để thấy hai người", "Tap to see the couple"], at: "mid", light: true, ends: "photo", s: 1.9, v: [1, 0, 0], px: 600 },
  saodem: { vi: "Trời sao", en: "Starry sky", tap: ["Chạm để bầu trời quay", "Tap to turn the sky"], at: "mid", light: true, ends: "clear", s: 2.2, from: 1.3, v: [0, -0.2, 0] },
  sactroi: { vi: "Sắc trời", en: "Colours of the sky", tap: ["Chạm để trời sáng", "Tap for daybreak"], at: "mid", ends: "clear", s: 1.7, from: 0.5, v: [0, 0, 0], px: 700 },
  ovom: { vi: "Ô vòm", en: "Archway", tap: ["Chạm để bước qua", "Tap to step through"], at: "low", ends: "photo", s: 1.9, v: [0, 0, 0] },
  satin: { vi: "Lụa satin", en: "Satin", tap: ["Chạm để kéo tấm satin", "Tap to draw the satin"], at: "mid", light: true, ends: "clear", s: 1.8, from: 0.5, v: [0.5, 0.35, 1.2], px: 700 },
  chudap: { vi: "Chữ dập chìm", en: "Letterpress", tap: ["Chạm để mở thiệp", "Tap to open"], at: "mid", ends: "clear", s: 1.5, from: 0.4, v: [0.8, 1, 0], needs: ["P", "press"] },
  anhly: { vi: "Ánh ly thủy tinh", en: "Light through glass", tap: ["Chạm vào ánh sáng", "Touch the light"], at: "mid", ends: "clear", s: 1.9, from: 1, v: [1, 0, 0.3], px: 700, needs: ["W"] },
  chamin: { vi: "Chấm mực in", en: "Halftone print", tap: ["Chạm để ảnh hiện rõ", "Tap to reveal the photo"], at: "low", ends: "photo", s: 1.9, v: [4.6, 0.4, 1], needs: ["P"] },
  tohong: { vi: "Se tơ hồng", en: "The red thread", tap: ["Chạm vào sợi tơ", "Touch the thread"], at: "low", ends: "photo", s: 2.1, v: [52, -0.12, 0.0058], needs: ["P"] },
  phacchi: { vi: "Phác chì", en: "Pencil sketch", tap: ["Chạm để lên màu", "Tap to add colour"], at: "low", ends: "photo", s: 2.1, v: [0.9, 1, 0.3], needs: ["P"] },
});

export type SceneKind = keyof typeof SCENE;
export const SCENE_KINDS = Object.keys(SCENE) as SceneKind[];
/** Màn này không vẽ được nếu cặp đôi chưa có ảnh bìa */
export const needsPhoto = (k: SceneKind) => SCENE[k].ends === "photo" || !!SCENE[k].needs?.includes("T");
export const isScene = (k: string): k is SceneKind => Object.hasOwn(SCENE, k);
export const sceneMap = <T>(f: (k: Kind, key: SceneKind) => T) => Object.fromEntries(SCENE_KINDS.map((k) => [k, f(SCENE[k], k)])) as Record<SceneKind, T>;
