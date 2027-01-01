"use client";

import { Icon } from "@/components/MenuIcon";
import { farmArt } from "@/game/art/farm-svg";
import { FARM_SPRITE_ASSETS } from "@/game/data/farm";
import { POND_SPRITE_ASSETS } from "@/game/data/pond";

/** Tab Nông trại: ảnh của /farm và /pond (cá, cảnh ao) */
const FARM_TAB_ASSETS: readonly { id: string; name: string; group: string; description: string }[] = [
  ...FARM_SPRITE_ASSETS,
  ...POND_SPRITE_ASSETS.map((a) => ({ ...a, group: a.group === "fish" ? "fish" : "pond" })),
];
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { EXTERIOR_LIST, EXTERIOR_SLOT_LABEL, EXTERIOR_SLOTS, FLOOR_TILE_LIST, isBaseExteriorId, isBaseFloorTileId } from "@/game/data/exterior";
import { FURNITURE_LIST, isBaseFurnitureId, WORLD_COLLECTIONS } from "@/game/data/furniture";
import type { ExteriorSlot, FloorTilePattern, FurnitureDef, FurnitureKind, FurnitureStyle, QualityTier, StaffRole } from "@/game/data/types";
import { SPRITE_ASSET_VERSION, SPRITE_FURNITURE_BACK_IDS, SPRITE_FURNITURE_IDS } from "@/game/engine/textures";
import {
  BUILT_IN_CHAR_ASSETS,
  MASTER_CHIBI_STYLE,
  MASTER_ISO_REF_PROMPT,
  buildBuiltInCharPrompt,
  buildCustomOutfitPartPrompt,
  buildExteriorPrompt,
  buildFloorTilePrompt,
  buildFurniturePrompt,
  customOutfitPartKey,
  furnitureFunctionLabel,
  furnitureNeedsBackView,
  type CustomGameCatalog,
  type CustomOutfitDef,
  type FurnitureSpriteOverrides,
  type FurnitureSpriteSide,
  type PromptResearchConcept,
  type PromptResearchInput,
} from "@/lib/game-sprites-shared";

const BASE_FURNITURE = FURNITURE_LIST.filter((f) => f.kind !== "door" && isBaseFurnitureId(f.id));
const BASE_EXTERIOR = EXTERIOR_LIST.filter((e) => isBaseExteriorId(e.id));
const BASE_TILES = FLOOR_TILE_LIST.filter((t) => isBaseFloorTileId(t.id));
const PAGE_SIZE = 24;

type MainTab = "furniture" | "exterior" | "character" | "farm";

function slugifyId(text: string, prefix: string): string {
  const s = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 26);
  return s ? `${prefix}${s}` : `${prefix}item_${Date.now().toString(36).slice(-4)}`;
}

function collectionKeyOf(def: FurnitureDef): string {
  return def.collection ?? (def.id.startsWith("vip_") ? "vip" : "base");
}

function resolveSprite(
  itemId: string,
  side: FurnitureSpriteSide,
  overrides: FurnitureSpriteOverrides,
  isCharBuiltIn = false,
): { url: string | null; source: "admin" | "static" | "hidden" | "none" } {
  const ov = overrides[itemId];
  if (side === "front") {
    if (ov?.front) return { url: `/media/${ov.front}`, source: "admin" };
    if (ov?.hideFront) return { url: null, source: "hidden" };
    if (isCharBuiltIn) return { url: `/game/sprites/${itemId}.webp?v=${SPRITE_ASSET_VERSION}`, source: "static" };
    if (SPRITE_FURNITURE_IDS.has(itemId)) return { url: `/game/sprites/${itemId}.webp?v=${SPRITE_ASSET_VERSION}`, source: "static" };
    return { url: null, source: "none" };
  }
  if (ov?.back) return { url: `/media/${ov.back}`, source: "admin" };
  if (ov?.hideBack) return { url: null, source: "hidden" };
  if (SPRITE_FURNITURE_BACK_IDS.has(itemId)) return { url: `/game/sprites/${itemId}_back.webp?v=${SPRITE_ASSET_VERSION}`, source: "static" };
  return { url: null, source: "none" };
}

const STYLE_BY_KIND: Record<Exclude<FurnitureKind, "door">, { style: FurnitureStyle; label: string }[]> = {
  stove: [
    { style: "stove", label: "Bếp thường (2 góc)" },
    { style: "stove_pro", label: "Bếp công nghiệp (2 góc)" },
  ],
  counter: [{ style: "counter", label: "Quầy bày món (2 góc)" }],
  table: [
    { style: "table_square", label: "Bàn vuông" },
    { style: "table_round", label: "Bàn tròn" },
    { style: "table_long", label: "Bàn dài tiệc" },
  ],
  chair: [
    { style: "chair", label: "Ghế gỗ (2 góc)" },
    { style: "chair_cushion", label: "Ghế nệm (2 góc)" },
    { style: "chair_vip", label: "Ghế VIP tay vịn (2 góc)" },
    { style: "sofa_booth", label: "Sofa booth (2 góc)" },
  ],
  trash: [{ style: "trash", label: "Thùng rác / Bồn rửa (2 góc)" }],
  rest: [
    { style: "lounge", label: "Ghế / Giường nghỉ NV (2 góc)" },
    { style: "toilet", label: "Nhà vệ sinh (2 góc)" },
  ],
  stage: [
    { style: "mat", label: "Thảm hoạt náo (trải sàn)" },
    { style: "stage_vip", label: "Sân khấu VIP (2 góc)" },
  ],
  decor: [
    { style: "plant", label: "Chậu cây cảnh" },
    { style: "palm", label: "Cây cọ / dừa cao" },
    { style: "peach_tree", label: "Cây hoa đào / anh đào" },
    { style: "lamp", label: "Đèn đứng" },
    { style: "lantern", label: "Đèn lồng trụ" },
    { style: "painting", label: "Tranh / Biển treo tường" },
    { style: "window", label: "Cửa sổ treo tường" },
    { style: "jukebox", label: "Máy hát đĩa than (2 góc)" },
    { style: "aquarium", label: "Bể cá cảnh" },
    { style: "bookshelf", label: "Tủ sách / Tủ rượu (2 góc)" },
    { style: "fireplace", label: "Lò sưởi (2 góc)" },
    { style: "fridge", label: "Tủ lạnh nước (2 góc)" },
    { style: "stair", label: "Cầu thang tầng 2 (2 góc)" },
    { style: "divider", label: "Bình phong ngăn phòng" },
    { style: "fence", label: "Hàng rào thấp" },
    { style: "pillar", label: "Cột trụ trang trí" },
    { style: "hedge", label: "Hàng rào cây xanh" },
    { style: "fountain", label: "Đài phun nước / Hồ Koi" },
    { style: "trophy", label: "Cúp / Tượng biểu tượng" },
  ],
};

