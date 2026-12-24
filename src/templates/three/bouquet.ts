import * as THREE from "three";
import { bokehCanvas, easeIn, easeInOut, easeOut, easeOutBack, fitDistance, flowerPlane, lerp, loadImage, mix, noteCard, phase, repeatTexture, ribbonStrip, rng, studio, type ArtPic, type Ctx, type Handle } from "./kit";

/**
 * Bó hoa thật gói giấy, thắt nơ satin, cài tấm thiệp đề tên. Hoa là chính các loài hoa của mẫu.
 * Chạm: từng bông bung nở, cánh hoa tung lên, bó hoa tản ra hai bên và tấm thiệp tiến tới.
 */

/** Vị trí bông trong bó: vòng ngoài trước (nằm sau), giữa bó nhô ra trước */
const SPOTS: [number, number, number, number][] = [
  // x, y, z, cỡ
  [-3.1, 7.2, -0.9, 2.5],
  [3.1, 7.3, -0.9, 2.5],
  [-1.9, 8.9, -1, 2.5],
  [1.8, 9, -1, 2.5],
  [0, 9.7, -1.1, 2.4],
  [-2.7, 5.9, 0, 2.3],
  [2.7, 6, 0, 2.3],
  [-1.2, 7.9, 0.1, 2.6],
  [1.3, 7.8, 0.1, 2.6],
  [0, 8.6, -0.2, 2.4],
  [-1.7, 6.4, 0.8, 2.4],
  [1.7, 6.3, 0.8, 2.4],
  [0, 6.9, 1.2, 3],
  [-0.6, 5.5, 1.3, 2.1],
  [0.8, 5.4, 1.35, 2],
];

/** Tấm giấy gói cuốn hình phễu, mép trên gợn sóng */
function wrapGeometry(top: number, bottom: number, h: number, wave: number, seed: number) {
  const g = new THREE.CylinderGeometry(top, bottom, h, 120, 24, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = p.getY(i) / h + 0.5;
    const fold = Math.sin(a * 9 + seed) * 0.1 * k + Math.sin(a * 17 + seed * 2) * 0.05 * k;
    const r = 1 + fold;
    p.setX(i, p.getX(i) * r);
    p.setZ(i, p.getZ(i) * r * 0.72);
    // Phía trước thấp hơn phía sau để lộ hoa
    p.setY(i, p.getY(i) + k * k * (Math.sin(a * 5 + seed) * wave - Math.sin(a) * 1.1));
  }
  g.computeVertexNormals();
  return g;
}

