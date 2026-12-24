import * as THREE from "three";
import {
  Print,
  easeInOut,
  fitDistance,
  initialOf,
  lerp,
  linenMaterial,
  luminance,
  loadImage,
  mix,
  normalizeUV,
  phase,
  rgbCss,
  rng,
  type Ctx,
  type Handle,
} from "./kit";

/**
 * Phong bì giấy thật nằm trên khăn lanh, nhìn từ trên xuống (flat-lay).
 * `letterpress`: bản tinh giản (lót giấy trơn, chữ in chìm bằng mực, không hoa, không nhũ).
 * Chạm: nắp phong bì lật lên (con dấu sáp theo nắp), tấm thiệp ép nhũ trượt ra rồi nâng lên trước mắt khách.
 */

const W = 16; // rộng phong bì
const H = 11; // cao phong bì
const L = H * 0.6; // chiều dài nắp
const CW = W - 1.4; // thiệp
const CH = H - 1.2;
const PX = 64; // điểm ảnh / đơn vị cho texture giấy

/* ---------------- Con dấu sáp ---------------- */

const SEAL_R = 1.45; // bán kính vũng sáp
const SEAL_T = 0.42; // độ dày sáp: sáp thật dày, mép tròn mập
const SEAL_GLOW = 4; // đèn nhỏ chiếu xiên vào con dấu

/** Mép vũng sáp: loang không đều, có vài giọt sáp tràn ra ngoài như khi nhỏ sáp nóng */
function sealEdge(a: number) {
  const wobble = 0.022 * Math.sin(3 * a + 1) + 0.014 * Math.sin(5 * a + 2) + 0.008 * Math.sin(11 * a + 0.5) + 0.004 * Math.sin(23 * a + 1.3);
  // Giọt tràn: phình mềm ở vài góc cố định
  const drip = (c: number, w: number, h: number) => h * Math.exp(-Math.pow(Math.atan2(Math.sin(a - c), Math.cos(a - c)) / w, 2));
  return 1.04 + wobble + drip(0.7, 0.3, 0.06) + drip(3.6, 0.25, 0.04);
}

/**
 * Độ cao mặt sáp. r: bán kính chuẩn hóa theo mép vũng (0 = tâm, 1 = mép, mép loang không đều);
 * ra: bán kính tuyệt đối (chia SEAL_R) để vết ấn của con dấu đồng luôn tròn đều như thật.
 */
function sealHeight(r: number, ra: number) {
  const edge = r > 1 ? 0 : Math.sqrt(Math.max(0, 1 - Math.pow(r, 5))); // mép bo tròn
  const ridge = 0.2 * Math.exp(-Math.pow((ra - 0.79) / 0.06, 2)); // vành đùn lên quanh mặt ấn
  const press = ra < 0.72 ? -0.2 * (1 - Math.pow(ra / 0.72, 10)) : 0; // mặt ấn lõm phẳng
  return edge * (0.8 + ridge + press);
}

