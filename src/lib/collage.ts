/**
 * Ghép ảnh thông minh: từ tỉ lệ thật của từng ảnh (và vùng khuôn mặt nếu biết) tính ra nhiều bố cục, chấm điểm rồi xếp
 * cái hợp nhất lên đầu. Thuần tính toán (không DOM, không DB), dùng chung cho album Studio (/dashboard/studio/[id]/collage,
 * trang album) và slideshow (bố cục "smart" trong slideshow-slides.ts).
 *
 * Cách tính: bố cục lưới là một cây cắt (chia ngang / chia dọc lồng nhau). Ghép cạnh nhau thì tỉ lệ cộng lại, chồng lên nhau
 * thì nghịch đảo cộng lại, nên biết tỉ lệ ảnh là giải ra đúng khung vừa khít mọi ảnh, không cắt tấm nào.
 */

/** `ratio` = rộng / cao. `face`: khung bao mọi khuôn mặt [x0, y0, x1, y1] theo phần của ảnh (0–1) */
export type CollagePhoto = { id: string; ratio: number; face?: [number, number, number, number] };
/** Vị trí một ô [x, y, rộng, cao, độ nghiêng] theo % của khung; khớp `GROUP_LAYOUTS.boxes` của slideshow */
export type Box = [number, number, number, number, number];
/** grid: ảnh xếp khít; polaroid: thẻ trắng nghiêng; stack: ảnh lớn, ảnh nhỏ viền trắng đè lên mép */
export type CollageKind = "grid" | "polaroid" | "stack";
export type Arrangement = {
  /** Khóa ổn định của bố cục (cùng bộ ảnh, cùng khung thì cùng khóa) */
  sig: string;
  kind: CollageKind;
  /** Tỉ lệ cả khung */
  ratio: number;
  boxes: Box[];
  /** Ảnh theo thứ tự ô */
  ids: string[];
  /** Phần ảnh bị cắt nhiều nhất (0 = không cắt) */
  crop: number;
  score: number;
};

export const COLLAGE_MIN = 2;
export const COLLAGE_MAX = 9;

/** Ảnh trong thẻ polaroid chiếm 92% rộng, 81% cao của thẻ (khớp .ss-grid-scatter và .cl-polaroid) */
export const POLAROID_K = 0.81 / 0.92;

type Leaf = { i: number };
type Split = { dir: "h" | "v"; kids: Tree[] };
type Tree = Leaf | Split;
const isLeaf = (t: Tree): t is Leaf => "i" in t;

const aspect = (t: Tree, r: number[]): number =>
  isLeaf(t) ? r[t.i] : t.dir === "h" ? t.kids.reduce((s, k) => s + aspect(k, r), 0) : 1 / t.kids.reduce((s, k) => s + 1 / aspect(k, r), 0);

function place(t: Tree, r: number[], x: number, y: number, w: number, h: number, out: Box[]) {
  if (isLeaf(t)) {
    out[t.i] = [x, y, w, h, 0];
    return;
  }
  const parts = t.kids.map((k) => (t.dir === "h" ? aspect(k, r) : 1 / aspect(k, r)));
  const sum = parts.reduce((a, b) => a + b, 0);
  let at = 0;
  t.kids.forEach((k, n) => {
    const f = parts[n] / sum;
    if (t.dir === "h") place(k, r, x + at * w, y, w * f, h, out);
    else place(k, r, x, y + at * h, w, h * f, out);
    at += f;
  });
}

const shape = (t: Tree): string => (isLeaf(t) ? "•" : `${t.dir}(${t.kids.map(shape).join("")})`);

/** Cách tách n thành các phần liên tiếp ≥ 1 (ít nhất 2 phần), mỗi phần ≤ max */
function compositions(n: number, max: number): number[][] {
  const out: number[][] = [];
  const walk = (left: number, acc: number[]) => {
    if (left === 0) {
      if (acc.length > 1) out.push(acc);
      return;
    }
    for (let k = 1; k <= Math.min(left, max); k++) walk(left - k, [...acc, k]);
  };
  walk(n, []);
  return out;
}