export async function bouquetScene(ctx: Ctx): Promise<Handle> {
  const { scene, camera, palette, art = [], tex } = ctx;
  const key = studio(ctx, { key: [-9, 20, 18], intensity: 1.9, table: false });
  key.target.position.set(0, 5, 0);
  scene.environmentIntensity = 0.55;
  const rim = new THREE.DirectionalLight(0xffe6d0, 1.1);
  rim.position.set(8, 10, -6);
  scene.add(rim);
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshBasicMaterial({ map: bokehCanvas(mix(palette.env, palette.accent, 0.3), "rgba(120,84,72,A)", 46, 33), toneMapped: false, fog: false }),
  );
  bg.position.set(0, 8, -36);
  scene.add(bg);

  const bunch = new THREE.Group();
  scene.add(bunch);

  /* ---- Lá nền ---- */
  const leaf = await loadImage("/hoa/fern.webp").catch(() => null);
  if (leaf) {
    const t = new THREE.Texture(leaf);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    const pic: ArtPic = { tex: t, img: leaf, aspect: leaf.width / leaf.height };
    [[-3.3, 8.4, 0.6], [3.3, 8.4, -0.6], [-1.6, 10.2, 0.25], [1.7, 10.2, -0.25], [-3.6, 6.4, 1], [3.6, 6.4, -1]].forEach(([x, y, r]) => {
      const m = flowerPlane(pic, 3.6);
      (m.material as THREE.MeshStandardMaterial).color.set("#7f9a72");
      m.position.set(x, y, -1.7);
      m.rotation.z = r;
      bunch.add(m);
    });
  }

  /* ---- Hoa ---- */
  const rand = rng(6);
  const real = art.filter((a) => a.img.src.includes("/hoa/")).slice(0, 2);
  const flowers = SPOTS.map(([x, y, z, size], i) => {
    // Hai loài hoa của mẫu xen kẽ; bông to nhất ở giữa luôn là loài chính
    const a = real[i !== 12 && (i % 5 === 1 || i % 5 === 3) ? 1 : 0] ?? real[0] ?? art[0];
    const m = flowerPlane(a, size * 1.5);
    const tilt = (rand() - 0.5) * 0.5;
    bunch.add(m);
    return { m, x, y, z, tilt, flip: rand() > 0.5 ? -1 : 1, d: 0.05 + i * 0.045, ph: rand() * 6 };
  });
  // Hình nhỏ của mẫu (bướm, tim…) lượn quanh bó hoa
  const flit = art.filter((a) => !real.includes(a)).slice(0, 3).map((a, i) => {
    const m = flowerPlane(a, 1.25);
    m.userData = [[-3.9, 10.6, 1], [3.9, 10.2, 1.4], [3.7, 4.4, 2]][i];
    scene.add(m);
    return m;
  });

  /* ---- Giấy gói hai lớp + nơ ---- */
  const paper = (c: THREE.Color) =>
    new THREE.MeshPhysicalMaterial({ color: c, map: repeatTexture(tex.paper, 3, 1), bumpMap: repeatTexture(tex.paper, 3, 1, false), bumpScale: 1, roughness: 0.75, sheen: 0.3, side: THREE.DoubleSide });
  const outer = new THREE.Mesh(wrapGeometry(3.5, 0.55, 6, 0.3, 1), paper(mix(palette.accent, "#ffffff", 0.42)));
  outer.position.set(0, 2.7, 0);
  const inner = new THREE.Mesh(wrapGeometry(3.8, 0.5, 6.4, 0.42, 4), paper(mix(palette.paper, "#ffffff", 0.35)));
  inner.position.set(0, 3, -0.35);
  const stems = new THREE.Mesh(wrapGeometry(0.55, 1.15, 2, 0, 2), paper(mix(palette.accent, "#ffffff", 0.42)));
  stems.position.y = -1.2;
  for (const m of [outer, inner, stems]) {
    m.castShadow = m.receiveShadow = true;
    bunch.add(m);
  }
  const satin = new THREE.MeshPhysicalMaterial({ color: palette.accent, roughness: 0.3, sheen: 1, sheenRoughness: 0.25, sheenColor: mix(palette.accent, "#ffffff", 0.6), side: THREE.DoubleSide });
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.72, 0.62, 48, 1, true), satin);
  belt.scale.z = 0.8;
  belt.position.y = -0.1;
  bunch.add(belt);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(ribbonStrip([V(0, 0, 0.1), V(sx * 0.9, 0.28, 0.6), V(sx * 1.95, 0.32, 0.2), V(sx * 1, 0.2, -0.3), V(0, 0, -0.1)], 1.15, () => V(0, 1, 0), { taper: (t) => 0.35 + 0.65 * Math.sin(t * Math.PI) }), satin);
    const tail = new THREE.Mesh(ribbonStrip([V(0, 0, 0), V(sx * 0.5, -0.9, 0.3), V(sx * 0.9, -2, 0.1), V(sx * 0.8, -3, 0.35)], 0.55, () => V(1, 0.2, 0.2)), satin);
    for (const m of [loop, tail]) {
      m.position.set(0, -0.1, 0.72);
      m.castShadow = true;
      bunch.add(m);
    }
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 20), satin);
  knot.scale.set(1, 0.9, 0.7);
  knot.position.set(0, -0.1, 0.85);
  bunch.add(knot);

  /* ---- Thiệp cài trên giấy gói ---- */
  const CW = 4;
  const CH = 2.55;
  const card = noteCard(ctx, CW, CH, { px: 200 });
  const home = V(0.15, 2.75, 2.75);
  scene.add(card);

  /* ---- Cánh hoa ---- */
  const NP = 60;
  const petals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.2, 10), new THREE.MeshPhysicalMaterial({ color: mix(palette.accent, "#ffffff", 0.45), side: THREE.DoubleSide, roughness: 0.6, sheen: 1 }), NP);
  petals.frustumCulled = false;
  petals.visible = false;
  scene.add(petals);
  const pv = Array.from({ length: NP }, () => ({ v: V((rand() - 0.5) * 11, 3 + rand() * 8, 1 + rand() * 6), ph: rand() * 6, s: 0.7 + rand() * 0.9 }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();

  let dist = 26;
  let near = 10;
  const resize = () => {
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    dist = fitDistance(camera, 10.8, 20.5);
    near = fitDistance(camera, CW * 1.12, CH * 1.12);
  };

  let openAt = -1;
  const update = (t: number) => {
    const s = openAt < 0 ? -1 : t - openAt;
    const live = ctx.reduced ? 0 : 1;
    const part = easeIn(phase(s, 1.15, 1.2));

    bunch.rotation.z = Math.sin(t * 0.6) * 0.02 * live;
    bunch.rotation.y = Math.sin(t * 0.4) * 0.09 * live * (1 - part);
    bunch.position.y = Math.sin(t * 0.8) * 0.08 * live - part * 3;
    for (const f of flowers) {
      const bloom = easeOutBack(phase(s, f.d, 0.65));
      const k = lerp(0.84, 1.16, bloom) + Math.sin(t * 1.1 + f.ph) * 0.012 * live;
      f.m.scale.set(k * f.flip, k, 1);
      f.m.position.set(f.x * (0.88 + 0.16 * bloom + part * 1.6) + Math.sign(f.x || f.flip) * part * 5, f.y + (f.y - 7) * (0.1 * bloom + part * 1.4), f.z);
      f.m.rotation.set(-0.08, f.x * 0.06, f.tilt * (1 - 0.4 * bloom) + Math.sin(t * 0.7 + f.ph) * 0.025 * live);
    }
    flit.forEach((m, i) => {
      const [x, y, z] = m.userData as number[];
      m.position.set(x + Math.sin(t * 0.7 + i * 2) * 0.45 * live + part * x, y + Math.sin(t * 1.1 + i) * 0.35 * live + part * 4, z);
      m.rotation.set(0, Math.sin(t * 2.2 + i) * 0.45 * live, Math.sin(t * 0.8 + i) * 0.2);
    });

    const ps = s - 0.25;
    petals.visible = ps > 0;
    if (ps > 0) {
      const k = (1 - Math.exp(-1.4 * ps)) / 1.4;
      pv.forEach((b, i) => {
        p.set(b.v.x * k + Math.sin(ps * 2 + b.ph) * 0.4, 7 + b.v.y * k - 2.2 * (ps - k), 1.5 + b.v.z * k);
        e.set(ps * 3 + b.ph, ps * 2 + b.ph, 0);
        petals.setMatrixAt(i, m4.compose(p, q.setFromEuler(e), sc.set(b.s, b.s * 1.35, 1)));
      });
      petals.instanceMatrix.needsUpdate = true;
    }

    const dive = easeInOut(phase(s, 1.25, 1.3));
    const lift = easeOut(phase(s, 0.7, 0.8));
    card.position.set(lerp(home.x, 0, lift), home.y + lift * 1.2 + (1 - lift) * bunch.position.y, home.z + lift * 2.6);
    card.rotation.set(lerp(-0.12, 0, lift), 0, lerp(-0.07, 0, lift));
    camera.position.set(Math.sin(t * 0.25) * 0.9 * live * (1 - dive), lerp(4.6, card.position.y, dive), lerp(dist, card.position.z + near, dive));
    camera.lookAt(0, lerp(4.1, card.position.y, dive), lerp(0, card.position.z, dive));
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
