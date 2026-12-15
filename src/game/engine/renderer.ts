import { Application, Container, Graphics, Sprite, Text, type TextStyleOptions, type Texture } from "pixi.js";
import { DEFAULT_EXTERIOR, EXTERIOR_ITEMS, FLOOR_TILES } from "../data/exterior";
import { FURNITURE } from "../data/furniture";
import { RECIPES } from "../data/recipes";
import { themeDef } from "../data/themes";
import type { ExteriorState, FurnitureDef, PlacedItem, RecipeDef, SimCustomer, SimStaff, ThemeDef } from "../data/types";
import { Chibi, lookKey, type CharacterLook } from "./characterRenderer";
import { staffBase } from "./look";
import { cellKey, cellsOf, footprint, gridToScreen, screenToGrid, zOf, type Cell } from "./iso";
import { seatsOf } from "./pathfinding";
import type { Simulation } from "./simulation";
import { dishTexture, hasFurnitureBackSprite, hasFurnitureSprite, preloadDishTextures, spriteTexture } from "./textures";

/** Goc nhin mo thoang kieu cutaway (an tuong lung/cot/mai/bien chan mat tien) */
const CUTAWAY_VIEW = true;

/** Vung luoi 6x6 cua Khu vuon vui ve (toa do o nguyen de bam trong/thu hoach sau nay) */
export const GARDEN_BOUNDS = { gx0: 1, gy0: -11, cols: 6, rows: 6 } as const;

export type FloorViewMode = "1" | "2" | "both";
export type DayNightMode = "auto" | "day" | "night";

export interface SceneSpec {
  gridSize: number;
  layout: readonly PlacedItem[];
  wallTheme: string;
  floorTheme: string;
  name: string;
  stars: number;
  litter: boolean;
  exterior?: ExteriorState;
  floors?: number;
  layoutFloor2?: readonly PlacedItem[];
  floorTiles?: Readonly<Record<string, string>>;
  floorTilesFloor2?: Readonly<Record<string, string>>;
}

export interface BuildOverlay {
  selectedUid: string | null;
  ghost: PlacedItem | null;
  ghostValid: boolean;
  activeFloor?: 1 | 2;
  paintTileId?: string | null;
}

export interface TapInfo {
  gx: number;
  gy: number;
  itemUid: string | null;
  staffId: string | null;
  pestId: number | null;
}

export interface RendererCallbacks {
  onTap: (t: TapInfo) => void;
  onDragStart?: (t: TapInfo) => boolean;
  onDragMove?: (cell: Cell) => void;
  onDragEnd?: (cell: Cell) => void;
  onPaintTile?: (cell: Cell) => void;
  onReward?: (kind: "coin" | "exp", x: number, y: number) => void;
}

interface Emitter {
  kind: "smoke" | "glow" | "bubbles" | "notes" | "candle" | "sparkle" | "spray" | "petals";
  x: number;
  y: number;
  seed: number;
  color: number;
}

const WALL_H = 100;
const FLOOR2_Z = 94;
const FLOOR2_WALL_H = 74;
const OUTLINE = 0x3f2e21;
const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const hex = (c: string) => parseInt(c.replace("#", ""), 16);
function shade(c: string | number, f: number) {
  const n = typeof c === "number" ? c : hex(c);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return (r << 16) | (g << 8) | b;
}

const P = (gx: number, gy: number, z = 0) => {
  const s = gridToScreen(gx, gy);
  return { x: s.x, y: s.y - z };
};

const flat = (...pts: { x: number; y: number }[]) => pts.flatMap((p) => [p.x, p.y]);

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function prism(g: Graphics, b: Box, z0: number, z1: number, top: string | number, side: string | number, alpha = 1) {
  const L0 = P(b.x, b.y + b.h, z0);
  const B0 = P(b.x + b.w, b.y + b.h, z0);
  const R0 = P(b.x + b.w, b.y, z0);
  const T1 = P(b.x, b.y, z1);
  const R1 = P(b.x + b.w, b.y, z1);
  const B1 = P(b.x + b.w, b.y + b.h, z1);
  const L1 = P(b.x, b.y + b.h, z1);
  const thin = Math.min(b.w, b.h) < 0.12;
  const line = { width: thin ? 0.6 : 1, color: OUTLINE, alpha: 0.45 * alpha };
  g.poly(flat(L1, B1, B0, L0)).fill({ color: shade(side, 0.86), alpha }).stroke(line);
  g.poly(flat(B1, R1, R0, B0)).fill({ color: shade(side, 0.66), alpha }).stroke(line);
  g.poly(flat(T1, R1, B1, L1)).fill({ color: shade(top, 1.07), alpha }).stroke(line);
  if (!thin && z1 - z0 >= 4) g.moveTo(L1.x, L1.y).lineTo(T1.x, T1.y).stroke({ width: 1, color: 0xffffff, alpha: 0.35 * alpha });
}

function rhombus(g: Graphics, b: Box, z: number, color: string | number, alpha = 1) {
  g.poly(flat(P(b.x, b.y, z), P(b.x + b.w, b.y, z), P(b.x + b.w, b.y + b.h, z), P(b.x, b.y + b.h, z))).fill({ color, alpha });
}

function ellipseAt(g: Graphics, gx: number, gy: number, z: number, rx: number, ry: number, color: string | number, alpha = 1) {
  const p = P(gx, gy, z);
  g.ellipse(p.x, p.y, rx, ry).fill({ color, alpha });
}

interface Piece {
  cell: Cell;
  box: (inset: number) => Box;
  edge: { x0: boolean; x1: boolean; y0: boolean; y1: boolean };
}

function piecesOf(item: PlacedItem, def: FurnitureDef): Piece[] {
  const cells = cellsOf(item, def);
  const own = new Set(cells.map((c) => cellKey(c.gx, c.gy)));
  return cells.map((c) => {
    const edge = {
      x0: !own.has(cellKey(c.gx - 1, c.gy)),
      x1: !own.has(cellKey(c.gx + 1, c.gy)),
      y0: !own.has(cellKey(c.gx, c.gy - 1)),
      y1: !own.has(cellKey(c.gx, c.gy + 1)),
    };
    return {
      cell: c,
      edge,
      box: (ins: number) => {
        const x0 = edge.x0 ? ins : 0;
        const x1 = edge.x1 ? ins : 0;
        const y0 = edge.y0 ? ins : 0;
        const y1 = edge.y1 ? ins : 0;
        return { x: c.gx + x0, y: c.gy + y0, w: 1 - x0 - x1, h: 1 - y0 - y1 };
      },
    };
  });
}

const HEIGHT: Record<FurnitureDef["style"], number> = {
  door: 90,
  stove: 34,
  stove_pro: 36,
  counter: 30,
  table_square: 26,
  table_round: 26,
  table_long: 26,
  chair: 32,
  chair_cushion: 32,
  chair_vip: 36,
  trash: 30,
  plant: 44,
  lamp: 60,
  painting: 0, window: 0,
  toilet: 70,
  lounge: 30,
  mat: 4,
  jukebox: 52,
  lantern: 58,
  aquarium: 46,
  trophy: 50,
  fountain: 50,
  peach_tree: 72,
  stage_vip: 10,
  stair: 68,
  divider: 54,
  fence: 24,
  pillar: 76,
  bookshelf: 62,
  fireplace: 58,
  fridge: 58,
  sofa_booth: 38,
  hedge: 34,
  palm: 74,
};

/* ───────── Món ăn ───────── */

export function drawDish(g: Graphics, x: number, y: number, r: RecipeDef | undefined, scale = 1) {
  const s = scale;
  if (!r) {
    g.ellipse(x, y, 9 * s, 4.5 * s).fill(0xffffff).stroke({ width: 1, color: 0xd6d3d1 });
    return;
  }
  switch (r.shape) {
    case "bowl":
      g.ellipse(x, y + 1 * s, 9 * s, 5 * s).fill(0xffffff).stroke({ width: 1, color: 0xd6d3d1 });
      g.poly([x - 9 * s, y, x + 9 * s, y, x + 6 * s, y + 7 * s, x - 6 * s, y + 7 * s]).fill(0xf5f5f4);
      g.ellipse(x, y, 8 * s, 3.6 * s).fill(hex(r.color));
      g.circle(x - 3 * s, y - 0.5 * s, 2 * s).fill(hex(r.accent));
      g.circle(x + 3 * s, y, 1.6 * s).fill(0x16a34a);
      break;
    case "glass":
      g.ellipse(x + 6 * s, y + 6 * s, 6 * s, 2.5 * s).fill(0x78350f);
      g.roundRect(x - 4 * s, y - 8 * s, 8 * s, 13 * s, 2 * s).fill({ color: 0xffffff, alpha: 0.9 });
      g.roundRect(x - 3 * s, y - 4 * s, 6 * s, 8 * s, 1.5 * s).fill(hex(r.color));
      g.circle(x + 2 * s, y - 7 * s, 2.2 * s).fill(hex(r.accent));
      break;
    case "pot":
      g.ellipse(x, y + 4 * s, 10 * s, 4 * s).fill(0x44403c);
      g.roundRect(x - 9 * s, y - 3 * s, 18 * s, 8 * s, 3 * s).fill(0x57534e);
      g.ellipse(x, y - 3 * s, 9 * s, 3.6 * s).fill(hex(r.color));
      g.circle(x - 3 * s, y - 3 * s, 1.8 * s).fill(hex(r.accent));
      g.circle(x + 3 * s, y - 2.5 * s, 1.6 * s).fill(0xfef3c7);
      break;
    case "roll":
      g.ellipse(x, y + 1 * s, 10 * s, 5 * s).fill(0xffffff).stroke({ width: 1, color: 0xd6d3d1 });
      for (const dx of [-5, 0, 5]) {
        g.roundRect(x + (dx - 2.2) * s, y - 4 * s, 4.4 * s, 8 * s, 2 * s).fill(hex(r.color));
        g.circle(x + dx * s, y - 1 * s, 1.3 * s).fill(hex(r.accent));
      }
      break;
    default:
      g.ellipse(x, y + 1 * s, 10 * s, 5 * s).fill(0xffffff).stroke({ width: 1, color: 0xd6d3d1 });
      g.ellipse(x, y, 7 * s, 3.4 * s).fill(hex(r.color));
      g.ellipse(x + 2 * s, y - 0.5 * s, 3 * s, 1.6 * s).fill(hex(r.accent));
  }
}

function drawDirtyPlate(g: Graphics, x: number, y: number) {
  g.ellipse(x, y, 9, 4.5).fill(0xf5f5f4).stroke({ width: 1, color: 0xa8a29e });
  g.circle(x - 3, y - 1, 1.6).fill(0x92400e);
  g.circle(x + 2, y + 1, 1.2).fill(0x78716c);
  g.circle(x + 4, y - 1, 0.9).fill(0x92400e);
}

function drawCoin(g: Graphics, x: number, y: number, r = 6) {
  g.circle(x, y, r).fill(0xfacc15).stroke({ width: 1.5, color: 0xb45309 });
  g.circle(x, y, r * 0.55).stroke({ width: 1, color: 0xca8a04 });
}

function drawSpark(g: Graphics, x: number, y: number, r: number, color: number, alpha = 1) {
  g.poly([x, y - r, x + r * 0.28, y - r * 0.28, x + r, y, x + r * 0.28, y + r * 0.28, x, y + r, x - r * 0.28, y + r * 0.28, x - r, y, x - r * 0.28, y - r * 0.28]).fill({ color, alpha });
}

function drawCrown(g: Graphics, x: number, y: number, s = 1) {
  g.poly([x - 7 * s, y + 4 * s, x - 8 * s, y - 4 * s, x - 3.5 * s, y, x, y - 6 * s, x + 3.5 * s, y, x + 8 * s, y - 4 * s, x + 7 * s, y + 4 * s]).fill(0xfacc15).stroke({ width: 1.2, color: 0xa16207 });
  g.circle(x, y + 1.5 * s, 1.3 * s).fill(0xe11d48);
}

function drawStar(g: Graphics, x: number, y: number, r = 7, color = 0xe11d48) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(Math.round((x + Math.cos(a) * rr) * 100) / 100, Math.round((y + Math.sin(a) * rr) * 100) / 100);
  }
  g.poly(pts).fill(color);
}

/* ───────── Nội thất 2.5D ───────── */

function drawStove(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const pro = def.style === "stove_pro";
  const b = pc.box(0.08);
  prism(g, b, zOff, zOff + 30, def.colors.top, def.colors.main);
  const d0 = P(b.x + b.w, b.y + b.h * 0.2, zOff + 22);
  const d1 = P(b.x + b.w, b.y + b.h * 0.8, zOff + 22);
  const d2 = P(b.x + b.w, b.y + b.h * 0.8, zOff + 6);
  const d3 = P(b.x + b.w, b.y + b.h * 0.2, zOff + 6);
  g.poly(flat(d0, d1, d2, d3)).fill(pro ? 0x334155 : 0x57534e);
  g.poly(flat(d0, d1, d2, d3)).stroke({ width: 1, color: pro ? 0x94a3b8 : 0x292524 });
  for (const t of [0.3, 0.7]) {
    const k = P(b.x + b.w * t, b.y + b.h, zOff + 24);
    g.circle(k.x, k.y + 2, 2).fill(hex(def.colors.accent));
  }
  for (const [u, v] of [[0.32, 0.5], [0.7, 0.5]]) {
    ellipseAt(g, b.x + b.w * u, b.y + b.h * v, zOff + 30, 7, 3.5, 0x1c1917);
    ellipseAt(g, b.x + b.w * u, b.y + b.h * v, zOff + 30, 4, 2, 0x57534e);
  }
  if (pro) {
    const t0 = P(b.x, b.y, zOff + 30);
    const t1 = P(b.x + b.w, b.y, zOff + 30);
    g.poly(flat(t0, t1, P(b.x + b.w, b.y, zOff + 42), P(b.x, b.y, zOff + 42))).fill(0x94a3b8);
  }
}

function drawCounter(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.1);
  prism(g, b, zOff, zOff + 26, def.colors.top, def.colors.main);
  const e0 = P(b.x, b.y + b.h, zOff + 26);
  const e1 = P(b.x + b.w, b.y + b.h, zOff + 26);
  g.moveTo(e0.x, e0.y + 3).lineTo(e1.x, e1.y + 3).stroke({ width: 2, color: hex(def.colors.accent), alpha: 0.6 });
}

function drawTable(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.14);
  const legColor = shade(def.colors.main, 0.8);
  if (def.style === "table_round") {
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    prism(g, { x: c.x - 0.06, y: c.y - 0.06, w: 0.12, h: 0.12 }, zOff, zOff + 20, legColor, def.colors.main);
    ellipseAt(g, c.x, c.y, zOff, 12, 5, 0x000000, 0.12);
    ellipseAt(g, c.x, c.y, zOff + 18, 26, 13, shade(def.colors.top, 0.82));
    ellipseAt(g, c.x, c.y, zOff + 22, 26, 13, def.colors.top);
    ellipseAt(g, c.x, c.y, zOff + 22, 26, 13, 0xffffff, 0.15);
    const p = P(c.x, c.y, zOff + 22);
    g.ellipse(p.x, p.y, 26, 13).stroke({ width: 1.5, color: hex(def.colors.accent), alpha: 0.5 });
    return;
  }
  const legs: [number, number][] = [];
  if (pc.edge.x0 && pc.edge.y0) legs.push([b.x + 0.04, b.y + 0.04]);
  if (pc.edge.x1 && pc.edge.y0) legs.push([b.x + b.w - 0.12, b.y + 0.04]);
  if (pc.edge.x0 && pc.edge.y1) legs.push([b.x + 0.04, b.y + b.h - 0.12]);
  if (pc.edge.x1 && pc.edge.y1) legs.push([b.x + b.w - 0.12, b.y + b.h - 0.12]);
  for (const [x, y] of legs) prism(g, { x, y, w: 0.08, h: 0.08 }, zOff, zOff + 20, legColor, def.colors.main);
  prism(g, b, zOff + 20, zOff + 25, def.colors.top, def.colors.main);
  if (def.style === "table_long") {
    const r = { x: b.x + (pc.edge.x0 ? 0.08 : 0), y: b.y + b.h * 0.32, w: b.w - (pc.edge.x0 ? 0.08 : 0) - (pc.edge.x1 ? 0.08 : 0), h: b.h * 0.36 };
    rhombus(g, r, zOff + 25.2, def.colors.accent, 0.85);
  }
}

function drawChair(g: Graphics, def: FurnitureDef, pc: Piece, dir: Cell, zOff = 0) {
  const b = pc.box(0.24);
  const vip = def.style === "chair_vip";
  const legColor = shade(def.colors.main, 0.75);
  for (const [x, y] of [[b.x, b.y], [b.x + b.w - 0.06, b.y], [b.x, b.y + b.h - 0.06], [b.x + b.w - 0.06, b.y + b.h - 0.06]])
    prism(g, { x, y, w: 0.06, h: 0.06 }, zOff, zOff + 12, legColor, def.colors.main);
  prism(g, b, zOff + 12, zOff + (vip ? 17 : 15), def.colors.top, def.colors.main);
  const cx = pc.cell.gx + 0.5;
  const cy = pc.cell.gy + 0.5;
  const back: Box =
    dir.gx !== 0
      ? { x: cx - dir.gx * 0.27 - 0.04, y: b.y, w: 0.08, h: b.h }
      : { x: b.x, y: cy - dir.gy * 0.27 - 0.04, w: b.w, h: 0.08 };
  prism(g, back, zOff + 14, zOff + (vip ? 38 : 32), def.colors.top, def.style === "chair" ? def.colors.main : def.colors.top);
  if (vip) {
    const t = P(back.x + back.w / 2, back.y + back.h / 2, zOff + 38);
    g.circle(t.x, t.y, 2.5).fill(hex(def.colors.accent));
  }
}

function drawTrash(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.16);
  prism(g, b, zOff, zOff + 24, 0xe7e5e4, def.colors.main);
  rhombus(g, { x: b.x + 0.1, y: b.y + 0.1, w: b.w - 0.2, h: b.h - 0.2 }, zOff + 24.5, 0x93c5fd);
  rhombus(g, { x: b.x + 0.14, y: b.y + 0.14, w: b.w - 0.28, h: b.h - 0.28 }, zOff + 24.6, 0xbfdbfe);
  const f = P(b.x + 0.15, b.y + 0.15, zOff + 24);
  g.moveTo(f.x, f.y).lineTo(f.x, f.y - 12).lineTo(f.x + 8, f.y - 10).stroke({ width: 2.5, color: 0x78716c });
  const s0 = P(b.x, b.y + b.h, zOff + 12);
  const s1 = P(b.x + b.w, b.y + b.h, zOff + 12);
  g.moveTo(s0.x, s0.y).lineTo(s1.x, s1.y).stroke({ width: 2, color: hex(def.colors.accent) });
}

function drawPlant(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.3);
  prism(g, b, zOff, zOff + 14, shade(def.colors.main, 0.6), def.colors.main);
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const leaf = [[0, 0, 30, 12], [-0.12, 0.05, 24, 9], [0.12, -0.05, 25, 9], [0.05, 0.12, 22, 8], [-0.05, -0.12, 36, 8], [0, 0, 40, 7]];
  leaf.forEach(([dx, dy, z, r], i) => {
    const p = P(c.x + dx, c.y + dy, zOff + z);
    g.circle(p.x, p.y, r).fill(i % 2 ? hex(def.colors.accent) : hex(def.colors.top));
  });
}

