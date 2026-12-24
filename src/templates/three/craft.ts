import * as THREE from "three";
import { CRAFT_DEFAULT, craftOps, craftText, isLight, makeMotif, PLATES, type CraftColors, type CraftKind, type MotifShape, type Op } from "../craft-paint";
import { clamp01, easeIn, easeInOut, easeOut, fitDistance, glowSprite, initialOf, lerp, mix, phase, rng, splitName, studio, type Ctx, type Handle } from "./kit";

/**
 * Bốn màn mở "Nghề Việt": món đồ được làm ra ngay trước mắt khách, mang hoa văn riêng sinh từ tên hai bạn và ngày cưới
 * (motif.ts). Mọi nét được vẽ sẵn lên hai canvas (màu + thứ tự làm / hướng sợi / độ nổi, xem craft-paint.ts), shader chỉ
 * việc hiện dần theo thứ tự nên nhẹ máy, còn ánh sáng trên chỉ tơ, vỏ trai, giấy điệp, men gốm tính thật theo từng điểm.
 * - theu: kim chỉ thêu trên lụa; chạm: tấm lụa tung lên lộ thiệp
 * - kham: mảnh trai ghép vào sơn mài; chạm: các mảnh bay lên lấp lánh, mặt sơn mở ra từ giữa
 * - moc: ván gỗ in từng màu lên giấy điệp; chạm: bóc tờ giấy
 * - lam: bút vẽ men lam lên đĩa sứ xoay trên bàn; chạm: lại gần lòng đĩa
 * Khách chạm sớm thì phần còn lại làm nhanh trong 0,6 giây.
 */

/** Giây để làm xong món đồ */
const MAKE = 5.2;
const START = 0.35;
const RUSH = 0.6;

const rgbHex = (c: THREE.Color) => `#${c.getHexString()}`;
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

async function paintLayers(ctx: Ctx, kind: CraftKind, shape: MotifShape, px: number) {
  const { data } = ctx;
  const colors: CraftColors = data.craft ?? CRAFT_DEFAULT[kind];
  const motif = makeMotif({ groom: data.groomName, bride: data.brideName, date: data.dateText, salt: data.motifSalt }, shape);
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = Math.round(motif.w * px);
    c.height = Math.round(motif.h * px);
    const g = c.getContext("2d", { willReadFrequently: false })!;
    g.scale(px, px);
    return g;
  };
  const L = { g: mk(), d: mk() };
  // Phần hoa văn chiếm 78% thời gian, còn lại là tên và ngày
  const textAt = kind === "moc" ? 1 : 0.78;
  const ops = craftOps(kind, motif, colors, textAt);
  let last = performance.now();
  for (const op of ops) {
    op.run(L);
    if (performance.now() - last > 14) {
      await nextFrame();
      last = performance.now();
    }
  }
  const light = isLight(colors.ground);
  const ink = kind === "moc" ? (light ? "#261a16" : "#faeed6") : kind === "kham" ? "#e6c477" : kind === "lam" ? colors.tones[5] : colors.tones[light ? 1 : 0];
  const deepInk = kind === "theu" && light ? rgbHex(mix(new THREE.Color(ink), "#2a0a12", 0.42)) : ink;
  const soft = kind === "moc" ? ink : kind === "theu" ? colors.tones[light ? 5 : 6] : ink;
  const round = shape === "round";
  const cy = round ? 47 : 66;
  const u = round ? 0.82 : 1;
  const t = (k: number) => (kind === "moc" ? (PLATES - 0.5) / PLATES : lerp(textAt, 1, k));
  const line = (text: string, y: number, size: number, k0: number, k1: number, o: { family?: string; color?: string; plain?: boolean; spacing?: number; weight?: number } = {}) =>
    craftText(L, px, kind, text, {
      x: 50, y: cy + y * u, size: size * u, max: (round ? 50 : 50) * 1, family: o.family ?? data.nameFamily, color: o.color ?? deepInk,
      t0: t(k0), t1: t(k1), plain: o.plain, spacing: o.spacing, weight: o.weight,
    });
  // Tên đầy đủ dài: xuống hai dòng (cùng cách chia với các màn khác) thay vì co nhỏ tới mức không đọc được
  L.g.font = `400 13px ${data.nameFamily}`;
  const name = (text: string, y: number, k0: number, k1: number) => {
    const [a, b] = splitName(text, (x) => L.g.measureText(x).width, 64);
    if (!b) return line(a, y, 13, k0, k1);
    const dir = y < 0 ? -1.5 : 1.5;
    line(a, y + dir - 4.4, 9.6, k0, (k0 + k1) / 2);
    line(b, y + dir + 4.4, 9.6, (k0 + k1) / 2, k1);
  };
  name(data.groomName, -13, 0, 0.35);
  line("&", 0, 9, 0.35, 0.42, { color: soft });
  name(data.brideName, 12.5, 0.42, 0.8);
  line(data.dateText, 27, kind === "lam" ? 5 : 4.4, 0.82, 1, { family: data.headingFamily, plain: true, spacing: 0.5, weight: 600, color: soft });

  const aniso = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  const map = new THREE.CanvasTexture(L.g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  const dat = new THREE.CanvasTexture(L.d.canvas);
  dat.premultiplyAlpha = false;
  dat.generateMipmaps = false;
  dat.minFilter = THREE.LinearFilter;
  return { motif, ops: ops.sort((a, b) => a.t0 - b.t0), map, dat, colors, light, textAt };
}

