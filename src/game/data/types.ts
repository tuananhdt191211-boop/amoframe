/**
 * Kiểu dữ liệu dùng chung cho mini game "Quán Nhỏ Phố Mình" (/nha-hang).
 * Dữ liệu cấu hình (đồ, món, nền, cấp) nằm trong src/game/data; thêm một object vào đó là có đồ/món mới,
 * engine và API đọc theo `kind`/`style` nên không phải sửa gì thêm.
 */

export type Rot = 0 | 1 | 2 | 3;

/** Vai trò của đồ trong mô phỏng */
export type FurnitureKind = "door" | "stove" | "counter" | "table" | "chair" | "trash" | "rest" | "stage" | "decor";

/** Cách vẽ (renderer.ts có một hàm vẽ cho mỗi style) */
export type FurnitureStyle =
  | "door"
  | "stove"
  | "stove_pro"
  | "counter"
  | "table_square"
  | "table_round"
  | "table_long"
  | "chair"
  | "chair_cushion"
  | "chair_vip"
  | "trash"
  | "plant"
  | "lamp"
  | "painting"
  | "window"
  | "toilet"
  | "lounge"
  | "mat"
  | "jukebox"
  | "lantern"
  | "aquarium"
  | "trophy"
  | "fountain"
  | "peach_tree"
  | "stage_vip"
  | "stair"
  | "divider"
  | "fence"
  | "pillar"
  | "bookshelf"
  | "fireplace"
  | "fridge"
  | "sofa_booth"
  | "hedge"
  | "palm";

export interface FurnitureDef {
  id: string;
  name: string;
  kind: FurnitureKind;
  style: FurnitureStyle;
  description: string;
  price: number;
  /** Giá bằng tiền ngoại tệ (Kim Cương); nếu > 0 thì mua bằng Kim Cương */
  gemPrice?: number;
  /** Bộ sưu tập thế giới (viet, jp, kr, cn, eu, med, us, nordic, tropical, egypt, royal, fun) */
  collection?: string;
  /** Hạng chất lượng đồ trang trí */
  tier?: QualityTier;
  unlockLevel: number;
  /** Kích thước chiếm ô khi rot = 0 (rot lẻ thì đổi chỗ w/h) */
  w: number;
  h: number;
  /** Màu: thân, mặt trên, điểm nhấn ("#rrggbb") */
  colors: { main: string; top: string; accent: string };
  buyable: boolean;
  sellable: boolean;
  /** "wall": treo trên tường sau (gx = 0 hoặc gy = 0), không chiếm lối đi */
  mount?: "floor" | "wall";
  /** Điểm trang trí cộng vào trần độ nổi tiếng */
  decorBonus?: number;
  /** Giây kiên nhẫn cộng thêm cho mỗi khách (máy hát, bể cá…) */
  patienceBonus?: number;
  /** Năng lượng hồi cho nhân viên khi vào nghỉ (WC, ghế nghỉ) */
  restEnergy?: number;
  /** Hệ số thời gian nấu (bếp): 0.75 = nhanh hơn 25% */
  cookSpeed?: number;
  /** Số loại món quầy bày được cùng lúc */
  capacity?: number;
  /** Đồ độc quyền nhận từ thành tựu (không mua, không bán) */
  exclusive?: boolean;
}

export type DishShape = "plate" | "bowl" | "glass" | "pot" | "roll";
export type CuisineRegion = "viet" | "jp" | "kr" | "cn" | "thai" | "eu" | "us" | "drink" | "dessert";
export type QualityTier = "common" | "fine" | "luxury" | "royal";
export type DishCategory = "main" | "drink" | "dessert" | "vip";
export type IngredientGroup = "meat" | "starch" | "produce" | "dairy" | "rare";

