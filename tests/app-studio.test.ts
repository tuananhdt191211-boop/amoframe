import { beforeEach, describe, expect, it, vi } from "vitest";

/* Các màn soạn thảo của app Studio: luôn lọc theo Studio đang đăng nhập, dùng đúng luật lưu của web */

const h = vi.hoisted(() => {
  const count = (n: number) => vi.fn(async () => ({ count: n }));
  return {
    contract: { deleteMany: count(1), updateMany: count(1), create: vi.fn<(q: { data: Record<string, unknown> }) => Promise<object>>(async () => ({ id: "k1" })), findFirst: vi.fn(async () => null) },
    album: { findFirst: vi.fn(async ({ where }: { where: { id: string; profileId: string } }) => (where.id === "a1" && where.profileId === "p1" ? { id: "a1", profileId: "p1", visibility: "PASSCODE", passcodeHash: "cu" } : null)), update: vi.fn<(q: { data: Record<string, unknown> }) => Promise<object>>(async () => ({})), delete: vi.fn() },
    client: { findFirst: vi.fn(async () => null as null | { name: string }), updateMany: count(0), deleteMany: count(0) },
    product: { create: vi.fn<(q: { data: Record<string, unknown> }) => Promise<object>>(async () => ({})), count: vi.fn(async () => 0), updateMany: count(1) },
  };
});

vi.mock("@/templates", () => ({ isTemplateId: () => false }));
vi.mock("@/templates/design", () => ({ parseDesign: () => null }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/dal", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/storage", () => ({ deleteFile: vi.fn(), deleteStudioFolder: vi.fn() }));
vi.mock("@/lib/contract-payments", () => ({ syncBooking: vi.fn() }));
vi.mock("@/lib/studio-clients", () => ({ linkContractClient: vi.fn() }));
vi.mock("@/lib/app-shop", () => ({ readPrints: async () => ({ ok: true }) }));
vi.mock("@/lib/app-data", () => ({ readAlbum: async () => ({ id: "a1" }), readContract: async () => ({ id: "k1" }), readContracts: async () => [], readClient: async () => null, readClients: async () => [] }));
vi.mock("@/lib/db", () => ({
  db: {
    creatorProfile: { findUnique: async () => ({ id: "p1", role: "PHOTOGRAPHER", username: "may", displayName: "Mây" }) },
    studioContract: h.contract,
    studioAlbum: h.album,
    studioClient: h.client,
    studioPrintProduct: h.product,
  },
}));

const contracts = await import("@/app/api/app/contracts/route");
const contract = await import("@/app/api/app/contracts/[id]/route");
const album = await import("@/app/api/app/albums/[id]/route");
const clients = await import("@/app/api/app/clients/route");
const client = await import("@/app/api/app/clients/[id]/route");
const products = await import("@/app/api/app/print-products/route");

const req = (method: string, body?: object, lang = "vi") => new Request("https://example.test/x", { method, headers: { "Accept-Language": lang }, ...(body && { body: JSON.stringify(body) }) });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const draft = { title: "Hợp đồng", clientName: "Minh", terms: "Điều khoản", items: [{ name: "Gói cưới", qty: 1, priceVnd: 10_000_000 }], payments: [{ label: "Cọc", amountVnd: 3_000_000 }, { label: "Còn lại", amountVnd: 7_000_000 }] };

beforeEach(() => vi.clearAllMocks());

describe("hợp đồng", () => {
  it("soạn từ app: lưu cho đúng Studio, tổng tính lại ở máy chủ", async () => {
    const res = await contracts.POST(req("POST", { ...draft, totalVnd: 1 }));
    expect(await res.json()).toEqual({ contractId: "k1", resign: false });
    expect(h.contract.create.mock.calls[0][0].data).toMatchObject({ profileId: "p1", totalVnd: 10_000_000 });
  });

  it("các đợt không khớp tổng thì không lưu, lỗi nằm đúng ô và đúng ngôn ngữ", async () => {
    const res = await contracts.POST(req("POST", { ...draft, payments: [draft.payments[0]] }, "en"));
    expect(res.status).toBe(400);
    expect((await res.json()).fields.payments).toMatch(/must add up/);
    expect(h.contract.create).not.toHaveBeenCalled();
  });

  it("hủy và xóa luôn kèm profileId", async () => {
    await contract.PATCH(req("PATCH", { cancelled: true }), at("k1"));
    expect(h.contract.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "k1", profileId: "p1" } }));
    await contract.DELETE(req("DELETE"), at("k1"));
    expect(h.contract.deleteMany).toHaveBeenCalledWith({ where: { id: "k1", profileId: "p1" } });
  });
});

describe("cài đặt album", () => {
  const settings = { visibility: "PASSCODE", passcode: "", allowProofing: true, allowPrints: false, pickLimit: "60", unlockPriceVnd: "" };

  it("để trống PIN thì giữ mã cũ, ô tắt thì lưu tắt", async () => {
    await album.PATCH(req("PATCH", { settings }), at("a1"));
    expect(h.album.update.mock.calls[0][0].data).toMatchObject({ passcodeHash: "cu", allowProofing: true, allowPrints: false, allowDownload: false, pickLimit: 60, unlockPriceVnd: null });
  });

  it("album của Studio khác: 404, không sửa cũng không xóa", async () => {
    expect((await album.PATCH(req("PATCH", { settings }), at("nguoi-khac"))).status).toBe(404);
    expect((await album.DELETE(req("DELETE"), at("nguoi-khac"))).status).toBe(404);
    expect(h.album.update).not.toHaveBeenCalled();
    expect(h.album.delete).not.toHaveBeenCalled();
  });
});

describe("khách và bảng giá in", () => {
  it("trùng số điện thoại thì báo ở ô điện thoại", async () => {
    h.client.findFirst.mockResolvedValueOnce({ name: "Hà" });
    const res = await clients.POST(req("POST", { name: "Minh", phone: "0901234567" }));
    expect((await res.json()).fields.phone).toContain("Hà");
  });

  it("khách đã có lịch hoặc hợp đồng thì không xóa", async () => {
    expect((await client.DELETE(req("DELETE"), at("c1"))).status).toBe(400);
  });

  it("sản phẩm in: hiểu tiền gõ tắt, sai loại thì từ chối", async () => {
    expect((await products.POST(req("POST", { kind: "print", name: "Ảnh lụa", price: "50k", active: true }))).status).toBe(200);
    expect(h.product.create.mock.calls[0][0].data).toMatchObject({ profileId: "p1", priceVnd: 50_000, active: true });
    expect((await products.POST(req("POST", { kind: "la", name: "Ảnh lụa", price: "50k" }))).status).toBe(400);
  });
});