/** Tiến độ làm đồ: tự chạy, chạm sớm thì làm nốt thật nhanh */
function maker() {
  let openAt = -1;
  let from = 0;
  const auto = (t: number) => clamp01((t - START) / MAKE);
  return {
    get openAt() {
      return openAt;
    },
    open(t: number) {
      openAt = t;
      from = auto(t);
    },
    at(t: number) {
      return openAt < 0 ? auto(t) : lerp(from, 1, easeOut(phase(t, openAt, from >= 1 ? 0.01 : RUSH)));
    },
    /** giây kể từ lúc chạm, trừ thời gian làm nốt */
    since(t: number) {
      return openAt < 0 ? -1 : t - openAt - (from >= 1 ? 0 : RUSH * 0.8);
    },
  };
}

/** Vị trí tay thợ theo tiến độ */
function tipAt(ops: Op[], p: number, textAt: number, shape: MotifShape): [number, number] {
  if (p >= textAt) {
    // Đang viết tên: chạy ngang từng dòng
    const k = (p - textAt) / (1 - textAt);
    const [cy, u] = shape === "round" ? [47, 0.82] : [66, 1];
    const rows: [number, number, number][] = [[0, 0.35, -13], [0.35, 0.42, 0], [0.42, 0.8, 12.5], [0.8, 1.01, 26]];
    const r = rows.find((x) => k < x[1]) ?? rows[3];
    const s = clamp01((k - r[0]) / (r[1] - r[0]));
    return [50 + (s - 0.5) * (r[2] === 0 ? 6 : 42) * u, cy + r[2] * u];
  }
  let lo = 0;
  let hi = ops.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (ops[m].t0 <= p) lo = m;
    else hi = m - 1;
  }
  return [ops[lo].x, ops[lo].y];
}

const COMMON = /* glsl */ `
  uniform sampler2D tMap;
  uniform sampler2D tData;
  uniform vec4 uRect;   // tâm và nửa kích thước của hoa văn trên tấm (đơn vị thế giới)
  uniform float uProg;
  uniform float uTime;
  uniform vec3 uGround;
  uniform vec3 uLight;
  varying vec2 vP;      // tọa độ trên tấm khi còn phẳng
  varying vec3 vW;
  varying vec3 vN;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 1.7) * 0.15 + noise(p * 8.9) * 0.07; }
  vec2 motifUv(vec2 p) { return (p - uRect.xy) / (2.0 * uRect.zw) + 0.5; }
  float inside(vec2 uv) { vec2 s = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return s.x * s.y; }
  float shown(vec4 d) { return uProg >= 0.999 ? 1.0 : smoothstep(d.r * 1.02 - 0.004, d.r * 1.02 + 0.006, uProg); }
`;

function uniforms(l: Awaited<ReturnType<typeof paintLayers>>, hw: number) {
  const hh = (hw * l.motif.h) / l.motif.w;
  return {
    tMap: { value: l.map },
    tData: { value: l.dat },
    uRect: { value: new THREE.Vector4(0, 0, hw, hh) },
    uProg: { value: 0 },
    uTime: { value: 0 },
    uGround: { value: new THREE.Color(l.colors.ground) },
    uLight: { value: new THREE.Vector3(-6, 8, 12) },
    uOut: { value: 0 },
  };
}

/** Nửa bề ngang của hoa văn (đơn vị thế giới) */
const HW = 5;
const toWorld = (x: number, y: number, w: number, h: number, hw: number): [number, number] => [((x - w / 2) / w) * 2 * hw, (-(y - h / 2) / w) * 2 * hw];

/** Camera nhìn thẳng, hơi lắc theo thời gian để chất liệu bắt sáng */
function frontCamera(ctx: Ctx, w: number, h: number, dy: number) {
  const { camera, reduced } = ctx;
  let dist = 30;
  return {
    resize() {
      dist = fitDistance(camera, w, h);
    },
    update(t: number, push = 0) {
      const k = reduced ? 0 : 1;
      camera.position.set(Math.sin(t * 0.33) * 1.1 * k, dy + Math.sin(t * 0.27 + 1) * 0.7 * k, dist * (1 - push));
      camera.lookAt(0, dy, 0);
    },
  };
}

/* ───────────── Thêu lụa ───────────── */

