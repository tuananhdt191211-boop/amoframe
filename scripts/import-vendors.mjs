// Nhập sẵn danh bạ Studio cưới (dữ liệu tổng hợp / crawl) từ một file JSON. Chạy trên máy có DATABASE_URL:
//   npm run vendors:import -- data/vendors.json [--dry-run] [--pending] [--owner admin@example.com]
//
// File JSON là một mảng, mỗi phần tử:
//   {
//     "name": "Mây Studio",                       (bắt buộc)
//     "category": "chup-anh",                     chup-anh | quay-phim | vay-cuoi | vest (bắt buộc)
//     "province": "ho-chi-minh",                  mã tỉnh hoặc tên ("TP. Hồ Chí Minh", "Hà Nội") (bắt buộc)
//     "address": "12 Lê Lợi, Quận 1", "lat": 10.77, "lng": 106.70,
//     "phone": "0901234567", "zalo": "0901234567", "websiteUrl": "https://…", "facebookUrl": "https://facebook.com/…",
//     "priceFrom": 8000000, "tagline": "…", "description": "…",
//     "sourceUrl": "https://maps.google.com/?cid=…", "externalPlaceId": "ChIJ…",
//     "images": ["anh/may-1.jpg", "https://…/may-2.jpg"]   (đường dẫn so với file JSON, hoặc URL; tối đa 8)
//   }
//
// Quy tắc:
//  - Trang nhập vào là "chưa có chủ" (ownerId = null, isClaimed = false), hiện ngay (APPROVED) trừ khi --pending.
//  - Trùng externalPlaceId (hoặc sourceUrl, hoặc cùng tên + tỉnh) với trang đã có: cập nhật thông tin nếu trang đó
//    vẫn chưa có chủ, bỏ qua nếu đã có chủ (không bao giờ ghi đè dữ liệu chủ trang tự sửa).
//  - Ảnh được nén WebP -lg 1800px / -sm 720px, bỏ EXIF, lưu ở vendor/seed/… vào đúng kho file của web
//    (S3 khi có S3_BUCKET, ngược lại STORAGE_DIR / ./storage). Ảnh cần một tài khoản sở hữu: --owner hoặc admin đầu tiên.
//  - Chỉ nhập dữ liệu bạn có quyền dùng (thông tin công khai của doanh nghiệp, ảnh được phép). Không lưu đánh giá
//    hay ảnh lấy từ Google Maps: phần đó web tự hiện trực tiếp qua Google Places khi có API key.
// Sau khi nhập trên production, mở /admin/vendors?tab=nhap-san để kiểm tra; trang công khai cập nhật trong vòng một giờ.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import pg from "pg";
import sharp from "sharp";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--owner");
const dry = args.includes("--dry-run");
const pending = args.includes("--pending");
const ownerEmail = args.includes("--owner") ? args[args.indexOf("--owner") + 1] : null;

if (!file) {
  console.error("Cách dùng: npm run vendors:import -- <file.json> [--dry-run] [--pending] [--owner email]");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Thiếu DATABASE_URL (đặt trong .env)");
  process.exit(1);
}

