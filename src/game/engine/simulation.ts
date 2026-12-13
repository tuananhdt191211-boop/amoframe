import { FURNITURE } from "../data/furniture";
import { DISH_OF_DAY, GROUP_TIP, PEST, VIP } from "../data/levels";
import { RECIPES, dishExp, sellPrice } from "../data/recipes";
import type { CookSlotView, FloatingText, PlacedItem, SimCustomer, SimPest, SimStaff, StaffView, Vec } from "../data/types";
import { cellsOf, type Cell } from "./iso";
import { adjacentCells, astar, buildGrid, findAvailableSeat, seatsOf, walkable, type Grid, type Seat } from "./pathfinding";
import { counterCapacity, isPile, patienceBonus } from "./rules";

/**
 * Mô phỏng quán (TypeScript thuần, không phụ thuộc PixiJS/React):
 * khách đi hai chiều trên vỉa hè → (hoạt náo viên vẫy thì rẽ vào nhiều hơn) → ngồi ghế sạch, gọi món, chờ →
 * đầu bếp mang mẻ chín ra quầy → phục vụ bưng món ra bàn → khách ăn, trả tiền, để lại đĩa bẩn →
 * tạp vụ (hoặc phục vụ khi không có tạp vụ) dọn đĩa đổ vào bồn rửa thì ghế mới đón khách.
 * Nhân viên mệt (< 20) tự vào WC / ghế nghỉ hồi +35; hết sạch thì ngủ gật tại chỗ.
 * Thêm: món đặc biệt trong ngày (x1.8 vàng), khách VIP ~12 phút một lần, khách đi cặp (tip +20%),
 * món vừa hết thì khách bỏ về, chuột chạy khi quán có từ 2 đĩa bẩn (chạm để đuổi, tạp vụ đi ngang cũng đuổi).
 * Kết quả được gom lại (drain()) để gửi server theo lô; server kiểm lại mọi con số.
 */

export type SimEvent = "serve" | "coin" | "vip" | "vipServed" | "pest" | "swat" | "soldOut" | "angry";

export interface SimInit {
  gridSize: number;
  layout: readonly PlacedItem[];
  menuIds: readonly string[];
  popularity: number;
  slots: readonly CookSlotView[];
  staff: readonly StaffView[];
  /** Số mẻ đã nấu theo món (cấp món → giá bán) */
  mastery: Readonly<Record<string, number>>;
  /** Giờ đã căn theo server (ms) */
  clock: () => number;
  /** Chế độ tham quan: không gọi server, chỉ diễn */
  readOnly?: boolean;
  /** Đầu bếp bưng mẻ chín ra quầy: gọi server, true nếu thành công */
  collect?: (stoveUid: string) => Promise<boolean>;
  /** Món đặc biệt hôm nay */
  dishOfDay?: string | null;
  /** Âm thanh, rung… */
  onEvent?: (e: SimEvent) => void;
}

export interface SimDrain {
  served: { recipeId: string; count: number }[];
  angryCount: number;
  energy: { staffId: string; spent: number }[];
  rested: { staffId: string; count: number }[];
  vip: string[];
  vipAngry: number;
  pests: number;
  cleaned: number;
  tipped: { recipeId: string; count: number }[];
}

export interface SimStatus {
  readyStoves: number;
  counterFull: boolean;
  waitingNoFood: number;
  sleeping: number;
  dirty: number;
  customers: number;
  seats: number;
  /** Món trong thực đơn sắp hết trên quầy (≤ 2 suất) */
  lowStock: string[];
  pests: number;
  vipInside: boolean;
  rushLeft: number;
  rushCooldown: number;
}

const EAT_SECONDS = 4;
const PATIENCE = 40;
const REST_SECONDS = 6;
const COST = { collect: 3, serve: 2, clean: 1 } as const;
const LOW_STOCK = 2;
const GROUP_CHANCE = 0.18;

const SHIRTS = ["#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#f97316", "#14b8a6", "#ec4899", "#eab308", "#6366f1", "#0ea5e9"];
const PANTS = ["#1e3a8a", "#374151", "#78350f", "#0f172a", "#44403c", "#1f2937"];
const HAIR = ["#1c1917", "#422006", "#57534e", "#7c2d12", "#a16207", "#d6d3d1"];
const SKIN = ["#fcd9b6", "#f1c29b", "#e0a878", "#c98d5b", "#ffe1c4"];

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const center = (c: Cell): Vec => ({ x: c.gx + 0.5, y: c.gy + 0.5 });
const cellAt = (v: Vec): Cell => ({ gx: Math.floor(v.x), gy: Math.floor(v.y) });
const key = (c: Cell) => c.gx * 64 + c.gy;

type Mover = { pos: Vec; path: Vec[]; step: number; facing: 1 | -1 };

function moveAlong(a: Mover, speed: number, dt: number) {
  let left = speed * dt;
  if (a.path.length) a.step += dt * speed * 5;
  while (left > 0 && a.path.length) {
    const t = a.path[0];
    const dx = t.x - a.pos.x;
    const dy = t.y - a.pos.y;
    const d = Math.hypot(dx, dy);
    const sx = dx - dy;
    if (Math.abs(sx) > 0.01) a.facing = sx > 0 ? 1 : -1;
    if (d <= left) {
      a.pos = { x: t.x, y: t.y };
      a.path.shift();
      left -= d;
    } else {
      a.pos = { x: a.pos.x + (dx / d) * left, y: a.pos.y + (dy / d) * left };
      left = 0;
    }
  }
  return a.path.length === 0;
}

