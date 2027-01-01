import { getCardTemplate, type ThemeKey } from "@/cards/catalog";

/** Ba mẫu đại diện của mỗi dịp (lá đầu làm bìa ở /cards) và ngày của dịp đó */
const PICK: Record<ThemeKey, [covers: [string, string, string], vi: string, en: string]> = {
  "nam-moi": [["nang-ly.khung", "phao-hoa.dem", "binh-minh.buu-thiep"], "Mùng 1 tháng 1", "1 January"],
  "chuc-tet": [["canh-dao.cuon", "banh-chung.khung", "canh-mai.buu-thiep"], "Mùng Một tháng Giêng", "First day of the lunar year"],
  valentine: [["hong-nhung.vom", "gau-bong.khung", "so-co-la.ke"], "14 tháng 2", "14 February"],
  "mung-8-3": [["non-la.khung", "bo-hong.vom", "tulip.buu-thiep"], "8 tháng 3", "8 March"],
  "ngay-cua-me": [["sen.khung", "me-con.buu-thiep", "hong-phan.vom"], "Chủ nhật thứ hai của tháng 5", "Second Sunday of May"],
  "thieu-nhi": [["canh-dieu.buu-thiep", "khung-long.o-ly", "gau-truc.cham"], "1 tháng 6", "1 June"],
  "ngay-cua-cha": [["cau-ca.buu-thiep", "bo-con.khung", "o-to.may-bay"], "Chủ nhật thứ ba của tháng 6", "Third Sunday of June"],
  "vu-lan": [["hong-do.khung", "sen-hong.cuon", "hoa-dang.dem"], "Rằm tháng Bảy", "Seventh full moon"],
  "trung-thu": [["den-ong-sao.dem", "tho-ngoc.buu-thiep", "banh-nuong.khung"], "Rằm tháng Tám", "Eighth full moon"],
  "phu-nu-20-10": [["mu-rong-vanh.mau", "non-la.vom", "sen-hong.khung"], "20 tháng 10", "20 October"],
  "nha-giao": [["bang-phan.o-ly", "co-giao.buu-thiep", "huong-duong.khung"], "20 tháng 11", "20 November"],
  "giang-sinh": [["canh-thong.khung", "ong-gia-noel.buu-thiep", "nguoi-tuyet.dem"], "25 tháng 12", "25 December"],
  "to-tinh": [["xe-dap.buu-thiep", "hong-phan.khung", "canh-dao.ke"], "", ""],
  "nguoi-yeu": [["mau-don.vom", "rai-ca.buu-thiep", "hong-cam.khung"], "", ""],
  "sinh-nhat": [["banh-kem.buu-thiep", "bong-bay.khung", "vuon-hoa.vom"], "", ""],
  "ky-yeu": [["canh-phuong.ke", "mu-cu-nhan.buu-thiep", "hoa-tot-nghiep.khung"], "", ""],
};

export const coversOf = (k: ThemeKey) => PICK[k][0].map((id) => getCardTemplate(`${k}.${id}`)!);
export const dayOf = (k: ThemeKey) => ({ vi: PICK[k][1], en: PICK[k][2] });
