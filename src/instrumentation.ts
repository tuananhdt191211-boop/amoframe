import type { Instrumentation } from "next";

/** Mã digest của các "lỗi" điều khiển luồng của Next (redirect, notFound, render động): không phải lỗi thật */
const CONTROL = /^(NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING|HANGING_PROMISE_REJECTION)/;

/**
 * Lỗi máy chủ (Server Component, route handler, server action, proxy) ghi vào bảng ErrorLog (src/lib/error-log.ts),
 * xem ở /admin/errors. Chỉ chạy ở runtime Node (Prisma không chạy trên Edge).
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : null;
  if (digest && CONTROL.test(digest)) return;
  const message = err instanceof Error ? err.message : String(err);
  const ua = request.headers["user-agent"];
  const { logError } = await import("./lib/error-log");
  await logError({
    source: "server",
    message,
    digest,
    path: context.routePath || request.path,
    kind: context.routeType,
    stack: err instanceof Error ? (err.stack ?? null) : null,
    userAgent: Array.isArray(ua) ? ua[0] : (ua ?? null),
  });
};
