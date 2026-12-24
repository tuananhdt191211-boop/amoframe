import * as THREE from "three";
import type { CraftColors } from "../craft-paint";

/**
 * Đồ nghề chung cho các màn mở đầu 3D (WebGL, Three.js).
 * Vật thể dựng bằng hình học thật + chất liệu ảnh chụp thật (giấy cotton, vải lanh, hoa) + ánh sáng môi trường,
 * chữ được "in" lên giấy bằng canvas: mực thường, ép nhũ (kim loại) và in chìm (bump).
 */

export type SceneData = {
  groomName: string;
  brideName: string;
  dateText: string;
  guestName?: string;
  /** font-family đã nạp của mẫu */
  nameFamily: string;
  headingFamily: string;
  flowers: string[];
  /** ảnh cưới của cặp đôi (album), có thể rỗng */
  photos: string[];
  sealFinish?: "matte" | "pearl" | "metallic";
  /** Thư tay (src/cards): `groomName` là người nhận, cảnh in "Gửi … / từ …" thay cho tên hai bạn; `flowers` là hình của mẫu */
  note?: { from: string; paper: string; deep: string };
  /** Hoa văn dập nổi trên nắp phong bì cách tân (cảnh emboss) */
  emboss?: "baroque" | "lace";
  /** Lót phong bì trơn, chữ in chìm bằng mực thay cho giấy in hoa và nhũ (cảnh envelope) */
  letterpress?: boolean;
  /** Màn "Nghề Việt": bảng màu chỉ / trai / mực / men, và id mẫu để hoa văn mỗi mẫu một khác */
  craft?: CraftColors;
  motifSalt?: string;
  /** Cửa cung điện: màu tường và màu vàng */
};

export type Palette = {
  accent: THREE.Color;
  env: THREE.Color;
  surface: THREE.Color;
  seal: THREE.Color;
  paper: THREE.Color;
  text: THREE.Color;
  /** màu tấm (cánh cổng sơn son...) */
  panel: THREE.Color;
};

export type Ctx = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  palette: Palette;
  tex: { paper: THREE.Texture; linen: THREE.Texture; paperImg: HTMLImageElement; linenImg: HTMLImageElement };
  data: SceneData;
  /** Hình của mẫu thư tay (chỉ có khi data.note) */
  art?: ArtPic[];
  reduced: boolean;
};

export type ArtPic = { tex: THREE.Texture; img: HTMLImageElement; aspect: number };

export type Handle = {
  /** t: giây kể từ khi dựng cảnh; dt: giây từ khung trước */
  update(t: number, dt: number): void;
  /** t: thời điểm (đồng hồ của cảnh) khách chạm mở */
  open(t: number): void;
  resize(aspect: number): void;
};

export type Builder = (ctx: Ctx) => Handle | Promise<Handle>;

/* ---------------- Thời gian & nội suy ---------------- */

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const phase = (t: number, start: number, dur: number) => clamp01((t - start) / dur);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x: number) => x * x * x;
export const easeOutBack = (x: number) => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

/** Khoảng cách camera để khung w×h (đơn vị thế giới) vừa màn hình */
export function fitDistance(camera: THREE.PerspectiveCamera, w: number, h: number) {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(h / 2 / tan, w / 2 / (tan * camera.aspect));
}

/* ---------------- Màu & font lấy từ mẫu thiệp ---------------- */

/** Đổi một giá trị màu CSS bất kỳ (kể cả var(), color-mix()) thành [r,g,b] 0–255 bằng cách tô 1 pixel */
export function cssToRgb(host: HTMLElement, value: string): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.style.display = "none";
  host.appendChild(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#000";
  g.fillStyle = computed;
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

export function readPalette(host: HTMLElement) {
  const read = (v: string) => cssToRgb(host, v);
  const raw = {
    accent: read("var(--accent)"),
    env: read("var(--env)"),
    surface: read("var(--surface)"),
    seal: read("var(--seal, var(--accent))"),
    paper: read("var(--paper, var(--surface))"),
    text: read("var(--text)"),
    panel: read("var(--panel, var(--env))"),
  };
  const toColor = ([r, g, b]: number[]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const palette = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, toColor(v)])) as Palette;
  const css = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, `rgb(${v.join(",")})`])) as Record<keyof Palette, string>;
  return { palette, css };
}