/** Mọi cây cắt của n ảnh giữ thứ tự (n ≤ 5 đủ hết), chia xen kẽ ngang / dọc */
function fullTrees(from: number, n: number, dir: "h" | "v"): Tree[] {
  if (n === 1) return [{ i: from }];
  const other = dir === "h" ? "v" : "h";
  return compositions(n, n).flatMap((parts) => {
    let lists: Tree[][] = [[]];
    let at = from;
    for (const k of parts) {
      const subs = fullTrees(at, k, other);
      lists = lists.flatMap((l) => subs.map((s) => [...l, s]));
      at += k;
    }
    return lists.map((kids) => ({ dir, kids }));
  });
}

/** 6–9 ảnh: các hàng (hoặc các cột) đều nhau, và một ảnh lớn cạnh một khối nhỏ */
function bandTrees(n: number): Tree[] {
  const out: Tree[] = [];
  const bands = (from: number, count: number, dir: "h" | "v", max: number): Tree[] =>
    compositions(count, max)
      .filter((p) => Math.max(...p) - Math.min(...p) <= 2)
      .map((parts) => {
        let at = from;
        return {
          dir,
          kids: parts.map((k): Tree => {
            const leaves = Array.from({ length: k }, (_, j) => ({ i: at + j }));
            at += k;
            return k === 1 ? leaves[0] : { dir: dir === "h" ? "v" : "h", kids: leaves };
          }),
        };
      });
  for (const dir of ["h", "v"] as const) {
    const other = dir === "h" ? "v" : "h";
    out.push(...bands(0, n, dir, 4));
    // Ảnh lớn đứng đầu hoặc đứng cuối, phần còn lại là một khối
    for (const sub of bands(1, n - 1, other, 3)) out.push({ dir, kids: [{ i: 0 }, sub] });
    for (const sub of bands(0, n - 1, other, 3)) out.push({ dir, kids: [sub, { i: n - 1 }] });
  }
  return out;
}

const treeCache = new Map<number, Tree[]>();
function treesFor(n: number): Tree[] {
  const hit = treeCache.get(n);
  if (hit) return hit;
  const list = n <= 5 ? [...fullTrees(0, n, "h"), ...fullTrees(0, n, "v")] : bandTrees(n);
  treeCache.set(n, list);
  return list;
}

/** Các thứ tự ảnh để thử: ít ảnh thì mọi hoán vị, nhiều ảnh thì thứ tự gốc và đưa từng ảnh lên đầu / xuống cuối */
function orders(n: number): number[][] {
  const base = Array.from({ length: n }, (_, i) => i);
  if (n <= 4) {
    const out: number[][] = [];
    const walk = (left: number[], acc: number[]) => {
      if (!left.length) out.push(acc);
      left.forEach((v, i) => walk([...left.slice(0, i), ...left.slice(i + 1)], [...acc, v]));
    };
    walk(base, []);
    return out;
  }
  const seen = new Set<string>();
  const out: number[][] = [];
  const add = (o: number[]) => {
    const k = o.join();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(o);
    }
  };
  add(base);
  for (const i of base) {
    const rest = base.filter((x) => x !== i);
    add([i, ...rest]);
    add([...rest, i]);
  }
  return out;
}

/** Phần ảnh mất khi khung tỉ lệ `box` cắt ảnh tỉ lệ `photo` */
export const cropOf = (photo: number, box: number) => 1 - Math.min(photo / box, box / photo);

/** Khung có cắt phạm vào khuôn mặt không: 0 = mặt nằm trọn, 1 = mất hết */
function faceLoss(p: CollagePhoto, box: number): number {
  if (!p.face) return 0;
  const [x0, y0, x1, y1] = p.face;
  const seenW = Math.min(1, box / p.ratio);
  const seenH = Math.min(1, p.ratio / box);
  return Math.max(0, x1 - x0 - seenW) / Math.max(0.01, x1 - x0) + Math.max(0, y1 - y0 - seenH) / Math.max(0.01, y1 - y0);
}