function drawLamp(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const c = { x: pc.cell.gx + 0.5, y: pc.cell.gy + 0.5 };
  ellipseAt(g, c.x, c.y, zOff, 10, 5, hex(def.colors.main));
  const bot = P(c.x, c.y, zOff + 2);
  const top = P(c.x, c.y, zOff + 46);
  g.moveTo(bot.x, bot.y).lineTo(top.x, top.y).stroke({ width: 2.5, color: hex(def.colors.main) });
  const s = P(c.x, c.y, zOff + 44);
  g.circle(s.x, s.y + 2, 22).fill({ color: hex(def.colors.accent), alpha: 0.14 });
  g.poly([s.x - 13, s.y + 2, s.x + 13, s.y + 2, s.x + 8, s.y - 14, s.x - 8, s.y - 14]).fill(hex(def.colors.top));
  g.poly([s.x - 13, s.y + 2, s.x + 13, s.y + 2, s.x + 8, s.y - 14, s.x - 8, s.y - 14]).stroke({ width: 1, color: hex(def.colors.accent) });
}

function drawPainting(g: Graphics, def: FurnitureDef, item: PlacedItem, zOff = 0) {
  const onRight = item.gy === 0;
  const topZ = zOff > 0 ? zOff + 64 : 82;
  const botZ = zOff > 0 ? zOff + 32 : 44;
  const pt = (t: number, z: number) => (onRight ? P(item.gx + t, 0, z) : P(0, item.gy + t, z));
  const frame = flat(pt(0.12, topZ), pt(0.88, topZ), pt(0.88, botZ), pt(0.12, botZ));
  g.poly(frame).fill(hex(def.colors.main));
  const inner = flat(pt(0.18, topZ - 4), pt(0.82, topZ - 4), pt(0.82, botZ + 4), pt(0.18, botZ + 4));
  g.poly(inner).fill(hex(def.colors.top));
  g.poly(flat(pt(0.18, botZ + 4), pt(0.4, botZ + 18), pt(0.6, botZ + 10), pt(0.82, botZ + 20), pt(0.82, botZ + 4))).fill(hex(def.colors.accent));
  const sun = pt(0.66, topZ - 12);
  g.circle(sun.x, sun.y, 3.5).fill(0xfde047);
}

function drawWallWindow(g: Graphics, def: FurnitureDef, item: PlacedItem, zOff = 0, night = false) {
  const onRight = item.gy === 0;
  const center = onRight ? item.gx + 0.5 : item.gy + 0.5;
  const hw = 0.48;
  const botZ = zOff + 36;
  const topZ = zOff + 74;
  const pt = (t: number, z: number) => (onRight ? P(t, 0, z) : P(0, t, z));
  const frameCol = hex(def.colors.main);
  const glassCol = night ? 0xfef08a : hex(def.colors.top);
  const accentCol = hex(def.colors.accent);

  // Vien khung cua so
  g.poly(flat(pt(center - hw, topZ), pt(center + hw, topZ), pt(center + hw, botZ), pt(center - hw, botZ)))
    .fill(frameCol)
    .stroke({ width: 1.2, color: OUTLINE, alpha: 0.45 });
  // Mat kinh
  g.poly(flat(pt(center - hw + 0.08, topZ - 4), pt(center + hw - 0.08, topZ - 4), pt(center + hw - 0.08, botZ + 4), pt(center - hw + 0.08, botZ + 4)))
    .fill(glassCol);
  // Banh kinh phan chieu nhe phia tren
  g.poly(flat(pt(center - hw + 0.08, topZ - 4), pt(center + hw - 0.08, topZ - 4), pt(center + hw - 0.08, topZ - 11), pt(center - hw + 0.08, topZ - 11)))
    .fill({ color: accentCol, alpha: night ? 0.08 : 0.18 });
  // Thanh chia o giua
  const m0 = pt(center, topZ - 4);
  const m1 = pt(center, botZ + 4);
  g.moveTo(m0.x, m0.y).lineTo(m1.x, m1.y).stroke({ width: 1.5, color: frameCol });
}

function drawDoor(g: Graphics, def: FurnitureDef, pc: Piece, doorStyleId = "door_wood_double", openAmount = 0) {
  const { gx, gy } = pc.cell;
  const ext = EXTERIOR_ITEMS[doorStyleId];
  const matCol = ext ? hex(ext.colors.accent) : hex(def.colors.accent);
  const frameCol = ext ? hex(ext.colors.main) : hex(def.colors.main);
  const leafCol = ext ? hex(ext.colors.top) : hex(def.colors.top);

  const isTorii = doorStyleId === "door_torii_jp_gem";
  const isVintage = doorStyleId === "door_arch_vintage";
  const isCrystal = doorStyleId === "door_crystal_arch_gem";
  const isGlass = doorStyleId === "door_glass_modern";
  const isArch = isVintage || isCrystal;

  // Tham chao khach det vien 2 lop ngay truoc cua
  const matOuter = isCrystal ? 0x991b1b : isGlass ? 0x334155 : shade(matCol, 0.72);
  const matInner = isCrystal ? 0xdc2626 : isGlass ? 0x64748b : shade(matCol, 1.08);
  rhombus(g, { x: gx + 0.13, y: gy + 0.13, w: 0.64, h: 0.74 }, 0.4, OUTLINE, 0.2);
  rhombus(g, { x: gx + 0.12, y: gy + 0.12, w: 0.64, h: 0.74 }, 0.6, matOuter, 0.96);
  rhombus(g, { x: gx + 0.18, y: gy + 0.18, w: 0.52, h: 0.62 }, 0.8, matInner, 0.96);
  rhombus(g, { x: gx + 0.25, y: gy + 0.26, w: 0.38, h: 0.46 }, 0.95, shade(matInner, 1.12), 0.7);

  // Bac nguong cua ap chan tuong
  prism(g, { x: gx, y: gy + 0.04, w: 0.12, h: 0.92 }, 0, 2.5, shade(frameCol, 1.15), shade(frameCol, 0.82));

  const xW = gx + 0.02;
  const y0 = gy + 0.03;
  const y1 = gy + 0.97;
  const iy0 = gy + 0.13;
  const iy1 = gy + 0.87;
  const H = 74;
  const iH = 66;
  const wallPoly = (ya: number, yb: number, z0: number, z1: number, x = xW) =>
    flat(P(x, ya, z0), P(x, yb, z0), P(x, yb, z1), P(x, ya, z1));

  // Khung nen ngoai ap tuong
  g.poly(wallPoly(y0, y1, 0, H, gx + 0.015))
    .fill(shade(frameCol, 0.86))
    .stroke({ width: 1.5, color: OUTLINE, alpha: 0.88 });

  // Khoang cua mo sang ben trong (hien ro khi 2 canh mo vao trong)
  g.poly(wallPoly(iy0, iy1, 2, iH, gx + 0.02))
    .fill(isCrystal ? 0xe0f2fe : 0xfef3c7)
    .stroke({ width: 1.1, color: OUTLINE, alpha: 0.55 });
  g.poly(wallPoly(iy0, iy1, iH - 12, iH, gx + 0.022)).fill({ color: 0xffffff, alpha: 0.35 });

  // Hai tru doc noi khoi 3D hai ben khung cua
  const pillarW = 0.095;
  const pillarTop = shade(frameCol, 1.18);
  const pillarSide = isTorii ? 0xb91c1c : frameCol;
  prism(g, { x: gx, y: y0, w: pillarW, h: 0.10 }, 2, H - 4, pillarTop, pillarSide);
  prism(g, { x: gx, y: y1 - 0.10, w: pillarW, h: 0.10 }, 2, H - 4, pillarTop, pillarSide);

  // Chan de tru
  const baseCol = isTorii ? 0x1c1917 : shade(frameCol, 0.72);
  prism(g, { x: gx, y: y0 - 0.01, w: pillarW + 0.015, h: 0.12 }, 0, 7, shade(baseCol, 1.1), baseCol);
  prism(g, { x: gx, y: y1 - 0.11, w: pillarW + 0.015, h: 0.12 }, 0, 7, shade(baseCol, 1.1), baseCol);

  // Phao ngang dinh cua theo tung phong cach
  if (isTorii) {
    prism(g, { x: gx - 0.01, y: gy - 0.04, w: 0.13, h: 1.08 }, H - 8, H - 2, 0xdc2626, 0x991b1b);
    prism(g, { x: gx - 0.02, y: gy - 0.10, w: 0.15, h: 1.20 }, H - 2, H + 4, 0x292524, 0x1c1917);
    const badge = P(gx + 0.10, gy + 0.5, H - 4);
    g.circle(badge.x, badge.y, 4.2).fill(0xfacc15).stroke({ width: 1.2, color: OUTLINE });
  } else {
    const lintelTop = isCrystal ? 0xfde047 : isGlass ? 0x475569 : shade(frameCol, 1.25);
    const lintelSide = isCrystal ? 0x1e3a8a : isGlass ? 0x1e293b : frameCol;
    prism(g, { x: gx - 0.01, y: gy - 0.02, w: 0.13, h: 1.04 }, H - 5, H + 1.5, lintelTop, lintelSide);
  }

  // Vom trang tri & o kinh quat tren dinh cho Cua vom / Pha le
  if (isArch) {
    const archCenter = P(gx + 0.06, gy + 0.5, H + 1);
    const outerR = 13.5;
    const innerR = 8.5;
    const trimCol = isCrystal ? 0xfacc15 : shade(matCol, 1.05);
    const glassCol = isCrystal ? 0xbae6fd : 0xfde68a;
    g.ellipse(archCenter.x, archCenter.y, outerR, outerR * 0.72)
      .fill(frameCol)
      .stroke({ width: 1.5, color: OUTLINE, alpha: 0.85 });
    g.ellipse(archCenter.x, archCenter.y + 1, innerR, innerR * 0.65)
      .fill(glassCol)
      .stroke({ width: 1.2, color: trimCol });
    // Nan re quat trong o kinh vom
    g.moveTo(archCenter.x, archCenter.y + 5).lineTo(archCenter.x, archCenter.y - 4.5).stroke({ width: 1.1, color: trimCol });
    g.moveTo(archCenter.x, archCenter.y + 5).lineTo(archCenter.x - 6, archCenter.y - 1).stroke({ width: 1.0, color: trimCol });
    g.moveTo(archCenter.x, archCenter.y + 5).lineTo(archCenter.x + 6, archCenter.y - 1).stroke({ width: 1.0, color: trimCol });
    // Huy hieu dinh vom
    g.circle(archCenter.x, archCenter.y - 9, 3.2).fill(trimCol).stroke({ width: 1.1, color: OUTLINE });
  } else if (!isTorii && !isGlass) {
    // O den hieu nho tren dinh cua go co dien
    const lampPos = P(gx + 0.10, gy + 0.5, H + 4);
    g.circle(lampPos.x, lampPos.y, 3.8).fill(0xfef08a).stroke({ width: 1.1, color: OUTLINE });
    g.circle(lampPos.x, lampPos.y, 1.8).fill(0xffffff);
  }

  void openAmount; // Hai canh cua duoc ve dong trong redrawDynamic()
}

function drawToilet(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.06);
  prism(g, b, zOff, zOff + 64, def.colors.top, def.colors.main);
  const d = (u: number, z: number) => P(b.x + b.w * u, b.y + b.h, zOff + z);
  g.poly(flat(d(0.22, 52), d(0.78, 52), d(0.78, 2), d(0.22, 2))).fill(hex(def.colors.top));
  g.poly(flat(d(0.22, 52), d(0.78, 52), d(0.78, 2), d(0.22, 2))).stroke({ width: 1.5, color: hex(def.colors.accent) });
  const k = d(0.7, 26);
  g.circle(k.x, k.y, 1.8).fill(0xfde047);
}

function drawLounge(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.12);
  prism(g, b, zOff, zOff + 14, shade(def.colors.main, 0.8), def.colors.accent);
  prism(g, b, zOff + 14, zOff + 20, def.colors.top, def.colors.main);
  if (pc.edge.x0 || pc.edge.y0) {
    const back: Box = pc.edge.x0 && !pc.edge.x1 ? { x: b.x, y: b.y, w: 0.14, h: b.h } : { x: b.x, y: b.y, w: b.w, h: 0.14 };
    prism(g, back, zOff + 20, zOff + 36, def.colors.top, def.colors.main);
  }
}

function drawMat(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.05);
  rhombus(g, b, zOff + 0.6, def.colors.main);
  rhombus(g, { x: b.x + 0.1, y: b.y + 0.1, w: b.w - 0.2, h: b.h - 0.2 }, zOff + 0.7, def.colors.accent);
  const c = P(b.x + b.w / 2, b.y + b.h / 2, zOff + 1);
  drawStar(g, c.x, c.y, 8, hex(def.colors.top));
}

function drawJukebox(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.18);
  prism(g, b, zOff, zOff + 40, def.colors.top, def.colors.main);
  const f = (u: number, z: number) => P(b.x + b.w * u, b.y + b.h, zOff + z);
  const top = f(0.5, 46);
  g.ellipse(top.x, top.y, 15, 9).fill(hex(def.colors.top));
  g.ellipse(top.x, top.y, 11, 6).fill(hex(def.colors.accent));
  g.poly(flat(f(0.15, 30), f(0.85, 30), f(0.85, 18), f(0.15, 18))).fill(0x1c1917);
}

function drawLantern(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const c = { x: pc.cell.gx + 0.5, y: pc.cell.gy + 0.5 };
  ellipseAt(g, c.x, c.y, zOff, 9, 4.5, hex(def.colors.main));
  const bot = P(c.x, c.y, zOff + 2);
  const top = P(c.x, c.y, zOff + 52);
  g.moveTo(bot.x, bot.y).lineTo(top.x, top.y).stroke({ width: 2.5, color: hex(def.colors.main) });
  g.moveTo(top.x, top.y).lineTo(top.x + 10, top.y).stroke({ width: 2, color: hex(def.colors.main) });
  const l = { x: top.x + 10, y: top.y + 14 };
  g.circle(l.x, l.y, 16).fill({ color: hex(def.colors.accent), alpha: 0.16 });
  g.ellipse(l.x, l.y, 9, 11).fill(hex(def.colors.top));
  g.rect(l.x - 4, l.y - 13, 8, 3).fill(hex(def.colors.accent));
  g.rect(l.x - 4, l.y + 10, 8, 3).fill(hex(def.colors.accent));
}

function drawAquarium(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.1);
  prism(g, b, zOff, zOff + 18, def.colors.main, def.colors.main);
  prism(g, b, zOff + 18, zOff + 44, def.colors.top, def.colors.top, 0.55);
  rhombus(g, b, zOff + 44, 0x0ea5e9, 0.5);
  const w = P(b.x + b.w * 0.3, b.y + b.h, zOff + 20);
  g.moveTo(w.x, w.y).quadraticCurveTo(w.x + 3, w.y - 8, w.x - 1, w.y - 14).stroke({ width: 2, color: 0x16a34a });
}

function drawFish(g: Graphics, def: FurnitureDef, pc: Piece, t: number, zOff = 0) {
  const b = pc.box(0.1);
  const seed = pc.cell.gx * 3 + pc.cell.gy;
  for (let i = 0; i < 2; i++) {
    const u = (Math.sin(t * 0.8 + seed + i * 2) + 1) / 2;
    const p = P(b.x + b.w * (0.2 + u * 0.6), b.y + b.h, zOff + 26 + i * 9);
    const dir = Math.cos(t * 0.8 + seed + i * 2) > 0 ? 1 : -1;
    const color = hex(i ? "#fde047" : def.colors.accent);
    g.ellipse(p.x, p.y, 4, 2.4).fill(color);
    g.poly([p.x - dir * 4, p.y, p.x - dir * 7, p.y - 2.5, p.x - dir * 7, p.y + 2.5]).fill(color);
  }
}

function drawTrophy(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.26);
  prism(g, b, zOff, zOff + 16, shade(def.colors.main, 1.2), def.colors.main);
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const base = P(c.x, c.y, zOff + 16);
  const gold = hex(def.colors.top);
  g.roundRect(base.x - 7, base.y - 5, 14, 5, 1.5).fill(shade(gold, 0.8)).stroke({ width: 1, color: OUTLINE, alpha: 0.5 });
  g.rect(base.x - 1.6, base.y - 13, 3.2, 8).fill(shade(gold, 0.85));
  const cup = { x: base.x, y: base.y - 22 };
  g.poly([cup.x - 10, cup.y - 10, cup.x + 10, cup.y - 10, cup.x + 6, cup.y + 6, cup.x - 6, cup.y + 6]).fill(gold).stroke({ width: 1, color: OUTLINE, alpha: 0.55 });
  drawStar(g, cup.x + 1, cup.y - 1, 4, 0xfef9c3);
}

function drawFountain(g: Graphics, def: FurnitureDef, pc: Piece, center: { x: number; y: number }, zOff = 0) {
  const b = pc.box(0.08);
  prism(g, b, zOff, zOff + 12, def.colors.main, def.colors.main);
  const inner: Box = { x: b.x + (pc.edge.x0 ? 0.1 : 0), y: b.y + (pc.edge.y0 ? 0.1 : 0), w: b.w - (pc.edge.x0 ? 0.1 : 0) - (pc.edge.x1 ? 0.1 : 0), h: b.h - (pc.edge.y0 ? 0.1 : 0) - (pc.edge.y1 ? 0.1 : 0) };
  rhombus(g, inner, zOff + 12.2, def.colors.accent, 0.85);
  if (Math.abs(pc.cell.gx + 1 - center.x) < 0.01 && Math.abs(pc.cell.gy + 1 - center.y) < 0.01) {
    prism(g, { x: center.x - 0.12, y: center.y - 0.12, w: 0.24, h: 0.24 }, zOff + 12, zOff + 34, def.colors.top, def.colors.main);
    ellipseAt(g, center.x, center.y, zOff + 34, 18, 8, shade(def.colors.main, 0.9));
    ellipseAt(g, center.x, center.y, zOff + 35, 15, 6.5, def.colors.accent);
  }
}

function drawPeachTree(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.28);
  prism(g, b, zOff, zOff + 14, 0xfacc15, 0xb91c1c);
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const root = P(c.x, c.y, zOff + 14);
  const trunk = hex(def.colors.main);
  g.moveTo(root.x, root.y).quadraticCurveTo(root.x - 6, root.y - 20, root.x - 2, root.y - 36).stroke({ width: 3.4, color: trunk });
  const blossoms: [number, number, number][] = [[-14, -52, 0], [-8, -46, 1], [-3, -40, 0], [4, -36, 1], [12, -44, 0], [8, -52, 1], [-2, -56, 0]];
  for (const [dx, dy, k] of blossoms) {
    g.circle(root.x + dx, root.y + dy, 4).fill(k ? hex(def.colors.accent) : hex(def.colors.top));
    g.circle(root.x + dx, root.y + dy, 1.3).fill(0xfde047);
  }
}

function drawStageVip(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const c = { x: pc.cell.gx + 0.5, y: pc.cell.gy + 0.5 };
  ellipseAt(g, c.x, c.y, zOff, 30, 15, shade(def.colors.main, 0.7));
  ellipseAt(g, c.x, c.y, zOff + 4, 30, 15, def.colors.main);
  ellipseAt(g, c.x, c.y, zOff + 5, 26, 13, def.colors.top);
  const p = P(c.x, c.y, zOff + 5);
  drawStar(g, p.x, p.y, 9, hex(def.colors.accent));
}

function drawStair(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.04);
  const stepBase = pc.edge.x0 ? 0 : 34;
  for (let i = 0; i < 4; i++) {
    const z0 = zOff + stepBase + i * 8;
    prism(g, { x: b.x + (i * b.w) / 4, y: b.y, w: b.w / 4, h: b.h }, Math.max(zOff, z0 - 8), z0 + 8, def.colors.top, def.colors.main);
  }
  if (pc.edge.y1) {
    const a = P(b.x, b.y + b.h, zOff + stepBase + 26);
    const c = P(b.x + b.w, b.y + b.h, zOff + stepBase + 58);
    g.moveTo(a.x, a.y).lineTo(c.x, c.y).stroke({ width: 3.4, color: hex(def.colors.main) });
    g.moveTo(a.x, a.y - 1).lineTo(c.x, c.y - 1).stroke({ width: 1.2, color: hex(def.colors.accent), alpha: 0.8 });
  }
}

