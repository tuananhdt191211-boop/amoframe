import * as THREE from "three";
import {
  Print,
  bokehCanvas,
  easeIn,
  easeInOut,
  fitDistance,
  flowerPlane,
  flowerTextures,
  glowSprite,
  invitationCard,
  lerp,
  mix,
  noteCard,
  phase,
  rgbCss,
  rng,
  studio,
  type Ctx,
  type Handle,
} from "./kit";

/**
 * Quả cầu tuyết thủy tinh trên đế đồng: bên trong là tấm thiệp nhỏ in tên giữa những bông hoa thật,
 * tuyết lắng chậm. Kính khúc xạ thật (transmission), đế đồng khắc biển tên. Hậu cảnh là đèn nhòe ấm.
 * Chạm: quả cầu lắc mạnh, tuyết cuộn tung khắp lòng cầu, camera bay vào bên trong tới tấm thiệp.
 */

const GR = 3; // bán kính cầu
const BASE_H = 1.7;
const CY = BASE_H + 1.75; // tâm cầu

export async function snowglobeScene(ctx: Ctx): Promise<Handle> {
  const { scene, camera, renderer, palette, data } = ctx;

  studio(ctx, { key: [-9, 18, 14], intensity: 2.4 });
  const rimL = new THREE.DirectionalLight(0xffe8d0, 1.2);
  rimL.position.set(7, 8, -8);
  scene.add(rimL);

  // Hậu cảnh đèn nhòe (vật thể đục: kính khúc xạ nhìn xuyên thấy nó)
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 70),
    new THREE.MeshBasicMaterial({ map: bokehCanvas(mix(palette.env, "#000000", 0.15), "rgba(255,214,160,A)", 70, 5), toneMapped: false, fog: false }),
  );
  bg.position.set(0, 20, -40);
  scene.add(bg);

  // Thư tay: mặt bàn chìm dần vào hậu cảnh, trước đế dựng tấm thiệp đề tên
  if (data.note) {
    bg.scale.set(84 / 120, 84 / 70, 1);
    const map = bg.material.map!;
    const c = map.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    const far = rgbCss(mix(palette.env, "#000000", 0.28));
    const fade = g.createLinearGradient(0, c.height * 0.42, 0, c.height * 0.72);
    fade.addColorStop(0, far.replace("rgb(", "rgba(").replace(")", ",0)"));
    fade.addColorStop(1, far);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = fade;
    g.fillRect(0, 0, c.width, c.height);
    map.needsUpdate = true;
    scene.fog = new THREE.Fog(mix(palette.env, "#000000", 0.28), 24, 52);
    const tag = noteCard(ctx, 3.7, 2.35, { px: 200 });
    tag.rotation.x = -0.3;
    tag.position.set(0, 1.12, 4.3);
    scene.add(tag);
  }

  const globe = new THREE.Group();
  scene.add(globe);

  /* ---- Đế đồng tiện tròn ---- */
  const brass = new THREE.MeshPhysicalMaterial({ color: "#c79a52", metalness: 1, roughness: 0.32, clearcoat: 0.3 });
  const profile = [
    [0, 0],
    [3.25, 0],
    [3.3, 0.08],
    [3.25, 0.22],
    [3.0, 0.32],
    [2.95, 0.42],
    [2.95, 1.3],
    [2.8, 1.42],
    [2.62, 1.52],
    [2.55, BASE_H],
    [0, BASE_H],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const base = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), brass);
  base.castShadow = base.receiveShadow = true;
  globe.add(base);

  // Biển tên uốn theo thân đế
  const pp = new Print(1100, 300, "#d8b06a", undefined, 1, 0.3);
  {
    const g = pp.g;
    const grad = g.createLinearGradient(0, 0, 0, pp.H);
    grad.addColorStop(0, "#e9c987");
    grad.addColorStop(0.5, "#c9984e");
    grad.addColorStop(1, "#a97a36");
    g.fillStyle = grad;
    g.fillRect(0, 0, pp.W, pp.H);
    pp.gm.fillStyle = "rgb(0,70,255)";
    pp.gm.fillRect(0, 0, pp.W, pp.H);
    const ink = "#3a2410";
    pp.text(data.note ? `Gửi ${data.groomName}` : `${data.groomName} & ${data.brideName}`, pp.W / 2, pp.H * 0.42, { family: data.nameFamily, size: 120, color: ink, max: pp.W * 0.9 });
    pp.text(data.note ? `từ ${data.note.from}` : data.dateText, pp.W / 2, pp.H * 0.8, { family: data.headingFamily, size: data.note ? 64 : 42, weight: 700, spacing: data.note ? 0 : 8, color: ink, max: pp.W * 0.7 });
  }
  const plaqueMat = pp.material(renderer, 2.2);
  plaqueMat.metalness = 1;
  const plaque = new THREE.Mesh(new THREE.CylinderGeometry(2.965, 2.965, 0.75, 64, 1, true, -0.85, 1.7), plaqueMat);
  plaque.position.y = 0.86;
  globe.add(plaque);

  /* ---- Bên trong: nền tuyết, thiệp nhỏ, hoa thật ---- */
  const snowMat = new THREE.MeshStandardMaterial({ color: "#fbfbff", roughness: 0.9 });
  const groundGeo = new THREE.CircleGeometry(2.5, 64);
  {
    const p = groundGeo.attributes.position;
    const rand = rng(8);
    const bumps = Array.from({ length: 7 }, () => [(rand() - 0.5) * 3, (rand() - 0.5) * 3, 0.1 + rand() * 0.15]);
    for (let i = 0; i < p.count; i++) {
      let h = 0;
      for (const [bx, by, a] of bumps) h += a * Math.exp(-((p.getX(i) - bx) ** 2 + (p.getY(i) - by) ** 2) / 0.8);
      p.setZ(i, h);
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(groundGeo, snowMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = BASE_H + 0.01;
  ground.receiveShadow = true;
  globe.add(ground);

  if (data.note) {
    // Thư tay: hình chính của mẫu đứng giữa nền tuyết, các hình nhỏ quanh chân
    (ctx.art ?? []).slice(0, 5).forEach((a, i) => {
      const [x, z, size, r] = [[0, -0.2, 2.9, 0], [1.45, 0.75, 1.25, -0.12], [-1.4, 0.8, 1.05, 0.12], [-1.75, -0.7, 1.1, 0.1], [1.75, -0.8, 1.1, -0.1]][i];
      const m = flowerPlane(a, size);
      const tall = a.aspect >= 1 ? size / a.aspect : size;
      m.position.set(x, BASE_H + 0.08 + tall / 2, z);
      m.rotation.z = r;
      globe.add(m);
    });
  } else {
  const card = invitationCard(ctx, 2.7, 1.9, { px: 260, label: "Save the date" });
  card.position.set(0, BASE_H + 1.05, 0.1);
  card.rotation.x = -0.08;
  globe.add(card);
  // Chân đế nhỏ dựng thiệp
  const easel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.5), brass);
  easel.position.set(0, BASE_H + 0.12, 0.1);
  globe.add(easel);

  const flowers = await flowerTextures(ctx, 4);
  flowers.forEach((f, i) => {
    const m = flowerPlane(f, 1.0 + (i % 2) * 0.25);
    const side = i % 2 ? 1 : -1;
    m.position.set(side * (1.35 + (i >> 1) * 0.5), BASE_H + 0.45 + (i >> 1) * 0.1, 0.5 - (i >> 1) * 0.9);
    m.rotation.set(-0.15, side * -0.35, side * 0.15);
    globe.add(m);
  });

  }

  /* ---- Kính ---- */
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(GR, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      metalness: 0,
      roughness: 0.02,
      transmission: 1,
      thickness: 0.35,
      ior: 1.33,
      specularIntensity: 1,
      envMapIntensity: 1.4,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    }),
  );
  glass.position.y = CY;
  globe.add(glass);

  /* ---- Tuyết ---- */
  const N = 520;
  const pos = new Float32Array(N * 3);
  const vel = Array.from({ length: N }, () => new THREE.Vector3());
  const rand = rng(17);
  const inside = (i: number) => {
    const p = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1] - CY, pos[i * 3 + 2]);
    return p.length() < GR - 0.15 && pos[i * 3 + 1] > BASE_H + 0.1;
  };
  for (let i = 0; i < N; i++) {
    do {
      pos[i * 3] = (rand() - 0.5) * 2 * GR;
      pos[i * 3 + 1] = CY + (rand() - 0.5) * 2 * GR;
      pos[i * 3 + 2] = (rand() - 0.5) * 2 * GR;
    } while (!inside(i));
    vel[i].set(0, -0.15 - rand() * 0.2, 0);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ map: glowSprite(), size: 0.11, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.95 }),
  );
  snow.frustumCulled = false;
  globe.add(snow);

  /* ---- Camera ---- */
  const camDir = new THREE.Vector3(0, 0.32, 1).normalize();
  let dist = 30;
  const resize = () => {
    camera.near = 0.2;
    camera.updateProjectionMatrix();
    dist = fitDistance(camera, GR * 2 * 1.45, (CY + GR) * 2.1);
  };

  let openAt = -1;
  let stirred = false;
  const v = new THREE.Vector3();
  const look = new THREE.Vector3();
  const update = (t: number, dt: number) => {
    const s = openAt < 0 ? 0 : t - openAt;
    const live = ctx.reduced ? 0.3 : 1;

    // Lắc
    const shakeK = openAt < 0 ? 0 : Math.max(0, 1 - s / 0.9);
    globe.rotation.z = Math.sin(s * 22) * 0.07 * shakeK;
    globe.position.x = Math.sin(s * 22 + 1) * 0.12 * shakeK;
    globe.rotation.y = Math.sin(t * 0.3) * 0.08 * (ctx.reduced ? 0 : 1);

    if (openAt >= 0 && !stirred) {
      stirred = true;
      for (let i = 0; i < N; i++) {
        const a = Math.atan2(pos[i * 3 + 2], pos[i * 3]);
        vel[i].set(-Math.sin(a) * (2 + Math.random() * 2), 2.5 + Math.random() * 3.5, Math.cos(a) * (2 + Math.random() * 2));
      }
    }

    // Tuyết: xoáy rồi lắng (cản nước), dội lại ở thành cầu
    for (let i = 0; i < N; i++) {
      const vv = vel[i];
      vv.multiplyScalar(1 - dt * 1.2);
      vv.y += (-0.22 - vv.y) * dt * 0.8;
      vv.x += Math.sin(t * 0.7 + i) * dt * 0.05;
      pos[i * 3] += vv.x * dt * live;
      pos[i * 3 + 1] += vv.y * dt * live;
      pos[i * 3 + 2] += vv.z * dt * live;
      v.set(pos[i * 3], pos[i * 3 + 1] - CY, pos[i * 3 + 2]);
      if (v.length() > GR - 0.15) {
        v.setLength(GR - 0.16);
        pos[i * 3] = v.x;
        pos[i * 3 + 1] = v.y + CY;
        pos[i * 3 + 2] = v.z;
        vv.multiplyScalar(-0.3);
      }
      if (pos[i * 3 + 1] < BASE_H + 0.15) {
        // lắng xuống đáy thì rơi lại từ đỉnh (khi chưa lắc)
        if (openAt < 0) {
          const r = Math.sqrt(Math.random()) * (GR - 0.6);
          const a = Math.random() * Math.PI * 2;
          pos[i * 3] = Math.cos(a) * r;
          pos[i * 3 + 2] = Math.sin(a) * r;
          pos[i * 3 + 1] = CY + Math.sqrt(Math.max(0, (GR - 0.2) ** 2 - r * r)) - 0.1;
        } else pos[i * 3 + 1] = BASE_H + 0.15;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;

    // Camera bay vào trong cầu
    const dive = easeInOut(phase(s, 0.9, 1.6));
    const from = camDir.clone().multiplyScalar(dist).add(new THREE.Vector3(Math.sin(t * 0.25) * 0.6 * (ctx.reduced ? 0 : 1), CY * 0.7, 0));
    const to = data.note ? new THREE.Vector3(0, CY + 0.3, 11) : new THREE.Vector3(0, BASE_H + 1.15, 2.0);
    camera.position.set(lerp(from.x, to.x, dive), lerp(from.y, to.y, dive), lerp(from.z, to.z, easeIn(phase(s, 0.9, 1.6)) * 0.3 + dive * 0.7));
    look.set(0, lerp(CY - 0.4, BASE_H + 1.05, dive), 0);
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