/**
 * Điểm lấy nét (object-position, %) để khung `box` giữ mặt ở giữa phần hiện ra. Chưa biết mặt: ảnh bị cắt trên dưới thì giữ
 * phần trên (người thường ở nửa trên), cắt hai bên thì giữ giữa.
 */
export function focusOf(p: CollagePhoto, box: number): [number, number] {
  const [x0, y0, x1, y1] = p.face ?? [0.5, 0.36, 0.5, 0.36];
  const pos = (center: number, seen: number) => (seen >= 0.999 ? 50 : Math.round(Math.min(1, Math.max(0, (center - seen / 2) / (1 - seen))) * 100));
  return [pos((x0 + x1) / 2, Math.min(1, box / p.ratio)), pos((y0 + y1) / 2, Math.min(1, p.ratio / box))];
}

/** Điểm cân đối: ô nhỏ nhất không quá bé, không ô nào dẹt như dải băng */
function balance(boxes: Box[], ratio: number): number {
  const n = boxes.length;
  const areas = boxes.map((b) => (b[2] * b[3]) / 10000);
  const total = areas.reduce((a, b) => a + b, 0);
  const min = Math.min(...areas) / (total / n);
  const side = Math.min(...boxes.map((b) => Math.min(b[2] * ratio, b[3]) / (Math.min(1, ratio) * 100)));
  return Math.max(0, 0.42 - min) * 1.6 + Math.max(0, 0.24 - side) * 5;
}

/** Đặt nội dung tỉ lệ `a` vào giữa khung tỉ lệ `R`, chừa lề `m` (% bề ngang khung) */
function fitIn(a: number, R: number, m: number): [number, number, number, number] {
  const mw = m;
  const mh = m * R;
  const maxW = 100 - 2 * mw;
  const maxH = 100 - 2 * mh;
  // Đổi về cùng đơn vị: cao tính theo % bề ngang là h / R
  const w = Math.min(maxW, (maxH / R) * a);
  const h = (w / a) * R;
  return [(100 - w) / 2, (100 - h) / 2, w, h];
}

const round = (b: Box): Box => b.map((v) => Math.round(v * 100) / 100) as Box;
/** Hai bố cục trông như nhau (mọi ô lệch dưới 6%) thì chỉ giữ một */
const similar = (a: Arrangement, b: Arrangement) => {
  if (a.kind !== b.kind || Math.abs(Math.log(a.ratio / b.ratio)) > 0.1) return false;
  const key = (x: Arrangement) => [...x.boxes].sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const B = key(b);
  return key(a).every((box, i) => [0, 1, 2, 3].every((k) => Math.abs(box[k] - B[i][k]) < 6));
};

export type SuggestOptions = {
  /** Tỉ lệ khung cố định; bỏ trống = khung tự co theo ảnh, không cắt tấm nào */
  ratio?: number;
  /** Lề quanh nội dung (% bề ngang) khi khung cố định; 0 = cho phép tràn kín khung */
  margin?: number;
  /** Cho cắt tối đa bao nhiêu để lấp khung (phần còn lại để lề) */
  maxCrop?: number;
  /** Chỉ lấy một số kiểu */
  kinds?: CollageKind[];
  /** Số gợi ý trả về */
  take?: number;
};

const TILTS = [-3.2, 2.4, -1.6, 3, -2.4, 1.8, -3, 2.2, -1.8];

