"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MAX_LEVEL, rankTitleOf } from "../data/levels";
import type { GameStateDTO } from "../data/types";
import { fmt, type LiveRes } from "./api";

type GemPackKind = "gems" | "weekly_bundle" | "vip_week" | "vip_month";

interface GemPack {
  id: string;
  name: string;
  kind: GemPackKind;
  amount: number;
  gems: number;
  bonus: number;
  coinsBonus?: number;
  rareIngQty?: number;
  vipDays?: number;
  dailyGems?: number;
  weeklyLimit?: number;
  badge?: string;
  description?: string;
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
  packKind?: GemPackKind;
  amount: number;
  gems: number;
  coinsBonus?: number;
  rareIngQty?: number;
  vipDays?: number;
  isFirstTopUp?: boolean;
  status: "PENDING" | "PAID" | "CANCELLED";
  createdAt: string;
}

interface WeeklyProgress {
  boughtPackIds: string[];
  spentVnd: number;
  claimedMilestones: number[];
}

interface UserGamePerks {
  firstTopUpDone: boolean;
  vipPoints: number;
  vipUntil: string | null;
  vipPlan: "week" | "month" | null;
  vipClaimedDate: string | null;
  weekly: Record<string, WeeklyProgress>;
}

interface WeeklyTheme {
  id: string;
  title: string;
  subtitle: string;
  extraGemsPct: number;
  extraCoinsBonus: number;
  extraRareIngQty: number;
}

interface WeeklyMilestone {
  targetVnd: number;
  label: string;
  gems: number;
  coins: number;
  rareIngQty: number;
}

interface VipTierDef {
  tier: number;
  minPoints: number;
  dailyBonusGems: number;
  dailyBonusCoins: number;
  perkLabel: string;
}

interface BankInfo {
  bin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
}

export type TopUpTab = "weekly" | "vip" | "topup" | "admin" | "orders";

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

