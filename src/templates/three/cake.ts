import * as THREE from "three";
import { confetti } from "./bursts";
import { bokehCanvas, easeInOut, fitDistance, flowerPlane, glowSprite, lerp, mix, noteCard, phase, rng, studio, type Ctx, type Handle } from "./kit";

/**
 * Bánh sinh nhật hai tầng trong phòng tối, năm ngọn nến cháy, hình của mẫu cắm trên đỉnh bánh, trước bánh dựng tấm thiệp đề tên.
 * Chạm: thổi nến (lửa rạp đi rồi tắt lần lượt, khói bay lên), đèn bật sáng, pháo giấy nổ, camera tiến tới tấm thiệp.
 */

const PLATE = 1.7; // mặt đĩa
const R1 = 3.1;
const H1 = 2.1;
const R2 = 2.05;
const H2 = 1.6;
const TOP = PLATE + H1 + H2;

/** Khối trụ bo tròn mép trên như cốt bánh phủ kem */
function tier(r: number, h: number) {
  const b = 0.24;
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, h - b)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, h - b + Math.sin(a) * b));
  }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.LatheGeometry(pts, 96);
}

/** Bông kem bắt túi: xoắn thon dần */
function dollop() {
  const pts = Array.from({ length: 14 }, (_, i) => {
    const k = i / 13;
    return new THREE.Vector2(0.27 * Math.pow(1 - k, 0.7) * (1 + 0.1 * Math.sin(k * 20)), k * 0.42);
  });
  const g = new THREE.LatheGeometry(pts, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.13 * Math.cos(a * 6 + p.getY(i) * 9);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export function cakeScene(ctx: Ctx): Handle {
  const { scene, camera, palette } = ctx;
  // Bánh trên bánh nhìn thừa: hình bánh nhường chỗ cắm đỉnh cho hình kế tiếp
  const isCake = (a: { img: HTMLImageElement }) => /banh-|cupcake/.test(a.img.src);
  const art = [...(ctx.art ?? [])].sort((a, b) => Number(isCake(a)) - Number(isCake(b)));
  const key = studio(ctx, { key: [-9, 20, 15], intensity: 0.9, table: mix(palette.env, "#ffffff", 0.06) });
  key.shadow.radius = 7;
  scene.environmentIntensity = 0.28;

  const bgMat = new THREE.MeshBasicMaterial({ map: bokehCanvas(mix(palette.env, "#000000", 0.35), "rgba(255,206,150,A)", 60, 21), toneMapped: false, fog: false });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), bgMat);
  bg.position.set(0, 24, -30);
  scene.add(bg);

  /* ---- Chân đế và bánh ---- */
  const china = new THREE.MeshPhysicalMaterial({ color: "#fffaf4", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
  const stand = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [1.7, 0], [1.75, 0.12], [0.9, 0.35], [0.45, 0.8], [0.5, 1.25], [1.2, 1.45], [3.9, 1.5], [4.05, 1.66], [3.95, 1.72], [3.7, 1.62], [0, PLATE - 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 96),
    china,
  );
  stand.castShadow = stand.receiveShadow = true;
  scene.add(stand);

  const icing = (c: THREE.Color) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color("#ffffff"), clearcoat: 0.15 });
  const soft = icing(mix(palette.accent, "#ffffff", 0.7));
  const cream = icing(new THREE.Color("#fff6ea"));
  const glaze = new THREE.MeshPhysicalMaterial({ color: mix(palette.accent, "#ffffff", 0.12), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 });

  const t1 = new THREE.Mesh(tier(R1, H1), soft);
  t1.position.y = PLATE;
  const t2 = new THREE.Mesh(tier(R2, H2), cream);
  t2.position.y = PLATE + H1;
  scene.add(t1, t2);

  // Sốt chảy quanh mép tầng trên
  const rand = rng(9);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R2 + 0.03, R2 + 0.05, 0.16, 96), glaze);
  cap.position.y = TOP - 0.05;
  scene.add(cap);
  const DR = 26;
  for (let i = 0; i < DR; i++) {
    const a = (i / DR) * Math.PI * 2;
    const len = 0.22 + rand() * 0.62;
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.15 + rand() * 0.05, len, 6, 14), glaze);
    d.position.set(Math.cos(a) * (R2 + 0.01), TOP - 0.08 - len / 2, Math.sin(a) * (R2 + 0.01));
    d.castShadow = true;
    scene.add(d);
  }
  // Bông kem quanh mép hai tầng và chân bánh
  const dg = dollop();
  const ring = (r: number, y: number, n: number, mat: THREE.Material, scale = 1) => {
    const im = new THREE.InstancedMesh(dg, mat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.makeScale(scale, scale, scale).setPosition(Math.cos(a) * r, y, Math.sin(a) * r);
      im.setMatrixAt(i, m);
    }
    im.castShadow = im.receiveShadow = true;
    scene.add(im);
  };
  ring(R2 + 0.24, PLATE + H1 - 0.02, 30, cream, 0.95);
  ring(R1 + 0.12, PLATE - 0.04, 40, cream, 1.05);
  ring(R2 - 0.28, TOP - 0.02, 18, cream, 0.8);
  // Ngọc đường trên thân tầng dưới
  const pearls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshPhysicalMaterial({ color: "#f3d9a4", metalness: 0.85, roughness: 0.22 }), 72);
  {
    const m = new THREE.Matrix4();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const swag = Math.abs(Math.sin((i / 72) * Math.PI * 9));
      pearls.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (R1 + 0.03), PLATE + 1.55 - swag * 0.5, Math.sin(a) * (R1 + 0.03)));
    }
  }
  scene.add(pearls);
  for (const o of [t1, t2, cap]) o.castShadow = o.receiveShadow = true;

  /* ---- Nến ---- */
  const glow = glowSprite();
  const flameGeo = new THREE.LatheGeometry(Array.from({ length: 16 }, (_, i) => new THREE.Vector2(0.105 * Math.sin(Math.PI * Math.pow(i / 15, 0.62)), (i / 15) * 0.52)), 18);
  const wax = [new THREE.Color("#ffffff"), mix(palette.accent, "#ffffff", 0.3), new THREE.Color("#f6c667")];
  const candles = [-1.25, -0.68, 0, 0.68, 1.25].map((x, i) => {
    const z = 0.95 - Math.abs(x) * 0.45;
    const h = 1.15 + (i % 2) * 0.18;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, h, 20), new THREE.MeshPhysicalMaterial({ color: wax[i % 3], roughness: 0.4, clearcoat: 0.4 }));
    c.position.set(x, TOP + h / 2, z);
    c.castShadow = true;
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6), new THREE.MeshStandardMaterial({ color: "#2a2018" }));
    wick.position.set(x, TOP + h + 0.05, z);
    const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: "#ffd98a", toneMapped: false, transparent: true, opacity: 0.95 }));
    flame.position.set(x, TOP + h + 0.06, z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ffb457", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    halo.position.set(x, TOP + h + 0.32, z + 0.1);
    halo.scale.setScalar(2);
    const smoke = Array.from({ length: 5 }, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#d9d4d0", transparent: true, depthWrite: false, opacity: 0 }));
      scene.add(sp);
      return sp;
    });
    scene.add(c, wick, flame, halo);
    return { flame, halo, smoke, x, y: TOP + h + 0.1, z, off: 0.32 + i * 0.09, ph: i * 1.9 };
  });
  const fire = new THREE.PointLight(0xffb566, 60, 0, 1.7);
  fire.position.set(0, TOP + 1.6, 5.2);
  scene.add(fire);

  /* ---- Hình của mẫu: cắm trên đỉnh bánh và bày quanh ---- */
  const topper = art[0] && flowerPlane(art[0], 2.7);
  if (topper) {
    const th = art[0].aspect >= 1 ? 2.7 / art[0].aspect : 2.7;
    topper.position.set(0, TOP + 1.35 + th / 2, -0.55);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 8), new THREE.MeshStandardMaterial({ color: "#e9d6b8", roughness: 0.6 }));
    stick.position.set(0, TOP + 0.6, -0.6);
    scene.add(topper, stick);
  }
  [[-3.1, 4.9, 1.9], [3.1, 4.8, 1.8], [-3.9, 2.6, 1.7], [3.9, 2.5, 1.7]].forEach(([x, z, size], i) => {
    const a = art[i + 1];
    if (!a) return;
    const m = flowerPlane(a, size);
    const h = a.aspect >= 1 ? size / a.aspect : size;
    m.position.set(x, h / 2, z);
    m.rotation.set(-0.06, -x * 0.05, 0);
    scene.add(m);
  });

  /* ---- Tấm thiệp trước bánh ---- */
  const CW = 4.4;
  const CH = 2.8;
  const card = noteCard(ctx, CW, CH, { px: 170 });
  const lean = 0.24;
  card.rotation.x = -lean;
  card.position.set(0, (CH / 2) * Math.cos(lean), 5.6);
  scene.add(card);

  const party = confetti(scene, new THREE.Vector3(0, TOP, 0.5), [palette.accent, new THREE.Color("#f6c667"), new THREE.Color("#ffffff"), mix(palette.accent, "#ffffff", 0.5), new THREE.Color("#7cc4e8")]);

  /* ---- Camera ---- */
  let dist = 26;
  let near = 10;
  const resize = () => {
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    dist = fitDistance(camera, 9.4, 17.5);
    near = fitDistance(camera, CW * 1.12, CH * 1.12);
  };

  let openAt = -1;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const look = new THREE.Vector3();
  const update = (t: number) => {
    const s = openAt < 0 ? -1 : t - openAt;
    const live = ctx.reduced ? 0 : 1;

    let lit = 0;
    for (const c of candles) {
      const wind = phase(s, 0.05, c.off - 0.05);
      const on = 1 - phase(s, c.off, 0.12);
      const flick = 1 + (Math.sin(t * 11 + c.ph) * 0.06 + Math.sin(t * 17 + c.ph * 2) * 0.05) * live;
      lit += on * flick;
      c.flame.visible = c.halo.visible = on > 0.01;
      c.flame.scale.set(1, on * flick * (1 - wind * 0.35), 1);
      // Luồng gió thổi từ phía khách: lửa rạp về sau
      c.flame.rotation.x = -wind * 1.15;
      c.flame.rotation.z = Math.sin(t * 3 + c.ph) * 0.07 * live;
      (c.halo.material as THREE.SpriteMaterial).opacity = 0.6 * on * flick;
      c.smoke.forEach((sp, i) => {
        const k = phase(s, c.off + 0.05 + i * 0.09, 1.5);
        sp.visible = k > 0 && k < 1;
        sp.position.set(c.x + Math.sin(k * 5 + i + c.ph) * 0.16 * k, c.y + k * 2.4, c.z - 0.25 * k);
        sp.scale.setScalar(0.18 + k * 0.75);
        (sp.material as THREE.SpriteMaterial).opacity = 0.3 * Math.sin(k * Math.PI);
      });
    }
    fire.intensity = (lit / candles.length) * 60;

    // Đèn phòng bật sáng sau khi nến tắt
    const on = easeInOut(phase(s, 0.85, 0.4));
    key.intensity = lerp(0.9, 3, on);
    scene.environmentIntensity = lerp(0.28, 0.8, on);
    bgMat.color.setScalar(lerp(0.75, 1.25, on));
    party(s - 0.95);
    if (topper) topper.rotation.y = Math.sin(t * 0.6) * 0.16 * live;

    const dive = easeInOut(phase(s, 1.75, 1.25));
    const orbit = Math.sin(t * 0.25) * 0.09 * live * (1 - dive);
    from.set(Math.sin(orbit) * dist, 6.4 + dist * 0.2, Math.cos(orbit) * dist);
    to.set(0, card.position.y + Math.sin(lean) * near, card.position.z + Math.cos(lean) * near);
    camera.position.lerpVectors(from, to, dive);
    look.set(0, lerp(4.4, card.position.y, dive), lerp(0.6, card.position.z, dive));
    camera.lookAt(look);
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
