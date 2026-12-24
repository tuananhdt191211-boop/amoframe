import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { garland, PALACE_DEFAULT } from "../palace";
import { clamp01, easeIn, easeInOut, easeOut, easeOutBack, fitDistance, flowerPlane, flowerTextures, initialOf, luminance, mix, phase, rgbCss, rng, splitName, type Ctx, type Handle } from "./kit";

/**
 * Cửa cung điện châu Âu: hai cánh vòm sơn mịn, phào chỉ và hoa lá chạm dát vàng, huy hiệu chữ lồng trên đỉnh vòm,
 * tấm bầu dục men ngà ghi tên hai bạn, hoa hồng và mẫu đơn thật kết quanh (xếp theo tên và ngày cưới, xem ../palace.ts).
 * Nắng qua ô cửa sổ quét vào, vàng sáng lên, hoa nở, tên hiện ra. Chạm: hai cánh mở vào trong, tấm tên tách đôi,
 * nắng và cánh hoa ùa ra, máy quay đi qua cửa. Nền trong suốt nên cửa mở là lộ chính tấm thiệp.
 */

const R = 4.5; // nửa bề ngang cửa, cũng là bán kính vòm
const FLOOR = -9.2;
const SPRING = 2.9; // chân vòm
const DOOR_Z = -0.55; // cửa lùi vào trong tường
const OX = 3.05; // tấm tên bầu dục
const OY = 3.9;
const OC = 0.35;

export type P2 = [number, number];

/* ───────── Hình học phào chỉ và hoa lá chạm ───────── */

