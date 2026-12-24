/** Một lời thư viết sẵn. Người dùng sửa thoải mái, hoặc đổi sang lời khác cùng chủ đề. */
export type Letter = {
  /** Thư này hợp để ai gửi ai (hiện trong ô "Đổi lời thư") */
  who: string;
  to: string;
  title: string;
  /** Lời kết trước chữ ký */
  bye: string;
  from: string;
  /** Các đoạn cách nhau bằng dòng trống */
  body: string;
};

export const L = (who: string, to: string, title: string, bye: string, from: string, body: string): Letter => ({ who, to, title, bye, from, body });