export class Simulation {
  readonly n: number;
  readonly layout: readonly PlacedItem[];
  readonly readOnly: boolean;
  private grid: Grid;
  private seats: Seat[];
  private seatByChair: Map<string, Seat>;
  private items: Map<string, PlacedItem>;
  private door: PlacedItem | null;
  private counters: PlacedItem[];
  private trashes: PlacedItem[];
  private stoves: PlacedItem[];
  private rests: PlacedItem[];
  private mats: PlacedItem[];
  private capacity: number;
  private patienceExtra: number;
  private clock: () => number;
  private collectHook?: (stoveUid: string) => Promise<boolean>;
  private onEvent?: (e: SimEvent) => void;
  dishOfDay: string | null;

  menu: string[];
  popularity: number;
  mastery: Record<string, number>;
  stoveSlots = new Map<string, CookSlotView>();
  piles = new Map<string, number>();
  private reserved = new Map<string, number>();
  private collecting = new Set<string>();
  private restBusy = new Set<string>();

  customers: SimCustomer[] = [];
  staff: SimStaff[] = [];
  dirty = new Set<string>();
  pests: SimPest[] = [];
  private occupied = new Map<string, number>();
  private cleaning = new Set<string>();
  floats: FloatingText[] = [];

  private pendingServed = new Map<string, number>();
  private pendingAngry = 0;
  private pendingEnergy = new Map<string, number>();
  private pendingRested = new Map<string, number>();
  private pendingVip: string[] = [];
  private pendingVipAngry = 0;
  private pendingPests = 0;
  private pendingCleaned = 0;
  private pendingTipped = new Map<string, number>();
  private entertainDebt = new Map<string, number>();
  unsyncedCoins = 0;
  unsyncedExp = 0;

  private nextId = 1;
  private spawnIn = 0.5;
  private vipIn = VIP.everySec * (0.35 + Math.random() * 0.4);
  private pestIn = 20;
  rushLeft = 0;
  rushCooldown = 0;

  constructor(init: SimInit) {
    this.n = init.gridSize;
    this.layout = init.layout;
    this.readOnly = !!init.readOnly;
    this.clock = init.clock;
    this.collectHook = init.collect;
    this.onEvent = init.onEvent;
    this.dishOfDay = init.dishOfDay ?? null;
    this.menu = [...init.menuIds];
    this.popularity = init.popularity;
    this.mastery = { ...init.mastery };
    this.grid = buildGrid(this.n, this.layout);
    this.seats = seatsOf(this.layout);
    this.seatByChair = new Map(this.seats.map((s) => [s.chairUid, s]));
    this.items = new Map(this.layout.map((i) => [i.uid, i]));
    const ofKind = (k: string) => this.layout.filter((i) => FURNITURE[i.itemId]?.kind === k);
    this.door = ofKind("door")[0] ?? null;
    this.counters = ofKind("counter");
    this.trashes = ofKind("trash");
    this.stoves = ofKind("stove");
    this.rests = ofKind("rest");
    this.mats = ofKind("stage");
    this.capacity = counterCapacity(this.layout);
    this.patienceExtra = patienceBonus(this.layout);
    this.setSlots(init.slots);
    this.setStaff(init.staff);
  }

  /* ───────── Đồng bộ từ server ───────── */

  setSlots(slots: readonly CookSlotView[]) {
    this.stoveSlots.clear();
    this.piles.clear();
    for (const s of slots) {
      if (isPile(s)) {
        const left = s.servingsLeft - (this.pendingServed.get(s.recipeId) ?? 0);
        if (left > 0) this.piles.set(s.recipeId, left);
      } else this.stoveSlots.set(s.stoveUid, s);
    }
    for (const uid of [...this.collecting]) if (!this.stoveSlots.has(uid)) this.collecting.delete(uid);
  }

  setStaff(views: readonly StaffView[]) {
    const byId = new Map(this.staff.map((s) => [s.id, s]));
    this.staff = views.map((v) => {
      const old = byId.get(v.id);
      if (old) {
        if (old.role !== v.role) {
          this.release(old);
          old.task = { type: "idle" };
          old.path = [];
          old.carry = null;
        }
        Object.assign(old, { energy: v.energy, status: v.status, outfit: v.outfit, name: v.name, role: v.role });
        if (v.status === "RESTING") old.hidden = false;
        return old;
      }
      const sameRole = views.filter((x) => x.role === v.role);
      const s: SimStaff = {
        id: v.id,
        role: v.role,
        name: v.name,
        outfit: v.outfit,
        energy: v.energy,
        status: v.status,
        pos: { x: 0, y: 0 },
        path: [],
        task: { type: "idle" },
        carry: null,
        step: 0,
        facing: 1,
        asleep: false,
        hidden: false,
      };
      s.pos = center(this.homeOf(s, sameRole.indexOf(v)));
      return s;
    });
  }

  setMenu(menu: readonly string[]) {
    this.menu = [...menu];
  }

  drain(): SimDrain {
    const out: SimDrain = {
      served: [...this.pendingServed].map(([recipeId, count]) => ({ recipeId, count })),
      angryCount: this.pendingAngry,
      energy: [...this.pendingEnergy].map(([staffId, spent]) => ({ staffId, spent: Math.round(spent) })).filter((e) => e.spent > 0),
      rested: [...this.pendingRested].map(([staffId, count]) => ({ staffId, count })),
      vip: [...this.pendingVip],
      vipAngry: this.pendingVipAngry,
      pests: this.pendingPests,
      cleaned: this.pendingCleaned,
      tipped: [...this.pendingTipped].map(([recipeId, count]) => ({ recipeId, count })),
    };
    this.pendingServed.clear();
    this.pendingEnergy.clear();
    this.pendingRested.clear();
    this.pendingTipped.clear();
    this.pendingVip = [];
    this.pendingVipAngry = 0;
    this.pendingPests = 0;
    this.pendingCleaned = 0;
    this.pendingAngry = 0;
    this.unsyncedCoins = 0;
    this.unsyncedExp = 0;
    return out;
  }

