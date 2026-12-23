import * as THREE from "three";
import { easeOut, phase, rng } from "./kit";

/** Pháo giấy và pháo hoa cho các màn mở thư tay. Hàm trả về nhận `s`: số giây kể từ lúc nổ (âm: chưa nổ). */

/** Pháo giấy: mẩu giấy màu bắn lên từ `from` rồi chao đảo rơi xuống */
export function confetti(scene: THREE.Scene, from: THREE.Vector3, colors: THREE.Color[], n = 170) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0.15 }), n);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const rand = rng(41);
  const bits = Array.from({ length: n }, (_, i) => {
    mesh.setColorAt(i, colors[i % colors.length]);
    const a = rand() * Math.PI * 2;
    const r = 1.5 + rand() * 5.5;
    return { v: new THREE.Vector3(Math.cos(a) * r, 7 + rand() * 9, Math.sin(a) * r * 0.8), rot: new THREE.Vector3(rand() * 6, rand() * 6, rand() * 6), spin: 3 + rand() * 7, ph: rand() * 6 };
  });
  scene.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  return (s: number) => {
    mesh.visible = s > 0;
    if (s <= 0) return;
    // Cản gió: vận tốc ngang tắt dần, rơi với tốc độ gần đều
    const k = (1 - Math.exp(-1.6 * s)) / 1.6;
    bits.forEach((b, i) => {
      p.set(from.x + b.v.x * k + Math.sin(s * 3 + b.ph) * 0.25, from.y + b.v.y * k - 2.6 * (s - k), from.z + b.v.z * k);
      e.set(b.rot.x + s * b.spin, b.rot.y + s * b.spin * 0.7, b.rot.z);
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** Pháo hoa: năm quả nở lần lượt trên trời xa */
export function fireworks(scene: THREE.Scene, glow: THREE.Texture, colors: THREE.Color[]) {
  const rand = rng(77);
  const N = 150;
  const shells = [
    [-13, 30, 0.35],
    [12, 36, 0.7],
    [-3, 44, 1.05],
    [16, 24, 1.35],
    [-17, 42, 1.6],
  ].map(([x, y, at], i) => {
    const dir = Array.from({ length: N }, () => new THREE.Vector3().setFromSphericalCoords(8 + rand() * 4, Math.acos(2 * rand() - 1), rand() * Math.PI * 2));
    const pos = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: glow, size: 1.3, color: colors[i % colors.length].clone().lerp(new THREE.Color("#ffffff"), 0.25), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
    const pts = new THREE.Points(geo, mat);
    pts.position.set(x, y, -46);
    pts.frustumCulled = false;
    pts.visible = false;
    scene.add(pts);
    return { dir, pos, geo, mat, pts, at };
  });
  return (s: number) => {
    for (const f of shells) {
      const k = phase(s, f.at, 1.7);
      f.pts.visible = k > 0 && k < 1;
      if (!f.pts.visible) continue;
      const r = easeOut(k);
      f.dir.forEach((d, i) => {
        f.pos[i * 3] = d.x * r;
        f.pos[i * 3 + 1] = d.y * r - k * k * 3;
        f.pos[i * 3 + 2] = d.z * r;
      });
      f.geo.attributes.position.needsUpdate = true;
      f.mat.opacity = 1 - k * k;
    }
  };
}
