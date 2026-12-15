import type { ExteriorItemDef, ExteriorSlot, FloorTileDef, FurnitureDef, StaffRole } from "@/game/data/types";

export const GAME_SPRITE_KEY_RE = /^game-sprites\/[a-z0-9_-]+\.webp$/;
export const CHAR_SPRITE_ID_RE = /^char_[a-z0-9_]+$/;
export const CUSTOM_OUTFIT_PART_RE = /^char_co_[a-z0-9_-]+_(outfit|hair|shoe_l|shoe_r)$/;

export type FurnitureSpriteSide = "front" | "back";

export interface FurnitureSpriteOverride {
  front?: string;
  back?: string;
  hideFront?: boolean;
  hideBack?: boolean;
}

export type FurnitureSpriteOverrides = Record<string, FurnitureSpriteOverride>;

export interface CustomOutfitDef {
  id: string;
  name: string;
  description: string;
  roleHint?: StaffRole | "ALL";
  color: string;
  accent: string;
}

export interface CustomGameCatalog {
  furniture: FurnitureDef[];
  exterior: ExteriorItemDef[];
  floorTiles: FloorTileDef[];
  outfits: CustomOutfitDef[];
}

export const EMPTY_CUSTOM_CATALOG: CustomGameCatalog = {
  furniture: [],
  exterior: [],
  floorTiles: [],
  outfits: [],
};

export function customOutfitPartKey(outfitId: string, part: "outfit" | "hair" | "shoe_l" | "shoe_r"): string {
  return `char_co_${outfitId}_${part}`;
}

