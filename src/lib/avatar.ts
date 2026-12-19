/**
 * Ảnh đại diện tài khoản (User.avatarKey): ảnh vuông WebP 256px ở avatar/{userId}/{tên}.webp,
 * phát công khai qua /media (khóa đổi mỗi lần tải nên cache vĩnh viễn được). Dùng được ở server lẫn client.
 * Tải / gỡ qua POST | DELETE /api/tai-khoan/anh-dai-dien, đổi ở /dashboard/tai-khoan.
 */
export const AVATAR_KEY_RE = /^avatar\/[a-z0-9]+\/[a-z0-9]+\.webp$/;
export const AVATAR_MAX_BYTES = 10 * 1024 * 1024;

export const userAvatarUrl = (key: string | null | undefined) => (key && AVATAR_KEY_RE.test(key) ? `/media/${key}` : null);