/** Mặt trước phải quay về phía khách (+z): lật thứ tự đỉnh nếu ngược */
function faceFront(geo: THREE.BufferGeometry) {
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  let z = 0;
  for (let i = 0; i < n.count; i++) z += n.getZ(i);
  if (z < 0) {
    const ix = geo.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, a);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/** Quét một mặt cắt phào (lệch vào trong, độ nổi) dọc theo đường; góc nhọn được cắt vát như thợ mộc */
export function moulding(path: P2[], prof: P2[], closed: boolean) {
  const n = path.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [path[i], path[(i + 1) % n]];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const sign = area > 0 ? 1 : -1;
  const dir = (i: number): P2 | null => {
    if (!closed && (i < 0 || i >= n - 1)) return null;
    const [a, b] = [path[(i + n) % n], path[(i + 1 + n) % n]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const rows = path.map((p, i) => {
    const d0 = dir(i - 1) ?? dir(i)!;
    const d1 = dir(i) ?? d0;
    const m: P2 = [-(d0[1] + d1[1]), d0[0] + d1[0]];
    const l = Math.hypot(...m) || 1;
    const cos = (m[0] * -d0[1] + m[1] * d0[0]) / l;
    return { p, m: [(m[0] / l / cos) * sign, (m[1] / l / cos) * sign] as P2, sharp: d0[0] * d1[0] + d0[1] * d1[1] < 0.93 };
  });
  const pos: number[] = [];
  const idx: number[] = [];
  const k = prof.length;
  const row = (i: number) => {
    const { p, m } = rows[i % n];
    for (const [d, z] of prof) pos.push(p[0] + m[0] * d, p[1] + m[1] * d, z);
  };
  row(0);
  let last = 0;
  for (let i = 1; i <= (closed ? n : n - 1); i++) {
    row(i);
    const cur = last + 1;
    for (let j = 0; j < k - 1; j++) {
      const [a, b, c, d] = [last * k + j, last * k + j + 1, cur * k + j, cur * k + j + 1];
      idx.push(a, c, b, b, c, d);
    }
    last = cur;
    if (rows[i % n].sharp && i < (closed ? n : n - 1)) {
      row(i);
      last++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return faceFront(g);
}

/** Mặt cắt cong: nối các điểm bằng đường mượt */
export const profile = (pts: P2[], n = 14): P2[] => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal").getPoints(n).map((p) => [p.x, p.y]);

/** Dây xoắn dát vàng: cành cuộn dần thành vòng, đầu là hạt tròn. Bắt đầu ở gốc, đi theo `ang` */
function curl(len: number, ang: number, turn: number, r0: number): { geo: THREE.BufferGeometry; pts: P2[]; angs: number[] } {
  const N = 64;
  const pts: P2[] = [[0, 0]];
  const angs = [ang];
  for (let i = 1; i <= N; i++) {
    const s = i / N;
    const a = ang + turn * (-0.35 * Math.sin(s * Math.PI * 0.8) + Math.pow(s, 2.6));
    const [x, y] = pts[i - 1];
    pts.push([x + (Math.cos(a) * len) / N, y + (Math.sin(a) * len) / N]);
    angs.push(a);
  }
  const pos: number[] = [];
  const idx: number[] = [];
  const S = 10;
  for (let i = 0; i <= N; i++) {
    const r = r0 * (1 - 0.62 * (i / N)) * Math.min(1, 0.35 + i / 6);
    for (let j = 0; j <= S; j++) {
      const b = (j / S) * Math.PI * 2;
      pos.push(pts[i][0] - Math.sin(angs[i]) * Math.cos(b) * r, pts[i][1] + Math.cos(angs[i]) * Math.cos(b) * r, r * 0.7 + Math.sin(b) * r);
      if (i < N && j < S) {
        const o = i * (S + 1) + j;
        idx.push(o, o + 1, o + S + 1, o + 1, o + S + 2, o + S + 1);
      }
    }
  }
  const tube = new THREE.BufferGeometry();
  tube.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  tube.setIndex(idx);
  tube.computeVertexNormals();
  // Pháp tuyến phải hướng ra khỏi lòng ống
  const nn = tube.attributes.normal;
  let out = 0;
  for (let j = 0; j <= S; j++) out += nn.getZ((N / 2) * (S + 1) + j) * Math.sin((j / S) * Math.PI * 2);
  if (out < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    tube.setIndex(idx);
    tube.computeVertexNormals();
  }
  const ball = new THREE.SphereGeometry(r0 * 0.85, 14, 10);
  ball.translate(pts[N][0], pts[N][1], r0 * 0.6);
  ball.deleteAttribute("uv");
  return { geo: mergeGeometries([tube, ball])!, pts, angs };
}

/** Lá ô rô chạm nổi: mép răng cưa mềm, sống lá lõm, ngọn cong lên. Gốc ở (0,0), mọc theo +y, dài 1 */
export function acanthus(lobes = 4, wide = 0.36) {
  const NU = 34;
  const NV = 12;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const t = i / NU;
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8);
    const lobe = lobes ? 1 - 0.3 * Math.pow(Math.abs(Math.sin(t * Math.PI * lobes)), 3) * (1 - t * 0.6) : 1;
    const w = wide * env * lobe * (1 - t * 0.35);
    for (let j = 0; j <= NV; j++) {
      const v = (j / NV) * 2 - 1;
      const av = Math.abs(v);
      const lift = lobes ? 0.05 * Math.sin(t * Math.PI * lobes * 2 - av * 2.4) * av * env : 0;
      const z = 0.05 + env * (0.13 * Math.sqrt(1 - av * av * 0.98) - 0.075 * Math.exp(-av * 9)) + lift + 0.17 * t * t * t;
      pos.push(v * w, t + av * av * w * 0.42, z);
      if (i < NU && j < NV) {
        const o = i * (NV + 1) + j;
        idx.push(o, o + 1, o + NV + 1, o + 1, o + NV + 2, o + NV + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return faceFront(g);
}

/** Đặt một hình lên mặt phẳng cửa: vị trí, góc của trục y, cỡ, lật ngang */
export function placed(geo: THREE.BufferGeometry, x: number, y: number, ang: number, s: number, flip = false, z = 0) {
  const g = geo.clone();
  if (flip) {
    g.scale(-1, 1, 1);
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, a);
    }
    g.computeVertexNormals();
  }
  g.scale(s, s, s);
  g.rotateZ(ang);
  g.translate(x, y, z);
  return g;
}

/** Nửa mảng hoa văn đối xứng: hai dây xoắn mang lá, dựng quanh gốc tọa độ, trải sang +x; kèm bản lật */
export function rinceau(size: number) {
  const leaf = acanthus();
  const slim = acanthus(0, 0.2);
  const half: THREE.BufferGeometry[] = [];
  const arm = (len: number, ang: number, turn: number, r: number, at: P2 = [0, 0]) => {
    const c = curl(len, ang, turn, r);
    half.push(placed(c.geo, at[0], at[1], 0, 1));
    const n = Math.round(len / 0.42);
    for (let i = 1; i < n; i++) {
      const k = Math.round((i / n) * 44);
      const s = (i % 2 ? 1 : -1) * Math.sign(turn);
      half.push(placed(s < 0 ? leaf : slim, at[0] + c.pts[k][0], at[1] + c.pts[k][1], c.angs[k] - Math.PI / 2 + s * 0.75, (s < 0 ? 0.62 : 0.42) * (1 - (i / n) * 0.45)));
    }
    return c;
  };
  arm(3.6, 0.35, 5.6, 0.085);
  arm(2.6, -0.5, -5.2, 0.075);
  half.push(placed(leaf, 0.06, 0.05, -0.5, 1.05), placed(leaf, 0.06, -0.05, Math.PI + 0.62, 0.85));
  const one = mergeGeometries(half.map((g) => (g.deleteAttribute("uv"), g)))!;
  const both = [one, placed(one, 0, 0, 0, 1, true), placed(leaf, 0, 0.05, 0, 1.25, false, 0.06), placed(leaf, 0, -0.05, Math.PI, 0.95, false, 0.06)];
  return mergeGeometries(both)!.scale(size, size, size);
}

/* ───────── Đường bao ───────── */

export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = lerpA(a0, a1, i / n);
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});
const lerpA = (a: number, b: number, k: number) => a + (b - a) * k;

/** Một ô của cánh cửa: mép khe cách `seam`, mép bản lề lùi `inset`; `top` là số thì ô chữ nhật, không thì theo vòm */
function leafOutline(side: 1 | -1, seam: number, inset: number, y0: number, top?: number): P2[] {
  const r = R - inset;
  const pts: P2[] = top !== undefined ? [[seam, y0], [r, y0], [r, top], [seam, top]] : [[seam, y0], [r, y0], ...arc(0, SPRING, r, 0, Math.acos(seam / r), 30)];
  return pts.map(([x, y]) => [x * side, y]);
}
const toShape = (pts: P2[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

/* ───────── Tranh vẽ bằng canvas ───────── */

function canvasTex(ctx: Ctx, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  return t;
}

/** Chữ trên tấm tên (nền trong suốt), khung chữ nhật ngoại tiếp hình bầu dục */
function nameTexture(ctx: Ctx, ink: string, gold: string) {
  const { data } = ctx;
  const W = 1000;
  const H = Math.round((W * OY) / OX);
  return canvasTex(ctx, W, H, (g) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const text = (s: string, y: number, size: number, max: number, color: string, family: string, weight = 400, spacing = 0) => {
      if ("letterSpacing" in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
      g.font = `${weight} ${size}px ${family}`;
      const w = g.measureText(s).width;
      if (w > max) g.font = `${weight} ${(size * max) / w}px ${family}`;
      g.fillStyle = g.strokeStyle = color;
      g.lineWidth = 3;
      g.fillText(s, W / 2, y);
      if (weight <= 400) g.strokeText(s, W / 2, y);
    };
    const name = (s: string, y: number, dir: number) => {
      g.font = `400 150px ${data.nameFamily}`;
      const [a, b] = splitName(s, (x) => g.measureText(x).width, 900);
      if (!b) return text(a, y, 150, 760, ink, data.nameFamily);
      text(a, y - 52 + dir * 14, 108, 740, ink, data.nameFamily);
      text(b, y + 52 + dir * 14, 108, 740, ink, data.nameFamily);
    };
    name(data.groomName, H * 0.325, -1);
    text("&", H * 0.472, 132, 300, gold, data.nameFamily);
    name(data.brideName, H * 0.615, 1);
    g.fillStyle = gold;
    g.fillRect(W / 2 - 90, H * 0.735, 180, 3);
    text(data.dateText, H * 0.785, 52, 430, ink, data.headingFamily, 600, 5);
  });
}

/** Nắng qua cửa sổ ô vuông và tán lá: chiếu bằng đèn như máy chiếu */
function sunPattern() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1d1b1a";
  g.fillRect(0, 0, S, S);
  g.filter = "blur(5px)";
  g.fillStyle = "#fff";
  for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) g.fillRect(96 + i * 112, -30 + j * 98, 98, 86);
  g.fillStyle = "rgba(20,18,18,0.62)";
  const q = rng(12);
  for (let i = 0; i < 90; i++) {
    const [x, y] = [330 + (q() - 0.3) * 260, q() * 330 - 30];
    g.save();
    g.translate(x, y);
    g.rotate(q() * 6.3);
    g.beginPath();
    g.ellipse(0, 0, 9 + q() * 15, 4 + q() * 6, 0, 0, 7);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function marble(ctx: Ctx, base: THREE.Color) {
  const t = canvasTex(ctx, 512, 512, (g) => {
    g.fillStyle = rgbCss(base);
    g.fillRect(0, 0, 512, 512);
    const q = rng(5);
    g.filter = "blur(2px)";
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(110,98,90,${0.05 + q() * 0.13})`;
      g.lineWidth = 0.8 + q() * 3.5;
      let [x, y] = [q() * 512, -10];
      g.beginPath();
      g.moveTo(x, y);
      while (y < 520) {
        x += (q() - 0.42) * 46;
        y += 12 + q() * 26;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.filter = "none";
    g.strokeStyle = "rgba(90,78,70,0.45)";
    g.lineWidth = 3;
    g.strokeRect(0, 0, 512, 512);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ───────── Cảnh ───────── */

export async function palaceScene(ctx: Ctx): Promise<Handle> {
  const { scene, camera, palette, data, reduced } = ctx;
  const colors = data.palace ?? PALACE_DEFAULT;
  const wallC = new THREE.Color(colors.wall);
  const goldC = new THREE.Color(colors.gold);
  const dark = luminance(wallC) < 0.3;
  scene.environmentIntensity = dark ? 0.6 : 0.34;

  const paint = new THREE.MeshPhysicalMaterial({ color: wallC, roughness: 0.55, clearcoat: dark ? 0.12 : 0.25, clearcoatRoughness: 0.4, envMapIntensity: dark ? 0.45 : 1, specularIntensity: dark ? 0.35 : 1 });
  const field = new THREE.MeshPhysicalMaterial({ color: mix(wallC, dark ? "#000000" : "#8a7256", dark ? 0.3 : 0.07), roughness: 0.6, clearcoat: dark ? 0.1 : 0.2, clearcoatRoughness: 0.45, envMapIntensity: dark ? 0.45 : 1, specularIntensity: dark ? 0.35 : 1 });
  const gold = new THREE.MeshStandardMaterial({ color: goldC, metalness: 1, roughness: 0.3, envMapIntensity: dark ? 2.6 : 4.2 });
  const enamel = new THREE.MeshPhysicalMaterial({ color: 0xfbf5ea, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.15 });

  const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* Phào: gờ lớn bo tròn, máng lõm, rồi chỉ nhỏ */
  const rail = profile([[0, 0], [0.03, 0.13], [0.12, 0.19], [0.21, 0.13], [0.25, 0.05]]);
  const cove = profile([[0.25, 0.05], [0.33, 0.045], [0.43, 0.09], [0.47, 0.0]]);
  const bead = profile([[0, 0], [0.03, 0.06], [0.075, 0.07], [0.11, 0]], 8);
  const panel = (parent: THREE.Object3D, path: P2[], z: number, inner = false) => {
    put(parent, moulding(path, rail, true), gold, 0, 0, z);
    put(parent, moulding(path, cove, true), paint, 0, 0, z);
    if (inner) put(parent, moulding(path, bead.map(([d, h]) => [d + 0.68, h]), true), gold, 0, 0, z);
  };

  /* ---- Tường, khung vòm ---- */
  const room = new THREE.Group();
  scene.add(room);
  const wall = new THREE.Shape([[-40, -30], [40, -30], [40, 30], [-40, 30]].map(([x, y]) => new THREE.Vector2(x, y)));
  const opening: P2[] = [[-R, FLOOR - 1], [R, FLOOR - 1], ...arc(0, SPRING, R, 0, Math.PI, 72)];
  wall.holes.push(new THREE.Path(opening.map(([x, y]) => new THREE.Vector2(x, y))));
  put(room, new THREE.ExtrudeGeometry(wall, { depth: 1, bevelEnabled: false }), paint, 0, 0, -1);
  // Đường vòm hở ở sàn: đi từ chân trái lên vòm sang chân phải
  const arch: P2[] = [[-R, FLOOR], ...arc(0, SPRING, R, Math.PI, 0, 80), [R, FLOOR]];
  const outward = (pts: P2[]): P2[] => pts.map(([d, z]) => [-d, z]);
  put(room, moulding(arch, outward(profile([[0, 0], [0.02, 0.16], [0.1, 0.2], [0.17, 0.12]], 10)), false), gold);
  put(room, moulding(arch, outward(profile([[0.17, 0.12], [0.3, 0.15], [0.52, 0.17], [0.6, 0.3], [0.72, 0.34]], 14)), false), paint);
  put(room, moulding(arch, outward(profile([[0.72, 0.34], [0.8, 0.42], [0.9, 0.36], [0.96, 0.2], [0.97, 0]], 12)), false), gold);
  // Tường hai bên: ô phào cao; phía trên: đường gờ trần
  for (const s of [-1, 1]) {
    for (const [a, b] of [[6.5, 11.6], [12.8, 20], [21.2, 29]] as const) {
      const box = (y0: number, y1: number): P2[] => [[a * s, y0], [b * s, y0], [b * s, y1], [a * s, y1]];
      panel(room, box(-5.6, 8.2), 0, true);
      panel(room, box(FLOOR + 0.9, -6.5), 0, true);
    }
  }
  const crownP = profile([[0, 0], [0.1, 0.5], [0.3, 0.62], [0.5, 0.3], [0.9, 0.24], [1.2, 0.8], [1.5, 1]], 20);
  put(room, moulding([[-40, 10.3], [40, 10.3]], outward(crownP), false), paint);
  put(room, moulding([[-40, 10.2], [40, 10.2]], bead.map(([d, h]) => [d * 1.5, h * 1.6]), false), gold);

  /* ---- Sàn đá ---- */
  const stone = marble(ctx, dark ? mix(wallC, "#f3ece2", 0.72) : new THREE.Color("#f4eee6"));
  stone.repeat.set(16, 8);
  const floor = put(room, new THREE.PlaneGeometry(64, 32), new THREE.MeshPhysicalMaterial({ map: stone, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.12 }), 0, FLOOR, 15);
  floor.rotation.x = -Math.PI / 2;

  /* ---- Huy hiệu chữ lồng trên đỉnh vòm ---- */
  const crest = new THREE.Group();
  crest.position.set(0, SPRING + R + 0.75, 0.35);
  room.add(crest);
  const swirl = rinceau(0.95);
  put(crest, swirl, gold, 0, -0.12, 0.02);
  const badge = new THREE.SphereGeometry(0.92, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  badge.rotateX(Math.PI / 2);
  badge.scale(1, 1.14, 0.24);
  put(crest, badge, enamel, 0, 0, 0.36);
  put(crest, moulding(arcEllipse(0.9, 1.03, 0, Math.PI * 2, 72).slice(0, -1), outward(profile([[-0.04, 0], [0, 0.2], [0.1, 0.27], [0.2, 0.2], [0.24, 0]], 12)), true), gold, 0, 0, 0.32);
  const ink = rgbCss(mix(palette.text, "#120805", 0.5));
  const goldInk = rgbCss(mix(goldC, "#4a2a06", 0.72));
  const mono = canvasTex(ctx, 400, 460, (g) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = ink;
    const text = `${initialOf(data.groomName)}${initialOf(data.brideName)}`;
    g.font = `600 190px ${data.headingFamily}`;
    const w = g.measureText(text).width;
    if (w > 290) g.font = `600 ${(190 * 290) / w}px ${data.headingFamily}`;
    g.fillText(text, 200, 236);
  });
  const monoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.72), new THREE.MeshStandardMaterial({ map: mono, transparent: true, roughness: 0.9, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2 }));
  monoMesh.position.set(0, 0, 0.62);
  crest.add(monoMesh);

  /* ---- Hai cánh cửa ---- */
  const reveal = { value: 0 };
  const namesTex = nameTexture(ctx, ink, goldInk);
  const nameMat = new THREE.MeshStandardMaterial({ map: namesTex, transparent: true, roughness: 0.9, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
  // Tên hiện dần như được viết: từ trái sang, từ trên xuống
  nameMat.onBeforeCompile = (s) => {
    s.uniforms.uReveal = reveal;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uReveal;")
      .replace("#include <map_fragment>", "#include <map_fragment>\nfloat ord = vMapUv.x * 0.35 + (1.0 - vMapUv.y) * 0.65;\ndiffuseColor.a *= uReveal >= 0.999 ? 1.0 : smoothstep(ord + 0.03, ord - 0.03, uReveal * 1.1);");
  };
  const ornament = rinceau(0.52);
  const doors = ([-1, 1] as const).map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * R, 0, DOOR_Z);
    const leaf = new THREE.Group();
    leaf.position.x = -side * R;
    hinge.add(leaf);
    scene.add(hinge);
    const G = 0.015;
    put(leaf, new THREE.ExtrudeGeometry(toShape(leafOutline(side, G, 0.02, FLOOR + 0.03)), { depth: 0.4, bevelEnabled: false }), paint, 0, 0, -0.4);
    // Ô trên theo vòm, ô giữa thấp, ô chân cửa
    const up = leafOutline(side, 0.5, 0.55, -5.0);
    const low = leafOutline(side, 0.5, 0.55, FLOOR + 0.65, -5.65);
    for (const path of [up, low]) {
      put(leaf, new THREE.ShapeGeometry(toShape(path)), field, 0, 0, 0.012);
      panel(leaf, path, 0.01);
    }
    put(leaf, ornament, gold, side * (R / 2 - 0.02), (FLOOR + 0.65 - 5.65) / 2, 0.02);
    // Nẹp khe giữa hai cánh
    put(leaf, moulding([[side * G, FLOOR + 0.05], [side * G, SPRING + R - 0.06]], profile([[0, 0], [0.01, 0.1], [0.06, 0.12], [0.1, 0]], 8).map(([d, z]) => [side < 0 ? d : -d, z]), false), gold);

    // Nửa tấm tên
    const half = arcEllipse(OX, OY, -Math.PI / 2, Math.PI / 2, 56).map(([x, y]) => [x * side, y] as P2);
    const plate = new THREE.ExtrudeGeometry(toShape(half), { depth: 0.2, bevelEnabled: false });
    put(leaf, plate, enamel, 0, OC, 0.02);
    put(leaf, moulding(half, outward(profile([[-0.1, 0], [-0.08, 0.32], [0.02, 0.42], [0.16, 0.36], [0.22, 0.24], [0.3, 0.27], [0.38, 0.2], [0.4, 0]], 22)), false), gold, 0, OC, 0.02);
    put(leaf, moulding(half, profile([[0.22, 0.2], [0.24, 0.235], [0.28, 0.235], [0.3, 0.2]], 6), false), gold, 0, OC, 0.02);
    const face = new THREE.PlaneGeometry(OX, OY * 2);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, side < 0 ? uv.getX(i) * 0.5 : 0.5 + uv.getX(i) * 0.5);
    const names = new THREE.Mesh(face, nameMat);
    names.position.set((side * OX) / 2, OC, 0.225);
    leaf.add(names);

    // Tay nắm
    const knob = new THREE.Group();
    knob.position.set(side * 0.26, -5.32, 0.02);
    leaf.add(knob);
    const plateGeo = new THREE.SphereGeometry(0.2, 32, 12, 0, 7, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.35);
    put(knob, plateGeo, gold);
    put(knob, new THREE.CylinderGeometry(0.05, 0.07, 0.3, 16).rotateX(Math.PI / 2), gold, 0, 0, 0.15);
    put(knob, new THREE.SphereGeometry(0.17, 28, 20), gold, 0, 0, 0.38);
    return { hinge, leaf, side };
  });
  const leafOf = (x: number) => doors[x < 0 ? 0 : 1].leaf;

  /* ---- Lá chạm vàng ôm tấm tên ---- */
  const leafGeo = acanthus(3, 0.3);
  const q = rng(77);
  type Grow = { o: THREE.Object3D; at: number; s: number; rot: number; spin: number };
  const grow: Grow[] = [];
  const FX = OX + 0.32;
  const FY = OY + 0.32;
  for (const s of [-1, 1])
    for (let i = 0; i < 19; i++) {
      const t = (i + 0.4) / 19;
      const a = -Math.PI / 2 + s * t * Math.PI * 0.965;
      const [x, y] = [Math.cos(a) * FX, OC + Math.sin(a) * FY];
      const tang = Math.atan2(Math.cos(a) * FY * s, -Math.sin(a) * FX * s);
      for (const out of i % 2 ? [1] : [-0.55, 1]) {
        const m = put(leafOf(s), leafGeo, gold, x, y, 0.12);
        const size = (out > 0 ? 1.15 : 0.8) * (1.12 - t * 0.5) * (0.92 + q() * 0.16);
        const rot = tang - Math.PI / 2 - s * out * 0.78;
        m.scale.setScalar(size);
        m.rotation.z = rot;
        grow.push({ o: m, at: 0.5 + t * 1.1, s: size, rot, spin: s * 0.5 });
      }
    }

  /* ---- Hoa thật ---- */
  const flowers = await flowerTextures(ctx, 5);
  const blooms = flowers.length ? garland({ groom: data.groomName, bride: data.brideName, date: data.dateText, salt: data.motifSalt }, flowers.length) : [];
  for (const b of blooms) {
    const f = flowers[b.f];
    const [x, y] = [b.x * FX, OC + b.y * FY];
    const size = b.size * OX * 2.15;
    const g = new THREE.Group();
    const m = flowerPlane(f, size);
    (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.8;
    m.receiveShadow = true;
    g.add(m);
    g.position.set(x, y, 0.42 + b.z * 0.16);
    g.rotation.set((q() - 0.5) * 0.3, (q() - 0.5) * 0.3, 0);
    leafOf(x).add(g);
    grow.push({ o: g, at: 1.0 + (1 - b.z / 2.6) * 1.3, s: 1, rot: b.rot, spin: 0.9 });
  }

  /* ---- Ánh sáng ---- */
  scene.add(new THREE.HemisphereLight(0xfffaf2, rgbCss(mix(wallC, "#6b5038", 0.4)), dark ? 0.7 : 0.42));
  const key = new THREE.SpotLight(0xfff0dc, 2.2, 0, 0.42, 0.7, 0);
  key.position.set(-15, 17, 30);
  key.target.position.set(0, -1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  key.shadow.camera.near = 15;
  key.shadow.camera.far = 60;
  scene.add(key, key.target);
  const sun = new THREE.SpotLight(0xffdfae, 0, 0, 0.4, 0.4, 0);
  sun.position.set(-20, 13, 26);
  sun.target.position.set(1.5, -1.5, 0);
  sun.map = sunPattern();
  // Three chỉ chiếu `map` khi đèn có bóng; bóng đã do đèn chính lo nên bản đồ bóng của đèn này rất nhỏ
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.06;
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 60;
  scene.add(sun, sun.target);
  const back = new THREE.PointLight(0xffe9c8, 0, 0, 2);
  back.position.set(0, 0, -5);
  scene.add(back);

  /* ---- Nắng sau cửa, cánh hoa ---- */
  const glowTex = canvasTex(ctx, 256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [k, a] of [[0, 1], [0.35, 0.92], [0.7, 0.4], [1, 0]] as const) gr.addColorStop(k, `rgba(255,251,242,${a})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(26, 36), glowMat);
  glow.position.set(0, -0.5, -7);
  scene.add(glow);
  const NP = 70;
  const petalGeo = new THREE.PlaneGeometry(0.42, 0.5, 5, 6);
  const pp = petalGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const [x, y] = [pp.getX(i) / 0.21, pp.getY(i) / 0.25];
    const w = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(y * 0.96), 2.4))) * (1 - 0.35 * Math.max(0, -y));
    pp.setXYZ(i, x * w * 0.21, y * 0.25, 0.1 * x * x + 0.07 * y * y);
  }
  petalGeo.computeVertexNormals();
  const petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffe6de, emissiveIntensity: 0.32 }), NP);
  petals.frustumCulled = false;
  petals.castShadow = false;
  const tint = new THREE.Color(dark ? "#f3b9b4" : "#efa9a4");
  const seeds = Array.from({ length: NP }, (_, i) => {
    petals.setColorAt(i, mix(new THREE.Color("#fff4ec"), tint, q() * 0.5));
    return { x: (q() - 0.5) * 13, y: q(), z: 1.5 + q() * 7, v: 0.045 + q() * 0.04, p: q() * 6.3, r: q() * 6.3, k: 0.6 + q() * 0.6 };
  });
  scene.add(petals);
  const dummy = new THREE.Object3D();

  let openAt = -1;
  let from = 0;
  let dist = 40;
  const MAKE = 3.4;
  return {
    resize() {
      dist = fitDistance(camera, 10.9, 23);
    },
    open(t) {
      if (openAt >= 0) return;
      openAt = t;
      from = t;
    },
    update(t) {
      const s = openAt < 0 ? 0 : t - openAt;
      // Chạm sớm thì hoa nở và tên hiện nốt thật nhanh
      const mk = reduced ? 9 : openAt < 0 ? t : from + (Math.max(MAKE, from) - from) * easeOut(clamp01(s / 0.4)) + s;
      reveal.value = easeInOut(phase(mk, 1.1, 2.1));
      for (const g of grow) {
        const k = phase(mk, g.at, 0.9);
        g.o.visible = k > 0;
        g.o.scale.setScalar(Math.max(0.001, g.s * (k >= 1 ? 1 : easeOutBack(k))));
        g.o.rotation.z = g.rot + (1 - easeOut(k)) * g.spin;
      }
      const dawn = easeInOut(phase(mk, 0, 1.8));
      key.intensity = (dark ? 1.2 : 0.75) + dawn * (dark ? 1 : 0.35);
      sun.intensity = dawn * (dark ? 2 : 2.1);
      sun.target.position.x = 1.5 - (1 - dawn) * 7 + (reduced ? 0 : Math.sin(t * 0.22) * 0.5);

      const a = easeInOut(phase(s, 0.15, 1.9)) * 1.82;
      for (const d of doors) d.hinge.rotation.y = d.side * a;
      const push = easeInOut(phase(s, 0.55, 2.1));
      const sway = (reduced ? 0 : 1) * (1 - push);
      camera.position.set(Math.sin(t * 0.32) * 1.5 * sway, 0.4 * sway + Math.sin(t * 0.25 + 1) * 0.5 * sway - push * 0.6, dist + (3.2 - dist) * push);
      camera.lookAt(0, -0.6 * push, -4 * push);
      const flash = phase(s, 0.15, 0.6) * (1 - easeInOut(phase(s, 0.8, 1.05)));
      glowMat.opacity = flash * 0.9;
      back.intensity = flash * 420;

      for (let i = 0; i < NP; i++) {
        const p = seeds[i];
        const fall = (p.y + t * p.v) % 1;
        const b = easeOut(phase(s, 0.3, 2.2));
        dummy.position.set(p.x + Math.sin(t * 0.7 + p.p) * 0.9 + p.x * b * 0.4, 12 - fall * 23 + b * 2.5, p.z + b * dist * 0.2 * p.k);
        // Lúc mở: nửa số cánh hoa bay ra từ trong cửa
        if (openAt >= 0 && i % 2) {
          const e = phase(s, 0.35 + (p.y % 0.5), 1.9);
          dummy.position.set(p.x * (0.2 + e * 0.9), -4 + p.y * 8 + e * 2, -4 + e * dist * 0.42 * p.k);
        }
        dummy.rotation.set(t * 0.8 * p.k + p.r, t * 0.6 + p.p, p.r);
        dummy.scale.setScalar(i % 2 && openAt < 0 ? 0 : p.k * phase(mk, 1.2, 1) * (1 - easeIn(phase(s, 2, 0.7))));
        dummy.updateMatrix();
        petals.setMatrixAt(i, dummy.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;
    },
  };
}

function arcEllipse(rx: number, ry: number, a0: number, a1: number, n: number): P2[] {
  return arc(0, 0, 1, a0, a1, n).map(([x, y]) => [x * rx, y * ry]);
}