/** Ảnh lớn một bên, các ảnh nhỏ viền trắng thành cột (khung ngang) hoặc hàng (khung dọc) đè nhẹ lên mép ảnh lớn */
function stacked(photos: CollagePhoto[], order: number[], ratio: number | undefined): Omit<Arrangement, "score" | "sig"> | null {
  const [main, ...rest] = order.map((i) => photos[i]);
  const R = ratio ?? (main.ratio >= 1 ? 1 : 0.8);
  // Tính trong hệ rộng R × cao 1
  const wide = R >= 1;
  const pad = 0.06 * Math.min(R, 1);
  const W = R - 2 * pad;
  const H = 1 - 2 * pad;
  let mw: number, mh: number;
  if (wide) {
    mh = H;
    mw = Math.min(W * 0.7, mh * main.ratio);
    mh = Math.min(mh, mw / Math.min(main.ratio, mw / (H * 0.72)));
  } else {
    mw = W;
    mh = Math.min(H * 0.72, mw / main.ratio);
  }
  const over = 0.07 * (wide ? W : H);
  const gap = 0.03 * Math.min(R, 1);
  // Khối ảnh nhỏ: cột thì cùng bề rộng, hàng thì cùng chiều cao
  const room = wide ? W - mw + over : H - mh + over;
  const long = (wide ? H : W) * 0.92;
  const free = long - gap * (rest.length - 1);
  const size = wide ? Math.min(room, free / rest.reduce((s, p) => s + 1 / p.ratio, 0)) : Math.min(room, free / rest.reduce((s, p) => s + p.ratio, 0));
  if (size < 0.28 * Math.min(W, H)) return null;
  const used = wide ? mw - over + size : mh - over + size;
  const off = ((wide ? W : H) - used) / 2;
  const mx = pad + (wide ? off : (W - mw) / 2);
  const my = pad + (wide ? (H - mh) / 2 : off);
  const boxes: Box[] = [[(mx / R) * 100, my * 100, (mw / R) * 100, mh * 100, 0]];
  const span = rest.reduce((s, p) => s + (wide ? size / p.ratio : size * p.ratio), 0) + gap * (rest.length - 1);
  let at = wide ? pad + (H - span) * 0.6 : pad + (W - span) * 0.6;
  for (const p of rest) {
    const w = wide ? size : size * p.ratio;
    const h = wide ? size / p.ratio : size;
    const x = wide ? mx + mw - over : at;
    const y = wide ? at : my + mh - over;
    boxes.push([(x / R) * 100, y * 100, (w / R) * 100, h * 100, 0]);
    at += (wide ? h : w) + gap;
  }
  return { kind: "stack", ratio: R, boxes: boxes.map(round), ids: order.map((i) => photos[i].id), crop: cropOf(main.ratio, mw / mh) };
}

/**
 * Gợi ý bố cục cho bộ ảnh, hợp nhất đứng đầu, các gợi ý khác nhau rõ rệt. Cùng đầu vào luôn ra cùng kết quả.
 */
