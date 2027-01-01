/* eslint-disable @next/next/no-img-element -- ảnh vẽ ra JPG, không phải trang web */
import { cutPhoto, publicFile, SHARE_SIZE, shareFontSize, shareJpeg } from "@/lib/share-card";
import { categoryLabel, categoryOf, getTemplate, isTemplateId } from "@/templates";

/** Tấm thiệp dọc 9:16 đứng trọn chiều cao, lệch xuống một chút cho chân thiệp chạm mép ảnh */
const COVER_W = 372;
const COVER_H = 661;

/** Ảnh xem trước khi gửi link một mẫu thiệp: tên mẫu cạnh ảnh chụp thật của mẫu (public/thiep-mau). ?lang=en cho trang /en */
export async function GET(request: Request, { params }: RouteContext<"/templates/[id]/share-image">) {
  const { id } = await params;
  if (!isTemplateId(id)) return new Response(null, { status: 404 });
  const t = getTemplate(id);
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "vi";
  const file = await publicFile("thiep-mau", `${id}.webp`);
  const cover = file && (await cutPhoto(file, COVER_W, COVER_H, { focalX: 50, focalY: 50, zoom: 1 }));
  const size = Math.min(150, shareFontSize("imbue", t.name.length > 18 ? [t.name.slice(0, Math.ceil(t.name.length / 2) + 3)] : [t.name], 620, 80));
  return shareJpeg(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#a5122d", color: "#fff", fontFamily: "sans" }}>
      <div style={{ display: "flex", flex: 1, height: SHARE_SIZE.height, flexDirection: "column", justifyContent: "space-between", padding: "64px 60px" }}>
        <div style={{ display: "flex", fontSize: 26 }}>Amoframe</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "imbue", fontSize: size, lineHeight: 1.15 }}>{t.name}</div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 20 }}>
            {lang === "en" ? `${categoryLabel(categoryOf(t), "en")} wedding invitation` : `Mẫu thiệp cưới ${categoryLabel(categoryOf(t)).toLowerCase()}`}
          </div>
        </div>
      </div>
      {cover && <img src={cover} width={COVER_W} height={COVER_H} alt="" style={{ width: COVER_W, height: COVER_H, marginTop: 44, marginRight: 84, borderRadius: 14 }} />}
    </div>,
    ["imbue"],
  );
}