function drawDivider(g: Graphics, def: FurnitureDef, pc: Piece, rot: number, zOff = 0) {
  const horiz = rot % 2 === 0;
  const b: Box = horiz ? { x: pc.cell.gx + 0.04, y: pc.cell.gy + 0.42, w: 0.92, h: 0.16 } : { x: pc.cell.gx + 0.42, y: pc.cell.gy + 0.04, w: 0.16, h: 0.92 };
  prism(g, b, zOff, zOff + 50, def.colors.main, def.colors.main);
  const inner: Box = horiz ? { x: b.x + 0.08, y: b.y + 0.03, w: b.w - 0.16, h: b.h - 0.06 } : { x: b.x + 0.03, y: b.y + 0.08, w: b.w - 0.06, h: b.h - 0.16 };
  prism(g, inner, zOff + 8, zOff + 44, def.colors.top, def.colors.top, 0.92);
}

function drawFence(g: Graphics, def: FurnitureDef, pc: Piece, rot: number, zOff = 0) {
  const horiz = rot % 2 === 0;
  const b: Box = horiz ? { x: pc.cell.gx + 0.04, y: pc.cell.gy + 0.44, w: 0.92, h: 0.12 } : { x: pc.cell.gx + 0.44, y: pc.cell.gy + 0.04, w: 0.12, h: 0.92 };
  prism(g, { x: b.x, y: b.y, w: 0.12, h: 0.12 }, zOff, zOff + 22, def.colors.top, def.colors.main);
  prism(g, { x: b.x + b.w - 0.12, y: b.y + b.h - 0.12, w: 0.12, h: 0.12 }, zOff, zOff + 22, def.colors.top, def.colors.main);
  prism(g, b, zOff + 6, zOff + 10, def.colors.top, def.colors.main);
  prism(g, b, zOff + 15, zOff + 19, def.colors.top, def.colors.main);
}

function drawPillar(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  prism(g, pc.box(0.14), zOff, zOff + 10, def.colors.top, def.colors.main);
  prism(g, pc.box(0.24), zOff + 10, zOff + 62, def.colors.top, def.colors.main);
  prism(g, pc.box(0.12), zOff + 62, zOff + 72, def.colors.top, def.colors.main);
  const p = P(pc.cell.gx + 0.5, pc.cell.gy + 0.5, zOff + 58);
  for (const dx of [-6, 0, 6]) g.circle(p.x + dx, p.y + 4, 3.2).fill(hex(def.colors.accent));
}

function drawBookshelf(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.12);
  prism(g, b, zOff, zOff + 56, def.colors.top, def.colors.main);
  const cols = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xa855f7];
  for (const z of [14, 28, 42]) {
    for (let k = 0; k < 4; k++) {
      const u0 = 0.12 + k * 0.2;
      const a = P(b.x + b.w * u0, b.y + b.h, zOff + z);
      const c = P(b.x + b.w * (u0 + 0.16), b.y + b.h, zOff + z + 10);
      g.poly([a.x, a.y, c.x, a.y + (c.y - a.y) * 0.2, c.x, c.y, a.x, c.y - (c.y - a.y) * 0.2]).fill(cols[(k + z) % cols.length]);
    }
  }
}

function drawFireplace(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.1);
  prism(g, b, zOff, zOff + 44, def.colors.top, def.colors.main);
  prism(g, { x: b.x - 0.03, y: b.y - 0.03, w: b.w + 0.06, h: b.h + 0.06 }, zOff + 44, zOff + 50, def.colors.top, def.colors.top);
  const f0 = P(b.x + b.w * 0.24, b.y + b.h, zOff + 2);
  const f1 = P(b.x + b.w * 0.76, b.y + b.h, zOff + 2);
  const f2 = P(b.x + b.w * 0.76, b.y + b.h, zOff + 26);
  const f3 = P(b.x + b.w * 0.24, b.y + b.h, zOff + 26);
  g.poly(flat(f0, f1, f2, f3)).fill(0x1c1917);
  const mid = P(b.x + b.w * 0.5, b.y + b.h, zOff + 8);
  g.poly([mid.x - 7, mid.y + 2, mid.x + 7, mid.y + 2, mid.x, mid.y - 14]).fill(hex(def.colors.accent));
  g.poly([mid.x - 4, mid.y + 2, mid.x + 4, mid.y + 2, mid.x, mid.y - 8]).fill(0xfde047);
}

function drawFridge(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.12);
  prism(g, b, zOff, zOff + 54, def.colors.main, def.colors.main);
  const d0 = P(b.x + b.w * 0.14, b.y + b.h, zOff + 12);
  const d1 = P(b.x + b.w * 0.86, b.y + b.h, zOff + 12);
  const d2 = P(b.x + b.w * 0.86, b.y + b.h, zOff + 48);
  const d3 = P(b.x + b.w * 0.14, b.y + b.h, zOff + 48);
  g.poly(flat(d0, d1, d2, d3)).fill(hex(def.colors.top)).stroke({ width: 1.4, color: 0xf8fafc });
  for (const [u, z, col] of [[0.3, 38, 0xef4444], [0.55, 38, 0x22c55e], [0.7, 38, 0xf59e0b], [0.35, 24, 0x3b82f6], [0.65, 24, 0xec4899]] as const) {
    const p = P(b.x + b.w * u, b.y + b.h, zOff + z);
    g.roundRect(p.x - 2, p.y - 5, 4, 7, 1.5).fill(col);
  }
}

function drawSofaBooth(g: Graphics, def: FurnitureDef, pc: Piece, dir: Cell, zOff = 0) {
  const b = pc.box(0.08);
  prism(g, b, zOff, zOff + 14, def.colors.top, def.colors.main);
  const cx = pc.cell.gx + 0.5;
  const cy = pc.cell.gy + 0.5;
  const back: Box =
    dir.gx !== 0
      ? { x: cx - dir.gx * 0.34 - 0.08, y: b.y, w: 0.16, h: b.h }
      : { x: b.x, y: cy - dir.gy * 0.34 - 0.08, w: b.w, h: 0.16 };
  prism(g, back, zOff + 14, zOff + 38, def.colors.top, def.colors.main);
  const cap = P(back.x + back.w / 2, back.y + back.h / 2, zOff + 38);
  g.circle(cap.x, cap.y, 2).fill(hex(def.colors.accent));
}

function drawHedge(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.06);
  prism(g, b, zOff, zOff + 28, def.colors.top, def.colors.main);
  const c = P(b.x + b.w / 2, b.y + b.h / 2, zOff + 28);
  for (const [dx, dy, r] of [[-8, 2, 7], [7, 1, 7], [0, -4, 8], [-4, -7, 6], [6, -6, 6]]) {
    g.circle(c.x + dx, c.y + dy, r).fill(hex(def.colors.top)).stroke({ width: 0.8, color: hex(def.colors.accent), alpha: 0.5 });
  }
}

function drawPalm(g: Graphics, def: FurnitureDef, pc: Piece, zOff = 0) {
  const b = pc.box(0.28);
  prism(g, b, zOff, zOff + 14, shade(def.colors.main, 0.7), def.colors.main);
  const base = P(pc.cell.gx + 0.5, pc.cell.gy + 0.5, zOff + 14);
  const top = { x: base.x, y: base.y - 42 };
  g.moveTo(base.x, base.y).quadraticCurveTo(base.x - 4, base.y - 20, top.x, top.y).stroke({ width: 5, color: 0x78350f });
  for (const [dx, dy] of [[-26, -6], [26, -6], [-20, -18], [20, -18], [-14, 10], [14, 10], [0, -22]]) {
    g.moveTo(top.x, top.y).quadraticCurveTo(top.x + dx * 0.6, top.y + dy - 8, top.x + dx, top.y + dy).stroke({ width: 4, color: hex(def.colors.top), cap: "round" });
  }
}

/* ───────── Vỉa hè & tiểu cảnh ───────── */

function drawStreetLamp(g: Graphics, gx: number, gy: number) {
  ellipseAt(g, gx, gy, 0, 12, 5, OUTLINE, 0.18);
  prism(g, { x: gx - 0.12, y: gy - 0.12, w: 0.24, h: 0.24 }, 0, 8, 0x475569, 0x334155);
  const b = P(gx, gy, 8);
  const t = P(gx, gy, 84);
  g.moveTo(b.x, b.y).lineTo(t.x, t.y).stroke({ width: 4, color: 0x1f2937 });
  g.moveTo(t.x, t.y).quadraticCurveTo(t.x + 2, t.y - 10, t.x + 12, t.y - 8).stroke({ width: 3, color: 0x1f2937 });
  const h = { x: t.x + 12, y: t.y - 4 };
  g.poly([h.x - 8, h.y, h.x + 8, h.y, h.x + 5, h.y - 8, h.x - 5, h.y - 8]).fill(0x1f2937);
  g.ellipse(h.x, h.y + 1, 6, 3).fill(0xfef3c7);
  g.circle(h.x, h.y + 2, 3).fill(0xffffff);
}

function drawPlanter(g: Graphics, gx: number, gy: number, accent: number) {
  ellipseAt(g, gx, gy, 0, 13, 5.5, OUTLINE, 0.16);
  prism(g, { x: gx - 0.22, y: gy - 0.22, w: 0.44, h: 0.44 }, 0, 14, 0xb45309, 0xc2703d);
  const c = P(gx, gy, 16);
  for (const [dx, dy, r] of [[-7, 0, 6], [6, -1, 6], [0, -5, 7], [-3, -10, 5], [5, -9, 5]])
    g.circle(c.x + dx, c.y + dy, r).fill(0x4ade80).stroke({ width: 1, color: 0x166534, alpha: 0.5 });
  for (const [dx, dy, col] of [[-6, -4, accent], [4, -7, 0xfde047], [-1, -12, 0xffffff], [7, -2, accent]] as const)
    g.circle(c.x + dx, c.y + dy, 2.2).fill(col);
}

function drawMenuBoard(g: Graphics, gx: number, gy: number) {
  const b = P(gx, gy, 0);
  g.poly([b.x - 10, b.y, b.x - 4, b.y - 28, b.x + 10, b.y - 24, b.x + 4, b.y + 4]).fill(0x78350f).stroke({ width: 1.2, color: OUTLINE });
  g.poly([b.x - 7, b.y - 3, b.x - 3, b.y - 24, b.x + 7, b.y - 21, b.x + 3, b.y]).fill(0x1f2937);
  for (const dy of [-17, -13, -9]) g.moveTo(b.x - 1, b.y + dy).lineTo(b.x + 4, b.y + dy + 1).stroke({ width: 1, color: 0xfef3c7, alpha: 0.85 });
}

function drawStreetProp(g: Graphics, style: ThemeDef["street"]["style"], accent: string, gx: number, gy: number, variant: number) {
  const c = P(gx, gy);
  switch (style) {
    case "viet":
      if (variant === 0) {
        prism(g, { x: gx - 0.4, y: gy - 0.25, w: 0.8, h: 0.5 }, 10, 34, 0xfef3c7, accent);
        prism(g, { x: gx - 0.4, y: gy - 0.25, w: 0.8, h: 0.5 }, 34, 52, 0xffffff, 0xbae6fd, 0.55);
        for (const dx of [-0.3, 0.3]) {
          const w = P(gx + dx, gy + 0.25, 6);
          g.circle(w.x, w.y, 6).fill(0x292524);
        }
      } else {
        for (const [dx, dy] of [[-0.2, 0], [0.25, 0.1]]) prism(g, { x: gx + dx - 0.12, y: gy + dy - 0.12, w: 0.24, h: 0.24 }, 0, 14, accent, accent);
      }
      return;
    case "milktea":
      ellipseAt(g, gx, gy, 0, 16, 8, 0x000000, 0.12);
      prism(g, { x: gx - 0.04, y: gy - 0.04, w: 0.08, h: 0.08 }, 0, 62, 0xffffff, 0xe7e5e4);
      ellipseAt(g, gx, gy, 20, 15, 7.5, 0xffffff);
      {
        const top = P(gx, gy, 66);
        for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * Math.PI * 2;
          const a1 = ((i + 1) / 8) * Math.PI * 2;
          g.poly([top.x, top.y - 8, top.x + Math.round(Math.cos(a0) * 34), top.y + Math.round(Math.sin(a0) * 17), top.x + Math.round(Math.cos(a1) * 34), top.y + Math.round(Math.sin(a1) * 17)]).fill(i % 2 ? 0xffffff : hex(accent));
        }
      }
      return;
    case "japanese":
      if (variant === 0) {
        prism(g, { x: gx - 0.18, y: gy - 0.18, w: 0.36, h: 0.36 }, 0, 8, 0xa8a29e, 0x78716c);
        prism(g, { x: gx - 0.06, y: gy - 0.06, w: 0.12, h: 0.12 }, 8, 26, 0xa8a29e, 0x78716c);
        prism(g, { x: gx - 0.15, y: gy - 0.15, w: 0.3, h: 0.3 }, 26, 38, 0xfef9c3, 0xd6d3d1);
        prism(g, { x: gx - 0.24, y: gy - 0.24, w: 0.48, h: 0.48 }, 38, 44, 0x78716c, 0x57534e);
      } else {
        for (let i = 0; i < 5; i++) {
          const p = P(gx + (i - 2) * 0.12, gy + ((i * 7) % 3) * 0.08);
          g.moveTo(p.x, p.y).lineTo(p.x + (i - 2), p.y - 60 - i * 6).stroke({ width: 3, color: i % 2 ? 0x65a30d : 0x4d7c0f });
          g.ellipse(p.x + (i - 2) + 6, p.y - 54 - i * 6, 7, 2.5).fill(0x84cc16);
        }
      }
      return;
    case "european":
      if (variant === 0) {
        g.moveTo(c.x, c.y).lineTo(c.x, c.y - 84).stroke({ width: 3, color: 0x1f2937 });
        g.poly([c.x - 7, c.y - 82, c.x + 7, c.y - 82, c.x + 5, c.y - 96, c.x - 5, c.y - 96]).fill(0xfef3c7).stroke({ width: 1.5, color: 0x1f2937 });
      } else {
        prism(g, { x: gx - 0.4, y: gy - 0.14, w: 0.8, h: 0.28 }, 0, 12, 0x166534, hex(accent));
        for (let i = 0; i < 6; i++) {
          const p = P(gx - 0.32 + i * 0.13, gy, 15);
          g.circle(p.x, p.y, 3.4).fill([0xf43f5e, 0xfde047, 0xffffff][i % 3]);
        }
      }
  }
}

/* ───────── Vẽ một ô gạch sàn theo mẫu ───────── */

function drawFloorTileCell(g: Graphics, x: number, y: number, z: number, tileId: string | undefined, fallbackTheme: ThemeDef, alpha = 1) {
  const cell: Box = { x, y, w: 1, h: 1 };
  const tile = tileId ? FLOOR_TILES[tileId] : undefined;
  if (tile) {
    const { a, b, line } = tile.colors;
    switch (tile.pattern) {
      case "flower":
        rhombus(g, cell, z, a, alpha);
        rhombus(g, { x: x + 0.12, y: y + 0.12, w: 0.76, h: 0.76 }, z, b, alpha * 0.18);
        rhombus(g, { x: x + 0.32, y: y + 0.32, w: 0.36, h: 0.36 }, z, line, alpha * 0.16);
        g.poly(flat(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z))).stroke({ width: 0.9, color: hex(b), alpha: 0.8 * alpha });
        return;
      case "plank":
        rhombus(g, cell, z, y % 2 ? a : b, alpha);
        {
          const s0 = P(x + ((y * 3) % 4) / 4, y, z);
          const s1 = P(x + ((y * 3) % 4) / 4, y + 1, z);
          g.moveTo(s0.x, s0.y).lineTo(s1.x, s1.y).stroke({ width: 1, color: hex(line), alpha: 0.55 * alpha });
        }
        return;
      case "checker":
        rhombus(g, cell, z, (x + y) % 2 ? a : b, alpha);
        return;
      case "marble":
        rhombus(g, cell, z, (x + y) % 2 ? a : b, alpha);
        {
          const m0 = P(x + 0.2, y + 0.3, z);
          const m1 = P(x + 0.8, y + 0.7, z);
          g.moveTo(m0.x, m0.y).lineTo(m1.x, m1.y).stroke({ width: 0.8, color: hex(line), alpha: 0.5 * alpha });
        }
        return;
      case "terracotta":
        rhombus(g, cell, z, (x * 5 + y * 3) % 4 === 0 ? b : a, alpha);
        g.poly(flat(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z))).stroke({ width: 1, color: hex(line), alpha: 0.65 * alpha });
        return;
      case "carpet":
        rhombus(g, cell, z, (x + y) % 2 ? a : b, alpha);
        rhombus(g, { x: x + 0.14, y: y + 0.14, w: 0.72, h: 0.72 }, z, line, alpha * 0.22);
        return;
      case "star": {
        rhombus(g, cell, z, a, alpha);
        const c = P(x + 0.5, y + 0.5, z);
        drawStar(g, c.x, c.y, 7, hex(b));
        return;
      }
      case "water": {
        rhombus(g, cell, z, a, alpha);
        rhombus(g, { x: x + 0.14, y: y + 0.14, w: 0.72, h: 0.72 }, z, b, alpha * 0.65);
        const c = P(x + 0.5, y + 0.5, z);
        g.ellipse(c.x, c.y, 11, 5).stroke({ width: 1, color: 0xffffff, alpha: 0.55 * alpha });
        return;
      }
    }
  }

  // Mặc định theo theme: viet_classic dùng gạch bông ấm thay cho caro cam gắt
  if (fallbackTheme.id === "viet_classic") {
    rhombus(g, cell, z, "#f7efe0", alpha);
    rhombus(g, { x: x + 0.16, y: y + 0.16, w: 0.68, h: 0.68 }, z, "#e3cda8", alpha * 0.18);
    rhombus(g, { x: x + 0.34, y: y + 0.34, w: 0.32, h: 0.32 }, z, "#93a89c", alpha * 0.15);
    g.poly(flat(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z))).stroke({ width: 0.8, color: 0xd6c4a5, alpha: 0.8 * alpha });
    return;
  }

  const { a, b, line } = fallbackTheme.floor;
  switch (fallbackTheme.floor.pattern) {
    case "checker":
      rhombus(g, cell, z, (x + y) % 2 ? a : b, alpha);
      break;
    case "tile":
      rhombus(g, cell, z, (x * 7 + y * 3) % 5 === 0 ? b : a, alpha);
      g.poly(flat(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z))).stroke({ width: 1, color: hex(line), alpha: 0.7 * alpha });
      break;
    case "diamond":
      rhombus(g, cell, z, a, alpha);
      rhombus(g, { x: x + 0.25, y: y + 0.25, w: 0.5, h: 0.5 }, z, b, alpha);
      break;
    case "tatami":
      rhombus(g, cell, z, (x + y) % 2 ? a : b, alpha);
      g.poly(flat(P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z))).stroke({ width: 1.5, color: 0x3f6212, alpha: 0.6 * alpha });
      break;
    case "plank": {
      rhombus(g, cell, z, y % 2 ? a : b, alpha);
      const s0 = P(x + ((y * 3) % 4) / 4, y, z);
      const s1 = P(x + ((y * 3) % 4) / 4, y + 1, z);
      g.moveTo(s0.x, s0.y).lineTo(s1.x, s1.y).stroke({ width: 1, color: hex(line), alpha: 0.6 * alpha });
      break;
    }
  }
}

/* ───────── Renderer chính ───────── */

interface ItemSprites {
  item: PlacedItem;
  def: FurnitureDef;
  pieces: { piece: Piece; base: Graphics; dyn: Graphics; sprite?: Sprite }[];
}

