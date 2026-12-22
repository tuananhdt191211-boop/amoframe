// Tạo hoặc nâng quyền tài khoản admin. Chạy trên server:
//   npm run admin:create -- admin@example.com "Tên admin"
// Mật khẩu được hỏi khi chạy (không ghi vào lịch sử lệnh), hoặc truyền qua biến ADMIN_PASSWORD.
// Email đã có tài khoản thường: tài khoản đó được nâng thành admin và đặt mật khẩu mới.
// Gỡ quyền: npm run admin:create -- admin@example.com --revoke
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";
import pg from "pg";

const [email, ...rest] = process.argv.slice(2);
const revoke = rest.includes("--revoke");
const name = rest.find((a) => !a.startsWith("--")) ?? "Admin";

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Cách dùng: npm run admin:create -- <email> ["Tên"] [--revoke]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Thiếu DATABASE_URL (đặt trong .env)");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const normalized = email.trim().toLowerCase();

try {
  if (revoke) {
    const r = await pool.query(`UPDATE "User" SET role = 'USER' WHERE email = $1`, [normalized]);
    console.log(r.rowCount ? `Đã gỡ quyền admin của ${normalized}` : `Không tìm thấy ${normalized}`);
  } else {
    let password = process.env.ADMIN_PASSWORD;
    if (!password) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      password = await rl.question("Mật khẩu admin (ít nhất 10 ký tự): ");
      rl.close();
    }
    if (!password || password.length < 10) {
      console.error("Mật khẩu admin phải có ít nhất 10 ký tự.");
      process.exit(1);
    }
    const hash = await bcrypt.hash(password, 12);
    const r = await pool.query(
      `INSERT INTO "User" (id, email, "passwordHash", name, role, "createdAt")
       VALUES ($1, $2, $3, $4, 'ADMIN', now())
       ON CONFLICT (email) DO UPDATE SET role = 'ADMIN', "passwordHash" = EXCLUDED."passwordHash", "blockedAt" = NULL
       RETURNING id, (xmax = 0) AS created`,
      [randomUUID(), normalized, hash, name],
    );
    console.log(r.rows[0].created ? `Đã tạo admin ${normalized}` : `Đã nâng ${normalized} thành admin và đặt mật khẩu mới`);
    // Thiệp của admin luôn ở gói cao nhất (khớp với initialPlan trong src/lib/plans.ts)
    const w = await pool.query(`UPDATE "Wedding" SET plan = 'VIP', "publicBypassPayment" = true, "planGrantNote" = 'Thiệp của admin' WHERE "ownerId" = $1 AND plan <> 'VIP'`, [r.rows[0].id]);
    if (w.rowCount) console.log(`Đã nâng ${w.rowCount} thiệp của admin lên VIP`);
    console.log("Đăng nhập tại /admin/login");
  }
} finally {
  await pool.end();
}
