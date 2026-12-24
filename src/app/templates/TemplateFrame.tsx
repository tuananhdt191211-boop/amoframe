import { notFound } from "next/navigation";
import type { InvitationPhoto } from "@/lib/media";
import type { SiteLang } from "@/lib/site-lang";
import { getTemplate, isTemplateId, type Template } from "@/templates";
import { Invitation, type InvitationData } from "@/templates/Invitation";
import { samplePhotoOf } from "@/templates/sample-photo";
import { SongRequestForm } from "@/app/invite/[slug]/SongRequestForm";

/*
 * Thiệp mẫu với dữ liệu minh họa, không thanh điều hướng: /templates/[id]/frame và /en/templates/[id]/frame
 * (thiệp và dữ liệu mẫu bằng tiếng Anh). Trang xem thử (TemplatePreview) nhúng nó trong khung điện thoại.
 */

/** Dữ liệu minh họa (tên, ngân hàng... đều là giả) */
const SAMPLE: InvitationData = {
  groomName: "Minh Khang",
  brideName: "Thu Hà",
  eventTitle: "Lễ Thành Hôn",
  eventDate: new Date("2027-12-20T18:00:00+07:00"),
  venueName: "Trung tâm Tiệc cưới Hoa Sen",
  venueAddress: "123 Đường Lê Lợi, Quận 1, TP. Hồ Chí Minh",
  mapUrl: null,
  message: "Sự hiện diện của quý khách là niềm vinh hạnh cho gia đình chúng tôi.",
  coupleStory:
    "Từ hai người xa lạ, chúng mình đã cùng nhau đi qua bao mùa mưa nắng. Và giờ đây, chúng mình chọn nắm tay nhau về chung một nhà. Hẹn gặp bạn trong ngày vui nhất của tụi mình nhé!",
  groomFather: "Nguyễn Văn An",
  groomMother: "Trần Thị Bình",
  groomFamilyAddress: "Quận 3, TP. Hồ Chí Minh",
  brideFather: "Lê Văn Cường",
  brideMother: "Phạm Thị Dung",
  brideFamilyAddress: "TP. Biên Hòa, Đồng Nai",
  groomFamilyMapUrl: null,
  brideFamilyMapUrl: null,
  dressCode: "Rất vui nếu bạn diện trang phục theo bảng màu dưới đây",
  dressColors: ["#f5efe2", "#a8c2a5", "#6d7650", "#c5a66d"],
  hotelName: "Khách sạn Bến Thành Riverside",
  hotelAddress: "Cách nơi tổ chức 5 phút đi bộ. Nhắn cô dâu chú rể để được giá ưu đãi.",
  hotelUrl: null,
  hotelShown: true,
  timeline: [
    { time: "17:30", title: "Đón khách" },
    { time: "18:00", title: "Làm lễ" },
    { time: "18:30", title: "Khai tiệc" },
    { time: "20:30", title: "Tiễn khách" },
  ],
  groomBankBin: "970436",
  groomBankAccount: "0123456789",
  groomBankHolder: "NGUYEN MINH KHANG",
  brideBankBin: "970422",
  brideBankAccount: "9876543210",
  brideBankHolder: "LE THU HA",
  wishes: [
    {
      id: "1",
      name: "Lan Anh",
      message: "Chúc hai bạn trăm năm hạnh phúc, sớm có thiên thần nhỏ nhé!",
      createdAt: new Date("2027-12-10T09:00:00+07:00"),
    },
    {
      id: "2",
      name: "Hoàng Nam",
      message: "Chúc mừng hạnh phúc! Hẹn gặp hai bạn ở tiệc cưới.",
      createdAt: new Date("2027-12-08T20:15:00+07:00"),
    },
  ],
  photos: [],
  groomPhotoId: "groom",
  bridePhotoId: "bride",
  tracks: [],
};

/** Ảnh minh họa trong public/mau (nguồn: public/mau/CREDITS.md) */
const SAMPLE_PHOTOS: InvitationPhoto[] = (
  [
    ["white", 1200, 1800],
    ["red", 1200, 1800],
    ["tea", 1800, 1204],
    ["letter", 1201, 1800],
    ["roses", 1800, 1200],
    ["bouquet", 1200, 1800],
    ["rings", 1440, 1800],
    ["groom", 1080, 1440],
    ["bride", 890, 1187],
  ] as const
).map(([id, width, height]) => ({ id, storageKey: `/mau/${id}`, width, height }));

/** Áo dài trắng, cắt sát hai người từ ảnh `white`: thay cho `white` ở bộ "Ảnh cưới" */
const AODAI: InvitationPhoto = { id: "aodai", storageKey: "/mau/aodai", width: 1000, height: 1500 };