  restore(d: SimDrain) {
    for (const s of d.served) this.pendingServed.set(s.recipeId, (this.pendingServed.get(s.recipeId) ?? 0) + s.count);
    for (const e of d.energy) this.pendingEnergy.set(e.staffId, (this.pendingEnergy.get(e.staffId) ?? 0) + e.spent);
    for (const r of d.rested) this.pendingRested.set(r.staffId, (this.pendingRested.get(r.staffId) ?? 0) + r.count);
    this.pendingAngry += d.angryCount;
    this.pendingVip.push(...d.vip);
    this.pendingVipAngry += d.vipAngry;
    this.pendingPests += d.pests;
    this.pendingCleaned += d.cleaned;
    for (const t of d.tipped) this.pendingTipped.set(t.recipeId, (this.pendingTipped.get(t.recipeId) ?? 0) + t.count);
    for (const s of d.served) {
      const r = RECIPES[s.recipeId];
      if (!r) continue;
      this.unsyncedCoins += sellPrice(r, this.mastery[r.id] ?? 0) * s.count;
      this.unsyncedExp += dishExp(r, this.mastery[r.id] ?? 0) * s.count;
    }
  }

  hasPending() {
    return (
      this.pendingServed.size > 0 ||
      this.pendingAngry > 0 ||
      this.pendingEnergy.size > 0 ||
      this.pendingRested.size > 0 ||
      this.pendingVipAngry > 0 ||
      this.pendingPests > 0 ||
      this.pendingCleaned > 0
    );
  }

  /* ───────── Truy vấn cho renderer / HUD ───────── */

  pileList() {
    return [...this.piles].map(([recipeId, left]) => ({ recipeId, left }));
  }

  tablePlates(): { cell: Cell; recipeId: string | null; dirty: boolean }[] {
    const out: { cell: Cell; recipeId: string | null; dirty: boolean }[] = [];
    for (const c of this.customers)
      if (c.state === "eating" && c.chairUid) {
        const s = this.seatByChair.get(c.chairUid);
        if (s) out.push({ cell: s.tableCell, recipeId: c.order, dirty: false });
      }
    for (const uid of this.dirty) {
      const s = this.seatByChair.get(uid);
      if (s && !this.staff.some((st) => st.task.type === "clean" && st.task.chairUid === uid && st.task.phase === "toTrash"))
        out.push({ cell: s.tableCell, recipeId: null, dirty: true });
    }
    return out;
  }

  stoveReady(uid: string) {
    const s = this.stoveSlots.get(uid);
    return !!s && (s.status === "READY" || s.finishAt <= this.clock());
  }

  status(): SimStatus {
    const ready = this.stoves.filter((s) => this.stoveReady(s.uid));
    return {
      readyStoves: ready.length,
      counterFull: ready.some((s) => !this.canPile(this.stoveSlots.get(s.uid)!.recipeId)),
      waitingNoFood: this.customers.filter((c) => c.state === "seated" && !c.waiterId && c.order && !this.piles.get(c.order)).length,
      sleeping: this.staff.filter((s) => s.asleep).length,
      dirty: this.dirty.size,
      customers: this.customers.filter((c) => c.state !== "passing").length,
      seats: this.seats.length,
      lowStock: this.menu.filter((id) => {
        const left = this.piles.get(id) ?? 0;
        return left > 0 && left <= LOW_STOCK;
      }),
      pests: this.pests.length,
      vipInside: this.customers.some((c) => c.isVip && c.state !== "passing" && c.state !== "leaving"),
      rushLeft: Math.ceil(this.rushLeft),
      rushCooldown: Math.ceil(this.rushCooldown),
    };
  }

  /** Giá một suất kèm hệ số món đặc biệt (để hiện chữ bay; server tự tính lại) */
  private priceOf(recipeId: string) {
    const r = RECIPES[recipeId];
    if (!r) return { coins: 0, exp: 0, base: 0 };
    const base = sellPrice(r, this.mastery[r.id] ?? 0);
    const exp = dishExp(r, this.mastery[r.id] ?? 0);
    const special = recipeId === this.dishOfDay;
    return { base, coins: special ? Math.round(base * DISH_OF_DAY.coins) : base, exp: special ? Math.round(exp * DISH_OF_DAY.exp) : exp };
  }

  /** Món còn bán được: có trên quầy, đang nấu / đã chín trên bếp, hoặc đang xếp hàng nấu */
  available(recipeId: string) {
    if ((this.piles.get(recipeId) ?? 0) > 0) return true;
    for (const s of this.stoveSlots.values()) if (s.recipeId === recipeId || s.queuedRecipeId === recipeId) return true;
    return false;
  }

  /* ───────── Vòng lặp ───────── */

