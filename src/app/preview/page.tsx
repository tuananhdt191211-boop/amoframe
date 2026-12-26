import type { Metadata } from "next";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getPlayerTracks } from "@/lib/music";
import { hasPermission } from "@/lib/permissions";
import { PLANS, initialPlan } from "@/lib/plans";
import { decodeDraft, draftToInvitation } from "@/lib/preview";
import { getTemplate } from "@/templates";
import { applyDesign } from "@/templates/design";
import { Invitation } from "@/templates/Invitation";
import { SongRequestForm } from "../invite/[slug]/SongRequestForm";
import { PhotoSlotPicker } from "./PhotoSlotPicker";

/*
 * Khung xem trước trực tiếp của form tạo/sửa thiệp (nhúng bằng iframe trong WeddingForm).
 * ?d= là bản nháp form đã nén (src/lib/draft.ts), ?w= là id thiệp đang sửa (để lấy ảnh và nhạc riêng),
 * ?mo= có giá trị thì hiện cả màn mở thiệp.
 * Không lưu gì; chỉ chủ thiệp xem được ảnh/nhạc riêng của thiệp mình.
 */
export const instant = false;
export const metadata: Metadata = { title: "Xem trước thiệp", robots: { index: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function LivePreviewPage({ searchParams }: PageProps<"/preview">) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  const draft = draftToInvitation(decodeDraft(one(sp.d)));

  const weddingId = one(sp.w);
  const canEditAny = hasPermission(user, "wedding:edit_any");
  const wedding = weddingId
    ? await db.wedding.findFirst({
        where: canEditAny ? { id: weddingId } : { id: weddingId, ownerId: user.id },
        select: {
          id: true,
          plan: true,
          groomPhotoId: true,
          bridePhotoId: true,
          sectionPhotos: true,
          photos: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: { id: true, storageKey: true, width: true, height: true },
          },
        },
      })
    : null;
  const plan = PLANS[wedding?.plan ?? initialPlan(user.role)];
  const tracks = await getPlayerTracks(draft.trackIds, wedding?.id ?? null, plan.maxTracks, user.id);
  const note = (text: string) => <p className="text-center text-sm italic text-[var(--muted)]">{text}</p>;

  return (
    <>
    <PhotoSlotPicker />
    <Invitation
      template={applyDesign(getTemplate(draft.templateId), draft.design)}
      data={{
        ...draft.data,
        ...draft.extra,
        wishes: [],
        photos: wedding?.photos ?? [],
        groomPhotoId: wedding?.groomPhotoId ?? null,
        bridePhotoId: wedding?.bridePhotoId ?? null,
        sectionPhotos: wedding?.sectionPhotos ?? {},
        tracks,
      }}
      preview
      previewOpening={!!one(sp.mo)}
      lang={draft.lang}
      placeholders
      showBranding={plan.branding}
      showGiftBox={plan.giftBox}
      rsvp={note("Khách điền xác nhận tham dự tại đây.")}
      wishForm={note("Khách gửi lời chúc vào sổ lưu bút tại đây.")}
      songRequestForm={draft.songRequests ? <SongRequestForm /> : undefined}
      album={draft.album}
    />
    </>
  );
}
