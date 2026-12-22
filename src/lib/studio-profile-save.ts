import "server-only";
import { z } from "zod";
import { db } from "./db";
import { LINK_KINDS, LINK_META, normalizeLink } from "./studio-links";
import type { StudioActionState } from "./studio-album-save";
import { SPECIALTIES_BY_ROLE } from "./studio-tags";

/** Hồ sơ Studio: dùng chung cho server action trên web và API của app Amoframe Studio */

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Tên đường dẫn tối thiểu 3 ký tự")
    .max(30, "Tên đường dẫn tối đa 30 ký tự")
    .regex(/^[a-z0-9-]+$/, "Chỉ dùng chữ thường không dấu, số và dấu gạch ngang"),
  displayName: z.string().trim().min(2, "Nhập tên hiển thị").max(60),
  role: z.enum(["PHOTOGRAPHER", "ARTIST", "CLIENT"], "Chọn bạn là ai"),
  bio: z.string().trim().max(1500, "Giới thiệu tối đa 1.500 ký tự").optional().default(""),
  contactZalo: z.string().trim().max(20).optional().default(""),
  location: z.string().trim().max(80, "Khu vực tối đa 80 ký tự").optional().default(""),
  isPublic: z.boolean().default(true),
});

/** Tạo / sửa hồ sơ Studio. `username` = đường dẫn mới và cũ, nơi gọi làm mới các trang công khai tương ứng */
export async function saveCreatorProfileFor(user: { id: string }, formData: FormData): Promise<StudioActionState & { usernames?: string[] }> {
  const raw = {
    username: String(formData.get("username") ?? ""),
    displayName: String(formData.get("displayName") ?? ""),
    role: String(formData.get("role") ?? "PHOTOGRAPHER"),
    bio: String(formData.get("bio") ?? ""),
    contactZalo: String(formData.get("contactZalo") ?? ""),
    location: String(formData.get("location") ?? ""),
    ...Object.fromEntries(LINK_KINDS.map((k) => [LINK_META[k].field, String(formData.get(LINK_META[k].field) ?? "").slice(0, 300)])),
  };

  // Liên kết cá nhân: chuẩn hóa thành URL https đúng mạng xã hội, lỗi thì báo theo từng ô
  const links: Record<string, string | null> = {};
  const linkErrors: Record<string, string[]> = {};
  for (const k of LINK_KINDS) {
    const field = LINK_META[k].field;
    const r = normalizeLink(k, raw[field as keyof typeof raw] ?? "");
    if (r && typeof r === "object") linkErrors[field] = [r.error];
    else links[field] = r;
  }

  const parsed = profileSchema.safeParse({
    ...raw,
    isPublic: formData.get("isPublic") === "on",
  });
  // Chỉ giữ thẻ thuộc vai trò đang chọn (form có thể còn gửi thẻ của vai trò cũ)
  const roleTags = new Set<string>((SPECIALTIES_BY_ROLE[raw.role as keyof typeof SPECIALTIES_BY_ROLE] ?? []).map((t) => t.value));
  const specialties = [...new Set(formData.getAll("specialties").map(String))].filter((v) => roleTags.has(v)).slice(0, 12);
  // Ô chọn cũng được trả lại để form khôi phục khi lỗi
  const echo = { ...raw, specialties: specialties.join(","), isPublic: formData.get("isPublic") === "on" ? "on" : "" };

  if (!parsed.success || Object.keys(linkErrors).length) {
    return {
      error: "Vui lòng kiểm tra lại thông tin",
      fieldErrors: { ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors), ...linkErrors },
      values: echo,
    };
  }
  const existing = await db.creatorProfile.findUnique({ where: { userId: user.id }, include: { _count: { select: { albums: true } } } });
  // Hồ sơ khách hàng không có album: phải xóa album trước khi chuyển sang
  if (parsed.data.role === "CLIENT" && existing && existing._count.albums > 0) {
    return {
      error: "Studio đang có album. Xóa hết album trước khi chuyển sang hồ sơ Khách hàng.",
      fieldErrors: { role: ["Còn album nên chưa chuyển sang Khách hàng được"] },
      values: echo,
    };
  }

  const conflict = await db.creatorProfile.findFirst({
    where: {
      username: parsed.data.username,
      NOT: { userId: user.id },
    },
  });
  if (conflict) {
    return {
      error: "Đường dẫn username này đã có người dùng",
      fieldErrors: { username: ["Đã có người sử dụng"] },
      values: echo,
    };
  }

  const oldUsername = existing?.username;
  // Hồ sơ bị admin ẩn vì vi phạm: chủ hồ sơ không tự công khai lại được
  if (existing?.adminHiddenAt) parsed.data.isPublic = false;

  await db.creatorProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      ...parsed.data,
      ...links,
      bio: parsed.data.bio || null,
      contactZalo: parsed.data.contactZalo || null,
      location: parsed.data.location || null,
      specialties,
    },
    update: {
      ...parsed.data,
      ...links,
      bio: parsed.data.bio || null,
      contactZalo: parsed.data.contactZalo || null,
      location: parsed.data.location || null,
      specialties,
    },
  });

  return { ok: true, values: echo, usernames: [...new Set([parsed.data.username, oldUsername ?? parsed.data.username])] };
}