export class GameRenderer {
  private app: Application;
  private cb: RendererCallbacks;
  private world = new Container();
  private ground = new Graphics();
  private contact = new Graphics();
  private sun = new Graphics();
  private nightShade = new Graphics();
  private fx = new Graphics();
  private critters = new Graphics();
  private selGlow = new Graphics();
  private emitters: Emitter[] = [];
  private stoveEmitters: Emitter[] = [];
  private walls = new Graphics();
  private grid = new Graphics();
  private objects = new Container();
  private outsideAgents = new Container();
  private overlay = new Container();
  private items = new Map<string, ItemSprites>();
  private chairDir = new Map<string, Cell>();
  private extras: Container[] = [];
  private ghost = new Graphics();
  private agents = new Map<string, Chibi>();
  private bubbles = new Map<string, Container>();
  private floats = new Map<number, Container>();
  private pileLabels: Text[] = [];
  private sim: Simulation | null = null;
  private clock: () => number = () => Date.now();
  private scene: SceneSpec | null = null;
  private build: BuildOverlay | null = null;
  private floorView: FloorViewMode = "both";
  private dayNight: DayNightMode = "auto";
  private hints = false;
  private dynTimer = 0;
  private doorOpen = 0;
  private lastDoorTarget = 0;
  private time = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: { mode: "pan" | "item" | "paint"; sx: number; sy: number; wx: number; wy: number; moved: boolean } | null = null;
  private pinch: { d: number; scale: number; mx: number; my: number; wx: number; wy: number } | null = null;
  private padTop = 70;
  private padBottom = 90;
  private disposed = false;
  private camTarget: { scale: number; x: number; y: number } | null = null;
  private camRaf = 0;

  constructor(app: Application, cb: RendererCallbacks) {
    this.app = app;
    this.cb = cb;
    this.objects.sortableChildren = true;
    this.outsideAgents.sortableChildren = true;
    this.world.addChild(this.ground, this.outsideAgents, this.walls, this.contact, this.grid, this.selGlow, this.objects, this.sun, this.nightShade, this.overlay);
    this.overlay.addChild(this.critters, this.fx);
    this.sun.eventMode = "none";
    this.nightShade.eventMode = "none";
    preloadDishTextures(Object.keys(RECIPES));
    app.stage.addChild(this.world);
    const cv = app.canvas;
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", this.onDown);
    cv.addEventListener("pointermove", this.onMove);
    cv.addEventListener("pointerup", this.onUp);
    cv.addEventListener("pointercancel", this.onUp);
    cv.addEventListener("wheel", this.onWheel, { passive: false });
    app.ticker.add(this.tick);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const cv = this.app.canvas;
    cv.removeEventListener("pointerdown", this.onDown);
    cv.removeEventListener("pointermove", this.onMove);
    cv.removeEventListener("pointerup", this.onUp);
    cv.removeEventListener("pointercancel", this.onUp);
    cv.removeEventListener("wheel", this.onWheel);
    this.app.ticker.remove(this.tick);
  }

  setPadding(top: number, bottom: number) {
    this.padTop = top;
    this.padBottom = bottom;
  }

  setClock(clock: () => number) {
    this.clock = clock;
  }

  setHints(on: boolean) {
    this.hints = on;
  }

  isNight(): boolean {
    if (this.dayNight === "night") return true;
    if (this.dayNight === "day") return false;
    const vnHour = new Date(this.clock() + 7 * 3600_000).getUTCHours();
    return vnHour >= 18 || vnHour < 6;
  }

  setFloorView(mode: FloorViewMode) {
    if (this.floorView === mode) return;
    this.floorView = mode;
    if (this.scene) this.setScene(this.scene, false);
  }

  setDayNight(mode: DayNightMode) {
    if (this.dayNight === mode) return;
    this.dayNight = mode;
    if (this.scene) this.setScene(this.scene, false);
  }

  setSim(sim: Simulation | null) {
    this.sim = sim;
    for (const a of this.agents.values()) a.root.destroy({ children: true });
    this.agents.clear();
    for (const b of this.bubbles.values()) b.destroy({ children: true });
    this.bubbles.clear();
    for (const f of this.floats.values()) f.destroy({ children: true });
    this.floats.clear();
    this.redrawDynamic();
  }

  setBuild(build: BuildOverlay | null) {
    this.build = build;
    if (build?.activeFloor) {
      const target: FloorViewMode = build.activeFloor === 2 ? "2" : "1";
      if (this.floorView !== target) {
        this.floorView = target;
        if (this.scene) {
          this.setScene(this.scene, false);
          return;
        }
      }
    }
    this.drawBuild();
  }

  /* ───────── Dựng toàn bộ cảnh quán (Tầng 1, Tầng 2 cutaway, Mặt tiền 6 bộ phận, Phố xá) ───────── */

  setScene(spec: SceneSpec, refit = false) {
    const sizeChanged = !this.scene || this.scene.gridSize !== spec.gridSize;
    this.scene = spec;
    const n = spec.gridSize;
    const hasFloor2 = (spec.floors ?? 1) >= 2;
    const view: FloorViewMode = !hasFloor2 ? "1" : this.floorView;
    const ext = spec.exterior ?? DEFAULT_EXTERIOR;
    const floor = themeDef(spec.floorTheme);
    const wall = themeDef(spec.wallTheme);
    const night = this.isNight();

    this.drawGround(n, floor, spec.litter, spec.floorTiles ?? {}, view === "2" ? 0.45 : 1);
    this.drawWalls(n, wall, ext, hasFloor2 && view !== "1");

    for (const it of this.items.values())
      for (const p of it.pieces) {
        p.base.destroy();
        p.dyn.destroy();
        p.sprite?.destroy();
      }
    this.items.clear();
    for (const e of this.extras) e.destroy({ children: true });
    this.extras = [];
    this.chairDir.clear();
    for (const s of seatsOf(spec.layout)) this.chairDir.set(s.chairUid, s.dir);
    for (const s of seatsOf(spec.layoutFloor2 ?? [])) this.chairDir.set(s.chairUid, s.dir);
    this.contact.clear();
    this.emitters = [];

    // 1. Đồ tầng 1
    const f1Alpha = view === "2" ? 0.32 : 1;
    for (const item of spec.layout) {
      const def = FURNITURE[item.itemId];
      if (!def) continue;
      this.placeFurnitureObject(item, def, 0, f1Alpha, ext.doorId, false);
    }

    // 2. Mặt tiền & Ngoại thất tầng 1 + phố xá
    this.drawExteriorFacade(n, spec, wall, ext, hasFloor2 && view !== "1", night);
    this.drawStreet(n, spec.layout, wall, ext, night);

    // 3. Tầng 2 (chế độ xem T2 toàn sàn hoặc 2T cắt lớp kiểu Nhà Hàng Vui Vẻ)
    if (hasFloor2 && view !== "1") {
      this.drawFloor2Structure(n, spec, wall, ext, view, night);
      const cutX = Math.ceil(n * 0.58);
      for (const item of spec.layoutFloor2 ?? []) {
        const def = FURNITURE[item.itemId];
        if (!def) continue;
        // Ở chế độ cắt lớp 2T, ưu tiên vẽ phần tầng 2 phía trái & ban công mặt tiền để không che khuất bếp tầng 1
        if (view === "both" && item.gx >= cutX && item.gy < n - 2) continue;
        this.placeFurnitureObject(item, def, FLOOR2_Z, 1, ext.doorId, true);
      }
    }

    // 4. Bảng hiệu đèn nổi trên mái mặt tiền
    this.drawFrontSignboard(n, spec, ext, hasFloor2 && view !== "1", night);

    this.drawSunAndNight(n, night);
    this.objects.addChild(this.ghost);
    this.ghost.zIndex = 100000;
    this.redrawDynamic();
    this.drawBuild();
    if (refit || sizeChanged) this.fit();
  }

  private placeFurnitureObject(item: PlacedItem, def: FurnitureDef, zOff: number, alpha: number, doorId: string, isFloor2: boolean) {
    const sprites: ItemSprites = { item, def, pieces: [] };
    const zBiasBase = isFloor2 ? 5000 : 0;
    const hasFront = def.kind !== "door" && hasFurnitureSprite(item.itemId);
    const hasBack = def.kind !== "door" && hasFurnitureBackSprite(item.itemId);

    if (def.mount === "wall") {
      const g = new Graphics();
      const dyn = new Graphics();
      const baseZ = zBiasBase - 1000 + item.gx + item.gy;
      g.alpha = alpha;
      g.zIndex = baseZ;
      dyn.alpha = alpha;
      dyn.zIndex = baseZ + 1;
      this.objects.addChild(g, dyn);
      const pieceEntry = { piece: piecesOf(item, def)[0], base: g, dyn, sprite: undefined as Sprite | undefined };
      sprites.pieces.push(pieceEntry);

      const mountWallSprite = (t: Texture, asyncLoad = false) => {
        if (this.disposed || (asyncLoad && this.items.get(item.uid) !== sprites)) return;
        g.clear();
        if (pieceEntry.sprite) {
          pieceEntry.sprite.destroy();
          pieceEntry.sprite = undefined;
        }
        const onLeftWall = item.gx === 0;
        const pos = onLeftWall
          ? P(0.06, item.gy + 0.5, zOff + 50)
          : P(item.gx + 0.5, 0.06, zOff + 50);
        const scale = Math.min(46 / Math.max(1, t.width), 52 / Math.max(1, t.height));
        const sp = new Sprite(t);
        sp.anchor.set(0.5, 0.5);
        sp.position.set(pos.x, pos.y);
        sp.scale.set(onLeftWall ? -scale : scale, scale);
        sp.alpha = alpha;
        sp.zIndex = baseZ + 0.5;
        this.objects.addChild(sp);
        pieceEntry.sprite = sp;
      };

      const wallTex = hasFront ? spriteTexture(item.itemId, (t) => mountWallSprite(t, true)) : null;
      if (wallTex) {
        mountWallSprite(wallTex, false);
      } else {
        if (def.style === "window") drawWallWindow(g, def, item, zOff, this.isNight());
        else drawPainting(g, def, item, zOff);
      }
    } else {
      let flipX = false;
      let wantBack = false;
      if (def.kind === "chair") {
        const fallback: Cell[] = [{ gx: 0, gy: 1 }, { gx: 1, gy: 0 }, { gx: 0, gy: -1 }, { gx: -1, gy: 0 }];
        const dir = this.chairDir.get(item.uid) ?? fallback[item.rot % 4];
        // (0, 1): xuong-trai (front), (1, 0): xuong-phai (front+flip)
        // (-1, 0): len-trai (back),   (0, -1): len-phai (back+flip)
        wantBack = dir.gx < 0 || dir.gy < 0;
        flipX = dir.gx > 0 || dir.gy < 0;
      } else if (def.kind === "door") {
        flipX = item.gx === 0;
      } else if (hasBack) {
        // Moi sprite 2x1 (ca front & back) da chuan hoa theo truc ↘ (rot chan),
        // nen rot le (1, 3) luon flipX = true de khop dung footprint 1x2.
        const r4 = ((item.rot % 4) + 4) % 4;
        wantBack = r4 === 2 || r4 === 3;
        flipX = r4 % 2 === 1;
      } else {
        flipX = item.rot % 2 === 1;
      }

      const useBack = wantBack && hasBack;
      const effectiveFlipX = wantBack && !useBack ? item.rot % 2 === 1 : flipX;

      const mountSprite = (t: Texture, asyncLoad = false) => {
        if (this.disposed || (asyncLoad && this.items.get(item.uid) !== sprites)) return;
        for (const p of sprites.pieces) p.base.clear();
        const last = sprites.pieces[sprites.pieces.length - 1];
        if (!last) return;
        if (last.sprite) {
          last.sprite.destroy();
          last.sprite = undefined;
        }
        const { w, h } = footprint(def, item.rot);
        const center = P(item.gx + w / 2, item.gy + h / 2, zOff);
        const diamondW = (w + h) * 32;
        const bottomY = center.y + (w + h) * 8;
        const is2x2 = w === 2 && h === 2;
        const is2x1 = w !== h;
        const widthFactor =
          def.kind === "chair" ? 0.76
          : def.style === "toilet" ? 0.74
          : def.style === "plant" ? 0.76
          : def.style === "trash" ? 0.80
          : def.kind === "door" ? 0.80
          : def.kind === "stove" ? 0.84
          : def.kind === "table" ? 0.88
          : def.kind === "counter" ? 0.94
          : is2x2 ? 0.92
          : is2x1 ? 0.92
          : 0.84;
        const yRatio =
          def.kind === "chair" ? 0.86
          : def.kind === "table" ? 0.94
          : def.kind === "counter" ? 0.94
          : 0.96;
        const maxH =
          def.kind === "chair" ? 54
          : def.kind === "table" ? 58
          : def.style === "mat" ? 56
          : def.style === "trash" ? 60
          : def.kind === "stove" ? 64
          : def.style === "toilet" ? 64
          : def.style === "plant" ? 64
          : def.kind === "counter" ? 66
          : def.kind === "door" ? 78
          : is2x2 ? 110
          : is2x1 ? 78
          : 78;
        let scaleX = (diamondW * widthFactor) / Math.max(1, t.width);
        let scaleY = scaleX * yRatio;
        if (t.height * scaleY > maxH) {
          const k = maxH / (t.height * scaleY);
          scaleX *= k;
          scaleY *= k;
        }
        const sp = new Sprite(t);
        sp.anchor.set(0.5, 0.985);
        sp.position.set(center.x, bottomY - 2);
        sp.scale.set(effectiveFlipX ? -scaleX : scaleX, scaleY);
        sp.alpha = alpha;
        sp.zIndex = last.base.zIndex + 0.5;
        this.objects.addChild(sp);
        for (const p of sprites.pieces) p.dyn.zIndex = last.base.zIndex + 1;
        last.sprite = sp;
      };

      const backId = useBack ? `${item.itemId}_back` : null;
      const backTex = backId ? spriteTexture(backId, (t) => mountSprite(t, true)) : null;
      const frontTex = hasFront
        ? spriteTexture(item.itemId, (t) => {
            if (!backId || !spriteTexture(backId)) mountSprite(t, true);
          })
        : null;
      const tex = backTex ?? frontTex;
      const pieces = piecesOf(item, def);
      pieces.forEach((pc) => {
        const base = new Graphics();
        const dyn = new Graphics();
        if (zOff === 0) this.contactShadow(def, pc);
        if (!tex) {
          this.drawPiece(base, item, def, pc, zOff, doorId);
        }
        base.alpha = alpha;
        dyn.alpha = alpha;
        const z = zBiasBase + zOf(pc.cell.gx + pc.cell.gy, def.kind === "door" ? -4 : 0);
        base.zIndex = z;
        dyn.zIndex = z + 1;
        this.objects.addChild(base, dyn);
        sprites.pieces.push({ piece: pc, base, dyn });
      });
      if (tex) mountSprite(tex, false);
    }
    this.items.set(item.uid, sprites);
    this.addEmitters(item, def, zOff);
  }

  private contactShadow(def: FurnitureDef, pc: Piece) {
    if (def.kind === "door" || def.style === "mat" || def.style === "stage_vip" || def.style === "fence") return;
    const g = this.contact;
    const ins = def.kind === "chair" || def.style === "sofa_booth" ? 0.2 : def.style === "lamp" || def.style === "lantern" || def.style === "palm" ? 0.3 : 0.06;
    const b = pc.box(ins);
    rhombus(g, { x: b.x + 0.05, y: b.y + 0.05, w: b.w, h: b.h }, 0, OUTLINE, 0.1);
    rhombus(g, b, 0, OUTLINE, 0.09);
  }

  private addEmitters(item: PlacedItem, def: FurnitureDef, zOff = 0) {
    const { w, h } = footprint(def, item.rot);
    const c = { x: item.gx + w / 2, y: item.gy + h / 2 };
    const seed = item.gx * 7 + item.gy * 13 + zOff;
    const at = (z: number, dx = 0) => {
      const p = P(c.x, c.y, zOff + z);
      return { x: p.x + dx, y: p.y };
    };
    switch (def.style) {
      case "lantern":
        this.emitters.push({ kind: "glow", ...at(52, 10), seed, color: hex(def.colors.accent) });
        this.emitters[this.emitters.length - 1].y += 14;
        break;
      case "lamp":
        this.emitters.push({ kind: "glow", ...at(46), seed, color: 0xfde68a });
        break;
      case "aquarium":
        this.emitters.push({ kind: "bubbles", ...at(20), seed, color: 0xe0f2fe });
        break;
      case "jukebox":
        this.emitters.push({ kind: "notes", ...at(50), seed, color: hex(def.colors.accent) });
        break;
      case "table_long":
        if (def.id === "table_vip") this.emitters.push({ kind: "candle", ...at(35), seed, color: 0xfde68a });
        break;
      case "trophy":
        this.emitters.push({ kind: "sparkle", ...at(40), seed, color: 0xfde68a });
        break;
      case "fountain":
        this.emitters.push({ kind: "spray", ...at(48), seed, color: 0xe0f2fe });
        break;
      case "peach_tree":
        this.emitters.push({ kind: "petals", ...at(56), seed, color: hex(def.colors.top) });
        break;
      case "stage_vip":
        this.emitters.push({ kind: "notes", ...at(30), seed, color: hex(def.colors.accent) });
        break;
      case "fireplace":
        this.emitters.push({ kind: "glow", ...at(18), seed, color: 0xfb923c });
        break;
    }
  }

  private drawSunAndNight(n: number, night: boolean) {
    const g = this.sun;
    const ns = this.nightShade;
    g.clear();
    ns.clear();
    const x0 = -5000;
    const y0 = -4000;
    const w = 10000;
    const h = 8000;
    if (night) {
      ns.rect(x0, y0, w, h).fill({ color: 0x1e1b4b, alpha: 0.24 });
    } else {
      for (let k = 0; k < 3; k++) {
        const y = n / 2 - 1 + k * 0.7;
        g.poly(flat(P(0, y, 70), P(0, y + 0.45, 70), P(n * 0.8, y + 0.45 + n * 0.35, 0), P(n * 0.8, y + n * 0.35, 0))).fill({ color: 0xfff1c1, alpha: 0.06 });
      }
      g.rect(x0, y0, w, h).fill({ color: 0xffd8a8, alpha: 0.05 });
    }
  }

  selectedAnchor(): { x: number; y: number } | null {
    const sel = this.build?.selectedUid ? this.items.get(this.build.selectedUid) : null;
    if (!sel) return null;
    const zOff = (this.build?.activeFloor ?? 1) === 2 ? FLOOR2_Z : 0;
    const { def, item } = sel;
    const { w, h } = footprint(def, item.rot);
    const p = def.mount === "wall" ? (item.gy === 0 ? P(item.gx + 0.5, 0, zOff + 70) : P(0, item.gy + 0.5, zOff + 70)) : P(item.gx + w / 2, item.gy + h / 2, zOff + HEIGHT[def.style] + 18);
    const s = this.world.scale.x;
    return { x: this.world.x + p.x * s, y: this.world.y + p.y * s };
  }