export async function theuScene(ctx: Ctx): Promise<Handle> {
  const { scene, tex, reduced } = ctx;
  const l = await paintLayers(ctx, "theu", "frame", 11);
  const u = { ...uniforms(l, HW), tLinen: { value: tex.linen } };
  // Biến dạng tấm lụa: nếp mềm khi chờ, tung lên khi mở (uOut 0 → 1)
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uOut;
      varying vec2 vP;
      varying vec3 vW;
      varying vec3 vN;
      vec3 cloth(vec2 p) {
        float edge = smoothstep(3.5, 9.0, length(p * vec2(1.0, 0.62)));
        float z = sin(p.x * 0.55 + p.y * 0.35 + uTime * 0.5) * 0.16 + sin(p.x * 1.1 - p.y * 0.7 - uTime * 0.35) * 0.05;
        z *= 0.25 + edge;
        float o = uOut;
        // mép dưới bay lên trước, mép trên theo sau
        float k = clamp(o * 1.9 - (p.y + 12.0) / 24.0 * 0.55 - 0.12 * sin(p.x * 0.5), 0.0, 1.6);
        z += sin(p.y * 0.75 - o * 9.0 + sin(p.x * 0.45) * 1.2) * 1.5 * smoothstep(0.0, 0.35, k) + k * k * 2.2;
        vec3 q = vec3(p.x * (1.0 - 0.1 * k), p.y + k * k * 24.0, z);
        q.x += sin(p.y * 0.4 + o * 5.0) * 0.8 * k;
        return q;
      }
      void main() {
        vP = position.xy;
        vec3 q = cloth(vP);
        vec3 a = cloth(vP + vec2(0.05, 0.0)) - q;
        vec3 b = cloth(vP + vec2(0.0, 0.05)) - q;
        vN = normalize(cross(a, b));
        vW = q;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform sampler2D tLinen;
      uniform float uOut;
      // Ánh sợi: vệt sáng vuông góc với hướng chỉ
      float strand(vec3 T, vec3 H, float n) { float d = dot(T, H); return pow(max(0.0, 1.0 - d * d), n); }
      void main() {
        vec2 uv = motifUv(vP);
        float in1 = inside(uv);
        vec4 c = texture2D(tMap, uv);
        vec4 d = texture2D(tData, uv);
        vec4 ds = texture2D(tData, uv + vec2(-0.006, 0.006));
        float body = step(0.5, d.a);
        // Mép mờ của nét: dữ liệu ở đó không tin được nên chỉ hiện khi đã làm xong
        float vis = in1 * (uProg >= 0.999 ? 1.0 : mix(shown(ds) * step(0.95, ds.a), shown(d), body));
        c.a *= vis;

        vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(cameraPosition - vW);
        vec3 Lp = normalize(uLight - vW);
        vec3 H = normalize(Lp + V);

        // Lụa: dệt sợi dọc / ngang rất mịn, bóng theo sợi ngang
        float weave = texture2D(tLinen, vP * 0.42).r;
        float slub = noise(vec2(vP.x * 0.7, vP.y * 26.0)) * 0.6 + noise(vec2(vP.x * 1.6 + 9.0, vP.y * 60.0)) * 0.4;
        float moire = fbm(vP * 0.35 + vN.xy * 2.0);
        vec3 silk = uGround * (0.93 + 0.07 * weave) * (0.955 + 0.075 * slub);
        vec3 Tx = normalize(vec3(1.0, (slub - 0.5) * 0.16, 0.0) - N * N.x);
        float dif = max(0.0, dot(N, Lp));
        float sh = strand(Tx, H, 26.0) * 0.26 + strand(normalize(vec3(0.0, 1.0, 0.0) - N * N.y), H, 60.0) * 0.12;
        vec3 col = silk * (0.42 + 0.62 * dif) + mix(uGround, vec3(1.0), 0.25 + 0.3 * smoothstep(0.1, 0.6, dot(uGround, vec3(0.33)))) * sh * (0.5 + 0.7 * moire);

        // Chỉ thêu
        if (c.a > 0.001) {
          float e = 1.3 / 1100.0;
          float hx = texture2D(tData, uv + vec2(e, 0.0)).b - texture2D(tData, uv - vec2(e, 0.0)).b;
          float hy = texture2D(tData, uv + vec2(0.0, e * 0.7)).b - texture2D(tData, uv - vec2(0.0, e * 0.7)).b;
          vec3 n = normalize(N + vec3(-hx, -hy, 0.0) * 0.75 * body);
          float a = d.g * 3.14159265;
          vec3 T = normalize(vec3(cos(a), -sin(a), 0.0));
          T = normalize(T - n * dot(T, n));
          float s1 = strand(T, H, 34.0);
          float s2 = strand(normalize(T + n * 0.22), H, 9.0);
          float df = max(0.0, dot(n, Lp));
          vec3 th = c.rgb * (0.42 + 0.7 * df) * (0.8 + 0.34 * s2) + mix(c.rgb, vec3(1.0), 0.5) * s1 * 0.3 * body;
          col = mix(col, th, c.a);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(40, 34, 120, 110), mat);
  silk.frustumCulled = false;
  scene.add(silk);
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.position.set(-6, 8, 12);
  scene.add(sun);

  // Kim thép và sợi chỉ
  const needle = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xe9ecf0, metalness: 1, roughness: 0.16, envMapIntensity: 2.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.004, 2.5, 14), steel);
  body.position.y = 1.25;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 8, 18), steel);
  eye.scale.y = 2.4;
  eye.position.y = 2.6;
  needle.add(body, eye);
  needle.rotation.set(0.75, 0, -0.62);
  scene.add(needle);
  const TN = 28;
  const threadMat = new THREE.MeshStandardMaterial({ color: l.colors.tones[1], roughness: 0.45 });
  const thread = new THREE.Mesh(new THREE.BufferGeometry(), threadMat);
  scene.add(thread);
  const eyePos = new THREE.Vector3();
  const pos = new THREE.Vector3(0, -6, 1);
  const goal = new THREE.Vector3();

  const m = maker();
  const cam = frontCamera(ctx, 10.6, 17.6, -0.35);
  return {
    resize: () => cam.resize(),
    open: (t) => m.open(t),
    update(t, dt) {
      const p = m.at(t);
      const s = Math.max(0, m.since(t));
      u.uProg.value = reduced ? 1 : p;
      u.uTime.value = reduced ? 0 : t;
      u.uOut.value = easeInOut(phase(s, 0, 1.9)) * 0.98;
      u.uLight.value.set(Math.sin(t * 0.5) * 8 - 2, 7 + Math.cos(t * 0.4) * 3, 12);
      cam.update(t);
      const done = p >= 1 || reduced;
      const [mx, my] = tipAt(l.ops, p, l.textAt, "frame");
      const [x, y] = toWorld(mx, my, l.motif.w, l.motif.h, HW);
      const beat = Math.abs(Math.sin(t * 9));
      goal.set(x, y, 0.08 + beat * 0.55);
      if (done) goal.set(9, 6, 5);
      pos.lerp(goal, 1 - Math.exp(-dt * (done ? 2.6 : 16)));
      needle.position.copy(pos);
      needle.rotation.z = -0.62 + Math.sin(t * 4.5) * 0.08;
      needle.visible = thread.visible = !reduced && pos.x < 8.4;
      if (needle.visible) {
        needle.updateMatrixWorld();
        eyePos.set(0, 2.62, 0).applyMatrix4(needle.matrixWorld);
        const idx = Math.min(l.ops.length - 1, Math.floor(p * l.ops.length));
        const sh = l.ops[idx];
        if (sh) threadMat.color.set(l.colors.tones[p >= l.textAt ? 1 : p < 0.3 ? 4 : 1 + 2 * (mx > 50 ? 1 : 0)]);
        const [ex, ey] = [done ? pos.x - 3 : x, done ? pos.y - 3 : y];
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 5; i++) {
          const k = i / 5;
          pts.push(new THREE.Vector3(lerp(eyePos.x, ex, k) + Math.sin(k * Math.PI) * (0.9 + Math.sin(t * 2) * 0.2), lerp(eyePos.y, ey, k) - Math.sin(k * Math.PI) * 0.7, lerp(eyePos.z, 0.03, k)));
        }
        thread.geometry.dispose();
        thread.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), TN, 0.026, 5);
      }
    },
  };
}

