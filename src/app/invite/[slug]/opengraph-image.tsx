import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { cacheLife } from "next/cache";
import sharp from "sharp";
import { getPublicWedding } from "@/lib/public-data";
import { PLANS } from "@/lib/plans";
import { photoFileKey } from "@/lib/media";
import { getFile } from "@/lib/storage";
import { formatWeddingDate } from "@/lib/dates";
import { eventsFor } from "@/lib/events";
import { resolveSectionPhoto } from "@/lib/section-photos";
import { getTemplate } from "@/templates";
import { applyDesign, parseDesign } from "@/templates/design";

// Ảnh xem trước khi gửi link thiệp qua Zalo / Facebook / Messenger
export const alt = "Thiệp cưới";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FONT_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "src/assets/fonts");
let fontCache: Promise<[Buffer, Buffer]> | undefined;
const loadFonts = () =>
  (fontCache ??= Promise.all([readFile(path.join(FONT_DIR, "BeVietnamPro-Regular.ttf")), readFile(path.join(FONT_DIR, "BeVietnamPro-Bold.ttf"))]));

const HEX = /^#[0-9a-f]{3,8}$/i;
const hex = (v: string | undefined, fallback: string) => (v && HEX.test(v.trim()) ? v.trim() : fallback);

/** Ảnh lưu dạng webp (Satori không đọc được): đổi sang jpeg, cắt sẵn theo khung. Khóa ảnh không đổi nên lưu cache lâu. */
async function photoDataUrl(storageKey: string, width: number, height: number, focalX: number, focalY: number) {
  "use cache";
  cacheLife("max");
  const file = await getFile(photoFileKey(storageKey, "lg"));
  if (!file) return null;
  const h = focalX < 34 ? "left" : focalX > 66 ? "right" : "";
  const v = focalY < 34 ? "top" : focalY > 66 ? "bottom" : "";
  const position = [h, v].filter(Boolean).join(" ") || "centre";
  const jpeg = await sharp(file)
    .resize(width, height, { fit: "cover", position })
    .jpeg({ quality: 82 })
    .toBuffer()
    .catch(() => null);
  return jpeg ? `data:image/jpeg;base64,${jpeg.toString("base64")}` : null;
}

export default async function InvitationOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [wedding, [regular, bold]] = await Promise.all([getPublicWedding(slug), loadFonts()]);
  const fonts = [
    { name: "Be Vietnam Pro", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Be Vietnam Pro", data: bold, weight: 700 as const, style: "normal" as const },
  ];

  if (!wedding) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f7f1e8", color: "#3b3027", fontFamily: "Be Vietnam Pro", fontSize: 56, fontWeight: 700 }}>
          Thiệp cưới
        </div>
      ),
      { ...size, fonts },
    );
  }

  const base = getTemplate(wedding.templateId);
  const template = PLANS[wedding.plan].customDesign ? applyDesign(base, parseDesign(wedding.design)) : base;
  const c = template.colors;
  const bg = hex(c.surface, "#fffaf2");
  const text = hex(c.text, "#3b3027");
  const muted = hex(c.muted, "#84725f");
  const accent = hex(c.accent, "#b08d57");

  const en = wedding.lang === "en";
  const { primary } = eventsFor(wedding);
  const date = formatWeddingDate(primary.date, en ? "en" : "vi");
  const slot = resolveSectionPhoto(wedding.sectionPhotos, "hero", wedding.photos, null);
  const photo = slot ? await photoDataUrl(slot.photo.storageKey, 520, 630, slot.focalX, slot.focalY) : null;

  const nameSize = Math.max(wedding.groomName.length, wedding.brideName.length) > 16 ? 58 : 72;
  const panelWidth = photo ? 680 : 1200;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: bg, fontFamily: "Be Vietnam Pro" }}>
        {photo && (
          <img src={photo} width={520} height={630} alt="" style={{ width: 520, height: 630, objectFit: "cover" }} />
        )}
        <div
          style={{
            width: panelWidth,
            height: 630,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "48px 56px",
            textAlign: "center",
          }}
        >
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 8, textTransform: "uppercase", color: accent, fontWeight: 700 }}>
            {en ? "Wedding invitation" : "Thiệp mời cưới"}
          </div>
          <div style={{ display: "flex", width: 90, height: 2, background: accent, margin: "26px 0 30px" }} />
          <div style={{ display: "flex", fontSize: nameSize, fontWeight: 700, color: text, lineHeight: 1.1 }}>{wedding.groomName}</div>
          <div style={{ display: "flex", fontSize: 44, color: accent, margin: "8px 0" }}>&</div>
          <div style={{ display: "flex", fontSize: nameSize, fontWeight: 700, color: text, lineHeight: 1.1 }}>{wedding.brideName}</div>
          <div style={{ display: "flex", width: 90, height: 2, background: accent, margin: "30px 0 26px" }} />
          <div style={{ display: "flex", fontSize: 28, color: text, textTransform: en ? "none" : "capitalize" }}>{date}</div>
          {primary.venueName && (
            <div style={{ display: "flex", fontSize: 24, color: muted, marginTop: 10, maxWidth: panelWidth - 120 }}>
              {primary.venueName.length > 60 ? `${primary.venueName.slice(0, 58)}…` : primary.venueName}
            </div>
          )}
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