  private drawPiece(g: Graphics, item: PlacedItem, def: FurnitureDef, pc: Piece, zOff = 0, doorId = "door_wood_double") {
    switch (def.style) {
      case "stove":
      case "stove_pro":
        return drawStove(g, def, pc, zOff);
      case "counter":
        return drawCounter(g, def, pc, zOff);
      case "table_square":
      case "table_round":
      case "table_long":
        return drawTable(g, def, pc, zOff);
      case "chair":
      case "chair_cushion":
      case "chair_vip": {
        const fallback: Cell[] = [{ gx: 0, gy: -1 }, { gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }];
        return drawChair(g, def, pc, this.chairDir.get(item.uid) ?? fallback[item.rot], zOff);
      }
      case "trash":
        return drawTrash(g, def, pc, zOff);
      case "plant":
        return drawPlant(g, def, pc, zOff);
      case "lamp":
        return drawLamp(g, def, pc, zOff);
      case "door":
        return drawDoor(g, def, pc, doorId);
      case "painting":
        return drawPainting(g, def, item, zOff);
      case "window":
        return drawWallWindow(g, def, item, zOff, this.isNight());
      case "toilet":
        return drawToilet(g, def, pc, zOff);
      case "lounge":
        return drawLounge(g, def, pc, zOff);
      case "mat":
        return drawMat(g, def, pc, zOff);
      case "jukebox":
        return drawJukebox(g, def, pc, zOff);
      case "lantern":
        return drawLantern(g, def, pc, zOff);
      case "aquarium":
        return drawAquarium(g, def, pc, zOff);
      case "trophy":
        return drawTrophy(g, def, pc, zOff);
      case "fountain": {
        const { w, h } = footprint(def, item.rot);
        return drawFountain(g, def, pc, { x: item.gx + w / 2, y: item.gy + h / 2 }, zOff);
      }
      case "peach_tree":
        return drawPeachTree(g, def, pc, zOff);
      case "stage_vip":
        return drawStageVip(g, def, pc, zOff);
      case "stair":
        return drawStair(g, def, pc, zOff);
      case "divider":
        return drawDivider(g, def, pc, item.rot, zOff);
      case "fence":
        return drawFence(g, def, pc, item.rot, zOff);
      case "pillar":
        return drawPillar(g, def, pc, zOff);
      case "bookshelf":
        return drawBookshelf(g, def, pc, zOff);
      case "fireplace":
        return drawFireplace(g, def, pc, zOff);
      case "fridge":
        return drawFridge(g, def, pc, zOff);
      case "sofa_booth": {
        const fallback: Cell[] = [{ gx: 0, gy: -1 }, { gx: 1, gy: 0 }, { gx: 0, gy: 1 }, { gx: -1, gy: 0 }];
        return drawSofaBooth(g, def, pc, this.chairDir.get(item.uid) ?? fallback[item.rot], zOff);
      }
      case "hedge":
        return drawHedge(g, def, pc, zOff);
      case "palm":
        return drawPalm(g, def, pc, zOff);
    }
  }

  /* ───────── Mặt tiền 6 bộ phận: Tường ngoài, Cột trụ, Mái hiên, Cửa sổ, Đèn & Hoa giấy ───────── */

  private drawExteriorFacade(n: number, spec: SceneSpec, wall: ThemeDef, ext: ExteriorState, hasUpper: boolean, night: boolean) {
    if (CUTAWAY_VIEW) return;
    const extWall = EXTERIOR_ITEMS[ext.wallId];
    const extAwning = EXTERIOR_ITEMS[ext.awningId];
    const extLight = EXTERIOR_ITEMS[ext.lightId];
    const wMain = extWall ? extWall.colors.main : wall.wall.b;
    const wTop = extWall ? extWall.colors.top : wall.wall.a;
    const wTrim = extWall ? extWall.colors.accent : wall.wall.line;

    const door = spec.layout.find((i) => FURNITURE[i.itemId]?.kind === "door");
    const doorX = new Set(spec.layout.filter((i) => FURNITURE[i.itemId]?.kind === "door").map((i) => i.gx));

    // 1. Tường cắt lớp mặt tiền (gy = n) với chân đá & phào chỉ
    for (let x = 0; x < n; x++) {
      if (doorX.has(x)) continue;
      const g = new Graphics();
      prism(g, { x, y: n - 0.1, w: 1, h: 0.1 }, 0, 5, wTrim, wTrim);
      prism(g, { x, y: n - 0.1, w: 1, h: 0.1 }, 5, 18, wTop, wMain);
      g.zIndex = zOf(x + n - 1 - 0.6, 0);
      this.objects.addChild(g);
      this.extras.push(g);
    }
    // Cạnh phải (gx = n)
    for (let y = 0; y < n; y++) {
      const g = new Graphics();
      prism(g, { x: n - 0.1, y, w: 0.1, h: 1 }, 0, 5, wTrim, wTrim);
      prism(g, { x: n - 0.1, y, w: 0.1, h: 1 }, 5, 18, wTop, wMain);
      g.zIndex = zOf(n - 1 + y - 0.6, 0);
      this.objects.addChild(g);
      this.extras.push(g);
    }

    // 2. Các cột trụ mặt tiền (góc trái, hai bên cửa, góc phải)
    const pillars: [number, number][] = [[0.06, n - 0.06], [n - 0.06, n - 0.06], [n - 0.06, 0.06]];
    if (door) {
      pillars.push([Math.max(0.2, door.gx - 0.08), n - 0.06], [Math.min(n - 0.2, door.gx + 1.08), n - 0.06]);
    }
    const pillarH = hasUpper ? FLOOR2_Z + FLOOR2_WALL_H : 84;
    for (const [px, py] of pillars) {
      const g = new Graphics();
      prism(g, { x: px - 0.14, y: py - 0.14, w: 0.28, h: 0.28 }, 0, 8, wTrim, wTrim);
      prism(g, { x: px - 0.11, y: py - 0.11, w: 0.22, h: 0.22 }, 8, pillarH, wTop, wMain);
      prism(g, { x: px - 0.15, y: py - 0.15, w: 0.3, h: 0.3 }, pillarH, pillarH + 6, wTop, wTrim);
      g.zIndex = zOf(px + py - 0.6, 0);
      this.objects.addChild(g);
      this.extras.push(g);
    }

    // 3. Mái hiên mặt tiền (awningId) phía trên lối vào
    if (door) {
      const g = new Graphics();
      const x0 = Math.max(0.2, door.gx - 0.6);
      const x1 = Math.min(n - 0.2, door.gx + 1.6);
      const y = n;
      const cA = extAwning ? hex(extAwning.colors.main) : hex(wall.street.accent);
      const cB = extAwning ? hex(extAwning.colors.top) : 0xffffff;
      if (ext.awningId === "awning_noren_jp") {
        const r0 = P(x0, y, 78);
        const r1 = P(x1, y, 78);
        g.moveTo(r0.x, r0.y).lineTo(r1.x, r1.y).stroke({ width: 3.5, color: 0x78350f });
        const panels = 4;
        for (let k = 0; k < panels; k++) {
          const u0 = x0 + ((x1 - x0) * k) / panels + 0.03;
          const u1 = x0 + ((x1 - x0) * (k + 1)) / panels - 0.03;
          const p0 = P(u0, y, 76);
          const p1 = P(u1, y, 76);
          g.poly(flat(p0, p1, { x: p1.x, y: p1.y + 24 }, { x: p0.x, y: p0.y + 24 })).fill(cA).stroke({ width: 1, color: OUTLINE, alpha: 0.5 });
          g.circle((p0.x + p1.x) / 2, (p0.y + p1.y) / 2 + 11, 3.2).fill(cB);
        }
      } else {
        const stripes = 8;
        for (let k = 0; k < stripes; k++) {
          const u0 = x0 + ((x1 - x0) * k) / stripes;
          const u1 = x0 + ((x1 - x0) * (k + 1)) / stripes;
          const col = k % 2 ? cB : cA;
          g.poly(flat(P(u0, y - 0.05, 84), P(u1, y - 0.05, 84), P(u1, y + 0.62, 64), P(u0, y + 0.62, 64))).fill(col).stroke({ width: 1, color: OUTLINE, alpha: 0.35 });
          const m = P((u0 + u1) / 2, y + 0.62, 64);
          const e0 = P(u0, y + 0.62, 64);
          const e1 = P(u1, y + 0.62, 64);
          g.moveTo(e0.x, e0.y).quadraticCurveTo(m.x, m.y + 9, e1.x, e1.y).lineTo(e0.x, e0.y).fill(col).stroke({ width: 1, color: OUTLINE, alpha: 0.35 });
        }
      }
      g.zIndex = zOf(door.gx + n - 0.6, 0);
      this.objects.addChild(g);
      this.extras.push(g);
    }

    // 4. Đèn tường, dây đèn lồng hoặc giàn hoa giấy leo cột (lightId)
    const deco = new Graphics();
    const lampSpots = door ? [Math.max(0.3, door.gx - 0.08), Math.min(n - 0.3, door.gx + 1.08)] : [n * 0.4, n * 0.7];
    for (const lx of lampSpots) {
      const lp = P(lx, n + 0.08, 56);
      deco.roundRect(lp.x - 4, lp.y - 6, 8, 12, 3).fill(night ? 0xfef08a : 0xfde68a).stroke({ width: 1.5, color: 0x78350f });
      this.emitters.push({ kind: "glow", x: lp.x, y: lp.y, seed: lx * 11, color: night ? 0xfacc15 : 0xfde68a });
    }
    if (ext.lightId === "light_bougainvillea") {
      // Giàn hoa giấy leo cột góc phải mặt tiền
      for (let i = 0; i < 14; i++) {
        const z = 12 + i * 5.2;
        const p = P(n - 0.1 + Math.sin(i) * 0.14, n - 0.05 + Math.cos(i) * 0.1, z);
        deco.circle(p.x, p.y, 4.5).fill(i % 3 === 0 ? 0x16a34a : 0xec4899);
        if (i % 2 === 0) deco.circle(p.x + 2, p.y - 2, 2.6).fill(0xfbcfe8);
      }
    } else if (ext.lightId === "light_brass_lantern" && door) {
      for (const lx of [door.gx - 0.45, door.gx + 1.45]) {
        const p = P(lx, n + 0.45, 62);
        deco.ellipse(p.x, p.y + 6, 6, 8).fill(0xef4444).stroke({ width: 1, color: 0xfacc15 });
        this.emitters.push({ kind: "glow", x: p.x, y: p.y + 6, seed: lx * 17, color: 0xfb923c });
      }
    }
    deco.zIndex = door ? zOf(door.gx + n - 0.35, 1) : zOf(n + 2, 1);
    this.objects.addChild(deco);
    this.extras.push(deco);
  }

  /* ───────── Tầng 2: Sàn nâng, lan can ban công & tường tầng 2 ───────── */