/** Bản đồ chi tiết mặt ấn: vòng chỉ, hạt chấm, chữ lồng nổi (dùng làm bump) */
function sealFaceCanvas(ctx: Ctx) {
  const { data } = ctx;
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(128,128,128)";
  g.fillRect(0, 0, S, S);
  const cx = S / 2;
  // Vòng chỉ nổi + hạt chấm quanh vòng
  g.strokeStyle = "rgb(200,200,200)";
  g.lineWidth = 9;
  g.beginPath();
  g.arc(cx, cx, S * 0.33, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cx, S * 0.255, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgb(195,195,195)";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    g.beginPath();
    g.arc(cx + Math.cos(a) * S * 0.293, cx + Math.sin(a) * S * 0.293, 6, 0, Math.PI * 2);
    g.fill();
  }
  // Chữ lồng nổi
  const mono = `${initialOf(data.groomName)}${initialOf(data.brideName)}`;
  g.font = `700 ${S * 0.22}px ${data.headingFamily}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "rgb(250,250,250)";
  g.fillText(mono, cx, cx + S * 0.01);
  // Nhánh lá nhỏ hai bên chữ
  g.strokeStyle = "rgb(205,205,205)";
  g.lineWidth = 5;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.arc(cx, cx + S * 0.02, S * 0.2, Math.PI / 2 + side * 0.35, Math.PI / 2 + side * 1.05, side < 0);
    g.stroke();
  }
  // Sáp mềm: mép chữ không sắc như kim loại
  const soft = document.createElement("canvas");
  soft.width = soft.height = S;
  const gs = soft.getContext("2d")!;
  gs.filter = "blur(4px)";
  gs.drawImage(c, 0, 0);
  // Gợn rất nhỏ trên bề mặt sáp
  const rand = rng(23);
  gs.filter = "blur(2px)";
  for (let i = 0; i < 260; i++) {
    const v = 118 + Math.round(rand() * 20);
    gs.fillStyle = `rgba(${v},${v},${v},0.35)`;
    gs.beginPath();
    gs.arc(rand() * S, rand() * S, 2 + rand() * 6, 0, Math.PI * 2);
    gs.fill();
  }
  return soft;
}

/** Màu sáp có chiều sâu: chỗ lõm sẫm, chỗ nổi sáng, mép mỏng hơi trong */
function sealColorCanvas(wax: THREE.Color, face: HTMLCanvasElement) {
  const S = face.width;
  const base = wax;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  // Vũng sáp: tâm đậm, mép sáng hơn một chút (sáp mỏng)
  const rad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  rad.addColorStop(0, rgbCss(mix(base, "#000000", 0.2)));
  rad.addColorStop(0.68, rgbCss(mix(base, "#000000", 0.28)));
  rad.addColorStop(0.79, rgbCss(mix(base, "#ffffff", 0.08)));
  rad.addColorStop(0.9, rgbCss(base));
  rad.addColorStop(1, rgbCss(mix(base, "#ffffff", 0.14)));
  g.fillStyle = rad;
  g.fillRect(0, 0, S, S);
  // Sáp thật không đều màu: vân loang sáng/tối rất nhẹ như sáp chảy chưa trộn đều
  {
    const rand = rng(41);
    g.save();
    g.filter = "blur(28px)";
    for (let i = 0; i < 18; i++) {
      const light = rand() > 0.5;
      g.fillStyle = light ? "rgba(255,240,225,0.1)" : "rgba(0,0,0,0.12)";
      g.beginPath();
      g.ellipse(rand() * S, rand() * S, 40 + rand() * 120, 20 + rand() * 60, rand() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // Hoa văn nổi sáng hơn, chỗ lõm tối hơn
  g.globalCompositeOperation = "overlay";
  g.globalAlpha = 1;
  g.drawImage(face, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Hình học mặt sáp: lưới tròn nhiều vòng, nâng theo sealHeight để có hình khối thật (không chỉ bump) */
function sealGeometry() {
  const RINGS = 48;
  const SEG = 160;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  pos.push(0, 0, sealHeight(0, 0) * SEAL_T);
  uv.push(0.5, 0.5);
  for (let i = 1; i <= RINGS; i++) {
    const r = i / RINGS;
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const ra = r * sealEdge(a);
      const rr = ra * SEAL_R;
      pos.push(Math.cos(a) * rr, Math.sin(a) * rr, sealHeight(r, ra) * SEAL_T);
      // uv theo bán kính tuyệt đối: chữ lồng và vòng chỉ tròn đều, không méo theo mép loang
      uv.push(0.5 + (Math.cos(a) * ra) / 2, 0.5 + (Math.sin(a) * ra) / 2);
    }
  }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + j, 1 + ((j + 1) % SEG));
  for (let i = 1; i < RINGS; i++) {
    const a0 = 1 + (i - 1) * SEG;
    const a1 = 1 + i * SEG;
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      idx.push(a0 + j, a1 + j, a1 + j1, a0 + j, a1 + j1, a0 + j1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Sáp màu đậm, tươi như sáp thật (đỏ rượu, xanh rừng, lam đậm…) lấy theo sắc màu của mẫu; tránh màu xám đục */
function deepWax(from: THREE.Color) {
  const hsl = { h: 0, s: 0, l: 0 };
  from.getHSL(hsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, Math.min(0.6, Math.max(0.35, hsl.s * 1.4)), 0.2, THREE.SRGBColorSpace);
}

function waxSeal(ctx: Ctx, wax: THREE.Color) {
  const { data } = ctx;
  const face = sealFaceCanvas(ctx);
  const bump = new THREE.CanvasTexture(face);
  const map = sealColorCanvas(wax, face);

  const finish = data.sealFinish ?? "pearl";
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    roughness: finish === "matte" ? 0.55 : 0.34,
    metalness: finish === "metallic" ? 0.5 : 0,
    clearcoat: finish === "matte" ? 0.05 : 0.22,
    clearcoatRoughness: finish === "matte" ? 0.5 : 0.28,
    // Phòng sáng (scene.environment) phản chiếu lên mặt ấn lõm làm sáp bạc trắng như nhựa: giảm hẳn,
    // để màu sáp đậm và chỉ còn điểm bóng của đèn
    envMapIntensity: finish === "metallic" ? 0.6 : 0.12,
    sheen: finish === "pearl" ? 0.03 : 0,
    sheenColor: new THREE.Color("#fff4ec"),
    // Giảm phản xạ phòng sáng (scene.environment) để sáp giữ màu đậm, không bạc như nhựa
    specularIntensity: finish === "metallic" ? 1 : 0.35,
    bumpMap: bump,
    bumpScale: 7,
  });
  const mesh = new THREE.Mesh(sealGeometry(), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Vệt sáng lướt qua mặt sáp (như nghiêng con dấu dưới đèn): một dải sáng mềm, cộng màu, chạy định kỳ
  const glintCanvas = document.createElement("canvas");
  glintCanvas.width = 256;
  glintCanvas.height = 32;
  const gg = glintCanvas.getContext("2d")!;
  const lg = gg.createLinearGradient(0, 0, 256, 0);
  lg.addColorStop(0, "rgba(255,255,255,0)");
  lg.addColorStop(0.5, "rgba(255,250,240,0.55)");
  lg.addColorStop(1, "rgba(255,255,255,0)");
  gg.fillStyle = lg;
  gg.fillRect(0, 0, 256, 32);
  const glintTex = new THREE.CanvasTexture(glintCanvas);
  glintTex.colorSpace = THREE.SRGBColorSpace;
  const glintMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  // Dải sáng chỉ hiện trong lòng con dấu: dùng chính hình mặt sáp làm khuôn qua alphaMap tròn
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskCanvas.height = 128;
  const gm = maskCanvas.getContext("2d")!;
  const mg = gm.createRadialGradient(64, 64, 0, 64, 64, 64);
  mg.addColorStop(0, "#fff");
  mg.addColorStop(0.85, "#fff");
  mg.addColorStop(1, "#000");
  gm.fillStyle = mg;
  gm.fillRect(0, 0, 128, 128);
  glintMat.alphaMap = new THREE.CanvasTexture(maskCanvas);
  const glintGeo = sealGeometry();
  glintGeo.translate(0, 0, 0.012);
  const glint = new THREE.Mesh(glintGeo, glintMat);
  glintTex.wrapS = THREE.ClampToEdgeWrapping;
  glintTex.repeat.set(0.5, 1);

  const group = new THREE.Group();
  group.add(mesh, glint);

  /** Chạy vệt sáng; t: giây; k (0–1): độ hiện (tắt khi đã mở) */
  const animate = (t: number, k: number) => {
    const cycle = (t % 4.2) / 4.2; // 4,2 giây một lần
    const sweep = Math.min(1, cycle / 0.35); // lướt qua trong ~1,5 giây đầu chu kỳ
    glintTex.offset.x = lerp(1, -0.5, sweep);
    glintMat.opacity = k * Math.sin(sweep * Math.PI) * (data.letterpress ? 0.35 : 0.9);
  };
  return { group, animate };
}

export async function envelopeScene(ctx: Ctx): Promise<Handle> {
  const { scene, camera, renderer, palette, data, tex } = ctx;
  const paperCss = rgbCss(mix(palette.paper, "#ffffff", 0.15));
  const inkCss = rgbCss(mix(palette.text, palette.accent, 0.15));
  const fine = !!data.letterpress;

  /* ---- Bàn phủ khăn lanh ---- */
  const table = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), linenMaterial(ctx, mix(palette.env, "#ffffff", 0.08), 14));
  table.receiveShadow = true;
  scene.add(table);

  /* ---- Ánh sáng: một đèn chính xiên từ trên trái, bóng mềm ---- */
  const key = new THREE.SpotLight(0xfff3e2, 2.6, 0, 0.55, 0.95, 0);
  key.position.set(-14, 16, 34);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 6;
  key.shadow.camera.near = 20;
  key.shadow.camera.far = 70;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xfff8f0, 0x403030, 0.35));
  // Đèn nhỏ ấm chiếu xiên vào con dấu: tạo điểm bóng sáng trên sáp, trôi chậm cho con dấu "sống"
  const sealLight = new THREE.PointLight(0xfff0dc, SEAL_GLOW, 9, 2);
  scene.add(sealLight);

  const env = new THREE.Group();
  scene.add(env);

  /*
   * Màu giấy phong bì và màu sáp như thiệp thật: màu nhấn sáng (vàng, cam, hồng nhạt) in thẳng lên giấy trông như
   * giấy màu rẻ tiền, nên pha với giấy cotton ngà; màu đậm (đỏ, xanh) giữ nguyên như phong bì giấy màu.
   * Sáp phải khác hẳn màu giấy: mẫu tự đặt màu sáp thì dùng màu đó, không thì phong bì sáng dùng sáp màu đậm
   * của mẫu, phong bì đậm dùng sáp vàng đồng.
   */
  const lightEnv = luminance(palette.accent) > 0.18;
  const envTone = lightEnv ? mix(palette.accent, "#f5eee1", 0.52) : palette.accent;
  const envColor = rgbCss(envTone);
  const sealSet = palette.seal.getHex() !== palette.accent.getHex();
  let wax = sealSet ? palette.seal.clone() : lightEnv ? deepWax(palette.panel) : mix(palette.accent, "#b98f4a", 0.7);
  // Sáp quá sáng (gần màu giấy) thì nhuộm sâu hơn để con dấu nổi lên
  if (Math.abs(luminance(wax) - luminance(envTone)) < 0.12) wax = mix(wax, "#1a0c08", 0.45);
  const backPrint = new Print(W * PX, H * PX, envColor, tex.paperImg, 0.6);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), backPrint.material(renderer, 0.8));
  back.position.z = 0.02;
  back.castShadow = true;
  env.add(back);

  // Lót phong bì: giấy in hoa thật; kiểu in chìm thì giấy trơn cùng tông, đậm hơn phong bì
  const linerCss = rgbCss(fine ? mix(mix(palette.accent, palette.text, 0.35), "#f5eee1", 0.1) : mix(palette.paper, palette.accent, 0.12));
  const flowerImgs = fine ? [] : (await Promise.all(data.flowers.slice(0, 4).map((f) => loadImage(f).catch(() => null)))).filter(
    (x): x is HTMLImageElement => !!x,
  );
  const liner = new Print(W * 48, H * 48, linerCss, undefined);
  {
    const rand = rng(7);
    const g = liner.g;
    if (flowerImgs.length) {
      for (let i = 0; i < 26; i++) {
        const img = flowerImgs[i % flowerImgs.length];
        const s = 110 + rand() * 90;
        const k = s / Math.max(img.width, img.height);
        g.save();
        g.translate(((i % 6) + rand() * 0.8) * (liner.W / 6), (Math.floor(i / 6) + rand() * 0.8) * (liner.H / 4.3));
        g.rotate(rand() * Math.PI * 2);
        g.globalAlpha = 0.9;
        g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k);
        g.restore();
      }
    }
    g.save();
    g.globalCompositeOperation = "multiply";
    g.drawImage(tex.paperImg, 0, 0, liner.W, liner.H);
    g.restore();
  }
  const linerMat = liner.material(renderer, 0.5);
  const linerIn = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, H - 0.4), linerMat);
  linerIn.position.set(0, 0.1, 0.06);
  env.add(linerIn);

  /* ---- Tấm thiệp ép nhũ ---- */
  const cp = new Print(Math.round(CW * 80), Math.round(CH * 80), paperCss, tex.paperImg, 0.8, 0.85);
  if (fine) {
    // In letterpress: khung bản kẽm lún xuống giấy (không mực), chữ mực đậm cùng tông
    const cx = cp.W / 2;
    const u = cp.H / 100;
    const ink = rgbCss(mix(palette.text, palette.accent, 0.12));
    const inset = u * 7;
    const box = [inset, inset, cp.W - inset * 2, cp.H - inset * 2] as const;
    cp.gb.save();
    cp.gb.filter = "blur(2px)";
    cp.gb.fillStyle = "rgba(40,40,40,0.6)";
    cp.gb.fillRect(...box);
    cp.gb.restore();
    // Mép lõm: cạnh trên/trái khuất sáng, cạnh dưới/phải bắt sáng (đèn chiếu từ trên trái)
    for (const [dx, color] of [[1.5, "rgba(255,255,255,0.9)"], [0, "rgba(70,60,45,0.42)"]] as const) {
      cp.g.strokeStyle = color;
      cp.g.lineWidth = 2;
      cp.g.strokeRect(box[0] + dx, box[1] + dx, box[2], box[3]);
    }
    cp.text("Save the date", cx, u * 20, { family: data.headingFamily, size: u * 5.4, weight: 700, spacing: u * 1.4, upper: true, color: ink });
    cp.text(data.groomName, cx, u * 38, { family: data.nameFamily, size: u * 14.5, color: ink, max: cp.W * 0.76 });
    cp.text("&", cx, u * 51, { family: data.nameFamily, size: u * 8, color: rgbCss(palette.accent) });
    cp.text(data.brideName, cx, u * 64, { family: data.nameFamily, size: u * 14.5, color: ink, max: cp.W * 0.76 });
    cp.text(data.dateText, cx, u * 82, { family: data.headingFamily, size: u * 6.2, weight: 700, spacing: u * 1.1, color: ink });
  } else {
    const cx = cp.W / 2;
    const u = cp.H / 100;
    cp.frame(26, { foil: true, width: 3 });
    cp.frame(38, { foil: true, width: 1.2 });
    cp.text("Save the date", cx, u * 15, { family: data.headingFamily, size: u * 4.8, weight: 600, spacing: u * 1.3, upper: true, color: inkCss });
    cp.text(data.groomName, cx, u * 34, { family: data.nameFamily, size: u * 14, foil: true, max: cp.W * 0.82 });
    cp.text("&", cx, u * 49, { family: data.nameFamily, size: u * 9, foil: true });
    cp.text(data.brideName, cx, u * 64, { family: data.nameFamily, size: u * 14, foil: true, max: cp.W * 0.82 });
    cp.rule(cx - u * 12, cx + u * 12, u * 77, { foil: true, width: 2 });
    cp.text(data.dateText, cx, u * 86, { family: data.headingFamily, size: u * 5.4, weight: 600, spacing: u * 1.1, color: inkCss });
  }
  const cardFace = cp.material(renderer, 1.4);
  const cardEdge = new THREE.MeshStandardMaterial({ color: palette.paper, roughness: 0.9 });
  const card = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, 0.05), [cardEdge, cardEdge, cardEdge, cardEdge, cardFace, cardEdge]);
  card.castShadow = true;
  const cardHome = new THREE.Vector3(0, -0.15, 0.12);
  card.position.copy(cardHome);
  env.add(card);

  /* ---- Túi trước: 3 vạt gấp, chừa khe chữ V phía trên ---- */
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-W / 2, -H / 2);
  pocketShape.lineTo(W / 2, -H / 2);
  pocketShape.lineTo(W / 2, H / 2);
  // Hai vạt bên gấp chéo từ góc trên vào giữa (hơi võng như giấy thật), gặp nhau ở mũi tù
  pocketShape.quadraticCurveTo(W * 0.2, H * 0.12, W * 0.04, -H * 0.05);
  pocketShape.quadraticCurveTo(0, -H * 0.075, -W * 0.04, -H * 0.05);
  pocketShape.quadraticCurveTo(-W * 0.2, H * 0.12, -W / 2, H / 2);
  pocketShape.closePath();
  const pocketGeo = normalizeUV(new THREE.ShapeGeometry(pocketShape, 32));
  const pp = new Print(W * PX, H * PX, envColor, tex.paperImg, 0.6);
  {
    // Vạt dưới đè lên hai vạt bên: bóng mềm dọc mép gấp + gờ sáng
    const g = pp.g;
    const w = pp.W;
    const h = pp.H;
    // Mép vạt dưới: hai đường chéo từ góc dưới lên, mũi bo tròn dưới mũi nắp (không phải vòm cong)
    const edge = (ctx2: CanvasRenderingContext2D) => {
      ctx2.beginPath();
      ctx2.moveTo(0, h);
      ctx2.quadraticCurveTo(w * 0.24, h * 0.86, w * 0.455, h * 0.715);
      ctx2.quadraticCurveTo(w * 0.5, h * 0.685, w * 0.545, h * 0.715);
      ctx2.quadraticCurveTo(w * 0.76, h * 0.86, w, h);
    };
    g.save();
    g.filter = "blur(6px)";
    g.strokeStyle = fine ? "rgba(40,36,20,0.16)" : "rgba(0,0,0,0.22)";
    g.lineWidth = fine ? 7 : 14;
    g.translate(0, -6);
    edge(g);
    g.stroke();
    g.restore();
    g.save();
    g.strokeStyle = "rgba(255,255,255,0.28)";
    g.lineWidth = 2;
    edge(g);
    g.stroke();
    g.restore();
    pp.gb.save();
    pp.gb.strokeStyle = "rgb(175,175,175)";
    pp.gb.lineWidth = 3;
    edge(pp.gb);
    pp.gb.stroke();
    pp.gb.restore();
  }
  const pocket = new THREE.Mesh(pocketGeo, pp.material(renderer, 0.8));
  pocket.position.z = 0.2;
  pocket.castShadow = true;
  env.add(pocket);

  /* ---- Nắp phong bì (bản lề ở mép trên), mặt trong in hoa lót ---- */
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-W / 2, 0);
  flapShape.lineTo(W / 2, 0);
  flapShape.lineTo(1.1, -L + 0.55);
  flapShape.quadraticCurveTo(0, -L - 0.15, -1.1, -L + 0.55);
  flapShape.closePath();
  const flapGeo = normalizeUV(new THREE.ShapeGeometry(flapShape, 32));
  const fp = new Print(W * PX, Math.round(L * PX), envColor, tex.paperImg, 0.6);
  flapGeo.computeBoundingBox();
  const fb = flapGeo.boundingBox!;
  /** Vẽ viền nắp (hai cạnh chéo + mũi bo) trên một canvas: đổi toạ độ nắp sang điểm ảnh */
  const flapPath = (g: CanvasRenderingContext2D, cw: number, ch: number, pad = 0) => {
    const X = (x: number) => pad + ((x - fb.min.x) / (fb.max.x - fb.min.x)) * (cw - 2 * pad);
    const Y = (y: number) => pad + ((fb.max.y - y) / (fb.max.y - fb.min.y)) * (ch - 2 * pad);
    g.beginPath();
    g.moveTo(X(-W / 2), Y(0));
    g.lineTo(X(W / 2), Y(0));
    g.lineTo(X(1.1), Y(-L + 0.55));
    g.quadraticCurveTo(X(0), Y(-L - 0.15), X(-1.1), Y(-L + 0.55));
    g.closePath();
  };
  {
    // Mép giấy dày: gờ sáng mảnh ngay mép, vệt tối mờ phía trong (giấy cong nhẹ ở mép gấp)
    const g = fp.g;
    g.save();
    flapPath(g, fp.W, fp.H);
    g.clip();
    g.filter = "blur(5px)";
    g.strokeStyle = "rgba(0,0,0,0.16)";
    g.lineWidth = 26;
    flapPath(g, fp.W, fp.H);
    g.stroke();
    g.filter = "none";
    g.strokeStyle = "rgba(255,255,255,0.45)";
    g.lineWidth = 5;
    flapPath(g, fp.W, fp.H);
    g.stroke();
    g.restore();
  }
  const flapFront = new THREE.Mesh(flapGeo, fp.material(renderer, 0.8));
  let flapBackMat = linerMat.clone();
  if (fine) {
    // Lót dán lùi vào trong, chừa viền giấy phong bì quanh mép nắp như thiệp thật
    const lp = new Print(fp.W, fp.H, envColor, tex.paperImg, 0.6);
    const g = lp.g;
    const k = 0.86;
    g.save();
    g.translate((lp.W * (1 - k)) / 2, 0);
    g.scale(k, k);
    flapPath(g, lp.W, lp.H);
    g.restore();
    g.save();
    g.shadowColor = "rgba(0,0,0,0.3)";
    g.shadowBlur = 5;
    g.fillStyle = linerCss;
    g.fill();
    g.restore();
    g.save();
    g.clip();
    g.globalCompositeOperation = "multiply";
    g.drawImage(tex.paperImg, 0, 0, lp.W, lp.H);
    g.restore();
    // Nếp gấp ở bản lề
    const fold = g.createLinearGradient(0, 0, 0, lp.H * 0.09);
    fold.addColorStop(0, "rgba(0,0,0,0.28)");
    fold.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fold;
    g.fillRect(0, 0, lp.W, lp.H * 0.09);
    flapBackMat = lp.material(renderer, 0.6);
  }
  flapBackMat.side = THREE.BackSide;
  const flapBack = new THREE.Mesh(flapGeo, flapBackMat);
  flapFront.castShadow = true;
  const pivot = new THREE.Group();
  pivot.position.set(0, H / 2, 0.24);
  pivot.add(flapFront, flapBack);
  env.add(pivot);

  // Bóng mềm của nắp đổ lên túi phong bì: thấy rõ nắp nằm trên, như phong bì thật dưới đèn
  const SH_PAD = 1;
  const shW = fb.max.x - fb.min.x + SH_PAD * 2;
  const shH = fb.max.y - fb.min.y + SH_PAD * 2;
  const shCanvas = document.createElement("canvas");
  shCanvas.width = Math.round(shW * 32);
  shCanvas.height = Math.round(shH * 32);
  {
    const g = shCanvas.getContext("2d")!;
    g.fillStyle = "#000";
    g.fillRect(0, 0, shCanvas.width, shCanvas.height);
    g.filter = "blur(9px)";
    g.fillStyle = "#fff";
    flapPath(g, shCanvas.width, shCanvas.height, SH_PAD * 32);
    g.fill();
  }
  const flapShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    alphaMap: new THREE.CanvasTexture(shCanvas),
    depthWrite: false,
  });
  const flapShadow = new THREE.Mesh(new THREE.PlaneGeometry(shW, shH), flapShadowMat);
  flapShadow.position.set(0.16, (fb.min.y + fb.max.y) / 2 - 0.22, -0.025);
  pivot.add(flapShadow);

  const seal = waxSeal(ctx, wax);
  const sealHome = new THREE.Vector3(0, -L + 1.35, 0.02);
  seal.group.position.copy(sealHome);
  pivot.add(seal.group);
  const sealWorld = new THREE.Vector3();

  /* ---- Camera ---- */
  const target = new THREE.Vector3(0, -1, 0);
  let base = 40;
  const resize = () => {
    camera.near = 2;
    camera.updateProjectionMatrix();
    base = fitDistance(camera, W * 1.18, H * 2.05);
  };

  const CLOSED = -0.03;
  let openAt = -1;
  const q0 = new THREE.Quaternion();
  const liftFrom = new THREE.Vector3();
  let lifting = false;

  const update = (t: number) => {
    const drift = ctx.reduced ? 0 : 1;
    const s = openAt < 0 ? 0 : t - openAt;

    // Con dấu "sống": khẽ phập phồng mời chạm, vệt sáng lướt qua định kỳ, đèn nhỏ trôi quanh làm điểm bóng di chuyển.
    // Chạm vào: con dấu lún xuống một nhịp rồi nắp mới mở.
    const press = openAt < 0 ? 0 : Math.sin(phase(s, 0, 0.3) * Math.PI);
    const breathe = openAt < 0 ? 1 + Math.sin(t * 2.2) * 0.025 * drift : 1;
    seal.group.scale.set(breathe * (1 + press * 0.04), breathe * (1 + press * 0.04), 1 - press * 0.35);
    seal.animate(t, openAt < 0 ? drift : 0);
    seal.group.getWorldPosition(sealWorld);
    sealLight.position.set(sealWorld.x - 3 + Math.sin(t * 0.7) * 2.2 * drift, sealWorld.y + 2.5 + Math.cos(t * 0.55) * 1.6 * drift, sealWorld.z + 4.5);
    sealLight.intensity = openAt < 0 ? SEAL_GLOW : SEAL_GLOW * (1 - phase(s, 0.3, 0.6));

    // Nắp lật (bắt đầu sau nhịp nhấn con dấu)
    const p1 = openAt < 0 ? 0 : easeInOut(phase(s, 0.25, 0.8));
    const theta = lerp(CLOSED, -Math.PI, p1);
    pivot.rotation.x = theta;
    flapShadowMat.opacity = 0.38 * (1 - phase(s, 0.25, 0.3));
    // Khi nắp đã dựng qua phương thẳng đứng, hạ bản lề xuống sát mặt bàn để nắp nằm dưới thiệp
    const down = phase(-theta, Math.PI / 2, Math.PI / 2);
    pivot.position.z = lerp(0.24, 0.03, down);

    // Thiệp trượt ra
    const p2 = openAt < 0 ? 0 : easeInOut(phase(s, 0.95, 0.9));
    const slideY = lerp(cardHome.y, H - 0.2, p2);

    // Camera nhìn theo thiệp
    target.set(Math.sin(t * 0.31) * 0.25 * drift, lerp(-1, 4.6, p2) + Math.cos(t * 0.23) * 0.15 * drift, 0);
    camera.position.set(target.x + Math.sin(t * 0.27) * 0.5 * drift, target.y - base * 0.2, base);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // Thiệp nâng lên, quay về phía khách, phủ gần kín màn hình
    const p3 = openAt < 0 ? 0 : easeInOut(phase(s, 1.85, 0.8));
    if (p3 > 0) {
      if (!lifting) {
        lifting = true;
        liftFrom.set(0, slideY, cardHome.z);
      }
      const d = fitDistance(camera, CW * 1.06, CH * 1.06);
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      const end = camera.position.clone().addScaledVector(dir, d);
      const arc = Math.sin(p3 * Math.PI) * 1.5;
      // Nâng cao quá đèn thì bóng đổ sai chỗ: tắt bóng khi thiệp đã rời mặt bàn
      card.castShadow = p3 < 0.15;
      card.position.lerpVectors(liftFrom, end, p3);
      card.position.z += arc;
      card.quaternion.slerpQuaternions(q0, camera.quaternion, p3);
    } else {
      card.position.set(0, slideY, cardHome.z);
    }
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
}