export function suggestCollages(photos: CollagePhoto[], opts: SuggestOptions = {}): Arrangement[] {
  const n = photos.length;
  const { ratio: R, margin = 0, maxCrop = 0.16, take = 12 } = opts;
  const kinds = opts.kinds ?? ["grid", "polaroid", "stack"];
  if (n === 0) return [];
  if (n === 1) {
    const ratio = R ?? photos[0].ratio;
    const [x, y, w, h] = fitIn(photos[0].ratio, ratio, margin);
    return [{ sig: "one", kind: "grid", ratio, boxes: [round([x, y, w, h, 0])], ids: [photos[0].id], crop: 0, score: 0 }];
  }
  const found: Arrangement[] = [];
  const trees = treesFor(Math.min(n, COLLAGE_MAX));
  const list = photos.slice(0, COLLAGE_MAX);

  const grid = (kind: "grid" | "polaroid", perm: number[]) => {
    const ps = perm.map((i) => list[i]);
    const r = ps.map((p) => p.ratio * (kind === "polaroid" ? POLAROID_K : 1));
    for (const t of trees) {
      const natural = aspect(t, r);
      // Khung tự do: giữ trong khoảng dễ xem, không thành dải băng
      let content = natural;
      let crop = 0;
      let ratio = R ?? Math.min(2.4, Math.max(0.5, natural));
      let m = kind === "polaroid" ? Math.max(margin, 5) : margin;
      if (kind === "polaroid" && R === undefined) ratio = Math.min(2.2, Math.max(0.6, natural));
      if (kind === "grid") {
        const inner = R === undefined ? ratio : (100 - 2 * m) / (100 / R - 2 * m);
        // Co giãn cả khối về khung: mọi ảnh bị cắt cùng một phần, tối đa maxCrop
        const k = Math.min(1 / (1 - maxCrop), Math.max(1 - maxCrop, inner / natural));
        content = natural * k;
        crop = 1 - Math.min(k, 1 / k);
        if (R === undefined && Math.abs(ratio - natural) < 0.001) m = 0;
      }
      const [x, y, w, h] = fitIn(content, ratio, m);
      const boxes: Box[] = [];
      place(t, r, x, y, w, h, boxes);
      const faces = ps.reduce((s, p, i) => s + faceLoss(p, (boxes[i][2] / boxes[i][3]) * ratio), 0);
      const empty = 1 - (w * h) / 10000;
      // Giữ thứ tự chụp khi các bố cục ngang điểm
      const disorder = perm.reduce((s, v, i) => s + Math.abs(v - i), 0) / (n * n);
      const odd = R === undefined ? Math.abs(Math.log(natural / (natural >= 1 ? 1.4 : 0.8))) * 0.35 : 0;
      const score = crop * 2.2 + faces * 2 + balance(boxes, ratio) + empty * 0.9 + disorder * 0.25 + odd;
      found.push({ sig: `${kind}:${shape(t)}:${perm.join("")}`, kind, ratio, boxes, ids: ps.map((p) => p.id), crop, score });
    }
  };
  const perms = orders(list.length);
  if (kinds.includes("grid")) for (const p of perms) grid("grid", p);
  const grids = pickDistinct(found, take);

  const extras: Arrangement[] = [];
  if (kinds.includes("stack") && n <= 4) {
    found.length = 0;
    for (const p of perms) {
      const s = stacked(list, p, R);
      if (!s) continue;
      const disorder = p.reduce((a, v, i) => a + Math.abs(v - i), 0) / (n * n);
      found.push({ ...s, sig: `stack:${p.join("")}`, score: s.crop * 2 + disorder * 0.3 + Math.max(0, 0.5 - s.boxes[0][2] / 100) });
    }
    extras.push(...pickDistinct(found, 2));
  }
  if (kinds.includes("polaroid") && n <= 6) {
    found.length = 0;
    for (const p of n <= 4 ? perms : perms.slice(0, 1)) grid("polaroid", p);
    extras.push(
      ...pickDistinct(found, 2).map((a) => ({
        ...a,
        boxes: a.boxes.map(([x, y, w, h], i): Box => [x + w * 0.015, y + h * 0.015, w * 0.97, h * 0.97, TILTS[i % TILTS.length]]),
      })),
    );
  }
  if (!grids.length) return extras.slice(0, take).map((a) => ({ ...a, boxes: a.boxes.map(round) }));
  // Xen vài kiểu lạ sau ba lưới đẹp nhất để nhìn là thấy khác nhau
  const mixed = [...grids.slice(0, 3), ...extras, ...grids.slice(3)].slice(0, take);
  return mixed.map((a) => ({ ...a, boxes: a.boxes.map(round) }));
}

