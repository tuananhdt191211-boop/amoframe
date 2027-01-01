/* eslint-disable @next/next/no-img-element -- ảnh vẽ ra JPG, không phải trang web */
import "server-only";
import { cacheLife } from "next/cache";
import { eventsFor, SIDE_PARAM, type Side } from "./events";
import { photoFileKey } from "./media";
import { PLANS } from "./plans";
import type { PublicWedding } from "./public-data";
import { resolveSectionPhoto } from "./section-photos";
import { cutPhoto, publicFile, SHARE_SIZE, shareFontSize, shareJpeg } from "./share-card";
import { nameLines, shareVersion } from "./share-fit";
import { getFile } from "./storage";
import { getTemplate, type Template } from "@/templates";
import { applyDesign, fontKeyOf, parseDesign } from "@/templates/design";
import { eventTitleIn, longDateIn, timeIn, type InvLang } from "@/templates/i18n";
import { PHOTO_OPENINGS } from "@/templates/photo-openings";
import { lightness } from "@/templates/palette";

type Guest = { side?: Exclude<Side, "both">; lang: InvLang };

/** Đổi cách vẽ ảnh thì tăng số này để Zalo, Facebook lấy ảnh mới */
const LOOK = 1;

const templateOf = (w: PublicWedding) => {
  const base = getTemplate(w.templateId);
  return PLANS[w.plan].customDesign ? applyDesign(base, parseDesign(w.design)) : base;
};

/** Thẻ ảnh trong openGraph của link thiệp: địa chỉ đổi khi nội dung in trên ảnh đổi */
export function inviteShareImage(w: PublicWedding, { side, lang }: Guest) {
  const { primary } = eventsFor(w, side);
  const hero = resolveSectionPhoto(w.sectionPhotos, "hero", w.photos, null);
  const v = shareVersion(LOOK, w.groomName, w.brideName, primary, w.eventTitleEn, w.templateId, w.plan, w.design, hero && [hero.photo.storageKey, hero.focalX, hero.focalY, hero.zoom]);
  const q = new URLSearchParams({ ...(side && { ben: SIDE_PARAM[side] }), ...(lang === "en" && { lang }), v });
  return {
    url: `/invite/${w.slug}/share-image?${q}`,
    ...SHARE_SIZE,
    type: "image/jpeg",
    alt: lang === "en" ? `Wedding invitation of ${w.groomName} & ${w.brideName}` : `Thiệp cưới ${w.groomName} & ${w.brideName}`,
  };
}

const PHOTO_W = 640;

/** Khoá ảnh không đổi nên bản đã cắt giữ cache lâu */
async function couplePhoto(storageKey: string, focalX: number, focalY: number, zoom: number) {
  "use cache";
  cacheLife("max");
  const file = await getFile(photoFileKey(storageKey, "lg"));
  return file ? cutPhoto(file, PHOTO_W, SHARE_SIZE.height, { focalX, focalY, zoom }).catch(() => null) : null;
}

/** Thiệp chưa có ảnh cưới: hiện chính vật khách sẽ mở (phong bì, cuộn thư, hộp nhẫn…) của mẫu */
async function openingPhoto(t: Template) {
  if (!t.photoOpening) return null;
  const { envelope } = PHOTO_OPENINGS[t.photoOpening];
  const file = await publicFile("mo-thiep", t.photoOpening, "still.webp");
  // Ảnh dọc 9:16 lấp bề ngang: dịch khung theo chiều dọc để vật nằm giữa
  const view = (SHARE_SIZE.height / PHOTO_W) * (9 / 16) * 100;
  const top = (envelope.top + envelope.bottom) / 2 - view / 2;
  const focalY = Math.min(100, Math.max(0, (top / (100 - view)) * 100));
  return file && cutPhoto(file, PHOTO_W, SHARE_SIZE.height, { focalX: 50, focalY, zoom: 1 }).catch(() => null);
}

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v: string | undefined, fallback: string) => (v && HEX.test(v.trim()) ? v.trim() : fallback);
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export async function renderInviteShare(w: PublicWedding, { side, lang }: Guest) {
  const t = templateOf(w);
  const paper = hex(t.colors.surface, "#fffaf2");
  const ink = hex(t.colors.text, "#3b3027");
  const accent = hex(t.colors.accent, "#b08d57");
  // Nền dưới tấm thiệp: màu nhấn của mẫu; nhấn quá nhạt so với giấy thì dùng màu sẫm của mẫu
  const ground = Math.abs(lightness(accent) - lightness(paper)) > 0.18 ? accent : hex(t.colors.deep, ink);

  const { primary } = eventsFor(w, side);
  const hero = resolveSectionPhoto(w.sectionPhotos, "hero", w.photos, null);
  // Ảnh dọc chưa căn tay: giữ phần trên vì khuôn mặt hay nằm ở đó
  const untouched = hero && hero.focalX === 50 && hero.focalY === 50 && hero.zoom === 1 && (hero.photo.height ?? 0) > (hero.photo.width ?? 0);
  const photo = (hero && (await couplePhoto(hero.photo.storageKey, hero.focalX, untouched ? 28 : hero.focalY, hero.zoom))) ?? (await openingPhoto(t));

  const line = { display: "flex", textAlign: "center", justifyContent: "center", maxWidth: 390 } as const;
  const font = fontKeyOf(t.nameFont) ?? "cormorant";
  const names = [w.groomName, w.brideName].map((s) => nameLines(s));
  // Chừa 290 điểm chiều cao cho hai tên và dấu &
  const size = Math.min(shareFontSize(font, names.flat(), 384, 40), Math.floor(290 / (names.flat().length * 1.2 + 0.7)));
  const nameBlock = (lines: string[]) =>
    lines.map((s, i) => (
      <div key={i} style={{ ...line, fontFamily: font, fontSize: size, lineHeight: 1.2, whiteSpace: "nowrap" }}>
        {s}
      </div>
    ));
  const title = eventTitleIn(primary.title, lang, primary.photoSlot === "event:main" ? w.eventTitleEn : undefined);
  const date = longDateIn(primary.date, lang);

  return shareJpeg(
    <div style={{ width: "100%", height: "100%", display: "flex", background: ground, fontFamily: "sans", color: ink }}>
      {photo && <img src={photo} width={PHOTO_W} height={630} alt="" style={{ width: PHOTO_W, height: 630 }} />}
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", width: 470, height: 560, padding: 14, background: paper, boxShadow: "0 18px 40px rgba(0,0,0,.28)" }}>
          <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", border: `1px solid ${accent}` }}>
            <div style={{ ...line, fontSize: 23 }}>{lang === "en" ? "You are warmly invited" : "Trân trọng kính mời"}</div>
            <div style={{ display: "flex", height: 18 }} />
            {nameBlock(names[0])}
            <div style={{ ...line, fontFamily: font, fontSize: Math.round(size * 0.62), lineHeight: 1.1, color: accent }}>&amp;</div>
            {nameBlock(names[1])}
            <div style={{ display: "flex", width: 64, height: 1, background: accent, margin: "24px 0 20px" }} />
            <div style={{ ...line, fontSize: 25 }}>{cut(title, 30)}</div>
            <div style={{ ...line, fontSize: 23, marginTop: 6 }}>{date[0].toUpperCase() + date.slice(1)}</div>
            <div style={{ ...line, fontSize: 21, marginTop: 6, opacity: 0.8 }}>{cut([timeIn(primary.date, lang), primary.venueName].filter(Boolean).join(", "), 56)}</div>
          </div>
        </div>
      </div>
    </div>,
    [font],
  );
}
