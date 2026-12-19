/** Chuỗi tìm kiếm không dấu, chữ thường, chỉ chữ/số/khoảng trắng (an toàn khi đặt vào selector CSS) */
export function searchKey(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