function pickDistinct(list: Arrangement[], take: number): Arrangement[] {
  const sorted = [...list].sort((a, b) => a.score - b.score || (a.sig < b.sig ? -1 : 1));
  const out: Arrangement[] = [];
  const best = sorted[0]?.score ?? 0;
  // Cùng một kiểu chia chỉ đổi chỗ ảnh: tối đa hai, để danh sách gợi ý đủ kiểu khác nhau
  const perShape = new Map<string, number>();
  for (const a of sorted) {
    const key = a.sig.slice(0, a.sig.lastIndexOf(":"));
    const used = perShape.get(key) ?? 0;
    if (used >= 2) continue;
    if (out.length >= take) break;
    // Kém hẳn bố cục tốt nhất thì thôi, thà ít gợi ý mà cái nào cũng đẹp
    if (out.length >= 4 && a.score > best + 0.9) break;
    if (out.some((b) => similar(a, b))) continue;
    out.push(a);
    perShape.set(key, used + 1);
  }
  return out;
}

/** Chừa khe giữa các ô của bố cục lưới: `gap` theo % bề ngang khung, mọi khe và lề ngoài bằng nhau */
export function withGap(boxes: Box[], ratio: number, gap: number): Box[] {
  if (!gap) return boxes;
  const gx = gap;
  const gy = gap * ratio;
  // Thu cả khối vào nửa khe để lề ngoài bằng khe trong
  const sx = (100 - gx) / 100;
  const sy = (100 - gy) / 100;
  return boxes.map(([x, y, w, h, r]) => [gx / 2 + x * sx + gx / 2, gy / 2 + y * sy + gy / 2, Math.max(1, w * sx - gx), Math.max(1, h * sy - gy), r]);
}

/* ── Chọn giúp ảnh nào đi với nhau ── */

export type ShotInfo = CollagePhoto & {
  /** Giờ chụp (ms), null nếu file không ghi */
  time?: number | null;
  /** Ảnh lỗi / gần trùng (bộ lọc ảnh): không đưa vào gợi ý */
  skip?: boolean;
};

const SCENE_GAP_MS = 12 * 60_000;

/** Chia ảnh (đã theo thứ tự chụp) thành các cảnh: cách nhau quá 12 phút là sang cảnh mới; không có giờ thì là một cảnh dài */
export function scenesOf<T extends ShotInfo>(shots: T[]): T[][] {
  const out: T[][] = [];
  let last: number | null = null;
  for (const s of shots) {
    if (s.skip) continue;
    const t = s.time ?? null;
    if (!out.length || (t !== null && last !== null && Math.abs(t - last) > SCENE_GAP_MS)) out.push([]);
    out[out.length - 1].push(s);
    if (t !== null) last = t;
  }
  return out;
}

/**
 * Gợi ý các nhóm 3–5 ảnh cùng cảnh hợp để ghép: trong mỗi cảnh thử các cỡ nhóm liền nhau, lấy cỡ có bố cục điểm tốt nhất.
 */
export function suggestGroups<T extends ShotInfo>(shots: T[], max = 8): T[][] {
  const groups: { ids: T[]; score: number; at: number }[] = [];
  let at = 0;
  for (const scene of scenesOf(shots)) {
    let i = 0;
    while (scene.length - i >= 2 && groups.length < max * 3) {
      let best: { k: number; score: number } | null = null;
      for (const k of [4, 3, 5, 2]) {
        if (scene.length - i < k) continue;
        const a = suggestCollages(scene.slice(i, i + k), { take: 1, kinds: ["grid"] })[0];
        const score = a.score + (k === 2 ? 0.25 : 0);
        if (!best || score < best.score - 0.03) best = { k, score };
      }
      if (!best) break;
      groups.push({ ids: scene.slice(i, i + best.k), score: best.score, at: at++ });
      i += best.k;
    }
  }
  // Nhiều nhóm quá thì rải đều cả album thay vì dồn vào đầu buổi
  if (groups.length <= max) return groups.map((g) => g.ids);
  return Array.from({ length: max }, (_, i) => {
    const part = groups.slice(Math.floor((i * groups.length) / max), Math.floor(((i + 1) * groups.length) / max));
    return part.reduce((a, b) => (b.score < a.score ? b : a)).ids;
  });
}

/** Một trang trình chiếu: các ảnh và chỗ của chúng trên màn tỉ lệ `ratio` */
export type AutoPage = { ids: string[]; boxes: Box[]; kind: CollageKind };