  /** Kích hoạt Giờ Vàng hút khách trong 60 giây (hồi chiêu 3 phút) */
  triggerRushHour() {
    if (this.readOnly || this.rushLeft > 0 || this.rushCooldown > 0) return false;
    this.rushLeft = 60;
    this.rushCooldown = 180;
    this.spawnIn = Math.min(this.spawnIn, 0.25);
    this.onEvent?.("vip");
    return true;
  }

  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.1);
    if (this.rushLeft > 0) this.rushLeft = Math.max(0, this.rushLeft - dt);
    else if (this.rushCooldown > 0) this.rushCooldown = Math.max(0, this.rushCooldown - dt);
    this.spawn(dt);
    for (const c of [...this.customers]) this.updateCustomer(c, dt);
    for (const s of this.staff) this.updateStaff(s, dt);
    this.updatePests(dt);
    for (const f of this.floats) f.age += dt;
    if (this.floats.length) this.floats = this.floats.filter((f) => f.age < 1.6);
  }

  private float(pos: Vec, text: string, color: string, icon: FloatingText["icon"]) {
    this.floats.push({ id: this.nextId++, x: pos.x, y: pos.y, text, color, icon, age: 0 });
  }

  /* ───────── Khách ───────── */

  private takenChairs() {
    const s = new Set<string>(this.occupied.keys());
    for (const d of this.dirty) s.add(d);
    return s;
  }

  /** Quán "mở cửa" khi có món trong thực đơn đang bày trên quầy hoặc đang nấu */
  private isOpen() {
    return this.menu.some((id) => this.available(id));
  }

  /** Hoạt náo viên đang đứng vẫy (còn sức) */
  private entertainers() {
    return this.staff.filter((s) => s.role === "ENTERTAINER" && s.status === "WORKING" && !s.asleep && !s.hidden && s.task.type === "entertain" && !s.path.length).length;
  }

  private spawn(dt: number) {
    this.spawnIn -= dt;
    this.vipIn -= dt;
    if (this.spawnIn > 0) return;
    const hype = this.entertainers();
    const rushMult = this.rushLeft > 0 ? 2.2 : 1;
    this.spawnIn = (1.2 + Math.random() * 1.6) / ((1 + 0.3 * Math.min(hype, 2)) * rushMult);
    if (this.customers.filter((c) => c.state === "passing").length >= 12) return;
    const fromTop = Math.random() < 0.5;
    const sx = -0.88 + (Math.random() - 0.5) * 0.32;
    const startY = fromTop ? -3.5 : this.n + 3.5;
    const endY = fromTop ? this.n + 3.5 : -3.5;
    const base = 0.15 + (this.popularity / 100) * 0.55;
    const open = !!this.door && this.isOpen();
    const chance = open ? Math.min(0.98, base + 0.12 * Math.min(hype, 2) + (this.rushLeft > 0 ? 0.25 : 0)) : 0;
    let wantsIn = Math.random() < chance;
    // Khách VIP: khoảng 12 phút một lần khi quán đang mở
    let vip = false;
    if (!this.readOnly && open && this.vipIn <= 0 && !this.customers.some((c) => c.isVip)) {
      vip = wantsIn = true;
      this.vipIn = VIP.everySec * (0.85 + Math.random() * 0.3);
      this.onEvent?.("vip");
    }
    const group = wantsIn && !vip && Math.random() < GROUP_CHANCE ? this.nextId + 1000 : null;
    const make = (offset: number): SimCustomer => ({
      id: this.nextId++,
      pos: { x: sx + offset * 0.12, y: startY - (fromTop ? offset : -offset) },
      path: wantsIn && this.door ? [{ x: sx + offset * 0.12, y: this.door.gy + 0.5 }] : [{ x: sx, y: endY }],
      state: "passing",
      wantsIn,
      shirt: pick(SHIRTS),
      pants: pick(PANTS),
      hair: pick(HAIR),
      skin: pick(SKIN),
      chairUid: null,
      order: null,
      patience: PATIENCE,
      maxPatience: PATIENCE,
      waiterId: null,
      timer: 0,
      angry: false,
      step: Math.random() * 10,
      facing: fromTop ? -1 : 1,
      isVip: vip,
      groupId: group,
      soldOut: false,
      scared: false,
      waitingPartner: false,
    });
    this.customers.push(make(0));
    if (group) this.customers.push(make(0.8));
  }

  private partnerOf(c: SimCustomer) {
    return c.groupId === null ? undefined : this.customers.find((x) => x.groupId === c.groupId && x.id !== c.id);
  }

  /** Hai ghế sạch cùng một bàn cho khách đi cặp */
  private pairSeats() {
    const taken = this.takenChairs();
    const byTable = new Map<string, typeof this.seats>();
    for (const s of this.seats) if (!taken.has(s.chairUid)) byTable.set(s.tableUid, [...(byTable.get(s.tableUid) ?? []), s]);
    for (const list of byTable.values()) if (list.length >= 2) return [list[0], list[1]] as const;
    return null;
  }

  private walkOff(c: SimCustomer) {
    c.path.push({ x: -0.88, y: Math.random() < 0.5 ? -3.5 : this.n + 3.5 });
  }

  private updateCustomer(c: SimCustomer, dt: number) {
    switch (c.state) {
      case "passing": {
        if (!moveAlong(c, 1.5, dt)) return;
        if (c.wantsIn && this.door) {
          c.wantsIn = false;
          const doorCell = { gx: this.door.gx, gy: this.door.gy };
          const partner = this.partnerOf(c);
          // Người đi sau của cặp: ghế đã được giữ sẵn
          if (c.chairUid) {
            const seat = this.seatByChair.get(c.chairUid);
            const route = seat ? astar(this.grid, doorCell, [seat.chair]) : null;
            if (seat && route) {
              c.state = "walkIn";
              c.path = route.map(center);
              return;
            }
            this.occupied.delete(c.chairUid);
            c.chairUid = null;
            this.walkOff(c);
            return;
          }
          if (partner && partner.state === "passing") {
            const pair = this.pairSeats();
            const route = pair ? astar(this.grid, doorCell, [pair[0].chair]) : null;
            if (pair && route) {
              this.occupied.set(pair[0].chairUid, c.id);
              this.occupied.set(pair[1].chairUid, partner.id);
              c.chairUid = pair[0].chairUid;
              partner.chairUid = pair[1].chairUid;
              c.state = "walkIn";
              c.path = route.map(center);
              return;
            }
            // Không có hai ghế cạnh nhau: cả cặp đi tiếp
            partner.wantsIn = false;
            partner.groupId = null;
            partner.path = [{ x: partner.pos.x, y: c.facing > 0 ? -3.5 : this.n + 3.5 }];
            c.groupId = null;
            this.walkOff(c);
            return;
          }
          const seat = findAvailableSeat(this.n, this.layout, this.takenChairs());
          const route = seat ? astar(this.grid, doorCell, [seat.chair]) : null;
          if (seat && route) {
            this.occupied.set(seat.chairUid, c.id);
            c.chairUid = seat.chairUid;
            c.state = "walkIn";
            c.path = route.map(center);
            return;
          }
          this.walkOff(c);
          return;
        }
        this.customers = this.customers.filter((x) => x !== c);
        return;
      }
      case "walkIn": {
        if (!moveAlong(c, 1.6, dt)) return;
        const seat = c.chairUid ? this.seatByChair.get(c.chairUid) : null;
        if (seat) c.facing = seat.dir.gx - seat.dir.gy >= 0 ? 1 : -1;
        c.state = "seated";
        c.order = this.chooseOrder();
        c.patience = c.maxPatience = PATIENCE + Math.round(this.popularity / 10) + this.patienceExtra;
        return;
      }
      case "seated": {
        if (c.waiterId) return;
        // Món vừa hết sạch (không còn trên quầy, không nấu): khách bỏ về
        if (c.order && !this.available(c.order)) {
          c.soldOut = true;
          this.angryLeave(c, "-2");
          this.onEvent?.("soldOut");
          return;
        }
        c.patience -= dt;
        if (c.patience > 0) return;
        this.angryLeave(c, c.isVip ? `-${VIP.angry}` : "-2");
        return;
      }
      case "eating": {
        c.timer -= dt;
        if (c.timer > 0) return;
        if (!c.waitingPartner) {
          c.waitingPartner = true;
          if (c.order) {
            const pr = this.priceOf(c.order);
            const coins = pr.coins + (c.isVip ? (VIP.coins - 1) * pr.base : 0);
            this.float({ x: c.pos.x, y: c.pos.y - 0.2 }, `+${coins}`, "#b45309", "coin");
            this.float({ x: c.pos.x + 0.35, y: c.pos.y + 0.35 }, `+${pr.exp} EXP`, "#7c3aed", "none");
            if (c.isVip) this.float({ x: c.pos.x - 0.3, y: c.pos.y - 0.5 }, `+${VIP.popularity}`, "#e11d48", "star");
            this.onEvent?.("coin");
          }
        }
        // Khách đi cặp đợi bạn ăn xong rồi cùng về, để lại tip
        const p = this.partnerOf(c);
        if (p && (p.state === "walkIn" || p.state === "seated" || (p.state === "eating" && !p.waitingPartner))) return;
        if (p && p.state === "eating") {
          for (const x of [c, p]) {
            if (!x.order) continue;
            const tip = Math.max(1, Math.round(this.priceOf(x.order).base * GROUP_TIP));
            this.pendingTipped.set(x.order, (this.pendingTipped.get(x.order) ?? 0) + 1);
            this.unsyncedCoins += tip;
            this.float({ x: x.pos.x + 0.2, y: x.pos.y - 0.6 }, `Tip +${tip}`, "#0f766e", "coin");
          }
          this.leave(p, true);
        }
        this.leave(c, true);
        return;
      }
      case "leaving": {
        if (!moveAlong(c, 1.6, dt)) return;
        this.customers = this.customers.filter((x) => x !== c);
      }
    }
  }

  private chooseOrder() {
    const menu = this.menu.filter((id) => RECIPES[id]);
    if (!menu.length) return null;
    const inStock = menu.filter((id) => (this.piles.get(id) ?? 0) - (this.reserved.get(id) ?? 0) > 0);
    // Món đặc biệt hôm nay được gọi nhiều hơn
    if (this.dishOfDay && inStock.includes(this.dishOfDay) && Math.random() < 0.35) return this.dishOfDay;
    if (inStock.length && Math.random() < 0.85) return pick(inStock);
    const soon = menu.filter((id) => this.available(id));
    return pick(soon.length ? soon : menu);
  }

  /** Khách bỏ về giận (hết kiên nhẫn, hết món, bị chuột doạ) */
  private angryLeave(c: SimCustomer, label: string) {
    c.angry = true;
    if (c.isVip) this.pendingVipAngry += 1;
    else this.pendingAngry += 1;
    this.float(c.pos, label, "#e11d48", "star");
    this.onEvent?.("angry");
    this.leave(c, false);
  }

  private leave(c: SimCustomer, dirtyPlate: boolean) {
    if (c.chairUid) {
      this.occupied.delete(c.chairUid);
      if (dirtyPlate) this.dirty.add(c.chairUid);
    }
    c.state = "leaving";
    c.path = [];
    const seat = c.chairUid ? this.seatByChair.get(c.chairUid) : null;
    if (seat && this.door) {
      const route = astar(this.grid, seat.chair, [{ gx: this.door.gx, gy: this.door.gy }]);
      if (route) c.path = route.slice(1).map(center);
    }
    c.path.push({ x: -0.88, y: (this.door?.gy ?? 3) + 0.5 });
    this.walkOff(c);
  }

  /* ───────── Nhân viên ───────── */

  /** Ô kề đồ vật, ưu tiên phía trước (gần người xem) để nhân viên không bị đồ che */
  private frontCells(item: PlacedItem | undefined) {
    if (!item) return [];
    return adjacentCells(this.grid, cellsOf(item, FURNITURE[item.itemId]!)).sort((a, b) => b.gx + b.gy - (a.gx + a.gy));
  }

  private homeOf(s: Pick<SimStaff, "role">, iRaw: number): Cell {
    const i = Math.max(0, iRaw);
    const nth = (list: PlacedItem[], avoid: Set<number>) => {
      const item = list[i % Math.max(1, list.length)];
      const adj = this.frontCells(item).filter((c) => !avoid.has(key(c)));
      return adj[Math.floor(i / Math.max(1, list.length)) % Math.max(1, adj.length)];
    };
    const chefSpots = new Set(this.stoves.map((st) => this.frontCells(st)[0]).filter(Boolean).map(key));
    switch (s.role) {
      case "CHEF":
        return nth(this.stoves, new Set()) ?? this.anyFree(i);
      case "WAITER":
        return nth(this.counters, chefSpots) ?? this.anyFree(i + 3);
      case "CLEANER":
        return nth(this.trashes, chefSpots) ?? this.anyFree(i + 5);
      case "ENTERTAINER": {
        const mat = this.mats[i % Math.max(1, this.mats.length)];
        if (mat) return { gx: mat.gx, gy: mat.gy };
        return this.door ? { gx: this.door.gx, gy: this.door.gy } : this.anyFree(i + 7);
      }
    }
  }

  private anyFree(seed: number): Cell {
    const free: Cell[] = [];
    for (let x = 0; x < this.n; x++) for (let y = 0; y < this.n; y++) if (walkable(this.grid, { gx: x, gy: y })) free.push({ gx: x, gy: y });
    return free[seed % Math.max(1, free.length)] ?? { gx: 0, gy: 0 };
  }

  private routeToItem(s: SimStaff, item: PlacedItem | undefined, near?: Cell) {
    if (!item) return null;
    const def = FURNITURE[item.itemId];
    if (!def) return null;
    let goals = near ? adjacentCells(this.grid, [near]) : [];
    if (!goals.length) goals = adjacentCells(this.grid, cellsOf(item, def));
    const route = astar(this.grid, cellAt(s.pos), goals);
    return route ? route.slice(1).map(center) : null;
  }

  private nearest(s: SimStaff, list: readonly PlacedItem[]) {
    let best: PlacedItem | undefined;
    let bestD = Infinity;
    for (const it of list) {
      const d = Math.abs(it.gx - s.pos.x) + Math.abs(it.gy - s.pos.y);
      if (d < bestD) [best, bestD] = [it, d];
    }
    return best;
  }

  private canPile(recipeId: string) {
    if (this.piles.has(recipeId)) return true;
    const pending = new Set([...this.collecting].map((u) => this.stoveSlots.get(u)?.recipeId).filter((r): r is string => !!r && !this.piles.has(r)));
    pending.delete(recipeId);
    return this.piles.size + pending.size < this.capacity;
  }

  private spend(s: SimStaff, cost: number) {
    s.energy = Math.max(0, s.energy - cost);
    this.pendingEnergy.set(s.id, (this.pendingEnergy.get(s.id) ?? 0) + cost);
  }

  private speed(s: SimStaff) {
    return 2.3 * (s.energy < 20 ? 0.55 : 1);
  }

  private cleanerWorking() {
    return this.staff.some((s) => s.role === "CLEANER" && s.status === "WORKING" && s.energy > 0);
  }

  private release(s: SimStaff) {
    const t = s.task;
    if (t.type === "clean") this.cleaning.delete(t.chairUid);
    if (t.type === "rest") this.restBusy.delete(t.itemUid);
    if (t.type === "collect") this.collecting.delete(t.stoveUid);
    if (t.type === "serve") {
      const c = this.customers.find((x) => x.id === t.customerId);
      if (c && t.phase === "toCounter") {
        c.waiterId = null;
        this.reserved.set(t.recipeId, Math.max(0, (this.reserved.get(t.recipeId) ?? 0) - 1));
      }
    }
  }

  private updateStaff(s: SimStaff, dt: number) {
    if (s.status === "RESTING") {
      s.asleep = false;
      s.hidden = false;
      s.energy = Math.min(100, s.energy + dt / 18);
      return;
    }
    const t = s.task;
    if (t.type === "rest" && t.phase === "inside") {
      t.timer -= dt;
      if (t.timer > 0) return;
      const item = this.items.get(t.itemUid);
      const gain = FURNITURE[item?.itemId ?? ""]?.restEnergy ?? 35;
      s.energy = Math.min(100, s.energy + gain);
      s.hidden = false;
      this.restBusy.delete(t.itemUid);
      this.pendingRested.set(s.id, (this.pendingRested.get(s.id) ?? 0) + 1);
      this.float(s.pos, `+${gain}`, "#0284c7", "none");
      return this.done(s);
    }
    if (t.type === "entertain") {
      // Đứng vẫy khách: mất 1 năng lượng mỗi 10 giây
      if (!s.path.length) {
        const debt = (this.entertainDebt.get(s.id) ?? 0) + dt / 10;
        if (debt >= 1) {
          this.spend(s, 1);
          this.entertainDebt.set(s.id, debt - 1);
        } else this.entertainDebt.set(s.id, debt);
        if (s.energy < 20 && this.rests.length) this.done(s);
        else if (s.energy <= 0) {
          s.asleep = true;
          this.done(s);
        }
      }
    }
    if (s.task.type === "idle") {
      s.asleep = s.energy <= 0;
      if (s.asleep) return;
      this.assign(s);
    }
    if (moveAlong(s, this.speed(s), dt)) this.arrive(s);
  }

  /** Nhân viên mệt tự tìm WC / ghế nghỉ còn trống */
  private tryRest(s: SimStaff) {
    if (s.energy >= 20) return false;
    for (const item of this.rests) {
      if (this.restBusy.has(item.uid)) continue;
      const route = this.routeToItem(s, item);
      if (!route) continue;
      this.restBusy.add(item.uid);
      s.task = { type: "rest", itemUid: item.uid, phase: "go", timer: REST_SECONDS };
      s.path = route;
      return true;
    }
    return false;
  }

  private assign(s: SimStaff) {
    if (this.readOnly) {
      if (s.role === "ENTERTAINER") return this.goEntertain(s);
      if (!s.path.length && Math.random() < 0.004) this.wander(s);
      return;
    }
    if (this.tryRest(s)) return;
    if (s.role === "CHEF") {
      for (const stove of this.stoves) {
        const slot = this.stoveSlots.get(stove.uid);
        if (!slot || this.collecting.has(stove.uid) || !this.stoveReady(stove.uid) || !this.canPile(slot.recipeId)) continue;
        if (this.staff.some((o) => o.task.type === "collect" && o.task.stoveUid === stove.uid)) continue;
        const route = this.routeToItem(s, stove);
        if (!route) continue;
        s.task = { type: "collect", stoveUid: stove.uid, phase: "toStove" };
        s.path = route;
        return;
      }
      return this.goHome(s);
    }
    if (s.role === "ENTERTAINER") return this.goEntertain(s);
    if (s.role === "WAITER") {
      const waiting = this.customers
        .filter((c) => c.state === "seated" && !c.waiterId && c.order && (this.piles.get(c.order) ?? 0) - (this.reserved.get(c.order) ?? 0) > 0)
        .sort((a, b) => Number(b.isVip) - Number(a.isVip) || a.patience - b.patience);
      for (const c of waiting) {
        const route = this.routeToItem(s, this.nearest(s, this.counters));
        if (!route) break;
        c.waiterId = s.id;
        this.reserved.set(c.order!, (this.reserved.get(c.order!) ?? 0) + 1);
        s.task = { type: "serve", customerId: c.id, recipeId: c.order!, phase: "toCounter" };
        s.path = route;
        return;
      }
    }
    // Dọn đĩa: tạp vụ, hoặc phục vụ khi quán không có tạp vụ đang làm
    if (s.role === "CLEANER" || (s.role === "WAITER" && !this.cleanerWorking())) {
      for (const chairUid of this.dirty) {
        if (this.cleaning.has(chairUid)) continue;
        const seat = this.seatByChair.get(chairUid);
        const route = seat ? this.routeToItem(s, this.items.get(seat.tableUid), seat.tableCell) : null;
        if (!route) continue;
        this.cleaning.add(chairUid);
        s.task = { type: "clean", chairUid, phase: "toTable" };
        s.path = route;
        return;
      }
    }
    this.goHome(s);
  }

  private goEntertain(s: SimStaff) {
    const idx = this.staff.filter((x) => x.role === "ENTERTAINER").indexOf(s);
    const mat = this.mats[Math.max(0, idx) % Math.max(1, this.mats.length)];
    const here = cellAt(s.pos);
    s.task = { type: "entertain" };
    if (mat) {
      if (here.gx === mat.gx && here.gy === mat.gy) return;
      const route = astar(this.grid, here, [{ gx: mat.gx, gy: mat.gy }]);
      s.path = route ? route.slice(1).map(center) : [];
      return;
    }
    // Không có thảm: đứng trên vỉa hè cạnh cửa
    if (!this.door) return;
    const spot = { x: this.door.gx + 1.5 + idx * 0.8, y: this.n + 0.25 };
    if (Math.hypot(s.pos.x - spot.x, s.pos.y - spot.y) < 0.1) return;
    if (s.pos.y > this.n) {
      s.path = [spot];
      return;
    }
    const route = astar(this.grid, here, [{ gx: this.door.gx, gy: this.door.gy }]);
    s.path = [...(route ? route.slice(1).map(center) : []), { x: this.door.gx + 0.5, y: this.n + 0.25 }, spot];
  }

  private goHome(s: SimStaff) {
    if (s.path.length) return;
    const sameRole = this.staff.filter((x) => x.role === s.role);
    const home = this.homeOf(s, sameRole.indexOf(s));
    const here = cellAt(s.pos);
    if (here.gx === home.gx && here.gy === home.gy) {
      if (Math.random() < 0.002) this.wander(s);
      return;
    }
    const route = astar(this.grid, here, [home]);
    if (route) s.path = route.slice(1).map(center);
  }

  private wander(s: SimStaff) {
    const opts = adjacentCells(this.grid, [cellAt(s.pos)]);
    if (opts.length) s.path = [center(pick(opts))];
  }

  private arrive(s: SimStaff) {
    const t = s.task;
    if (t.type === "rest") {
      if (t.phase === "go") {
        s.task = { ...t, phase: "inside", timer: REST_SECONDS };
        s.hidden = true;
      }
      return;
    }
    if (t.type === "collect") {
      const stove = this.items.get(t.stoveUid);
      const slot = this.stoveSlots.get(t.stoveUid);
      if (t.phase === "toStove") {
        if (!slot || !this.stoveReady(t.stoveUid)) return this.done(s);
        s.carry = { kind: "pot", recipeId: slot.recipeId };
        this.collecting.add(t.stoveUid);
        const route = this.routeToItem(s, this.nearest(s, this.counters));
        if (!route) {
          this.collecting.delete(t.stoveUid);
          return this.done(s);
        }
        s.task = { ...t, phase: "toCounter" };
        s.path = route;
        return;
      }
      this.spend(s, COST.collect);
      const uid = t.stoveUid;
      this.done(s);
      if (!stove || !this.collectHook) {
        this.collecting.delete(uid);
        return;
      }
      this.collectHook(uid)
        .then((ok) => {
          if (!ok) this.collecting.delete(uid);
        })
        .catch(() => this.collecting.delete(uid));
      return;
    }
    if (t.type === "serve") {
      const c = this.customers.find((x) => x.id === t.customerId);
      if (t.phase === "toCounter") {
        this.reserved.set(t.recipeId, Math.max(0, (this.reserved.get(t.recipeId) ?? 0) - 1));
        const left = this.piles.get(t.recipeId) ?? 0;
        if (!c || c.state !== "seated" || left <= 0) {
          if (c) c.waiterId = null;
          return this.done(s);
        }
        if (left <= 1) this.piles.delete(t.recipeId);
        else this.piles.set(t.recipeId, left - 1);
        this.pendingServed.set(t.recipeId, (this.pendingServed.get(t.recipeId) ?? 0) + 1);
        const pr = this.priceOf(t.recipeId);
        this.unsyncedCoins += pr.coins + (c.isVip ? (VIP.coins - 1) * pr.base : 0);
        this.unsyncedExp += pr.exp;
        if (c.isVip) {
          this.pendingVip.push(t.recipeId);
          this.onEvent?.("vipServed");
        }
        this.onEvent?.("serve");
        s.carry = { kind: "dish", recipeId: t.recipeId };
        const seat = c.chairUid ? this.seatByChair.get(c.chairUid) : undefined;
        const route = seat ? this.routeToItem(s, this.items.get(seat.tableUid), seat.tableCell) : null;
        s.task = { ...t, phase: "toTable" };
        s.path = route ?? [];
        return;
      }
      if (c && c.state === "seated") {
        c.state = "eating";
        c.timer = EAT_SECONDS;
      }
      this.spend(s, COST.serve);
      return this.done(s);
    }
    if (t.type === "clean") {
      if (t.phase === "toTable") {
        if (!this.dirty.has(t.chairUid)) {
          this.cleaning.delete(t.chairUid);
          return this.done(s);
        }
        s.carry = { kind: "dirty" };
        const route = this.routeToItem(s, this.nearest(s, this.trashes));
        s.task = { ...t, phase: "toTrash" };
        s.path = route ?? [];
        return;
      }
      this.dirty.delete(t.chairUid);
      this.cleaning.delete(t.chairUid);
      this.spend(s, COST.clean);
      if (!this.readOnly) this.pendingCleaned += 1;
      return this.done(s);
    }
  }

  private done(s: SimStaff) {
    s.task = { type: "idle" };
    s.carry = null;
    s.path = [];
  }

  /* ───────── Chuột ───────── */

  private updatePests(dt: number) {
    if (!this.readOnly && this.dirty.size >= 2 && !this.pests.length) {
      this.pestIn -= dt;
      if (this.pestIn <= 0) {
        this.pestIn = 25 + Math.random() * 35;
        this.spawnPest();
      }
    }
    for (const p of [...this.pests]) {
      p.ttl -= dt;
      if (p.ttl <= 0) {
        this.pests = this.pests.filter((x) => x !== p);
        continue;
      }
      if (moveAlong(p, 2.6, dt)) {
        const target = this.anyFree(Math.floor(Math.random() * 997));
        const route = astar(this.grid, cellAt(p.pos), [target]);
        p.path = route ? route.slice(1).map(center) : [];
        if (!p.path.length) p.ttl = Math.min(p.ttl, 0.5);
      }
      // Tạp vụ đi ngang thì đuổi luôn
      const cleaner = this.staff.find((s) => s.role === "CLEANER" && s.status === "WORKING" && !s.asleep && !s.hidden && Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y) < 0.7);
      if (cleaner) {
        this.swat(p.id);
        continue;
      }
      // Chạy tới bàn có khách: khách giật mình bỏ chạy
      const victim = this.customers.find(
        (c) => (c.state === "seated" || (c.state === "eating" && !c.waitingPartner)) && !c.waiterId && Math.hypot(c.pos.x - p.pos.x, c.pos.y - p.pos.y) < 0.85,
      );
      if (victim) {
        victim.scared = true;
        this.angryLeave(victim, "-2");
        this.pests = this.pests.filter((x) => x !== p);
      }
    }
  }

  private spawnPest() {
    const edge: Cell[] = [];
    for (let i = 0; i < this.n; i++)
      for (const c of [
        { gx: 0, gy: i },
        { gx: i, gy: 0 },
      ])
        if (walkable(this.grid, c)) edge.push(c);
    if (!edge.length) return;
    const start = pick(edge);
    this.pests.push({ id: this.nextId++, pos: center(start), path: [], step: 0, facing: 1, ttl: 22 + Math.random() * 10 });
    this.onEvent?.("pest");
  }

  /** Người chơi chạm vào chuột (hoặc tạp vụ đuổi): +10 vàng, server quyết định rơi đồ */
  swat(id: number) {
    const p = this.pests.find((x) => x.id === id);
    if (!p || this.readOnly) return false;
    this.pests = this.pests.filter((x) => x !== p);
    this.pendingPests += 1;
    this.unsyncedCoins += PEST.coins;
    this.float(p.pos, `+${PEST.coins}`, "#b45309", "coin");
    this.onEvent?.("swat");
    return true;
  }
}
