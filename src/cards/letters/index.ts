import type { CardTemplate, LetterText, ThemeKey } from "../catalog";
import type { Letter } from "./types";
import { CHUC_TET } from "./chuc-tet";
import { GIANG_SINH } from "./giang-sinh";
import { KY_YEU } from "./ky-yeu";
import { MUNG_8_3 } from "./mung-8-3";
import { NGUOI_YEU } from "./nguoi-yeu";
import { SINH_NHAT } from "./sinh-nhat";
import { TO_TINH } from "./to-tinh";
import { VALENTINE } from "./valentine";

/** Lời thư mẫu của từng chủ đề. Import ở server rồi truyền xuống phần cần dùng, để trình duyệt không tải cả 240 lá. */
export const LETTERS: Record<ThemeKey, Letter[]> = {
  "to-tinh": TO_TINH,
  "nguoi-yeu": NGUOI_YEU,
  "sinh-nhat": SINH_NHAT,
  "giang-sinh": GIANG_SINH,
  "chuc-tet": CHUC_TET,
  "mung-8-3": MUNG_8_3,
  valentine: VALENTINE,
  "ky-yeu": KY_YEU,
};

export const letterText = (l: Letter): LetterText => ({ toName: l.to, title: l.title, body: l.body, closing: l.bye, fromName: l.from });
export const sampleOf = (t: CardTemplate) => letterText(LETTERS[t.theme][t.letter]);
