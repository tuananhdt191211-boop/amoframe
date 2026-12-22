const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** Tìm không cần dấu: "quynh" khớp "Quỳnh"; số điện thoại khớp dù có dấu cách */
export function matches(query: string, ...texts: (string | null | undefined)[]) {
  const q = plain(query.trim());
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return texts.some((s) => s && (plain(s).includes(q) || (digits.length >= 3 && s.replace(/\D/g, "").includes(digits))));
}
