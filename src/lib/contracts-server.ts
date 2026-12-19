import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "./dal";
import { db } from "./db";
import { siteUrl } from "./site";
import { isCreatorRole } from "./studio-tags";

/** Hồ sơ Studio của người đang đăng nhập (chỉ thợ ảnh / họa sĩ mới có hợp đồng) */
export async function myContractProfile() {
  const user = await requireUser();
  const p = await db.creatorProfile.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      role: true,
      username: true,
      displayName: true,
      bankBin: true,
      bankAccountNo: true,
      bankAccountName: true,
      contractPhone: true,
      contractAddress: true,
      contractTerms: true,
      contactZalo: true,
    },
  });
  if (!p || !isCreatorRole(p.role)) redirect("/dashboard/studio");
  return p;
}

/** Link gửi khách xem và ký */
export const contractLink = (token: string) => `${siteUrl()}/contract/${token}`;
