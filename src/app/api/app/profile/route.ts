import { appRoute, appUser, checkState, readBody, refreshTags, toForm } from "@/lib/app-api";
import { fileVersion } from "@/lib/app-data";
import type { AppProfileForm } from "@/lib/app-types";
import { db } from "@/lib/db";
import { slugify } from "@/lib/slug";
import { saveCreatorProfileFor } from "@/lib/studio-profile-save";
import { SPECIALTIES_BY_ROLE, STUDIO_FEED_TAG, studioProfileTag } from "@/lib/studio-tags";

const options = (role: "PHOTOGRAPHER" | "ARTIST") => SPECIALTIES_BY_ROLE[role].map((s) => ({ value: s.value, vi: s.label, en: s.en }));

async function read(user: { id: string; name: string | null }): Promise<AppProfileForm> {
  const p = await db.creatorProfile.findUnique({ where: { userId: user.id } });
  const image = (kind: string, key: string | null | undefined) => (p && key ? `/api/studio/profile/${p.id}/${kind}?v=${fileVersion(key)}` : null);
  return {
    isNew: !p,
    adminHidden: !!p?.adminHiddenAt,
    images: { avatar: image("avatar", p?.avatarKey), cover: image("cover", p?.coverKey), watermark: image("watermark", p?.watermarkKey) },
    values: {
      username: p?.username ?? slugify(user.name ?? "").slice(0, 30),
      displayName: p?.displayName ?? user.name ?? "",
      role: p?.role ?? "PHOTOGRAPHER",
      bio: p?.bio ?? "",
      contactZalo: p?.contactZalo ?? "",
      location: p?.location ?? "",
      websiteUrl: p?.websiteUrl ?? "",
      instagramUrl: p?.instagramUrl ?? "",
      facebookUrl: p?.facebookUrl ?? "",
      tiktokUrl: p?.tiktokUrl ?? "",
      specialties: p?.specialties ?? [],
      isPublic: p?.isPublic ?? true,
    },
    specialties: { PHOTOGRAPHER: options("PHOTOGRAPHER"), ARTIST: options("ARTIST") },
  };
}

/** Hồ sơ Studio để sửa; tài khoản chưa có hồ sơ thì trả form trống (isNew) */
export async function GET(request: Request) {
  return appRoute(request, async () => read(await appUser()));
}

/** Tạo hoặc sửa hồ sơ, các ô giống form trên web */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const user = await appUser();
    const { usernames, ...state } = await saveCreatorProfileFor(user, toForm(await readBody(request)));
    checkState(state, lang);
    refreshTags(...(usernames ?? []).map(studioProfileTag), STUDIO_FEED_TAG);
    return read(user);
  });
}
