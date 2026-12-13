import { FLOOR_TILES } from "../data/exterior";
import { FURNITURE } from "../data/furniture";
import type { FurnitureDef, PlacedItem } from "../data/types";
import { cellKey, cellsOf, type Cell } from "./iso";

export interface Grid {
  n: number;
  blocked: Set<number>;
}

const DIRS: readonly Cell[] = [
  { gx: 1, gy: 0 },
  { gx: -1, gy: 0 },
  { gx: 0, gy: 1 },
  { gx: 0, gy: -1 },
];

const defOf = (item: PlacedItem): FurnitureDef | undefined => FURNITURE[item.itemId];

/** Đồ không chắn lối đi: cửa, thảm hoạt náo, tranh treo tường */
export const isWalkThrough = (def: FurnitureDef) => def.kind === "door" || def.kind === "stage" || def.mount === "wall";

/** Ô đi được: trong sàn và không có đồ chắn lối */
export function buildGrid(n: number, layout: readonly PlacedItem[], floorTiles?: Readonly<Record<string, string>>): Grid {
  const blocked = new Set<number>();
  if (floorTiles) {
    for (const [k, tileId] of Object.entries(floorTiles)) {
      if (FLOOR_TILES[tileId]?.walkable === false) {
        const [gx, gy] = k.split(",").map(Number);
        if (Number.isInteger(gx) && Number.isInteger(gy)) blocked.add(cellKey(gx, gy));
      }
    }
  }
  for (const item of layout) {
    const def = defOf(item);
    if (!def || isWalkThrough(def)) continue;
    for (const c of cellsOf(item, def)) blocked.add(cellKey(c.gx, c.gy));
  }
  return { n, blocked };
}

export const inside = (n: number, c: Cell) => c.gx >= 0 && c.gy >= 0 && c.gx < n && c.gy < n;
export const walkable = (g: Grid, c: Cell) => inside(g.n, c) && !g.blocked.has(cellKey(c.gx, c.gy));

/** Ô đi được kề (4 hướng) với một nhóm ô */
export function adjacentCells(g: Grid, cells: readonly Cell[]): Cell[] {
  const own = new Set(cells.map((c) => cellKey(c.gx, c.gy)));
  const seen = new Set<number>();
  const out: Cell[] = [];
  for (const c of cells)
    for (const d of DIRS) {
      const nb = { gx: c.gx + d.gx, gy: c.gy + d.gy };
      const k = cellKey(nb.gx, nb.gy);
      if (own.has(k) || seen.has(k) || !walkable(g, nb)) continue;
      seen.add(k);
      out.push(nb);
    }
  return out;
}

/**
 * A*: đường ngắn nhất (4 hướng) từ `start` tới một trong các `goals`. Ô đích được phép là ô bị chắn
 * (ghế khách ngồi), ô xuất phát cũng vậy (khách đứng dậy từ ghế). Trả về danh sách ô, gồm cả start.
 */
export function astar(g: Grid, start: Cell, goals: readonly Cell[]): Cell[] | null {
  if (!goals.length) return null;
  const goalSet = new Set(goals.map((c) => cellKey(c.gx, c.gy)));
  const h = (c: Cell) => {
    let best = Infinity;
    for (const t of goals) best = Math.min(best, Math.abs(t.gx - c.gx) + Math.abs(t.gy - c.gy));
    return best;
  };
  const startKey = cellKey(start.gx, start.gy);
  const open = new Map<number, { c: Cell; f: number; g: number }>([[startKey, { c: start, f: h(start), g: 0 }]]);
  const came = new Map<number, number>();
  const gScore = new Map<number, number>([[startKey, 0]]);
  const closed = new Set<number>();

  while (open.size) {
    let curKey = -1;
    let cur: { c: Cell; f: number; g: number } | null = null;
    for (const [k, v] of open) if (!cur || v.f < cur.f || (v.f === cur.f && v.g > cur.g)) [curKey, cur] = [k, v];
    if (!cur) break;
    open.delete(curKey);
    if (goalSet.has(curKey)) {
      const path: Cell[] = [cur.c];
      let k = curKey;
      while (came.has(k)) {
        k = came.get(k)!;
        path.push({ gx: Math.floor(k / 64), gy: k % 64 });
      }
      return path.reverse();
    }
    closed.add(curKey);
    for (const d of DIRS) {
      const nb = { gx: cur.c.gx + d.gx, gy: cur.c.gy + d.gy };
      const k = cellKey(nb.gx, nb.gy);
      if (closed.has(k) || !inside(g.n, nb)) continue;
      if (g.blocked.has(k) && !goalSet.has(k)) continue;
      const tentative = cur.g + 1;
      if (tentative >= (gScore.get(k) ?? Infinity)) continue;
      came.set(k, curKey);
      gScore.set(k, tentative);
      open.set(k, { c: nb, g: tentative, f: tentative + h(nb) });
    }
  }
  return null;
}

