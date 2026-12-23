import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Print, easeInOut, easeOut, fitDistance, flowerPlane, lerp, mix, noteCard, phase, rgbCss, rng, studio, type Ctx, type Handle } from "./kit";

/**
 * Máy hát đĩa than trên bàn: đĩa nhựa đen có rãnh thật (ánh sáng chạy vòng theo rãnh nhờ phản xạ dị hướng),
 * nhãn giữa đĩa in tên cô dâu chú rể. Chạm (nhạc của thiệp cũng bắt đầu ngay lúc này):
 * cần đĩa nhấc lên, xoay vào và hạ kim xuống rãnh ngoài, đĩa quay 33⅓ vòng/phút, camera hạ thấp lướt theo mặt đĩa.
 */

const PW = 13; // đế máy
const PD = 10.6;
const PH = 0.9;
const RR = 4.5; // bán kính đĩa
const LABEL = 1.55;
const REC = new THREE.Vector3(-1.2, 0, 0.3); // tâm đĩa trên mặt đế
const PIVOT = new THREE.Vector3(4.6, 0, -3.7); // trục cần đĩa
const ARM = 7.4;
const RPM = (33.333 / 60) * Math.PI * 2;

/** Mặt đĩa: rãnh đồng tâm (màu + độ nhám) và bản đồ dị hướng theo phương tiếp tuyến */
function grooveMaps() {
  const S = 1024;
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    return c;
  };
  const col = mk();
  const g = col.getContext("2d")!;
  g.fillStyle = "#0b0b0d";
  g.fillRect(0, 0, S, S);
  const rough = mk();
  const gr = rough.getContext("2d")!;
  gr.fillStyle = "rgb(0,95,0)";
  gr.fillRect(0, 0, S, S);

  const c = S / 2;
  const rIn = (LABEL / RR) * c + 6;
  const rOut = c - 4;
  // Khoảng trơn giữa các bài hát và rãnh dẫn ngoài cùng: bóng hơn
  const gaps = [0.52, 0.66, 0.79, 0.9].map((k) => rIn + (rOut - rIn) * k);
  const rand = rng(31);
  for (let r = rIn; r < rOut; r += 1.5) {
    const gap = gaps.some((x) => Math.abs(r - x) < 3) || r > rOut - 10;
    const v = gap ? 9 : 14 + Math.round(rand() * 10);
    g.strokeStyle = `rgb(${v},${v},${v + 1})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
    gr.strokeStyle = gap ? "rgb(0,40,0)" : `rgb(0,${80 + Math.round(rand() * 30)},0)`;
    gr.lineWidth = 1.5;
    gr.beginPath();
    gr.arc(c, c, r, 0, Math.PI * 2);
    gr.stroke();
  }

  // Hướng rãnh (tiếp tuyến) ở kênh R/G, độ mạnh ở kênh B
  const aniso = mk();
  const ga = aniso.getContext("2d")!;
  const img = ga.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - c + 0.5;
      const dy = c - y - 0.5;
      const r = Math.hypot(dx, dy) || 1;
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(((-dy / r) * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round(((dx / r) * 0.5 + 0.5) * 255);
      img.data[i + 2] = r > rIn && r < rOut ? 255 : 0;
      img.data[i + 3] = 255;
    }
  }
  ga.putImageData(img, 0, 0);

  const tx = (cv: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tx(col, true), rough: tx(rough, false), aniso: tx(aniso, false), bump: tx(rough, false) };
}

export function vinylScene(ctx: Ctx): Handle {
  const { scene, camera, renderer, palette, data, tex } = ctx;

  studio(ctx, { key: [-9, 24, 12], intensity: 2.8, fog: [45, 120] });
  // Đèn ngược phía sau: tạo vệt sáng chạy vòng trên mặt đĩa
  const back = new THREE.DirectionalLight(0xfff4e8, 1.4);
  back.position.set(6, 9, -12);
  scene.add(back);

  const deck = new THREE.Group();
  scene.add(deck);

  /* ---- Đế máy sơn bóng ---- */
  const lacquer = new THREE.MeshPhysicalMaterial({
    color: mix(palette.env, "#000000", 0.25),
    roughness: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(PW, PH, PD, 5, 0.3), lacquer);
  plinth.position.y = PH / 2;
  plinth.castShadow = plinth.receiveShadow = true;
  deck.add(plinth);
  // Chân máy
  const metal = new THREE.MeshStandardMaterial({ color: "#c9c9cc", metalness: 1, roughness: 0.28 });
  for (const [x, z] of [
    [-PW / 2 + 1, -PD / 2 + 1],
    [PW / 2 - 1, -PD / 2 + 1],
    [-PW / 2 + 1, PD / 2 - 1],
    [PW / 2 - 1, PD / 2 - 1],
  ]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.3, 32), metal);
    foot.position.set(x, -0.1, z);
    deck.add(foot);
  }
  deck.position.y = 0.25;

  /* ---- Mâm nhôm + đĩa ---- */
  const top = PH;
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(RR + 0.15, RR + 0.15, 0.36, 128), metal);
  platter.position.set(REC.x, top + 0.18, REC.z);
  platter.castShadow = platter.receiveShadow = true;
  deck.add(platter);

  const spin = new THREE.Group();
  spin.position.set(REC.x, top + 0.38, REC.z);
  deck.add(spin);

  const gm = grooveMaps();
  const vinylTop = new THREE.MeshPhysicalMaterial({
    map: gm.map,
    roughnessMap: gm.rough,
    roughness: 1,
    metalness: 0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
    anisotropy: 0.85,
    anisotropyMap: gm.aniso,
    specularIntensity: 1,
  });
  const vinylEdge = new THREE.MeshPhysicalMaterial({ color: "#0c0c0e", roughness: 0.3, clearcoat: 0.6 });
  const record = new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, 0.06, 160), [vinylEdge, vinylTop, vinylEdge]);
  record.castShadow = record.receiveShadow = true;
  spin.add(record);

  // Nhãn giữa đĩa in tên
  const lp = new Print(900, 900, rgbCss(palette.accent), tex.paperImg, 0.5, 0.8);
  {
    const g = lp.g;
    const c = lp.W / 2;
    const ink = rgbCss(mix(palette.accent, "#ffffff", 0.88));
    // Vòng chỉ trang trí
    lp.gm.save();
    for (const r of [c * 0.94, c * 0.86]) {
      g.strokeStyle = "#e7c886";
      g.lineWidth = r > c * 0.9 ? 6 : 2;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
      lp.gm.strokeStyle = "rgb(0,60,255)";
      lp.gm.lineWidth = g.lineWidth;
      lp.gm.beginPath();
      lp.gm.arc(c, c, r, 0, Math.PI * 2);
      lp.gm.stroke();
    }
    lp.gm.restore();
    lp.text("Side A · 33⅓", c, c * 0.42, { family: data.headingFamily, size: 34, weight: 700, spacing: 8, upper: true, color: ink });
    if (data.note) {
      lp.text("Gửi", c, c * 0.68, { family: data.headingFamily, size: 74, weight: 600, color: ink });
      lp.name(data.groomName, c, c * 1.06 + 30, { family: data.nameFamily, size: 190, foil: true, max: c * 1.5 });
      lp.text(`từ ${data.note.from}`, c, c * 1.6, { family: data.headingFamily, size: 64, weight: 600, color: ink, max: c * 1.1 });
    } else {
    lp.text(data.groomName, c, c * 0.72, { family: data.nameFamily, size: 120, foil: true, max: c * 1.25 });
    lp.text("&", c, c * 1.12, { family: data.nameFamily, size: 70, foil: true });
    lp.text(data.brideName, c, c * 1.46, { family: data.nameFamily, size: 120, foil: true, max: c * 1.25 });
    lp.text(data.dateText, c, c * 1.72, { family: data.headingFamily, size: 38, weight: 700, spacing: 6, color: ink, max: c * 1.1 });
    }
  }
  const label = new THREE.Mesh(new THREE.CircleGeometry(LABEL, 96), lp.material(renderer, 0.6));
  label.rotation.x = -Math.PI / 2;
  label.position.y = 0.032;
  spin.add(label);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.55, 20), metal);
  spindle.position.y = 0.2;
  spin.add(spindle);

  /* ---- Cần đĩa ---- */
  const chrome = new THREE.MeshPhysicalMaterial({ color: "#e8e8ea", metalness: 1, roughness: 0.12, clearcoat: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1b1b1d", roughness: 0.5, metalness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 48), chrome);
  base.position.set(PIVOT.x, top + 0.25, PIVOT.z);
  base.castShadow = true;
  deck.add(base);
  // Giá đỡ cần (vị trí nghỉ)
  const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 16), chrome);
  rest.position.set(PIVOT.x + 0.5, top + 0.45, PIVOT.z + ARM - 1.7);
  deck.add(rest);

  const yaw = new THREE.Group();
  yaw.position.set(PIVOT.x, top + 0.95, PIVOT.z);
  deck.add(yaw);
  const pitch = new THREE.Group();
  yaw.add(pitch);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, ARM + 1.4, 24), chrome);
  tube.rotation.x = Math.PI / 2;
  tube.position.z = (ARM - 1.4) / 2 - 0.2;
  tube.castShadow = true;
  const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 40), dark);
  weight.rotation.x = Math.PI / 2;
  weight.position.z = -1.75;
  weight.castShadow = true;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 16), chrome);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 1.0), dark);
  shell.position.set(0, -0.05, ARM);
  shell.castShadow = true;
  const cart = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.5), chrome);
  cart.position.set(0, -0.22, ARM + 0.05);
  const fingerLift = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), chrome);
  fingerLift.rotation.z = Math.PI / 2;
  fingerLift.position.set(0.5, 0, ARM + 0.2);
  pitch.add(tube, weight, hub, shell, cart, fingerLift);

  // Góc xoay để kim rơi đúng rãnh ngoài cùng của đĩa
  const needleAt = (a: number) =>
    Math.hypot(PIVOT.x + Math.sin(a) * ARM - REC.x, PIVOT.z + Math.cos(a) * ARM - REC.z);
  let playYaw = 0;
  for (let a = 0; a > -1.2; a -= 0.002)
    if (needleAt(a) < RR - 0.35) {
      playYaw = a;
      break;
    }
  const restYaw = 0.04;
  // Kim ở vị trí nghỉ cao hơn mặt đĩa một chút: hạ cần một góc nhỏ để kim chạm rãnh
  const DROP = Math.atan2(top + 0.95 - 0.37 - (top + 0.41), ARM);

  // Thư tay: hình của mẫu bày quanh máy hát
  (ctx.art ?? []).slice(0, 5).forEach((a, i) => {
    const [x, z, size, r] = [[-3.3, -10.6, 5, 0.12], [3.2, -10, 3.8, -0.15], [-5.2, 8, 2.3, 0.2], [5.3, 7.9, 2.3, -0.2], [5, 12, 2, 0.1]][i];
    const m = flowerPlane(a, size);
    m.rotation.set(-Math.PI / 2 + 0.06, 0, r);
    m.position.set(x, 0.12 + i * 0.02, z);
    m.receiveShadow = true;
    scene.add(m);
  });
  if (data.note) {
    const card = noteCard(ctx, 7.4, 4.7, { px: 130 });
    card.rotation.set(-Math.PI / 2, 0, 0.05);
    card.position.set(-0.2, 0.06, 10);
    scene.add(card);
  }

  /* ---- Camera ---- */
  let dist = 40;
  const camFrom = new THREE.Vector3(0, 0.95, 0.72).normalize();
  const resize = () => {
    camera.near = 0.5;
    camera.updateProjectionMatrix();
    dist = fitDistance(camera, PW * 1.12, PD * 2.2);
  };

  let openAt = -1;
  let angle = 0;
  const look = new THREE.Vector3();
  const update = (t: number, dt: number) => {
    const s = openAt < 0 ? 0 : t - openAt;
    const live = ctx.reduced ? 0 : 1;

    // Cần đĩa: nhấc → xoay vào → hạ kim
    const lift = Math.sin(phase(s, 0, 0.95) * Math.PI) * 0.09;
    const swing = easeInOut(phase(s, 0.15, 0.6));
    const drop = easeInOut(phase(s, 0.75, 0.25)); // kim chạm rãnh
    yaw.rotation.y = lerp(restYaw, playYaw, swing);
    pitch.rotation.x = -lift + drop * DROP;

    // Đĩa quay dần tới 33⅓ vòng/phút
    const speed = RPM * easeOut(phase(s, 0.3, 1.0));
    angle -= speed * dt;
    spin.rotation.y = angle;

    // Camera: nhìn từ trên xuống, chạm thì hạ thấp lướt quanh mặt đĩa
    const k = easeInOut(phase(s, 0.7, 1.9));
    const orbit = Math.sin(t * 0.25) * 0.05 * live + k * 0.55;
    const from = camFrom.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit).multiplyScalar(lerp(dist, dist * 0.42, k));
    from.y = lerp(from.y, 5.5, k * 0.6);
    camera.position.copy(from);
    look.set(lerp(0, REC.x, k), lerp(PH, PH + 0.4, k), lerp(0.8, REC.z, k));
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