export interface RecipeDef {
  id: string;
  name: string;
  unlockLevel: number;
  cookSeconds: number;
  servings: number;
  /** Giá bán mỗi suất ở cấp món 1 (+10% mỗi cấp món) */
  baseSellCoins: number;
  /** Tiền gas, gia vị cho cả mẻ */
  costCoins: number;
  /** Nguyên liệu cho cả mẻ */
  ingredientsReq: Record<string, number>;
  /** EXP mỗi suất ở cấp món 1 (+10% mỗi cấp món) */
  baseExp: number;
  shape: DishShape;
  cuisine?: CuisineRegion;
  category?: DishCategory;
  color: string;
  accent: string;
}

export interface IngredientDef {
  id: string;
  name: string;
  /** common: mua được ở chợ; rare: chỉ có từ quà, đố vui, đổi chác */
  rarity: "common" | "rare";
  /** Giá mua ở chợ (common) */
  price: number;
  color: string;
  group?: IngredientGroup;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
}

export type FloorPattern = "checker" | "plank" | "tile" | "diamond" | "tatami";
export type WallPattern = "brick" | "stripe" | "plain" | "panel" | "shoji";
export type StreetStyle = "viet" | "milktea" | "japanese" | "european";

export type ExteriorSlot = "roof" | "wall" | "sign" | "door" | "awning" | "light";

export interface ExteriorItemDef {
  id: string;
  slot: ExteriorSlot;
  name: string;
  description: string;
  price: number;
  gemPrice?: number;
  unlockLevel: number;
  colors: { main: string; top: string; accent: string };
  decorBonus: number;
}

export interface ExteriorState {
  roofId: string;
  wallId: string;
  signId: string;
  doorId: string;
  awningId: string;
  lightId: string;
  owned: string[];
}

export type FloorTilePattern = "flower" | "plank" | "checker" | "marble" | "terracotta" | "carpet" | "star" | "water";

export interface FloorTileDef {
  id: string;
  name: string;
  description: string;
  price: number;
  unlockLevel: number;
  pattern: FloorTilePattern;
  colors: { a: string; b: string; line: string };
  walkable: boolean;
}

export interface Palette {
  a: string;
  b: string;
  line: string;
}

/** Bộ chủ đề: tường + sàn + tiểu cảnh vỉa hè đồng bộ. wallTheme chọn tường và vỉa hè, floorTheme chọn sàn. */
export interface ThemeDef {
  id: string;
  name: string;
  description: string;
  price: number;
  unlockLevel: number;
  wall: { pattern: WallPattern } & Palette;
  floor: { pattern: FloorPattern } & Palette;
  street: { style: StreetStyle; accent: string; sign: string };
}

export interface LevelDef {
  level: number;
  /** Tổng EXP cần để đạt cấp này */
  exp: number;
  gridSize: number;
  maxStaff: number;
  maxMenu: number;
}

export interface PlacedItem {
  uid: string;
  itemId: string;
  gx: number;
  gy: number;
  rot: Rot;
}

export interface InventoryItem {
  uid: string;
  itemId: string;
}

export type CookStatus = "COOKING" | "READY";

/** Một mẻ trên bếp, hoặc một chồng món đã bày lên quầy (stoveUid = "ctr:{recipeId}") */
export interface CookSlotView {
  stoveUid: string;
  recipeId: string;
  status: CookStatus;
  startedAt: number;
  finishAt: number;
  servingsLeft: number;
  /** Món xếp hàng nấu tiếp trên bếp này */
  queuedRecipeId?: string | null;
}

export type StaffRole = "CHEF" | "WAITER" | "CLEANER" | "ENTERTAINER";
export type HatStyle = "none" | "chef" | "cap" | "bandana" | "beret" | "nonla";
export type ShirtStyle = "tee" | "apron" | "vest" | "aodai";

export type HairStyle = "short" | "bob" | "pony" | "spiky" | "bun" | "curly";
export type EyeStyle = "dot" | "happy" | "wink" | "lash";

/** Diện mạo nhân viên; các trường tuỳ chọn thiếu thì lấy theo mã nhân viên (như trước) */
export interface Outfit {
  hat: HatStyle;
  shirt: ShirtStyle;
  /** Màu áo / đồng phục */
  color: string;
  hairStyle?: HairStyle;
  hairColor?: string;
  eyeStyle?: EyeStyle;
  apronColor?: string;
  skinTone?: string;
  /** Mã bộ trang phục tùy chỉnh do Admin tạo thêm */
  customOutfitId?: string;
}
export type StaffStatus = "WORKING" | "RESTING";