  private drawFloor2Structure(n: number, spec: SceneSpec, wall: ThemeDef, ext: ExteriorState, view: FloorViewMode, night: boolean) {
    const g = new Graphics();
    const extWall = EXTERIOR_ITEMS[ext.wallId];
    const wMain = extWall ? extWall.colors.main : wall.wall.b;
    const wTop = extWall ? extWall.colors.top : wall.wall.a;
    const wTrim = extWall ? extWall.colors.accent : wall.wall.line;
    const cutX = view === "both" ? Math.ceil(n * 0.58) : n;

    // 1. Tấm sàn tầng 2 (ở chế độ 2T cắt lớp vẽ phần bên trái + ban công mặt tiền để không che bếp)
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        const inCutaway = view === "2" || x < cutX || y >= n - 2;
        if (!inCutaway) continue;
        drawFloorTileCell(g, x, y, FLOOR2_Z, spec.floorTilesFloor2?.[`${x},${y}`], themeDef("milk_tea"), 1);
      }
    }

    // Độ dày sàn tầng 2 & lan can gỗ ban công
    const frontY = n;
    prism(g, { x: 0, y: frontY - 0.1, w: n, h: 0.1 }, FLOOR2_Z - 6, FLOOR2_Z, wTop, wMain);
    // Lan can ban công hướng ra phố
    prism(g, { x: 0, y: frontY - 0.08, w: n, h: 0.08 }, FLOOR2_Z + 18, FLOOR2_Z + 22, 0x78350f, 0x92400e);
    for (let x = 0.25; x < n; x += 0.5) {
      prism(g, { x: x - 0.04, y: frontY - 0.07, w: 0.08, h: 0.07 }, FLOOR2_Z, FLOOR2_Z + 18, 0xb45309, 0x78350f);
    }
    // Bồn hoa trên ban công tầng 2
    for (const bx of [n - 2.4, n - 1.2]) {
      if (bx > 0) drawPlanter(g, bx, frontY + 0.05, 0xf43f5e);
    }

    // 2. Tường sau tầng 2 + cửa sổ sáng đèn
    const face2 = (side: "left" | "right", t0: number, t1: number, z0: number, z1: number, col: string | number) => {
      const pt = (t: number, z: number) => (side === "right" ? P(t, 0, FLOOR2_Z + z) : P(0, t, FLOOR2_Z + z));
      g.poly(flat(pt(t0, z0), pt(t1, z0), pt(t1, z1), pt(t0, z1))).fill(side === "left" ? shade(col, 0.92) : col);
    };
    face2("left", 0, n, 0, FLOOR2_WALL_H, wTop);
    face2("right", 0, cutX, 0, FLOOR2_WALL_H, wMain);
    face2("left", 0, n, 0, 6, wTrim);
    face2("right", 0, cutX, 0, 6, wTrim);

    // Cửa sổ tầng 2
    for (const wy of [n * 0.3, n * 0.7]) {
      if (wy + 0.6 >= n) continue;
      const w0 = P(0, wy - 0.5, FLOOR2_Z + 56);
      const w1 = P(0, wy + 0.5, FLOOR2_Z + 56);
      const w2 = P(0, wy + 0.5, FLOOR2_Z + 24);
      const w3 = P(0, wy - 0.5, FLOOR2_Z + 24);
      g.poly(flat(w0, w1, w2, w3)).fill(0x78350f);
      g.poly(flat(P(0, wy - 0.4, FLOOR2_Z + 52), P(0, wy + 0.4, FLOOR2_Z + 52), P(0, wy + 0.4, FLOOR2_Z + 28), P(0, wy - 0.4, FLOOR2_Z + 28))).fill(night ? 0xfef08a : 0xbae6fd);
    }

    // 3. Mái ngói / sân thượng trên đỉnh tầng 2
    this.drawRoofCrown(g, n, cutX, FLOOR2_Z + FLOOR2_WALL_H, ext, night);

    g.zIndex = 4900;
    this.objects.addChild(g);
    this.extras.push(g);
  }

  /* ───────── Mái nhà (roofId) trên đỉnh công trình ───────── */

  private drawRoofCrown(g: Graphics, n: number, rightSpan: number, topZ: number, ext: ExteriorState, night: boolean) {
    if (CUTAWAY_VIEW) return;
    const roof = EXTERIOR_ITEMS[ext.roofId];
    const rMain = roof ? hex(roof.colors.main) : 0xc2410c;
    const rTop = roof ? hex(roof.colors.top) : 0xea580c;
    const rAcc = roof ? hex(roof.colors.accent) : 0xfef3c7;

    if (ext.roofId === "roof_balcony_wood" || ext.roofId === "roof_terrace_lights") {
      // Lan can sân thượng
      prism(g, { x: -0.1, y: -0.1, w: 0.14, h: n + 0.1 }, topZ, topZ + 16, rTop, rMain);
      prism(g, { x: -0.1, y: -0.1, w: rightSpan + 0.1, h: 0.14 }, topZ, topZ + 16, rTop, rMain);
      if (ext.roofId === "roof_terrace_lights") {
        for (let t = 0.5; t < n; t += 1) {
          const p = P(0, t, topZ + 18);
          g.circle(p.x, p.y, 2.6).fill(night ? 0xfef08a : rAcc);
          if (night) this.emitters.push({ kind: "glow", x: p.x, y: p.y, seed: t * 9, color: 0xfacc15 });
        }
      }
      return;
    }

    // Mái ngói âm dương nhô ra tạo dáng ngôi nhà thật
    g.poly(flat(P(-0.35, -0.35, topZ + 18), P(-0.35, n + 0.2, topZ + 18), P(0.35, n + 0.2, topZ - 2), P(0.35, -0.35, topZ - 2)))
      .fill(rTop)
      .stroke({ width: 1.2, color: OUTLINE, alpha: 0.5 });
    g.poly(flat(P(-0.35, -0.35, topZ + 18), P(rightSpan + 0.2, -0.35, topZ + 18), P(rightSpan + 0.2, 0.35, topZ - 2), P(-0.35, 0.35, topZ - 2)))
      .fill(rMain)
      .stroke({ width: 1.2, color: OUTLINE, alpha: 0.5 });
    // Sóng ngói lượn dọc diềm mái
    for (let t = 0; t < n; t += 0.5) {
      const e = P(0.35, t + 0.25, topZ - 2);
      g.circle(e.x, e.y, 3.2).fill(rAcc);
    }
    for (let t = 0; t < rightSpan; t += 0.5) {
      const e = P(t + 0.25, 0.35, topZ - 2);
      g.circle(e.x, e.y, 3.2).fill(rAcc);
    }
  }

  /* ───────── Bảng hiệu đèn nổi trên mặt tiền (signId) ───────── */

  private drawFrontSignboard(n: number, spec: SceneSpec, ext: ExteriorState, hasUpper: boolean, night: boolean) {
    if (CUTAWAY_VIEW) return;
    const box = new Container();
    const g = new Graphics();
    const signDef = EXTERIOR_ITEMS[ext.signId];
    const sMain = signDef ? hex(signDef.colors.main) : 0x7c2d12;
    const sTop = signDef ? hex(signDef.colors.top) : 0xfef3c7;
    const sAcc = signDef ? hex(signDef.colors.accent) : 0xfacc15;

    // Gắn nổi ngay trên mặt tiền phía trước (gy = n), hướng ra đường phố!
    const baseZ = hasUpper ? FLOOR2_Z + 22 : 84;
    const t0 = Math.max(0.6, n / 2 - 2.3);
    const t1 = Math.min(n - 0.6, n / 2 + 2.3);
    const pt = (t: number, z: number) => P(t, n + 0.04, z);

    for (const t of [t0 + 0.35, t1 - 0.35]) {
      const a = pt(t, baseZ - 4);
      const b = pt(t, baseZ + 6);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 4, color: 0x44403c });
    }
    const quad = (z0: number, z1: number, i0 = 0) => flat(pt(t0 + i0, z1), pt(t1 - i0, z1), pt(t1 - i0, z0), pt(t0 + i0, z0));

    // Khối biển hiệu nổi 3D
    g.poly(flat(pt(t0, baseZ + 44), pt(t1, baseZ + 44), P(t1, n - 0.12, baseZ + 44), P(t0, n - 0.12, baseZ + 44))).fill(shade(sMain, 0.75));
    g.poly(quad(baseZ + 4, baseZ + 44)).fill(sMain);
    g.poly(quad(baseZ + 4, baseZ + 44)).stroke({ width: 3.5, color: sAcc });
    g.poly(quad(baseZ + 8, baseZ + 40, 0.1)).stroke({ width: 1, color: sTop, alpha: 0.75 });

    // Dàn bóng đèn tròn dọc viền bảng hiệu (sáng rực vào ban đêm)
    const bulbs = 7;
    for (let k = 0; k <= bulbs; k++) {
      const u = t0 + ((t1 - t0) * k) / bulbs;
      for (const bz of [baseZ + 4, baseZ + 44]) {
        const bp = pt(u, bz);
        if (night) g.circle(bp.x, bp.y, 6).fill({ color: sAcc, alpha: 0.26 });
        g.circle(bp.x, bp.y, 2.3).fill(night ? 0xffffff : sAcc).stroke({ width: 0.7, color: 0x78350f });
      }
    }
    box.addChild(g);

    const skew = Math.atan2(16, 32);
    const mid = pt((t0 + t1) / 2, baseZ + 30);
    const name = new Text({ text: spec.name, style: textStyle(16, signDef ? signDef.colors.top : "#fff7e0", "#3f2e21", 4) });
    name.anchor.set(0.5);
    const maxW = (t1 - t0) * 32 * 0.84;
    if (name.width > maxW) name.scale.set(maxW / name.width);
    name.skew.set(0, skew);
    name.position.set(mid.x, mid.y);

    const stars = new Graphics();
    for (let i = 0; i < 5; i++) {
      const p = pt((t0 + t1) / 2 + (i - 2) * 0.4, baseZ + 13);
      drawStar(stars, p.x, p.y + 0.6, 5.8, 0x451a03);
      drawStar(stars, p.x, p.y, 5.4, i < spec.stars ? 0xfacc15 : 0x57534e);
    }
    box.addChild(name, stars);
    box.zIndex = zOf(n + n, 25);
    this.objects.addChild(box);
    this.extras.push(box);
  }

  /* ───────── Tiểu cảnh vỉa hè & bảng phấn menu ───────── */

  private drawStreet(n: number, layout: readonly PlacedItem[], wall: ThemeDef, ext: ExteriorState, night: boolean) {
    // Hop thu vang-xanh ngay goc ngoai tuong trai giong Hinh 2
    const mb = new Graphics();
    const mx = -0.62;
    const my = n - 0.18;
    ellipseAt(mb, mx, my, 0, 12, 5.5, OUTLINE, 0.16);
    prism(mb, { x: mx - 0.22, y: my - 0.18, w: 0.44, h: 0.36 }, 0, 26, 0x2c5c73, 0x3b728c);
    prism(mb, { x: mx - 0.24, y: my - 0.2, w: 0.48, h: 0.4 }, 26, 36, 0xfde047, 0xeab308);
    const slot = P(mx + 0.12, my + 0.18, 22);
    mb.roundRect(slot.x - 6, slot.y - 3, 12, 6, 1.5).fill(0xfef08a).stroke({ width: 1, color: 0x1e3a5f });
    mb.zIndex = zOf(mx + my, 4);
    this.objects.addChild(mb);
    this.extras.push(mb);

    // Chau cay nho ven via he goc duoi-trai
    const pot = new Graphics();
    drawPlanter(pot, -0.65, n + 0.95, hex(wall.street.accent));
    pot.zIndex = zOf(-0.65 + n + 0.95, 2);
    this.objects.addChild(pot);
    this.extras.push(pot);

    if (night && ext.lightId === "light_street_menu") {
      const lp = P(-1.2, n + 0.3, 64);
      this.emitters.push({ kind: "glow", x: lp.x, y: lp.y, seed: 19, color: 0xfacc15 });
    }
  }

  private drawGround(n: number, floorTheme: ThemeDef, litter: boolean, floorTiles: Readonly<Record<string, string>>, floorAlpha = 1) {
    const g = this.ground;
    g.clear();

    // Phu tham co xanh tuoi toan bo vung ngoai quan (giong Hinh 2)
    g.poly(flat(P(-70, -70), P(n + 70, -70), P(n + 70, n + 70), P(-70, n + 70))).fill(0x9be04e);

    // Vai mang co & cum la nhe cho nen sinh dong
    for (const [cx, cy, rx, ry] of [
      [n + 2.2, 1.5, 26, 12],
      [n + 3.4, n - 1.2, 30, 14],
      [2.5, n + 2.4, 28, 13],
      [n + 0.8, n + 2.2, 24, 11],
      [3.2, -2.5, 26, 12],
    ] as const) {
      const p = P(cx, cy);
      g.ellipse(p.x, p.y, rx, ry).fill({ color: 0x8ad442, alpha: 0.45 });
    }

    // Via he lat da cuoi/da phien chay doc phia sau tuong trai (gx < 0)
    const wallT = 0.22;
    g.poly(flat(P(-1.85, -48), P(-wallT, -48), P(-wallT, n + 48), P(-1.85, n + 48))).fill(0xd6ceb9);
    for (let y = -48; y < n + 48; y += 0.72) {
      const row = Math.round(y * 10);
      const split = -1.06 + (((row * 17) % 7) - 3) * 0.04;
      const toneA = row % 2 === 0 ? 0xe9e2cf : 0xe2dac6;
      const toneB = row % 2 === 0 ? 0xe0d8c3 : 0xebe4d2;
      rhombus(g, { x: -1.78, y: y + 0.05, w: split + 1.72, h: 0.6 }, 0, toneA, 0.96);
      rhombus(g, { x: split + 0.06, y: y + 0.06, w: -wallT - split - 0.12, h: 0.58 }, 0, toneB, 0.96);
    }

    // Bo via & long duong nhua o goc tren-trai (chi lo nhe nhu Hinh 2)
    g.poly(flat(P(-1.92, -48), P(-1.75, -48), P(-1.75, n + 48), P(-1.92, n + 48))).fill(0xb8b2a6);
    g.poly(flat(P(-6.0, -48), P(-1.92, -48), P(-1.92, n + 48), P(-6.0, n + 48))).fill(0x7c7a76);
    for (let y = -48; y < n + 48; y += 1.6) {
      const a = P(-3.6, y);
      const b = P(-3.6, y + 0.8);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 2.5, color: 0xfef3c7, alpha: 0.75 });
    }

    // Rac tren via he (neu chua quet)
    if (litter) {
      for (let i = 0; i < 8; i++) {
        const x = -1.4 + ((i * 53) % 100) / 110;
        const y = 0.4 + (((i * 37) % 100) / 100) * (n + 2.5);
        const p = P(x, y);
        if (i % 3 === 0) g.poly([p.x - 4, p.y - 2, p.x + 3, p.y - 3, p.x + 5, p.y + 2, p.x - 3, p.y + 3]).fill(0xf5f5f4).stroke({ width: 1, color: 0xa8a29e });
        else if (i % 3 === 1) g.ellipse(p.x, p.y, 3, 5).fill(0x0ea5e9);
        else g.ellipse(p.x, p.y, 5, 2).fill(0x84cc16);
      }
    }

    // Khu vuon rau rao trang ben canh quan (tach xa tuong quan, chia san 6x6 o nguyen)
    {
      const { gx0, gy0, cols, rows } = GARDEN_BOUNDS;
      const gw = cols;
      const gh = rows;
      const gx1 = gx0 + gw;
      const gy1 = gy0 + gh;

      // Vien dat toi om sat chan hang rao + nen dat nau chinh
      rhombus(g, { x: gx0 - 0.18, y: gy0 - 0.18, w: gw + 0.36, h: gh + 0.36 }, 0, 0x6f533a, 0.92);
      rhombus(g, { x: gx0, y: gy0, w: gw, h: gh }, 0, 0x9b7c5d, 1);

      // Chia san 6x6 o dat trong cay ro rang (co vien luong nhe + soi + mam non)
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = gx0 + c;
          const cy = gy0 + r;
          rhombus(g, { x: cx + 0.08, y: cy + 0.08, w: 0.84, h: 0.84 }, 0, (r + c) % 2 === 0 ? 0x8d6e50 : 0x977758, 0.52);

          const seed = (r * 13 + c * 29) % 11;
          const sx = cx + 0.5 + ((seed % 3) - 1) * 0.07;
          const sy = cy + 0.5 + (((seed >> 1) % 3) - 1) * 0.07;
          const p = P(sx, sy);

          // Cum dat soi nho
          g.ellipse(p.x - 4, p.y + 1, 3.0, 1.7).fill(0x6d5139);
          g.ellipse(p.x + 3.5, p.y + 2, 2.6, 1.5).fill(0x7c5d43);
          g.ellipse(p.x + 0.5, p.y - 1.5, 2.0, 1.2).fill(0x5c432e);

          // Mam cay non moc o tam moi o dat
          g.moveTo(p.x - 1, p.y + 1).lineTo(p.x - 3.2, p.y - 5.5).stroke({ width: 1.6, color: 0x65a30d });
          g.moveTo(p.x + 1, p.y + 1).lineTo(p.x + 2.8, p.y - 6.2).stroke({ width: 1.6, color: 0x84cc16 });
          if (seed % 2 === 0) {
            g.moveTo(p.x, p.y + 1).lineTo(p.x + 0.4, p.y - 4.8).stroke({ width: 1.4, color: 0x4d7c0f });
          }
        }
      }

      // Hang rao go trang 3D (tru cach deu moi 2 o)
      const drawPost = (px: number, py: number) => {
        ellipseAt(g, px, py, 0, 5.5, 2.6, OUTLINE, 0.16);
        prism(g, { x: px - 0.09, y: py - 0.09, w: 0.18, h: 0.18 }, 0, 17.5, 0xffffff, 0xe7e5e4);
        prism(g, { x: px - 0.11, y: py - 0.11, w: 0.22, h: 0.22 }, 17.5, 20, 0xffffff, 0xd6d3d1);
      };

      // Thanh rao 2 canh sau
      for (const [z0, z1] of [[4, 7.6], [10.8, 14.4]] as const) {
        prism(g, { x: gx0 - 0.04, y: gy0, w: 0.08, h: gh }, z0, z1, 0xffffff, 0xe7e5e4);
        prism(g, { x: gx0, y: gy0 - 0.04, w: gw, h: 0.08 }, z0, z1, 0xffffff, 0xd6d3d1);
      }

      // Tru rao phia sau
      drawPost(gx0, gy0);
      for (const step of [2, 4]) {
        drawPost(gx0, gy0 + step);
        drawPost(gx0 + step, gy0);
      }

      // Thanh rao 2 canh truoc
      for (const [z0, z1] of [[4, 7.6], [10.8, 14.4]] as const) {
        prism(g, { x: gx0, y: gy1 - 0.04, w: gw, h: 0.08 }, z0, z1, 0xffffff, 0xe7e5e4);
        prism(g, { x: gx1 - 0.04, y: gy0, w: 0.08, h: gh }, z0, z1, 0xffffff, 0xd6d3d1);
      }

      // Tru rao goc hai ben & mat truoc
      drawPost(gx0, gy1);
      drawPost(gx1, gy0);
      for (const step of [2, 4]) {
        drawPost(gx0 + step, gy1);
        drawPost(gx1, gy0 + step);
      }
      drawPost(gx1, gy1);
    }

    // San tang 1
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        drawFloorTileCell(g, x, y, 0, floorTiles[`${x},${y}`], floorTheme, floorAlpha);
      }
    }

    // Bong chan tuong nhe ben trong phong
    for (let k = 1; k <= 4; k++) {
      const d = 0.06 * k;
      rhombus(g, { x: 0, y: 0, w: n, h: d }, 0, OUTLINE, 0.035 * floorAlpha);
      rhombus(g, { x: 0, y: 0, w: d, h: n }, 0, OUTLINE, 0.035 * floorAlpha);
    }
    g.poly(flat(P(0, 0), P(n, 0), P(n, n), P(0, n))).stroke({ width: 1.5, color: hex(floorTheme.floor.line), alpha: 0.5 * floorAlpha });
  }

  private drawWalls(n: number, theme: ThemeDef, ext: ExteriorState, hasFloor2: boolean) {
    const g = this.walls;
    g.clear();
    const wall = theme.wall;
    const { a, b, line } = wall;
    const face = (side: "left" | "right", t0: number, t1: number, z0: number, z1: number, color: string | number, alpha = 1) => {
      const pt = (t: number, z: number) => (side === "right" ? P(t, 0, z) : P(0, t, z));
      g.poly(flat(pt(t0, z0), pt(t1, z0), pt(t1, z1), pt(t0, z1))).fill({ color: side === "left" ? shade(color, 0.94) : color, alpha });
    };
    for (const side of ["left", "right"] as const) {
      const pt = (t: number, z: number) => (side === "right" ? P(t, 0, z) : P(0, t, z));
      const line2 = (t0: number, z0: number, t1: number, z1: number, w = 1, color: string | number = line, alpha = 0.5) => {
        const p0 = pt(t0, z0);
        const p1 = pt(t1, z1);
        g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: w, color: typeof color === "string" ? hex(color) : color, alpha });
      };
      face(side, 0, n, 0, WALL_H, a);
      switch (wall.pattern) {
        case "brick":
          for (let r = 1; r * 12 < WALL_H; r++) {
            line2(0, r * 12, n, r * 12);
            for (let t = (r % 2) * 0.25; t < n; t += 0.5) line2(t, (r - 1) * 12, t, r * 12, 1, line, 0.4);
          }
          break;
        case "stripe":
          for (let k = 0; k < n * 2; k++) if (k % 2) face(side, k / 2, (k + 1) / 2, 0, WALL_H, b);
          break;
        case "plain":
          face(side, 0, n, WALL_H - 10, WALL_H, b);
          break;
        case "panel":
          face(side, 0, n, 0, 38, b);
          line2(0, 38, n, 38, 2.5, line, 0.85);
          break;
        case "shoji":
          face(side, 0, n, 0, 20, b);
          for (let t = 0; t <= n; t += 1) line2(t, 20, t, WALL_H, 2.5, b, 0.9);
          for (let z = 40; z < WALL_H; z += 20) line2(0, z, n, z, 1, line, 0.45);
          break;
      }
      // Len chan tuong gon gang
      face(side, 0, n, 0, 5, shade(line, 0.85), 0.75);
    }

    // Vien cat 3D cutaway day dan o dinh tuong & hai dau tuong (giong Hinh 2)
    const T = 0.22;
    g.poly(flat(P(-T, -T, WALL_H), P(0, -T, WALL_H), P(0, n, WALL_H), P(-T, n, WALL_H)))
      .fill(0xf8fafc)
      .stroke({ width: 1, color: 0xcbd5e1 });
    g.poly(flat(P(-T, -T, WALL_H), P(n, -T, WALL_H), P(n, 0, WALL_H), P(0, 0, WALL_H)))
      .fill(0xf8fafc)
      .stroke({ width: 1, color: 0xcbd5e1 });
    // Mat cat dung o dau tuong trai (gy = n) va dau tuong phai (gx = n)
    g.poly(flat(P(-T, n, 0), P(0, n, 0), P(0, n, WALL_H), P(-T, n, WALL_H)))
      .fill(0xe2e8f0)
      .stroke({ width: 1, color: 0xcbd5e1 });
    g.poly(flat(P(n, -T, 0), P(n, 0, 0), P(n, 0, WALL_H), P(n, -T, WALL_H)))
      .fill(0xf1f5f9)
      .stroke({ width: 1, color: 0xcbd5e1 });

    // Cua so la do trang tri mua va gan len tuong (window_wall)

    if (!hasFloor2) {
      this.drawRoofCrown(g, n, n, WALL_H, ext, this.isNight());
    }
  }

  private redrawDynamic() {
    const now = this.clock();
    const sim = this.sim;
    const piles = sim ? sim.pileList() : [];
    let pileIdx = 0;
    let labelIdx = 0;
    let dishIdx = 0;
    const plates = new Map<number, { recipeId: string | null; dirty: boolean }>();
    this.stoveEmitters = [];
    if (sim) for (const p of sim.tablePlates()) plates.set(cellKey(p.cell.gx, p.cell.gy), p);

    const activeDoorId = this.scene?.exterior?.doorId ?? "door_wood_double";
    for (const it of this.items.values()) {
      const { def, item } = it;
      for (const { dyn } of it.pieces) dyn.clear();
      if (def.kind === "door" && it.pieces[0]) {
        const { dyn, piece } = it.pieces[0];
        const ext = EXTERIOR_ITEMS[activeDoorId];
        const frameCol = ext ? hex(ext.colors.main) : hex(def.colors.main);
        const leafCol = ext ? hex(ext.colors.top) : hex(def.colors.top);
        const accentCol = ext ? hex(ext.colors.accent) : hex(def.colors.accent);
        const isGlass = activeDoorId === "door_glass_modern";
        const isCrystal = activeDoorId === "door_crystal_arch_gem";
        const isTorii = activeDoorId === "door_torii_jp_gem";
        const { gx, gy } = piece.cell;
        const xW = gx + 0.04;
        const iy0 = gy + 0.13;
        const iy1 = gy + 0.87;
        const halfW = (iy1 - iy0) / 2;
        const iH = 66;
        const tOpen = Math.max(0, Math.min(1, this.doorOpen));
        const ang = tOpen * 1.15;

        const drawLeaf = (hingeY: number, dirSign: 1 | -1, withOpenSign: boolean) => {
          const tipX = xW + halfW * Math.sin(ang);
          const tipY = hingeY + dirSign * halfW * Math.cos(ang);
          const pt = (u: number, z: number) =>
            P(xW + (tipX - xW) * u, hingeY + (tipY - hingeY) * u, z);
          const quad = (u0: number, u1: number, z0: number, z1: number) =>
            flat(pt(u0, z0), pt(u1, z0), pt(u1, z1), pt(u0, z1));

          const bodyCol = isGlass
            ? 0x1f2937
            : isCrystal
              ? 0x1e3a8a
              : isTorii
                ? 0xb91c1c
                : shade(leafCol, dirSign > 0 ? 1.06 : 0.96);

          // Than canh cua chinh voi vien nau dam chuan sprite 2D
          dyn.poly(quad(0, 1, 2, iH))
            .fill(bodyCol)
            .stroke({ width: 1.4, color: OUTLINE, alpha: 0.9 });

          // O kinh phia tren
          const glassZ0 = isGlass ? 8 : 31;
          const glassZ1 = iH - 5;
          const glassCol = isGlass
            ? 0xbae6fd
            : isCrystal
              ? 0x93c5fd
              : isTorii
                ? 0xfef3c7
                : 0xfde68a;
          const glassAlpha = isGlass || isCrystal ? 0.8 : 0.92;
          dyn.poly(quad(0.16, 0.84, glassZ0, glassZ1))
            .fill({ color: glassCol, alpha: glassAlpha })
            .stroke({ width: 1.1, color: isCrystal ? 0xfacc15 : shade(frameCol, 0.78) });

          // Vat sang phan chieu cheo tren mat kinh
          dyn.poly(
            flat(
              pt(0.24, glassZ0 + 5),
              pt(0.46, glassZ0 + 5),
              pt(0.74, glassZ1 - 4),
              pt(0.52, glassZ1 - 4),
            ),
          ).fill({ color: 0xffffff, alpha: 0.42 });

          // Nan chia kinh (chu thap hoac nan Shoji Nhat)
          const midZ = (glassZ0 + glassZ1) / 2;
          const mulCol = isCrystal ? 0xfacc15 : isGlass ? 0x334155 : shade(frameCol, 0.85);
          if (!isGlass) {
            const m0 = pt(0.16, midZ);
            const m1 = pt(0.84, midZ);
            dyn.moveTo(m0.x, m0.y).lineTo(m1.x, m1.y).stroke({ width: 1.0, color: mulCol });
            const v0 = pt(0.5, glassZ0);
            const v1 = pt(0.5, glassZ1);
            dyn.moveTo(v0.x, v0.y).lineTo(v1.x, v1.y).stroke({ width: 1.0, color: mulCol });
          }

          // Pano go noi nua duoi canh cua
          if (!isGlass) {
            dyn.poly(quad(0.18, 0.82, 6, 25))
              .fill(shade(bodyCol, 0.84))
              .stroke({ width: 1.0, color: isCrystal ? 0xfacc15 : OUTLINE, alpha: 0.6 });
            dyn.poly(quad(0.26, 0.74, 9, 22)).fill(shade(bodyCol, 1.12));
          }

          // Tay nam dong / vang gan mep giua cua
          const h0 = pt(0.87, 27);
          const h1 = pt(0.87, 34);
          const handleCol = isGlass ? 0xe2e8f0 : isCrystal || isTorii ? 0xfacc15 : shade(accentCol, 1.08);
          dyn.moveTo(h0.x, h0.y).lineTo(h1.x, h1.y).stroke({ width: 2.4, color: OUTLINE });
          dyn.moveTo(h0.x, h0.y).lineTo(h1.x, h1.y).stroke({ width: 1.5, color: handleCol });

          // Bien treo nho xinh tren canh cua phai
          if (withOpenSign && !isGlass) {
            dyn.poly(quad(0.28, 0.72, 41, 50))
              .fill(0xfffbeb)
              .stroke({ width: 1.0, color: OUTLINE, alpha: 0.85 });
            const l0 = pt(0.36, 45.5);
            const l1 = pt(0.64, 45.5);
            dyn.moveTo(l0.x, l0.y).lineTo(l1.x, l1.y).stroke({ width: 1.3, color: 0xb45309 });
          }
        };

        // Ve canh xa truoc, canh gan sau de lop chong luon dung goc nhin Isometric
        drawLeaf(iy0, 1, true);
        drawLeaf(iy1, -1, false);
        continue;
      }
      if (def.kind === "stove") {
        const { dyn, piece } = it.pieces[0];
        const b = piece.box(0.08);
        const c = { x: b.x + b.w * 0.32, y: b.y + b.h * 0.5 };
        const slot = sim?.stoveSlots.get(item.uid);
        if (slot) {
          const ready = slot.status === "READY" || slot.finishAt <= now;
          const r = RECIPES[slot.recipeId];
          if (!ready) {
            const sp = P(c.x, c.y, 44);
            this.stoveEmitters.push({ kind: "smoke", x: sp.x, y: sp.y, seed: item.gx * 5 + item.gy, color: 0xffffff });
            for (let i = 0; i < 3; i++) {
              const f = P(c.x + (i - 1) * 0.08, c.y, 30);
              const h = 6 + Math.random() * 6;
              dyn.poly([f.x - 3, f.y, f.x + 3, f.y, f.x, f.y - h]).fill(i === 1 ? 0xfacc15 : 0xf97316);
            }
          }
          const pot = P(c.x, c.y, 32);
          dyn.ellipse(pot.x, pot.y, 9, 4).fill(0x57534e);
          dyn.roundRect(pot.x - 9, pot.y - 10, 18, 10, 3).fill(0x78716c);
          dyn.ellipse(pot.x, pot.y - 10, 9, 3.5).fill(r ? hex(r.color) : 0xa8a29e);
          if (ready) {
            if (this.hints) {
              const bp = P(c.x + 0.25, c.y - 0.25, 64);
              dyn.circle(bp.x, bp.y, 9).fill(0x16a34a).stroke({ width: 2, color: 0xffffff });
              dyn.moveTo(bp.x - 4, bp.y).lineTo(bp.x - 1, bp.y + 3).lineTo(bp.x + 4, bp.y - 3).stroke({ width: 2, color: 0xffffff });
            }
          } else {
            const total = Math.max(1, slot.finishAt - slot.startedAt);
            const prog = Math.min(1, Math.max(0, (now - slot.startedAt) / total));
            const bp = P(c.x + 0.2, c.y - 0.2, 62);
            dyn.roundRect(bp.x - 20, bp.y - 4, 40, 8, 4).fill({ color: 0x1c1917, alpha: 0.6 });
            dyn.roundRect(bp.x - 19, bp.y - 3, 38 * prog, 6, 3).fill(0xf59e0b);
          }
          if (slot.queuedRecipeId) {
            const q = P(c.x + 0.62, c.y - 0.1, 50);
            dyn.circle(q.x, q.y, 9).fill(0xffffff).stroke({ width: 1.5, color: 0x0d9488 });
            const qTex = dishTexture(slot.queuedRecipeId);
            if (qTex) this.placeDishSprite(dishIdx++, qTex, q.x, q.y, 15, dyn, 0.5);
            else drawDish(dyn, q.x, q.y + 1, RECIPES[slot.queuedRecipeId], 0.55);
          }
        } else if (this.hints && sim && !sim.readOnly) {
          const bp = P(c.x + 0.2, c.y - 0.2, 56);
          const pulse = 1 + Math.sin(this.time * 4) * 0.08;
          dyn.circle(bp.x, bp.y, 9 * pulse).fill(0xffffff).stroke({ width: 2, color: 0xf43f5e });
          dyn.moveTo(bp.x - 4, bp.y).lineTo(bp.x + 4, bp.y).moveTo(bp.x, bp.y - 4).lineTo(bp.x, bp.y + 4).stroke({ width: 2.5, color: 0xf43f5e });
        }
      } else if (def.kind === "counter") {
        const cap = def.capacity ?? 1;
        const { w, h } = footprint(def, item.rot);
        for (let k = 0; k < cap && pileIdx < piles.length; k++, pileIdx++) {
          const pile = piles[pileIdx];
          const t = (k + 0.5) / cap;
          const pos = w >= h ? { x: item.gx + w * t, y: item.gy + h / 2 } : { x: item.gx + w / 2, y: item.gy + h * t };
          const cell = { gx: Math.floor(pos.x), gy: Math.floor(pos.y) };
          const target = it.pieces.find((p) => p.piece.cell.gx === cell.gx && p.piece.cell.gy === cell.gy) ?? it.pieces[0];
          const counterZ = hasFurnitureSprite(def.id) ? 24 : 26;
          const base = P(pos.x, pos.y, counterZ);
          const tex = dishTexture(pile.recipeId);
          if (tex) {
            target.dyn.ellipse(base.x, base.y + 2, 11, 4.6).fill({ color: 0x2a1408, alpha: 0.22 });
            this.placeDishSprite(dishIdx++, tex, base.x, base.y + 2, 30, target.dyn, 0.68);
          } else {
            const stack = Math.min(4, Math.ceil(pile.left / 5));
            for (let s = 0; s < stack; s++) target.dyn.ellipse(base.x, base.y + 2 - s * 3, 10, 4.6).fill(0xffffff).stroke({ width: 1, color: 0xd6d3d1 });
            drawDish(target.dyn, base.x, base.y - stack * 3 + 1, RECIPES[pile.recipeId], 0.9);
          }
          const label = this.pileLabel(labelIdx++);
          label.text = `${pile.left}`;
          label.position.set(base.x + 13, base.y - 16);
          label.visible = true;
        }
      } else if (def.kind === "table") {
        const isSpriteTable = hasFurnitureSprite(def.id);
        for (const { dyn, piece } of it.pieces) {
          const p = plates.get(cellKey(piece.cell.gx, piece.cell.gy));
          if (!p) continue;
          const z = isSpriteTable ? 12 : def.style === "table_round" ? 22 : 25;
          const dx = isSpriteTable ? -4 : 0;
          const s = P(piece.cell.gx + 0.5, piece.cell.gy + 0.5, z);
          const fx = s.x + dx;
          const fy = s.y;
          if (p.dirty) {
            drawDirtyPlate(dyn, fx, fy);
          } else {
            const tex = p.recipeId ? dishTexture(p.recipeId) : null;
            if (tex) {
              dyn.ellipse(fx, fy + 1, 9.5, 4.2).fill({ color: 0x2a1408, alpha: 0.22 });
              this.placeDishSprite(dishIdx++, tex, fx, fy + 1, 26, dyn, 0.68);
            } else {
              drawDish(dyn, fx, fy - 2, p.recipeId ? RECIPES[p.recipeId] : undefined);
            }
          }
        }
      } else if (def.style === "aquarium") {
        for (const { dyn, piece } of it.pieces) drawFish(dyn, def, piece, this.time);
      }
    }
    for (let i = labelIdx; i < this.pileLabels.length; i++) this.pileLabels[i].visible = false;
    for (let i = dishIdx; i < this.dishSprites.length; i++) {
      const sp = this.dishSprites[i];
      if (sp && !sp.destroyed) sp.visible = false;
    }
  }

  private dishSprites: Sprite[] = [];

  private placeDishSprite(i: number, tex: Texture, x: number, y: number, size: number, ref: Graphics, anchorY = 0.68) {
    let sp = this.dishSprites[i];
    if (!sp || sp.destroyed) {
      sp = new Sprite(tex);
      sp.eventMode = "none";
      this.dishSprites[i] = sp;
    } else if (sp.texture !== tex) {
      sp.texture = tex;
    }
    sp.anchor.set(0.5, anchorY);
    const parent = ref.parent ?? this.objects;
    if (sp.parent !== parent) parent.addChild(sp);
    sp.width = size;
    sp.height = size;
    sp.position.set(x, y);
    sp.zIndex = ref.zIndex + 0.05;
    sp.visible = ref.visible;
  }

  private pileLabel(i: number) {
    let t = this.pileLabels[i];
    if (!t) {
      t = new Text({ text: "", style: textStyle(11, "#78350f", "#ffffff", 3) });
      this.overlay.addChild(t);
      this.pileLabels[i] = t;
    }
    return t;
  }

  /* ───────── Chế độ trang trí ───────── */

  private drawBuild() {
    const g = this.grid;
    g.clear();
    this.ghost.clear();
    const scene = this.scene;
    const build = this.build;
    if (!scene || !build) return;
    const n = scene.gridSize;
    const zOff = (build.activeFloor ?? 1) === 2 ? FLOOR2_Z : 0;
    for (let i = 0; i <= n; i++) {
      const a = P(i, 0, zOff);
      const b = P(i, n, zOff);
      const c = P(0, i, zOff);
      const d = P(n, i, zOff);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).moveTo(c.x, c.y).lineTo(d.x, d.y).stroke({ width: 1, color: 0x78350f, alpha: 0.25 });
    }
    const activeLayout = (build.activeFloor ?? 1) === 2 ? (scene.layoutFloor2 ?? []) : scene.layout;
    const sel = build.selectedUid ? activeLayout.find((i) => i.uid === build.selectedUid) : null;
    if (sel) {
      const def = FURNITURE[sel.itemId];
      if (def) for (const c of cellsOf(sel, def)) rhombus(g, { x: c.gx, y: c.gy, w: 1, h: 1 }, zOff + 0.5, 0x22c55e, 0.35);
    }
    const gh = build.ghost;
    if (gh) {
      const def = FURNITURE[gh.itemId];
      if (!def) return;
      for (const c of cellsOf(gh, def)) rhombus(g, { x: c.gx, y: c.gy, w: 1, h: 1 }, zOff + 0.5, build.ghostValid ? 0x22c55e : 0xef4444, 0.45);
      if (def.mount === "wall") {
        if (def.style === "window") drawWallWindow(this.ghost, def, gh, zOff, this.isNight());
        else drawPainting(this.ghost, def, gh, zOff);
      }
      else for (const pc of piecesOf(gh, def)) this.drawPiece(this.ghost, gh, def, pc, zOff);
      this.ghost.alpha = 0.8;
    }
  }

  /* ───────── Vòng lặp vẽ ───────── */

  private tick = (t: { deltaMS: number }) => {
    if (this.disposed) return;
    const dt = t.deltaMS / 1000;
    this.time += dt;
    const sim = this.sim;
    if (sim) {
      sim.update(dt);
      this.syncAgents(sim);
      this.syncFloats(sim);
      const doorItem = this.scene?.layout.find((i) => FURNITURE[i.itemId]?.kind === "door");
      const targetOpen = doorItem
        ? (sim.customers.some(
            (c) =>
              (c.state === "walkIn" || c.state === "leaving") &&
              c.pos.x < 1.35 &&
              Math.abs(c.pos.y - (doorItem.gy + 0.5)) < 1.15
          )
            ? 1
            : 0)
        : 0;
      const speed = targetOpen > this.doorOpen ? 8 : 5;
      this.doorOpen += (targetOpen - this.doorOpen) * Math.min(1, dt * speed);
      if (Math.abs(this.doorOpen - targetOpen) < 0.01) this.doorOpen = targetOpen;
      if (Math.abs(targetOpen - this.lastDoorTarget) > 0 || (this.doorOpen > 0 && this.doorOpen < 1)) {
        this.lastDoorTarget = targetOpen;
        this.dynTimer = 0;
      }
    }
    this.dynTimer -= dt;
    if (this.dynTimer <= 0) {
      this.dynTimer = 0.15;
      this.redrawDynamic();
    }
    this.drawFx();
    this.animateSelection();
  };

  private drawFx() {
    const g = this.fx;
    g.clear();
    const T = this.time;
    const nightBoost = this.isNight() ? 2.4 : 1;
    this.drawCritters(T);
    for (const e of [...this.emitters, ...this.stoveEmitters]) {
      switch (e.kind) {
        case "smoke":
          for (let i = 0; i < 5; i++) {
            const t = (T * 0.45 + i / 5 + e.seed * 0.13) % 1;
            const x = e.x + Math.sin(t * 7 + i * 1.7 + e.seed) * (3 + t * 7);
            const y = e.y - t * 46;
            g.circle(x, y, 3 + t * 6).fill({ color: 0xffffff, alpha: 0.42 * (1 - t) });
          }
          break;
        case "glow": {
          const p = 1 + Math.sin(T * 2.2 + e.seed) * 0.08;
          for (const [r, a] of [[38, 0.055], [26, 0.08], [16, 0.12]])
            g.circle(e.x, e.y, r * p * (nightBoost > 1 ? 1.25 : 1)).fill({ color: e.color, alpha: Math.min(0.4, a * nightBoost) });
          break;
        }
        case "candle": {
          const f = Math.sin(T * 13 + e.seed) * 0.6;
          g.ellipse(e.x + f * 0.5, e.y - 5, 2 + f * 0.2, 4).fill(0xfbbf24);
          g.circle(e.x, e.y - 4, 16).fill({ color: e.color, alpha: 0.1 * nightBoost });
          break;
        }
        case "bubbles":
          for (let i = 0; i < 5; i++) {
            const t = (T * 0.35 + i / 5 + e.seed * 0.07) % 1;
            const x = e.x - 10 + ((i * 37 + e.seed) % 20);
            const y = e.y - t * 24;
            g.circle(x, y, 1.2 + t * 1.4).stroke({ width: 1, color: 0xffffff, alpha: 0.8 * (1 - t * 0.6) });
          }
          break;
        case "sparkle":
          for (let i = 0; i < 3; i++) {
            const t = (T * 0.6 + i / 3 + e.seed * 0.09) % 1;
            const a = Math.sin(t * Math.PI);
            drawSpark(g, e.x + Math.sin(i * 2.4 + e.seed) * 12, e.y - 6 + Math.cos(i * 1.7 + e.seed) * 10, 2 + a * 3, e.color, a);
          }
          break;
        case "spray":
          for (let i = 0; i < 8; i++) {
            const t = (T * 0.9 + i / 8 + e.seed * 0.05) % 1;
            const dir = ((i % 4) - 1.5) * 9;
            g.circle(e.x + dir * t, e.y - Math.sin(t * Math.PI) * 14 + t * 20, 1.6).fill({ color: e.color, alpha: 0.9 * (1 - t * 0.6) });
          }
          break;
        case "petals":
          for (let i = 0; i < 4; i++) {
            const t = (T * 0.18 + i / 4 + e.seed * 0.07) % 1;
            g.ellipse(e.x - 14 + ((i * 23 + e.seed) % 30) + Math.sin(t * 8 + i) * 5, e.y + t * 50, 2.2, 1.3).fill({ color: e.color, alpha: 1 - t });
          }
          break;
        case "notes":
          for (let i = 0; i < 3; i++) {
            const t = (T * 0.3 + i / 3 + e.seed * 0.11) % 1;
            const x = e.x + Math.sin(t * 6 + i * 2) * 14 + (i - 1) * 6;
            const y = e.y - t * 40;
            const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
            g.ellipse(x, y, 3, 2.3).fill({ color: e.color, alpha: a });
          }
          break;
      }
    }
  }

  private drawCritters(T: number) {
    const g = this.critters;
    g.clear();
    const sim = this.sim;
    if (!sim) return;
    for (const c of sim.customers) {
      if (!c.isVip || c.state === "passing") continue;
      const p = P(c.pos.x, c.pos.y);
      const pulse = 1 + Math.sin(T * 3 + c.id) * 0.08;
      g.ellipse(p.x, p.y, 20 * pulse, 9 * pulse).fill({ color: 0xfacc15, alpha: 0.28 });
    }
    for (const m of sim.pests) {
      const p = P(m.pos.x, m.pos.y);
      const f = m.facing;
      g.ellipse(p.x, p.y - 4, 7.5, 4.8).fill(0x9ca3af).stroke({ width: 1, color: OUTLINE, alpha: 0.6 });
      g.circle(p.x + f * 6, p.y - 6, 3.6).fill(0x9ca3af).stroke({ width: 1, color: OUTLINE, alpha: 0.6 });
    }
  }

  private animateSelection() {
    const g = this.selGlow;
    g.clear();
    const uid = this.build?.selectedUid;
    const zOff = (this.build?.activeFloor ?? 1) === 2 ? FLOOR2_Z : 0;
    for (const it of this.items.values()) {
      const lift = uid === it.item.uid ? -Math.abs(Math.sin(this.time * 3.2)) * 5 - 2 : 0;
      for (const p of it.pieces) {
        if (p.base.y !== lift) p.base.y = lift;
        if (p.dyn.y !== lift) p.dyn.y = lift;
      }
    }
    if (!uid) return;
    const sel = this.items.get(uid);
    if (!sel || sel.def.mount === "wall") return;
    const { w, h } = footprint(sel.def, sel.item.rot);
    rhombus(g, { x: sel.item.gx - 0.1, y: sel.item.gy - 0.1, w: w + 0.2, h: h + 0.2 }, zOff + 0.3, 0x5eead4, 0.28);
  }

  private syncAgents(sim: Simulation) {
    const seen = new Set<string>();
    const hideF1Agents = (this.scene?.floors ?? 1) >= 2 && this.floorView === "2";
    for (const c of sim.customers) {
      const key = `c${c.id}`;
      seen.add(key);
      let a = this.agents.get(key);
      if (!a) {
        a = new Chibi({ role: null, outfit: c.isVip ? { hat: "none", shirt: "vest", color: "#7c2d12" } : { hat: "none", shirt: "tee", color: c.shirt }, pants: c.isVip ? "#1c1917" : c.pants, skin: c.skin, hair: c.hair, seed: `c${c.id}`, vip: c.isVip });
        this.agents.set(key, a);
        this.objects.addChild(a.root);
      }
      a.root.visible = !hideF1Agents;
      const agentParent = c.pos.x < -0.15 ? this.outsideAgents : this.objects;
      if (a.root.parent !== agentParent) agentParent.addChild(a.root);
      const sitting = c.state === "seated" || c.state === "eating";
      const walking = !!c.path.length;
      this.placeAgent(a, c.pos.x, c.pos.y, c.facing, sitting, c.step, walking);
      a.animate(this.time, { walking, sitting, waving: false, stirring: false, sweeping: false, trayUp: false, asleep: false });
      if (hideF1Agents) this.dropBubble(key);
      else this.customerBubble(key, c, a);
    }
    for (const s of sim.staff) {
      const key = `s${s.id}`;
      seen.add(key);
      let a = this.agents.get(key);
      const base = staffBase(s.id);
      const lookDef: CharacterLook = { role: s.role, outfit: s.outfit, pants: "#3f3a36", skin: base.skin, hair: base.hair, seed: s.id };
      const look = lookKey(lookDef);
      if (a && a.key !== look) {
        a.root.destroy({ children: true });
        a = undefined;
      }
      if (!a) {
        a = new Chibi(lookDef, look);
        this.agents.set(key, a);
        this.objects.addChild(a.root);
      }
      a.root.visible = !s.hidden && !hideF1Agents;
      const walking = !!s.path.length;
      this.placeAgent(a, s.pos.x, s.pos.y, s.facing, false, s.step, walking);
      const waving = s.task.type === "entertain" && !walking && !s.asleep;
      a.animate(this.time, {
        walking,
        sitting: false,
        waving,
        stirring: s.role === "CHEF" && !walking && !s.asleep && (s.task.type === "collect" || s.task.type === "idle"),
        sweeping: s.role === "CLEANER" && s.task.type === "clean" && !walking,
        trayUp: s.role === "WAITER" && walking && s.carry?.kind === "dish",
        asleep: s.asleep,
      });
      if (waving) a.body.y = -Math.abs(Math.sin(this.time * 4.5)) * 4;
      this.staffCarry(a, s);
      if (s.hidden || hideF1Agents) this.dropBubble(key);
      else this.staffBubble(key, s, a);
    }
    for (const [key, a] of this.agents)
      if (!seen.has(key)) {
        a.root.destroy({ children: true });
        this.agents.delete(key);
        this.dropBubble(key);
      }
  }

  private placeAgent(a: Chibi, x: number, y: number, facing: 1 | -1, sitting: boolean, step: number, walking: boolean) {
    const p = P(x, y);
    a.root.position.set(p.x, p.y);
    a.root.zIndex = zOf(x + y - 1, sitting ? 6 : 5);
    a.body.scale.x = facing;
    const swing = walking ? Math.sin(step) * 2.2 : 0;
    a.legL.visible = a.legR.visible = !sitting;
    a.legL.y = swing;
    a.legR.y = -swing;
    a.body.y = sitting ? -11 : walking ? -Math.abs(Math.sin(step)) * 1.8 : 0;
    a.shadow.visible = !sitting;
  }

  private staffCarry(a: Chibi, s: SimStaff) {
    const c = s.carry;
    const tex = c && c.kind === "dish" ? dishTexture(c.recipeId) : null;
    const key = !c ? "" : c.kind === "dirty" ? "dirty" : `${c.kind}:${c.recipeId}:${tex ? 1 : 0}`;
    a.setCarry(
      `${s.role}:${key}`,
      (g) => {
        if (!c) return;
        if (c.kind === "dirty") drawDirtyPlate(g, 9, -17);
        else if (c.kind === "dish") {
          if (s.role === "WAITER") {
            g.ellipse(10, -14, 13, 5).fill(0xcbd5e1).stroke({ width: 1, color: OUTLINE, alpha: 0.5 });
            g.ellipse(10, -15, 11, 4).fill(0xf1f5f9);
          }
          if (!tex) drawDish(g, 10, -18, RECIPES[c.recipeId], 0.85);
        } else {
          g.roundRect(3, -24, 16, 10, 3).fill(0x78716c);
          g.ellipse(11, -24, 8, 3).fill(hex(RECIPES[c.recipeId]?.color ?? "#a8a29e"));
        }
      },
      tex ? { tex, x: 10, y: -15, size: 22 } : null,
    );
  }

  private bubble(key: string, build: (c: Container) => void, rebuildKey: string) {
    let b = this.bubbles.get(key);
    if (b && b.label !== rebuildKey) {
      b.destroy({ children: true });
      b = undefined;
      this.bubbles.delete(key);
    }
    if (!b) {
      b = new Container();
      b.label = rebuildKey;
      build(b);
      this.overlay.addChild(b);
      this.bubbles.set(key, b);
    }
    return b;
  }

  private dropBubble(key: string) {
    const b = this.bubbles.get(key);
    if (!b) return;
    b.destroy({ children: true });
    this.bubbles.delete(key);
  }

  private customerBubble(key: string, c: SimCustomer, a: Chibi) {
    if (c.state === "seated" && c.order) {
      const tex = dishTexture(c.order);
      const special = !!this.sim && c.order === this.sim.dishOfDay;
      const b = this.bubble(
        key,
        (box) => {
          const g = new Graphics();
          g.roundRect(-21, -46, 42, 40, 14).fill(0xffffff).stroke({ width: 1.5, color: OUTLINE, alpha: 0.45 });
          g.poly([-6, -7, 6, -7, 0, 3]).fill(0xffffff);
          const ring = new Graphics();
          ring.label = "ring";
          box.addChild(g, ring);
          if (tex) {
            const sp = new Sprite(tex);
            sp.anchor.set(0.5);
            sp.width = sp.height = 27;
            sp.position.set(0, -26);
            box.addChild(sp);
          } else {
            const d = new Graphics();
            drawDish(d, 0, -24, RECIPES[c.order!], 0.95);
            box.addChild(d);
          }
          if (special) {
            const k = new Graphics();
            drawCrown(k, 15, -44, 0.9);
            box.addChild(k);
          }
        },
        `order:${c.order}:${tex ? 1 : 0}:${special ? 1 : 0}`,
      );
      const ring = b.getChildByLabel("ring") as Graphics | null;
      const f = Math.max(0, Math.min(1, c.patience / c.maxPatience));
      const served = !!c.waiterId;
      if (ring) {
        const color = served || f > 0.5 ? 0x22c55e : f > 0.25 ? 0xf59e0b : 0xef4444;
        ring.clear();
        ring.circle(0, -26, 16).stroke({ width: 3.6, color: 0xe7e5e4 });
        if (f > 0) {
          ring.moveTo(0, -42);
          ring.arc(0, -26, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (served ? 1 : f));
          ring.stroke({ width: 3.6, color, cap: "round" });
        }
      }
      b.position.set(a.root.x, a.root.y - 50);
      return;
    }
    this.dropBubble(key);
  }

  private staffBubble(key: string, s: SimStaff, a: Chibi) {
    if (s.asleep) {
      const b = this.bubble(
        key,
        (box) => {
          const t = new Text({ text: "Z z z", style: textStyle(13, "#4338ca", "#ffffff", 3) });
          t.anchor.set(0.5);
          box.addChild(t);
        },
        "sleep",
      );
      b.position.set(a.root.x + 10, a.root.y - 62 - Math.sin(this.time * 2) * 3);
      return;
    }
    this.dropBubble(key);
  }

  private syncFloats(sim: Simulation) {
    const live = new Set<number>();
    for (const f of sim.floats) {
      live.add(f.id);
      let c = this.floats.get(f.id);
      if (!c) {
        c = new Container();
        const t = new Text({ text: f.text, style: textStyle(15, f.color, "#ffffff", 4) });
        t.anchor.set(0, 0.5);
        const icon = new Graphics();
        if (f.icon === "coin") drawCoin(icon, -9, 0);
        else if (f.icon === "star") drawStar(icon, -9, 0);
        c.addChild(icon, t);
        this.overlay.addChild(c);
        this.floats.set(f.id, c);
        if (!sim.readOnly && this.cb.onReward && (f.icon === "coin" || f.text.endsWith("EXP"))) {
          const p = P(f.x, f.y);
          const s = this.world.scale.x;
          this.cb.onReward(f.icon === "coin" ? "coin" : "exp", this.world.x + p.x * s, this.world.y + (p.y - 40) * s);
        }
      }
      const p = P(f.x, f.y);
      c.position.set(p.x - 8, p.y - 48 - f.age * 26);
      c.alpha = Math.max(0, 1 - f.age / 1.6);
    }
    for (const [id, c] of this.floats)
      if (!live.has(id)) {
        c.destroy({ children: true });
        this.floats.delete(id);
      }
  }

  /* ───────── Camera & input ───────── */

  /** Vung hoat dong (Quan + Khu vuon + vien canh quan gon) de khoa camera */
  private cameraBounds() {
    const n = this.scene?.gridSize ?? 8;
    const hasFloor2 = (this.scene?.floors ?? 1) >= 2 && this.floorView !== "1";
    const extraTop = hasFloor2 ? FLOOR2_Z + FLOOR2_WALL_H + 34 : WALL_H + 24;
    const { gx0, gy0, cols } = GARDEN_BOUNDS;
    const minX = P(0, n).x - 130;
    const maxX = Math.max(P(n, 0).x, P(gx0 + cols, gy0).x) + 130;
    const minY = Math.min(P(0, 0).y - extraTop, P(gx0, gy0).y - 36) - 90;
    const maxY = P(n, n).y + 110;
    return { minX, maxX, minY, maxY };
  }

  /** Khoang dem HUD dong theo chieu cao man hinh (may tinh & dien thoai doc/ngang) */
  private viewportPads() {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const shortLandscape = sh < 520;
    const mobile = sw < 640;
    return {
      top: shortLandscape ? 42 : mobile ? 56 : this.padTop,
      bottom: shortLandscape ? 62 : mobile ? 76 : this.padBottom,
    };
  }

  /** Muc zoom xa toi da: khong cho thu nho lo khoang co trong qua rong tren man hinh rong hay dien thoai */
  private minZoom() {
    const n = this.scene?.gridSize ?? 8;
    const sw = Math.max(1, this.app.screen.width);
    const { top: pTop, bottom: pBot } = this.viewportPads();
    const sh = Math.max(1, this.app.screen.height - pTop - pBot);
    const b = this.cameraBounds();
    const boundsW = Math.max(1, b.maxX - b.minX);
    const boundsH = Math.max(1, b.maxY - b.minY);
    const isPortrait = sh > sw * 1.05;

    if (isPortrait) {
      return Math.max(0.68, Math.min(1.45, sw / (n * 64 * 1.12)));
    }

    const noVoidW = sw / (boundsW * 1.16);
    const fitAll = Math.min(sw / boundsW, sh / boundsH);
    const roomFloor = sw / (n * 64 * 1.95);
    return Math.max(0.9, Math.min(2.05, Math.max(noVoidW, fitAll, roomFloor)));
  }

  private clampedPose(scale: number, wx: number, wy: number) {
    const minZ = this.minZoom();
    const s = Math.max(minZ, Math.min(2.6, scale));
    const sw = this.app.screen.width;
    const { top: pTop, bottom: pBot } = this.viewportPads();
    const sh = Math.max(1, this.app.screen.height - pTop - pBot);
    const b = this.cameraBounds();
    const viewW = sw / s;
    const viewH = sh / s;

    let x = wx;
    let y = wy;

    if (viewW >= b.maxX - b.minX) {
      x = sw / 2 - ((b.minX + b.maxX) / 2) * s;
    } else {
      x = Math.max(sw - b.maxX * s, Math.min(-b.minX * s, x));
    }

    if (viewH >= b.maxY - b.minY) {
      y = pTop + sh / 2 - ((b.minY + b.maxY) / 2) * s;
    } else {
      y = Math.max(pTop + sh - b.maxY * s, Math.min(pTop - b.minY * s, y));
    }

    return { scale: s, x, y };
  }

  private cancelCamAnim() {
    this.camTarget = null;
    if (this.camRaf) {
      cancelAnimationFrame(this.camRaf);
      this.camRaf = 0;
    }
  }

  private animateCameraTo(scale: number, wx: number, wy: number) {
    if (!this.scene) return;
    this.camTarget = this.clampedPose(scale, wx, wy);
    if (this.camRaf) return;
    const step = () => {
      if (this.disposed || !this.camTarget || this.drag || this.pinch) {
        this.camTarget = null;
        this.camRaf = 0;
        return;
      }
      const curS = this.world.scale.x;
      const curX = this.world.x;
      const curY = this.world.y;
      const t = this.camTarget;
      const ds = t.scale - curS;
      const dx = t.x - curX;
      const dy = t.y - curY;
      if (Math.abs(ds) < 0.0015 && Math.abs(dx) < 0.45 && Math.abs(dy) < 0.45) {
        this.world.scale.set(t.scale);
        this.world.position.set(t.x, t.y);
        this.camTarget = null;
        this.camRaf = 0;
        return;
      }
      const ease = 0.24;
      const next = this.clampedPose(curS + ds * ease, curX + dx * ease, curY + dy * ease);
      this.world.scale.set(next.scale);
      this.world.position.set(next.x, next.y);
      this.camRaf = requestAnimationFrame(step);
    };
    this.camRaf = requestAnimationFrame(step);
  }

  /** Giu camera nam gon trong vung Quan + Khu vuon */
  private clampCamera() {
    if (!this.scene) return;
    if (this.drag || this.pinch) this.cancelCamAnim();
    const p = this.clampedPose(this.world.scale.x, this.world.x, this.world.y);
    if (p.scale !== this.world.scale.x) this.world.scale.set(p.scale);
    this.world.position.set(p.x, p.y);
  }

  fit(animate = false) {
    const scene = this.scene;
    if (!scene) return;
    const n = scene.gridSize;
    const hasFloor2 = (scene.floors ?? 1) >= 2 && this.floorView !== "1";
    const extraTop = hasFloor2 ? FLOOR2_Z + FLOOR2_WALL_H + 34 : WALL_H + 54;
    const left = P(0, n).x - 24;
    const right = P(n, 0).x + 24;
    const top = P(0, 0).y - extraTop;
    const bottom = P(n, n + 1.4).y + 12;
    const sw = this.app.screen.width;
    const { top: pTop, bottom: pBot } = this.viewportPads();
    const sh = Math.max(1, this.app.screen.height - pTop - pBot);
    const roomW = n * 64;
    const roomH = n * 32 + (hasFloor2 ? FLOOR2_Z + FLOOR2_WALL_H + 24 : WALL_H + 14);
    const b = this.cameraBounds();
    const boundsW = Math.max(1, b.maxX - b.minX);
    const isPortrait = sh > sw * 1.05;

    let scale: number;
    if (!CUTAWAY_VIEW) {
      scale = Math.max(0.45, Math.min(1.65, Math.min(sw / (right - left), sh / (bottom - top))));
    } else if (isPortrait) {
      const byW = sw / (roomW * 0.9);
      const byH = sh / (roomH * 1.15);
      scale = Math.max(0.84, Math.min(1.85, Math.min(byW, byH)));
    } else {
      const coverW = sw / (boundsW * 0.96);
      const byRoomW = sw / (roomW * 1.45);
      const byRoomH = sh / (roomH * 1.02);
      scale = Math.max(1.08, Math.min(2.35, Math.max(coverW, Math.min(byRoomW, byRoomH))));
    }
    scale = Math.max(this.minZoom(), scale);

    let tx: number;
    let ty: number;
    if (CUTAWAY_VIEW) {
      const focus = P(n * 0.48, n * 0.52, hasFloor2 ? FLOOR2_Z * 0.45 : 26);
      tx = sw / 2 - focus.x * scale;
      ty = pTop + sh / 2 - focus.y * scale;
    } else {
      tx = sw / 2 - ((left + right) / 2) * scale;
      ty = pTop + sh / 2 - ((top + bottom) / 2) * scale;
    }

    if (animate) {
      this.animateCameraTo(scale, tx, ty);
    } else {
      this.cancelCamAnim();
      const p = this.clampedPose(scale, tx, ty);
      this.world.scale.set(p.scale);
      this.world.position.set(p.x, p.y);
    }
  }

  zoomBy(factor: number) {
    this.zoomAt(this.app.screen.width / 2, this.app.screen.height / 2, factor);
  }

  private zoomAt(sx: number, sy: number, factor: number) {
    const base = this.camTarget ?? { scale: this.world.scale.x, x: this.world.x, y: this.world.y };
    const old = base.scale;
    const next = Math.max(this.minZoom(), Math.min(2.6, old * factor));
    const wx = (sx - base.x) / old;
    const wy = (sy - base.y) / old;
    this.animateCameraTo(next, sx - wx * next, sy - wy * next);
  }

  private local(e: PointerEvent | WheelEvent) {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private toWorld(sx: number, sy: number) {
    const s = this.world.scale.x;
    return { x: (sx - this.world.x) / s, y: (sy - this.world.y) / s };
  }

  private cellAt(sx: number, sy: number): Cell {
    const w = this.toWorld(sx, sy);
    const zOff = (this.build?.activeFloor ?? 1) === 2 ? FLOOR2_Z : 0;
    const g = screenToGrid(w.x, w.y + zOff);
    return { gx: Math.floor(g.gx), gy: Math.floor(g.gy) };
  }

  private pick(sx: number, sy: number): TapInfo {
    const cell = this.cellAt(sx, sy);
    const w = this.toWorld(sx, sy);
    const zOff = (this.build?.activeFloor ?? 1) === 2 ? FLOOR2_Z : 0;
    let staffId: string | null = null;
    if (this.sim && !((this.scene?.floors ?? 1) >= 2 && this.floorView === "2"))
      for (const s of this.sim.staff) {
        const p = P(s.pos.x, s.pos.y);
        if (Math.abs(w.x - p.x) < 13 && w.y < p.y + 4 && w.y > p.y - 50) staffId = s.id;
      }
    let pestId: number | null = null;
    if (this.sim && !this.sim.readOnly && !((this.scene?.floors ?? 1) >= 2 && this.floorView === "2"))
      for (const m of this.sim.pests) {
        const p = P(m.pos.x, m.pos.y);
        if (Math.abs(w.x - p.x) < 18 && w.y < p.y + 8 && w.y > p.y - 22) pestId = m.id;
      }
    let itemUid: string | null = null;
    let best = -Infinity;
    const targetFloor2 = (this.build?.activeFloor ?? 1) === 2;
    for (const it of this.items.values()) {
      const { def, item } = it;
      const itemIsF2 = !!this.scene?.layoutFloor2?.some((x) => x.uid === item.uid);
      if (this.build && itemIsF2 !== targetFloor2) continue;
      const itemZ = itemIsF2 ? FLOOR2_Z : 0;
      let hit = false;
      if (def.mount === "wall") {
        const onRight = item.gy === 0;
        const a = onRight ? P(item.gx, 0, itemZ + 84) : P(0, item.gy, itemZ + 84);
        const b = onRight ? P(item.gx + 1, 0, itemZ + 42) : P(0, item.gy + 1, itemZ + 42);
        hit = w.x >= Math.min(a.x, b.x) && w.x <= Math.max(a.x, b.x) && w.y >= Math.min(a.y, b.y) - 6 && w.y <= Math.max(a.y, b.y) + 6;
      } else {
        const { w: fw, h: fh } = footprint(def, item.rot);
        const corners = [P(item.gx, item.gy, itemZ), P(item.gx + fw, item.gy, itemZ), P(item.gx + fw, item.gy + fh, itemZ), P(item.gx, item.gy + fh, itemZ)];
        const xs = corners.map((c) => c.x);
        const ys = corners.map((c) => c.y);
        const inFoot = itemZ === zOff && cell.gx >= item.gx && cell.gx < item.gx + fw && cell.gy >= item.gy && cell.gy < item.gy + fh;
        hit = inFoot || (w.x >= Math.min(...xs) + 8 && w.x <= Math.max(...xs) - 8 && w.y <= Math.max(...ys) - 6 && w.y >= Math.min(...ys) - HEIGHT[def.style]);
      }
      if (!hit) continue;
      const d = (itemIsF2 ? 500 : 0) + (def.mount === "wall" ? -100 : item.gx + item.gy);
      if (d > best) [best, itemUid] = [d, item.uid];
    }
    return { gx: cell.gx, gy: cell.gy, itemUid, staffId, pestId };
  }

  private onDown = (e: PointerEvent) => {
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    try {
      this.app.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* bỏ qua */
    }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.drag = null;
      this.pinch = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        scale: this.world.scale.x,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        wx: this.world.x,
        wy: this.world.y,
      };
      return;
    }
    if (this.pointers.size > 2) return;
    if (this.build?.paintTileId !== undefined && this.build?.paintTileId !== null) {
      this.cb.onPaintTile?.(this.cellAt(p.x, p.y));
      this.drag = { mode: "paint", sx: p.x, sy: p.y, wx: this.world.x, wy: this.world.y, moved: false };
      return;
    }
    const item = this.cb.onDragStart?.(this.pick(p.x, p.y)) ?? false;
    this.drag = { mode: item ? "item" : "pan", sx: p.x, sy: p.y, wx: this.world.x, wy: this.world.y, moved: false };
  };

  private onMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const next = Math.max(this.minZoom(), Math.min(2.5, (this.pinch.scale * d) / Math.max(1, this.pinch.d)));
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const wx = (this.pinch.mx - this.pinch.wx) / this.pinch.scale;
      const wy = (this.pinch.my - this.pinch.wy) / this.pinch.scale;
      this.world.scale.set(next);
      this.world.position.set(mx - wx * next, my - wy * next);
      this.clampCamera();
      return;
    }
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) d.moved = true;
    if (!d.moved) return;
    if (d.mode === "paint") this.cb.onPaintTile?.(this.cellAt(p.x, p.y));
    else if (d.mode === "pan") this.world.position.set(d.wx + p.x - d.sx, d.wy + p.y - d.sy);
    else this.cb.onDragMove?.(this.cellAt(p.x, p.y));
      this.clampCamera();
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      this.drag = null;
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.mode === "item") {
      this.cb.onDragEnd?.(this.cellAt(p.x, p.y));
      if (!d.moved) this.cb.onTap(this.pick(p.x, p.y));
      return;
    }
    if (!d.moved) this.cb.onTap(this.pick(p.x, p.y));
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = this.local(e);
    this.zoomAt(p.x, p.y, e.deltaY < 0 ? 1.1 : 1 / 1.1);
  };
}

function textStyle(size: number, fill: string, stroke?: string, strokeWidth = 0): TextStyleOptions {
  return {
    fontFamily: FONT,
    fontSize: size,
    fontWeight: "800",
    fill,
    ...(stroke ? { stroke: { color: stroke, width: strokeWidth } } : {}),
  };
}
