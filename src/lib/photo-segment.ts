/**
 * Tách người / vật chính khỏi nền ngay trong trình duyệt bằng MediaPipe Image Segmenter (miễn phí, không gửi ảnh đi đâu).
 * Mô hình tải khi người dùng bấm "Tách nền" lần đầu rồi trình duyệt giữ lại:
 * - selfie_multiclass_256x256 (~16MB): người (tóc, da, quần áo), hợp ảnh cưới kể cả ảnh toàn thân;
 * - deeplab_v3 (~2,7MB): dự phòng khi ảnh không có người (thú cưng, xe, hoa…).
 */

import { resizeFloat } from "@/lib/photo-background";

const MP_VERSION = "1.3.0";
const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const PERSON_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite";
const OBJECT_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";

type Mask = { width: number; height: number; getAsFloat32Array: () => Float32Array };
type Segmenter = { segment: (img: HTMLCanvasElement) => { confidenceMasks?: Mask[]; close: () => void }; close: () => void };

const cache = new Map<string, Promise<Segmenter>>();

function loadSegmenter(model: string): Promise<Segmenter> {
  let p = cache.get(model);
  if (!p) {
    p = (async () => {
      const { ImageSegmenter, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM_BASE);
      const make = (delegate: "GPU" | "CPU") =>
        ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: model, delegate },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      return (await make("GPU").catch(() => make("CPU"))) as unknown as Segmenter;
    })();
    p.catch(() => cache.delete(model));
    cache.set(model, p);
  }
  return p;
}

/** Xác suất "không phải nền" (mặt nạ 0 là nền ở cả hai mô hình), cùng cỡ với canvas đầu vào */
async function foreground(model: string, canvas: HTMLCanvasElement): Promise<Float32Array> {
  const seg = await loadSegmenter(model);
  const result = seg.segment(canvas);
  try {
    const bg = result.confidenceMasks?.[0];
    if (!bg) throw new Error("no mask");
    const raw = bg.getAsFloat32Array();
    const fg = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) fg[i] = 1 - raw[i];
    return resizeFloat(fg, bg.width, bg.height, canvas.width, canvas.height);
  } finally {
    result.close();
  }
}

/**
 * Mặt nạ mềm 0..1 (1 = giữ) cho ảnh trong `canvas`. Tìm người trước; gần như không thấy ai thì thử mô hình vật thể.
 * `kind` cho biết đã dùng mô hình nào, để giao diện nói cho người dùng.
 */
export async function segmentSubject(canvas: HTMLCanvasElement): Promise<{ mask: Float32Array; kind: "person" | "object" }> {
  const person = await foreground(PERSON_MODEL, canvas);
  let sum = 0;
  for (let i = 0; i < person.length; i++) sum += person[i];
  if (sum / person.length >= 0.015) return { mask: person, kind: "person" };
  const object = await foreground(OBJECT_MODEL, canvas).catch(() => null);
  return object ? { mask: object, kind: "object" } : { mask: person, kind: "person" };
}