export interface StaffView {
  id: string;
  role: StaffRole;
  name: string;
  outfit: Outfit;
  energy: number;
  status: StaffStatus;
  friend: boolean;
  /** Chỉ có ở quán của chính mình (để biết bạn nào đã được thuê) */
  friendUserId?: string;
}

export interface RestaurantView {
  id: string;
  name: string;
  coins: number;
  gems: number;
  exp: number;
  level: number;
  popularity: number;
  gridSize: number;
  wallTheme: string;
  floorTheme: string;
  menuIds: string[];
  layout: PlacedItem[];
  inventory: InventoryItem[];
  ingredients: Record<string, number>;
  dishMastery: Record<string, number>;
  weekExp: number;
  /** Món đặc biệt hôm nay (x1.8 vàng, +50% EXP) */
  dishOfDayId: string | null;
  hireEarnings: number;
  tutorialStep: number;
  decorScore: number;
  layoutPresets: LayoutPreset[];
  exterior: ExteriorState;
  floors: number;
  layoutFloor2: PlacedItem[];
  floorTiles: Record<string, string>;
  floorTilesFloor2: Record<string, string>;
}

export interface LayoutPreset {
  name: string;
  layout: PlacedItem[];
  wallTheme: string;
  floorTheme: string;
}

/** Một quán khác (bạn bè, gợi ý, bảng xếp hạng) */
export interface PlayerView {
  userId: string;
  restaurantId: string;
  name: string;
  owner: string;
  level: number;
  popularity: number;
  weekExp: number;
  decorScore: number;
  /** Ngoại thất mặt tiền để hiển thị ngoài Phố Ẩm Thực */
  exterior?: ExteriorState;
  /** Số tầng của quán (1 hoặc 2) */
  floors?: number;
  /** Hành động đã làm hôm nay ở quán này */
  doneToday: VisitAction[];
}

export type VisitAction = "CLEAN" | "SWEEP" | "EAT";

export interface FriendsDTO {
  friends: PlayerView[];
  incoming: PlayerView[];
  outgoing: PlayerView[];
  suggestions: PlayerView[];
  /** BXH EXP tuần */
  leaderboard: (PlayerView & { me: boolean })[];
  /** BXH độ nổi tiếng */
  topPopularity: (PlayerView & { me: boolean })[];
  /** BXH điểm thẩm mỹ (trang trí) */
  topDecor: (PlayerView & { me: boolean })[];
}

export interface GuestbookEntry {
  id: string;
  authorName: string;
  /** Quán người viết (để ghé lại) */
  authorRestaurantId: string;
  message: string;
  createdAt: number;
  mine: boolean;
}

/** Một mặt hàng ở Sạp nguyên liệu ngày */
export interface StallItem {
  ingredientId: string;
  price: number;
  bought: number;
  max: number;
}

export interface QuestsDTO {
  tutorialStep: number;
  /** Bước hiện tại đã làm xong, chờ bấm nhận quà */
  tutorialReady: boolean;
  /** Tiến độ bước hiện tại (bước phục vụ 3 khách) */
  tutorialCount: number;
  daily: { id: string; progress: number; goal: number; claimed: boolean }[];
  chestReady: boolean;
  chestClaimed: boolean;
  achievements: { id: string; progress: number; goal: number; unlocked: boolean; claimed: boolean }[];
  /** Số phần thưởng đang chờ nhận (badge đỏ) */
  unclaimed: number;
}

export interface TradeView {
  id: string;
  mine: boolean;
  owner: string;
  offerIng: string;
  offerQty: number;
  wantIng: string;
  wantQty: number;
  createdAt: number;
}

export interface DailyReward {
  coins: number;
  exp: number;
  ingredients: { id: string; name: string; qty: number }[];
}

/** Câu đố gửi xuống máy (không kèm đáp án) */
export interface QuizView {
  id: string;
  question: string;
  options: string[];
  index: number;
  total: number;
}

