import { Icon } from "@/components/MenuIcon";
import { paymentAccount } from "@/lib/payments";
import { sellerInfo } from "@/lib/settings";
import Link from "next/link";
import { aiHealth, parseFallbacks } from "@/lib/ai";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { errorSummary } from "@/lib/error-log";
import { CRON_EXPIRY_KEY, CRON_LAST_KEY } from "@/lib/push-events";
import { isEmailFrom } from "@/lib/email";
import { getSettings } from "@/lib/settings";
import { siteUrl } from "@/lib/site";
import { storageStatus } from "@/lib/storage";
import { Card, PageHeader, Pill, bytesLabel, dateTimeFmt } from "../ui";

export const metadata = { title: "Hệ thống" };

const safe = <T,>(p: Promise<T>, fallback: T) => p.catch((e) => (console.error("[he-thong]", e), fallback));
const HOUR = 3_600_000;

function ago(d: Date | null | undefined, now: number) {
  if (!d) return "chưa có";
  const m = Math.round((now - d.getTime()) / 60_000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 48 * 60) return `${Math.round(m / 60)} giờ trước`;
  return `${Math.round(m / 1440)} ngày trước`;
}
function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url || "(trống)";
  }
}

type Tone = "green" | "amber" | "red" | "stone";
function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <Pill tone={tone}>{children}</Pill>;
}
function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
      <span className="text-stone-500">{label}</span>
      <span className="min-w-0 text-right">
        {children}
        {hint && <span className="block text-xs text-stone-500">{hint}</span>}
      </span>
    </div>
  );
}

