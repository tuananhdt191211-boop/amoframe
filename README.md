# Amoframe

Web tạo thiệp cưới online cho thị trường Việt Nam: chọn mẫu thiệp, thêm ảnh và nhạc, gửi link cho khách. Khách xác nhận tham dự, gửi lời chúc và mừng cưới qua mã VietQR.

## Chạy trên máy

Cần Node.js 20 trở lên và Docker.

```bash
cp .env.example .env          # rồi đặt SESSION_SECRET
docker compose up -d db       # Postgres ở cổng 5433
npm install
npm run db:migrate -- --name init
npm run dev                   # http://localhost:3000
```

Tạo tài khoản admin (đăng nhập tại `/admin/login`):

```bash
npm run admin:create -- email@example.com "Tên admin"
```

## Lệnh thường dùng

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy dev server |
| `npm run build` | Build production (lỗi Cache Components sẽ làm build thất bại) |
| `npm run lint` / `npm run typecheck` | Kiểm tra code |
| `npm run db:migrate -- --name <tên>` | Tạo migration, sau đó chạy `npx prisma generate` |

## Công nghệ

Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS v4, Prisma 7 + PostgreSQL, zod v4, jose và bcryptjs.

Ảnh minh họa trong `public/mau/` lấy từ Unsplash; nguồn ghi ở `public/mau/CREDITS.md`.

## Vận hành

[Xem hướng dẫn mở bán và đối soát SePay](docs/MO-BAN.md).
