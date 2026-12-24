import * as THREE from "three";
import { Print, bokehCanvas, easeIn, easeInOut, fitDistance, flowerPlane, heartShape, lerp, mix, phase, rgbCss, rng, type Ctx, type Handle } from "./kit";

/**
 * Trái tim nhung phồng (một khối liền, không bao giờ tách đôi), tên cô dâu chú rể ép nhũ vàng trên mặt.
 * Tim đập "thình-thịch", cánh hồng rơi chậm quanh tim.
 * Chạm: tim xoay trọn một vòng, tiến về phía khách và phủ kín màn hình; cánh hoa tung ra.
 */

const SIZE = 10;
const THICK = 1.7; // nửa bề dày ở giữa tim

/**
 * Tim phồng như gối nhung: một mặt cong liền từ tâm ra mép (mặt trước và sau gặp nhau ở mép, tiếp tuyến đứng),
 * không có mặt vát hay đường nối nào. Lưới dựng theo vòng đồng tâm co từ đường viền về một điểm giữa tim.
 */
function puffyHeart() {
  const N = 240; // điểm trên viền
  const K = 36; // số vòng từ tâm ra viền
  const c = new THREE.Vector2(0, 0.25);
  const rim = heartShape(SIZE).getSpacedPoints(N).slice(0, N);
  if (THREE.ShapeUtils.isClockWise(rim)) rim.reverse();
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const PLAIN = [-5.5, -5]; // góc canvas = màu nền trơn
  // Độ phồng theo khoảng cách tới mép (không theo tia từ tâm): mép bo tròn, giữa phẳng êm, không có gờ hay đường hằn
  const D0 = 2.4;
  const edgeDist = (x: number, y: number) => {
    let best = Infinity;
    for (let i = 0; i < N; i++) {
      const a = rim[i];
      const b = rim[(i + 1) % N];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby)));
      const dx = x - (a.x + abx * t);
      const dy = y - (a.y + aby * t);
      best = Math.min(best, dx * dx + dy * dy);
    }
    return Math.sqrt(best);
  };
  const height = (x: number, y: number) => {
    const q = 1 - Math.min(1, edgeDist(x, y) / D0);
    return THICK * Math.sqrt(Math.max(0, 1 - q * q));
  };

  // Đỉnh: tâm trước (0), các vòng trước k=1..K-1, vòng viền K, các vòng sau, tâm sau
  const add = (x: number, y: number, z: number, front: boolean) => {
    pos.push(x, y, z);
    if (front) uv.push(x, y);
    else uv.push(PLAIN[0], PLAIN[1]);
    return pos.length / 3 - 1;
  };
  // Vòng k: co đường viền về tâm theo tỉ lệ r (dày hơn ở gần mép, nơi mặt cong nhiều)
  const zs: number[][] = [];
  const ringAt = (k: number, side: 1 | -1, front: boolean) => {
    const r = 1 - Math.pow(1 - k / K, 1.6);
    if (!zs[k]) zs[k] = rim.map((b) => (k === K ? 0 : height(c.x + (b.x - c.x) * r, c.y + (b.y - c.y) * r)));
    return rim.map((b, i) => add(c.x + (b.x - c.x) * r, c.y + (b.y - c.y) * r, side * zs[k][i], front));
  };

  const frontCenter = add(c.x, c.y, THICK, true);
  const rings: number[][] = [];
  for (let k = 1; k <= K; k++) rings.push(ringAt(k, 1, true));
  for (let k = K - 1; k >= 1; k--) rings.push(ringAt(k, -1, false));
  const backCenter = add(c.x, c.y, -THICK, false);

  const fan = (center: number, ring: number[], flip: boolean) => {
    for (let i = 0; i < N; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % N];
      if (flip) idx.push(center, b, a);
      else idx.push(center, a, b);
    }
  };
  // Viền ngược chiều kim đồng hồ → mặt trước hướng +z
  fan(frontCenter, rings[0], false);
  for (let j = 0; j < rings.length - 1; j++) {
    const r0 = rings[j];
    const r1 = rings[j + 1];
    for (let i = 0; i < N; i++) {
      const a = r0[i];
      const b = r0[(i + 1) % N];
      const d = r1[i];
      const e = r1[(i + 1) % N];
      idx.push(a, d, b, b, d, e);
    }
  }
  fan(backCenter, rings[rings.length - 1], true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Hai nhịp đập rồi nghỉ, chu kỳ 1.5s */
function beat(t: number) {
  const x = t % 1.5;
  const pulse = (c: number, w: number) => Math.exp(-((x - c) * (x - c)) / (2 * w * w));
  return pulse(0.12, 0.055) + 0.6 * pulse(0.36, 0.06);
}

function petalTexture(base: THREE.Color) {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  // Dáng cánh hồng: tròn đầu, thon gốc, mép hơi gợn
  g.beginPath();
  g.moveTo(S / 2, S * 0.97);
  g.bezierCurveTo(S * 0.05, S * 0.7, S * 0.02, S * 0.18, S * 0.3, S * 0.06);
  g.quadraticCurveTo(S * 0.5, S * 0.14, S * 0.7, S * 0.06);
  g.bezierCurveTo(S * 0.98, S * 0.18, S * 0.95, S * 0.7, S / 2, S * 0.97);
  g.closePath();
  const grad = g.createLinearGradient(0, S, 0, 0);
  grad.addColorStop(0, rgbCss(mix(base, "#fff4d6", 0.55)));
  grad.addColorStop(0.35, rgbCss(base));
  grad.addColorStop(1, rgbCss(mix(base, "#000000", 0.12)));
  g.fillStyle = grad;
  g.fill();
  // Gân cánh mờ
  g.globalCompositeOperation = "source-atop";
  g.strokeStyle = "rgba(255,255,255,0.08)";
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(S / 2, S * 0.95);
    g.quadraticCurveTo(S / 2 + i * S * 0.07, S * 0.5, S / 2 + i * S * 0.12, S * 0.1);
    g.lineWidth = 2;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function heartScene(ctx: Ctx): Handle {
  const { scene, camera, renderer, palette, data } = ctx;

  /* ---- Ánh sáng: chính xiên trái, viền sáng phía sau để nhung lóe mép ---- */
  const key = new THREE.DirectionalLight(0xfff2e4, 2.4);
  key.position.set(-6, 8, 10);
  const rim = new THREE.DirectionalLight(rgbCss(mix(palette.accent, "#ffffff", 0.6)), 2.2);
  rim.position.set(5, 4, -8);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(6, -3, 8);
  scene.add(key, rim, fill, new THREE.HemisphereLight(0xffffff, 0x302020, 0.4));
  scene.environmentIntensity = 0.45;

  /* ---- Mặt in: nền màu tim + chữ ép nhũ ---- */
  // Khung canvas phủ x∈[-5.5,5.5], y∈[-5,5] (đơn vị của hình tim)
  const PXU = 110;
  const fx = (x: number) => (x + 5.5) * PXU;
  const fy = (y: number) => (5 - y) * PXU;
  const face = new Print(11 * PXU, 10 * PXU, rgbCss(palette.accent), undefined, 1, 0.78);
  // Mực in đậm cùng tông màu tim: nhũ vàng hay mực nhạt trên tim hồng bị chìm, khách không đọc được tên.
  // Nhũ vàng chỉ giữ cho dấu "&" và đường kẻ (trang trí).
  const ink = rgbCss(mix(palette.accent, "#000000", 0.74));
  const inkSoft = rgbCss(mix(palette.accent, "#000000", 0.64));
  if (data.note) {
    // Tim thư tay luôn đậm màu: chữ kem sáng đọc rõ hơn mực cùng tông
    const cream = "#fff4e8";
    face.text("Gửi", fx(0), fy(2), { family: data.headingFamily, size: 74, color: cream });
    face.name(data.groomName, fx(0), fy(0.35), { family: data.nameFamily, size: 230, color: cream, max: 830 });
    face.text(`từ ${data.note.from}`, fx(0), fy(-1.55), { family: data.headingFamily, size: 64, color: cream, max: 470 });
  } else {
  face.text("Save the date", fx(0), fy(2.15), { family: data.headingFamily, size: 32, weight: 700, spacing: 8, upper: true, color: inkSoft });
  face.text(data.groomName, fx(0), fy(1.1), { family: data.nameFamily, size: 108, weight: 600, color: ink, max: 640 });
  face.text("&", fx(0), fy(0.1), { family: data.nameFamily, size: 72, foil: true });
  face.text(data.brideName, fx(0), fy(-0.9), { family: data.nameFamily, size: 108, weight: 600, color: ink, max: 540 });
  face.rule(fx(-0.8), fx(0.8), fy(-1.85), { foil: true, width: 2 });
  face.text(data.dateText, fx(0), fy(-2.35), { family: data.headingFamily, size: 34, weight: 700, spacing: 5, color: inkSoft, max: 330 });
  }
  const { map, mr } = face.textures(renderer);
  for (const t of [map, mr]) {
    t.repeat.set(1 / 11, 1 / 10);
    t.offset.set(0.5, 0.5);
  }

  const velvet = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap: mr,
    metalnessMap: mr,
    roughness: 1,
    metalness: 1,
    sheen: 1,
    sheenRoughness: 0.35,
    sheenColor: mix(palette.accent, "#ffffff", 0.5),
  });

  const heart = new THREE.Mesh(puffyHeart(), velvet);
  const holder = new THREE.Group();
  holder.add(heart);
  scene.add(holder);

  /* ---- Cánh hoa rơi ---- */
  const petalGeo = new THREE.PlaneGeometry(0.9, 1.0, 6, 6);
  {
    const p = petalGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(i, 0.55 * x * x + 0.18 * (y + 0.5) * (y + 0.5));
    }
    petalGeo.computeVertexNormals();
  }
  const petalMat = new THREE.MeshPhysicalMaterial({
    map: petalTexture(mix(palette.accent, "#ffffff", 0.2)),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.6,
    sheen: 0.8,
    sheenColor: new THREE.Color("#ffffff"),
  });
  const N = 34;
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, N);
  scene.add(petals);
  const rand = rng(11);
  const P = Array.from({ length: N }, () => ({
    pos: new THREE.Vector3((rand() - 0.5) * 30, (rand() - 0.5) * 34, -8 + rand() * 12),
    vel: new THREE.Vector3((rand() - 0.5) * 0.4, -0.6 - rand() * 0.7, 0),
    rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
    spin: new THREE.Vector3((rand() - 0.5) * 1.6, (rand() - 0.5) * 1.6, (rand() - 0.5) * 1.6),
    scale: 0.7 + rand() * 0.6,
  }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();

  if (data.note) {
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshBasicMaterial({ map: bokehCanvas(mix(palette.env, palette.accent, 0.3), "rgba(255,206,196,A)", 54, 12), toneMapped: false }),
    );
    bg.position.z = -22;
    scene.add(bg);
  }
  // Thư tay: hình của mẫu trôi quanh trái tim, chạm thì tản ra
  const float = (ctx.art ?? []).flatMap((a, i) =>
    [0, 1].map((k) => {
      const m = flowerPlane(a, i === 0 ? 3 : 2);
      const ang = ((i + k * 2.6) / 5.2) * Math.PI * 2 + 0.5;
      m.userData = { x: Math.cos(ang) * 5.6, y: -0.6 + Math.sin(ang) * 8.4, z: -2 + k * 1.5, ph: i * 1.7 + k };
      scene.add(m);
      return m;
    }),
  );

  /* ---- Camera ---- */
  let dist = 40;
  let halfH = 15;
  const resize = () => {
    dist = fitDistance(camera, SIZE * 1.45, SIZE * 2.35);
    halfH = dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 2;
  };

  let openAt = -1;
  let burst = false;

  const update = (t: number, dt: number) => {
    const s = openAt < 0 ? 0 : t - openAt;
    const live = ctx.reduced ? 0 : 1;

    camera.position.set(0, -1.4, dist);
    camera.lookAt(0, -1.4, 0);

    // Đập & đung đưa nhẹ (dừng khi đã chạm)
    const calm = 1 - phase(s, 0, 0.25);
    const b = beat(t) * live * calm;
    const dip = openAt < 0 ? 0 : Math.sin(phase(s, 0, 0.3) * Math.PI) * -0.06;
    const swayY = Math.sin(t * 0.7) * 0.22 * live * calm;
    const swayX = Math.sin(t * 0.45) * 0.07 * live * calm;

    // Xoay một vòng & tiến về phía khách
    const spin = easeInOut(phase(s, 0.25, 1.1));
    const fly = easeIn(phase(s, 0.55, 1.05));
    holder.rotation.set(swayX, swayY + spin * Math.PI * 2, 0);
    holder.scale.setScalar(1 + 0.05 * b + dip);
    holder.position.set(0, lerp(0, -1.4, fly), lerp(0, dist - 3.2, fly));

    const out = 1 + easeIn(phase(s, 0.1, 1.4)) * 3;
    for (const m of float) {
      const d = m.userData as { x: number; y: number; z: number; ph: number };
      m.position.set(d.x * out + Math.sin(t * 0.6 + d.ph) * 0.25 * live, d.y * out + Math.sin(t * 0.8 + d.ph * 2) * 0.35 * live, d.z);
      m.rotation.set(0, Math.sin(t * 0.7 + d.ph) * 0.35 * live, Math.sin(t * 0.5 + d.ph) * 0.18);
    }

    // Cánh hoa
    if (openAt >= 0 && !burst) {
      burst = true;
      for (const p of P) {
        const dir = p.pos.clone().setZ(p.pos.z + 4).normalize();
        p.vel.addScaledVector(dir, 9 + Math.random() * 6);
        p.spin.multiplyScalar(4);
      }
    }
    for (let i = 0; i < N; i++) {
      const p = P[i];
      if (openAt >= 0) p.vel.multiplyScalar(1 - dt * 0.8);
      p.pos.addScaledVector(p.vel, dt * (ctx.reduced ? 0.3 : 1));
      p.pos.x += Math.sin(t * 0.8 + i) * dt * 0.3;
      if (openAt < 0 && p.pos.y < -halfH) {
        p.pos.y = halfH;
        p.pos.x = (Math.random() - 0.5) * 30;
      }
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      q.setFromEuler(p.rot);
      sc.setScalar(p.scale);
      m4.compose(p.pos, q, sc);
      petals.setMatrixAt(i, m4);
    }
    petals.instanceMatrix.needsUpdate = true;
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