/** font-family thật của một class next/font, chờ font tải xong (tối đa 2.5s) */
export async function loadFamily(host: HTMLElement, className: string, sample: string) {
  const probe = document.createElement("span");
  probe.className = className;
  probe.style.display = "none";
  host.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily || "serif";
  probe.remove();
  try {
    await Promise.race([document.fonts.load(`64px ${family}`, sample), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* dùng font dự phòng */
  }
  return family;
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Màu THREE → chuỗi CSS (sRGB) để vẽ canvas */
export function rgbCss(c: THREE.Color) {
  return c.getStyle(THREE.SRGBColorSpace);
}

/** Trộn màu (trong không gian sRGB như color-mix của CSS) */
export function mix(a: THREE.Color, b: THREE.Color | string, k: number) {
  const bb = typeof b === "string" ? new THREE.Color(b) : b;
  return a.clone().lerp(bb, k);
}

export function luminance(c: THREE.Color) {
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/* ---------------- Giấy in: màu + nhũ + in chìm ---------------- */

export const FOIL = "#c9a14e";

/** Chia tên thành hai dòng cân nhau khi dài hơn `limit`; tên ngắn hoặc một từ thì giữ nguyên */
export function splitName(str: string, width: (s: string) => number, limit: number): [string, string?] {
  const words = str.split(" ");
  if (words.length < 2 || width(str) <= limit) return [str];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")] as [string, string]);
  const worst = (c: [string, string]) => Math.max(width(c[0]), width(c[1]));
  return cuts.reduce((best, c) => (worst(c) < worst(best) ? c : best));
}

type TextOpts = {
  family: string;
  size: number;
  color?: string;
  weight?: number | string;
  italic?: boolean;
  /** khoảng cách chữ, px */
  spacing?: number;
  /** ép nhũ vàng (kim loại, bóng) */
  foil?: boolean;
  /** độ rộng tối đa: chữ tự thu nhỏ cho vừa */
  max?: number;
  upper?: boolean;
};

/**
 * Một tờ giấy in: 3 canvas cùng kích thước
 *  - map: màu giấy nhân với ảnh chụp sợi giấy thật, cộng mực/nhũ
 *  - mr: roughness (kênh G) + metalness (kênh B), nhũ thì bóng và là kim loại
 *  - bump: vân giấy + chữ in chìm xuống giấy
 */
export class Print {
  readonly W: number;
  readonly H: number;
  readonly map: HTMLCanvasElement;
  readonly mr: HTMLCanvasElement;
  readonly bump: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  readonly gm: CanvasRenderingContext2D;
  readonly gb: CanvasRenderingContext2D;

  constructor(W: number, H: number, base: string, grain?: HTMLImageElement, grainScale = 1, roughness = 0.82) {
    this.W = W;
    this.H = H;
    const mk = () => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      return c;
    };
    this.map = mk();
    this.mr = mk();
    this.bump = mk();
    this.g = this.map.getContext("2d")!;
    this.gm = this.mr.getContext("2d")!;
    this.gb = this.bump.getContext("2d")!;

    this.g.fillStyle = base;
    this.g.fillRect(0, 0, W, H);
    this.gm.fillStyle = `rgb(0,${Math.round(roughness * 255)},0)`;
    this.gm.fillRect(0, 0, W, H);
    this.gb.fillStyle = "rgb(128,128,128)";
    this.gb.fillRect(0, 0, W, H);

    if (grain) {
      const tile = grain.width * grainScale;
      const tileH = grain.height * grainScale;
      const each = (fn: (x: number, y: number) => void) => {
        for (let y = 0; y < H; y += tileH) for (let x = 0; x < W; x += tile) fn(x, y);
      };
      this.g.save();
      this.g.globalCompositeOperation = "multiply";
      each((x, y) => this.g.drawImage(grain, x, y, tile, tileH));
      this.g.restore();
      this.gb.save();
      this.gb.globalAlpha = 0.55;
      each((x, y) => this.gb.drawImage(grain, x, y, tile, tileH));
      this.gb.restore();
    }
  }

  private font(o: TextOpts, size: number) {
    return `${o.italic ? "italic " : ""}${o.weight ?? 400} ${size}px ${o.family}`;
  }

  text(str: string, x: number, y: number, o: TextOpts) {
    const s = o.upper ? str.toUpperCase() : str;
    let size = o.size;
    for (const ctx of [this.g, this.gm, this.gb]) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${o.spacing ?? 0}px`;
    }
    this.g.font = this.font(o, size);
    if (o.max) {
      const w = this.g.measureText(s).width;
      if (w > o.max) size = Math.floor((size * o.max) / w);
    }
    const f = this.font(o, size);
    for (const ctx of [this.g, this.gm, this.gb]) ctx.font = f;

    // Mực/nhũ
    if (o.foil) {
      const grad = this.g.createLinearGradient(x - size * 3, y - size, x + size * 3, y + size);
      grad.addColorStop(0, "#b8893a");
      grad.addColorStop(0.45, "#ecd08a");
      grad.addColorStop(0.6, "#c9a14e");
      grad.addColorStop(1, "#a77a2e");
      this.g.fillStyle = grad;
    } else this.g.fillStyle = o.color ?? "#333";
    this.g.fillText(s, x, y);

    // Nhũ: kim loại + bóng; mực: hơi bóng hơn giấy
    this.gm.fillStyle = o.foil ? "rgb(0,60,255)" : "rgb(0,170,0)";
    this.gm.fillText(s, x, y);

    // In chìm: chữ lún xuống, viền hơi nổi
    this.gb.save();
    this.gb.filter = "blur(1px)";
    this.gb.fillStyle = "rgb(70,70,70)";
    this.gb.fillText(s, x, y);
    this.gb.restore();
  }

  /** Tên người: tên dài quá khổ thì xuống hai dòng thay vì co nhỏ li ti */
  name(str: string, x: number, y: number, o: TextOpts & { max: number }) {
    this.g.font = this.font(o, o.size);
    const [a, b] = splitName(str, (s) => this.g.measureText(s).width, o.max * 1.3);
    if (!b) return this.text(a, x, y, o);
    // Hai dòng cùng cỡ chữ, theo dòng dài hơn
    const w = Math.max(this.g.measureText(a).width, this.g.measureText(b).width);
    const size = Math.floor(Math.min(o.size * 0.74, (o.size * o.max) / w));
    this.text(a, x, y - size * 0.46, { ...o, size, max: undefined });
    this.text(b, x, y + size * 0.5, { ...o, size, max: undefined });
  }

  rule(x1: number, x2: number, y: number, o: { color?: string; foil?: boolean; width?: number }) {
    const w = o.width ?? 2;
    this.g.fillStyle = o.foil ? FOIL : (o.color ?? "#333");
    this.g.fillRect(x1, y - w / 2, x2 - x1, w);
    this.gm.fillStyle = o.foil ? "rgb(0,60,255)" : "rgb(0,170,0)";
    this.gm.fillRect(x1, y - w / 2, x2 - x1, w);
    this.gb.fillStyle = "rgb(80,80,80)";
    this.gb.fillRect(x1, y - w / 2, x2 - x1, w);
  }

  /** Viền khung in (nhũ hoặc mực) */
  frame(inset: number, o: { color?: string; foil?: boolean; width?: number }) {
    const w = o.width ?? 2;
    for (const [ctx, style] of [
      [this.g, o.foil ? FOIL : (o.color ?? "#333")],
      [this.gm, o.foil ? "rgb(0,60,255)" : "rgb(0,170,0)"],
      [this.gb, "rgb(80,80,80)"],
    ] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.strokeRect(inset, inset, this.W - inset * 2, this.H - inset * 2);
    }
  }

  textures(renderer: THREE.WebGLRenderer) {
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const t = (c: HTMLCanvasElement, srgb: boolean) => {
      const tex = new THREE.CanvasTexture(c);
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, aniso);
      return tex;
    };
    return { map: t(this.map, true), mr: t(this.mr, false), bump: t(this.bump, false) };
  }

  /** Vật liệu giấy in hoàn chỉnh */
  material(renderer: THREE.WebGLRenderer, bumpScale = 1.2) {
    const { map, mr, bump } = this.textures(renderer);
    return new THREE.MeshStandardMaterial({
      map,
      roughnessMap: mr,
      metalnessMap: mr,
      roughness: 1,
      metalness: 1,
      bumpMap: bump,
      bumpScale,
    });
  }
}

/* ---------------- Hình học ---------------- */

/** Trái tim (cùng đường cong với thiệp), rộng `size`, tâm ở gốc tọa độ, trục y hướng lên */
export function heartShape(size = 10) {
  const k = size / 100;
  const p = (x: number, y: number) => [(x - 50) * k, (46 - y) * k] as const;
  const s = new THREE.Shape();
  s.moveTo(...p(50, 90));
  s.bezierCurveTo(...p(20, 66), ...p(0, 48), ...p(0, 26));
  s.bezierCurveTo(...p(0, 11), ...p(11, 0), ...p(26, 0));
  s.bezierCurveTo(...p(36, 0), ...p(44, 5), ...p(50, 14));
  s.bezierCurveTo(...p(56, 5), ...p(64, 0), ...p(74, 0));
  s.bezierCurveTo(...p(89, 0), ...p(100, 11), ...p(100, 26));
  s.bezierCurveTo(...p(100, 48), ...p(80, 66), ...p(50, 90));
  return s;
}

/** Dải ruy băng phẳng chạy theo đường cong; `side(t, tangent)` cho hướng bề rộng tại mỗi điểm */
export function ribbonStrip(
  points: THREE.Vector3[],
  width: number,
  side: (t: number, tangent: THREE.Vector3) => THREE.Vector3,
  opts: { closed?: boolean; segments?: number; taper?: (t: number) => number } = {},
) {
  const curve = new THREE.CatmullRomCurve3(points, opts.closed ?? false, "centripetal");
  const n = opts.segments ?? 80;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const s = side(t, tan).normalize().multiplyScalar((width / 2) * (opts.taper?.(t) ?? 1));
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z);
    uv.push(t, 0, t, 1);
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Ánh UV của ShapeGeometry (vốn là tọa độ x,y) về [0,1] theo khung bao */
export function normalizeUV(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const w = b.max.x - b.min.x || 1;
  const h = b.max.y - b.min.y || 1;
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - b.min.x) / w;
    uv[i * 2 + 1] = (pos.getY(i) - b.min.y) / h;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Đốm sáng mềm cho hạt lấp lánh */
export function glowSprite(size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,240,200,0.8)");
  grad.addColorStop(1, "rgba(255,220,150,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Texture lặp từ ảnh chụp (giấy, vải) */
export function repeatTexture(tex: THREE.Texture, rx: number, ry: number, srgb = true) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Nền vải lanh trải bàn (nhuộm theo màu) */
export function linenMaterial(ctx: Ctx, color: THREE.Color, repeat = 6) {
  return new THREE.MeshStandardMaterial({
    color,
    map: repeatTexture(ctx.tex.linen, repeat, repeat),
    bumpMap: repeatTexture(ctx.tex.linen, repeat, repeat, false),
    bumpScale: 1.5,
    roughness: 0.95,
  });
}

/** Chữ cái đầu của tên gọi (từ cuối) */
export function initialOf(name: string) {
  const word = name.trim().split(/\s+/).pop() ?? "";
  return [...word][0]?.toUpperCase() ?? "";
}

/* ---------------- Dựng cảnh dùng chung (mặt bàn nằm trên mặt phẳng XZ, trục y hướng lên) ---------------- */

/** Bàn phủ khăn lanh + đèn chính có bóng mềm + đèn trời. Trả về đèn chính để cảnh chỉnh thêm. */
export function studio(
  ctx: Ctx,
  o: { key?: [number, number, number]; intensity?: number; near?: number; far?: number; table?: THREE.Color | false; fog?: [number, number] } = {},
) {
  const { scene, palette } = ctx;
  if (o.table !== false) {
    const table = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), linenMaterial(ctx, o.table ?? mix(palette.env, "#ffffff", 0.1), 16));
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    scene.add(table);
  }
  if (o.fog) scene.fog = new THREE.Fog(palette.env, o.fog[0], o.fog[1]);
  const key = new THREE.SpotLight(0xfff2e0, o.intensity ?? 3, 0, 0.6, 0.9, 0);
  key.position.set(...(o.key ?? [-12, 22, 14]));
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 6;
  key.shadow.camera.near = o.near ?? 10;
  key.shadow.camera.far = o.far ?? 70;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xfff8f0, rgbCss(palette.env), 0.45));
  return key;
}

/**
 * Tấm thiệp giấy cotton in tên: viền nhũ, tên ép nhũ vàng, ngày in mực. Mặt in hướng +z.
 * Thiệp dọc: tên xếp ba dòng; thiệp ngang: một dòng "Chú rể & Cô dâu".
 */
export function invitationCard(
  ctx: Ctx,
  w: number,
  h: number,
  o: { px?: number; label?: string; base?: string; ink?: string; guest?: boolean; thick?: number } = {},
) {
  const { palette, data, tex, renderer } = ctx;
  if (data.note) return noteCard(ctx, w, h, o);
  const px = o.px ?? 90;
  const cp = new Print(Math.round(w * px), Math.round(h * px), o.base ?? rgbCss(mix(palette.paper, "#ffffff", 0.15)), tex.paperImg, 0.7, 0.85);
  const x = cp.W / 2;
  const u = cp.H / 100;
  const ink = o.ink ?? rgbCss(mix(palette.text, palette.accent, 0.2));
  const label = o.label ?? "Thiệp mời cưới";
  cp.frame(Math.round(cp.W * 0.04), { foil: true, width: 3 });
  cp.frame(Math.round(cp.W * 0.04) + 12, { foil: true, width: 1.2 });
  if (h > w) {
    cp.text(label, x, u * 15, { family: data.headingFamily, size: u * 4.4, weight: 600, spacing: u, upper: true, color: ink, max: cp.W * 0.8 });
    cp.text(data.groomName, x, u * 33, { family: data.nameFamily, size: u * 12, foil: true, max: cp.W * 0.8 });
    cp.text("&", x, u * 46, { family: data.nameFamily, size: u * 8, foil: true });
    cp.text(data.brideName, x, u * 59, { family: data.nameFamily, size: u * 12, foil: true, max: cp.W * 0.8 });
    cp.rule(x - u * 10, x + u * 10, u * 71, { foil: true, width: 2 });
    cp.text(data.dateText, x, u * 79, { family: data.headingFamily, size: u * 5, weight: 600, spacing: u * 0.9, color: ink, max: cp.W * 0.78 });
    if (o.guest && data.guestName)
      cp.text(`Kính mời ${data.guestName}`, x, u * 88, { family: data.headingFamily, size: u * 3.6, weight: 600, color: ink, max: cp.W * 0.75 });
  } else {
    cp.text(label, x, u * 20, { family: data.headingFamily, size: u * 6.5, weight: 600, spacing: u * 1.4, upper: true, color: ink, max: cp.W * 0.8 });
    cp.text(`${data.groomName} & ${data.brideName}`, x, u * 48, { family: data.nameFamily, size: u * 19, foil: true, max: cp.W * 0.84 });
    cp.rule(x - u * 13, x + u * 13, u * 66, { foil: true, width: 2 });
    cp.text(data.dateText, x, u * 79, { family: data.headingFamily, size: u * 7, weight: 600, spacing: u * 1.1, color: ink, max: cp.W * 0.8 });
  }
  const edge = new THREE.MeshStandardMaterial({ color: palette.paper, roughness: 0.9 });
  const face = cp.material(renderer, 1.3);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, o.thick ?? 0.05), [edge, edge, edge, edge, face, edge]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Vẽ một hình của mẫu lên giấy in, tâm (x, y), vừa khung size×size, xoay `rot` */
export function stamp(p: Print, pic: ArtPic | undefined, x: number, y: number, size: number, rot = 0) {
  if (!pic) return;
  const k = size / Math.max(pic.img.width, pic.img.height);
  p.g.save();
  p.g.translate(x, y);
  p.g.rotate(rot);
  p.g.shadowColor = "rgba(0,0,0,0.22)";
  p.g.shadowBlur = size * 0.05;
  p.g.shadowOffsetY = size * 0.02;
  p.g.drawImage(pic.img, (-pic.img.width * k) / 2, (-pic.img.height * k) / 2, pic.img.width * k, pic.img.height * k);
  p.g.restore();
}

/** Mặt giấy theo kiểu giấy của mẫu thư tay (LAYOUTS trong src/cards/catalog.ts): kẻ dòng, ô ly, chấm bi, giấy đêm, thư máy bay… */
export function notePaper(ctx: Ctx, W: number, H: number) {
  const { palette, data, tex } = ctx;
  const { paper = "", deep = "#222" } = data.note ?? {};
  const night = paper === "dem";
  const kraft = paper === "kraft";
  const accent = night ? mix(palette.accent, "#ffe9c9", 0.7) : palette.accent;
  const ink = night ? mix(palette.paper, "#ffffff", 0.3) : palette.text;
  const p = new Print(W, H, night ? deep : kraft ? "#d9b98c" : rgbCss(palette.paper), tex.paperImg, 0.7, 0.85);
  const g = p.g;
  const u = Math.min(W, H) / 100;
  const a = (k: number) => `rgba(${rgbCss(accent).slice(4, -1)},${k})`;
  g.save();
  g.lineWidth = Math.max(1, u * 0.3);
  if (paper === "ke" || paper === "so-tay") {
    g.strokeStyle = a(0.3);
    for (let y = u * 14; y < H - u * 8; y += u * 9) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.strokeStyle = a(0.55);
    g.strokeRect(W * 0.07, -5, 0.01, H + 10);
    if (paper === "so-tay")
      for (let y = u * 9; y < H; y += u * 11) {
        g.fillStyle = "rgba(60,40,40,0.35)";
        g.beginPath();
        g.arc(W * 0.03, y, u * 1.7, 0, 7);
        g.fill();
      }
  } else if (paper === "o-ly") {
    g.strokeStyle = a(0.24);
    for (let x = 0; x < Math.max(W, H); x += u * 6) g.strokeRect(x, -5, 0.01, H + 10);
    for (let y = 0; y < Math.max(W, H); y += u * 6) g.strokeRect(-5, y, W + 10, 0.01);
  } else if (paper === "cham") {
    g.fillStyle = a(0.3);
    for (let y = u * 4; y < H; y += u * 6)
      for (let x = u * 4; x < W; x += u * 6) {
        g.beginPath();
        g.arc(x, y, u * 0.6, 0, 7);
        g.fill();
      }
  } else if (paper === "mau") {
    for (const [x, y, k] of [[0.1, 0.12, 0.5], [0.92, 0.2, 0.42], [0.85, 0.95, 0.55], [0.08, 0.9, 0.4]]) {
      const R = k * Math.max(W, H) * 0.7;
      const gr = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, R);
      gr.addColorStop(0, a(0.38));
      gr.addColorStop(1, a(0));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
  } else if (paper === "may-bay") {
    // Viền sọc chéo thư máy bay
    const b = u * 5;
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(b, b, W - 2 * b, H - 2 * b);
    g.clip("evenodd");
    for (let i = -H, k = 0; i < W + H; i += u * 6, k++) {
      g.fillStyle = k % 3 === 0 ? rgbCss(accent) : k % 3 === 1 ? rgbCss(ink) : "rgba(0,0,0,0)";
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + u * 6, 0);
      g.lineTo(i + u * 6 - H * 0.6, H);
      g.lineTo(i - H * 0.6, H);
      g.fill();
    }
  } else if (paper === "gap") {
    for (const k of [1 / 3, 2 / 3]) {
      const gr = g.createLinearGradient(0, H * k - u * 5, 0, H * k + u * 2);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(0.7, "rgba(0,0,0,0.13)");
      gr.addColorStop(0.72, "rgba(255,255,255,0.5)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, H * k - u * 5, W, u * 7);
    }
  }
  g.restore();
  if (["khung", "vom", "dem", "buu-thiep", "luon", "cuon"].includes(paper)) {
    p.frame(u * 4, { color: rgbCss(accent), width: u * 0.7 });
    p.frame(u * 6, { color: rgbCss(accent), width: u * 0.3 });
  }
  return { p, u, ink: rgbCss(ink), accent: rgbCss(accent) };
}

/** Tấm thiệp thư tay: giấy, hình, màu và nét chữ của chính mẫu, đề "Gửi … / từ …". Mặt in hướng +z. */
export function noteCard(ctx: Ctx, w: number, h: number, o: { px?: number; thick?: number } = {}) {
  const { palette, data, renderer, art = [] } = ctx;
  const px = o.px ?? 90;
  const { p, u, ink, accent } = notePaper(ctx, Math.round(w * px), Math.round(h * px));
  const x = p.W / 2;
  const tall = h > w;
  if (tall) {
    stamp(p, art[0], x, p.H * 0.27, u * 46);
    stamp(p, art[1], p.W * 0.78, p.H * 0.86, u * 24, 0.12);
    stamp(p, art[2], p.W * 0.2, p.H * 0.88, u * 17, -0.14);
  } else {
    stamp(p, art[0], p.W * 0.15, p.H * 0.75, u * 36, -0.08);
    stamp(p, art[1], p.W * 0.87, p.H * 0.26, u * 30, 0.1);
  }
  const at = tall ? [0.5, 0.61, 0.74] : [0.24, 0.5, 0.78];
  p.text("Gửi", x, p.H * at[0], { family: data.headingFamily, size: u * (tall ? 9 : 12), color: ink });
  p.name(data.groomName, x, p.H * at[1], { family: data.nameFamily, size: u * (tall ? 19 : 28), color: accent, max: p.W * (tall ? 0.8 : 0.66) });
  p.text(`từ ${data.note!.from}`, x, p.H * at[2], { family: data.headingFamily, size: u * (tall ? 7.5 : 10), color: ink, max: p.W * (tall ? 0.7 : 0.5) });
  const edge = new THREE.MeshStandardMaterial({ color: palette.paper, roughness: 0.9 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, o.thick ?? 0.05), [edge, edge, edge, edge, p.material(renderer, 0.8), edge]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Ảnh hoa thật của mẫu thành texture (bỏ qua ảnh lỗi) */
export async function flowerTextures(ctx: Ctx, max = 4) {
  const imgs = await Promise.all(ctx.data.flowers.slice(0, max).map((f) => loadImage(f).catch(() => null)));
  return imgs
    .filter((x): x is HTMLImageElement => !!x)
    .map((img) => {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      return { tex: t, img, aspect: img.width / img.height };
    });
}

/** Một bông hoa thật (ảnh cắt nền) đặt như vật thật: tấm phẳng có alphaTest, đổ bóng theo đúng hình hoa */
export function flowerPlane(f: { tex: THREE.Texture; aspect: number }, size: number) {
  const w = f.aspect >= 1 ? size : size * f.aspect;
  const h = f.aspect >= 1 ? size / f.aspect : size;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    // alphaToCoverage: mép ảnh cắt nền mịn (khử răng cưa MSAA) mà vật vẫn đục, kính khúc xạ vẫn thấy
    new THREE.MeshStandardMaterial({ map: f.tex, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75 }),
  );
  m.castShadow = true;
  return m;
}

/** Nâng một vật (thiệp) từ vị trí `from` lên trước camera, quay mặt về phía khách, phủ gần kín màn hình */
export function liftToCamera(
  obj: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  from: { pos: THREE.Vector3; quat: THREE.Quaternion },
  w: number,
  h: number,
  p: number,
  arc = 1.2,
) {
  camera.updateMatrixWorld();
  const d = fitDistance(camera, w * 1.08, h * 1.08);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const end = camera.position.clone().addScaledVector(dir, d);
  obj.position.lerpVectors(from.pos, end, p);
  obj.position.y += Math.sin(p * Math.PI) * arc;
  obj.quaternion.slerpQuaternions(from.quat, camera.quaternion, p);
}

/** Đốm sáng nhòe hậu cảnh (bokeh) vẽ lên canvas: nền ảnh chụp ở khẩu độ lớn */
export function bokehCanvas(base: THREE.Color, glow: string, n = 60, seed = 9, W = 1024, H = 1024) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, rgbCss(mix(base, "#000000", 0.35)));
  grad.addColorStop(0.6, rgbCss(base));
  grad.addColorStop(1, rgbCss(mix(base, "#000000", 0.2)));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const rand = rng(seed);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const r = 14 + rand() * 60;
    const x = rand() * W;
    const y = H * (0.1 + rand() * 0.7);
    const a = 0.08 + rand() * 0.22;
    const rg = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    rg.addColorStop(0, glow.replace("A", String(a)));
    rg.addColorStop(0.8, glow.replace("A", String(a * 0.85)));
    rg.addColorStop(1, glow.replace("A", "0"));
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Số giả ngẫu nhiên ổn định */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