/* ───────────── Khảm trai ───────────── */

export async function khamScene(ctx: Ctx): Promise<Handle> {
  const { scene, reduced } = ctx;
  const l = await paintLayers(ctx, "kham", "frame", 11);
  const u = uniforms(l, HW);
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW; varying vec3 vN;
      void main() { vP = position.xy; vW = position; vN = vec3(0.0, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uOut;
      vec3 irid(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.62))); }
      // Phản chiếu trên mặt sơn bóng: hai vệt đèn dài, mép mềm, trôi theo góc nhìn
      float room(vec3 r) {
        vec2 q = r.xy / max(r.z, 0.15) * 3.6;
        float x = q.x + q.y * 0.42;
        return smoothstep(0.3, 0.0, abs(x + 0.42)) + 0.45 * smoothstep(0.1, 0.0, abs(x - 0.36));
      }
      void main() {
        vec2 uv = motifUv(vP);
        float in1 = inside(uv);
        vec4 c = texture2D(tMap, uv);
        vec4 d = texture2D(tData, uv);
        float vis = in1 * (uProg >= 0.999 ? 1.0 : shown(d) * step(0.9, d.a));
        vec3 V = normalize(cameraPosition - vW);
        vec3 Lp = normalize(uLight - vW);
        // Mặt sơn mài tay: gợn rất nhẹ
        vec2 wob = vec2(fbm(vP * 0.5) - 0.5, fbm(vP * 0.5 + 31.0) - 0.5) * 0.05;
        vec3 N = normalize(vec3(wob, 1.0));
        vec3 R = reflect(-V, normalize(vec3(wob * 0.25, 1.0)));
        float fr = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(N, V)), 5.0);

        // Nền sơn: sâu, có vân cánh gián và bụi vàng rắc dưới lớp bóng
        float deep = noise(vP * 0.22 + 3.0) * 0.7 + noise(vP * 0.6) * 0.3;
        vec3 lac = uGround * (0.75 + 0.95 * deep) + vec3(0.012, 0.007, 0.005) * deep;
        vec2 cell = floor(vP * 8.0);
        float g = h21(cell);
        vec2 off = fract(vP * 8.0) - 0.5 - (vec2(h21(cell + 3.0), h21(cell + 8.0)) - 0.5) * 0.6;
        float ring = smoothstep(3.2, 6.6, length(vP * vec2(1.0, 0.72)));
        float fleck = step(1.0 - 0.2 * ring, g) * smoothstep(0.24, 0.12, length(off) * (1.0 + 1.6 * h21(cell + 5.0)));
        float tw = pow(max(0.0, sin(g * 90.0 + dot(V.xy, vec2(9.0, 7.0)) * 3.0 + uTime * 0.6)), 6.0);
        vec3 col = lac + vec3(1.0, 0.74, 0.32) * fleck * (0.18 + 0.9 * tw);

        // Vỏ trai: ánh cầu vồng đổi theo góc nhìn, mỗi mảnh nghiêng một kiểu, vân tăng trưởng gợn sóng
        float id = d.g;
        float a = id * 6.28318;
        vec3 Np = normalize(vec3(cos(a), sin(a), 0.0) * 0.16 + vec3(wob * 2.0, 1.0));
        float grow = fbm(vP * 2.2 + id * 40.0);
        float bands = sin((vP.x * cos(a) + vP.y * sin(a)) * 9.0 + grow * 9.0) * 0.5 + 0.5;
        float ph = dot(Np, V) * 1.7 + dot(Np.xy, Lp.xy) * 1.1 + grow * 0.75 + id * 0.8;
        vec3 ir = irid(ph);
        vec3 H = normalize(Lp + V);
        float sp = pow(max(0.0, dot(Np, H)), 60.0);
        float glow = pow(max(0.0, dot(Np, H)), 9.0);
        vec3 pearl = c.rgb * (0.5 + 0.38 * glow) + (ir - 0.42) * 0.42 * (0.55 + 0.45 * bands) + vec3(1.0, 0.97, 0.92) * (sp * 0.75 + bands * 0.05);
        float isGold = step(d.b, 0.6);
        vec3 gold = c.rgb * (0.45 + 0.75 * glow) + vec3(1.0, 0.85, 0.5) * sp * 0.6;
        vec3 inl = mix(pearl, gold, isGold);
        // Mảnh vừa gắn: lóe sáng rồi dịu
        float fresh = (1.0 - smoothstep(0.0, 0.07, uProg - d.r)) * step(uProg, 0.999);
        inl += vec3(1.0, 0.95, 0.85) * fresh * 0.7;
        col = mix(col, inl, c.a * vis);

        // Lớp bóng phủ lên tất cả
        col += vec3(1.0, 0.96, 0.9) * room(R) * (0.03 + fr * 0.3);

        // Mở: mặt sơn tan từ giữa ra, viền cháy sáng ánh vàng
        float r = length(vP * vec2(1.0, 0.7)) / 13.0 + (fbm(vP * 1.4) - 0.5) * 0.16;
        float o = uOut * 1.35;
        float al = uOut <= 0.0 ? 1.0 : smoothstep(o - 0.12, o - 0.1, r);
        float rim = uOut <= 0.0 ? 0.0 : smoothstep(0.026, 0.0, abs(r - o + 0.108));
        col += vec3(1.0, 0.66, 0.26) * rim * 1.1;
        gl_FragColor = vec4(col, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat));

  // Mảnh trai bay: lúc làm thì từng mảnh rơi vào chỗ của nó, lúc mở thì cả bầy bay lên
  const N = 150;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(0.42, -0.2, 0.3, 0.3, 0, 0.5);
  shape.bezierCurveTo(-0.3, 0.3, -0.42, -0.2, 0, -0.5);
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.55, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  const chips = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape, 8), pearl, N);
  chips.frustumCulled = false;
  scene.add(chips);
  const lamp = new THREE.PointLight(0xfff0dc, 260, 0, 2);
  lamp.position.set(-4, 6, 11);
  scene.add(lamp, new THREE.AmbientLight(0xffffff, 0.5));
  const R = rng(31);
  const leaves = l.ops.filter((o) => o.t1 - o.t0 > 0);
  const chip = Array.from({ length: N }, (_, i) => {
    const o = leaves[Math.floor((i / N) * leaves.length)];
    const [x, y] = toWorld(o.x, o.y, l.motif.w, l.motif.h, HW);
    return { x, y, t: o.t0, s: 0.45 + R() * 0.6, a: R() * 6.28, dx: (R() - 0.5) * 7, dy: 2 + R() * 6, spin: (R() - 0.5) * 9, dl: R() * 0.45 };
  });
  const dummy = new THREE.Object3D();
  const hues = ["#ffc4da", "#b6efd6", "#b9d6ff", "#ffe9b8", "#dcc2ff"].map((c) => new THREE.Color(c));
  chip.forEach((_, i) => chips.setColorAt(i, mix(hues[i % 5], "#ffffff", 0.35)));
  const glowTex = glowSprite();
  const dustN = 90;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustN * 3);
  const dust = Array.from({ length: dustN }, (_, i) => {
    const q = { x: (R() - 0.5) * 12, y: (R() - 0.5) * 18, z: 0.5 + R() * 5, v: 0.15 + R() * 0.35, p: R() * 6 };
    dustPos.set([q.x, q.y, q.z], i * 3);
    return q;
  });
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ map: glowTex, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a });
  scene.add(new THREE.Points(dustGeo, dustMat));

  const m = maker();
  const cam = frontCamera(ctx, 10.6, 17.6, -0.35);
  return {
    resize: () => cam.resize(),
    open: (t) => m.open(t),
    update(t) {
      const p = reduced ? 1 : m.at(t);
      const s = Math.max(0, m.since(t));
      u.uProg.value = p;
      u.uTime.value = reduced ? 0 : t;
      u.uOut.value = easeInOut(phase(s, 0.35, 1.6));
      u.uLight.value.set(Math.sin(t * 0.6) * 9, 5 + Math.cos(t * 0.45) * 6, 10);
      lamp.position.x = u.uLight.value.x;
      cam.update(t);
      for (let i = 0; i < N; i++) {
        const c = chip[i];
        dummy.scale.setScalar(0);
        dummy.position.set(c.x, c.y, 0.05);
        if (s > 0) {
          const k = phase(s, c.dl * 0.6, 1.9);
          const e = easeOut(k);
          dummy.position.set(c.x + c.dx * e, c.y + c.dy * e * 0.8, 0.05 + e * (7 + c.dl * 14));
          dummy.rotation.set(c.spin * k, c.spin * 0.7 * k, c.a + k * 2);
          dummy.scale.setScalar(c.s * Math.min(1, k * 8) * (1 - easeIn(phase(k, 0.6, 0.4))));
        } else if (!reduced) {
          // rơi xuống đúng lúc tới lượt
          const lead = 0.05;
          const k = clamp01((p - (c.t - lead)) / lead);
          if (k > 0 && k < 1) {
            dummy.position.z = 3.2 * (1 - easeIn(k));
            dummy.position.x += (1 - k) * c.dx * 0.15;
            dummy.rotation.set((1 - k) * c.spin * 0.4, (1 - k) * 2, c.a);
            dummy.scale.setScalar(c.s * 0.8);
          }
        }
        dummy.updateMatrix();
        chips.setMatrixAt(i, dummy.matrix);
      }
      chips.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < dustN; i++) {
        const q = dust[i];
        dustPos[i * 3 + 1] = ((q.y + 9 + t * q.v * (1 + s * 6)) % 18) - 9;
        dustPos[i * 3] = q.x + Math.sin(t * 0.5 + q.p) * 0.4;
      }
      dustGeo.attributes.position.needsUpdate = true;
      dustMat.opacity = 0.35 + Math.min(0.5, s);
    },
  };
}