/** Ảnh chi tiết cắt từ `bouquet`, `red`, `letter`: chỉ làm ảnh bìa của bộ "Ảnh cưới" */
const DETAILS: InvitationPhoto[] = ["hoa", "quat", "thu"].map((id) => ({ id, storageKey: `/mau/${id}`, width: 900, height: 1350 }));

const MULTI_PHOTO = new Set<Template["layout"]>(["mosaic", "triptych", "clothesline", "grid6", "layered"]);

/** Ảnh bìa = ảnh của mẫu (samplePhotoOf, khớp ảnh thu nhỏ trong bộ sưu tập), rồi tới các ảnh còn lại cho album */
function samplePhotos(t: Template) {
  const byId = new Map(SAMPLE_PHOTOS.map((p) => [p.id, p]));
  // Đôi ảnh: hai ảnh chân dung chú rể, cô dâu đứng cạnh nhau
  if (t.layout === "diptych") return [byId.get("groom")!, byId.get("bride")!, ...SAMPLE_PHOTOS.slice(0, 7)];
  const cover = samplePhotoOf(t);
  // Ảnh cưới: ảnh thứ hai (kiểu bìa hai ảnh) là ảnh chi tiết, khác ảnh bìa
  if (t.layout === "anhcuoi") {
    const all = SAMPLE_PHOTOS.map((p) => (p.id === "white" ? AODAI : p));
    const first: string[] = [cover, cover === "bouquet" || cover === "hoa" ? "letter" : "bouquet"];
    return [...first.map((id) => [...all, ...DETAILS].find((p) => p.id === id)!), ...all.filter((p) => !first.includes(p.id))];
  }
  // Bìa nhiều ảnh: ảnh bìa, rồi chân dung chú rể, cô dâu, rồi các ảnh chi tiết, để 6 ô không lặp ảnh
  if (MULTI_PHOTO.has(t.layout)) {
    const first: string[] = [cover, "groom", "bride"];
    return [...first.map((id) => byId.get(id)!), ...SAMPLE_PHOTOS.filter((p) => !first.includes(p.id))];
  }
  return [byId.get(cover)!, ...SAMPLE_PHOTOS.filter((p) => p.id !== cover)];
}

/** Dữ liệu minh họa bằng tiếng Anh (cùng tên cặp đôi, ngân hàng; chữ cặp đôi nhập viết bằng tiếng Anh) */
const SAMPLE_EN: InvitationData = {
  ...SAMPLE,
  venueName: "Lotus Wedding Center",
  venueAddress: "123 Le Loi Street, District 1, Ho Chi Minh City",
  message: "We would be honoured by your presence as we celebrate our wedding day.",
  coupleStory:
    "From two strangers, we have walked through so many seasons together. Now we have chosen to hold hands and build one home. See you on the happiest day of our lives!",
  groomFamilyAddress: "District 3, Ho Chi Minh City",
  brideFamilyAddress: "Bien Hoa City, Dong Nai",
  dressCode: "We would love to see you dressed in the colours below",
  hotelName: "Ben Thanh Riverside Hotel",
  hotelAddress: "A 5-minute walk from the venue. Message the couple for a special rate.",
  timeline: [
    { time: "17:30", title: "Guests arrive" },
    { time: "18:00", title: "Ceremony" },
    { time: "18:30", title: "Dinner" },
    { time: "20:30", title: "Farewell" },
  ],
  wishes: [
    { id: "1", name: "Lan Anh", message: "Wishing you a lifetime of love and happiness together!", createdAt: new Date("2027-12-10T09:00:00+07:00") },
    { id: "2", name: "James", message: "Congratulations! Can't wait to celebrate with you both.", createdAt: new Date("2027-12-08T20:15:00+07:00") },
  ],
};

/** Thiệp mẫu trần (không thanh điều hướng): /templates/[id]/frame, chạy trong khung điện thoại của trang xem thử */
/** `preview`: không có màn mở đầu, thiệp hiện như đã mở (trang chụp ảnh đại diện /templates/[id]/cover) */
export async function TemplateFrame({ params, lang, preview }: { params: Promise<{ id: string }>; lang: SiteLang; preview?: boolean }) {
  const { id } = await params;
  if (!isTemplateId(id)) notFound();
  const template = getTemplate(id);
  return (
    <Invitation
      template={template}
      data={{ ...(lang === "en" ? SAMPLE_EN : SAMPLE), photos: samplePhotos(template) }}
      lang={lang}
      guestName={lang === "en" ? undefined : "Bạn"}
      showBranding={false}
      preview={preview}
      showGiftBox
      songRequestForm={<SongRequestForm />}
    />
  );
}

