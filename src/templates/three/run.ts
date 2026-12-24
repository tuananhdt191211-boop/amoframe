import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { flowerTextures, loadFamily, loadImage, readPalette, type Builder, type Ctx, type SceneData } from "./kit";
import type { SceneKind } from "./kinds";

/** Mỗi cảnh là một chunk riêng: thiệp chỉ tải đúng cảnh của mình */
const SCENES: Record<SceneKind, () => Promise<Builder>> = {
  envelope: () => import("./envelope").then((m) => m.envelopeScene),
  heart: () => import("./heart").then((m) => m.heartScene),
  gift: () => import("./gift").then((m) => m.giftScene),
  curtain: () => import("./curtain").then((m) => m.curtainScene),
  ringbox: () => import("./ringbox").then((m) => m.ringboxScene),
  vinyl: () => import("./vinyl").then((m) => m.vinylScene),
  snowglobe: () => import("./snowglobe").then((m) => m.snowglobeScene),
  lanterns: () => import("./lanterns").then((m) => m.lanternsScene),
  silk: () => import("./silk").then((m) => m.silkScene),
  champagne: () => import("./champagne").then((m) => m.champagneScene),
  balloons: () => import("./balloons").then((m) => m.balloonsScene),
  lacquer: () => import("./lacquer").then((m) => m.lacquerScene),
  photos: () => import("./photos").then((m) => m.photosScene),
  foldcard: () => import("./foldcard").then((m) => m.foldcardScene),
  doors: () => import("./gate").then((m) => m.gateScene),
  iris: () => import("./iris").then((m) => m.irisScene),
  emboss: () => import("./emboss").then((m) => m.embossScene),
  theu: () => import("./craft").then((m) => m.theuScene),
  kham: () => import("./craft").then((m) => m.khamScene),
  moc: () => import("./craft").then((m) => m.mocScene),
  palace: () => import("./palace").then((m) => m.palaceScene),
  cake: () => import("./cake").then((m) => m.cakeScene),
  bouquet: () => import("./bouquet").then((m) => m.bouquetScene),
  flight: () => import("./flight").then((m) => m.flightScene),
};

export type RunOptions = {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  kind: SceneKind;
  nameFont: string;
  headingFont: string;
  data: Omit<SceneData, "nameFamily" | "headingFamily">;
  /** gọi khi khung hình đầu tiên đã vẽ */
  onReady: () => void;
};

/** Dựng và chạy một màn mở đầu 3D. Ném lỗi nếu máy không có WebGL (bên gọi dùng bản dự phòng). */
export async function run({ canvas, host, kind, nameFont, headingFont, data, onReady }: RunOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 500);

  const sample = `${data.groomName} ${data.brideName} ${data.dateText} ÀÁẢÃẠĂẮẰÂẤĐÊẾƠỚƯỨ`;
  const [build, nameFamily, headingFamily, paperImg, linenImg] = await Promise.all([
    SCENES[kind](),
    loadFamily(host, nameFont, sample),
    loadFamily(host, headingFont, sample),
    loadImage("/giay/paper.webp"),
    loadImage("/giay/linen.webp"),
  ]);
  const toTex = (img: HTMLImageElement) => {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };

  const { palette } = readPalette(host);
  const ctx: Ctx = {
    scene,
    camera,
    renderer,
    palette,
    tex: { paper: toTex(paperImg), linen: toTex(linenImg), paperImg, linenImg },
    data: { ...data, nameFamily, headingFamily },
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  // Thư tay: hình của mẫu nạp sẵn để mọi cảnh in lên giấy hoặc dựng thành vật
  if (data.note) ctx.art = await flowerTextures(ctx, 6);
  const handle = await build(ctx);

  const size = () => {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    handle.resize(camera.aspect);
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(host);

  // Biên dịch shader trước để cú chạm đầu tiên không bị giật
  renderer.compile(scene, camera);

  let raf = 0;
  let first = true;
  let now = 0;
  const clock = new THREE.Timer();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    clock.update();
    const dt = Math.min(clock.getDelta(), 1 / 20);
    now = clock.getElapsed();
    handle.update(now, dt);
    renderer.render(scene, camera);
    if (first) {
      first = false;
      onReady();
    }
  };
  loop();

  return {
    open: () => handle.open(now),
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
          mat.dispose();
        }
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      // Trả hẳn ngữ cảnh GL (trình duyệt giới hạn số ngữ cảnh đang mở); canvas này không dùng lại
      renderer.forceContextLoss();
    },
  };
}