/* ───────────── Mộc bản Đông Hồ ───────────── */

/** Mặt sau ván in: thớ gỗ thị vẽ bằng canvas, có tay cầm */
function woodTexture(seed: number, base: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 640;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 640);
  const R = rng(seed);
  const cx = 256 + (R() - 0.5) * 160;
  for (let i = 0; i < 230; i++) {
    const x0 = R() * 540 - 14;
    g.strokeStyle = R() > 0.45 ? `rgba(58,28,10,${0.04 + R() * 0.13})` : `rgba(255,214,150,${0.03 + R() * 0.08})`;
    g.lineWidth = 0.6 + R() * 2.4;
    g.beginPath();
    for (let y = -10; y <= 650; y += 16) {
      const k = Math.exp(-(((y - 300) / 190) ** 2));
      g.lineTo(x0 + (x0 - cx) * 0.28 * k + Math.sin(y * 0.012 + x0 * 0.02) * 5, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function mocScene(ctx: Ctx): Promise<Handle> {
  const { scene, tex, reduced, data } = ctx;
  const l = await paintLayers(ctx, "moc", "frame", 11);
  const u = { ...uniforms(l, HW), tPaper: { value: tex.paper }, uShade: { value: new THREE.Vector3(0, 0, 9) } };
  // Bóc giấy: cuộn quanh một ống trụ chạy từ góc dưới phải lên góc trên trái
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uOut;
      varying vec2 vP; varying vec3 vW; varying vec3 vN;
      const float RAD = 2.1;
      void main() {
        vP = position.xy;
        vec3 q = position;
        vec3 n = vec3(0.0, 0.0, 1.0);
        vec2 dir = normalize(vec2(-0.55, 0.84));
        float front = mix(-17.0, 21.0, uOut);
        float s = front - dot(q.xy, dir);
        if (s > 0.0) {
          float th = s / RAD;
          vec2 base = q.xy + dir * s;
          if (th < 3.14159) {
            q = vec3(base - dir * sin(th) * RAD, RAD * (1.0 - cos(th)));
            n = vec3(dir * -sin(th), cos(th));
            n = vec3(dir * sin(th), cos(th));
          } else {
            q = vec3(base + dir * (s - 3.14159 * RAD), 2.0 * RAD);
            n = vec3(0.0, 0.0, -1.0);
          }
        }
        vW = q; vN = n;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform sampler2D tPaper;
      uniform vec3 uShade;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        vec3 Lp = normalize(uLight - vW);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        vec3 fiber = texture2D(tPaper, vP * 0.13).rgb;
        // Giấy dó quét điệp: vệt chổi ngang, vụn vỏ điệp lấp lánh
        float broom = noise(vec2(vP.x * 0.5 + 3.0, vP.y * 9.0)) * 0.55 + noise(vec2(vP.x * 1.1, vP.y * 24.0)) * 0.45;
        vec3 paper = uGround * mix(vec3(1.0), fiber, 0.75) * (0.93 + 0.1 * broom);
        float strandy = smoothstep(0.80, 0.9, noise(vec2(vP.x * 2.3 + vP.y * 1.7, vP.y * 14.0 - vP.x * 9.0)));
        paper *= 1.0 - 0.07 * strandy;
        vec3 H = normalize(Lp + V);
        vec2 cell = floor(vP * 22.0);
        float g = h21(cell);
        float gl = step(0.86, g) * smoothstep(0.42, 0.12, length(fract(vP * 22.0) - 0.5));
        float tw = pow(max(0.0, sin(g * 120.0 + dot(H.xy, vec2(26.0, 19.0)))), 10.0);

        vec2 uv = motifUv(vP);
        vec4 c = texture2D(tMap, uv);
        vec4 d = texture2D(tData, uv);
        // Mỗi bản màu in một lần cả tấm: kênh R là bậc của bản
        float vis = inside(uv) * step(0.3, d.a) * step(d.r - 0.02, uProg);
        // Trước khi bản nét đen in xuống thì chưa có nét
        float mott = fbm(vP * 6.0) * 0.5 + fbm(vP * 21.0) * 0.5;
        float a = c.a * vis * (0.8 + 0.2 * smoothstep(0.3, 0.62, mott)) * (1.0 - 0.2 * smoothstep(0.66, 0.8, noise(vP * 19.0)));
        vec3 inked = c.rgb * mix(0.94, 1.04, mott) * mix(vec3(1.0), fiber, 0.5);
        vec3 col = mix(paper, inked, a);
        // Mép nét hằn nhẹ vào giấy
        float e = 1.4 / 1100.0;
        float rx = texture2D(tMap, uv + vec2(e, 0.0)).a - texture2D(tMap, uv - vec2(e, 0.0)).a;
        float ry = texture2D(tMap, uv + vec2(0.0, e)).a - texture2D(tMap, uv - vec2(0.0, e)).a;
        N = normalize(N + vec3(rx, ry, 0.0) * 0.14 * vis);
        if (!gl_FrontFacing) col = uGround * mix(vec3(1.0), fiber, 0.9) * 0.93;
        float df = max(0.0, dot(N, Lp));
        col *= (0.52 + 0.62 * df) * vec3(1.03, 1.0, 0.96);
        col += vec3(1.0, 0.98, 0.94) * gl * tw * 0.42 * (1.0 - a);
        // Bóng của ván gỗ trên giấy
        vec2 q = abs(vP - uShade.xy - vec2(0.5, -0.6) * uShade.z * 0.5) - vec2(5.3, 7.4);
        float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float soft = 0.35 + uShade.z * 0.42;
        col *= 1.0 - 0.5 * exp(-uShade.z * 0.16) * smoothstep(soft, -soft, dist);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(40, 34, 150, 130), mat);
  sheet.frustumCulled = false;
  scene.add(sheet);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.position.set(-6, 9, 14);
  scene.add(sun);
  // Ván in: thân gỗ, tay cầm khoét, mép dính mực đúng màu của bản
  const block = new THREE.Group();
  const wood = woodTexture(7, "#a9713f");
  const side = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8, color: 0x9c7f66 });
  const back = new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 1.2, roughness: 0.75, color: 0xc4ab93 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(10.6, 14.8, 0.7), [side, side, side, side, back, side]);
  slab.position.z = 0.55;
  const inkMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.35 });
  const inkEdge = new THREE.Mesh(new THREE.BoxGeometry(10.45, 14.65, 0.2), inkMat);
  inkEdge.position.z = 0.12;
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 4.6, 8, 24), new THREE.MeshStandardMaterial({ map: wood, color: 0x9b7a60, roughness: 0.6 }));
  grip.rotation.z = Math.PI / 2;
  grip.scale.z = 0.75;
  grip.position.z = 0.98;
  // Chữ khắc trên lưng ván: chữ cái đầu của hai bạn
  const mark = document.createElement("canvas");
  mark.width = 512;
  mark.height = 160;
  const mg = mark.getContext("2d")!;
  mg.font = `600 92px ${data.headingFamily}`;
  mg.textAlign = "center";
  mg.textBaseline = "middle";
  mg.fillStyle = "rgba(48,20,6,0.8)";
  mg.fillText(`${initialOf(data.groomName)} · ${initialOf(data.brideName)}`, 256, 84);
  const markTex = new THREE.CanvasTexture(mark);
  markTex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshStandardMaterial({ map: markTex, transparent: true, roughness: 0.9 }));
  label.position.set(0, -4.3, 0.912);
  block.add(slab, inkEdge, grip, label);
  scene.add(block);
  const inks = [l.colors.tones[1], l.colors.tones[3], l.colors.tones[5], "#1d1411"];

  const m = maker();
  const cam = frontCamera(ctx, 10.6, 17.6, -0.35);
  return {
    resize: () => cam.resize(),
    open: (t) => m.open(t),
    update(t) {
      const p = reduced ? 1 : m.at(t);
      const s = Math.max(0, m.since(t));
      u.uTime.value = t;
      u.uOut.value = easeInOut(phase(s, 0, 2));
      u.uLight.value.set(-7 + Math.sin(t * 0.5) * 4, 9, 13);
      cam.update(t);
      // Một chu kỳ mỗi bản: hạ ván (0–0.42), ấn (0.42–0.58), nhấc sang bên (0.58–1). Màu hiện đúng lúc ấn
      const x = p * PLATES;
      const i = Math.min(PLATES - 1, Math.floor(x));
      const k = p >= 1 ? 1 : x - i;
      u.uProg.value = p >= 1 ? 1 : (i + (k > 0.5 ? 0.6 : -0.1)) / PLATES;
      const down = easeInOut(phase(k, 0.02, 0.4));
      const up = easeInOut(phase(k, 0.6, 0.4));
      const lift = Math.max(1 - down, up);
      const press = Math.sin(clamp01((k - 0.42) / 0.18) * Math.PI) * 0.12;
      const sgn = i % 2 ? -1 : 1;
      block.position.set(sgn * 15 * lift * lift, (down < 1 ? 5 : -4) * lift * lift, 0.05 + 7 * lift - press * 0.4);
      block.rotation.set(-0.3 * lift, sgn * 0.42 * lift, sgn * -0.12 * lift);
      inkMat.color.set(inks[i]);
      block.visible = p < 1 && p > 0;
      u.uShade.value.set(block.position.x, block.position.y, block.visible ? 0.2 + block.position.z : 60);
    },
  };
}