/** Đường tới một ô kề với đồ vật (đứng cạnh bếp, quầy, bàn…) */
export function pathToItem(g: Grid, start: Cell, item: PlacedItem): Cell[] | null {
  const def = defOf(item);
  if (!def) return null;
  return astar(g, start, adjacentCells(g, cellsOf(item, def)));
}

export interface Seat {
  chairUid: string;
  chair: Cell;
  tableUid: string;
  /** Ô bàn sát ghế (đặt đĩa ở đây) */
  tableCell: Cell;
  /** Hướng nhìn từ ghế tới bàn */
  dir: Cell;
}

/** Mọi chỗ ngồi hợp lệ: ghế kề (4 hướng) với một ô bàn */
export function seatsOf(layout: readonly PlacedItem[]): Seat[] {
  const tableAt = new Map<number, string>();
  for (const item of layout) {
    const def = defOf(item);
    if (def?.kind !== "table") continue;
    for (const c of cellsOf(item, def)) tableAt.set(cellKey(c.gx, c.gy), item.uid);
  }
  const seats: Seat[] = [];
  for (const item of layout) {
    if (defOf(item)?.kind !== "chair") continue;
    for (const d of DIRS) {
      const t = { gx: item.gx + d.gx, gy: item.gy + d.gy };
      const tableUid = tableAt.get(cellKey(t.gx, t.gy));
      if (!tableUid) continue;
      seats.push({ chairUid: item.uid, chair: { gx: item.gx, gy: item.gy }, tableUid, tableCell: t, dir: d });
      break;
    }
  }
  return seats;
}

/** Ghế trống ngẫu nhiên (bỏ qua ghế đang có khách, đã đặt chỗ hoặc còn đĩa bẩn) */
export function findAvailableSeat(gridSize: number, layout: readonly PlacedItem[], occupiedChairUids: ReadonlySet<string>, rand = Math.random): Seat | null {
  const free = seatsOf(layout).filter((s) => !occupiedChairUids.has(s.chairUid) && s.chair.gx < gridSize && s.chair.gy < gridSize);
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

export interface LayoutCheck {
  ok: boolean;
  errors: string[];
}

/**
 * Kiểm tra layout trước khi lưu (client và server dùng chung):
 * trong sàn, không đè nhau, đúng 1 cửa ở hàng mặt tiền, có bếp/quầy/bồn rửa/chỗ ngồi,
 * và từ cửa đi tới được quầy, bồn rửa, bếp và ít nhất một ghế.
 */
export function validateLayout(gridSize: number, layout: readonly PlacedItem[], floorTiles?: Readonly<Record<string, string>>): LayoutCheck {
  const errors: string[] = [];
  const floorAt = new Map<number, string>();
  const wallAt = new Map<number, string>();
  const uids = new Set<string>();
  const count: Record<string, number> = {};

  for (const item of layout) {
    const def = defOf(item);
    if (!def) {
      errors.push("Có món đồ không còn trong danh mục.");
      continue;
    }
    if (uids.has(item.uid)) errors.push("Một món đồ bị đặt hai lần.");
    uids.add(item.uid);
    count[def.kind] = (count[def.kind] ?? 0) + 1;
    const cells = cellsOf(item, def);
    if (cells.some((c) => !inside(gridSize, c))) {
      errors.push(`${def.name} nằm ngoài sàn quán.`);
      continue;
    }
    if (def.mount === "wall") {
      if (item.gx !== 0 && item.gy !== 0) errors.push(`${def.name} phải treo ở ô sát tường sau.`);
      const k = cellKey(item.gx, item.gy);
      if (wallAt.has(k)) errors.push("Hai bức tranh treo cùng một chỗ.");
      wallAt.set(k, item.uid);
      continue;
    }
    if (def.kind === "door" && item.gx !== 0) errors.push("Cửa chính phải đặt sát tường trái (lối ra vỉa hè).");
    for (const c of cells) {
      const k = cellKey(c.gx, c.gy);
      if (floorAt.has(k)) errors.push(`${def.name} đang đè lên món khác.`);
      floorAt.set(k, item.uid);
    }
  }

  if ((count.door ?? 0) !== 1) errors.push("Quán cần đúng 1 cửa chính.");
  if (!count.stove) errors.push("Quán cần ít nhất 1 bếp.");
  if (!count.counter) errors.push("Quán cần ít nhất 1 quầy ra món.");
  if (!count.trash) errors.push("Quán cần 1 bồn rửa / thùng rác để đổ đĩa bẩn.");
  const seats = seatsOf(layout);
  if (!seats.length) errors.push("Cần ít nhất 1 ghế đặt sát một bàn.");
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };

  const g = buildGrid(gridSize, layout, floorTiles);
  const door = layout.find((i) => defOf(i)?.kind === "door")!;
  const start = { gx: door.gx, gy: door.gy };
  const need = (kind: string, label: string) => {
    const items = layout.filter((i) => defOf(i)?.kind === kind);
    if (!items.some((i) => pathToItem(g, start, i))) errors.push(`Không có lối đi từ cửa tới ${label}.`);
  };
  need("counter", "quầy ra món");
  need("trash", "bồn rửa");
  need("stove", "bếp");
  if (!seats.some((s) => astar(g, start, [s.chair]))) errors.push("Không có lối đi từ cửa tới ghế nào.");
  else {
    // Phục vụ phải đứng được cạnh bàn để bưng món
    const tables = new Map(layout.map((i) => [i.uid, i]));
    if (!seats.some((s) => pathToItem(g, start, tables.get(s.tableUid)!))) errors.push("Phục vụ không tới được bàn nào.");
  }
  return { ok: errors.length === 0, errors };
}

