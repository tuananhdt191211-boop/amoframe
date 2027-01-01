/**
 * Giờ mặt trời mọc / lặn và "giờ vàng" cho lịch chụp ngoại cảnh (thuần, có test ở tests/sun.test.ts).
 * Công thức gần đúng của NOAA, sai khoảng 1-2 phút ở vĩ độ Việt Nam; không tính núi, nhà cao che nắng.
 */

const RAD = Math.PI / 180;
const DAY = 86_400_000;

type Place = { names: string[]; lat: number; lng: number };
/** Nơi hay chụp và các tỉnh thành; names[0] là tên hiện ra, các tên sau là cách ghi khác trong ô địa điểm */
const PLACES: Place[] = [
  { names: ["Hà Nội", "Hoàn Kiếm", "Ba Vì", "Tây Hồ"], lat: 21.03, lng: 105.85 },
  { names: ["TP.HCM", "TP HCM", "HCM", "TPHCM", "Sài Gòn", "Hồ Chí Minh", "Thủ Đức", "Quận 1", "Quận 2", "Quận 3", "Quận 7", "Q.1", "Q.2", "Q.3", "Q.7"], lat: 10.78, lng: 106.7 },
  { names: ["Đà Nẵng", "Sơn Trà", "Bà Nà"], lat: 16.06, lng: 108.22 },
  { names: ["Hội An", "Quảng Nam", "Tam Kỳ"], lat: 15.88, lng: 108.33 },
  { names: ["Huế", "Thừa Thiên Huế"], lat: 16.46, lng: 107.59 },
  { names: ["Đà Lạt", "Lâm Đồng", "Bảo Lộc"], lat: 11.94, lng: 108.44 },
  { names: ["Nha Trang", "Khánh Hòa", "Cam Ranh"], lat: 12.24, lng: 109.19 },
  { names: ["Phú Quốc"], lat: 10.22, lng: 103.97 },
  { names: ["Mũi Né", "Phan Thiết", "Bình Thuận"], lat: 10.93, lng: 108.1 },
  { names: ["Vũng Tàu", "Hồ Tràm", "Bà Rịa"], lat: 10.35, lng: 107.08 },
  { names: ["Quy Nhơn", "Bình Định"], lat: 13.78, lng: 109.22 },
  { names: ["Tuy Hòa", "Phú Yên"], lat: 13.1, lng: 109.3 },
  { names: ["Phan Rang", "Ninh Thuận"], lat: 11.57, lng: 108.99 },
  { names: ["Côn Đảo"], lat: 8.69, lng: 106.61 },
  { names: ["Sa Pa", "Sapa", "Lào Cai"], lat: 22.34, lng: 103.84 },
  { names: ["Hạ Long", "Quảng Ninh", "Móng Cái"], lat: 20.95, lng: 107.08 },
  { names: ["Hải Phòng", "Cát Bà", "Đồ Sơn"], lat: 20.86, lng: 106.68 },
  { names: ["Ninh Bình", "Tràng An", "Tam Cốc"], lat: 20.25, lng: 105.97 },
  { names: ["Tam Đảo", "Vĩnh Phúc", "Vĩnh Yên"], lat: 21.31, lng: 105.6 },
  { names: ["Hà Giang", "Đồng Văn"], lat: 22.82, lng: 104.98 },
  { names: ["Mộc Châu", "Sơn La"], lat: 20.84, lng: 104.64 },
  { names: ["Cao Bằng"], lat: 22.67, lng: 106.26 },
  { names: ["Lạng Sơn"], lat: 21.85, lng: 106.76 },
  { names: ["Thái Nguyên"], lat: 21.59, lng: 105.85 },
  { names: ["Bắc Ninh"], lat: 21.19, lng: 106.07 },
  { names: ["Bắc Giang"], lat: 21.27, lng: 106.19 },
  { names: ["Hải Dương"], lat: 20.94, lng: 106.33 },
  { names: ["Hưng Yên"], lat: 20.65, lng: 106.06 },
  { names: ["Nam Định"], lat: 20.43, lng: 106.17 },
  { names: ["Thái Bình"], lat: 20.45, lng: 106.34 },
  { names: ["Hòa Bình", "Mai Châu"], lat: 20.81, lng: 105.34 },
  { names: ["Phú Thọ", "Việt Trì"], lat: 21.32, lng: 105.4 },
  { names: ["Thanh Hóa", "Sầm Sơn"], lat: 19.81, lng: 105.78 },
  { names: ["Nghệ An", "Cửa Lò"], lat: 18.68, lng: 105.68 },
  { names: ["Hà Tĩnh"], lat: 18.34, lng: 105.9 },
  { names: ["Quảng Bình", "Đồng Hới", "Phong Nha"], lat: 17.47, lng: 106.62 },
  { names: ["Quảng Trị", "Đông Hà"], lat: 16.82, lng: 107.1 },
  { names: ["Quảng Ngãi", "Lý Sơn"], lat: 15.12, lng: 108.8 },
  { names: ["Pleiku", "Gia Lai"], lat: 13.98, lng: 108.0 },
  { names: ["Buôn Ma Thuột", "Đắk Lắk"], lat: 12.67, lng: 108.04 },
  { names: ["Kon Tum", "Măng Đen"], lat: 14.35, lng: 108.0 },
  { names: ["Đồng Nai", "Biên Hòa"], lat: 10.95, lng: 106.82 },
  { names: ["Bình Dương", "Thủ Dầu Một"], lat: 10.98, lng: 106.65 },
  { names: ["Tây Ninh"], lat: 11.31, lng: 106.1 },
  { names: ["Long An", "Tân An"], lat: 10.54, lng: 106.41 },
  { names: ["Tiền Giang", "Mỹ Tho"], lat: 10.36, lng: 106.36 },
  { names: ["Bến Tre"], lat: 10.24, lng: 106.38 },
  { names: ["Vĩnh Long"], lat: 10.25, lng: 105.97 },
  { names: ["Đồng Tháp", "Sa Đéc", "Cao Lãnh"], lat: 10.3, lng: 105.76 },
  { names: ["Cần Thơ"], lat: 10.03, lng: 105.78 },
  { names: ["An Giang", "Long Xuyên", "Châu Đốc"], lat: 10.39, lng: 105.43 },
  { names: ["Kiên Giang", "Rạch Giá", "Hà Tiên"], lat: 10.01, lng: 105.08 },
  { names: ["Sóc Trăng"], lat: 9.6, lng: 105.97 },
  { names: ["Bạc Liêu"], lat: 9.29, lng: 105.72 },
  { names: ["Cà Mau"], lat: 9.18, lng: 105.15 },
];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
/** Dấu câu thành khoảng trắng, để "TP.HCM," và "tp hcm" như nhau và chỉ khớp trọn từ */
const words = (s: string) => ` ${s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Đoán tỉnh thành từ ô địa điểm gõ tự do; nhiều tên thì lấy tên đứng sau cùng (địa chỉ Việt ghi tỉnh ở cuối). Không nhận ra thì null */
export function findPlace(...texts: (string | null | undefined)[]) {
  for (const text of texts) {
    if (!text) continue;
    // Gõ không dấu thì so không dấu; đã có dấu thì so đúng dấu, không nhầm "hoa huệ" với Huế
    const bare = plain(text) === text;
    const hay = words(text);
    let best: { place: Place; at: number } | null = null;
    for (const place of PLACES) {
      for (const name of place.names) {
        const at = hay.lastIndexOf(words(bare ? plain(name) : name));
        if (at >= 0 && (!best || at > best.at)) best = { place, at };
      }
    }
    if (best) return { name: best.place.names[0], lat: best.place.lat, lng: best.place.lng };
  }
  return null;
}

/** Lúc mặt trời ở độ cao `altitude` (độ) trong ngày VN `day` ("YYYY-MM-DD"), buổi sáng và buổi chiều */
function crossing(day: string, lat: number, lng: number, altitude: number) {
  const noon = Date.parse(`${day}T12:00:00+07:00`);
  const start = Date.UTC(new Date(noon).getUTCFullYear(), 0, 1);
  const g = (2 * Math.PI * ((noon - start) / DAY)) / 365.25;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cos = (Math.sin(altitude * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec));
  const half = (Math.acos(Math.min(1, Math.max(-1, cos))) / RAD) * 4;
  const transit = Date.parse(`${day}T00:00:00Z`) + (720 - 4 * lng - eq) * 60_000;
  return { am: new Date(transit - half * 60_000), pm: new Date(transit + half * 60_000) };
}

/** Giờ vàng: mặt trời thấp dưới 6°, nắng xiên và ấm. Giờ xanh: từ lúc lặn tới khi mặt trời dưới chân trời 6° */
export function sunTimes(day: string, p: { lat: number; lng: number }) {
  const edge = crossing(day, p.lat, p.lng, -0.833);
  const gold = crossing(day, p.lat, p.lng, 6);
  const blue = crossing(day, p.lat, p.lng, -6);
  return { sunrise: edge.am, morningEnd: gold.am, eveningStart: gold.pm, sunset: edge.pm, blueEnd: blue.pm };
}
