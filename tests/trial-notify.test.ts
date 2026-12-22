import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Nhắc hạn dùng thử / hạn hiển thị thiệp: chạy route cron, src/lib/trial-notify.ts và src/lib/email.ts thật
 * trên cơ sở dữ liệu giả (có lọc theo where) và đồng hồ giả. fetch bị thay nên không email nào được gửi thật.
 */

type Wedding = {
  id: string;
  plan: "FREE" | "PREMIUM" | "VIP";
  groomName: string;
  brideName: string;
  createdAt: Date;
  eventDate: Date;
  hiddenAt: Date | null;
  ownerId: string;
  owner: { email: string; pushOff: string[]; blockedAt: Date | null };
};
type Push = { userId: string; type: string; title: string; body: string; url: string };

const store = vi.hoisted(() => ({
  weddings: [] as Wedding[],
  log: new Set<string>(),
  settings: new Map<string, string>(),
  pushes: [] as Push[],
  config: { RESEND_API_KEY: "re_test", EMAIL_FROM: "Amoframe <no-reply@example.test>" },
}));
const remindBookings = vi.hoisted(() => vi.fn());

vi.mock("@/lib/settings", () => ({ getSettings: async () => store.config }));
vi.mock("@/lib/push-events", () => ({ CRON_LAST_KEY: "LAST", CRON_EXPIRY_KEY: "EXPIRY", remindBookings }));
vi.mock("@/lib/wedding-notify", () => ({ remindWeddings: async () => ({}) }));
vi.mock("@/lib/analytics", () => ({ pruneAnalytics: async () => {} }));
vi.mock("@/lib/error-log", () => ({ pruneErrors: async () => {} }));
vi.mock("@/lib/rate-limit", () => ({ pruneRateLimits: async () => {} }));
vi.mock("@/lib/push", () => ({
  notify: async ([userId]: string[], type: string, msg: Omit<Push, "userId" | "type">, { once }: { once: string }) => {
    if (store.log.has(`${userId}|${once}`)) return;
    store.log.add(`${userId}|${once}`);
    store.pushes.push({ userId, type, title: msg.title, body: msg.body, url: msg.url });
  },
}));
vi.mock("@/lib/db", () => {
  /** Đủ các phép lọc Prisma mà trial-notify dùng */
  const matches = (row: Record<string, unknown>, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([k, cond]) => {
      if (k === "OR") return (cond as Record<string, unknown>[]).some((c) => matches(row, c));
      const v = row[k];
      if (cond === null || typeof cond !== "object") return v === cond;
      const ops = cond as Record<string, unknown>;
      if (!Object.keys(ops).every((o) => ["in", "gt", "gte", "lt", "lte"].includes(o))) return matches(v as Record<string, unknown>, ops);
      const n = (x: unknown) => (x as Date).getTime();
      return Object.entries(ops).every(([op, x]) =>
        op === "in" ? (x as unknown[]).includes(v) : op === "gt" ? n(v) > n(x) : op === "gte" ? n(v) >= n(x) : op === "lt" ? n(v) < n(x) : n(v) <= n(x),
      );
    });
  return {
    db: {
      wedding: { findMany: async ({ where }: { where: Record<string, unknown> }) => store.weddings.filter((w) => matches(w, where)) },
      pushLog: {
        createMany: async ({ data: [{ userId, key }] }: { data: { userId: string; key: string }[] }) => {
          if (store.log.has(`${userId}|${key}`)) return { count: 0 };
          store.log.add(`${userId}|${key}`);
          return { count: 1 };
        },
        deleteMany: async ({ where }: { where: { userId?: string; key?: string } }) => ({ count: where.key && store.log.delete(`${where.userId}|${where.key}`) ? 1 : 0 }),
      },
      setting: { upsert: async ({ create }: { create: { key: string; value: string } }) => void store.settings.set(create.key, create.value) },
    },
  };
});

const { GET } = await import("@/app/api/cron/nhac-lich/route");

