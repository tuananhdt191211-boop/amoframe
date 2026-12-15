import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "scripts/furniture-gen");
const SPRITES_DIR = path.join(ROOT, "public/game/sprites");

const furnSrc = fs.readFileSync(path.join(ROOT, "src/game/data/furniture.ts"), "utf8");
const transpiled = ts.transpileModule(furnSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const sandbox = { exports: {}, module: { exports: {} }, require };
sandbox.module.exports = sandbox.exports;
vm.runInNewContext(transpiled, sandbox);
const mod = sandbox.module.exports;
const FURNITURE_LIST = mod.FURNITURE_LIST;
const WORLD_COLLECTIONS = mod.WORLD_COLLECTIONS;

const TWO_ANGLE_STYLES = new Set([
  "chair",
  "chair_cushion",
  "chair_vip",
  "sofa_booth",
  "lounge",
  "stove",
  "stove_pro",
  "counter",
  "fridge",
  "bookshelf",
  "fireplace",
  "toilet",
  "jukebox",
  "stair",
  "stage_vip",
  "trash",
]);

const COLLECTION_PROMPT = {
  base: "warm cozy classic handcrafted restaurant style",
  vip: "ultra-luxury royal grand hotel style with gleaming gold trim, polished marble and velvet",
  viet: "Vietnamese Hoi An ancient town style, warm dark teak wood, antique brass details, crimson lacquer and subtle lotus carvings",
  jp: "Japanese Kyoto zen izakaya style, dark cedar wood, cream shoji paper and soft sakura pink accents",
  kr: "Korean traditional Hanok style, warm chestnut wood, celadon sage ceramic and traditional wooden lattice",
  cn: "Imperial Chinese heritage restaurant style, deep vermilion red lacquer, carved rosewood and golden cloud accents",
  thai: "Tropical Thai boutique style, carved teakwood, turquoise-mint silk fabric and subtle antique gold trim",
  eu: "Parisian and Italian classic bistro style, rich walnut wood, cream marble and antique brass hardware",
  med: "Greek Santorini Mediterranean style, crisp whitewashed stone, Aegean cobalt blue and sky-blue mosaic tiles",
  us: "1950s American retro diner style, glossy cherry-red vinyl, mint-teal enamel and polished chrome trim",
  nordic: "Scandinavian Nordic minimalist style, pale ash wood, matte slate grey, crisp white and sage green accents",
  egypt: "Ancient Egyptian and Arabian luxury style, carved sandstone gold, warm cedar and turquoise mosaic inlay",
  tropical: "Tropical island beach resort style, woven rattan and bamboo, ocean-teal painted wood and warm coral fabric",
  royal: "European Royal Palace style, deep royal purple velvet, ornate gilded gold leaf and white marble",
};

// Mo ta rieng chinh xac theo tung ID goc (tranh nham cong nang khi chung style)
const EXACT_ID_PROMPT = {
  stove_basic: "compact 1x1 classic restaurant gas cooking stove range with 4 top burners, front control knobs and glowing warm oven door",
  stove_pro: "1x1 professional commercial stainless steel chef stove range with heavy wok burners, metal backsplash shelf and front control dials",
  stove_gold: "1x1 luxury golden-plated royal chef cooking stove with ornate brass knobs, dual high-flame burners and glowing oven",
  counter_wood: "2x1 wide rustic warm wooden restaurant food serving counter with flat display countertop and paneled wooden front",
  counter_marble: "2x1 wide polished white-grey marble restaurant food serving counter with clean flat serving top and fluted stone front",
  counter_vip: "2x1 wide luxury golden-trimmed cream buffet serving counter with low glass rim and ornate carved front panels",
  table_wood: "1x1 compact square warm wooden 4-legged restaurant dining table with clean wood grain tabletop",
  table_round: "1x1 compact round wooden pedestal dining table draped with a soft pastel pink tablecloth",
  table_vip: "2x1 wide rectangular formal banquet dining table with crisp white tablecloth and subtle golden border",
  table_marble: "1x1 square polished white marble dining table with sleek brass frame legs",
  chair_wood: "1x1 simple wooden 4-legged dining chair with vertical slatted backrest",
  chair_cushion: "1x1 warm wooden dining chair with plush cream padded seat and backrest cushion",
  chair_vip: "1x1 ornate upholstered VIP wooden dining armchair with thick padded cushion and curved armrests",
  chair_velvet: "1x1 royal deep crimson velvet upholstered dining chair with gilded golden legs",
  sofa_vip_booth: "1x1 plush high-back tufted restaurant booth sofa seat with warm wooden base",
  trash_bin: "1x1 compact stainless-steel restaurant kitchen flip-top trash waste bin with foot pedal (ONLY a trash bin, NOT a sink, NOT a toilet)",
  toilet_stall: "1x1 clean white ceramic flushing restroom toilet unit with cistern tank and chrome flush lever on a neat small tile plinth (ONLY a toilet, NO sink attached)",
  staff_lounge: "2x1 wide cozy upholstered staff break-room sofa couch with soft pillows (sofa for resting)",
  staff_bed: "2x1 wide neat single wooden staff nap daybed with soft white mattress, folded blanket and pillow (bed for resting, NOT a sofa)",
  decor_jukebox: "1x1 vintage glowing 1950s neon music jukebox with illuminated rainbow arch and speaker grille",
  stair_wood: "2x2 square indoor wooden grand staircase with steps and sturdy wooden handrails going up to the second floor",
  bookshelf_wood: "2x1 wide warm wooden restaurant display bookcase cabinet stocked with cookbooks, ceramic bowls and spice jars",
  fireplace_brick: "2x1 wide cozy red-brick indoor hearth fireplace with glowing burning wood logs inside and wooden mantelpiece",
  fridge_drink_red: "1x1 upright retro glossy cherry-red glass-door beverage display refrigerator stocked with colorful drink bottles",
  stage_idol_vip: "2x2 elevated VIP live music performance stage platform with starry arch backdrop, spotlights and microphone stand",
  plant_pot: "1x1 lush green leafy indoor potted plant in a warm terracotta clay planter pot",
  decor_bonsai: "1x1 miniature sculpted Japanese green bonsai tree in a shallow ceramic bonsai planter",
  palm_pot: "1x1 tall indoor tropical palm tree with wide green fronds in a decorative ceramic pot",
  peach_blossom_lucky: "1x1 Vietnamese Tet blooming pink peach blossom ornamental tree in an ornate red-and-gold ceramic pot",
  lamp_stand: "1x1 tall standing floor lamp with slender wooden stand and glowing warm cream fabric lampshade",
  decor_lantern: "1x1 standing decorative warm glowing wooden restaurant lantern pillar",
  painting_wall: "framed decorative landscape oil painting hanging flat on a slanted isometric wall (WALL ART ONLY, flat frame, NO floor stand, NO carpet)",
  window_wall: "wooden-framed glass restaurant window with open louvered shutters and flower sill mounted flat on a slanted isometric wall (WALL WINDOW ONLY, NO floor carpet, NO microphone)",
  decor_neon_sign: "glowing colorful retro neon restaurant sign shaped like a steaming coffee cup and star mounted flat on a slanted isometric wall (WALL NEON SIGN ONLY, NO floor stand)",
  entertainer_mat: "2x1 flat ornate red-and-gold woven stage carpet rug lying completely flat on the floor with a slim standing vintage microphone on it (FLOOR CARPET MAT ONLY, NO window, NO wall)",
  decor_aquarium: "2x1 wide illuminated rectangular glass aquarium fish tank with sparkling blue water, colorful fish and coral on a wooden cabinet base",
  divider_shoji: "1x1 upright wooden Japanese shoji privacy screen room divider with cream lattice paper panels",
  fence_wood_low: "1x1 low wooden balustrade railing fence segment with two vertical end posts",
  pillar_stone: "1x1 tall carved cream stone architectural decorative column pillar with sculpted base and capital",
  hedge_outdoor: "1x1 neatly trimmed rectangular green ornamental boxwood garden hedge in a low wooden planter box",
  decor_fountain_mini: "1x1 compact tiered stone mini indoor water fountain with sparkling blue water basin",
  fountain_crystal: "2x2 grand luxury multi-tier crystal and white marble indoor water fountain with glowing blue cascading water",
  trophy_golden_chef: "1x1 gleaming golden chef culinary award trophy cup displayed on a polished wooden pedestal",
  statue_lucky_cat: "1x1 cute Japanese ceramic Maneki-neko lucky beckoning cat statue with raised paw, red collar and gold coin on a cushion pedestal",
  vip_piano_gem: "2x2 royal glossy black-and-gold grand piano with bench standing on a red velvet carpeted stage platform",
  vip_koi_pond_gem: "2x2 Japanese indoor stone koi fish pond with miniature arched wooden bridge, lily pads and bright orange koi fish",
  vip_wine_tower_gem: "2x1 wide luxury illuminated crystal wine cellar display cabinet stacked with vintage wine bottles",
  vip_bar_counter_gem: "2x1 wide royal cocktail bar serving counter with backlit crystal shelves and gilded golden trim",
};

// Mo ta theo tung archetype cho 360 mon thuoc 12 bo suu tap the gioi
const ARCH_STYLE_PROMPT = {
  stove: "1x1 commercial restaurant cooking stove range with burners, front control knobs and oven door",
  stove_pro: "1x1 high-speed professional stainless-steel chef cooking station with wok burners, hood shelf and front dials",
  counter: "2x1 wide restaurant food serving buffet counter with flat display countertop and decorative front panel",
  table_square: "1x1 square 4-legged restaurant dining table with neatly styled tabletop",
  table_round: "1x1 round pedestal restaurant dining table with elegant tabletop",
  table_long: "2x1 wide rectangular banquet dining table",
  chair: "1x1 single wooden dining chair with backrest and four legs",
  chair_cushion: "1x1 wooden dining chair with padded seat cushion",
  chair_vip: "1x1 ornate upholstered VIP dining armchair with armrests and plush cushion",
  sofa_booth: "1x1 plush high-back tufted restaurant booth sofa chair",
  trash: "1x1 compact restaurant kitchen dishwashing sink cabinet with steel basin, faucet and lower cabinet doors",
  plant: "1x1 lush indoor potted ornamental plant in a decorative planter pot",
  palm: "1x1 tall indoor tropical palm tree in a decorative ceramic planter",
  peach_tree: "1x1 ornamental blooming regional blossom tree in a decorative ceremonial planter pot",
  hedge: "1x1 neatly trimmed rectangular green ornamental garden hedge in a low planter box",
  lamp: "1x1 tall standing floor lamp with warm glowing lampshade",
  lantern: "1x1 decorative standing restaurant lantern post with warm glowing light",
  painting: "framed decorative regional wall art painting hanging flat on a slanted isometric wall (WALL ART ONLY, NO floor stand)",
  window: "framed restaurant glass window with shutters mounted flat on a slanted isometric wall (WALL WINDOW ONLY)",
  toilet: "1x1 neat ceramic restroom toilet unit with cistern tank and chrome flush",
  lounge: "2x1 wide cozy staff break lounge sofa bench with soft pillows",
  mat: "2x1 flat decorative patterned performance carpet rug lying flat on the floor with a slim microphone stand (FLOOR RUG ONLY, NO wall, NO window)",
  jukebox: "1x1 vintage glowing music jukebox with neon arch and speaker grille",
  aquarium: "2x1 wide illuminated rectangular glass aquarium fish tank with colorful fish and coral on cabinet base",
  stair: "2x2 square indoor staircase with steps and handrails going up to the second floor",
  divider: "1x1 upright decorative room divider privacy screen panel",
  fence: "1x1 low ornamental balustrade railing fence segment with end posts",
  pillar: "1x1 tall decorative architectural column pillar with base and capital",
  bookshelf: "2x1 wide display shelving cabinet filled with ceramics, books and decorative jars",
  fireplace: "2x1 wide cozy indoor hearth fireplace with glowing fire logs inside and mantle shelf",
  fridge: "1x1 upright glass-door beverage display refrigerator stocked with colorful drink bottles",
  fountain: "2x2 grand tiered decorative indoor water fountain with sparkling blue water",
  trophy: "1x1 ornate iconic decorative statue displayed on a sleek pedestal",
  stage_vip: "2x2 elevated VIP live music performance stage platform with grand musical instrument and spotlights",
};

const MASTER_STYLE =
  "cozy 2D stylized isometric restaurant tycoon game asset (Restaurant City / Cafe Land style), " +
  "crisp clean dark-brown outline (#3f2e21), soft warm hand-painted cel shading, exact 2:1 dimetric isometric projection, " +
  "isolated on solid pure white #FFFFFF background, NO floor cast shadows, NO text, NO labels, NO watermark, NO grid lines, NO borders";

function functionLabelOf(item) {
  if (item.mount === "wall") return "Treo tường sau";
  switch (item.kind) {
    case "stove": return `Bếp nấu ăn (${item.cookSpeed ? `tốc độ ${Math.round((1 / item.cookSpeed) * 100)}%` : "nấu món"})`;
    case "counter": return `Quầy bày món (${item.capacity ?? 2} suất)`;
    case "table": return "Bàn khách ngồi ăn";
    case "chair": return "Ghế / Sofa khách ngồi";
    case "trash": return item.id === "trash_bin" ? "Thùng rác bếp" : "Bồn rửa & vệ sinh";
    case "rest": return item.id === "staff_bed" ? "Giường nghỉ nhân viên" : "Ghế nghỉ nhân viên";
    case "stage": return item.style === "mat" ? "Thảm hoạt náo (trải sàn)" : "Sân khấu VIP (2×2)";
    default: return item.style === "toilet" ? "Nhà vệ sinh" : "Đồ trang trí";
  }
}

function describeItem(item) {
  const colKey = item.collection || (item.id.startsWith("vip_") ? "vip" : "base");
  const colStyle = COLLECTION_PROMPT[colKey] || COLLECTION_PROMPT.base;
  const colorHint = item.colors
    ? `palette: primary ${item.colors.main}, highlight ${item.colors.top}, accent ${item.colors.accent}`
    : "";

  if (EXACT_ID_PROMPT[item.id]) {
    const orient =
      item.mount === "wall"
        ? "slanted flat along an isometric top-left to bottom-right wall plane"
        : item.w !== item.h
          ? "long side strictly aligned along the isometric top-left to bottom-right diagonal axis"
          : "";
    return [EXACT_ID_PROMPT[item.id], orient, colKey !== "base" ? colStyle : "", colorHint].filter(Boolean).join(", ");
  }

  const baseDesc = ARCH_STYLE_PROMPT[item.style] || `${item.style} restaurant furniture`;
  const orient =
    item.mount === "wall"
      ? "slanted flat along an isometric top-left to bottom-right wall plane"
      : item.w !== item.h
        ? "long side strictly aligned along the isometric top-left to bottom-right diagonal axis"
        : "";
  return [baseDesc, orient, colStyle, colorHint].filter(Boolean).join(", ");
}

function buildSinglePrompt(item, needTwo) {
  const desc = describeItem(item);
  if (item.mount === "wall") {
    return (
      `Single isolated isometric wall-mounted restaurant decor asset, ${MASTER_STYLE}. ` +
      `Object: ${desc}. Centered cleanly with generous white margin on all sides.`
    );
  }
  if (!needTwo) {
    return (
      `Single isolated isometric restaurant furniture game asset, ${MASTER_STYLE}. ` +
      `FRONT 3/4 isometric view facing bottom-left of ${desc}. Centered cleanly with generous white padding.`
    );
  }
  return (
    `1x2 horizontal turnaround sprite pair (side-by-side) of ONE single isometric restaurant furniture item in two rotation angles, ${MASTER_STYLE}. ` +
    `LEFT HALF: FRONT 3/4 isometric view facing bottom-left of ${desc}. ` +
    `RIGHT HALF: REAR/BACK 3/4 isometric view facing top-left of the EXACT SAME object (showing its backside, identical design, colors, materials and proportions). ` +
    `Generous pure white gap separating the left and right views.`
  );
}

const colMeta = new Map([
  ["base", { id: "base", name: "Cơ bản & Nội thất gốc" }],
  ["vip", { id: "vip", name: "Độc quyền Kim Cương (VIP)" }],
  ...WORLD_COLLECTIONS.map((c) => [c.id, { id: c.id, name: c.name }]),
]);

const items = [];
const groups = new Map();
for (const key of colMeta.keys()) {
  groups.set(key, { wall: [], twoAngle: [], oneAngle: [] });
}

for (const item of FURNITURE_LIST) {
  // Bo qua cua chinh (ve 3D dong theo tab Mat tien)
  if (item.kind === "door") continue;
  const colKey = item.collection || (item.id.startsWith("vip_") ? "vip" : "base");
  if (!groups.has(colKey)) groups.set(colKey, { wall: [], twoAngle: [], oneAngle: [] });
  const isWall = item.mount === "wall";
  const needTwo = !isWall && TWO_ANGLE_STYLES.has(item.style);
  const colName = colMeta.get(colKey)?.name || colKey;
  const fnLabel = functionLabelOf(item);
  const descEn = describeItem(item);

  const entry = {
    id: item.id,
    name: item.name,
    description: item.description || "",
    kind: item.kind,
    style: item.style,
    mount: item.mount || "floor",
    w: item.w,
    h: item.h,
    collection: colKey,
    collectionName: colName,
    colors: item.colors,
    functionLabel: fnLabel,
    needTwo,
    expectedLayout: needTwo ? "1x2" : "1x1",
    descEn,
    singlePrompt: buildSinglePrompt(item, needTwo),
    frontFile: `${item.id}.webp`,
    backFile: needTwo ? `${item.id}_back.webp` : null,
  };
  items.push(entry);

  const g = groups.get(colKey);
  if (isWall) g.wall.push(entry);
  else if (needTwo) g.twoAngle.push(entry);
  else g.oneAngle.push(entry);
}

// Xep tam 2x2 sach: TACH RIENG do tuong vs do san 2-goc vs do san 1-goc
const sheets = [];
let idx = 1;
const pad3 = (n) => String(n).padStart(3, "0");

for (const [colKey, g] of groups.entries()) {
  const colName = colMeta.get(colKey)?.name || colKey;

  // 1. Do san 2-goc (2 mon / tam 2x2, hoac 1 mon / tam 1x2)
  for (let i = 0; i < g.twoAngle.length; i += 2) {
    const a = g.twoAngle[i];
    const b = g.twoAngle[i + 1] || null;
    const sheetId = `s${pad3(idx++)}`;
    const slots = [
      { pos: "TL", id: a.id, name: `${a.name} (Mặt trước)`, functionLabel: a.functionLabel, file: `${a.id}.webp`, view: "front", colors: a.colors, size: `${a.w}×${a.h}` },
      { pos: "TR", id: a.id, name: `${a.name} (Mặt sau)`, functionLabel: a.functionLabel, file: `${a.id}_back.webp`, view: "back", colors: a.colors, size: `${a.w}×${a.h}` },
    ];
    if (b) {
      slots.push(
        { pos: "BL", id: b.id, name: `${b.name} (Mặt trước)`, functionLabel: b.functionLabel, file: `${b.id}.webp`, view: "front", colors: b.colors, size: `${b.w}×${b.h}` },
        { pos: "BR", id: b.id, name: `${b.name} (Mặt sau)`, functionLabel: b.functionLabel, file: `${b.id}_back.webp`, view: "back", colors: b.colors, size: `${b.w}×${b.h}` },
      );
    }
    const prompt = b
      ? `2x2 grid sprite sheet of 2 isometric floor furniture items, 2 rotation angles each, ${MASTER_STYLE}. ` +
        `TOP ROW (same item A): [Top-Left] FRONT 3/4 isometric view facing bottom-left of ${a.descEn}. [Top-Right] BACK/REAR 3/4 isometric view facing top-left of the EXACT SAME item A. ` +
        `BOTTOM ROW (same item B): [Bottom-Left] FRONT 3/4 isometric view facing bottom-left of ${b.descEn}. [Bottom-Right] BACK/REAR 3/4 isometric view facing top-left of the EXACT SAME item B.`
      : a.singlePrompt;

    sheets.push({
      sheetId,
      layout: b ? "2x2" : "1x2",
      category: "floor_2angle",
      collection: colKey,
      collectionName: colName,
      slots,
      prompt,
    });
  }

  // 2. Do san 1-goc (4 mon / tam 2x2)
  for (let i = 0; i < g.oneAngle.length; i += 4) {
    const chunk = g.oneAngle.slice(i, i + 4);
    const sheetId = `s${pad3(idx++)}`;
    const posCodes = ["TL", "TR", "BL", "BR"];
    const posLabels = ["Top-Left", "Top-Right", "Bottom-Left", "Bottom-Right"];
    const slots = chunk.map((it, k) => ({
      pos: posCodes[k],
      id: it.id,
      name: it.name,
      functionLabel: it.functionLabel,
      file: `${it.id}.webp`,
      view: "front",
      colors: it.colors,
      size: `${it.w}×${it.h}`,
    }));
    const parts = chunk.map((it, k) => `[${posLabels[k]}]: ${it.descEn}`).join(". ");
    const prompt =
      chunk.length === 1
        ? chunk[0].singlePrompt
        : `2x2 grid sprite sheet of ${chunk.length} distinct isometric FLOOR restaurant furniture items, ${MASTER_STYLE}. ` +
          `Each object faces FRONT 3/4 isometric view toward bottom-left inside its own equal quadrant with generous white margins. ${parts}.`;

    sheets.push({
      sheetId,
      layout: chunk.length === 1 ? "1x1" : "2x2",
      category: "floor_1angle",
      collection: colKey,
      collectionName: colName,
      slots,
      prompt,
    });
  }

  // 3. Do TREO TUONG rieng biet (KHONG bao gio tron voi do san)
  for (let i = 0; i < g.wall.length; i += 4) {
    const chunk = g.wall.slice(i, i + 4);
    const sheetId = `s${pad3(idx++)}`;
    const posCodes = ["TL", "TR", "BL", "BR"];
    const posLabels = ["Top-Left", "Top-Right", "Bottom-Left", "Bottom-Right"];
    const slots = chunk.map((it, k) => ({
      pos: posCodes[k],
      id: it.id,
      name: it.name,
      functionLabel: it.functionLabel,
      file: `${it.id}.webp`,
      view: "front",
      colors: it.colors,
      size: "Tường",
    }));
    const parts = chunk.map((it, k) => `[${posLabels[k]}]: ${it.descEn}`).join(". ");
    const prompt =
      chunk.length === 1
        ? chunk[0].singlePrompt
        : `2x2 grid sprite sheet of ${chunk.length} isometric WALL-MOUNTED restaurant decor items ONLY, ${MASTER_STYLE}. ` +
          `All items are flat wall hangings slanted along an isometric wall plane (NO floor items, NO carpets, NO stands). ${parts}.`;

    sheets.push({
      sheetId,
      layout: chunk.length === 1 ? "1x1" : "2x2",
      category: "wall",
      collection: colKey,
      collectionName: colName,
      slots,
      prompt,
    });
  }
}

const masterRefPrompt =
  `2x2 grid master style reference sheet of 4 isometric restaurant furniture pieces, ${MASTER_STYLE}. ` +
  `[Top-Left]: 1x1 wooden dining chair facing bottom-left. ` +
  `[Top-Right]: 1x1 square wooden restaurant dining table. ` +
  `[Bottom-Left]: 1x1 classic wooden-trim gas cooking stove with glowing oven facing bottom-left. ` +
  `[Bottom-Right]: 1x1 lush green potted plant in terracotta pot.`;

const manifest = {
  version: 2,
  generatedAt: new Date().toISOString(),
  totalItems: items.length,
  totalSheets: sheets.length,
  masterRefPrompt,
  collections: [...colMeta.values()],
  items,
  sheets,
};

fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(`OK -> manifest.json v2: ${items.length} mon (da loai door), ${sheets.length} tam 2x2 tach rieng tuong/san`);
