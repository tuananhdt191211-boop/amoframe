import * as THREE from "three";
import { easeIn, easeInOut, fitDistance, flowerPlane, glowSprite, lerp, luminance, mix, notePaper, phase, rgbCss, rng, stamp, type Ctx, type Handle } from "./kit";

/**
 * Trên tầng mây: hình chính của mẫu bay giữa trời, kéo theo dải băng lụa đề tên người nhận.
 * Mẫu màu tối thì là trời đêm có sao, mẫu màu sáng thì là trời sớm mai. Chạm: bay vút lên, camera lao xuyên qua mây.
 */

function cloudTexture(seed: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 288;
  const g = c.getContext("2d")!;
  const rand = rng(seed);
  for (let i = 0; i < 46; i++) {
    const k = rand();
    const x = 90 + k * 332;
    const r = 26 + Math.sin(k * Math.PI) * 58 * (0.6 + rand() * 0.6);
    const y = 205 - rand() * Math.sin(k * Math.PI) * 105;
    const grad = g.createRadialGradient(x, y - r * 0.25, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.55, "rgba(250,248,252,0.26)");
    grad.addColorStop(1, "rgba(240,238,248,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function flightScene(ctx: Ctx): Handle {
  const { scene, camera, renderer, palette, data, art = [] } = ctx;
  const night = luminance(palette.env) < 0.25;
  scene.add(new THREE.HemisphereLight(0xffffff, rgbCss(palette.env), night ? 1.5 : 2));
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.6);
  sun.position.set(-6, 10, 12);
  scene.add(sun);
  scene.environmentIntensity = night ? 0.4 : 0.6;

  /* ---- Trời ---- */
  const sky = document.createElement("canvas");
  sky.width = 8;
  sky.height = 512;
  {
    const g = sky.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, rgbCss(night ? mix(palette.env, "#000000", 0.45) : mix(palette.env, palette.accent, 0.12)));
    grad.addColorStop(0.55, rgbCss(night ? mix(palette.env, palette.accent, 0.22) : mix(palette.env, "#ffffff", 0.35)));
    grad.addColorStop(1, rgbCss(night ? mix(palette.env, "#ffb98a", 0.4) : mix(palette.env, "#fff1e2", 0.82)));
    g.fillStyle = grad;
    g.fillRect(0, 0, 8, 512);
  }
  const skyTex = new THREE.CanvasTexture(sky);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(260, 150), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  dome.position.z = -60;
  scene.add(dome);

  const rand = rng(14);
  const glow = glowSprite();
  if (night) {
    const pos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) pos.set([(rand() - 0.5) * 120, -20 + rand() * 90, -55], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glow, size: 0.8, color: "#fff6dc", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  /* ---- Mây nhiều lớp, trôi ngang ---- */
  const tints = [cloudTexture(2), cloudTexture(5), cloudTexture(11)];
  const puff = night ? mix(palette.env, "#ffffff", 0.55) : new THREE.Color("#ffffff");
  const cloud = (i: number, x: number, y: number, z: number, w: number, o: number) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tints[i % 3], color: puff, transparent: true, depthWrite: false, opacity: o }));
    sp.scale.set(w, w * 0.5625, 1);
    sp.position.set(x, y, z);
    sp.renderOrder = z > 2 ? 5 : 0;
    scene.add(sp);
    return sp;
  };
  const drift = [
    ...Array.from({ length: 9 }, (_, i) => cloud(i, (rand() - 0.5) * 60, 14 - i * 4.4, -30, 20 + rand() * 12, 0.7)),
    ...Array.from({ length: 6 }, (_, i) => cloud(i + 1, (rand() - 0.5) * 34, i < 2 ? 9 + i * 3 : -5 - i * 1.6, -10, 13 + rand() * 7, 0.85)),
    ...Array.from({ length: 5 }, (_, i) => cloud(i + 2, (i - 2) * 5.5, -9.6 - rand() * 2, 3, 13 + rand() * 4, 0.95)),
  ].map((sp) => ({ sp, v: 0.25 + (sp.position.z + 32) * 0.022 }));
  // Mây ập tới khi camera lao đi
  const rush = Array.from({ length: 9 }, (_, i) => cloud(i, Math.cos(i * 2.4) * 4, Math.sin(i * 2.4) * 6, 8, 20, 0));

  /* ---- Nhân vật chính + dải băng ---- */
  const hero = new THREE.Group();
  scene.add(hero);
  const body = art[0] && flowerPlane(art[0], 5.2);
  if (body) {
    (body.material as THREE.MeshStandardMaterial).roughness = 0.5;
    body.position.set(0, 3.1, 0);
    hero.add(body);
  }
  const BW = 7.6;
  const BH = 2.7;
  const { p: pr, ink, accent } = notePaper(ctx, 1520, 540);
  {
    pr.rule(0, pr.W, 26, { color: accent, width: 10 });
    pr.rule(0, pr.W, pr.H - 26, { color: accent, width: 10 });
    stamp(pr, art[2], pr.W * 0.1, pr.H * 0.5, 170, -0.1);
    stamp(pr, art[1], pr.W * 0.9, pr.H * 0.5, 200, 0.1);
    pr.text("Gửi", pr.W / 2, pr.H * 0.2, { family: data.headingFamily, size: 70, color: ink });
    pr.name(data.groomName, pr.W / 2, pr.H * 0.51, { family: data.nameFamily, size: 165, color: accent, max: pr.W * 0.6 });
    pr.text(`từ ${data.note?.from ?? ""}`, pr.W / 2, pr.H * 0.82, { family: data.headingFamily, size: 64, color: ink, max: pr.W * 0.5 });
  }
  const bannerGeo = new THREE.PlaneGeometry(BW, BH, 60, 8);
  const flat = Float32Array.from(bannerGeo.attributes.position.array);
  const mat = pr.material(renderer, 0.3);
  mat.side = THREE.DoubleSide;
  const banner = new THREE.Mesh(bannerGeo, mat);
  banner.position.y = -2.1;
  hero.add(banner);
  const thread = new THREE.LineBasicMaterial({ color: mix(palette.accent, "#ffffff", 0.35) });
  for (const x of [-1, 1])
    hero.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x * 0.9, 1.6, -0.05), new THREE.Vector3(x * 2.9, -0.8, 0)]), thread));

  const mates = art.slice(1, 5).map((a, i) => {
    const m = flowerPlane(a, i ? 1.5 : 2.1);
    m.userData = [[-3.5, 7.2, -2], [3.4, 6.4, -1.5], [-3.3, -6.3, 1], [3.5, -5.8, 0.5]][i];
    scene.add(m);
    return m;
  });

  let dist = 28;
  const resize = () => {
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    dist = fitDistance(camera, 9.6, 18.5);
  };

  let openAt = -1;
  const update = (t: number, dt: number) => {
    const s = openAt < 0 ? -1 : t - openAt;
    const live = ctx.reduced ? 0 : 1;
    const go = easeIn(phase(s, 0.15, 1.5));

    for (const d of drift) {
      d.sp.position.x -= d.v * dt * live * (1 + go * 9);
      if (d.sp.position.x < -38) d.sp.position.x = 38;
    }
    const wind = 1 + go * 2;
    const p = bannerGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = flat[i * 3];
      p.setZ(i, (Math.sin(x * 1.1 - t * 2.4 * wind) * 0.24 + Math.sin(x * 2.3 - t * 3.1) * 0.06) * live);
      p.setY(i, flat[i * 3 + 1] + Math.sin(x * 0.7 - t * 1.6) * 0.12 * live);
    }
    p.needsUpdate = true;
    bannerGeo.computeVertexNormals();

    // Lấy đà lùi xuống rồi vút lên
    const dip = Math.sin(phase(s, 0, 0.45) * Math.PI) * -0.7;
    hero.position.set(Math.sin(t * 0.5) * 0.25 * live + go * 3, Math.sin(t * 0.9) * 0.3 * live + dip + go * 24, go * 3);
    hero.rotation.z = Math.sin(t * 0.7) * 0.04 * live - go * 0.35;
    if (body) body.rotation.y = Math.sin(t * 0.6) * 0.2 * live;
    mates.forEach((m, i) => {
      const [x, y, z] = m.userData as number[];
      m.position.set(x + Math.sin(t * 0.6 + i * 2) * 0.3 * live, y + Math.sin(t * 0.9 + i * 1.4) * 0.35 * live + go * (12 + i * 3), z);
      m.rotation.z = Math.sin(t * 0.7 + i) * 0.14 * live;
    });

    const dive = easeInOut(phase(s, 0.7, 1.7));
    rush.forEach((c, i) => {
      const k = phase(s, 0.75 + i * 0.12, 0.8);
      c.position.z = lerp(dist * 0.35, dist * 0.93, easeIn(k));
      c.position.y = Math.sin(i * 2.4) * lerp(6, 1.2, k) + dive * 2.6;
      c.position.x = Math.cos(i * 2.4) * lerp(4, 0.8, k);
      c.material.opacity = Math.min(1, k * 2.4);
    });
    camera.position.set(Math.sin(t * 0.22) * 0.5 * live, dive * 2.6, dist);
    camera.lookAt(0, dive * 5, 0);
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