export const TWO_ANGLE_FURNITURE_STYLES = new Set<string>([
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

export function furnitureNeedsBackView(def: Pick<FurnitureDef, "style" | "mount">): boolean {
  return def.mount !== "wall" && TWO_ANGLE_FURNITURE_STYLES.has(def.style);
}

export function furnitureFunctionLabel(def: FurnitureDef): string {
  if (def.mount === "wall") return "Treo tường sau";
  if (def.style === "toilet") return "Nhà vệ sinh";
  switch (def.kind) {
    case "stove":
      return def.cookSpeed ? `Bếp nấu (tốc độ ${Math.round((1 / def.cookSpeed) * 100)}%)` : "Bếp nấu ăn";
    case "counter":
      return `Quầy bày món (${def.capacity ?? 2} suất)`;
    case "table":
      return "Bàn khách ngồi ăn";
    case "chair":
      return "Ghế / Sofa khách ngồi";
    case "trash":
      return def.id === "trash_bin" ? "Thùng rác bếp" : "Bồn rửa & vệ sinh";
    case "rest":
      return def.id === "staff_bed" ? "Giường nghỉ nhân viên" : "Ghế nghỉ nhân viên";
    case "stage":
      return def.style === "mat" ? "Thảm hoạt náo (trải sàn)" : "Sân khấu VIP";
    default:
      return "Đồ trang trí";
  }
}

/* ───────────── Danh sách sprite nhân vật Chibi mặc định ───────────── */

export interface BuiltInCharAsset {
  id: string;
  name: string;
  group: "outfit" | "hair" | "shoe" | "face" | "body";
  description: string;
  promptEn: string;
}

export const BUILT_IN_CHAR_ASSETS: readonly BuiltInCharAsset[] = [
  { id: "char_outfit_chef", name: "Áo đầu bếp (Chef)", group: "outfit", description: "Đồng phục bếp trắng + tạp dề + khăn cổ", promptEn: "crisp white double-breasted chef jacket with red neckerchief and apron (TORSO OUTFIT ONLY, NO head, NO arms, NO legs)" },
  { id: "char_outfit_cafe", name: "Áo phục vụ Cafe (Waiter)", group: "outfit", description: "Áo sơ mi + tạp dề quán cafe thanh lịch", promptEn: "cute warm cafe waiter shirt with brown barista apron and bow tie (TORSO OUTFIT ONLY, NO head, NO arms, NO legs)" },
  { id: "char_outfit_garden", name: "Áo tạp vụ / vườn (Cleaner)", group: "outfit", description: "Áo yếm thoải mái phong cách sân vườn", promptEn: "cozy pastel green garden overalls dress with front pocket (TORSO OUTFIT ONLY, NO head, NO arms, NO legs)" },
  { id: "char_hair_chef", name: "Tóc + Mũ Đầu Bếp", group: "hair", description: "Kiểu tóc ngắn đội mũ bếp phồng trắng", promptEn: "cute chibi hairstyle topped with a puffy white chef toque hat (HAIR & HAT ONLY, hollow bottom to fit on round chibi head, NO face)" },
  { id: "char_hair_bob", name: "Tóc Bob ngắn", group: "hair", description: "Tóc ngắn mái bằng dễ thương", promptEn: "cute chestnut brown chibi bob haircut with soft bangs (HAIR PIECE ONLY, hollow face opening, NO face)" },
  { id: "char_hair_braids", name: "Tóc tết hai bím", group: "hair", description: "Tóc bím hai bên buộc nơ nhỏ", promptEn: "cute brown chibi twin braided pigtails hairstyle with tiny hair ribbons (HAIR PIECE ONLY, hollow face opening, NO face)" },
  { id: "char_shoe_chef_l", name: "Giày bếp (Trái)", group: "shoe", description: "Giày bếp tối màu chân trái", promptEn: "single tiny chibi dark leather chef shoe (LEFT FOOT ONLY)" },
  { id: "char_shoe_chef_r", name: "Giày bếp (Phải)", group: "shoe", description: "Giày bếp tối màu chân phải", promptEn: "single tiny chibi dark leather chef shoe (RIGHT FOOT ONLY)" },
  { id: "char_shoe_cafe_l", name: "Giày Cafe (Trái)", group: "shoe", description: "Giày lười nâu chân trái", promptEn: "single tiny chibi brown cafe loafer shoe (LEFT FOOT ONLY)" },
  { id: "char_shoe_cafe_r", name: "Giày Cafe (Phải)", group: "shoe", description: "Giày lười nâu chân phải", promptEn: "single tiny chibi brown cafe loafer shoe (RIGHT FOOT ONLY)" },
  { id: "char_shoe_garden_l", name: "Ủng vườn (Trái)", group: "shoe", description: "Giày/ủng xanh chân trái", promptEn: "single tiny chibi cute pastel garden boot (LEFT FOOT ONLY)" },
  { id: "char_shoe_garden_r", name: "Ủng vườn (Phải)", group: "shoe", description: "Giày/ủng xanh chân phải", promptEn: "single tiny chibi cute pastel garden boot (RIGHT FOOT ONLY)" },
  { id: "char_face_happy", name: "Biểu cảm Vui vẻ", group: "face", description: "Mắt long lanh + nụ cười tươi", promptEn: "chibi anime facial expression sticker: sparkling happy eyes, rosy cheeks and cheerful smile (EYES & MOUTH ONLY on pure white background, NO head outline)" },
  { id: "char_face_smile_closed", name: "Biểu cảm Cười tít mắt", group: "face", description: "Mắt cong hình trăng khuyết vui tươi", promptEn: "chibi facial expression sticker: closed happy curved arc eyes, rosy cheeks, sweet smile (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_excited", name: "Biểu cảm Hào hứng", group: "face", description: "Mắt sao lấp lánh hào hứng", promptEn: "chibi facial expression sticker: starry excited sparkling eyes and wide happy open smile (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_wink", name: "Biểu cảm Nháy mắt", group: "face", description: "Nháy một mắt tinh nghịch", promptEn: "chibi facial expression sticker: playful winking eye and cute smile (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_dreamy", name: "Biểu cảm Mơ màng", group: "face", description: "Mắt long lanh dịu dàng", promptEn: "chibi facial expression sticker: dreamy glossy eyes with soft lashes and gentle smile (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_smirk", name: "Biểu cảm Tự tin", group: "face", description: "Nụ cười tự tin hóm hỉnh", promptEn: "chibi facial expression sticker: confident cute smirk smile and bright eyes (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_sleepy", name: "Biểu cảm Buồn ngủ", group: "face", description: "Mắt lim dim khi mệt", promptEn: "chibi facial expression sticker: sleepy half-closed droopy eyes and small yawn mouth (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_angry", name: "Biểu cảm Khó chịu", group: "face", description: "Cau mày khi khách chờ lâu", promptEn: "chibi facial expression sticker: cute grumpy furrowed brows and pouty frown (EYES & MOUTH ONLY, NO head outline)" },
  { id: "char_face_glasses", name: "Biểu cảm Đeo kính", group: "face", description: "Kính tròn thông thái", promptEn: "chibi facial expression sticker: round stylish glasses over bright friendly eyes and smile (FACE & GLASSES ONLY, NO head outline)" },
];

/* ───────────── Bộ sinh Prompt chuẩn theo công năng ───────────── */

export const MASTER_ISO_STYLE =
  "cozy 2D stylized isometric restaurant tycoon game asset (Restaurant City / Cafe Land style), " +
  "crisp clean dark-brown outline (#3f2e21), soft warm hand-painted cel shading, exact 2:1 dimetric isometric projection, " +
  "isolated on solid pure white #FFFFFF background, NO floor cast shadows, NO text, NO labels, NO watermark, NO grid lines, NO borders";

export const MASTER_ISO_REF_PROMPT =
  `2x2 grid master style reference sheet of 4 isometric restaurant furniture pieces, ${MASTER_ISO_STYLE}. ` +
  `[Top-Left]: 1x1 wooden dining chair facing bottom-left. [Top-Right]: 1x1 square wooden restaurant dining table. ` +
  `[Bottom-Left]: 1x1 classic gas cooking stove with glowing oven facing bottom-left. [Bottom-Right]: 1x1 lush green potted plant in terracotta pot.`;

export const MASTER_CHIBI_STYLE =
  "cute 2D stylized chibi restaurant game paper-doll sprite part (Restaurant City / Animal Crossing / cozy anime chibi style), " +
  "crisp dark-brown outline (#3b1e0e), smooth warm hand-painted cel shading, front-facing 3/4 view, " +
  "isolated on solid pure white #FFFFFF background, NO cast shadow, NO text, NO watermark, centered with clean padding";

const COLLECTION_STYLE: Record<string, string> = {
  base: "warm cozy classic handcrafted restaurant style",
  vip: "ultra-luxury royal grand hotel style with gleaming gold trim, polished marble and velvet",
  viet: "Vietnamese Hoi An ancient town style, warm dark teak wood, antique brass details and crimson lacquer",
  jp: "Japanese Kyoto zen izakaya style, dark cedar wood, cream shoji paper and soft sakura accents",
  kr: "Korean traditional Hanok style, warm chestnut wood, celadon ceramic and wooden lattice",
  cn: "Imperial Chinese heritage restaurant style, deep vermilion red lacquer, carved rosewood and gold trim",
  thai: "Tropical Thai boutique style, carved teakwood, turquoise-mint silk and antique gold trim",
  eu: "Parisian and Italian classic bistro style, rich walnut wood, cream marble and antique brass",
  med: "Greek Santorini Mediterranean style, crisp whitewashed stone and Aegean cobalt blue",
  us: "1950s American retro diner style, glossy cherry-red vinyl, mint-teal enamel and chrome trim",
  nordic: "Scandinavian Nordic minimalist style, pale ash wood, matte slate grey and sage green",
  egypt: "Ancient Egyptian and Arabian luxury style, carved sandstone gold and turquoise mosaic",
  tropical: "Tropical island beach resort style, woven rattan, bamboo and coral fabric",
  royal: "European Royal Palace style, deep royal purple velvet, gilded gold leaf and white marble",
};

const EXACT_FURN_DESC: Record<string, string> = {
  stove_basic: "compact 1x1 classic restaurant gas cooking stove range with 4 top burners, front control knobs and glowing warm oven door",
  stove_pro: "1x1 professional commercial stainless steel chef stove range with heavy wok burners, metal backsplash shelf and front dials",
  stove_gold: "1x1 luxury golden-plated royal chef cooking stove with ornate brass knobs and glowing oven",
  counter_wood: "2x1 wide rustic warm wooden restaurant food serving counter with flat display countertop and paneled front",
  counter_marble: "2x1 wide polished white-grey marble restaurant food serving counter with clean flat serving top",
  counter_vip: "2x1 wide luxury golden-trimmed cream buffet serving counter with ornate carved front panels",
  table_wood: "1x1 compact square warm wooden 4-legged restaurant dining table",
  table_round: "1x1 compact round wooden pedestal dining table draped with pastel pink tablecloth",
  table_vip: "2x1 wide rectangular formal banquet dining table with crisp white tablecloth and golden border",
  table_marble: "1x1 square polished white marble dining table with sleek brass frame legs",
  chair_wood: "1x1 simple wooden 4-legged dining chair with slatted backrest",
  chair_cushion: "1x1 warm wooden dining chair with plush cream padded seat and backrest cushion",
  chair_vip: "1x1 ornate upholstered VIP wooden dining armchair with thick cushion and curved armrests",
  chair_velvet: "1x1 royal deep crimson velvet upholstered dining chair with gilded golden legs",
  sofa_vip_booth: "1x1 plush high-back tufted restaurant booth sofa seat with warm wooden base",
  trash_bin: "1x1 compact stainless-steel restaurant kitchen flip-top trash waste bin with foot pedal (ONLY a trash bin, NOT a sink)",
  toilet_stall: "1x1 clean white ceramic flushing restroom toilet unit with cistern tank and chrome lever (ONLY a toilet, NO sink attached)",
  staff_lounge: "2x1 wide cozy upholstered staff break-room sofa couch with soft pillows",
  staff_bed: "2x1 wide neat single wooden staff nap daybed with white mattress, folded blanket and pillow (bed, NOT a sofa)",
  decor_jukebox: "1x1 vintage glowing 1950s neon music jukebox with illuminated rainbow arch and speaker grille",
  stair_wood: "2x2 square indoor wooden grand staircase with steps and handrails going up to the second floor",
  bookshelf_wood: "2x1 wide warm wooden display bookcase cabinet stocked with cookbooks, ceramic bowls and spice jars",
  fireplace_brick: "2x1 wide cozy red-brick indoor hearth fireplace with glowing fire logs inside and wooden mantelpiece",
  fridge_drink_red: "1x1 upright retro glossy cherry-red glass-door beverage display refrigerator stocked with drink bottles",
  stage_idol_vip: "2x2 elevated VIP live music performance stage platform with starry arch backdrop, spotlights and microphone stand",
  plant_pot: "1x1 lush green leafy indoor potted plant in a warm terracotta clay planter pot",
  decor_bonsai: "1x1 miniature sculpted Japanese green bonsai tree in a shallow ceramic bonsai planter",
  palm_pot: "1x1 tall indoor tropical palm tree with wide green fronds in a decorative ceramic pot",
  peach_blossom_lucky: "1x1 Vietnamese Tet blooming pink peach blossom ornamental tree in an ornate red-and-gold ceramic pot",
  lamp_stand: "1x1 tall standing floor lamp with slender wooden stand and glowing warm cream fabric lampshade",
  decor_lantern: "1x1 standing decorative warm glowing wooden restaurant lantern pillar",
  painting_wall: "framed decorative landscape oil painting hanging flat on a slanted isometric wall (WALL ART ONLY, NO stand, NO rug)",
  window_wall: "wooden-framed glass restaurant window with open louvered shutters and flower sill mounted flat on a slanted isometric wall (WALL WINDOW ONLY)",
  decor_neon_sign: "glowing colorful retro neon restaurant sign shaped like a steaming coffee cup and star mounted flat on a slanted isometric wall (WALL NEON SIGN ONLY)",
  entertainer_mat: "1x1 flat circular festive welcome entertainer rug lying completely flat on the floor, rose-pink woven rug with golden scalloped trim, bright golden star emblem in the center and tiny warm dotted rim lights (COMPLETELY FLAT FLOOR MAT ONLY, NO standing microphone, NO poles, NO window)",
  decor_aquarium: "2x1 wide illuminated rectangular glass aquarium fish tank with blue water, colorful fish and coral on a wooden cabinet base",
  divider_shoji: "1x1 upright wooden Japanese shoji privacy screen room divider with cream lattice paper panels",
  fence_wood_low: "1x1 low wooden balustrade railing fence segment with two vertical end posts",
  pillar_stone: "1x1 tall carved cream stone architectural decorative column pillar with sculpted base and capital",
  hedge_outdoor: "1x1 neatly trimmed rectangular green ornamental boxwood hedge in a low wooden planter box",
  decor_fountain_mini: "1x1 compact tiered stone mini indoor water fountain with sparkling blue water basin",
  fountain_crystal: "2x2 grand luxury multi-tier crystal and marble indoor water fountain with glowing blue cascading water",
  trophy_golden_chef: "1x1 gleaming golden chef culinary award trophy cup on a wooden pedestal",
  statue_lucky_cat: "1x1 cute Japanese ceramic Maneki-neko lucky beckoning cat statue with raised paw and gold coin on a cushion",
  vip_piano_gem: "2x2 royal glossy black-and-gold grand piano with bench on a red velvet carpeted stage platform",
  vip_koi_pond_gem: "2x2 Japanese indoor stone koi fish pond with arched wooden bridge, lily pads and bright orange koi fish",
  vip_wine_tower_gem: "2x1 wide luxury illuminated crystal wine cellar display cabinet stacked with vintage wine bottles",
  vip_bar_counter_gem: "2x1 wide royal cocktail bar serving counter with backlit crystal shelves and gilded golden trim",
};

const STYLE_FALLBACK_DESC: Record<string, string> = {
  stove: "restaurant cooking stove range with burners, front control knobs and oven door",
  stove_pro: "commercial stainless-steel chef cooking station with wok burners and front dials",
  counter: "wide restaurant food serving buffet counter with flat display top and decorative front panel",
  table_square: "square 4-legged restaurant dining table",
  table_round: "round pedestal restaurant dining table",
  table_long: "wide rectangular banquet dining table",
  chair: "single wooden dining chair with backrest and four legs",
  chair_cushion: "dining chair with padded seat cushion",
  chair_vip: "ornate upholstered VIP dining armchair with armrests",
  sofa_booth: "plush high-back tufted restaurant booth sofa chair",
  trash: "compact restaurant kitchen dishwashing sink cabinet with basin and faucet",
  plant: "lush indoor potted ornamental plant in decorative pot",
  palm: "tall indoor tropical palm tree in ceramic planter",
  peach_tree: "ornamental blooming blossom tree in decorative planter pot",
  hedge: "neatly trimmed rectangular green ornamental hedge in low planter box",
  lamp: "tall standing floor lamp with glowing warm lampshade",
  lantern: "standing decorative restaurant lantern pillar with warm glowing light",
  painting: "framed decorative wall art painting hanging flat on a slanted isometric wall (WALL ART ONLY)",
  window: "framed restaurant glass window with shutters mounted flat on a slanted isometric wall (WALL WINDOW ONLY)",
  toilet: "neat ceramic restroom toilet unit with cistern tank and chrome flush",
  lounge: "wide cozy staff break lounge sofa with pillows",
  mat: "flat festive circular or scalloped welcome entertainer floor mat lying completely flat with inlaid star motif so a character can stand cleanly on top (COMPLETELY FLAT FLOOR MAT ONLY, NO standing microphone, NO poles, NO window)",
  jukebox: "vintage glowing music jukebox with neon arch and speaker grille",
  aquarium: "wide illuminated rectangular glass aquarium fish tank with colorful fish on cabinet base",
  stair: "indoor staircase with steps and handrails going up to the second floor",
  divider: "upright decorative room divider privacy screen panel",
  fence: "low ornamental balustrade railing fence segment with end posts",
  pillar: "tall decorative architectural column pillar with base and capital",
  bookshelf: "wide display shelving cabinet filled with ceramics, books and spice jars",
  fireplace: "wide cozy indoor hearth fireplace with glowing fire logs and mantle shelf",
  fridge: "upright glass-door beverage display refrigerator stocked with drink bottles",
  fountain: "tiered decorative indoor water fountain with sparkling blue water",
  trophy: "ornate decorative statue or trophy displayed on a pedestal",
  stage_vip: "elevated VIP live music performance stage platform with spotlights",
};

export function buildFurniturePrompt(def: FurnitureDef): string {
  const colKey = def.collection ?? (def.id.startsWith("vip_") ? "vip" : "base");
  const colStyle = COLLECTION_STYLE[colKey] ?? COLLECTION_STYLE.base;
  const baseDesc =
    EXACT_FURN_DESC[def.id] ??
    `${def.mount === "wall" ? "wall-mounted" : `${def.w}x${def.h}`} ${STYLE_FALLBACK_DESC[def.style] ?? def.name} (theme: "${def.name}")`;
  const orient =
    def.mount === "wall"
      ? "slanted flat along an isometric top-left to bottom-right wall plane"
      : def.w !== def.h
        ? "long side strictly aligned along the isometric top-left to bottom-right diagonal axis"
        : "";
  const palette = `palette: primary ${def.colors.main}, highlight ${def.colors.top}, accent ${def.colors.accent}`;
  const fullDesc = [baseDesc, orient, colStyle, palette].filter(Boolean).join(", ");

  if (def.mount === "wall") {
    return `Single isolated isometric wall-mounted restaurant decor asset, ${MASTER_ISO_STYLE}. Object: ${fullDesc}. Centered cleanly with generous white margin.`;
  }
  if (!furnitureNeedsBackView(def)) {
    return `Single isolated isometric restaurant furniture game asset, ${MASTER_ISO_STYLE}. FRONT 3/4 isometric view facing bottom-left of ${fullDesc}. Centered cleanly with generous white padding.`;
  }
  return (
    `1x2 horizontal turnaround sprite pair (side-by-side, 16:9 aspect ratio) of ONE single isometric restaurant furniture item in two rotation angles, ${MASTER_ISO_STYLE}. ` +
    `LEFT HALF: FRONT 3/4 isometric view facing bottom-left of ${fullDesc}. ` +
    `RIGHT HALF: REAR/BACK 3/4 isometric view facing top-left of the EXACT SAME object (showing its backside, identical design, colors and proportions). ` +
    `Generous pure white gap separating the left and right views.`
  );
}

const EXTERIOR_SLOT_PROMPT: Record<ExteriorSlot, string> = {
  roof: "isometric restaurant building roofline and parapet section (angled architectural roof piece)",
  wall: "isometric restaurant exterior facade wall panel with trim molding and baseboard",
  sign: "isometric restaurant hanging facade signboard with glowing lighting and decorative frame",
  door: "isometric tall narrow restaurant entrance double-door facade unit slanted along a wall plane",
  awning: "isometric restaurant storefront canopy awning with window trim slanted along a wall plane",
  light: "isometric restaurant storefront street lamp post, hanging lights and sidewalk decoration",
};

export function buildExteriorPrompt(item: ExteriorItemDef): string {
  const slotDesc = EXTERIOR_SLOT_PROMPT[item.slot] ?? "isometric restaurant exterior element";
  return (
    `Single isolated isometric restaurant exterior architecture asset, ${MASTER_ISO_STYLE}. ` +
    `Object: ${slotDesc}, design theme "${item.name}" (${item.description}), ` +
    `palette: main ${item.colors.main}, highlight ${item.colors.top}, accent ${item.colors.accent}. Centered cleanly with generous white padding.`
  );
}

export function buildFloorTilePrompt(tile: FloorTileDef): string {
  return (
    `Single isolated isometric 2:1 diamond floor tile asset (flat diamond shape, top-down 2:1 dimetric view, NO thickness, NO 3D walls), ${MASTER_ISO_STYLE}. ` +
    `Pattern: ${tile.pattern} style "${tile.name}" (${tile.description}), ` +
    `palette: primary ${tile.colors.a}, secondary ${tile.colors.b}, grout/accent line ${tile.colors.line}.`
  );
}

export function buildBuiltInCharPrompt(asset: BuiltInCharAsset): string {
  return `Single isolated chibi character component, ${MASTER_CHIBI_STYLE}. Component: ${asset.promptEn}.`;
}

export function buildCustomOutfitPartPrompt(outfit: CustomOutfitDef, part: "outfit" | "hair" | "shoe_l" | "shoe_r"): string {
  const palette = `main color ${outfit.color}, accent color ${outfit.accent}`;
  const theme = `"${outfit.name}" (${outfit.description || "restaurant uniform"}), ${palette}`;
  if (part === "outfit") {
    return `Single isolated chibi character torso outfit piece, ${MASTER_CHIBI_STYLE}. Component: adorable restaurant uniform outfit ${theme} (TORSO CLOTHING ONLY, front-facing, NO head, NO neck, NO arms, NO legs).`;
  }
  if (part === "hair") {
    return `Single isolated chibi character hair/hat piece, ${MASTER_CHIBI_STYLE}. Component: matching hairstyle and hat for ${theme} (HAIR & HAT ONLY, hollow bottom face cutout so it fits over a round chibi head, NO face, NO eyes).`;
  }
  return `Single isolated chibi character single tiny shoe, ${MASTER_CHIBI_STYLE}. Component: matching ${part === "shoe_l" ? "LEFT" : "RIGHT"} foot shoe for ${theme} (SINGLE TINY SHOE ONLY, NO leg).`;
}


/* ───────────── Kiểu dữ liệu & Bộ Research 3 phương án Form (fallback khi chưa cài AI key) ───────────── */

export interface PromptResearchInput {
  itemId: string;
  category: "furniture" | "exterior" | "floorTile" | "character";
  name: string;
  description?: string;
  functionLabel?: string;
  sizeLabel?: string;
  needTwo?: boolean;
  mount?: "floor" | "wall";
  colors?: string;
  idea?: string;
  styleHint?: string;
  basePrompt?: string;
}

export interface PromptResearchConcept {
  title: string;
  summaryVi: string;
  aspect: string;
  prompt: string;
  avoid: string;
}

export function buildLocalResearchConcepts(input: PromptResearchInput): PromptResearchConcept[] {
  const ideaClause = input.idea?.trim() ? `, custom user design direction: "${input.idea.trim()}"` : "";
  const styleClause = input.styleHint?.trim() ? `, visual theme: ${input.styleHint.trim()}` : "";
  const colorClause = input.colors?.trim() ? `, palette: ${input.colors.trim()}` : "";
  const isChar = input.category === "character";
  const isWall = input.mount === "wall";
  const isTile = input.category === "floorTile";
  const isMat = input.itemId === "entertainer_mat" || (input.functionLabel ?? "").toLowerCase().includes("thảm");
  const aspect = isChar ? "1:1 Chibi" : input.needTwo ? "16:9 (Trái = Trước, Phải = Sau)" : "1:1";

  if (isChar) {
    return [
      {
        title: "Form 1: Chuẩn Chibi dễ thương (Gọn & dễ ghép)",
        summaryVi: "Nét bo tròn mềm, chi tiết rõ ở kích thước nhỏ trên sàn quán, dễ khớp với mọi kiểu thân Chibi.",
        aspect,
        prompt: `Single isolated chibi character component, ${MASTER_CHIBI_STYLE}. Component: adorable clean stylized "${input.name}" (${input.description || "restaurant uniform piece"})${ideaClause}${styleClause}${colorClause}. Crisp silhouette, isolated part only, centered cleanly.`,
        avoid: "Không vẽ kèm đầu, mặt, tay hay chân thừa để tránh đè lớp nhân vật.",
      },
      {
        title: "Form 2: Phong cách lễ hội / điểm nhấn nổi bật",
        summaryVi: "Thêm phụ kiện nhỏ (nơ, viền vàng, họa tiết thêu) tạo độ nổi bật cho nhân viên VIP.",
        aspect,
        prompt: `Single isolated chibi character component, ${MASTER_CHIBI_STYLE}. Component: festive deluxe version of "${input.name}" (${input.description || "restaurant costume"}) with charming ribbon bow, embroidered trim and cozy layered folds${ideaClause}${styleClause}${colorClause}. Isolated part only.`,
        avoid: "Tránh họa tiết quá nhỏ bị bết khi thu nhỏ nhân vật trong game.",
      },
      {
        title: "Form 3: Hiện đại tối giản (Sắc nét, màu trong)",
        summaryVi: "Phom dáng gọn hiện đại, ít chi tiết rườm rà, phối màu tương phản rõ ràng.",
        aspect,
        prompt: `Single isolated chibi character component, ${MASTER_CHIBI_STYLE}. Component: sleek modern boutique version of "${input.name}" (${input.description || "restaurant attire"}) with clean tailored lines and crisp contrast trim${ideaClause}${styleClause}${colorClause}. Isolated part only.`,
        avoid: "Không vẽ bóng đổ dưới chân hoặc nền mờ xám.",
      },
    ];
  }

  if (isMat) {
    return [
      {
        title: "Form 1: Thảm tròn ngôi sao vàng lễ hội (Phẳng 100%)",
        summaryVi: "Thảm tròn viền sò có ngôi sao vàng ở giữa và chấm đèn ấm quanh viền — nhân viên đứng lên không bị che.",
        aspect: "1:1",
        prompt: `Single isolated isometric restaurant furniture game asset, ${MASTER_ISO_STYLE}. TOP-3/4 isometric view of a 1x1 flat circular festive welcome entertainer rug lying completely flat on the floor for "${input.name}", woven rug with golden scalloped border, inlaid golden star emblem in the center and tiny warm dotted rim lights${ideaClause}${styleClause}${colorClause} (COMPLETELY FLAT FLOOR MAT ONLY, NO standing microphone, NO poles, NO walls, NO window). Centered cleanly with generous white padding.`,
        avoid: "Không vẽ cây micro, cột đứng hay cửa sổ để nhân vật hoạt náo đứng gọn giữa thảm.",
      },
      {
        title: "Form 2: Thảm bát giác có tua rua & nơ góc",
        summaryVi: "Dáng bát giác cân đối theo lưới Isometric 2:1, điểm nhấn tua rua vàng 4 góc, hợp mọi phong cách quán.",
        aspect: "1:1",
        prompt: `Single isolated isometric restaurant furniture game asset, ${MASTER_ISO_STYLE}. FRONT 3/4 isometric view of a 1x1 flat octagonal ornate welcome mat lying completely flat on the floor for "${input.name}", subtle geometric border pattern, bright central emblem and neat tiny golden corner tassels${ideaClause}${styleClause}${colorClause} (COMPLETELY FLAT FLOOR RUG ONLY, NO tall objects, NO microphone stand, NO walls). Centered cleanly with generous white padding.`,
        avoid: "Tránh vẽ thảm dày như bục cao làm nhân viên trông như đang lơ lửng.",
      },
      {
        title: "Form 3: Bục tròn siêu thấp có viền đèn sân khấu mini",
        summaryVi: "Tạo cảm giác góc biểu diễn đón khách chuyên nghiệp mà vẫn thấp phẳng, rõ vị trí đặt gần cửa.",
        aspect: "1:1",
        prompt: `Single isolated isometric restaurant furniture game asset, ${MASTER_ISO_STYLE}. FRONT 3/4 isometric view of a 1x1 ultra-low flat circular velvet entertainer welcome pad for "${input.name}", thin gilded trim rim with tiny warm glowing LED dots and inlaid star motif, completely flat open top surface${ideaClause}${styleClause}${colorClause} (NO tall props, NO microphone pole, NO backdrop wall). Centered cleanly with generous white padding.`,
        avoid: "Không vẽ khung cổng hay phông nền phía sau che lối cửa chính.",
      },
    ];
  }

  if (isTile) {
    return [
      {
        title: "Form 1: Họa tiết cổ điển sắc nét (Dễ lát lặp nhiều ô)",
        summaryVi: "Hoa văn cân đối vào tâm hình thoi 2:1, đường ron mảnh giúp lát diện rộng không bị rối mắt.",
        aspect: "1:1 Diamond",
        prompt: `Single isolated isometric 2:1 diamond floor tile asset (flat diamond shape, top-down 2:1 dimetric view, NO thickness, NO 3D walls), ${MASTER_ISO_STYLE}. Classic balanced repeating motif for "${input.name}" (${input.description || "restaurant floor tile"})${ideaClause}${styleClause}${colorClause}.`,
        avoid: "Không vẽ cạnh dày 3D hoặc bóng đổ ngoài viền hình thoi.",
      },
      {
        title: "Form 2: Vân chất liệu tự nhiên (Đá / Gỗ / Gốm thủ công)",
        summaryVi: "Tập trung vào vân bề mặt ấm áp, ít họa tiết gắt để làm nổi bật bàn ghế đặt phía trên.",
        aspect: "1:1 Diamond",
        prompt: `Single isolated isometric 2:1 diamond floor tile asset (flat diamond shape, NO thickness, NO 3D sides), ${MASTER_ISO_STYLE}. Hand-painted natural textured surface for "${input.name}" (${input.description || "floor tile"}) with subtle handcrafted grain and soft bevel grout line${ideaClause}${styleClause}${colorClause}.`,
        avoid: "Không dùng độ tương phản quá gắt gây chìm đồ nội thất.",
      },
      {
        title: "Form 3: Viền khung sang trọng (Hợp khu sảnh VIP)",
        summaryVi: "Có đường viền khung tinh tế ôm sát mép hình thoi, thích hợp làm thảm hoặc khu vực trung tâm.",
        aspect: "1:1 Diamond",
        prompt: `Single isolated isometric 2:1 diamond floor tile asset (flat diamond shape, NO 3D extrusion), ${MASTER_ISO_STYLE}. Luxury framed ornamental border tile for "${input.name}" (${input.description || "decorative tile"}) with subtle corner accents${ideaClause}${styleClause}${colorClause}.`,
        avoid: "Giữ bề mặt phẳng tuyệt đối, không vẽ vật thể nổi lên trên.",
      },
    ];
  }

  const wrapAngle = (objDesc: string) => {
    if (isWall) {
      return `Single isolated isometric wall-mounted restaurant decor asset, ${MASTER_ISO_STYLE}. Object: ${objDesc}, slanted flat along an isometric top-left to bottom-right wall plane (WALL MOUNTED ONLY, NO floor stand, NO carpet). Centered cleanly with generous white margin.`;
    }
    if (!input.needTwo) {
      return `Single isolated isometric restaurant furniture game asset, ${MASTER_ISO_STYLE}. FRONT 3/4 isometric view facing bottom-left of ${objDesc}. Centered cleanly with generous white padding.`;
    }
    return `1x2 horizontal turnaround sprite pair (side-by-side, 16:9 aspect ratio) of ONE single isometric restaurant furniture item in two rotation angles, ${MASTER_ISO_STYLE}. LEFT HALF: FRONT 3/4 isometric view facing bottom-left of ${objDesc}. RIGHT HALF: REAR/BACK 3/4 isometric view facing top-left of the EXACT SAME object (identical design, materials, colors and proportions). Generous pure white gap separating left and right views.`;
  };

  const sizeHint = isWall ? "wall-mounted" : input.sizeLabel || "1x1";
  const axisHint = !isWall && (sizeHint.includes("2×1") || sizeHint.includes("2x1"))
    ? ", long side strictly aligned along the isometric top-left to bottom-right diagonal axis"
    : "";

  return [
    {
      title: "Form 1: Cổ điển ấm cúng (Khớp nhất với bộ đồ gốc)",
      summaryVi: `Dáng ${sizeHint} đúng công năng (${input.functionLabel || "trang trí"}), chi tiết bo tròn ấm áp chuẩn phong cách Restaurant City.`,
      aspect,
      prompt: wrapAngle(`${sizeHint} classic handcrafted cozy version of "${input.name}" (${input.functionLabel || input.description || "restaurant item"})${axisHint}${ideaClause}${styleClause}${colorClause}`),
      avoid: input.needTwo
        ? "Đảm bảo 2 hình Trái/Phải là cùng 1 đồ vật xoay trước–sau, không vẽ 2 món khác nhau."
        : "Không vẽ đổ bóng sàn hay phụ kiện lạc công năng.",
    },
    {
      title: "Form 2: Boutique tinh tế (Đường nét gọn, sang hơn)",
      summaryVi: "Tăng độ tinh xảo ở viền kim loại/gỗ, tỷ lệ thanh thoát và sạch nét khi đặt nhiều món cạnh nhau.",
      aspect,
      prompt: wrapAngle(`${sizeHint} refined boutique artisan version of "${input.name}" (${input.functionLabel || input.description || "restaurant item"}) with clean sculpted trim, warm metallic accents and tidy functional details${axisHint}${ideaClause}${styleClause}${colorClause}`),
      avoid: "Không vẽ quá cao vượt chiều cao tường quán.",
    },
    {
      title: "Form 3: Điểm nhấn độc bản (Nổi bật & giàu chi tiết)",
      summaryVi: "Biến tấu sáng tạo mang dấu ấn riêng (phù hợp làm đồ VIP hoặc điểm nhấn chính của không gian quán).",
      aspect,
      prompt: wrapAngle(`${sizeHint} charming signature showpiece version of "${input.name}" (${input.functionLabel || input.description || "restaurant item"}) with expressive silhouette, decorative inlays and inviting warm glow details${axisHint}${ideaClause}${styleClause}${colorClause}`),
      avoid: "Giữ gọn trong khung ô gạch, nền phải trắng tinh #FFFFFF để tự tách nền sạch.",
    },
  ];
}