type Mail = { to: string[]; subject: string; html: string; text: string };
let mails: Mail[] = [];
const fetchMock = vi.fn();
const accept = async (_url: string, init: RequestInit) => {
  mails.push(JSON.parse(String(init.body)));
  return Response.json({ id: "x" });
};
const refuse = (name: string, headers?: HeadersInit) => async () => Response.json({ name, message: name }, { status: 429, headers });

const at = (s: string) => new Date(`${s}+07:00`);

function wedding(id: string, o: Partial<Omit<Wedding, "owner">> & { owner?: Partial<Wedding["owner"]> } = {}) {
  const { owner, ...rest } = o;
  store.weddings.push({
    id,
    plan: "FREE",
    groomName: "An",
    brideName: "Bình",
    createdAt: at("2026-12-10T09:00:00"),
    eventDate: at("2027-03-01T17:00:00"),
    hiddenAt: null,
    ownerId: `u-${id}`,
    ...rest,
    owner: { email: `${id}@example.test`, pushOff: [], blockedAt: null, ...owner },
  });
}

/** Một lượt cron vào giờ VN đã cho; trả về thông báo và email của riêng lượt đó */
async function cron(when: string, khi = "mai", secret = "bi-mat") {
  vi.setSystemTime(at(when));
  store.pushes = [];
  mails = [];
  const res = await GET(new Request(`https://example.test/api/cron/nhac-lich?khi=${khi}`, { headers: { authorization: `Bearer ${secret}` } }));
  const body = await res.json();
  return { status: res.status, body, expiry: body.expiry, pushes: store.pushes, mails };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  store.weddings = [];
  store.log.clear();
  store.settings.clear();
  store.config = { RESEND_API_KEY: "re_test", EMAIL_FROM: "Amoframe <no-reply@example.test>" };
  remindBookings.mockReset().mockResolvedValue({ day: "", creators: 0, bookings: 0 });
  fetchMock.mockReset().mockImplementation(accept);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRON_SECRET", "bi-mat");
  vi.stubEnv("SITE_URL", "https://example.test");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("thiệp miễn phí tạo trước 21/12/2026 (khóa 00:00 ngày 28/12)", () => {
  beforeEach(() => wedding("cu"));

  it("nhắc đúng ba lần: 26/12, 27/12 và 28/12 lúc 20:00", async () => {
    const titles: Record<string, string[]> = {};
    for (let d = 21; d <= 31; d++) {
      const r = await cron(`2026-12-${d}T20:00:00`);
      expect(r.mails.length).toBe(r.pushes.length);
      if (r.pushes.length) titles[d] = r.pushes.map((p) => p.title);
    }
    expect(titles).toEqual({
      26: ["⏳ Thiệp An & Bình: 2 ngày nữa hết dùng thử"],
      27: ["⏳ Thiệp An & Bình: ngày mai hết dùng thử"],
      28: ["🔒 Thiệp An & Bình đang tạm khóa"],
    });
  });

  it("thông báo và email ghi rõ giờ khóa, giá và link nâng cấp", async () => {
    const { pushes, mails: sent, expiry } = await cron("2026-12-26T20:00:00");
    expect(pushes[0]).toMatchObject({ userId: "u-cu", type: "plan", url: "/dashboard/cu/upgrade" });
    expect(pushes[0].body).toContain("00:00 ngày 28/12/2026");
    expect(pushes[0].body).toContain("89.000đ");
    expect(sent[0]).toMatchObject({ to: ["cu@example.test"], subject: "Thiệp An & Bình: 2 ngày nữa hết dùng thử" });
    expect(sent[0].text).toContain("00:00 ngày 28/12/2026");
    expect(sent[0].text).toContain("https://example.test/dashboard/cu/upgrade");
    expect(expiry).toEqual({ expiryReminders: 1, expiryEmails: 1, expiryEmailsFailed: 0 });
  });

  it("chạy lại cùng tối không gửi trùng", async () => {
    await cron("2026-12-26T20:00:00");
    const again = await cron("2026-12-26T20:30:00");
    expect([again.pushes.length, again.mails.length]).toEqual([0, 0]);
  });

  it("nâng gói rồi thì không nhắc nữa", async () => {
    await cron("2026-12-26T20:00:00");
    store.weddings[0].plan = "PREMIUM";
    expect((await cron("2026-12-27T20:00:00")).pushes).toEqual([]);
    expect((await cron("2026-12-28T20:00:00")).pushes).toEqual([]);
  });

  it("lỡ lượt 28/12 thì 29/12 vẫn báo thiệp đã khóa", async () => {
    await cron("2026-12-27T20:00:00");
    expect((await cron("2026-12-29T20:00:00")).pushes[0].title).toContain("đang tạm khóa");
  });

  it("lượt 06:00 không nhắc hạn và không ghi đè kết quả lượt 20:00", async () => {
    await cron("2026-12-26T20:00:00");
    const saved = store.settings.get("EXPIRY");
    expect(JSON.parse(saved!)).toMatchObject({ expiryReminders: 1, expiryEmails: 1 });
    expect((await cron("2026-12-27T06:00:00", "nay")).pushes).toEqual([]);
    expect(store.settings.get("EXPIRY")).toBe(saved);
  });
});

describe("thiệp miễn phí tạo từ 21/12/2026", () => {
  it("lời nhắc theo ngày trên lịch: khóa tối nay thì không nói là ngày mai", async () => {
    wedding("moi", { createdAt: at("2026-12-23T22:00:00") }); // khóa 22:00 ngày 30/12
    expect((await cron("2026-12-27T20:00:00")).pushes).toEqual([]);
    expect((await cron("2026-12-28T20:00:00")).pushes).toEqual([]);
    expect((await cron("2026-12-29T20:00:00")).pushes[0].title).toContain("ngày mai hết dùng thử");
    expect((await cron("2026-12-30T20:00:00")).pushes[0].title).toContain("hôm nay hết dùng thử");
    expect((await cron("2026-12-31T20:00:00")).pushes[0].title).toContain("đang tạm khóa");
  });

  it.each(["19:59:00", "20:00:00", "20:00:30", "20:30:00", "20:59:59"])("cron lệch giờ trong khung 20:00-20:59 vẫn đủ ba mốc (thiệp tạo lúc %s)", async (time) => {
    wedding("lech", { createdAt: at(`2027-01-05T${time}`) });
    let total = 0;
    for (const [d, t] of [["09", "20:00:00"], ["10", "20:00:10"], ["11", "20:59:50"], ["12", "20:00:05"], ["13", "20:59:55"], ["14", "20:59:58"]]) total += (await cron(`2027-01-${d}T${t}`)).pushes.length;
    expect(total).toBe(3);
  });
});

describe("gói Premium hết hạn 365 ngày sau ngày cưới", () => {
  it("nhắc trước 30 ngày, 3 ngày và khi vừa hết hạn", async () => {
    wedding("pre", { plan: "PREMIUM", eventDate: at("2027-03-01T17:00:00") }); // hết hạn 17:00 ngày 29/02/2028
    const seen: Record<string, string> = {};
    for (let t = at("2028-01-25T20:00:00").getTime(); t < at("2028-03-05T00:00:00").getTime(); t += 86_400_000) {
      const day = new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
      const r = await cron(`${day}T20:00:00`);
      if (r.pushes.length) seen[day] = r.pushes.map((p) => p.title).join("|");
    }
    expect(seen).toEqual({
      "2028-01-30": "Thiệp An & Bình còn 30 ngày hiển thị",
      "2028-02-26": "Thiệp An & Bình còn 3 ngày hiển thị",
      "2028-02-29": "Thiệp An & Bình đã hết thời gian hiển thị",
    });
  });
});

describe("ai không được nhắc", () => {
  it("VIP, thiệp bị ẩn và chủ thiệp bị khóa", async () => {
    wedding("vip", { plan: "VIP" });
    wedding("an", { hiddenAt: at("2026-12-20T00:00:00") });
    wedding("khoa", { owner: { blockedAt: at("2026-12-20T00:00:00") } });
    const r = await cron("2026-12-26T20:00:00");
    expect([r.pushes.length, r.mails.length]).toEqual([0, 0]);
  });

  it("tắt loại Hạn dùng thiệp thì không gửi email", async () => {
    wedding("tat", { owner: { pushOff: ["plan"] } });
    expect((await cron("2026-12-26T20:00:00")).mails).toEqual([]);
  });
});

describe("cấu hình và lỗi gửi", () => {
  it("thiếu hoặc sai CRON_SECRET: 401, không gửi gì", async () => {
    wedding("cu");
    expect(await cron("2026-12-26T20:00:00", "mai", "sai-ma")).toMatchObject({ status: 401, pushes: [], mails: [] });
    vi.stubEnv("CRON_SECRET", "");
    expect(await cron("2026-12-26T20:00:00", "mai", "")).toMatchObject({ status: 401, pushes: [], mails: [] });
  });

  it("chưa cấu hình Resend: vẫn gửi thông báo đẩy, kết quả ghi rõ email tắt", async () => {
    wedding("cu");
    store.config = { RESEND_API_KEY: "", EMAIL_FROM: "" };
    const r = await cron("2026-12-26T20:00:00");
    expect([r.pushes.length, r.mails.length, r.expiry.emailOff]).toEqual([1, 0, "resend"]);
  });

  it("nhắc lịch chụp lỗi không chặn nhắc hạn thiệp", async () => {
    wedding("cu");
    remindBookings.mockRejectedValue(new Error("hỏng"));
    const r = await cron("2026-12-26T20:00:00");
    expect(r).toMatchObject({ status: 200, body: { bookingsError: "hỏng" } });
    expect(r.mails.length).toBe(1);
  });

  it("email lỗi: lần chạy sau gửi lại email, không gửi trùng thông báo đẩy", async () => {
    wedding("cu");
    fetchMock.mockImplementationOnce(async () => new Response("", { status: 500 }));
    expect((await cron("2026-12-26T20:00:00")).expiry).toMatchObject({ expiryEmails: 0, expiryEmailsFailed: 1 });
    const again = await cron("2026-12-26T20:20:00");
    expect([again.pushes.length, again.mails.length]).toEqual([0, 1]);
    const keys = fetchMock.mock.calls.map(([, init]) => init.headers["Idempotency-Key"]);
    expect(keys).toEqual(["expire:cu:trial:d2:mail", "expire:cu:trial:d2:mail"]);
  });

  it("chạm giới hạn mỗi giây của Resend: chờ rồi gửi lại ngay", async () => {
    wedding("cu");
    fetchMock.mockImplementationOnce(refuse("rate_limit_exceeded", { "retry-after": "0.01" }));
    expect((await cron("2026-12-26T20:00:00")).expiry).toMatchObject({ expiryEmails: 1, expiryEmailsFailed: 0 });
  });

  it("hết hạn mức ngày của Resend: ngừng gọi, vẫn gửi thông báo đẩy, lần sau gửi bù", async () => {
    for (const id of ["a", "b", "c"]) wedding(id);
    fetchMock.mockImplementationOnce(accept).mockImplementationOnce(refuse("daily_quota_exceeded"));
    const r = await cron("2026-12-26T20:00:00");
    expect(r.expiry).toMatchObject({ expiryEmails: 1, expiryEmailsFailed: 2 });
    expect([r.pushes.length, fetchMock.mock.calls.length]).toEqual([3, 2]);
    expect((await cron("2026-12-26T20:40:00")).mails.map((m) => m.to[0])).toEqual(["b@example.test", "c@example.test"]);
  });
});