export function FurnitureSpritesClient({
  initialOverrides,
  initialCatalog,
  initialPrompts = {},
}: {
  initialOverrides: FurnitureSpriteOverrides;
  initialCatalog: CustomGameCatalog;
  initialPrompts?: Record<string, string>;
}) {
  const [tab, setTab] = useState<MainTab>("furniture");
  const [overrides, setOverrides] = useState<FurnitureSpriteOverrides>(initialOverrides);
  const [catalog, setCatalog] = useState<CustomGameCatalog>(initialCatalog);
  const [savedPrompts, setSavedPrompts] = useState<Record<string, string>>(initialPrompts);
  const [researchTarget, setResearchTarget] = useState<PromptResearchInput | null>(null);

  const [query, setQuery] = useState("");
  const [colFilter, setColFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [extFilter, setExtFilter] = useState<string>("all");
  const [charFilter, setCharFilter] = useState<string>("all");
  const [farmFilter, setFarmFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const [removeBg, setRemoveBg] = useState(true);
  const [autoOrient, setAutoOrient] = useState(true);
  const [autoSplit, setAutoSplit] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [swapSource, setSwapSource] = useState<{ itemId: string; name: string; side: FurnitureSpriteSide } | null>(null);

  const [modal, setModal] = useState<"furniture" | "exterior" | "floorTile" | "outfit" | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  const copyPrompt = (text: string, label = "Prompt") => {
    navigator.clipboard.writeText(text);
    showToast("ok", `Đã copy ${label} vào clipboard!`);
  };

  async function savePromptForItem(itemId: string, prompt: string | null) {
    try {
      const res = await fetch("/api/admin/prompt-research", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không lưu được prompt");
      setSavedPrompts(data.prompts);
      showToast("ok", prompt ? `Đã lưu prompt mới cho ${itemId}` : `Đã đặt lại prompt mặc định cho ${itemId}`);
    } catch (e) {
      showToast("err", e instanceof Error ? e.message : "Lỗi lưu prompt");
    }
  }

  const allFurniture = useMemo(() => [...catalog.furniture, ...BASE_FURNITURE], [catalog.furniture]);
  const allExterior = useMemo(() => [...catalog.exterior, ...BASE_EXTERIOR], [catalog.exterior]);
  const allTiles = useMemo(() => [...catalog.floorTiles, ...BASE_TILES], [catalog.floorTiles]);

  const stats = useMemo(() => {
    let complete = 0;
    for (const def of allFurniture) {
      const f = resolveSprite(def.id, "front", overrides);
      const b = furnitureNeedsBackView(def) ? resolveSprite(def.id, "back", overrides) : { url: "ok" };
      if (f.url && b.url) complete++;
    }
    return {
      furnTotal: allFurniture.length,
      furnComplete: complete,
      customFurn: catalog.furniture.length,
      extTotal: allExterior.length + allTiles.length,
      customExt: catalog.exterior.length + catalog.floorTiles.length,
      customOutfits: catalog.outfits.length,
    };
  }, [allFurniture, allExterior, allTiles, catalog, overrides]);

  const filteredFurniture = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allFurniture.filter((def) => {
      if (colFilter === "custom" && isBaseFurnitureId(def.id)) return false;
      if (colFilter !== "all" && colFilter !== "custom" && collectionKeyOf(def) !== colFilter) return false;
      if (kindFilter === "wall" && def.mount !== "wall") return false;
      if (kindFilter === "toilet" && def.style !== "toilet") return false;
      if (kindFilter !== "all" && kindFilter !== "wall" && kindFilter !== "toilet" && def.kind !== kindFilter) return false;

      const f = resolveSprite(def.id, "front", overrides);
      const b = furnitureNeedsBackView(def) ? resolveSprite(def.id, "back", overrides) : { url: "ok", source: "none" as const };
      const isComplete = Boolean(f.url && b.url);
      const isAdmin = f.source === "admin" || b.source === "admin";
      if (statusFilter === "missing" && isComplete) return false;
      if (statusFilter === "complete" && !isComplete) return false;
      if (statusFilter === "admin" && !isAdmin) return false;

      if (q) {
        const hay = `${def.id} ${def.name} ${def.description} ${furnitureFunctionLabel(def)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allFurniture, query, colFilter, kindFilter, statusFilter, overrides]);

  const totalPages = Math.max(1, Math.ceil(filteredFurniture.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageFurniture = filteredFurniture.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function uploadFile(itemId: string, side: FurnitureSpriteSide | "pair", file: File) {
    const k = `${itemId}:${side}`;
    setBusyKey(k);
    try {
      const fd = new FormData();
      fd.set("itemId", itemId);
      fd.set("side", side);
      fd.set("file", file);
      fd.set("removeBg", String(removeBg));
      fd.set("autoOrient", String(autoOrient));
      fd.set("autoSplit", String(autoSplit));
      const res = await fetch("/api/admin/furniture-sprites", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tải ảnh thất bại");
      setOverrides(data.overrides);
      showToast("ok", data.autoSplit ? `Đã tự động nhận biết & tách 2 góc (Trước + Sau) cho ${itemId}` : `Đã cập nhật ảnh cho ${itemId}`);
    } catch (e) {
      showToast("err", e instanceof Error ? e.message : "Lỗi tải ảnh");
    } finally {
      setBusyKey(null);
    }
  }

  async function patchAction(key: string, body: Record<string, unknown>, successMsg: string) {
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/furniture-sprites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác thất bại");
      setOverrides(data.overrides);
      showToast("ok", successMsg);
    } catch (e) {
      showToast("err", e instanceof Error ? e.message : "Có lỗi xảy ra");
    } finally {
      setBusyKey(null);
    }
  }

  async function revertItem(itemId: string, side: FurnitureSpriteSide | "both") {
    setBusyKey(`${itemId}:del:${side}`);
    try {
      const res = await fetch("/api/admin/furniture-sprites", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, side }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể khôi phục");
      setOverrides(data.overrides);
      showToast("ok", `Đã khôi phục mặc định cho ${itemId}`);
    } catch (e) {
      showToast("err", e instanceof Error ? e.message : "Lỗi khôi phục");
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteCustomItem(kindType: "furniture" | "exterior" | "floorTile" | "outfit", id: string, name: string) {
    if (!confirm(`Xóa vĩnh viễn "${name}" (${id}) và toàn bộ ảnh đi kèm?`)) return;
    setBusyKey(`rm:${id}`);
    try {
      const res = await fetch("/api/admin/game-catalog", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kindType, id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xóa thất bại");
      setCatalog(data.catalog);
      setOverrides(data.overrides);
      showToast("ok", `Đã xóa "${name}"`);
    } catch (e) {
      showToast("err", e instanceof Error ? e.message : "Lỗi xóa");
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePickSwap(target: FurnitureDef) {
    if (!swapSource) return;
    if (swapSource.itemId === target.id) {
      setSwapSource(null);
      return;
    }
    const src = swapSource;
    setSwapSource(null);
    await patchAction(
      `swap:${src.itemId}:${target.id}`,
      { action: "swapItems", itemA: src.itemId, itemB: target.id, side: src.side },
      `Đã tráo ảnh ${src.name} ⇄ ${target.name}`,
    );
  }

  return (
    <div className="space-y-4">
      {/* Tiêu đề & nút tạo mới */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Studio Tài Nguyên & Đồ Trang Trí Game</h1>
          <p className="mt-1 text-sm text-stone-600">
            Nội thất: <b className="text-emerald-700">{stats.furnComplete}/{stats.furnTotal}</b> (+{stats.customFurn} tạo mới) · Mặt ngoài & Sàn: <b>{stats.extTotal}</b> (+{stats.customExt} mới) · Quần áo tạo mới: <b>{stats.customOutfits}</b>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModal("furniture")}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            + Tạo đồ nội thất
          </button>
          <button
            type="button"
            onClick={() => setModal("exterior")}
            className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700"
          >
            + Tạo Mặt tiền
          </button>
          <button
            type="button"
            onClick={() => setModal("floorTile")}
            className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-700"
          >
            + Tạo Gạch sàn
          </button>
          <button
            type="button"
            onClick={() => setModal("outfit")}
            className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            + Tạo Quần áo NV
          </button>
          <Link
            href="/restaurant"
            target="_blank"
            className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            Mở Game <Icon name="external" />
          </Link>
        </div>
      </div>

      {/* 3 Tab chính */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-2">
        {(
          [
            ["furniture", `Đồ nội thất (${allFurniture.length})`],
            ["exterior", `Mặt ngoài & Gạch sàn (${allExterior.length + allTiles.length})`],
            ["character", `Quần áo & Nhân vật (${catalog.outfits.length} bộ mới + ${BUILT_IN_CHAR_ASSETS.length} gốc)`],
            ["farm", `Nông trại & ao (${FARM_TAB_ASSETS.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setQuery("");
              setPage(1);
            }}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === k ? "bg-stone-900 text-white shadow-xs" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Style Reference Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950">
        <div>
          <b>⭐ Khóa nét vẽ (Style Reference):</b>{" "}
          {tab === "character"
            ? "Dùng Style Chibi đồng bộ (viền nâu đậm #3b1e0e, nền trắng #FFFFFF, tách rời Áo / Tóc / Giày)."
            : "Tạo 1 ảnh Style Reference chung trên Freepik rồi ghim vào mục Style khi vẽ từng món để đồng bộ nét vẽ Isometric 2:1."}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1 font-semibold">
            <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="size-3.5 accent-amber-600" />
            Tách nền trắng
          </label>
          <label className="flex cursor-pointer items-center gap-1 font-semibold">
            <input type="checkbox" checked={autoOrient} onChange={(e) => setAutoOrient(e.target.checked)} className="size-3.5 accent-amber-600" />
            Tự xoay 2×1
          </label>
          <label className="flex cursor-pointer items-center gap-1 font-semibold">
            <input type="checkbox" checked={autoSplit} onChange={(e) => setAutoSplit(e.target.checked)} className="size-3.5 accent-amber-600" />
            Tự tách ảnh 2 góc
          </label>
          <button
            type="button"
            onClick={() =>
              copyPrompt(
                tab === "character" ? `Chibi restaurant game character sprite sheet style reference, ${MASTER_CHIBI_STYLE}.` : MASTER_ISO_REF_PROMPT,
                "Style Ref Prompt",
              )
            }
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
          >
            <Icon name="clipboard" /> Copy Style Ref Prompt
          </button>
        </div>
      </div>

      {swapSource && tab === "furniture" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-sky-400 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
          <span>
            Đang chọn tráo ảnh ({swapSource.side === "front" ? "Mặt trước" : "Mặt sau"}) của <b>{swapSource.name}</b> — bấm <b>&quot;Nhận tráo vào đây&quot;</b> ở món muốn đổi chỗ.
          </span>
          <button type="button" onClick={() => setSwapSource(null)} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300">
            Hủy tráo
          </button>
        </div>
      )}

      {/* ═══════════════ TAB 1: NỘI THẤT ═══════════════ */}
      {tab === "furniture" && (
        <>
          <div className="grid gap-2.5 rounded-xl border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên món, ID (VD: window_wall)..."
              className="rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
            <select
              value={colFilter}
              onChange={(e) => {
                setColFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Tất cả bộ sưu tập ({allFurniture.length})</option>
              <option value="custom">★ Admin tự tạo ({catalog.furniture.length})</option>
              <option value="base">Cơ bản & Nội thất gốc</option>
              <option value="vip">Độc quyền Kim Cương (VIP)</option>
              {WORLD_COLLECTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Mọi công năng</option>
              <option value="wall">Treo tường (Cửa sổ, Tranh, Neon)</option>
              <option value="stove">Bếp nấu</option>
              <option value="counter">Quầy bày món</option>
              <option value="table">Bàn ăn</option>
              <option value="chair">Ghế & Sofa</option>
              <option value="toilet">Nhà vệ sinh</option>
              <option value="stage">Thảm & Sân khấu</option>
              <option value="rest">Nghỉ nhân viên</option>
              <option value="trash">Thùng rác & Bồn rửa</option>
              <option value="decor">Trang trí khác</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="missing">Chưa đủ ảnh</option>
              <option value="complete">Đã đủ ảnh</option>
              <option value="admin">Đã tải lên bởi Admin</option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {pageFurniture.map((def) => {
              const needBack = furnitureNeedsBackView(def);
              const front = resolveSprite(def.id, "front", overrides);
              const back = needBack ? resolveSprite(def.id, "back", overrides) : null;
              const isCustom = !isBaseFurnitureId(def.id);
              const isBusy = busyKey?.startsWith(`${def.id}:`) || busyKey === `rm:${def.id}`;
              const prompt = buildFurniturePrompt(def);

              return (
                <div
                  key={def.id}
                  className={`flex flex-col gap-2.5 rounded-xl border bg-white p-3.5 shadow-xs ${
                    swapSource?.itemId === def.id ? "border-sky-500 ring-2 ring-sky-200" : isCustom ? "border-emerald-300" : "border-stone-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-stone-900">{def.name}</span>
                        {isCustom && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">Mới</span>}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                        <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700">{def.id}</code>
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                          {def.mount === "wall" ? "Treo tường" : `${def.w}×${def.h}`}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{furnitureFunctionLabel(def)}</span>
                        <span className="rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
                          {def.gemPrice ? `${def.gemPrice} kim cương` : `${def.price} vàng`} · Lv.{def.unlockLevel}
                        </span>
                      </div>
                    </div>
                    {swapSource && swapSource.itemId !== def.id && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handlePickSwap(def)}
                        className="shrink-0 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        Nhận tráo
                      </button>
                    )}
                    {isCustom && !swapSource && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => deleteCustomItem("furniture", def.id, def.name)}
                        className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Xóa món
                      </button>
                    )}
                  </div>

                  <div className={`grid gap-2 ${needBack ? "grid-cols-2" : "grid-cols-1"}`}>
                    <SpriteSlotBox
                      label="Mặt trước"
                      info={front}
                      disabled={Boolean(busyKey)}
                      onUpload={(file) => uploadFile(def.id, "front", file)}
                      onFlip={() => patchAction(`${def.id}:flip:front`, { action: "flip", itemId: def.id, side: "front" }, `Đã lật mặt trước ${def.name}`)}
                      onHide={() => patchAction(`${def.id}:hide:front`, { action: "hide", itemId: def.id, side: "front" }, `Đã ẩn ảnh mặt trước ${def.name}`)}
                      onRevert={() => revertItem(def.id, "front")}
                      onStartSwap={() => setSwapSource({ itemId: def.id, name: def.name, side: "front" })}
                    />
                    {needBack && back && (
                      <SpriteSlotBox
                        label="Mặt sau (_back)"
                        info={back}
                        disabled={Boolean(busyKey)}
                        onUpload={(file) => uploadFile(def.id, "back", file)}
                        onFlip={() => patchAction(`${def.id}:flip:back`, { action: "flip", itemId: def.id, side: "back" }, `Đã lật mặt sau ${def.name}`)}
                        onHide={() => patchAction(`${def.id}:hide:back`, { action: "hide", itemId: def.id, side: "back" }, `Đã ẩn ảnh mặt sau ${def.name}`)}
                        onRevert={() => revertItem(def.id, "back")}
                        onStartSwap={() => setSwapSource({ itemId: def.id, name: def.name, side: "back" })}
                      />
                    )}
                  </div>

                  <PromptBox
                    prompt={savedPrompts[def.id] || prompt}
                    isSaved={Boolean(savedPrompts[def.id])}
                    badge={needBack ? "16:9 (Trước + Sau)" : "1:1"}
                    onCopy={(txt) => copyPrompt(txt, `Prompt ${def.name}`)}
                    onSave={(txt) => savePromptForItem(def.id, txt)}
                    onResetSaved={() => savePromptForItem(def.id, null)}
                    onResearch={() =>
                      setResearchTarget({
                        itemId: def.id,
                        category: "furniture",
                        name: def.name,
                        description: def.description,
                        functionLabel: furnitureFunctionLabel(def),
                        sizeLabel: def.mount === "wall" ? "Treo tường" : `${def.w}×${def.h}`,
                        needTwo: needBack,
                        mount: def.mount === "wall" ? "wall" : "floor",
                        colors: `main ${def.colors.main}, top ${def.colors.top}, accent ${def.colors.accent}`,
                        basePrompt: savedPrompts[def.id] || prompt,
                      })
                    }
                  />

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2 text-xs">
                    {needBack ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="cursor-pointer rounded-lg bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100">
                          Tải ảnh ghép 2 góc (1×2)
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/avif"
                            disabled={Boolean(busyKey)}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) uploadFile(def.id, "pair", f);
                            }}
                          />
                        </label>
                        {(front.url || back?.url) && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                patchAction(
                                  `${def.id}:split`,
                                  { action: "splitExisting", itemId: def.id, side: front.url ? "front" : "back", autoOrient },
                                  `Đã tự động tách đôi ảnh ${def.name} thành Mặt trước + Mặt sau`,
                                )
                              }
                              className="rounded-lg bg-amber-100 px-2 py-1 font-semibold text-amber-900 hover:bg-amber-200"
                            >
                              <Icon name="scissors" /> Tách đôi
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => patchAction(`${def.id}:swapSides`, { action: "swapSides", itemId: def.id }, `Đã đổi Trước ⇄ Sau của ${def.name}`)}
                              className="rounded-lg border border-stone-200 px-2 py-1 font-medium text-stone-700 hover:bg-stone-50"
                            >
                              Trước <Icon name="swap" /> Sau
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <span className="truncate text-[11px] text-stone-500">{def.description}</span>
                    )}
                    {Boolean(overrides[def.id]) && (
                      <button type="button" disabled={Boolean(busyKey)} onClick={() => revertItem(def.id, "both")} className="rounded-lg px-2 py-1 font-medium text-rose-600 hover:bg-rose-50">
                        Về mặc định
                      </button>
                    )}
                  </div>
                  {isBusy && <div className="text-center text-xs font-semibold text-amber-700">Đang xử lý...</div>}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium disabled:opacity-40">
                <Icon name="arrowLeft" /> Trang trước
              </button>
              <span className="text-sm font-semibold text-stone-700">
                Trang {safePage} / {totalPages} ({filteredFurniture.length} món)
              </span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium disabled:opacity-40">
                Trang sau <Icon name="arrowRight" />
              </button>
            </div>
          )}
        </>
      )}

      {/* ═══════════════ TAB 2: MẶT NGOÀI & GẠCH LÁT SÀN ═══════════════ */}
      {tab === "exterior" && (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mái, tường, cửa, bảng hiệu, gạch sàn..."
              className="min-w-56 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <select value={extFilter} onChange={(e) => setExtFilter(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm">
              <option value="all">Tất cả Mặt ngoài & Sàn</option>
              {EXTERIOR_SLOTS.map((s) => (
                <option key={s} value={s}>
                  Mặt tiền: {EXTERIOR_SLOT_LABEL[s]}
                </option>
              ))}
              <option value="floor_tile">Gạch lát sàn ({allTiles.length})</option>
            </select>
          </div>

          {extFilter !== "floor_tile" && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-stone-800">Mặt tiền quán ({allExterior.length} mẫu)</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {allExterior
                  .filter((it) => {
                    if (extFilter !== "all" && it.slot !== extFilter) return false;
                    if (query.trim() && !`${it.id} ${it.name} ${it.description}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
                    return true;
                  })
                  .map((it) => {
                    const isCustom = !isBaseExteriorId(it.id);
                    const imgInfo = resolveSprite(it.id, "front", overrides);
                    return (
                      <div key={it.id} className={`flex flex-col gap-2.5 rounded-xl border bg-white p-3.5 shadow-xs ${isCustom ? "border-sky-300" : "border-stone-200"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-stone-900">{it.name}</span>
                              {isCustom && <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">Mới</span>}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700">{it.id}</code>
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-800">{EXTERIOR_SLOT_LABEL[it.slot]}</span>
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                                {it.gemPrice ? `${it.gemPrice} kim cương` : `${it.price} vàng`} · +{it.decorBonus} đẹp · Lv.{it.unlockLevel}
                              </span>
                            </div>
                          </div>
                          {isCustom && (
                            <button type="button" onClick={() => deleteCustomItem("exterior", it.id, it.name)} className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">
                              Xóa
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-stone-600">
                          <span className="inline-flex items-center gap-1">
                            Màu:
                            <span className="inline-block size-4 rounded border border-stone-300" style={{ background: it.colors.main }} title={it.colors.main} />
                            <span className="inline-block size-4 rounded border border-stone-300" style={{ background: it.colors.top }} title={it.colors.top} />
                            <span className="inline-block size-4 rounded border border-stone-300" style={{ background: it.colors.accent }} title={it.colors.accent} />
                          </span>
                          <span className="truncate text-[11px]">{it.description}</span>
                        </div>

                        <SpriteSlotBox
                          label="Ảnh đại diện / Asset"
                          info={imgInfo}
                          disabled={Boolean(busyKey)}
                          onUpload={(file) => uploadFile(it.id, "front", file)}
                          onFlip={() => patchAction(`${it.id}:flip:front`, { action: "flip", itemId: it.id, side: "front" }, `Đã lật ảnh ${it.name}`)}
                          onHide={() => revertItem(it.id, "front")}
                          onRevert={() => revertItem(it.id, "front")}
                        />

                        <PromptBox
                          prompt={savedPrompts[it.id] || buildExteriorPrompt(it)}
                          isSaved={Boolean(savedPrompts[it.id])}
                          badge="1:1"
                          onCopy={(txt) => copyPrompt(txt, `Prompt ${it.name}`)}
                          onSave={(txt) => savePromptForItem(it.id, txt)}
                          onResetSaved={() => savePromptForItem(it.id, null)}
                          onResearch={() =>
                            setResearchTarget({
                              itemId: it.id,
                              category: "exterior",
                              name: it.name,
                              description: it.description,
                              functionLabel: `Mặt tiền: ${EXTERIOR_SLOT_LABEL[it.slot]}`,
                              sizeLabel: "Mặt tiền",
                              needTwo: false,
                              mount: "floor",
                              colors: `main ${it.colors.main}, top ${it.colors.top}, accent ${it.colors.accent}`,
                              basePrompt: savedPrompts[it.id] || buildExteriorPrompt(it),
                            })
                          }
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {(extFilter === "all" || extFilter === "floor_tile") && (
            <div className="space-y-2 pt-2">
              <h2 className="text-sm font-bold text-stone-800">Gạch lát sàn ({allTiles.length} mẫu)</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {allTiles
                  .filter((t) => !query.trim() || `${t.id} ${t.name} ${t.description}`.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((t) => {
                    const isCustom = !isBaseFloorTileId(t.id);
                    const imgInfo = resolveSprite(t.id, "front", overrides);
                    return (
                      <div key={t.id} className={`flex flex-col gap-2.5 rounded-xl border bg-white p-3.5 shadow-xs ${isCustom ? "border-violet-300" : "border-stone-200"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-stone-900">{t.name}</span>
                              {isCustom && <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800">Mới</span>}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700">{t.id}</code>
                              <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-800">{t.pattern}</span>
                              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{t.walkable ? "Đi qua được" : "Chắn lối"}</span>
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{t.price} vàng · Lv.{t.unlockLevel}</span>
                            </div>
                          </div>
                          {isCustom && (
                            <button type="button" onClick={() => deleteCustomItem("floorTile", t.id, t.name)} className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">
                              Xóa
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-stone-600">
                          <span className="inline-block size-4 rounded border border-stone-300" style={{ background: t.colors.a }} />
                          <span className="inline-block size-4 rounded border border-stone-300" style={{ background: t.colors.b }} />
                          <span className="inline-block size-4 rounded border border-stone-300" style={{ background: t.colors.line }} />
                          <span className="truncate text-[11px]">{t.description}</span>
                        </div>

                        <SpriteSlotBox
                          label="Ảnh họa tiết gạch"
                          info={imgInfo}
                          disabled={Boolean(busyKey)}
                          onUpload={(file) => uploadFile(t.id, "front", file)}
                          onFlip={() => patchAction(`${t.id}:flip:front`, { action: "flip", itemId: t.id, side: "front" }, `Đã lật ảnh ${t.name}`)}
                          onHide={() => revertItem(t.id, "front")}
                          onRevert={() => revertItem(t.id, "front")}
                        />

                        <PromptBox
                          prompt={savedPrompts[t.id] || buildFloorTilePrompt(t)}
                          isSaved={Boolean(savedPrompts[t.id])}
                          badge="1:1 Diamond"
                          onCopy={(txt) => copyPrompt(txt, `Prompt ${t.name}`)}
                          onSave={(txt) => savePromptForItem(t.id, txt)}
                          onResetSaved={() => savePromptForItem(t.id, null)}
                          onResearch={() =>
                            setResearchTarget({
                              itemId: t.id,
                              category: "floorTile",
                              name: t.name,
                              description: t.description,
                              functionLabel: `Gạch lát sàn (${t.pattern})`,
                              sizeLabel: "1×1 phẳng",
                              needTwo: false,
                              mount: "floor",
                              colors: `a ${t.colors.a}, b ${t.colors.b}, line ${t.colors.line}`,
                              basePrompt: savedPrompts[t.id] || buildFloorTilePrompt(t),
                            })
                          }
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══════════════ TAB 3: QUẦN ÁO & NHÂN VẬT CHIBI ═══════════════ */}
      {tab === "character" && (
        <div className="space-y-5">
          {/* Phần A: Các bộ trang phục Admin tạo thêm */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900">
                Bộ quần áo Admin tạo thêm ({catalog.outfits.length}) — tự hiện trong mục &quot;Trang phục&quot; khi tùy chỉnh nhân viên
              </h2>
              <button type="button" onClick={() => setModal("outfit")} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700">
                + Tạo bộ quần áo mới
              </button>
            </div>

            {catalog.outfits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center text-sm text-stone-500">
                Chưa có bộ quần áo tùy chỉnh nào. Bấm <b>&quot;+ Tạo bộ quần áo mới&quot;</b> để tạo đồng phục mới (Áo dài Tết, Kimono, Vest Hoàng Gia…), lấy Prompt Chibi và tải ảnh lên.
              </div>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {catalog.outfits.map((co) => (
                  <div key={co.id} className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-white p-4 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-900">{co.name}</span>
                          <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px]">{co.id}</code>
                          <span className="inline-block size-3.5 rounded-full border border-stone-300" style={{ background: co.color }} />
                          <span className="inline-block size-3.5 rounded-full border border-stone-300" style={{ background: co.accent }} />
                        </div>
                        <p className="mt-0.5 text-xs text-stone-500">{co.description}</p>
                      </div>
                      <button type="button" onClick={() => deleteCustomItem("outfit", co.id, co.name)} className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">
                        Xóa bộ
                      </button>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          ["outfit", "Áo / Trang phục (chính)"],
                          ["hair", "Tóc / Mũ đi kèm (tùy chọn)"],
                          ["shoe_l", "Giày trái (tùy chọn)"],
                          ["shoe_r", "Giày phải (tùy chọn)"],
                        ] as const
                      ).map(([part, label]) => {
                        const key = customOutfitPartKey(co.id, part);
                        const info = resolveSprite(key, "front", overrides);
                        return (
                          <div key={part} className="space-y-1.5">
                            <SpriteSlotBox
                              label={label}
                              info={info}
                              disabled={Boolean(busyKey)}
                              onUpload={(file) => uploadFile(key, "front", file)}
                              onFlip={() => patchAction(`${key}:flip`, { action: "flip", itemId: key, side: "front" }, `Đã lật ${label}`)}
                              onHide={() => revertItem(key, "front")}
                              onRevert={() => revertItem(key, "front")}
                            />
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => copyPrompt(savedPrompts[key] || buildCustomOutfitPartPrompt(co, part), `Prompt ${label}`)}
                                className="flex-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                              >
                                <Icon name="clipboard" /> Copy {part === "outfit" ? "Áo" : part === "hair" ? "Tóc/Mũ" : part === "shoe_l" ? "Giày L" : "Giày R"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setResearchTarget({
                                    itemId: key,
                                    category: "character",
                                    name: `${co.name} — ${label}`,
                                    description: co.description,
                                    functionLabel: `Bộ phận Chibi: ${label}`,
                                    sizeLabel: "1:1 Chibi",
                                    colors: `main ${co.color}, accent ${co.accent}`,
                                    basePrompt: savedPrompts[key] || buildCustomOutfitPartPrompt(co, part),
                                  })
                                }
                                className="rounded-md bg-violet-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-violet-700"
                              >
                                Research
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Phần B: Bộ phận Chibi mặc định trong game */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900">Trang phục, Tóc, Giày & Biểu cảm Chibi mặc định ({BUILT_IN_CHAR_ASSETS.length})</h2>
              <select value={charFilter} onChange={(e) => setCharFilter(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold">
                <option value="all">Tất cả bộ phận</option>
                <option value="outfit">Quần áo (3)</option>
                <option value="hair">Tóc & Mũ (3)</option>
                <option value="shoe">Giày (6)</option>
                <option value="face">Biểu cảm khuôn mặt (9)</option>
              </select>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {BUILT_IN_CHAR_ASSETS.filter((a) => charFilter === "all" || a.group === charFilter).map((asset) => {
                const info = resolveSprite(asset.id, "front", overrides, true);
                return (
                  <div key={asset.id} className="flex flex-col gap-2 rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs">
                    <div>
                      <div className="font-bold text-stone-900">{asset.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                        <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700">{asset.id}</code>
                        <span className="truncate text-stone-500">{asset.description}</span>
                      </div>
                    </div>
                    <SpriteSlotBox
                      label="Sprite nhân vật"
                      info={info}
                      disabled={Boolean(busyKey)}
                      onUpload={(file) => uploadFile(asset.id, "front", file)}
                      onFlip={() => patchAction(`${asset.id}:flip`, { action: "flip", itemId: asset.id, side: "front" }, `Đã lật ${asset.name}`)}
                      onHide={() => revertItem(asset.id, "front")}
                      onRevert={() => revertItem(asset.id, "front")}
                    />
                    <PromptBox
                      prompt={savedPrompts[asset.id] || buildBuiltInCharPrompt(asset)}
                      isSaved={Boolean(savedPrompts[asset.id])}
                      badge="Chibi 1:1"
                      onCopy={(txt) => copyPrompt(txt, `Prompt ${asset.name}`)}
                      onSave={(txt) => savePromptForItem(asset.id, txt)}
                      onResetSaved={() => savePromptForItem(asset.id, null)}
                      onResearch={() =>
                        setResearchTarget({
                          itemId: asset.id,
                          category: "character",
                          name: asset.name,
                          description: asset.description,
                          functionLabel: `Sprite Chibi (${asset.group})`,
                          sizeLabel: "1:1 Chibi",
                          basePrompt: savedPrompts[asset.id] || buildBuiltInCharPrompt(asset),
                        })
                      }
                    />
                    {Boolean(overrides[asset.id]) && (
                      <button type="button" onClick={() => revertItem(asset.id, "front")} className="self-end text-xs font-semibold text-rose-600 hover:underline">
                        Khôi phục ảnh gốc
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 4: NÔNG TRẠI ═══════════════ */}
      {tab === "farm" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="max-w-2xl text-xs text-stone-600">
              Ảnh của /farm và /pond: cây theo giai đoạn (cây non, ra hoa, chín), biểu tượng nông sản trong kho, vật nuôi, phần cảnh; cá nhìn ngang đầu quay sang phải, nền ao ngang 16:10. Ảnh nên nền trong suốt, nhìn chéo từ trên, gốc cây
              / chân con vật ở giữa đáy ảnh. Chưa tải thì game dùng hình SVG gốc (đang hiện trong thẻ).
            </p>
            <select value={farmFilter} onChange={(e) => setFarmFilter(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold">
              <option value="all">Tất cả</option>
              <option value="crop">Cây trồng & nông sản</option>
              <option value="animal">Vật nuôi & sản phẩm</option>
              <option value="scene">Cảnh, sự cố</option>
              <option value="fish">Cá (ao)</option>
              <option value="pond">Cảnh ao, sự cố</option>
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {FARM_TAB_ASSETS.filter((a) => farmFilter === "all" || a.group === farmFilter).map((asset) => {
              const ov = overrides[asset.id];
              const info = ov?.front ? { url: `/media/${ov.front}`, source: "admin" as const } : { url: farmArt(asset.id) || null, source: "static" as const };
              return (
                <div key={asset.id} className="flex flex-col gap-2 rounded-xl border border-stone-200 bg-white p-3 shadow-xs">
                  <div>
                    <div className="font-bold text-stone-900">{asset.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                      <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-700">{asset.id}</code>
                      <span className="truncate text-stone-500">{asset.description}</span>
                    </div>
                  </div>
                  <SpriteSlotBox
                    label="Ảnh"
                    info={info}
                    disabled={Boolean(busyKey)}
                    onUpload={(file) => uploadFile(asset.id, "front", file)}
                    onFlip={() => patchAction(`${asset.id}:flip`, { action: "flip", itemId: asset.id, side: "front" }, `Đã lật ${asset.name}`)}
                    onHide={() => revertItem(asset.id, "front")}
                    onRevert={() => revertItem(asset.id, "front")}
                  />
                  {Boolean(ov) && (
                    <button type="button" onClick={() => revertItem(asset.id, "front")} className="self-end text-xs font-semibold text-rose-600 hover:underline">
                      Khôi phục hình gốc
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modals tạo mới */}
      {modal === "furniture" && (
        <CreateFurnitureModal
          onClose={() => setModal(null)}
          onSaved={(nextCat, createdName) => {
            setCatalog(nextCat);
            setModal(null);
            setTab("furniture");
            setColFilter("custom");
            showToast("ok", `Đã tạo đồ trang trí "${createdName}" — kéo ảnh vào thẻ để dùng ngay!`);
          }}
          onError={(msg) => showToast("err", msg)}
        />
      )}
      {modal === "exterior" && (
        <CreateExteriorModal
          onClose={() => setModal(null)}
          onSaved={(nextCat, createdName) => {
            setCatalog(nextCat);
            setModal(null);
            setTab("exterior");
            showToast("ok", `Đã tạo mẫu mặt tiền "${createdName}"!`);
          }}
          onError={(msg) => showToast("err", msg)}
        />
      )}
      {modal === "floorTile" && (
        <CreateFloorTileModal
          onClose={() => setModal(null)}
          onSaved={(nextCat, createdName) => {
            setCatalog(nextCat);
            setModal(null);
            setTab("exterior");
            setExtFilter("floor_tile");
            showToast("ok", `Đã tạo gạch lát sàn "${createdName}"!`);
          }}
          onError={(msg) => showToast("err", msg)}
        />
      )}
      {modal === "outfit" && (
        <CreateOutfitModal
          onClose={() => setModal(null)}
          onSaved={(nextCat, createdName) => {
            setCatalog(nextCat);
            setModal(null);
            setTab("character");
            showToast("ok", `Đã tạo bộ quần áo "${createdName}" — tải ảnh Áo lên là nhân viên mặc được ngay!`);
          }}
          onError={(msg) => showToast("err", msg)}
        />
      )}

      {researchTarget && (
        <PromptResearchModal
          target={researchTarget}
          onClose={() => setResearchTarget(null)}
          onCopy={(txt) => copyPrompt(txt, `Prompt ${researchTarget.name}`)}
          onApplyAndSave={async (txt) => {
            await savePromptForItem(researchTarget.itemId, txt);
            copyPrompt(txt, `Prompt ${researchTarget.name}`);
            setResearchTarget(null);
          }}
        />
      )}

      {toast && (
        <div className={`fixed right-5 bottom-5 z-50 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${toast.type === "ok" ? "bg-emerald-700" : "bg-rose-600"}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

/* ───────────── Prompt Box (xem, chỉnh tay và Copy 1 chạm) ───────────── */

function PromptBox({
  prompt,
  badge,
  isSaved,
  onCopy,
  onSave,
  onResetSaved,
  onResearch,
}: {
  prompt: string;
  badge: string;
  isSaved?: boolean;
  onCopy: (txt: string) => void;
  onSave?: (txt: string) => void;
  onResetSaved?: () => void;
  onResearch?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(prompt);
  const [lastBase, setLastBase] = useState(prompt);
  if (lastBase !== prompt) {
    setLastBase(prompt);
    setDraft(prompt);
  }

  return (
    <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <button type="button" onClick={() => setOpen((x) => !x)} className="text-[11px] font-bold text-amber-900 hover:underline">
          {open ? "▾ Ẩn" : "▸ Prompt"} <span className="font-normal text-amber-700">({badge})</span>
          {isSaved && <span className="ml-1 rounded bg-violet-100 px-1 py-0.5 text-[9px] font-bold text-violet-800">Đã lưu</span>}
        </button>
        <div className="flex items-center gap-1">
          {onResearch && (
            <button
              type="button"
              onClick={onResearch}
              className="rounded-md bg-violet-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-violet-700"
            >
              Research
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopy(draft)}
            className="rounded-md bg-amber-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
          >
            <Icon name="clipboard" /> Copy
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          <textarea
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full rounded-md border border-amber-200 bg-white p-1.5 text-[11px] leading-relaxed text-stone-700 focus:border-amber-500 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            {isSaved && onResetSaved ? (
              <button type="button" onClick={onResetSaved} className="text-[11px] font-semibold text-stone-500 hover:text-rose-600">
                Đặt lại mặc định
              </button>
            ) : (
              <span />
            )}
            {onSave && (
              <button
                type="button"
                onClick={() => onSave(draft)}
                className="rounded-md bg-stone-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-stone-700"
              >
                Lưu Prompt này
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── Modal AI Research Prompt (sinh 3 phương án form) ───────────── */

const QUICK_IDEAS = [
  "Đổi sang dáng tròn mềm mại, thân thiện hơn",
  "Thiết kế kiểu lễ hội nổi bật có họa tiết ngôi sao",
  "Phong cách Phố Cổ Hội An gỗ trầm + đồng cổ",
  "Phong cách Nhật Bản tối giản, thanh lịch",
  "Phiên bản Hoàng Gia VIP mạ vàng sang trọng",
  "Phong cách dễ thương Pastel, bo tròn tối đa",
];

function PromptResearchModal({
  target,
  onClose,
  onCopy,
  onApplyAndSave,
}: {
  target: PromptResearchInput;
  onClose: () => void;
  onCopy: (txt: string) => void;
  onApplyAndSave: (txt: string) => Promise<void>;
}) {
  const [idea, setIdea] = useState("");
  const [styleHint, setStyleHint] = useState("Đồng bộ phong cách Restaurant City ấm cúng");
  const [loading, setLoading] = useState(false);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metaNote, setMetaNote] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<PromptResearchConcept[]>([]);

  async function runResearch(customIdea?: string) {
    setLoading(true);
    setError(null);
    setMetaNote(null);
    try {
      const res = await fetch("/api/admin/prompt-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...target,
          idea: (customIdea ?? idea).trim(),
          styleHint: styleHint.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không research được prompt");
      setConcepts(data.concepts ?? []);
      if (data.source === "ai") {
        setMetaNote(`Đã phân tích bằng AI (${data.model}) — chọn 1 trong ${data.concepts?.length ?? 0} phương án form bên dưới.`);
      } else if (data.note) {
        setMetaNote(data.note);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi research prompt");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">AI Research Form & Prompt — {target.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-600">
              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono">{target.itemId}</code>
              {target.sizeLabel && <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{target.sizeLabel}</span>}
              {target.functionLabel && <span className="rounded-full bg-stone-100 px-2 py-0.5">{target.functionLabel}</span>}
              {target.needTwo && <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">2 góc (Trước + Sau)</span>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm font-bold text-stone-500 hover:bg-stone-100">
            <Icon name="close" />
          </button>
        </div>

        <div className="space-y-2.5 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-700">Ý tưởng đổi form (tiếng Việt — để trống AI sẽ tự nghĩ 3 form)</span>
              <input
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="VD: đổi thành thảm tròn ngôi sao có đèn viền, bỏ micro..."
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-700">Phong cách mong muốn</span>
              <input
                value={styleHint}
                onChange={(e) => setStyleHint(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_IDEAS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setIdea(q)}
                className="rounded-full border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100"
              >
                + {q}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-stone-600">
              AI tự kiểm tra công năng, kích thước ô và khóa nét vẽ chuẩn game để hạn chế vẽ sai.
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => runResearch()}
              className="shrink-0 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {loading ? "Đang Research..." : "Tự Research 3 phương án"}
            </button>
          </div>
        </div>

        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>}
        {metaNote && <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">{metaNote}</div>}

        {concepts.length > 0 && (
          <div className="space-y-3">
            {concepts.map((c, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-stone-900">{c.title}</div>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{c.aspect}</span>
                </div>
                {c.summaryVi && <p className="text-xs text-stone-700">{c.summaryVi}</p>}
                <textarea
                  rows={4}
                  value={c.prompt}
                  onChange={(e) =>
                    setConcepts((prev) => prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item)))
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white p-2 text-xs leading-relaxed text-stone-800"
                />
                {c.avoid && (
                  <div className="text-[11px] text-rose-700">
                    <b>Lưu ý tránh lỗi:</b> {c.avoid}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onCopy(c.prompt)}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-100"
                  >
                    <Icon name="clipboard" /> Copy Prompt
                  </button>
                  <button
                    type="button"
                    disabled={savingIdx !== null}
                    onClick={async () => {
                      setSavingIdx(idx);
                      try {
                        await onApplyAndSave(c.prompt);
                      } finally {
                        setSavingIdx(null);
                      }
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingIdx === idx ? "Đang lưu..." : "Chọn, Lưu & Copy"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────── Ô upload & chỉnh sửa từng mặt ảnh ───────────── */

function SpriteSlotBox({
  label,
  info,
  disabled,
  onUpload,
  onFlip,
  onHide,
  onRevert,
  onStartSwap,
}: {
  label: string;
  info: { url: string | null; source: "admin" | "static" | "hidden" | "none" };
  disabled: boolean;
  onUpload: (file: File) => void;
  onFlip: () => void;
  onHide: () => void;
  onRevert: () => void;
  onStartSwap?: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !disabled) onUpload(f);
      }}
      className={`flex flex-col gap-1.5 rounded-lg border p-2 transition ${dragOver ? "border-amber-500 bg-amber-50" : "border-stone-200 bg-stone-50/70"}`}
    >
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="truncate font-semibold text-stone-700">{label}</span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
            info.source === "admin"
              ? "bg-emerald-100 text-emerald-800"
              : info.source === "static"
                ? "bg-stone-200 text-stone-700"
                : info.source === "hidden"
                  ? "bg-rose-100 text-rose-700"
                  : "bg-amber-100 text-amber-800"
          }`}
        >
          {info.source === "admin" ? "Ảnh Admin" : info.source === "static" ? "Mặc định" : info.source === "hidden" ? "Đã ẩn" : "Chưa có"}
        </span>
      </div>

      <div
        className="flex h-24 items-center justify-center overflow-hidden rounded-md border border-stone-200"
        style={{
          backgroundColor: "#ffffff",
          backgroundImage:
            "linear-gradient(45deg,#ecece9 25%,transparent 25%),linear-gradient(-45deg,#ecece9 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ecece9 75%),linear-gradient(-45deg,transparent 75%,#ecece9 75%)",
          backgroundSize: "14px 14px",
          backgroundPosition: "0 0,0 7px,7px -7px,-7px 0",
        }}
      >
        {info.url ? <img src={info.url} alt={label} className="max-h-20 max-w-full object-contain" /> : <span className="px-2 text-center text-[11px] text-stone-400">Kéo thả ảnh vào đây</span>}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <label className="flex-1 cursor-pointer rounded-md bg-stone-900 px-2 py-1 text-center text-[11px] font-semibold text-white hover:bg-stone-700">
          {info.url ? "Đổi ảnh" : "+ Tải ảnh"}
          <input
            type="file"
            accept="image/png,image/webp,image/jpeg,image/avif"
            disabled={disabled}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onUpload(f);
            }}
          />
        </label>
        {info.url && (
          <>
            <button type="button" disabled={disabled} title="Lật ngang" onClick={onFlip} className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100">
              <Icon name="swap" />
            </button>
            {onStartSwap && (
              <button type="button" disabled={disabled} title="Tráo với món khác" onClick={onStartSwap} className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50">
                <Icon name="swap" />
              </button>
            )}
            <button type="button" disabled={disabled} title="Ẩn / gỡ ảnh" onClick={onHide} className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50">
              <Icon name="close" />
            </button>
          </>
        )}
        {info.source === "hidden" && (
          <button type="button" disabled={disabled} onClick={onRevert} className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
            Hiện lại
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────── Modal 1: Tạo đồ trang trí nội thất mới ───────────── */

function CreateFurnitureModal({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void;
  onSaved: (cat: CustomGameCatalog, name: string) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [kind, setKind] = useState<Exclude<FurnitureKind, "door">>("decor");
  const [style, setStyle] = useState<FurnitureStyle>("plant");
  const [mount, setMount] = useState<"floor" | "wall">("floor");
  const [size, setSize] = useState<"1x1" | "2x1" | "2x2">("1x1");
  const [collection, setCollection] = useState("base");
  const [tier, setTier] = useState<QualityTier>("fine");
  const [currency, setCurrency] = useState<"coins" | "gems">("coins");
  const [price, setPrice] = useState(250);
  const [unlockLevel, setUnlockLevel] = useState(1);
  const [decorBonus, setDecorBonus] = useState(6);
  const [patienceBonus, setPatienceBonus] = useState(0);
  const [restEnergy, setRestEnergy] = useState(35);
  const [cookSpeed, setCookSpeed] = useState(0.85);
  const [capacity, setCapacity] = useState(3);
  const [description, setDescription] = useState("");
  const [mainCol, setMainCol] = useState("#b45309");
  const [topCol, setTopCol] = useState("#fde68a");
  const [accentCol, setAccentCol] = useState("#f59e0b");
  const [saving, setSaving] = useState(false);

  const handleKindChange = (k: Exclude<FurnitureKind, "door">) => {
    setKind(k);
    const first = STYLE_BY_KIND[k][0].style;
    setStyle(first);
    setMount(first === "painting" || first === "window" ? "wall" : "floor");
    if (k === "counter") setSize("2x1");
    else if (first === "stage_vip" || first === "stair") setSize("2x2");
    else setSize("1x1");
  };

  const handleStyleChange = (s: FurnitureStyle) => {
    setStyle(s);
    if (s === "painting" || s === "window") {
      setMount("wall");
      setSize("1x1");
    } else {
      setMount("floor");
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const [w, h] = mount === "wall" ? [1, 1] : size === "2x2" ? [2, 2] : size === "2x1" ? [2, 1] : [1, 1];
      const payload = {
        kindType: "furniture",
        id: id.trim() || slugifyId(name, "c_"),
        name: name.trim(),
        description: description.trim(),
        kind,
        style,
        mount,
        w,
        h,
        collection,
        tier,
        price: currency === "coins" ? Number(price) : 0,
        gemPrice: currency === "gems" ? Number(price) : undefined,
        unlockLevel: Number(unlockLevel),
        decorBonus: Number(decorBonus) || undefined,
        patienceBonus: Number(patienceBonus) || undefined,
        restEnergy: kind === "rest" ? Number(restEnergy) : undefined,
        cookSpeed: kind === "stove" ? Number(cookSpeed) : undefined,
        capacity: kind === "counter" ? Number(capacity) : undefined,
        colors: { main: mainCol, top: topCol, accent: accentCol },
      };
      const res = await fetch("/api/admin/game-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được đồ trang trí");
      onSaved(data.catalog, payload.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Lỗi tạo mới");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title="Tạo đồ trang trí nội thất mới" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên hiển thị *">
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!idTouched) setId(slugifyId(e.target.value, "c_"));
              }}
              placeholder="VD: Quầy trà sữa Mèo Thần Tài"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
          </Field>
          <Field label="Mã ID (duy nhất) *">
            <input
              required
              value={id}
              onChange={(e) => {
                setIdTouched(true);
                setId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
              }}
              placeholder="c_quay_tra_sua"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-xs"
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Công năng">
            <select value={kind} onChange={(e) => handleKindChange(e.target.value as Exclude<FurnitureKind, "door">)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="decor">Đồ trang trí</option>
              <option value="stove">Bếp nấu ăn</option>
              <option value="counter">Quầy bày món</option>
              <option value="table">Bàn khách ngồi</option>
              <option value="chair">Ghế / Sofa</option>
              <option value="rest">Nghỉ NV / Nhà vệ sinh</option>
              <option value="trash">Thùng rác / Bồn rửa</option>
              <option value="stage">Thảm / Sân khấu</option>
            </select>
          </Field>
          <Field label="Kiểu dáng (xác định 1/2 góc)">
            <select value={style} onChange={(e) => handleStyleChange(e.target.value as FurnitureStyle)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              {STYLE_BY_KIND[kind].map((o) => (
                <option key={o.style} value={o.style}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kích thước ô">
            <select
              disabled={mount === "wall"}
              value={mount === "wall" ? "wall" : size}
              onChange={(e) => setSize(e.target.value as "1x1" | "2x1" | "2x2")}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 disabled:bg-stone-100"
            >
              {mount === "wall" ? (
                <option value="wall">Treo tường sau</option>
              ) : (
                <>
                  <option value="1x1">1×1 ô</option>
                  <option value="2x1">2×1 ô (rộng)</option>
                  <option value="2x2">2×2 ô (lớn)</option>
                </>
              )}
            </select>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Loại tiền">
            <select value={currency} onChange={(e) => setCurrency(e.target.value as "coins" | "gems")} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="coins">Vàng</option>
              <option value="gems">Kim Cương</option>
            </select>
          </Field>
          <Field label={currency === "gems" ? "Giá Kim Cương" : "Giá Vàng"}>
            <input type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
          <Field label="Cấp mở khóa">
            <input type="number" min={1} max={150} value={unlockLevel} onChange={(e) => setUnlockLevel(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
          <Field label="Điểm đẹp">
            <input type="number" min={0} value={decorBonus} onChange={(e) => setDecorBonus(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Bộ sưu tập">
            <select value={collection} onChange={(e) => setCollection(e.target.value)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="base">Cơ bản</option>
              {WORLD_COLLECTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Hạng đồ">
            <select value={tier} onChange={(e) => setTier(e.target.value as QualityTier)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="common">Thường</option>
              <option value="fine">Tinh tế</option>
              <option value="luxury">Cao cấp</option>
              <option value="royal">Hoàng gia</option>
            </select>
          </Field>
          {kind === "stove" ? (
            <Field label="Hệ số nấu (0.7 = nhanh 30%)">
              <input type="number" step="0.05" min={0.3} max={1.2} value={cookSpeed} onChange={(e) => setCookSpeed(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
            </Field>
          ) : kind === "counter" ? (
            <Field label="Sức chứa (số món)">
              <input type="number" min={1} max={8} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
            </Field>
          ) : kind === "rest" ? (
            <Field label="Hồi năng lượng NV">
              <input type="number" min={10} max={100} value={restEnergy} onChange={(e) => setRestEnergy(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
            </Field>
          ) : (
            <Field label="+Giây kiên nhẫn khách">
              <input type="number" min={0} max={60} value={patienceBonus} onChange={(e) => setPatienceBonus(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
            </Field>
          )}
        </div>

        <Field label="Mô tả ngắn (hiện trong Cửa hàng & sinh Prompt)">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="VD: Bày 3 món cùng lúc, viền gỗ ấm áp." className="w-full rounded-lg border border-stone-300 px-3 py-1.5" />
        </Field>

        <div className="flex flex-wrap items-center gap-4">
          <ColorPicker label="Màu chính" value={mainCol} onChange={setMainCol} />
          <ColorPicker label="Màu mặt trên" value={topCol} onChange={setTopCol} />
          <ColorPicker label="Màu nhấn" value={accentCol} onChange={setAccentCol} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 px-4 py-2 font-semibold text-stone-700">
            Hủy
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Tạo đồ trang trí"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ───────────── Modal 2: Tạo mẫu Mặt tiền mới ───────────── */

function CreateExteriorModal({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void;
  onSaved: (cat: CustomGameCatalog, name: string) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [slot, setSlot] = useState<ExteriorSlot>("roof");
  const [currency, setCurrency] = useState<"coins" | "gems">("coins");
  const [price, setPrice] = useState(320);
  const [unlockLevel, setUnlockLevel] = useState(1);
  const [decorBonus, setDecorBonus] = useState(8);
  const [description, setDescription] = useState("");
  const [mainCol, setMainCol] = useState("#991b1b");
  const [topCol, setTopCol] = useState("#fef3c7");
  const [accentCol, setAccentCol] = useState("#f59e0b");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        kindType: "exterior",
        id: id.trim() || slugifyId(name, `${slot}_`),
        slot,
        name: name.trim(),
        description: description.trim(),
        price: currency === "coins" ? Number(price) : 0,
        gemPrice: currency === "gems" ? Number(price) : undefined,
        unlockLevel: Number(unlockLevel),
        decorBonus: Number(decorBonus),
        colors: { main: mainCol, top: topCol, accent: accentCol },
      };
      const res = await fetch("/api/admin/game-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tạo mẫu mặt tiền");
      onSaved(data.catalog, payload.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Lỗi tạo mới");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title="Tạo mẫu Mặt tiền mới" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên mẫu mặt tiền *">
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setId(slugifyId(e.target.value, `${slot}_`));
              }}
              placeholder="VD: Mái ngói cung đình Huế"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
          </Field>
          <Field label="Mã ID *">
            <input required value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-xs" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Hạng mục">
            <select
              value={slot}
              onChange={(e) => {
                const s = e.target.value as ExteriorSlot;
                setSlot(s);
                if (name) setId(slugifyId(name, `${s}_`));
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
            >
              {EXTERIOR_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {EXTERIOR_SLOT_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tiền mua">
            <select value={currency} onChange={(e) => setCurrency(e.target.value as "coins" | "gems")} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="coins">Vàng</option>
              <option value="gems">Kim Cương</option>
            </select>
          </Field>
          <Field label="Giá">
            <input type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
          <Field label="Điểm đẹp / Cấp">
            <div className="flex gap-1">
              <input type="number" min={0} value={decorBonus} onChange={(e) => setDecorBonus(Number(e.target.value))} title="Điểm đẹp" className="w-1/2 rounded-lg border border-stone-300 px-2 py-1.5" />
              <input type="number" min={1} value={unlockLevel} onChange={(e) => setUnlockLevel(Number(e.target.value))} title="Cấp mở khóa" className="w-1/2 rounded-lg border border-stone-300 px-2 py-1.5" />
            </div>
          </Field>
        </div>
        <Field label="Mô tả">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ngói lưu ly vàng óng ánh kèm viền chạm rồng." className="w-full rounded-lg border border-stone-300 px-3 py-1.5" />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <ColorPicker label="Màu chính" value={mainCol} onChange={setMainCol} />
          <ColorPicker label="Màu sáng / mặt" value={topCol} onChange={setTopCol} />
          <ColorPicker label="Màu viền nhấn" value={accentCol} onChange={setAccentCol} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 px-4 py-2 font-semibold text-stone-700">
            Hủy
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-sky-600 px-4 py-2 font-bold text-white hover:bg-sky-700 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Tạo mẫu Mặt tiền"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ───────────── Modal 3: Tạo mẫu Gạch lát sàn mới ───────────── */

function CreateFloorTileModal({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void;
  onSaved: (cat: CustomGameCatalog, name: string) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [pattern, setPattern] = useState<FloorTilePattern>("marble");
  const [price, setPrice] = useState(18);
  const [unlockLevel, setUnlockLevel] = useState(1);
  const [walkable, setWalkable] = useState(true);
  const [description, setDescription] = useState("");
  const [colA, setColA] = useState("#fef3c7");
  const [colB, setColB] = useState("#fde68a");
  const [colLine, setColLine] = useState("#b45309");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        kindType: "floorTile",
        id: id.trim() || slugifyId(name, "tile_"),
        name: name.trim(),
        description: description.trim(),
        pattern,
        price: Number(price),
        unlockLevel: Number(unlockLevel),
        walkable,
        colors: { a: colA, b: colB, line: colLine },
      };
      const res = await fetch("/api/admin/game-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tạo gạch sàn");
      onSaved(data.catalog, payload.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Lỗi tạo mới");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title="Tạo mẫu Gạch lát sàn mới" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên gạch *">
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setId(slugifyId(e.target.value, "tile_"));
              }}
              placeholder="VD: Đá cẩm thạch vàng hoàng gia"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
          </Field>
          <Field label="Mã ID *">
            <input required value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-xs" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Họa tiết nền">
            <select value={pattern} onChange={(e) => setPattern(e.target.value as FloorTilePattern)} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
              <option value="flower">Gạch bông</option>
              <option value="plank">Ván gỗ</option>
              <option value="checker">Caro</option>
              <option value="marble">Đá cẩm thạch</option>
              <option value="terracotta">Gạch đất nung</option>
              <option value="carpet">Thảm nhung</option>
              <option value="star">Sao hoàng gia</option>
              <option value="water">Mặt nước</option>
            </select>
          </Field>
          <Field label="Giá / ô (Vàng)">
            <input type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
          <Field label="Cấp mở khóa">
            <input type="number" min={1} value={unlockLevel} onChange={(e) => setUnlockLevel(Number(e.target.value))} className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
          <input type="checkbox" checked={walkable} onChange={(e) => setWalkable(e.target.checked)} className="size-4 accent-violet-600" />
          Cho phép khách & nhân viên bước qua (bỏ tick nếu là hồ nước/tiểu cảnh chắn lối)
        </label>
        <Field label="Mô tả">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Vân đá sáng bóng cho khu sảnh tiệc." className="w-full rounded-lg border border-stone-300 px-3 py-1.5" />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <ColorPicker label="Màu nền A" value={colA} onChange={setColA} />
          <ColorPicker label="Màu nền B" value={colB} onChange={setColB} />
          <ColorPicker label="Màu đường ron" value={colLine} onChange={setColLine} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 px-4 py-2 font-semibold text-stone-700">
            Hủy
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-violet-600 px-4 py-2 font-bold text-white hover:bg-violet-700 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Tạo gạch lát sàn"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ───────────── Modal 4: Tạo bộ Quần áo nhân vật mới ───────────── */

function CreateOutfitModal({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void;
  onSaved: (cat: CustomGameCatalog, name: string) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [roleHint, setRoleHint] = useState<StaffRole | "ALL">("ALL");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#dc2626");
  const [accent, setAccent] = useState("#facc15");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        kindType: "outfit",
        id: id.trim() || slugifyId(name, "out_"),
        name: name.trim(),
        description: description.trim(),
        roleHint,
        color,
        accent,
      };
      const res = await fetch("/api/admin/game-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tạo bộ quần áo");
      onSaved(data.catalog, payload.name);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Lỗi tạo mới");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title="Tạo bộ Quần áo nhân vật mới" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên bộ trang phục *">
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setId(slugifyId(e.target.value, "out_"));
              }}
              placeholder="VD: Áo dài Tết gấm đỏ"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
          </Field>
          <Field label="Mã ID *">
            <input required value={id} onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono text-xs" />
          </Field>
        </div>
        <Field label="Phù hợp vai trò">
          <select value={roleHint} onChange={(e) => setRoleHint(e.target.value as StaffRole | "ALL")} className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
            <option value="ALL">Mọi nhân viên</option>
            <option value="CHEF">Đầu bếp</option>
            <option value="WAITER">Phục vụ</option>
            <option value="CLEANER">Tạp vụ</option>
            <option value="ENTERTAINER">Hoạt náo viên</option>
          </select>
        </Field>
        <Field label="Mô tả (dùng để sinh Prompt Chibi tự động)">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Áo dài truyền thống thêu hoa mai vàng, khăn đóng đỏ." className="w-full rounded-lg border border-stone-300 px-3 py-1.5" />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <ColorPicker label="Màu chính" value={color} onChange={setColor} />
          <ColorPicker label="Màu viền nhấn" value={accent} onChange={setAccent} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 px-4 py-2 font-semibold text-stone-700">
            Hủy
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Tạo bộ quần áo"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-2.5">
          <h3 className="text-base font-bold text-stone-900">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm font-bold text-stone-500 hover:bg-stone-100">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-stone-700">{label}</span>
      {children}
    </label>
  );
}

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-7 cursor-pointer rounded border border-stone-300" />
      <span>{label}</span>
    </label>
  );
}
