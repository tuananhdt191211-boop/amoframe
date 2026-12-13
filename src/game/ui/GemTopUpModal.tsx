"use client";

import { useCallback, useEffect, useState } from "react";
import type { GameStateDTO } from "../data/types";
import { fmt, type LiveRes } from "./api";

interface GemPack {
  id: string;
  name: string;
  amount: number;
  gems: number;
  bonus: number;
  badge?: string;
  enabled: boolean;
}

interface GemOrder {
  code: string;
  userId: string;
  userName: string;
  userEmail: string;
  restaurantId: string;
  restaurantName: string;
  packId: string;
  packName: string;
  amount: number;
  gems: number;
  status: "PENDING" | "PAID" | "CANCELLED";
  createdAt: string;
  paidAt?: string;
  paidAmount?: number;
  note?: string;
}

interface BankInfo {
  bin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
}

export type TopUpTab = "topup" | "admin" | "orders";

interface GemTopUpModalProps {
  game: GameStateDTO;
  isAdmin: boolean;
  initialTab: TopUpTab;
  onClose: () => void;
  onLive: (live: LiveRes, msg?: string) => void;
}

function formatVnd(n: number) {
  return `${n.toLocaleString("vi-VN")}đ`;
}

export function GemTopUpModal({ game, isAdmin, initialTab, onClose, onLive }: GemTopUpModalProps) {
  const [tab, setTab] = useState<TopUpTab>(isAdmin ? initialTab : "topup");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Du lieu Nap Gems cho nguoi choi
  const [packs, setPacks] = useState<GemPack[]>([]);
  const [myOrders, setMyOrders] = useState<GemOrder[]>([]);
  const [bank, setBank] = useState<BankInfo | null>(null);
  const [zaloUrl, setZaloUrl] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<{
    order: GemOrder;
    qrDataUrl: string | null;
    bank: BankInfo | null;
  } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Du lieu Admin Test
  const r = game.restaurant;
  const [coinsInput, setCoinsInput] = useState(String(r.coins));
  const [gemsInput, setGemsInput] = useState(String(r.gems ?? 0));
  const [levelInput, setLevelInput] = useState(String(r.level));
  const [popInput, setPopInput] = useState(String(r.popularity));
  const [gridInput, setGridInput] = useState(String(r.gridSize));
  const [floorsInput, setFloorsInput] = useState(String(r.floors));

  // Du lieu Admin quan ly goi nap & don nap
  const [adminPacks, setAdminPacks] = useState<GemPack[]>([]);
  const [adminOrders, setAdminOrders] = useState<GemOrder[]>([]);

  useEffect(() => {
    setCoinsInput(String(r.coins));
    setGemsInput(String(r.gems ?? 0));
    setLevelInput(String(r.level));
    setPopInput(String(r.popularity));
    setGridInput(String(r.gridSize));
    setFloorsInput(String(r.floors));
  }, [r.coins, r.gems, r.level, r.popularity, r.gridSize, r.floors]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const loadTopUpData = useCallback(async () => {
    try {
      const res = await fetch("/api/nha-hang/nap-gems", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Không tải được danh sách gói nạp");
      setPacks(data.packs ?? []);
      setMyOrders(data.orders ?? []);
      setBank(data.bank ?? null);
      setZaloUrl(data.zaloUrl ?? null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi tải cổng nạp");
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch("/api/nha-hang/admin", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Không tải được dữ liệu Admin");
      setAdminPacks(data.packs ?? []);
      setAdminOrders(data.orders ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi tải bảng quản trị");
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadTopUpData();
    if (isAdmin) void loadAdminData();
  }, [isAdmin, loadTopUpData, loadAdminData]);

  // Tu dong kiem tra trang thai don dang cho thanh toan moi 3 giay
  useEffect(() => {
    if (!activeOrder || activeOrder.order.status !== "PENDING") return;
    const code = activeOrder.order.code;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/nha-hang/nap-gems?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.order?.status === "PAID") {
          setActiveOrder((prev) => (prev ? { ...prev, order: data.order } : prev));
          setOkMsg(`Thanh toán thành công! Đã cộng +${fmt(data.order.gems)} 💎 vào quán.`);
          if (data.live) onLive(data.live, `Đã nạp thành công +${fmt(data.order.gems)} 💎!`);
          void loadTopUpData();
          if (isAdmin) void loadAdminData();
        }
      } catch {
        // Bo qua loi mang tam thoi
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeOrder, isAdmin, loadAdminData, loadTopUpData, onLive]);

  const copyText = (label: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(label);
    window.setTimeout(() => setCopied((cur) => (cur === label ? null : cur)), 1500);
  };

  const createOrder = async (packId: string) => {
    setLoading(true);
    setErr(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/nha-hang/nap-gems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Không tạo được đơn nạp");
      setActiveOrder({
        order: data.order,
        qrDataUrl: data.qrDataUrl ?? null,
        bank: data.bank ?? null,
      });
      void loadTopUpData();
      if (isAdmin) void loadAdminData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi tạo đơn nạp");
    } finally {
      setLoading(false);
    }
  };

  const callAdmin = async (payload: Record<string, unknown>) => {
    setLoading(true);
    setErr(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/nha-hang/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Thao tác Admin thất bại");
      if (data.live) onLive(data.live, data.message);
      if (data.packs) {
        setAdminPacks(data.packs);
        setPacks((data.packs as GemPack[]).filter((p) => p.enabled));
      }
      if (data.orders) {
        setAdminOrders(data.orders);
        void loadTopUpData();
      }
      if (data.message) setOkMsg(data.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi gọi API Admin");
    } finally {
      setLoading(false);
    }
  };

  const updatePackField = (idx: number, patch: Partial<GemPack>) => {
    setAdminPacks((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const addPack = () => {
    setAdminPacks((prev) => [
      ...prev,
      {
        id: `pack_${Date.now().toString(36)}`,
        name: "Gói Mới",
        amount: 50_000,
        gems: 250,
        bonus: 25,
        enabled: true,
      },
    ]);
  };

  const removePack = (idx: number) => {
    setAdminPacks((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-[3px] border-amber-900/75 bg-[#fffbeb] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-amber-200 bg-gradient-to-r from-sky-50 via-amber-50 to-orange-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">💎</span>
            <div>
              <h2 className="text-base font-black text-amber-950">Nạp Kim Cương & Quản trị</h2>
              <p className="text-[11px] font-bold text-stone-600">
                Hiện có: <span className="text-sky-700">{fmt(r.gems ?? 0)} 💎</span> ·{" "}
                <span className="text-amber-700">{fmt(r.coins)} vàng</span> · Cấp {r.level}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 cursor-pointer place-items-center rounded-xl border-2 border-amber-900/30 bg-white text-sm font-black text-stone-700 hover:bg-amber-100"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-amber-200 bg-amber-50/60 px-4 py-2">
          <button
            type="button"
            onClick={() => {
              setTab("topup");
              setErr(null);
            }}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
              tab === "topup"
                ? "bg-sky-600 text-white shadow-sm"
                : "bg-white text-stone-700 hover:bg-sky-50"
            }`}
          >
            💎 Nạp Kim Cương
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab("admin");
                  setErr(null);
                }}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
                  tab === "admin"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-white text-stone-700 hover:bg-amber-100"
                }`}
              >
                🛠️ Admin Test (Full tài nguyên)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("orders");
                  setErr(null);
                  void loadAdminData();
                }}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
                  tab === "orders"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-white text-stone-700 hover:bg-emerald-50"
                }`}
              >
                ⚙️ Chỉnh gói nạp & Duyệt đơn
              </button>
            </>
          )}
        </div>

        {/* Thong bao */}
        {(err || okMsg) && (
          <div className="px-4 pt-2.5">
            {err && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {err}
              </div>
            )}
            {okMsg && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                {okMsg}
              </div>
            )}
          </div>
        )}

        {/* Noi dung cuon muot */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* TAB 1: NAP KIM CUONG */}
          {tab === "topup" && (
            <>
              {activeOrder ? (
                <div className="space-y-3 rounded-2xl border-2 border-sky-300 bg-white p-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-stone-900">
                        Đơn {activeOrder.order.code} — {activeOrder.order.packName}
                      </p>
                      <p className="text-xs font-bold text-sky-700">
                        Nhận: +{fmt(activeOrder.order.gems)} 💎 · Số tiền: {formatVnd(activeOrder.order.amount)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                        activeOrder.order.status === "PAID"
                          ? "bg-emerald-100 text-emerald-800"
                          : activeOrder.order.status === "CANCELLED"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {activeOrder.order.status === "PAID"
                        ? "✓ Đã cộng Kim Cương"
                        : activeOrder.order.status === "CANCELLED"
                          ? "Đã hủy"
                          : "⏳ Đang chờ chuyển khoản..."}
                    </span>
                  </div>

                  {activeOrder.order.status === "PENDING" && (
                    <div className="grid gap-3 sm:grid-cols-[210px_1fr]">
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 p-3">
                        {activeOrder.qrDataUrl ? (
                          <>
                            <img
                              src={activeOrder.qrDataUrl}
                              alt="Mã VietQR nạp Kim Cương"
                              className="size-[186px] rounded-xl bg-white p-1.5 shadow-xs"
                            />
                            <span className="mt-1.5 text-[10px] font-bold text-stone-500">
                              Quét bằng mọi app ngân hàng VN
                            </span>
                          </>
                        ) : (
                          <p className="text-center text-xs font-bold text-amber-800">
                            Chưa cấu hình tài khoản ngân hàng ở mục <code>/admin/cai-dat</code>.
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 text-xs">
                        {activeOrder.bank && (
                          <>
                            <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2">
                              <span className="text-stone-500">Ngân hàng</span>
                              <span className="font-black text-stone-900">{activeOrder.bank.bankName}</span>
                            </div>
                            <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2">
                              <span className="text-stone-500">Số tài khoản</span>
                              <button
                                type="button"
                                onClick={() => copyText("stk", activeOrder.bank!.accountNo)}
                                className="cursor-pointer font-black text-sky-700 hover:underline"
                              >
                                {activeOrder.bank.accountNo} {copied === "stk" ? "✓" : "📋"}
                              </button>
                            </div>
                            {activeOrder.bank.accountName && (
                              <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2">
                                <span className="text-stone-500">Chủ tài khoản</span>
                                <span className="font-black text-stone-900">{activeOrder.bank.accountName}</span>
                              </div>
                            )}
                          </>
                        )}
                        <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2">
                          <span className="text-stone-500">Số tiền</span>
                          <button
                            type="button"
                            onClick={() => copyText("amt", String(activeOrder.order.amount))}
                            className="cursor-pointer font-black text-amber-800 hover:underline"
                          >
                            {formatVnd(activeOrder.order.amount)} {copied === "amt" ? "✓" : "📋"}
                          </button>
                        </div>
                        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
                          <span className="font-bold text-amber-900">Nội dung CK</span>
                          <button
                            type="button"
                            onClick={() => copyText("code", activeOrder.order.code)}
                            className="cursor-pointer font-mono text-sm font-black text-rose-700 hover:underline"
                          >
                            {activeOrder.order.code} {copied === "code" ? "✓" : "📋"}
                          </button>
                        </div>
                        <p className="text-[11px] font-semibold text-stone-500">
                          Hệ thống tự động kiểm tra và cộng Kim Cương sau vài giây kể từ khi chuyển khoản đúng nội dung{" "}
                          <strong>{activeOrder.order.code}</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveOrder(null)}
                      className="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-black text-stone-700 hover:bg-stone-50"
                    >
                      ← Chọn gói khác
                    </button>
                    {isAdmin && activeOrder.order.status === "PENDING" && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          void callAdmin({ action: "approve_order", code: activeOrder.order.code }).then(() => {
                            setActiveOrder((prev) =>
                              prev ? { ...prev, order: { ...prev.order, status: "PAID" } } : prev,
                            );
                          })
                        }
                        className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                      >
                        ✓ Admin duyệt test ngay (+{fmt(activeOrder.order.gems)} 💎)
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {!bank && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                      Cổng ngân hàng chưa cấu hình ở <strong>/admin/cai-dat</strong>. Bạn vẫn có thể tạo đơn để Admin duyệt thủ công.
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {packs.map((p) => {
                      const total = p.gems + (p.bonus || 0);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={loading}
                          onClick={() => void createOrder(p.id)}
                          className="relative flex cursor-pointer flex-col items-center rounded-2xl border-2 border-amber-200 bg-white p-3 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md active:translate-y-0 disabled:opacity-60"
                        >
                          {p.badge && (
                            <span className="absolute -top-2 right-2 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 px-2 py-0.5 text-[10px] font-black text-white shadow">
                              {p.badge}
                            </span>
                          )}
                          <div className="text-2xl">💎</div>
                          <div className="mt-1 text-base font-black text-sky-700">{fmt(total)} 💎</div>
                          {p.bonus > 0 ? (
                            <div className="text-[10px] font-extrabold text-emerald-700">
                              {fmt(p.gems)} + tặng {fmt(p.bonus)}
                            </div>
                          ) : (
                            <div className="text-[10px] font-semibold text-stone-400">{p.name}</div>
                          )}
                          <div className="mt-2 w-full rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 py-1.5 text-xs font-black text-white shadow-xs">
                            {formatVnd(p.amount)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {zaloUrl && (
                <p className="text-center text-[11px] font-semibold text-stone-500">
                  Cần hỗ trợ giao dịch?{" "}
                  <a href={zaloUrl} target="_blank" rel="noreferrer" className="font-black text-sky-700 underline">
                    Nhắn Zalo hỗ trợ
                  </a>
                </p>
              )}

              {myOrders.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-black uppercase tracking-wide text-stone-500">Lịch sử nạp gần đây</h3>
                  <div className="space-y-1.5">
                    {myOrders.slice(0, 6).map((o) => (
                      <div
                        key={o.code}
                        className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-black text-stone-800">{o.code}</span>{" "}
                          <span className="font-bold text-sky-700">+{fmt(o.gems)} 💎</span>{" "}
                          <span className="text-stone-500">({formatVnd(o.amount)})</span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            o.status === "PAID"
                              ? "bg-emerald-100 text-emerald-800"
                              : o.status === "CANCELLED"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {o.status === "PAID" ? "Đã nhận" : o.status === "CANCELLED" ? "Đã hủy" : "Chờ CK"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: ADMIN TEST (CHI HIEN VOI ADMIN) */}
          {tab === "admin" && isAdmin && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-amber-950">Chế độ Full tài nguyên Test (Admin)</h3>
                    <p className="text-[11px] font-semibold text-stone-600">
                      Cấp nhanh 999.999 vàng, 9.999 💎, 99 toàn bộ 52 nguyên liệu, sàn 16×16, Tầng 2 và 100% thể lực nhân viên.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "preset_full" })}
                    className="cursor-pointer rounded-xl border-b-2 border-rose-800 bg-gradient-to-b from-rose-500 to-rose-600 px-3.5 py-2 text-xs font-black text-white shadow hover:brightness-105 disabled:opacity-50"
                  >
                    ⚡ Bật Full Tài Nguyên Test
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "add_currency", coins: 50_000 })}
                    className="cursor-pointer rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-black text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    🪙 +50.000 Vàng
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "add_currency", gems: 1_000 })}
                    className="cursor-pointer rounded-xl border border-sky-400 bg-white px-3 py-1.5 text-xs font-black text-sky-800 hover:bg-sky-50 disabled:opacity-50"
                  >
                    💎 +1.000 Gems
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "full_ingredients", qty: 99 })}
                    className="cursor-pointer rounded-xl border border-emerald-400 bg-white px-3 py-1.5 text-xs font-black text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    🥬 Full 99×52 nguyên liệu
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "finish_cooking" })}
                    className="cursor-pointer rounded-xl border border-orange-400 bg-white px-3 py-1.5 text-xs font-black text-orange-800 hover:bg-orange-50 disabled:opacity-50"
                  >
                    🍳 Chín ngay các bếp
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "refill_staff" })}
                    className="cursor-pointer rounded-xl border border-violet-400 bg-white px-3 py-1.5 text-xs font-black text-violet-800 hover:bg-violet-50 disabled:opacity-50"
                  >
                    🔋 Hồi 100% thể lực NV
                  </button>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <h3 className="text-sm font-black text-stone-800">Chỉnh thông số quán chính xác</h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Vàng (Coins)</span>
                    <input
                      type="number"
                      min={0}
                      max={99999999}
                      value={coinsInput}
                      onChange={(e) => setCoinsInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 px-2.5 py-1.5 text-sm font-black text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Kim Cương (Gems)</span>
                    <input
                      type="number"
                      min={0}
                      max={9999999}
                      value={gemsInput}
                      onChange={(e) => setGemsInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 px-2.5 py-1.5 text-sm font-black text-sky-800 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Cấp độ (Level)</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={levelInput}
                      onChange={(e) => setLevelInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 px-2.5 py-1.5 text-sm font-black text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Danh tiếng (0–100)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={popInput}
                      onChange={(e) => setPopInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 px-2.5 py-1.5 text-sm font-black text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Kích thước sàn</span>
                    <select
                      value={gridInput}
                      onChange={(e) => setGridInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 bg-white px-2.5 py-1.5 text-sm font-black text-stone-900 focus:border-amber-500 focus:outline-none"
                    >
                      {[8, 10, 12, 14, 16].map((sz) => (
                        <option key={sz} value={sz} disabled={sz < r.gridSize}>
                          {sz}×{sz} {sz < r.gridSize ? "(nhỏ hơn hiện tại)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-bold text-stone-700">
                    <span>Số tầng</span>
                    <select
                      value={floorsInput}
                      onChange={(e) => setFloorsInput(e.target.value)}
                      className="w-full rounded-xl border-2 border-stone-200 bg-white px-2.5 py-1.5 text-sm font-black text-stone-900 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="1">1 tầng</option>
                      <option value="2">2 tầng (+ Cầu thang)</option>
                    </select>
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void callAdmin({
                        action: "set_resources",
                        coins: Math.max(0, Number(coinsInput) || 0),
                        gems: Math.max(0, Number(gemsInput) || 0),
                        level: Math.max(1, Number(levelInput) || 1),
                        popularity: Math.max(0, Math.min(100, Number(popInput) || 0)),
                        gridSize: Number(gridInput) as 8 | 10 | 12 | 14 | 16,
                        floors: Number(floorsInput) as 1 | 2,
                      })
                    }
                    className="cursor-pointer rounded-xl bg-amber-600 px-4 py-2 text-xs font-black text-white shadow hover:bg-amber-700 disabled:opacity-50"
                  >
                    💾 Lưu thông số quán
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CHINH GOI NAP & DUYET DON (CHI HIEN VOI ADMIN) */}
          {tab === "orders" && isAdmin && (
            <div className="space-y-4">
              <div className="space-y-2.5 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-stone-800">Bảng giá nạp tiền đổi Kim Cương</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={addPack}
                      className="cursor-pointer rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-black text-stone-700 hover:bg-stone-100"
                    >
                      + Thêm gói
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void callAdmin({ action: "save_packs", packs: adminPacks })}
                      className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-1 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      💾 Lưu bảng giá
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {adminPacks.map((p, idx) => (
                    <div
                      key={p.id}
                      className="grid grid-cols-2 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 p-2 text-xs sm:grid-cols-[1.3fr_1fr_0.8fr_0.8fr_0.9fr_auto]"
                    >
                      <input
                        value={p.name}
                        onChange={(e) => updatePackField(idx, { name: e.target.value })}
                        placeholder="Tên gói"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold"
                      />
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={p.amount}
                        onChange={(e) => updatePackField(idx, { amount: Math.max(1000, Number(e.target.value) || 0) })}
                        placeholder="VND"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold"
                      />
                      <input
                        type="number"
                        min={1}
                        value={p.gems}
                        onChange={(e) => updatePackField(idx, { gems: Math.max(1, Number(e.target.value) || 1) })}
                        placeholder="Gems"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold text-sky-700"
                      />
                      <input
                        type="number"
                        min={0}
                        value={p.bonus}
                        onChange={(e) => updatePackField(idx, { bonus: Math.max(0, Number(e.target.value) || 0) })}
                        placeholder="Tặng"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold text-emerald-700"
                      />
                      <input
                        value={p.badge ?? ""}
                        onChange={(e) => updatePackField(idx, { badge: e.target.value })}
                        placeholder="Nhãn"
                        className="rounded-lg border border-stone-300 bg-white px-2 py-1"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold">
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={(e) => updatePackField(idx, { enabled: e.target.checked })}
                          />
                          Hiện
                        </label>
                        <button
                          type="button"
                          onClick={() => removePack(idx)}
                          className="cursor-pointer rounded-lg px-1.5 py-0.5 text-rose-600 hover:bg-rose-50"
                          title="Xóa gói"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                  <p className="text-[11px] text-stone-500">
                    Thứ tự cột: <strong>Tên gói</strong> · <strong>Giá (VND)</strong> · <strong>Gems gốc</strong> ·{" "}
                    <strong>Gems tặng</strong> · <strong>Nhãn nổi bật</strong>.
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-stone-800">Đơn nạp Kim Cương ({adminOrders.length})</h3>
                  <button
                    type="button"
                    onClick={() => void loadAdminData()}
                    className="cursor-pointer rounded-lg border border-stone-300 px-2 py-0.5 text-[11px] font-bold text-stone-600 hover:bg-stone-50"
                  >
                    ↻ Làm mới
                  </button>
                </div>
                {adminOrders.length === 0 ? (
                  <p className="text-xs text-stone-500">Chưa có đơn nạp nào.</p>
                ) : (
                  <div className="space-y-1.5">
                    {adminOrders.map((o) => (
                      <div
                        key={o.code}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-black text-stone-900">
                            <span className="font-mono">{o.code}</span> · {o.userName}{" "}
                            <span className="font-normal text-stone-500">({o.userEmail})</span>
                          </div>
                          <div className="text-[11px] font-semibold text-stone-600">
                            {o.packName} · {formatVnd(o.amount)} →{" "}
                            <span className="font-black text-sky-700">+{fmt(o.gems)} 💎</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {o.status === "PENDING" ? (
                            <>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void callAdmin({ action: "approve_order", code: o.code })}
                                className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                ✓ Duyệt
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void callAdmin({ action: "cancel_order", code: o.code })}
                                className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                              >
                                Hủy
                              </button>
                            </>
                          ) : (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                                o.status === "PAID"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {o.status === "PAID" ? "✓ Đã cộng" : "Đã hủy"}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
