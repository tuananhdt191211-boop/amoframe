import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { acanthus, arc, moulding, placed, profile, rinceau, type P2 } from "../../src/templates/three/palace";

/** Khung vòm dát vàng của bìa "Cung điện châu Âu", dựng bằng đúng hình khối của màn mở. Kích thước khớp FRAME trong HeroPalace.tsx */
const VIEW = { w: 9.4, h: 12.2, cy: 0.55 };
const [W, H] = [6, 8.4];

const gold = new THREE.MeshStandardMaterial({ color: "#ecc57c", metalness: 1, roughness: 0.3, envMapIntensity: 5.5 });
const frame = new THREE.Group();
const add = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, gold);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  frame.add(m);
};
const r = W / 2;
const path: P2[] = [[-r, -H / 2], [r, -H / 2], ...arc(0, H / 2 - r, r, 0, Math.PI, 80)];
const out = (pts: P2[]): P2[] => pts.map(([d, z]) => [-d, z]);
add(moulding(path, out(profile([[-0.14, 0], [-0.12, 0.2], [0, 0.26], [0.1, 0.16], [0.22, 0.14], [0.34, 0.3], [0.48, 0.38], [0.6, 0.28], [0.66, 0]], 30)), true));
// Vương miện hoa lá trên đỉnh, lá nẹp hai vai, hoa văn hai góc chân
add(rinceau(0.7), 0, H / 2 + 0.55, 0.3);
const leaf = acanthus(4, 0.36);
for (const s of [-1, 1]) {
  add(rinceau(0.4).rotateZ(s * 0.78), s * (r + 0.32), -H / 2 - 0.32, 0.3);
  add(placed(leaf, s * (r + 0.32), H / 2 - r - 0.5, 0, 1.05, false, 0.3));
  add(placed(leaf, s * (r + 0.32), H / 2 - r - 0.4, Math.PI, 1.05, false, 0.3));
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1880, 2440);
renderer.domElement.style.cssText = "display:block;width:940px;height:1220px";
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.34;
scene.add(frame, new THREE.HemisphereLight(0xfffaf2, 0x6b5038, 0.5));
const key = new THREE.DirectionalLight(0xfff0dc, 3.6);
key.position.set(-7, 9, 12);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.normalBias = 0.03;
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
scene.add(key);
const camera = new THREE.PerspectiveCamera(12, VIEW.w / VIEW.h, 1, 200);
camera.position.set(0, VIEW.cy, VIEW.h / 2 / Math.tan((6 * Math.PI) / 180));
renderer.render(scene, camera);