/* ───────────── Men lam ───────────── */

export async function lamScene(ctx: Ctx): Promise<Handle> {
  const { scene, camera, palette, reduced } = ctx;
  const l = await paintLayers(ctx, "lam", "round", 13);
  const lo = l.colors.tones[5];
  const key = studio(ctx, { key: [-9, 17, 9], intensity: 2.05, near: 6, far: 50, table: mix(palette.env, "#ffffff", 0.04) });
  key.angle = 0.7;
  scene.environmentIntensity = 0.6;

  // Đĩa sứ: lòng phẳng, vành loe, tráng men dày
  const RP = 6.1;
  const prof: [number, number][] = [
    [0, 0.32], [2, 0.32], [3.9, 0.34], [4.45, 0.42], [4.8, 0.62], [5.4, 0.92], [5.95, 1.06], [6.08, 1.1], [RP, 1.05],
    [6.0, 0.95], [5.4, 0.76], [4.7, 0.42], [4.1, 0.08], [3.6, 0.02], [0, 0.02],
  ];
  const curve = new THREE.CatmullRomCurve3(prof.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
  const geo = new THREE.LatheGeometry(curve.getPoints(110).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 128);
  // UV theo mặt phẳng nhìn từ trên xuống, để hoa văn nằm đúng lòng đĩa
  const pa = geo.attributes.position;
  const uv = new Float32Array(pa.count * 2);
  for (let i = 0; i < pa.count; i++) {
    uv[i * 2] = pa.getX(i) / (2 * RP) + 0.5;
    uv[i * 2 + 1] = -pa.getZ(i) / (2 * RP) + 0.5;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

  // Nét kẻ vành: hai chỉ lam và dải sóng nước chạy quanh miệng đĩa
  const rim = document.createElement("canvas");
  rim.width = rim.height = 1300;
  const g = rim.getContext("2d")!;
  g.translate(650, 650);
  g.strokeStyle = lo;
  g.lineCap = "round";
  const unit = 650 / RP;
  const circle = (r: number, w: number, a = 0.9) => {
    g.globalAlpha = a;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r * unit, 0, Math.PI * 2);
    g.stroke();
  };
  circle(5.98, 17);
  circle(5.78, 5);
  circle(5.0, 5);
  circle(4.86, 9);
  const waves = 44;
  for (let i = 0; i < waves; i++) {
    g.save();
    g.rotate((i / waves) * Math.PI * 2);
    for (const [r, w] of [[0.34, 6], [0.23, 4.6], [0.12, 4]] as const) {
      g.globalAlpha = 0.85;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, -5.06 * unit, r * unit * 1.12, Math.PI * 1.02, Math.PI * 1.98);
      g.stroke();
    }
    g.restore();
  }
  const rimTex = new THREE.CanvasTexture(rim);
  rimTex.colorSpace = THREE.SRGBColorSpace;
  rimTex.anisotropy = l.map.anisotropy;

  const uProg = { value: 0 };
  const glaze = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(l.colors.ground).multiply(new THREE.Color(0.94, 0.98, 1.06)), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1 });
  glaze.defines = { ...glaze.defines, USE_UV: "" };
  // Lòng đĩa bán kính 4,8: hoa văn (vuông) nằm gọn trong đó
  const MR = 5.15;
  glaze.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tMap: { value: l.map }, tData: { value: l.dat }, tRim: { value: rimTex }, uProg });
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D tMap; uniform sampler2D tData; uniform sampler2D tRim; uniform float uProg;`)
      .replace(
        "#include <map_fragment>",
        `
        vec2 mu = (vUv - 0.5) * ${(RP / MR).toFixed(4)} + 0.5;
        vec4 ink = texture2D(tMap, mu);
        vec4 dt = texture2D(tData, mu);
        float ok = step(0.0, mu.x) * step(mu.x, 1.0) * step(0.0, mu.y) * step(mu.y, 1.0);
        float seen = uProg >= 0.999 ? 1.0 : smoothstep(dt.r * 1.02 - 0.01, dt.r * 1.02 + 0.012, uProg) * step(0.3, dt.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb * 0.62, ink.a * ok * seen);
        // Vành được kẻ khi đĩa xoay một vòng
        vec4 rm = texture2D(tRim, vUv);
        float an = atan(vUv.y - 0.5, vUv.x - 0.5) / 6.28318 + 0.5;
        float rs = smoothstep(an - 0.01, an + 0.01, uProg * 1.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, rm.rgb * 0.62, rm.a * rs * 0.92);`,
      );
  };
  const plate = new THREE.Mesh(geo, glaze);
  plate.castShadow = plate.receiveShadow = true;
  const turn = new THREE.Group();
  turn.add(plate);
  scene.add(turn);
  // Bàn xoay gỗ
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.7, 0.5, 80), new THREE.MeshStandardMaterial({ map: woodTexture(3, "#7a4e2d"), roughness: 0.6 }));
  wheel.position.y = -0.27;
  wheel.castShadow = wheel.receiveShadow = true;
  turn.add(wheel);
  turn.position.y = 0.55;

  // Bút lông
  const pen = new THREE.Group();
  const bamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 6.4, 20), new THREE.MeshStandardMaterial({ color: 0xc79a5b, roughness: 0.45 }));
  bamboo.position.y = 4.7;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.5, 20), new THREE.MeshStandardMaterial({ color: 0x3a2213, roughness: 0.4 }));
  ferrule.position.y = 1.4;
  const hair = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [0.05, 0.14], [0.15, 0.46], [0.21, 0.85], [0.18, 1.2]].map(([x, y]) => new THREE.Vector2(x, y)), 24),
    new THREE.MeshStandardMaterial({ color: mix(new THREE.Color(lo), "#0a1230", 0.35), roughness: 0.35 }),
  );
  pen.add(bamboo, ferrule, hair);
  pen.traverse((o) => void ((o as THREE.Mesh).castShadow = true));
  pen.rotation.set(0.42, 0, -0.36);
  scene.add(pen);
  const pos = new THREE.Vector3(6, 5, 3);
  const goal = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);

  const m = maker();
  let dist = 30;
  const from = new THREE.Vector3();
  const look = new THREE.Vector3();
  return {
    resize() {
      dist = fitDistance(camera, 12.7, 19);
    },
    open: (t) => m.open(t),
    update(t, dt) {
      const p = reduced ? 1 : m.at(t);
      const s = Math.max(0, m.since(t));
      uProg.value = p;
      // Đĩa xoay chậm lại dần, dừng đúng lúc tên ngay ngắn trước mặt khách
      const spin = reduced ? 0 : (1 - easeOut(p)) * -2.4;
      turn.rotation.y = spin + (reduced ? 0 : Math.sin(t * 0.5) * 0.03 * p);
      const z = easeInOut(phase(s, 0, 2.1));
      const tilt = lerp(1.13, 1.46, z);
      const dd = lerp(dist, 3.2, easeIn(phase(s, 0, 2.2)) * 0.5 + z * 0.5);
      from.set(Math.sin(t * 0.3) * 0.9 * (1 - z), Math.sin(tilt) * dd, Math.cos(tilt) * dd);
      look.set(0, 0.6, lerp(0.5, -0.1, z));
      camera.position.copy(from.add(look));
      camera.lookAt(look);
      const done = p >= 1;
      const [mx, my] = tipAt(l.ops, p, l.textAt, "round");
      const k = MR / 50;
      goal.set((mx - 50) * k, 0.92, (my - 50) * k).applyAxisAngle(axis, turn.rotation.y);
      goal.y += Math.abs(Math.sin(t * 7)) * 0.12;
      if (done) goal.set(11, 8, 2);
      pos.lerp(goal, 1 - Math.exp(-dt * (done ? 2.4 : 14)));
      pen.position.copy(pos);
      pen.visible = !reduced && pos.x < 10;
    },
  };
}
