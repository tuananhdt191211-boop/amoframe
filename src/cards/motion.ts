import { CORNER, GARLAND, type Asset } from "./catalog";

/**
 * Cách từng hình trang trí cử động trên lá thư đã mở (cards.css, `.is-open .tl-img[data-m]`): tim đập, bướm vỗ cánh, chuông lắc, sao nhấp nháy…
 * Hình không có tên ở đây: hoa thật thì đung đưa, còn lại nghiêng nhẹ. Máy cảm ứng chỉ chạy vài nhịp rồi dừng.
 */
export type Motion = "sway" | "tilt" | "bob" | "beat" | "flutter" | "twinkle" | "ring" | "hop" | "spin" | "drive" | "breeze" | "drop";

const GROUPS: Partial<Record<Motion, string>> = {
  beat: "tim hai-tim tim-lap-lanh tim-mui-ten tim-no thu-tim nu-hon nhan r:tim-vang me-con bo-con",
  flutter: "buom bo-cau",
  twinkle: "ngoi-sao r:sao-vang r:tuyet-vang r:tuyet-bac r:phao-hoa r:nguyet-que vuong-mien phao-que bong-guong mat-troi trang-ram den-dau",
  ring: "chuong long-den phao tat mu-tot-nghiep huy-chuong r:chau-do r:chau-vang chia-khoa dong-ho dong-ho-tay den-ong-sao ca-vat",
  bob: "bong-bay may trang may-bay ten-lua cau-vong thien-nga rai-ca not-nhac dieu binh-minh cau-ca",
  hop: "gau-bong meo tho gau ga-con canh-cut tuan-loc ong-gia-noel nguoi-tuyet hong-hac de cupcake banh-kem hop-qua dau-tay cherry quyt keo tra-sua co-cu-nhan cau-cu-nhan ba-lo cup-vang banh-trung-thu banh-chung tho-ngoc su-tu trong khung-long ky-lan ro-bot gau-truc ngua-go cu-meo noi-canh tao-do",
  spin: "bong-ro vong-quay bong-da dia-cau yo-yo cuon-len",
  drive: "xe-dap xe-may o-to",
  sway: "hoa-hong tulip-3d hoa-anh-dao hoa-cuc bo-hoa huong-duong co-bon-la la sen-3d cay-thong la-phong nen keo-mut chau-cay dam-but non-la mu-rong-vanh",
};
const BY_NAME = new Map(Object.entries(GROUPS).flatMap(([m, names]) => names.split(" ").map((n) => [n.includes(":") ? n : `s:${n}`, m as Motion])));

export function motionOf(a: Asset): Motion {
  if (CORNER.has(a)) return "breeze";
  if (GARLAND.has(a)) return "drop";
  return BY_NAME.get(a) ?? (a[0] === "f" ? "sway" : "tilt");
}

export const motionNames = [...BY_NAME.keys()] as Asset[];