export interface OfflineReport {
  minutes: number;
  served: number;
  coins: number;
  exp: number;
}

export interface GameStateDTO {
  now: number;
  restaurant: RestaurantView;
  cookSlots: CookSlotView[];
  staff: StaffView[];
  canClaimDaily: boolean;
  quizLeft: number;
  /** Vỉa hè trước quán đã được bạn quét hôm nay */
  swept: boolean;
  offline: OfflineReport | null;
  quests: QuestsDTO;
  isAdmin?: boolean;
}

export interface VisitDTO {
  now: number;
  restaurant: Omit<RestaurantView, "coins" | "gems" | "exp" | "inventory" | "ingredients" | "weekExp" | "hireEarnings" | "tutorialStep" | "layoutPresets" | "exterior" | "floors" | "layoutFloor2" | "floorTiles" | "floorTilesFloor2"> &
    Partial<Pick<RestaurantView, "exterior" | "floors" | "layoutFloor2" | "floorTiles" | "floorTilesFloor2">>;
  owner: string;
  hostUserId: string;
  cookSlots: CookSlotView[];
  staff: StaffView[];
  /** Hành động bạn đã làm ở quán này hôm nay */
  doneToday: VisitAction[];
  swept: boolean;
  isFriend: boolean;
  guestbook: GuestbookEntry[];
  /** Hôm nay mình còn viết được vào sổ lưu bút quán này không */
  canWrite: boolean;
}

/* ───────── Mô phỏng (client) ───────── */

export interface Vec {
  x: number;
  y: number;
}

export type CustomerState = "passing" | "walkIn" | "seated" | "eating" | "leaving";

export interface SimCustomer {
  id: number;
  pos: Vec;
  path: Vec[];
  state: CustomerState;
  /** Có ý định vào quán khi đi ngang cửa */
  wantsIn: boolean;
  shirt: string;
  pants: string;
  hair: string;
  skin: string;
  chairUid: string | null;
  order: string | null;
  patience: number;
  maxPatience: number;
  waiterId: string | null;
  timer: number;
  angry: boolean;
  step: number;
  facing: 1 | -1;
  /** Khách VIP / nhà phê bình ẩm thực */
  isVip: boolean;
  /** Khách đi theo cặp (cùng groupId) */
  groupId: number | null;
  /** Bỏ về vì món vừa hết */
  soldOut: boolean;
  /** Bỏ chạy vì chuột */
  scared: boolean;
  /** Đã ăn xong, đợi bạn đi cùng */
  waitingPartner: boolean;
}

/** Chuột chạy trên sàn khi quán bẩn */
export interface SimPest {
  id: number;
  pos: Vec;
  path: Vec[];
  step: number;
  facing: 1 | -1;
  /** Giây còn lại trước khi tự chui đi */
  ttl: number;
}

export type StaffTask =
  | { type: "idle" }
  | { type: "collect"; stoveUid: string; phase: "toStove" | "toCounter" }
  | { type: "serve"; customerId: number; recipeId: string; phase: "toCounter" | "toTable" }
  | { type: "clean"; chairUid: string; phase: "toTable" | "toTrash" }
  | { type: "rest"; itemUid: string; phase: "go" | "inside"; timer: number }
  | { type: "entertain" };

export interface SimStaff {
  id: string;
  role: StaffRole;
  name: string;
  outfit: Outfit;
  energy: number;
  status: StaffStatus;
  pos: Vec;
  path: Vec[];
  task: StaffTask;
  /** Đang bưng gì (để vẽ) */
  carry: { kind: "dish"; recipeId: string } | { kind: "dirty" } | { kind: "pot"; recipeId: string } | null;
  step: number;
  facing: 1 | -1;
  /** Ngủ gật (hết năng lượng) */
  asleep: boolean;
  /** Đang ở trong WC / phòng nghỉ (ẩn hình) */
  hidden: boolean;
}

export type FloatIcon = "coin" | "star" | "exp" | "none";

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  icon: FloatIcon;
  age: number;
}