export function validateFloor2Layout(gridSize: number, layout: readonly PlacedItem[]): LayoutCheck {
  const errors: string[] = [];
  const floorAt = new Map<number, string>();
  const wallAt = new Map<number, string>();
  const uids = new Set<string>();
  for (const item of layout) {
    const def = defOf(item);
    if (!def) {
      errors.push("Có món đồ tầng 2 không còn trong danh mục.");
      continue;
    }
    if (def.kind === "door") errors.push("Cửa chính chỉ đặt ở tầng 1.");
    if (uids.has(item.uid)) errors.push("Một món đồ bị đặt hai lần ở tầng 2.");
    uids.add(item.uid);
    const cells = cellsOf(item, def);
    if (cells.some((c) => !inside(gridSize, c))) {
      errors.push(`${def.name} nằm ngoài sàn tầng 2.`);
      continue;
    }
    if (def.mount === "wall") {
      if (item.gx !== 0 && item.gy !== 0) errors.push(`${def.name} phải treo ở ô sát tường sau.`);
      const k = cellKey(item.gx, item.gy);
      if (wallAt.has(k)) errors.push("Hai bức tranh tầng 2 treo cùng một chỗ.");
      wallAt.set(k, item.uid);
      continue;
    }
    for (const c of cells) {
      const k = cellKey(c.gx, c.gy);
      if (floorAt.has(k)) errors.push(`${def.name} đang đè lên món khác ở tầng 2.`);
      floorAt.set(k, item.uid);
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

/** Đặt `item` vào layout (bỏ qua chính nó) có hợp lệ không: trong sàn, không đè, cửa ở mặt tiền, tranh sát tường */
export function placementOk(gridSize: number, layout: readonly PlacedItem[], item: PlacedItem): boolean {
  const def = defOf(item);
  if (!def) return false;
  const cells = cellsOf(item, def);
  if (cells.some((c) => !inside(gridSize, c))) return false;
  if (def.kind === "door" && item.gx !== 0) return false;
  const wall = def.mount === "wall";
  if (wall && item.gx !== 0 && item.gy !== 0) return false;
  const mine = new Set(cells.map((c) => cellKey(c.gx, c.gy)));
  for (const other of layout) {
    if (other.uid === item.uid) continue;
    const od = defOf(other);
    if (!od || (od.mount === "wall") !== wall) continue;
    if (cellsOf(other, od).some((c) => mine.has(cellKey(c.gx, c.gy)))) return false;
  }
  return true;
}

/** Ô trống đầu tiên đặt vừa món đồ (ưu tiên gần giữa sàn) */
export function firstFreeSpot(gridSize: number, layout: readonly PlacedItem[], item: PlacedItem): PlacedItem | null {
  const def = defOf(item);
  if (!def) return null;
  const cands: PlacedItem[] = [];
  for (let gx = 0; gx < gridSize; gx++)
    for (let gy = 0; gy < gridSize; gy++)
      for (const rot of [item.rot, ((item.rot + 1) % 4) as PlacedItem["rot"]]) cands.push({ ...item, gx, gy, rot });
  const mid = (gridSize - 1) / 2;
  cands.sort((a, b) => Math.abs(a.gx - mid) + Math.abs(a.gy - mid) - (Math.abs(b.gx - mid) + Math.abs(b.gy - mid)));
  return cands.find((c) => placementOk(gridSize, layout, c)) ?? null;
}