// Giữ đồng bộ với ACTIVE_CATEGORIES / PROVINCES trong src/lib/vendors.ts
const CATEGORIES = ["chup-anh", "quay-phim", "vay-cuoi", "vest"];
const PROVINCES = {
  "ha-noi": "Hà Nội", "ho-chi-minh": "TP. Hồ Chí Minh", "hai-phong": "Hải Phòng", "da-nang": "Đà Nẵng", "can-tho": "Cần Thơ", hue: "Huế",
  "an-giang": "An Giang", "bac-ninh": "Bắc Ninh", "ca-mau": "Cà Mau", "cao-bang": "Cao Bằng", "dak-lak": "Đắk Lắk", "dien-bien": "Điện Biên",
  "dong-nai": "Đồng Nai", "dong-thap": "Đồng Tháp", "gia-lai": "Gia Lai", "ha-tinh": "Hà Tĩnh", "hung-yen": "Hưng Yên", "khanh-hoa": "Khánh Hòa",
  "lai-chau": "Lai Châu", "lam-dong": "Lâm Đồng", "lang-son": "Lạng Sơn", "lao-cai": "Lào Cai", "nghe-an": "Nghệ An", "ninh-binh": "Ninh Bình",
  "phu-tho": "Phú Thọ", "quang-ngai": "Quảng Ngãi", "quang-ninh": "Quảng Ninh", "quang-tri": "Quảng Trị", "son-la": "Sơn La", "tay-ninh": "Tây Ninh",
  "thai-nguyen": "Thái Nguyên", "thanh-hoa": "Thanh Hóa", "tuyen-quang": "Tuyên Quang", "vinh-long": "Vĩnh Long",
};
const plain = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const ALIASES = { "tp-ho-chi-minh": "ho-chi-minh", "tp-hcm": "ho-chi-minh", hcm: "ho-chi-minh", "sai-gon": "ho-chi-minh", "thua-thien-hue": "hue" };
function provinceCode(v) {
  const k = plain(v).replace(/^(tinh|thanh-pho)-/, "");
  if (PROVINCES[k]) return k;
  if (ALIASES[k]) return ALIASES[k];
  return Object.keys(PROVINCES).find((c) => plain(PROVINCES[c]).replace(/^tp-/, "") === k) ?? null;
}
const str = (v, max) => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
};
const httpsUrl = (v) => {
  const s = str(v, 300);
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
};
const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const inVietnam = (lat, lng) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 110;

// Kho file: cùng quy ước với src/lib/storage.ts
const BUCKET = process.env.S3_BUCKET;
const PREFIX = (process.env.S3_PREFIX ?? "").replace(/^\/+|\/+$/g, "");
const s3 = BUCKET
  ? new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials:
        process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
          : undefined,
    })
  : null;
