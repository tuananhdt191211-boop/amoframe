import * as THREE from "three";
import {
  Print,
  easeIn,
  easeInOut,
  easeOut,
  fitDistance,
  flowerPlane,
  glowSprite,
  lerp,
  linenMaterial,
  mix,
  noteCard,
  phase,
  repeatTexture,
  rgbCss,
  ribbonStrip,
  rng,
  type Ctx,
  type Handle,
} from "./kit";

/**
 * Hộp quà giấy cứng nắp rời trên khăn lanh: nắp thắt nơ satin, trong lót giấy pơ-luya, trước hộp dựng tấm thiệp tên.
 * Chạm: hộp rung nhẹ, nắp nhấc lên ngả ra sau, ánh sáng ấm và kim tuyến bay lên, camera nhìn vào lòng hộp.
 */

const BW = 7;
const BH = 4.6;
const BD = 7;
const T = 0.12; // độ dày bìa
const LW = BW + 0.26;
const LD = BD + 0.26;
const LH = 1.4;
const RW = 0.85; // bản ruy băng

/** Hộp hở một mặt: mặt ngoài giấy bọc, mặt trong giấy lót. `open` = mặt bỏ trống ('top' cho thân, 'bottom' cho nắp) */
function openBox(w: number, h: number, d: number, outer: THREE.Material, inner: THREE.Material, open: "top" | "bottom") {
  const g = new THREE.Group();
  // Thứ tự mặt của BoxGeometry: +x, -x, +y, -y, +z, -z
  const wall = (sw: number, sh: number, sd: number, x: number, y: number, z: number, innerFace: number) => {
    const mats = [outer, outer, outer, outer, outer, outer];
    mats[innerFace] = inner;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), mats);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  wall(w, h, T, 0, h / 2, d / 2 - T / 2, 5);
  wall(w, h, T, 0, h / 2, -d / 2 + T / 2, 4);
  wall(T, h, d - 2 * T, -w / 2 + T / 2, h / 2, 0, 0);
  wall(T, h, d - 2 * T, w / 2 - T / 2, h / 2, 0, 1);
  if (open === "top") wall(w - 2 * T, T, d - 2 * T, 0, T / 2, 0, 2);
  else wall(w, T, d, 0, h - T / 2, 0, 3);
  return g;
}

