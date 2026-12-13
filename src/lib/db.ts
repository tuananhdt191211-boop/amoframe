import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaClass?: typeof PrismaClient };

function normalizeDatabaseUrl(raw: string): string {
  if (!raw || /[?&]uselibpqcompat=true(?=&|$)/i.test(raw)) return raw;
  return raw.replace(/([?&])sslmode=(prefer|require|verify-ca)(?=&|$)/i, "$1sslmode=verify-full");
}

function createClient() {
  const isDev = process.env.NODE_ENV !== "production";
  const adapter = new PrismaPg({
    connectionString: normalizeDatabaseUrl(process.env.DATABASE_URL ?? ""),
    max: 10,
    ...(isDev ? { idleTimeoutMillis: 1000 } : {}),
  });
  return new PrismaClient({ adapter });
}

/**
- Dev: giữ một client duy nhất qua các lần hot-reload. Nhưng nếu client vừa được generate lại
- (sau migrate: bảng/cột mới) thì lớp PrismaClient đổi, phải tạo client mới; dùng lại client cũ
- sẽ lỗi kiểu `db.track` undefined hoặc PrismaClientValidationError với cột mới.
 */
function devClient() {
  if (!globalForPrisma.prisma || globalForPrisma.prismaClass !== PrismaClient) {
    void globalForPrisma.prisma?.$disconnect().catch(() => {});
    globalForPrisma.prisma = createClient();
    globalForPrisma.prismaClass = PrismaClient;
  }
  return globalForPrisma.prisma;
}

export const db = process.env.NODE_ENV === "production" ? createClient() : devClient();