async function putFile(key, data) {
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: PREFIX ? `${PREFIX}/${key}` : key, Body: data, ContentType: "image/webp" }));
    return;
  }
  const dst = path.join(path.resolve(process.env.STORAGE_DIR ?? "storage"), key);
  await mkdir(path.dirname(dst), { recursive: true });
  await writeFile(dst, data);
}
async function loadImage(src, baseDir) {
  if (/^https?:\/\//i.test(src)) {
    const res = await fetch(src, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return readFile(path.resolve(baseDir, src));
}

const rows = JSON.parse(await readFile(file, "utf8"));
if (!Array.isArray(rows)) {
  console.error("File JSON phải là một mảng");
  process.exit(1);
}
const baseDir = path.dirname(path.resolve(file));
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const stats = { created: 0, updated: 0, skipped: 0, errors: 0, images: 0 };

try {
  const owner = (
    await pool.query(ownerEmail ? `SELECT id FROM "User" WHERE email = $1` : `SELECT id FROM "User" WHERE role = 'ADMIN' ORDER BY "createdAt" LIMIT 1`, ownerEmail ? [ownerEmail.toLowerCase()] : [])
  ).rows[0];
  if (!owner) throw new Error(ownerEmail ? `Không tìm thấy tài khoản ${ownerEmail}` : "Chưa có tài khoản admin nào (npm run admin:create)");

  for (const [i, r] of rows.entries()) {
    const label = `#${i + 1} ${r?.name ?? "(không tên)"}`;
    const name = str(r?.name, 80);
    const category = CATEGORIES.includes(r?.category) ? r.category : null;
    const prov = provinceCode(r?.province);
    if (!name || name.length < 3 || !category || !prov) {
      console.warn(`✗ ${label}: thiếu hoặc sai name / category / province`);
      stats.errors++;
      continue;
    }
    let lat = num(r.lat);
    let lng = num(r.lng);
    if (lat == null || lng == null || !inVietnam(lat, lng)) lat = lng = null;
    const externalPlaceId = str(r.externalPlaceId, 300);
    const sourceUrl = httpsUrl(r.sourceUrl);
    const data = {
      name,
      category,
      province: prov,
      tagline: str(r.tagline, 120),
      description: str(r.description, 3000) ?? "",
      address: str(r.address, 200),
      lat,
      lng,
      priceFrom: num(r.priceFrom) != null && num(r.priceFrom) >= 0 ? Math.round(num(r.priceFrom)) : null,
      phone: str(r.phone, 20),
      zalo: str(r.zalo, 15)?.replace(/\D/g, "") || null,
      websiteUrl: httpsUrl(r.websiteUrl),
      facebookUrl: httpsUrl(r.facebookUrl),
      sourceUrl,
      externalPlaceId,
    };

    const found = (
      await pool.query(
        `SELECT id, slug, "isClaimed", "ownerId" FROM "Vendor"
         WHERE ($1::text IS NOT NULL AND "externalPlaceId" = $1) OR ($2::text IS NOT NULL AND "sourceUrl" = $2) OR (lower(name) = lower($3) AND province = $4)
         LIMIT 1`,
        [externalPlaceId, sourceUrl, name, prov],
      )
    ).rows[0];
    if (found && (found.isClaimed || found.ownerId)) {
      console.log(`– ${label}: đã có chủ quản lý, bỏ qua`);
      stats.skipped++;
      continue;
    }
    if (dry) {
      console.log(`${found ? "↻" : "+"} ${label} (${category}, ${PROVINCES[prov]}) [dry-run]`);
      if (found) stats.updated++;
      else stats.created++;
      continue;
    }

    const cols = Object.keys(data);
    let id, slug;
    if (found) {
      ({ id, slug } = found);
      await pool.query(`UPDATE "Vendor" SET ${cols.map((c, j) => `"${c}" = $${j + 2}`).join(", ")}, "updatedAt" = now() WHERE id = $1`, [id, ...cols.map((c) => data[c])]);
      stats.updated++;
    } else {
      id = `seed${randomBytes(10).toString("hex")}`;
      slug = `${plain(name).slice(0, 40) || "studio"}-${randomBytes(3).toString("hex")}`;
      const all = { id, slug, ...data, status: pending ? "PENDING" : "APPROVED", isClaimed: false, ownerId: null };
      const k = Object.keys(all);
      await pool.query(
        `INSERT INTO "Vendor" (${k.map((c) => `"${c}"`).join(", ")}, "createdAt", "updatedAt") VALUES (${k.map((_, j) => `$${j + 1}`).join(", ")}, now(), now())`,
        k.map((c) => all[c]),
      );
      stats.created++;
    }

    // Ảnh: chỉ thêm khi trang chưa có ảnh (chạy lại không nhân đôi ảnh)
    const hasImages = (await pool.query(`SELECT 1 FROM "VendorImage" WHERE "vendorId" = $1 LIMIT 1`, [id])).rowCount;
    const images = Array.isArray(r.images) ? r.images.slice(0, 8) : [];
    if (!hasImages) {
      for (const [n, src] of images.entries()) {
        try {
          const base = sharp(await loadImage(String(src), baseDir), { failOn: "error" }).rotate();
          const [lg, sm] = await Promise.all([
            base.clone().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true }),
            base.clone().resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer(),
          ]);
          const key = `vendor/seed/${slug}-${n + 1}-${randomBytes(3).toString("hex")}-lg.webp`;
          await putFile(key, lg.data);
          await putFile(key.replace(/-lg\.webp$/, "-sm.webp"), sm);
          await pool.query(
            `INSERT INTO "VendorImage" (id, "ownerId", "vendorId", key, width, height, "sortOrder", "createdAt") VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
            [`seed${randomBytes(10).toString("hex")}`, owner.id, id, key, lg.info.width, lg.info.height, n],
          );
          stats.images++;
        } catch (e) {
          console.warn(`  ! ${label}: không nhập được ảnh ${src}: ${e.message}`);
        }
      }
    }
    console.log(`${found ? "↻" : "+"} ${label}`);
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
console.log(
  `\nXong${dry ? " (dry-run, chưa ghi gì)" : ""}: ${stats.created} trang mới, ${stats.updated} cập nhật, ${stats.skipped} bỏ qua, ${stats.errors} lỗi, ${stats.images} ảnh.`,
);