function formatCountdown(targetMs: number, nowMs: number) {
  const left = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const d = Math.floor(left / 86400);
  const h = Math.floor((left % 86400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  return d > 0 ? `${d} ngày ${h}g ${m}p` : `${h}g ${m}p`;
}

async function fetchFresh(url: string, fallbackError: string) {
  const res = await fetch(url, { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || fallbackError);
  return data;
}

export function GemTopUpModal({ game, isAdmin, initialTab, onClose, onLive }: GemTopUpModalProps) {
  const [tab, setTab] = useState<TopUpTab>(() => {
    if (!isAdmin && (initialTab === "admin" || initialTab === "orders")) return "weekly";
    return initialTab === "topup" ? "weekly" : initialTab;
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [packs, setPacks] = useState<GemPack[]>([]);
  const [myOrders, setMyOrders] = useState<GemOrder[]>([]);
  const [bank, setBank] = useState<BankInfo | null>(null);
  const [zaloUrl, setZaloUrl] = useState<string | null>(null);
  const [perks, setPerks] = useState<UserGamePerks | null>(null);
  const [weeklyTheme, setWeeklyTheme] = useState<WeeklyTheme | null>(null);
  const [milestones, setMilestones] = useState<WeeklyMilestone[]>([]);
  const [vipTiers, setVipTiers] = useState<VipTierDef[]>([]);
  const [weekKey, setWeekKey] = useState("");
  const [todayKey, setTodayKey] = useState("");
  const [weekEndsAt, setWeekEndsAt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [activeOrder, setActiveOrder] = useState<{
    order: GemOrder;
    qrDataUrl: string | null;
    bank: BankInfo | null;
  } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const r = game.restaurant;
  const [coinsInput, setCoinsInput] = useState(String(r.coins));
  const [gemsInput, setGemsInput] = useState(String(r.gems ?? 0));
  const [levelInput, setLevelInput] = useState(String(r.level));
  const [popInput, setPopInput] = useState(String(r.popularity));
  const [gridInput, setGridInput] = useState(String(r.gridSize));
  const [floorsInput, setFloorsInput] = useState(String(r.floors));

  const [adminPacks, setAdminPacks] = useState<GemPack[]>([]);
  const [adminOrders, setAdminOrders] = useState<GemOrder[]>([]);

  // Chỉ số của quán thay đổi thì nạp lại các ô nhập của Admin
  const statsKey = [r.coins, r.gems, r.level, r.popularity, r.gridSize, r.floors].join("|");
  const [prevStatsKey, setPrevStatsKey] = useState(statsKey);
  if (prevStatsKey !== statsKey) {
    setPrevStatsKey(statsKey);
    setCoinsInput(String(r.coins));
    setGemsInput(String(r.gems ?? 0));
    setLevelInput(String(r.level));
    setPopInput(String(r.popularity));
    setGridInput(String(r.gridSize));
    setFloorsInput(String(r.floors));
  }

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const loadTopUpData = useCallback(
    () =>
      fetchFresh("/api/nha-hang/nap-gems", "Không tải được dữ liệu nạp")
        .then((data) => {
          setPacks(data.packs ?? []);
          setMyOrders(data.orders ?? []);
          setBank(data.bank ?? null);
          setZaloUrl(data.zaloUrl ?? null);
          setPerks(data.perks ?? null);
          setWeeklyTheme(data.weeklyTheme ?? null);
          setMilestones(data.milestones ?? []);
          setVipTiers(data.vipTiers ?? []);
          setWeekKey(data.weekKey ?? "");
          setTodayKey(data.todayKey ?? "");
          setWeekEndsAt(data.weekEndsAt ?? 0);
        })
        .catch((e) => setErr(e instanceof Error ? e.message : "Lỗi tải cổng nạp")),
    [],
  );

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    await fetchFresh("/api/nha-hang/admin", "Không tải được dữ liệu Admin")
      .then((data) => {
        setAdminPacks(data.packs ?? []);
        setAdminOrders(data.orders ?? []);
        if (data.perks) setPerks(data.perks);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Lỗi tải bảng quản trị"));
  }, [isAdmin]);

  useEffect(() => {
    void loadTopUpData();
    if (isAdmin) void loadAdminData();
  }, [isAdmin, loadTopUpData, loadAdminData]);

  // Tu dong kiem tra don dang cho thanh toan moi 3 giay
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
          if (data.perks) setPerks(data.perks);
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

  const weeklyProgress: WeeklyProgress = useMemo(() => {
    if (!perks || !weekKey) return { boughtPackIds: [], spentVnd: 0, claimedMilestones: [] };
    return perks.weekly[weekKey] ?? { boughtPackIds: [], spentVnd: 0, claimedMilestones: [] };
  }, [perks, weekKey]);

  const vipUntil = perks?.vipUntil;
  const vipActiveDays = useMemo(() => {
    if (!vipUntil) return 0;
    const diff = new Date(vipUntil).getTime() - nowMs;
    return diff > 0 ? Math.ceil(diff / 86_400_000) : 0;
  }, [vipUntil, nowMs]);

  const vipClaimedToday = Boolean(perks?.vipClaimedDate && todayKey && perks.vipClaimedDate === todayKey);

  const { curVipTier, nextVipTier } = useMemo(() => {
    const pts = perks?.vipPoints ?? 0;
    let cur = vipTiers[0] ?? { tier: 0, minPoints: 0, dailyBonusGems: 0, dailyBonusCoins: 0, perkLabel: "" };
    let next: VipTierDef | null = null;
    for (let i = 0; i < vipTiers.length; i++) {
      if (pts >= vipTiers[i].minPoints) {
        cur = vipTiers[i];
        next = vipTiers[i + 1] ?? null;
      }
    }
    return { curVipTier: cur, nextVipTier: next };
  }, [perks?.vipPoints, vipTiers]);

  const weeklyPacks = useMemo(() => packs.filter((p) => p.kind === "weekly_bundle"), [packs]);
  const vipPacks = useMemo(() => packs.filter((p) => p.kind === "vip_week" || p.kind === "vip_month"), [packs]);
  const standardPacks = useMemo(() => packs.filter((p) => p.kind === "gems"), [packs]);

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
        body: JSON.stringify({ action: "create_order", packId }),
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

  const callUserAction = async (payload: Record<string, unknown>) => {
    setLoading(true);
    setErr(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/nha-hang/nap-gems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Thao tác thất bại");
      if (data.perks) setPerks(data.perks);
      if (data.live) onLive(data.live, data.message);
      if (data.message) setOkMsg(data.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi kết nối");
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
      if (data.perks) setPerks(data.perks);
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
        kind: "gems",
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
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[3px] border-amber-900/75 bg-[#fffbeb] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-amber-200 bg-gradient-to-r from-sky-50 via-amber-50 to-orange-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">💎</span>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base font-black text-amber-950">Ưu Đãi Tuần · Gói VIP · Nạp Gems</h2>
                {curVipTier.tier > 0 && (
                  <span className="rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2 py-0.5 text-[10px] font-black text-white shadow-xs">
                    👑 VIP {curVipTier.tier}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-stone-600">
                <span className="text-sky-700">{fmt(r.gems ?? 0)} 💎</span> ·{" "}
                <span className="text-amber-700">{fmt(r.coins)} vàng</span> · Cấp {r.level}/{MAX_LEVEL} (
                {rankTitleOf(r.level)})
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
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-amber-200 bg-amber-50/70 px-4 py-2">
          <button
            type="button"
            onClick={() => {
              setTab("weekly");
              setErr(null);
            }}
            className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
              tab === "weekly" ? "bg-rose-600 text-white shadow-sm" : "bg-white text-stone-700 hover:bg-rose-50"
            }`}
          >
            🎁 Ưu đãi tuần
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("vip");
              setErr(null);
            }}
            className={`relative shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
              tab === "vip" ? "bg-amber-500 text-white shadow-sm" : "bg-white text-stone-700 hover:bg-amber-100"
            }`}
          >
            👑 Gói VIP
            {vipActiveDays > 0 && !vipClaimedToday && (
              <span className="ml-1 inline-block size-2 rounded-full bg-emerald-400 ring-2 ring-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("topup");
              setErr(null);
            }}
            className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
              tab === "topup" ? "bg-sky-600 text-white shadow-sm" : "bg-white text-stone-700 hover:bg-sky-50"
            }`}
          >
            💎 Nạp Gems {!perks?.firstTopUpDone ? "(x2)" : ""}
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab("admin");
                  setErr(null);
                }}
                className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
                  tab === "admin" ? "bg-stone-800 text-amber-300 shadow-sm" : "bg-white text-stone-700 hover:bg-stone-100"
                }`}
              >
                🛠️ Admin Test
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("orders");
                  setErr(null);
                  void loadAdminData();
                }}
                className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-black transition ${
                  tab === "orders" ? "bg-emerald-600 text-white shadow-sm" : "bg-white text-stone-700 hover:bg-emerald-50"
                }`}
              >
                ⚙️ Gói & Đơn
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
          {/* Khung QR thanh toan dung chung khi nguoi choi chon bat ky goi nao */}
          {activeOrder && (tab === "weekly" || tab === "vip" || tab === "topup") && (
            <div className="space-y-3 rounded-2xl border-2 border-sky-300 bg-white p-3.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-stone-900">
                    Đơn {activeOrder.order.code} — {activeOrder.order.packName}
                  </p>
                  <p className="text-xs font-bold text-sky-700">
                    Nhận: +{fmt(activeOrder.order.gems)} 💎
                    {(activeOrder.order.coinsBonus ?? 0) > 0 ? ` · +${fmt(activeOrder.order.coinsBonus!)} vàng` : ""}
                    {(activeOrder.order.rareIngQty ?? 0) > 0 ? ` · +${activeOrder.order.rareIngQty} NL hiếm` : ""}
                    {(activeOrder.order.vipDays ?? 0) > 0 ? ` · +${activeOrder.order.vipDays} ngày VIP` : ""}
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
                    ? "✓ Đã cộng quà"
                    : activeOrder.order.status === "CANCELLED"
                      ? "Đã hủy"
                      : "⏳ Đang chờ chuyển khoản..."}
                </span>
              </div>

              {activeOrder.order.status === "PENDING" && (
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 p-3">
                    {activeOrder.qrDataUrl ? (
                      <>
                        <img
                          src={activeOrder.qrDataUrl}
                          alt="Mã VietQR nạp Kim Cương"
                          className="size-[176px] rounded-xl bg-white p-1.5 shadow-xs"
                        />
                        <span className="mt-1.5 text-[10px] font-bold text-stone-500">Quét bằng mọi app ngân hàng</span>
                      </>
                    ) : (
                      <p className="text-center text-xs font-bold text-amber-800">
                        Chưa cấu hình tài khoản ngân hàng ở <code>/admin/settings</code>.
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
                      Hệ thống tự động kiểm tra và cộng quà sau vài giây kể từ khi chuyển khoản đúng mã{" "}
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
                  ← Đóng khung QR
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
                    ✓ Admin duyệt test ngay
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 1: UU DAI TUAN */}
          {tab === "weekly" && (
            <div className="space-y-4">
              {weeklyTheme && (
                <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 p-3.5 text-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide">
                        Sự kiện nạp tuần này
                      </span>
                      <h3 className="mt-1 text-base font-black">{weeklyTheme.title}</h3>
                      <p className="text-xs font-semibold text-amber-50">{weeklyTheme.subtitle}</p>
                    </div>
                    {weekEndsAt > 0 && (
                      <div className="rounded-xl bg-black/25 px-3 py-1.5 text-right text-[11px] font-bold">
                        <div className="text-amber-200">Reset Thứ 2 sau</div>
                        <div className="text-sm font-black">{formatCountdown(weekEndsAt, nowMs)}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Goi uu dai tuan */}
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wide text-amber-900">
                  Gói Siêu Hời Theo Tuần (giới hạn lượt)
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {weeklyPacks.map((p) => {
                    const bought = weeklyProgress.boughtPackIds.filter((id) => id === p.id).length;
                    const limit = p.weeklyLimit ?? 1;
                    const soldOut = bought >= limit;
                    const totalGems =
                      p.gems +
                      (p.bonus || 0) +
                      (weeklyTheme?.extraGemsPct ? Math.round((p.gems * weeklyTheme.extraGemsPct) / 100) : 0);
                    return (
                      <div
                        key={p.id}
                        className="relative flex flex-col justify-between rounded-2xl border-2 border-amber-300 bg-white p-3.5 shadow-xs"
                      >
                        {p.badge && (
                          <span className="absolute -top-2 right-3 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white shadow">
                            {p.badge}
                          </span>
                        )}
                        <div>
                          <div className="text-sm font-black text-amber-950">{p.name}</div>
                          <p className="mt-0.5 text-[11px] font-semibold text-stone-600">
                            {p.description || "Gói ưu đãi đặc biệt trong tuần"}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-black">
                            <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-sky-700">💎 {fmt(totalGems)}</span>
                            {(p.coinsBonus || 0) > 0 && (
                              <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-amber-800">
                                🪙 +{fmt(p.coinsBonus!)}
                              </span>
                            )}
                            {(p.rareIngQty || 0) > 0 && (
                              <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">
                                🥩 +{p.rareIngQty} NL hiếm
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-stone-500">
                            Đã mua: {bought}/{limit} tuần này
                          </span>
                          <button
                            type="button"
                            disabled={loading || soldOut}
                            onClick={() => void createOrder(p.id)}
                            className="cursor-pointer rounded-xl bg-gradient-to-b from-rose-500 to-rose-600 px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {soldOut ? "✓ Đã mua tuần này" : formatVnd(p.amount)}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Moc tich luy nap tuan */}
              <div className="space-y-2.5 rounded-2xl border-2 border-amber-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h3 className="text-sm font-black text-stone-900">Mốc Tích Lũy Nạp Tuần</h3>
                  <span className="text-xs font-black text-rose-700">
                    Tuần này đã nạp: {formatVnd(weeklyProgress.spentVnd)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {milestones.map((m) => {
                    const reached = weeklyProgress.spentVnd >= m.targetVnd;
                    const claimed = weeklyProgress.claimedMilestones.includes(m.targetVnd);
                    return (
                      <div
                        key={m.targetVnd}
                        className={`flex flex-col justify-between rounded-xl border-2 p-2.5 text-center ${
                          claimed
                            ? "border-emerald-200 bg-emerald-50/70"
                            : reached
                              ? "border-amber-400 bg-amber-50"
                              : "border-stone-200 bg-stone-50"
                        }`}
                      >
                        <div>
                          <div className="text-[11px] font-black text-stone-500">Mốc {m.label}</div>
                          <div className="mt-1 text-sm font-black text-sky-700">+{fmt(m.gems)} 💎</div>
                          <div className="text-[10px] font-bold text-amber-800">+{fmt(m.coins)} vàng</div>
                          {m.rareIngQty > 0 && (
                            <div className="text-[10px] font-bold text-emerald-700">+{m.rareIngQty} NL hiếm</div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={loading || !reached || claimed}
                          onClick={() =>
                            void callUserAction({ action: "claim_weekly_milestone", targetVnd: m.targetVnd })
                          }
                          className={`mt-2 w-full cursor-pointer rounded-lg py-1 text-[11px] font-black transition ${
                            claimed
                              ? "bg-emerald-200 text-emerald-900"
                              : reached
                                ? "bg-amber-500 text-white shadow-xs hover:bg-amber-600"
                                : "bg-stone-200 text-stone-500"
                          } disabled:cursor-not-allowed`}
                        >
                          {claimed ? "✓ Đã nhận" : reached ? "Nhận ngay" : formatVnd(m.targetVnd)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GOI VIP & DAC QUYEN */}
          {tab === "vip" && (
            <div className="space-y-4">
              {/* The trang thai VIP hien tai & Nut nhan qua hang ngay */}
              <div className="rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">👑</span>
                      <h3 className="text-sm font-black text-amber-950">
                        Cấp VIP {curVipTier.tier} ({fmt(perks?.vipPoints ?? 0)} điểm VIP)
                      </h3>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-stone-700">
                      {vipActiveDays > 0
                        ? `Thẻ VIP ${perks?.vipPlan === "month" ? "Tháng" : "Tuần"} đang hoạt động — còn ${vipActiveDays} ngày.`
                        : "Chưa kích hoạt Thẻ VIP Tuần/Tháng. Mọi giao dịch nạp đều cộng Điểm VIP vĩnh viễn (1.000đ = 1 điểm)."}
                    </p>
                    {nextVipTier && (
                      <p className="mt-1 text-[11px] font-bold text-amber-800">
                        Cần thêm {fmt(Math.max(0, nextVipTier.minPoints - (perks?.vipPoints ?? 0)))} điểm để lên VIP{" "}
                        {nextVipTier.tier} ({nextVipTier.perkLabel})
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={loading || vipActiveDays <= 0 || vipClaimedToday}
                    onClick={() => void callUserAction({ action: "claim_vip_daily" })}
                    className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-black shadow-sm transition ${
                      vipActiveDays > 0 && !vipClaimedToday
                        ? "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white hover:brightness-105"
                        : "bg-stone-200 text-stone-500"
                    } disabled:cursor-not-allowed`}
                  >
                    {vipActiveDays <= 0
                      ? "Cần kích hoạt Thẻ VIP"
                      : vipClaimedToday
                        ? "✓ Đã nhận quà VIP hôm nay"
                        : `🎁 Nhận quà VIP hôm nay (+${(perks?.vipPlan === "month" ? 35 : 25) + curVipTier.dailyBonusGems} 💎)`}
                  </button>
                </div>

                {/* Thanh tien do VIP */}
                {nextVipTier && (
                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-amber-200/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            4,
                            Math.round(
                              (((perks?.vipPoints ?? 0) - curVipTier.minPoints) /
                                Math.max(1, nextVipTier.minPoints - curVipTier.minPoints)) *
                                100,
                            ),
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* 2 The VIP Tuan / Thang */}
              <div className="grid gap-3 sm:grid-cols-2">
                {vipPacks.map((p) => {
                  const isMonth = p.kind === "vip_month";
                  return (
                    <div
                      key={p.id}
                      className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 shadow-sm ${
                        isMonth
                          ? "border-amber-500 bg-gradient-to-b from-amber-50 to-white"
                          : "border-sky-300 bg-gradient-to-b from-sky-50 to-white"
                      }`}
                    >
                      {p.badge && (
                        <span
                          className={`absolute -top-2.5 right-3 rounded-full px-2.5 py-0.5 text-[10px] font-black text-white shadow ${
                            isMonth ? "bg-amber-600" : "bg-sky-600"
                          }`}
                        >
                          {p.badge}
                        </span>
                      )}
                      <div>
                        <div className="flex items-center gap-1.5 text-base font-black text-stone-900">
                          <span>{isMonth ? "👑" : "⭐"}</span>
                          <span>{p.name}</span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-stone-600">{p.description}</p>
                        <ul className="mt-2.5 space-y-1 text-xs font-bold text-stone-700">
                          <li>• Nhận ngay: {fmt(p.gems)} 💎 {(p.coinsBonus ?? 0) > 0 ? `+ ${fmt(p.coinsBonus!)} vàng` : ""}</li>
                          <li>• Quà điểm danh VIP: +{fmt(p.dailyGems ?? (isMonth ? 35 : 25))} 💎 / ngày × {p.vipDays ?? (isMonth ? 30 : 7)} ngày</li>
                          <li>• Cộng thêm thưởng theo Cấp VIP hiện tại (+{curVipTier.dailyBonusGems} 💎/ngày)</li>
                          <li>• Mua nhiều lần sẽ tự cộng dồn ngày sử dụng</li>
                        </ul>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void createOrder(p.id)}
                        className={`mt-4 w-full cursor-pointer rounded-xl py-2 text-xs font-black text-white shadow hover:brightness-105 disabled:opacity-50 ${
                          isMonth
                            ? "bg-gradient-to-b from-amber-500 to-orange-600"
                            : "bg-gradient-to-b from-sky-500 to-sky-600"
                        }`}
                      >
                        Kích hoạt / Gia hạn — {formatVnd(p.amount)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: NAP KIM CUONG THUONG */}
          {tab === "topup" && (
            <div className="space-y-4">
              {!perks?.firstTopUpDone && (
                <div className="rounded-2xl border-2 border-sky-300 bg-gradient-to-r from-sky-500 to-indigo-600 px-3.5 py-2.5 text-white shadow-xs">
                  <div className="text-sm font-black">🎉 Ưu đãi Nạp Lần Đầu: x2 Kim Cương gốc!</div>
                  <div className="text-[11px] font-semibold text-sky-100">
                    Áp dụng tự động cho giao dịch nạp gói Kim Cương đầu tiên của bạn.
                  </div>
                </div>
              )}

              {!bank && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                  Cổng ngân hàng chưa cấu hình ở <strong>/admin/settings</strong>. Bạn vẫn có thể tạo đơn để Admin duyệt thủ công.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {standardPacks.map((p) => {
                  const isFirst = !perks?.firstTopUpDone;
                  const themeExtra = weeklyTheme?.extraGemsPct
                    ? Math.round((p.gems * weeklyTheme.extraGemsPct) / 100)
                    : 0;
                  const total = p.gems + (p.bonus || 0) + (isFirst ? p.gems : 0) + themeExtra;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={loading}
                      onClick={() => void createOrder(p.id)}
                      className="relative flex cursor-pointer flex-col items-center rounded-2xl border-2 border-amber-200 bg-white p-3 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md active:translate-y-0 disabled:opacity-60"
                    >
                      {isFirst ? (
                        <span className="absolute -top-2 right-2 rounded-full bg-gradient-to-r from-sky-500 to-indigo-600 px-2 py-0.5 text-[10px] font-black text-white shadow">
                          x2 Lần đầu
                        </span>
                      ) : (
                        p.badge && (
                          <span className="absolute -top-2 right-2 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 px-2 py-0.5 text-[10px] font-black text-white shadow">
                            {p.badge}
                          </span>
                        )
                      )}
                      <div className="text-2xl">💎</div>
                      <div className="mt-1 text-base font-black text-sky-700">{fmt(total)} 💎</div>
                      <div className="text-[10px] font-bold text-emerald-700">
                        {isFirst
                          ? `${fmt(p.gems)} × 2${p.bonus + themeExtra > 0 ? ` + ${fmt(p.bonus + themeExtra)}` : ""}`
                          : p.bonus + themeExtra > 0
                            ? `${fmt(p.gems)} + tặng ${fmt(p.bonus + themeExtra)}`
                            : p.name}
                      </div>
                      <div className="mt-2 w-full rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 py-1.5 text-xs font-black text-white shadow-xs">
                        {formatVnd(p.amount)}
                      </div>
                    </button>
                  );
                })}
              </div>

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
                          <span className="font-mono font-black text-stone-800">{o.code}</span> ·{" "}
                          <span className="font-semibold text-stone-700">{o.packName}</span> ·{" "}
                          <span className="font-bold text-sky-700">+{fmt(o.gems)} 💎</span>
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
            </div>
          )}

          {/* TAB 4: ADMIN TEST (CHI HIEN VOI ADMIN) */}
          {tab === "admin" && isAdmin && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-amber-950">Chế độ Full Tài Nguyên Test (Admin)</h3>
                    <p className="text-[11px] font-semibold text-stone-600">
                      Bật ngay Cấp 150, 999.999 vàng, 9.999 💎, VIP 10 + Thẻ Tháng, 99×52 nguyên liệu, sàn 16×16 và Tầng 2.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "preset_full" })}
                    className="cursor-pointer rounded-xl border-b-2 border-rose-800 bg-gradient-to-b from-rose-500 to-rose-600 px-3.5 py-2 text-xs font-black text-white shadow hover:brightness-105 disabled:opacity-50"
                  >
                    ⚡ Bật Full Tài Nguyên (Cấp 150)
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
                    🥬 Full 99×52 NL
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "finish_cooking" })}
                    className="cursor-pointer rounded-xl border border-orange-400 bg-white px-3 py-1.5 text-xs font-black text-orange-800 hover:bg-orange-50 disabled:opacity-50"
                  >
                    🍳 Chín ngay bếp
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "refill_staff" })}
                    className="cursor-pointer rounded-xl border border-violet-400 bg-white px-3 py-1.5 text-xs font-black text-violet-800 hover:bg-violet-50 disabled:opacity-50"
                  >
                    🔋 Full thể lực NV
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "grant_vip", plan: "month", days: 30 })}
                    className="cursor-pointer rounded-xl border border-amber-500 bg-white px-3 py-1.5 text-xs font-black text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    👑 Bật VIP Tháng (+30 ngày)
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "reset_vip_daily" })}
                    className="cursor-pointer rounded-xl border border-teal-400 bg-white px-3 py-1.5 text-xs font-black text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                  >
                    🔄 Reset quà VIP ngày
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "add_weekly_spend", amount: 100_000 })}
                    className="cursor-pointer rounded-xl border border-rose-400 bg-white px-3 py-1.5 text-xs font-black text-rose-800 hover:bg-rose-50 disabled:opacity-50"
                  >
                    🎁 +100K Tích lũy tuần & VIP
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void callAdmin({ action: "reset_weekly_offers" })}
                    className="cursor-pointer rounded-xl border border-stone-400 bg-white px-3 py-1.5 text-xs font-black text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                  >
                    ♻️ Reset ưu đãi tuần & x2
                  </button>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <h3 className="text-sm font-black text-stone-800">Chỉnh thông số quán chính xác (Cấp 1–{MAX_LEVEL})</h3>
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
                    <span>Cấp độ (1–{MAX_LEVEL})</span>
                    <input
                      type="number"
                      min={1}
                      max={MAX_LEVEL}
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
                        level: Math.max(1, Math.min(MAX_LEVEL, Number(levelInput) || 1)),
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

          {/* TAB 5: QUAN LY GOI NAP & DUYET DON (CHI ADMIN) */}
          {tab === "orders" && isAdmin && (
            <div className="space-y-4">
              <div className="space-y-2.5 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-stone-800">Bảng giá gói nạp · Ưu đãi tuần · Thẻ VIP</h3>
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
                    <div key={p.id} className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-[1.3fr_1fr_0.9fr_0.7fr_0.7fr_auto]">
                        <input
                          value={p.name}
                          onChange={(e) => updatePackField(idx, { name: e.target.value })}
                          placeholder="Tên gói"
                          className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold"
                        />
                        <select
                          value={p.kind}
                          onChange={(e) => updatePackField(idx, { kind: e.target.value as GemPackKind })}
                          className="rounded-lg border border-stone-300 bg-white px-2 py-1 font-bold"
                        >
                          <option value="gems">Gói Gems</option>
                          <option value="weekly_bundle">Ưu đãi tuần</option>
                          <option value="vip_week">VIP Tuần</option>
                          <option value="vip_month">VIP Tháng</option>
                        </select>
                        <input
                          type="number"
                          min={1000}
                          step={1000}
                          value={p.amount}
                          onChange={(e) => updatePackField(idx, { amount: Math.max(1000, Number(e.target.value) || 0) })}
                          placeholder="Giá VND"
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

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        <input
                          type="number"
                          min={0}
                          value={p.coinsBonus ?? 0}
                          onChange={(e) => updatePackField(idx, { coinsBonus: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="Vàng tặng"
                          title="Vàng tặng kèm"
                          className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px]"
                        />
                        <input
                          type="number"
                          min={0}
                          value={p.rareIngQty ?? 0}
                          onChange={(e) => updatePackField(idx, { rareIngQty: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="NL hiếm"
                          title="Số nguyên liệu hiếm tặng kèm"
                          className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px]"
                        />
                        <input
                          type="number"
                          min={0}
                          value={p.vipDays ?? 0}
                          onChange={(e) => updatePackField(idx, { vipDays: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="Ngày VIP"
                          title="Số ngày hiệu lực VIP"
                          className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px]"
                        />
                        <input
                          value={p.badge ?? ""}
                          onChange={(e) => updatePackField(idx, { badge: e.target.value })}
                          placeholder="Nhãn nổi bật"
                          className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                  <p className="text-[11px] text-stone-500">
                    Hàng trên: <strong>Tên · Loại · VND · Gems · Tặng</strong>. Hàng dưới: <strong>Vàng tặng · NL hiếm · Ngày VIP · Nhãn</strong>.
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border-2 border-stone-200 bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-stone-800">Đơn nạp gần đây ({adminOrders.length})</h3>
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