/** Đọc mọi số liệu (ngoài lúc render: Date.now và process.* là dữ liệu của lượt request này) */
async function load() {
  const now = Date.now();
  const dbStart = now;
  const rows = await Promise.all([
    safe(db.$queryRaw`SELECT 1`.then(() => Date.now() - dbStart), null),
    getSettings(),
    storageStatus(),
    safe(db.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database()) AS size`.then((r) => r[0]?.size ?? null), null),
    safe(
      db.$queryRaw<{ migration_name: string; finished_at: Date | null }[]>`SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at DESC LIMIT 1`.then((r) => r[0] ?? null),
      null,
    ),
    safe(db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL`.then((r) => Number(r[0]?.n ?? 0)), 0),
    safe(
      db.$queryRaw<{ relname: string; rows: bigint; size: bigint }[]>`
        SELECT relname, n_live_tup AS rows, pg_total_relation_size(relid) AS size
        FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 8`,
      [],
    ),
    safe(db.pushSubscription.count(), 0),
    safe(db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(DISTINCT "userId") AS n FROM "PushSubscription"`.then((r) => Number(r[0]?.n ?? 0)), 0),
    safe(db.pushLog.count({ where: { createdAt: { gt: new Date(now - 24 * HOUR) } } }), 0),
    safe(db.pushLog.count({ where: { createdAt: { gt: new Date(now - 7 * 24 * HOUR) } } }), 0),
    safe(db.pushLog.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }), null),
    safe(db.setting.findUnique({ where: { key: CRON_LAST_KEY } }), null),
    safe(db.setting.count({ where: { key: { in: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"] } } }), 0),
    safe(errorSummary(24), null),
    safe(db.setting.findUnique({ where: { key: CRON_EXPIRY_KEY } }), null),
  ]);
  return { now, rows, mem: process.memoryUsage().rss, uptimeH: process.uptime() / 3600 };
}

/**
 * Sức khỏe hệ thống: cơ sở dữ liệu, kho file, AI, thông báo đẩy, cron nhắc lịch và các tích hợp đã cấu hình
 * hay chưa. Mỗi mục tự bắt lỗi, nên một phần hỏng không làm trắng cả trang. Trạng thái AI là của máy chủ đang
 * trả lời trang này (bộ nhớ trong), trên nhiều máy chủ có thể khác nhau.
 */
export default async function AdminSystemPage() {
  await requirePermission("settings:manage");
  const { now, rows, mem, uptimeH } = await load();
  const [ping, settings, storage, dbSize, lastMig, failedMig, tables, subs, subUsers, push24h, push7d, lastPush, cronRow, vapidRows, errors, expiryRow] = rows;

  // AI
  const chain = settings.AI_BASE_URL ? [{ baseUrl: settings.AI_BASE_URL, apiKey: settings.AI_API_KEY, model: settings.AI_MODEL }, ...parseFallbacks(settings.AI_FALLBACKS)] : [];
  const ai = aiHealth(chain);
  const aiResting = ai.filter((h) => h.resting).length;
  const aiTone: Tone = !chain.length ? "stone" : aiResting === chain.length ? "red" : aiResting ? "amber" : "green";

  // Cron
  let cron: { at?: string; when?: string; sent?: number; pruned?: number } | null = null;
  try {
    cron = cronRow ? JSON.parse(cronRow.value) : null;
  } catch {
    cron = null;
  }
  let expiry: { at: string; expiryReminders?: number; expiryEmails?: number; expiryEmailsFailed?: number; expiryError?: string; emailOff?: string } | null = null;
  try {
    expiry = expiryRow ? JSON.parse(expiryRow.value) : null;
  } catch {
    expiry = null;
  }
  const expiryTone: Tone = !expiry ? "amber" : expiry.expiryError ? "red" : expiry.expiryEmailsFailed || expiry.emailOff || now - new Date(expiry.at).getTime() > 26 * HOUR ? "amber" : "green";
  const expiryHint = !expiry
    ? "chạy lúc 20:00 giờ VN mỗi ngày"
    : expiry.expiryError
      ? `lỗi: ${expiry.expiryError}`
      : `${expiry.expiryReminders ?? 0} thiệp tới mốc nhắc · ${expiry.expiryEmails ?? 0} email đã gửi${expiry.expiryEmailsFailed ? ` · ${expiry.expiryEmailsFailed} email lỗi` : ""}${expiry.emailOff ? ` · email tắt: ${expiry.emailOff === "resend" ? "chưa cấu hình Resend" : "thiếu SITE_URL"}` : ""}`;
  const cronAt = cron?.at ? new Date(cron.at) : null;
  const hasCronSecret = !!process.env.CRON_SECRET?.trim();
  const cronTone: Tone = !hasCronSecret ? "red" : !cronAt ? "amber" : now - cronAt.getTime() > 26 * HOUR ? "amber" : "green";

  // Push
  const vapidFrom = process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim() ? "Biến môi trường" : vapidRows === 2 ? "Tự tạo, lưu trong DB" : null;

  // Cấu hình chung
  const session = process.env.SESSION_SECRET ?? "";
  const [account,seller] = await Promise.all([paymentAccount(),sellerInfo()]);
  const launch = [
    {label:"Tên miền HTTPS",ok:/^https:\/\/[^/]+$/.test(siteUrl()) && !siteUrl().includes("localhost")},
    {label:"Dữ liệu và kho tệp",ok:ping!==null && lastMig?.finished_at && !failedMig && storage.ok},
    {label:"Tên và địa chỉ người bán",ok:seller.name && seller.address},
    {label:"Email hoặc Zalo hỗ trợ",ok:seller.email || seller.zalo},
    {label:"Tài khoản nhận tiền VietQR",ok:account},
    {label:"Email khôi phục tài khoản",ok:settings.RESEND_API_KEY && isEmailFrom(settings.EMAIL_FROM)},
    {label:"Khóa phiên từ 32 ký tự",ok:session.trim().length>=32},
  ];
  const missing = launch.filter(item=>!item.ok);
  const integrations: { label: string; ok: boolean; tab: string; note?: string }[] = [
    { label: "Tài khoản nhận tiền (VietQR)", ok: !!account, tab: "thanh-toan" },
    { label: "SePay tự đối soát", ok: !!settings.SEPAY_API_KEY, tab: "thanh-toan", note: "trống = xác nhận đơn bằng tay" },
    { label: "Zalo hỗ trợ", ok: !!settings.SUPPORT_ZALO, tab: "thanh-toan" },
    { label: "Gửi email (Resend)", ok: !!settings.RESEND_API_KEY && isEmailFrom(settings.EMAIL_FROM), tab: "dang-nhap", note: "trống = không có email nhắc hạn, quên mật khẩu" },
    { label: "Đăng nhập Google", ok: !!(settings.GOOGLE_CLIENT_ID && settings.GOOGLE_CLIENT_SECRET), tab: "dang-nhap" },
    { label: "Đăng nhập Facebook", ok: !!(settings.FACEBOOK_APP_ID && settings.FACEBOOK_APP_SECRET), tab: "dang-nhap" },
    { label: "Email quyền riêng tư", ok: !!settings.SUPPORT_EMAIL, tab: "dang-nhap" },
    { label: "Google Maps (Places)", ok: !!settings.GOOGLE_MAPS_API_KEY, tab: "tich-hop" },
    { label: "Jamendo (nhạc trực tuyến)", ok: !!settings.JAMENDO_CLIENT_ID, tab: "tich-hop" },
    { label: "Google Drive (nhập ảnh Studio)", ok: !!settings.GOOGLE_DRIVE_API_KEY, tab: "tich-hop" },
    { label: "Tên miền riêng Studio", ok: !!(settings.CUSTOM_DOMAIN_TARGET || settings.CUSTOM_DOMAIN_IP), tab: "tich-hop" },
    { label: "Trợ lý AI", ok: chain.length > 0, tab: "ai" },
  ];

  const tiles: { label: string; tone: Tone; value: string; sub: string; href?: string }[] = [
    { label: "Cơ sở dữ liệu", tone: ping == null ? "red" : failedMig ? "amber" : "green", value: ping == null ? "Lỗi kết nối" : `${ping} ms`, sub: failedMig ? `${failedMig} migration lỗi` : dbSize != null ? bytesLabel(dbSize) : "" },
    { label: "Kho file", tone: storage.ok ? "green" : "red", value: storage.ok ? "Ổn" : "Lỗi", sub: storage.mode === "s3" ? "S3 / R2" : "Ổ đĩa máy chủ" },
    { label: "Trợ lý AI", tone: aiTone, value: !chain.length ? "Tắt" : aiResting ? `${aiResting}/${chain.length} đang nghỉ` : "Sẵn sàng", sub: chain.length ? `${chain.length} AI (gồm dự phòng)` : "chưa cấu hình" },
    { label: "Cron nhắc lịch", tone: cronTone, value: !hasCronSecret ? "Chưa bật" : cronAt ? ago(cronAt, now) : "Chưa chạy", sub: hasCronSecret ? "chạy 2 lần mỗi ngày" : "thiếu CRON_SECRET" },
    {
      label: "Lỗi 24 giờ qua",
      tone: !errors ? "stone" : errors.total === 0 ? "green" : errors.total < 20 ? "amber" : "red",
      value: !errors ? "—" : errors.total === 0 ? "Không có" : `${errors.total} lần`,
      sub: errors?.kinds ? `${errors.kinds} loại lỗi · xem chi tiết` : "máy chủ và trình duyệt",
      href: "/admin/errors",
    },
  ];
  const DOT: Record<Tone, string> = { green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-rose-500", stone: "bg-stone-300" };

  return (
    <div className="space-y-5">
      <PageHeader title="Hệ thống" sub="Tình trạng máy chủ, dữ liệu và các dịch vụ bên ngoài. Tải lại trang để kiểm tra lại." />
      <Card title="Kiểm tra trước khi mở bán" action={<Link href="/admin/settings" className="text-sm text-brand">Cài đặt <Icon name="arrowRight" /></Link>}>
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={missing.length?"amber":"green"}>{launch.length-missing.length}/{launch.length} mục đã cấu hình</Status>
          <span className="text-sm">{settings.SEPAY_API_KEY?"Đã đặt khóa SePay":"Đối soát thủ công"}</span>
        </div>
        <ul className="my-3 grid gap-2 text-sm sm:grid-cols-2">
          {launch.map(item=><li key={item.label} className={item.ok?"text-emerald-800":"text-amber-900"}>{item.ok?"✓":"Cần kiểm tra · "} {item.label}</li>)}
        </ul>
        <p className="text-xs text-stone-600">Danh sách này chỉ kiểm tra cấu hình. Trước khi mở bán, hãy thử tạo thiệp, gửi email, quét QR, đối soát sao kê và khôi phục bản sao lưu.</p>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((t) => {
          const body = (
            <>
              <p className="flex items-center gap-2 text-sm text-stone-500">
                <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[t.tone]}`} aria-hidden />
                {t.label}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">{t.value}</p>
              {t.sub && <p className="mt-1 text-xs text-stone-500">{t.sub}</p>}
            </>
          );
          return t.href ? (
            <Link key={t.label} href={t.href} className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md">
              {body}
            </Link>
          ) : (
            <div key={t.label} className="rounded-2xl bg-white p-4 shadow-sm">
              {body}
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Cơ sở dữ liệu">
          <div className="divide-y divide-stone-100">
            <Row label="Kết nối">{ping == null ? <Status tone="red">Không kết nối được</Status> : <Status tone="green">{ping} ms</Status>}</Row>
            <Row label="Dung lượng">{dbSize != null ? bytesLabel(dbSize) : "—"}</Row>
            <Row label="Migration mới nhất" hint={lastMig?.finished_at ? `xong ${dateTimeFmt.format(lastMig.finished_at)}` : lastMig ? "chưa chạy xong" : undefined}>
              <span className="break-all font-mono text-xs">{lastMig?.migration_name ?? "—"}</span>
            </Row>
            <Row label="Migration lỗi">{failedMig ? <Status tone="red">{failedMig}: chạy lại prisma migrate deploy</Status> : <Status tone="green">Không có</Status>}</Row>
          </div>
          {tables.length > 0 && (
            <table className="mt-3 w-full text-sm">
              <caption className="pb-1 text-left text-xs font-semibold uppercase tracking-wider text-stone-400">Bảng lớn nhất</caption>
              <thead className="sr-only">
                <tr>
                  <th>Bảng</th>
                  <th>Số dòng</th>
                  <th>Dung lượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {tables.map((t) => (
                  <tr key={t.relname}>
                    <td className="py-1 font-mono text-xs">{t.relname}</td>
                    <td className="py-1 text-right tabular-nums text-stone-600">{Number(t.rows).toLocaleString("vi-VN")} dòng</td>
                    <td className="py-1 text-right tabular-nums">{bytesLabel(t.size)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Kho file">
          <div className="divide-y divide-stone-100">
            <Row label="Nơi lưu">{storage.mode === "s3" ? "S3-compatible (R2 / S3 / B2)" : "Ổ đĩa máy chủ"}</Row>
            <Row label="Vị trí">
              <span className="break-all font-mono text-xs">{storage.where}</span>
            </Row>
            <Row label="Thử kết nối" hint={storage.ms ? `${storage.ms} ms` : undefined}>
              <Status tone={storage.ok ? "green" : "red"}>{storage.message}</Status>
            </Row>
          </div>
          {storage.mode === "disk" && <p className="mt-2 text-xs text-stone-500">Ổ đĩa chỉ hợp với một máy chủ riêng; chạy nhiều máy chủ hoặc Vercel thì phải dùng S3 / R2.</p>}
        </Card>

        <Card title="Trợ lý AI" action={<Link href="/admin/settings?tab=ai" className="text-sm text-brand hover:underline">Cài đặt <Icon name="arrowRight" /></Link>}>
          {chain.length === 0 ? (
            <p className="text-sm text-stone-500">Chưa cấu hình: tìm kiếm AI, trợ lý viết blog, AI chấm duyệt và nút Dịch đang tắt.</p>
          ) : (
            <ul className="divide-y divide-stone-100 text-sm">
              {chain.map((c, i) => {
                const h = ai[i];
                return (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="font-medium">{i === 0 ? "AI chính" : `Dự phòng ${i}`}</span>{" "}
                      <span className="text-stone-500">
                        {hostOf(c.baseUrl)} · <span className="font-mono text-xs">{h.override ?? c.model}</span>
                      </span>
                      {h.override && <span className="block text-xs text-amber-700">Model {c.model} không còn, đang tạm dùng {h.override}</span>}
                    </span>
                    <span className="text-right">
                      {h.resting ? (
                        <Status tone="red">Nghỉ tới {dateTimeFmt.format(new Date(h.resting.until))}</Status>
                      ) : (
                        <Status tone={h.lastOk ? "green" : "stone"}>{h.lastOk ? `Trả lời tốt ${ago(new Date(h.lastOk), now)}` : "Chưa gọi lần nào"}</Status>
                      )}
                      {h.resting?.reason && <span className="block text-xs text-stone-500">{h.resting.reason}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs text-stone-500">Trạng thái tính từ lúc máy chủ này khởi động; dùng nút Thử ở Cài đặt để gọi thật.</p>
        </Card>

        <Card title="Thông báo đẩy & cron">
          <div className="divide-y divide-stone-100">
            <Row label="Khóa VAPID">{vapidFrom ? <Status tone="green">{vapidFrom}</Status> : <Status tone="stone">Chưa tạo (tự tạo khi có người bật thông báo)</Status>}</Row>
            <Row label="Thiết bị đã đăng ký" hint={`${subUsers.toLocaleString("vi-VN")} người dùng`}>
              <span className="tabular-nums">{subs.toLocaleString("vi-VN")}</span>
            </Row>
            <Row label="Đã gửi" hint={`gần nhất ${ago(lastPush?.createdAt, now)}`}>
              <span className="tabular-nums">
                {push24h.toLocaleString("vi-VN")} trong 24 giờ · {push7d.toLocaleString("vi-VN")} trong 7 ngày
              </span>
            </Row>
            <Row label="CRON_SECRET">{hasCronSecret ? <Status tone="green">Đã đặt</Status> : <Status tone="red">Chưa đặt: không nhắc lịch chụp, không nhắc hạn thiệp</Status>}</Row>
            <Row
              label="Lần chạy nhắc lịch gần nhất"
              hint={cron ? `${cron.when === "nay" ? "lịch hôm nay" : "lịch ngày mai"}${cron.pruned != null ? ` · dọn ${cron.pruned} log cũ` : ""}` : "Vercel Cron 20:00 và 06:00 giờ VN, hoặc crontab trên máy chủ riêng"}
            >
              {cronAt ? <Status tone={cronTone}>{dateTimeFmt.format(cronAt)}</Status> : <Status tone="amber">Chưa ghi nhận</Status>}
            </Row>
            <Row label="Lần nhắc hạn thiệp gần nhất" hint={expiryHint}>
              <Status tone={expiryTone}>{expiry ? dateTimeFmt.format(new Date(expiry.at)) : "Chưa ghi nhận"}</Status>
            </Row>
          </div>
        </Card>

        <Card title="Tích hợp" action={<Link href="/admin/settings" className="text-sm text-brand hover:underline">Cài đặt <Icon name="arrowRight" /></Link>}>
          <ul className="divide-y divide-stone-100 text-sm">
            {integrations.map((it) => (
              <li key={it.label} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <Link href={`/admin/settings?tab=${it.tab}`} className="hover:underline">
                  {it.label}
                </Link>
                <span className="text-right">
                  <Status tone={it.ok ? "green" : "stone"}>{it.ok ? "✓ Đã cấu hình" : "Chưa cấu hình"}</Status>
                  {!it.ok && it.note && <span className="block text-xs text-stone-500">{it.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Máy chủ">
          <div className="divide-y divide-stone-100">
            <Row label="Địa chỉ trang (SITE_URL)">
              <span className="break-all font-mono text-xs">{siteUrl()}</span>
            </Row>
            <Row label="SESSION_SECRET">{session.length >= 32 ? <Status tone="green">Đã đặt</Status> : session ? <Status tone="amber">Ngắn, nên ≥ 32 ký tự ngẫu nhiên</Status> : <Status tone="red">Chưa đặt</Status>}</Row>
            <Row label="Môi trường">
              {process.env.VERCEL ? `Vercel${process.env.VERCEL_REGION ? ` · ${process.env.VERCEL_REGION}` : ""}` : "Máy chủ riêng"} · {process.env.NODE_ENV}
            </Row>
            {process.env.VERCEL_GIT_COMMIT_SHA && (
              <Row label="Phiên bản">
                <span className="font-mono text-xs">{process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)}</span>
              </Row>
            )}
            <Row label="Node.js">{process.version}</Row>
            <Row label="Bộ nhớ đang dùng">{bytesLabel(mem)}</Row>
            <Row label="Đã chạy">{uptimeH < 1 ? `${Math.round(uptimeH * 60)} phút` : uptimeH < 48 ? `${uptimeH.toFixed(1)} giờ` : `${Math.round(uptimeH / 24)} ngày`}</Row>
          </div>
        </Card>
      </div>
    </div>
  );
}