/** Nhịp số ảnh mỗi trang khi tự ghép: xen ảnh đơn với trang nhiều ảnh cho đỡ đều */
const RHYTHM = [1, 3, 2, 1, 4, 2, 3, 1, 5, 2];

/** Bố cục cho một trang chiếu tỉ lệ `ratio`: lề mỏng, hầu như không cắt ảnh */
export function pageLayouts(photos: CollagePhoto[], ratio: number, take = 10): Arrangement[] {
  if (photos.length === 1) return suggestCollages(photos, { ratio, margin: 4 });
  return suggestCollages(photos, { ratio, margin: 3, maxCrop: 0.12, take }).map((a) => (a.kind === "grid" ? { ...a, boxes: withGapInside(a.boxes, ratio, 1.1) } : a));
}

/** Khe giữa các ô mà không đụng lề ngoài khối (lề đã tính sẵn) */
function withGapInside(boxes: Box[], ratio: number, gap: number): Box[] {
  const gx = gap / 2;
  const gy = (gap * ratio) / 2;
  return boxes.map(([x, y, w, h, r]) => round([x + gx, y + gy, w - 2 * gx, h - 2 * gy, r]));
}

/**
 * Tự ghép cả buổi chiếu: giữ thứ tự ảnh, mỗi trang 1–5 ảnh theo nhịp, chọn cỡ nhóm lấp màn đẹp nhất quanh nhịp đó
 * (ảnh dọc không đứng lẻ trên màn ngang, ảnh ngang không đứng lẻ trên màn dọc).
 */
export function autoPages(shots: ShotInfo[], ratio: number): AutoPage[] {
  const pages: AutoPage[] = [];
  let beat = 0;
  for (const scene of scenesOf(shots)) {
    let i = 0;
    while (i < scene.length) {
      const left = scene.length - i;
      const want = RHYTHM[beat++ % RHYTHM.length];
      const sizes = [...new Set([want, want + 1, want - 1, 2, 3])].filter((k) => k >= 1 && k <= Math.min(5, left));
      if (!sizes.length) sizes.push(left);
      let best: { a: Arrangement; score: number } | null = null;
      for (const k of sizes) {
        // Đừng để dư đúng một ảnh lẻ không hợp khung ở cuối cảnh
        const tail = left - k === 1 && cropOf(scene[scene.length - 1].ratio, ratio) > 0.3 ? 0.4 : 0;
        const a = pageLayouts(scene.slice(i, i + k), ratio, 3)[beat % 3 === 0 && k > 1 ? 1 : 0] ?? pageLayouts(scene.slice(i, i + k), ratio, 1)[0];
        const covered = a.boxes.reduce((s, b) => s + b[2] * b[3], 0) / 10000;
        const score = (1 - Math.min(1, covered)) * 1.4 + Math.abs(k - want) * 0.16 + tail;
        if (!best || score < best.score) best = { a, score };
      }
      pages.push({ ids: best!.a.ids, boxes: best!.a.boxes, kind: best!.a.kind });
      i += best!.a.ids.length;
    }
  }
  return pages;
}

/** Đọc danh sách ô từ dữ liệu lưu / trình duyệt gửi; null nếu hỏng hoặc sai số ô */
export function readBoxes(raw: unknown, count: number): Box[] | null {
  if (!Array.isArray(raw) || raw.length !== count) return null;
  const out: Box[] = [];
  for (const b of raw) {
    if (!Array.isArray(b) || b.length < 4) return null;
    const v = [b[0], b[1], b[2], b[3], b[4] ?? 0];
    if (!v.every((x) => typeof x === "number" && Number.isFinite(x))) return null;
    const c = (x: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, x)) * 100) / 100;
    out.push([c(v[0], -10, 100), c(v[1], -10, 100), c(v[2], 2, 110), c(v[3], 2, 110), c(v[4], -15, 15)]);
  }
  return out;
}