export function giftScene(ctx: Ctx): Handle {
  const { scene, camera, renderer, palette, data, tex } = ctx;

  /* ---- Bàn & ánh sáng ---- */
  const tableColor = mix(palette.env, "#ffffff", 0.1);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), linenMaterial(ctx, tableColor, 16));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);
  scene.fog = new THREE.Fog(palette.env, 35, 95);

  const key = new THREE.SpotLight(0xfff2e0, 3, 0, 0.6, 0.9, 0);
  key.position.set(-12, 22, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 6;
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 60;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xfff8f0, rgbCss(palette.env), 0.45));
  const glow = new THREE.PointLight(0xffd9a0, 0, 0, 1.6);
  glow.position.set(0, BH * 0.85, 0);
  scene.add(glow);

  /* ---- Vật liệu ---- */
  const wrap = new THREE.MeshPhysicalMaterial({
    color: palette.accent,
    map: repeatTexture(tex.paper, 1, 1),
    bumpMap: repeatTexture(tex.paper, 1, 1, false),
    bumpScale: 0.8,
    roughness: 0.55,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
  });
  const lining = new THREE.MeshStandardMaterial({
    color: mix(palette.paper, "#ffffff", 0.3),
    map: repeatTexture(tex.paper, 1, 1),
    roughness: 0.9,
  });
  const ribbonColor = mix(mix(palette.paper, "#ffffff", 0.2), "#d6b06a", 0.3);
  const satin = new THREE.MeshPhysicalMaterial({
    color: ribbonColor,
    roughness: 0.3,
    sheen: 0.9,
    sheenRoughness: 0.25,
    sheenColor: new THREE.Color("#ffffff"),
    clearcoat: 0.3,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
  });

  const gift = new THREE.Group();
  scene.add(gift);

  /* ---- Thân hộp + giấy pơ-luya nhàu ---- */
  gift.add(openBox(BW, BH, BD, wrap, lining, "top"));
  const tissueGeo = new THREE.PlaneGeometry(BW - 2 * T, BD - 2 * T, 60, 60);
  tissueGeo.rotateX(-Math.PI / 2);
  {
    const rand = rng(5);
    const waves = Array.from({ length: 9 }, () => ({
      kx: (rand() - 0.5) * 3.2,
      kz: (rand() - 0.5) * 3.2,
      ph: rand() * 6,
      a: 0.08 + rand() * 0.12,
    }));
    const p = tissueGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      let h = 0;
      for (const w of waves) h += w.a * Math.abs(Math.sin(w.kx * x + w.kz * z + w.ph));
      const edge = Math.max(Math.abs(x) / (BW / 2 - T), Math.abs(z) / (BD / 2 - T));
      h += Math.pow(edge, 6) * 0.9; // giấy dựng lên dọc thành hộp
      p.setY(i, h);
    }
    tissueGeo.computeVertexNormals();
  }
  const tissue = new THREE.Mesh(
    tissueGeo,
    new THREE.MeshPhysicalMaterial({
      color: mix(palette.accent, "#ffffff", 0.78),
      roughness: 0.85,
      sheen: 0.5,
      sheenColor: new THREE.Color("#ffffff"),
      side: THREE.DoubleSide,
    }),
  );
  tissue.position.y = BH * 0.62;
  tissue.receiveShadow = true;
  gift.add(tissue);

  /* ---- Nắp + ruy băng + nơ ---- */
  const lid = new THREE.Group();
  const lidHome = new THREE.Vector3(0, BH + 0.04 - LH, 0);
  lid.position.copy(lidHome);
  lid.add(openBox(LW, LH, LD, wrap, lining, "bottom"));
  const strip = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), satin);
    m.position.set(x, y, z);
    m.castShadow = true;
    lid.add(m);
  };
  strip(LW + 0.04, 0.03, RW, 0, LH + 0.015, 0);
  strip(RW, 0.034, LD + 0.04, 0, LH + 0.017, 0);
  strip(0.03, LH, RW, LW / 2 + 0.015, LH / 2, 0);
  strip(0.03, LH, RW, -LW / 2 - 0.015, LH / 2, 0);
  strip(RW, LH, 0.03, 0, LH / 2, LD / 2 + 0.015);
  strip(RW, LH, 0.03, 0, LH / 2, -LD / 2 - 0.015);

  const bow = new THREE.Group();
  bow.position.set(0, LH + 0.05, 0);
  bow.rotation.y = 0.55;
  const loopPts = [
    [0, 0.12],
    [0.8, 0.75],
    [1.8, 1.05],
    [2.35, 0.7],
    [2.25, 0.18],
    [1.5, 0.0],
    [0.55, 0.05],
  ];
  const across = () => new THREE.Vector3(0, 0, 1);
  for (const side of [1, -1]) {
    const pts = loopPts.map(([x, y]) => new THREE.Vector3(x * side, y, 0));
    const loop = new THREE.Mesh(ribbonStrip(pts, RW, across, { closed: true, segments: 120 }), satin);
    loop.rotation.x = side * 0.22;
    loop.rotation.y = side * 0.12;
    loop.castShadow = true;
    bow.add(loop);
    // Đuôi nơ buông xuống mặt nắp
    const tail = [
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0.45 * side, 0.03, 0.55),
      new THREE.Vector3(0.9 * side, 0.015, 1.4),
      new THREE.Vector3(1.15 * side, 0.01, 2.3),
    ];
    const tailMesh = new THREE.Mesh(
      ribbonStrip(tail, RW * 0.9, (_t, tan) => new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)), { segments: 40 }),
      satin,
    );
    tailMesh.castShadow = true;
    bow.add(tailMesh);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), satin);
  knot.scale.set(1, 0.72, 0.95);
  knot.position.y = 0.22;
  knot.castShadow = true;
  bow.add(knot);
  lid.add(bow);
  gift.add(lid);

  /* ---- Thiệp tên dựng trước hộp ---- */
  const cw = 5.2;
  const ch = 3.3;
  const cp = new Print(Math.round(cw * 110), Math.round(ch * 110), rgbCss(mix(palette.paper, "#ffffff", 0.15)), tex.paperImg, 0.6, 0.85);
  {
    const x = cp.W / 2;
    const u = cp.H / 100;
    const ink = rgbCss(mix(palette.text, palette.accent, 0.3));
    cp.frame(14, { foil: true, width: 2 });
    cp.text("Thiệp mời cưới", x, u * 18, { family: data.headingFamily, size: u * 7, spacing: u * 1.6, upper: true, color: ink });
    cp.text(`${data.groomName} & ${data.brideName}`, x, u * 48, { family: data.nameFamily, size: u * 20, foil: true, max: cp.W * 0.86 });
    cp.rule(x - u * 14, x + u * 14, u * 68, { foil: true, width: 2 });
    cp.text(data.dateText, x, u * 82, { family: data.headingFamily, size: u * 7.5, spacing: u * 1.2, color: ink, max: cp.W * 0.8 });
  }
  const edge = new THREE.MeshStandardMaterial({ color: palette.paper, roughness: 0.9 });
  const card = data.note ? noteCard(ctx, cw, ch, { px: 120 }) : new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.04), [edge, edge, edge, edge, cp.material(renderer, 1.3), edge]);
  const lean = 0.2;
  card.rotation.x = -lean;
  card.position.set(0.4, (ch / 2) * Math.cos(lean), BD / 2 + 0.05 + (ch / 2) * Math.sin(lean) + 0.35);
  card.rotation.y = -0.06;
  card.castShadow = card.receiveShadow = true;
  scene.add(card);

  /* ---- Kim tuyến bay lên ---- */
  const NS = 180;
  const sp = new Float32Array(NS * 3);
  const sv = Array.from({ length: NS }, () => new THREE.Vector3());
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: glowSprite(),
    size: 0.16,
    color: 0xffe2a8,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const rand = rng(3);
  const seedSpark = (i: number) => {
    sp[i * 3] = (rand() - 0.5) * (BW - 1);
    sp[i * 3 + 1] = BH * 0.7 + rand() * 0.4;
    sp[i * 3 + 2] = (rand() - 0.5) * (BD - 1);
    sv[i].set((rand() - 0.5) * 1.6, 2.5 + rand() * 4.5, (rand() - 0.5) * 1.6);
  };
  for (let i = 0; i < NS; i++) seedSpark(i);

  // Thư tay: hình của mẫu nằm trong hộp, mở nắp thì bay lên
  const toys = [...(ctx.art ?? []), ...(ctx.art ?? []).slice(2)].map((a, i) => {
    const m = flowerPlane(a, i === 0 ? 3 : 1.7);
    const ang = i * 2.4;
    const r = i === 0 ? 0 : 1.7;
    m.userData = { x: Math.cos(ang) * r, z: Math.sin(ang) * r, h: i === 0 ? 3.4 : 2.2 + (i % 3) * 1.3, d: i * 0.06, ph: i };
    m.visible = false;
    scene.add(m);
    return m;
  });

  /* ---- Camera ---- */
  const camDir = new THREE.Vector3(0, 0.62, 1).normalize();
  const look = new THREE.Vector3(0, 2.2, 0);
  let dist = 30;
  const resize = () => {
    dist = fitDistance(camera, BW * 1.75, (BH + LH + 2) * 2.3);
  };

  let openAt = -1;
  const update = (t: number, dt: number) => {
    const s = openAt < 0 ? 0 : t - openAt;
    const live = ctx.reduced ? 0 : 1;

    // Rung nhẹ trước khi mở
    const shake = openAt < 0 ? 0 : Math.sin(phase(s, 0, 0.38) * Math.PI) * Math.sin(s * 46) * 0.035;
    gift.rotation.z = shake;
    gift.rotation.y = Math.sin(t * 0.35) * 0.05 * live;

    // Nắp nhấc lên, ngả ra sau rồi bay khỏi khung hình
    const lift = easeInOut(phase(s, 0.3, 1.0));
    const away = easeIn(phase(s, 0.95, 0.9));
    lid.position.set(lidHome.x, lidHome.y + lift * 3.2 + away * 9, lidHome.z - lift * 2.2 - away * 6);
    lid.rotation.x = -lift * 0.75 - away * 0.5;
    lid.rotation.z = lift * 0.08;

    // Ánh sáng ấm từ lòng hộp
    const g = phase(s, 0.45, 0.7);
    glow.intensity = easeOut(g) * 20;
    sparkMat.opacity = Math.min(1, g * 1.5);
    if (g > 0) {
      for (let i = 0; i < NS; i++) {
        sv[i].y -= dt * 1.2;
        sp[i * 3] += sv[i].x * dt;
        sp[i * 3 + 1] += sv[i].y * dt;
        sp[i * 3 + 2] += sv[i].z * dt;
        if (sp[i * 3 + 1] < BH * 0.6) seedSpark(i);
      }
      sparkGeo.attributes.position.needsUpdate = true;
    }

    for (const m of toys) {
      const d = m.userData as { x: number; z: number; h: number; d: number; ph: number };
      const k = easeOut(phase(s, 0.5 + d.d, 1.1));
      m.visible = k > 0;
      m.scale.setScalar(0.3 + k * 0.7);
      m.position.set(d.x * (0.6 + k * 0.9), BH * 0.4 + k * d.h, d.z * (0.6 + k * 0.7));
      m.rotation.set(0, 0, Math.sin(s * 2 + d.ph) * 0.18);
      m.quaternion.premultiply(camera.quaternion);
    }

    // Camera tiến vào nhìn lòng hộp
    // Tiến tới ở trên cao trước rồi mới hạ xuống: luôn nhìn từ trên vào lòng hộp, không bị thiệp tên che
    const raw = phase(s, 1.2, 1.1);
    const dive = easeInOut(raw);
    const orbit = Math.sin(t * 0.25) * 0.6 * live * (1 - dive);
    const from = camDir.clone().multiplyScalar(dist).add(new THREE.Vector3(orbit, 0, 0));
    const to = new THREE.Vector3(0, BH + (data.note ? 15 : 6.5), data.note ? 5 : 0.8);
    camera.position.set(lerp(from.x, to.x, dive), lerp(from.y, to.y, easeIn(raw)), lerp(from.z, to.z, easeOut(raw)));
    camera.lookAt(lerp(look.x, 0, dive), lerp(look.y, BH * 0.5, dive), lerp(look.z, 0, dive));
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
