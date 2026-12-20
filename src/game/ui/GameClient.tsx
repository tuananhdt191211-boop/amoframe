"use client";

import Link from "next/link";
import { Application } from "pixi.js";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FURNITURE } from "../data/furniture";
import { ACHIEVEMENT_BY_ID, TUTORIAL_DONE, TUTORIAL_STEPS } from "../data/quests";
import type { DailyReward, FriendsDTO, GameStateDTO, GuestbookEntry, Outfit, PlacedItem, QuizView, StaffRole, StallItem, TradeView, VisitAction, VisitDTO } from "../data/types";
import { rotNext } from "../engine/iso";
import { firstFreeSpot, placementOk, validateFloor2Layout, validateLayout } from "../engine/pathfinding";
import { applyPreset, newUid, starsOf, storeAll } from "../engine/rules";
import { GameRenderer, type DayNightMode, type FloorViewMode, type RendererCallbacks, type TapInfo } from "../engine/renderer";
import { Simulation, type SimDrain, type SimEvent, type SimStatus } from "../engine/simulation";
import { sound, type Sfx } from "../engine/sound";
import { api, errText, fmt, type LiveRes } from "./api";
import { GameSplash } from "./GameSplash";
import { Dock, GemHudBadge, Hint, MapControlsRail, Modal, Toast, TopHud, TutorialBanner, VisitBanner, type DockId } from "./Hud";
import { flyReward } from "./magnet";
import { BuildPanel, BuildToolbar, MenuPanel, StaffPanel, type Draft, type PrevFull } from "./panels";
import { FeedPopover, MysteryGiftModal, QuestsPanel, RewardModal } from "./quests";
import { GuestbookList, PantryPanel, QuizModal, SocialPanel, type QuizResult } from "./social";
import { StreetView } from "./StreetView";
import { MobileScrollPolish } from "./MobileScrollPolish";
import { GemTopUpModal, type TopUpTab } from "./GemTopUpModal";

type Mode = "play" | "build" | "visit";
type Panel = "menu" | "pantry" | "staff" | "social" | null;
type ToastState = { text: string; tone: "ok" | "err" | "info"; id: number };

interface Hud {
  unsyncedCoins: number;
  unsyncedExp: number;
  status: SimStatus | null;
  piles: { recipeId: string; left: number }[];
  energies: Record<string, number>;
  now: number;
}

const EMPTY_HUD: Hud = { unsyncedCoins: 0, unsyncedExp: 0, status: null, piles: [], energies: {}, now: 0 };
const SYNC_MS = 10_000;
/** Nhân viên mệt (≤ mức này) bấm vào thì mở ngay bảng cho ăn / uống */
const TIRED = 30;

const SIM_SFX: Partial<Record<SimEvent, Sfx>> = { coin: "coin", vip: "vip", vipServed: "coin", swat: "swat", soldOut: "error", pest: "click" };

/**
 * Màn chơi: khởi tạo PixiJS (an toàn với Strict Mode), tải trạng thái quán, chạy mô phỏng,
 * gửi kết quả theo lô mỗi 10 giây, và các bảng điều khiển (thực đơn, kho & chợ, trang trí, nhân viên, hàng xóm),
 * hộp quà, đố vui và chế độ ghé quán bạn.
 */
export default function GameClient() {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const simRef = useRef<Simulation | null>(null);
  const offsetRef = useRef(0);
  const syncingRef = useRef(false);
  const handlers = useRef<RendererCallbacks>({ onTap: () => {} });
  const gameRef = useRef<GameStateDTO | null>(null);
  const modeRef = useRef<Mode>("play");

  const [pixiReady, setPixiReady] = useState(false);
  const [pixiError, setPixiError] = useState<string | null>(null);
  const [game, setGame] = useState<GameStateDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sceneKey, setSceneKey] = useState(0);
  const [mode, setMode] = useState<Mode>("play");
  const [panel, setPanel] = useState<Panel>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [visit, setVisit] = useState<VisitDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [gift, setGift] = useState<{ boxes: DailyReward[] | null; picked: number | null } | null>(null);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [topUpTab, setTopUpTab] = useState<TopUpTab | null>(null);
  const [reward, setReward] = useState<{ title: string; reward: DailyReward & { item?: string } } | null>(null);
  const [feedFor, setFeedFor] = useState<string | null>(null);
  const [stall, setStall] = useState<StallItem[] | null>(null);
  const [ownBook, setOwnBook] = useState<GuestbookEntry[] | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const soundState = useSyncExternalStore(sound.subscribe, sound.snapshot, () => "00");
  const bgmMuted = soundState[0] === "1";
  const sfxMuted = soundState[1] === "1";
  const [friends, setFriends] = useState<FriendsDTO | null>(null);
  const [streetOpen, setStreetOpen] = useState(false);
  const [trades, setTrades] = useState<TradeView[] | null>(null);
  const [quiz, setQuiz] = useState<{ question: QuizView | null; result: QuizResult | null } | null>(null);
  const [floorView, setFloorView] = useState<FloorViewMode>("both");
  const [dayNight, setDayNight] = useState<DayNightMode>("auto");
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [coinBump, setCoinBump] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const clock = useCallback(() => Date.now() + offsetRef.current, []);
  const say = useCallback((text: string, tone: ToastState["tone"] = "info") => setToast({ text, tone, id: Date.now() }), []);
  /** Cho đồng xu / EXP bay vào HUD; viên vàng nảy lên khi đồng đầu tiên chạm tới */
  const magnet = useCallback((kind: "coin" | "exp", x: number, y: number, count = 1) => {
    const root = rootRef.current;
    if (!root) return;
    for (let i = 0; i < count; i++) flyReward(root, kind, { x, y }, kind === "coin" && i === 0 ? () => setCoinBump((n) => n + 1) : undefined, i * 70);
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  /* ───────── Âm thanh: chỉ bật sau lần chạm đầu tiên, tạm dừng khi ẩn tab ───────── */
  useEffect(() => {
    const unlock = () => sound.unlock();
    const onVis = () => sound.pause(document.visibilityState === "hidden");
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", onVis);
      sound.dispose();
    };
  }, []);

  /* ───────── PixiJS: init/destroy an toàn khi React 19 Strict Mode mount 2 lần ───────── */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let ready = false;
    const app = new Application();
    app
      .init({ resizeTo: host, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2) })
      .then(() => {
        ready = true;
        // Unmount trước khi init xong: đợi init xong rồi mới destroy
        if (cancelled) {
          app.destroy(true, { children: true });
          return;
        }
        host.appendChild(app.canvas);
        rendererRef.current = new GameRenderer(app, {
          onTap: (t) => handlers.current.onTap(t),
          onDragStart: (t) => handlers.current.onDragStart?.(t) ?? false,
          onDragMove: (c) => handlers.current.onDragMove?.(c),
          onDragEnd: (c) => handlers.current.onDragEnd?.(c),
          onPaintTile: (c) => handlers.current.onPaintTile?.(c),
          onReward: (kind, x, y) => handlers.current.onReward?.(kind, x, y),
        });
        setPixiReady(true);
      })
      .catch(() => {
        if (!cancelled) setPixiError("Trình duyệt này chưa hỗ trợ đồ hoạ WebGL. Thử Chrome hoặc Safari bản mới.");
      });
    const ro = new ResizeObserver(() => rendererRef.current?.fit());
    ro.observe(host);
    return () => {
      cancelled = true;
      ro.disconnect();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      simRef.current = null;
      if (ready) app.destroy(true, { children: true });
    };
  }, []);

  /* ───────── Tải trạng thái ───────── */
  useEffect(() => {
    let alive = true;
    api<GameStateDTO>("state").then(
      (s) => {
        if (!alive) return;
        offsetRef.current = s.now - Date.now();
        gameRef.current = s;
        setGame(s);
        setSceneKey((k) => k + 1);
        if (s.offline) say(`Lúc bạn vắng ${s.offline.minutes} phút, quán bán ${s.offline.served} suất: +${fmt(s.offline.coins)} vàng, +${s.offline.exp} EXP`, "ok");
      },
      (e: unknown) => alive && setLoadError(errText(e)),
    );
    return () => {
      alive = false;
    };
  }, [say]);

  /** Áp dữ liệu mới từ server vào React và mô phỏng (không dựng lại cảnh trừ khi layout đổi) */
  const applyLive = useCallback((res: LiveRes) => {
    offsetRef.current = res.now - Date.now();
    const prev = gameRef.current;
    const sim = simRef.current;
    if (sim && !sim.readOnly) {
      sim.setSlots(res.cookSlots);
      sim.setStaff(res.staff);
      sim.popularity = res.restaurant.popularity;
      sim.mastery = { ...res.restaurant.dishMastery };
      sim.setMenu(res.restaurant.menuIds);
    }
    const r = res.restaurant;
    const sceneChanged =
      !prev ||
      prev.restaurant.gridSize !== r.gridSize ||
      prev.restaurant.wallTheme !== r.wallTheme ||
      prev.restaurant.floorTheme !== r.floorTheme ||
      prev.restaurant.name !== r.name ||
      prev.restaurant.floors !== r.floors ||
      starsOf(prev.restaurant.popularity) !== starsOf(r.popularity) ||
      JSON.stringify(prev.restaurant.exterior) !== JSON.stringify(r.exterior) ||
      JSON.stringify(prev.restaurant.floorTiles) !== JSON.stringify(r.floorTiles) ||
      JSON.stringify(prev.restaurant.floorTilesFloor2) !== JSON.stringify(r.floorTilesFloor2) ||
      JSON.stringify(prev.restaurant.layoutFloor2) !== JSON.stringify(r.layoutFloor2) ||
      JSON.stringify(prev.restaurant.layout) !== JSON.stringify(r.layout);
    const next = prev ? { ...prev, restaurant: r, cookSlots: res.cookSlots, staff: res.staff, quests: res.quests ?? prev.quests } : prev;
    gameRef.current = next;
    setGame(next);
    if (sceneChanged && modeRef.current === "play") setSceneKey((k) => k + 1);
  }, []);

  /* ───────── Đồng bộ theo lô ───────── */
  const flush = useCallback(async () => {
    const sim = simRef.current;
    if (!sim || sim.readOnly || !sim.hasPending() || syncingRef.current) return;
    syncingRef.current = true;
    const d: SimDrain = sim.drain();
    try {
      const res = await api<LiveRes & { levelUp: boolean; unlocked?: string[] }>("sync", d);
      applyLive(res);
      if (res.levelUp) {
        sound.play("levelup");
        say(`Lên cấp ${res.restaurant.level}! Xem món, đồ và sàn mới mở khoá.`, "ok");
      } else if (res.unlocked?.length) {
        sound.play("vip");
        say(`Mở khoá thành tựu: ${res.unlocked.map((id) => ACHIEVEMENT_BY_ID[id]?.title ?? id).join(", ")}`, "ok");
      }
    } catch {
      if (simRef.current === sim) sim.restore(d);
    } finally {
      syncingRef.current = false;
    }
  }, [applyLive, say]);

  useEffect(() => {
    const t = window.setInterval(() => void flush(), SYNC_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [flush]);

  /* ───────── HUD đọc mô phỏng 2–3 lần/giây ───────── */
  useEffect(() => {
    const t = window.setInterval(() => {
      const sim = simRef.current;
      setHud({
        unsyncedCoins: sim && !sim.readOnly ? sim.unsyncedCoins : 0,
        unsyncedExp: sim && !sim.readOnly ? sim.unsyncedExp : 0,
        status: sim && !sim.readOnly ? sim.status() : null,
        piles: sim && !sim.readOnly ? sim.pileList() : [],
        energies: sim ? Object.fromEntries(sim.staff.map((s) => [s.id, s.energy])) : {},
        now: Date.now() + offsetRef.current,
      });
    }, 400);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  /* ───────── Đầu bếp bưng món ra quầy (gọi từ mô phỏng) ───────── */
  const collect = useCallback(
    async (stoveUid: string) => {
      try {
        applyLive(await api<LiveRes>("collect", { stoveUid }));
        sound.play("ting");
        return true;
      } catch (e) {
        say(errText(e), "err");
        return false;
      }
    },
    [applyLive, say],
  );

  /* ───────── Dựng cảnh theo chế độ ───────── */
  useEffect(() => {
    const r = rendererRef.current;
    if (!pixiReady || !r) return;
    r.setClock(clock);
    if (mode === "visit" && visit) {
      r.setHints(false);
      r.setScene({ ...visit.restaurant, stars: starsOf(visit.restaurant.popularity), litter: !visit.swept }, true);
      const sim = new Simulation({
        gridSize: visit.restaurant.gridSize,
        layout: visit.restaurant.layout,
        menuIds: visit.restaurant.menuIds,
        popularity: visit.restaurant.popularity,
        mastery: visit.restaurant.dishMastery,
        slots: visit.cookSlots,
        staff: visit.staff,
        clock,
        readOnly: true,
      });
      simRef.current = sim;
      r.setSim(sim);
      r.setBuild(null);
      return;
    }
    const g = gameRef.current;
    if (!g) return;
    if (mode === "build" && draft) {
      r.setHints(false);
      const layout = draft.activeFloor === 1 && draft.dragging ? draft.layout.filter((i) => i.uid !== draft.dragging) : draft.layout;
      const layoutFloor2 = draft.activeFloor === 2 && draft.dragging ? draft.layoutFloor2.filter((i) => i.uid !== draft.dragging) : draft.layoutFloor2;
      const activeList = draft.activeFloor === 2 ? draft.layoutFloor2 : draft.layout;
      r.setScene({
        gridSize: g.restaurant.gridSize,
        layout,
        layoutFloor2,
        wallTheme: draft.wallTheme,
        floorTheme: draft.floorTheme,
        floorTiles: draft.floorTiles,
        floorTilesFloor2: draft.floorTilesFloor2,
        exterior: draft.exterior,
        floors: g.restaurant.floors,
        name: g.restaurant.name,
        stars: starsOf(g.restaurant.popularity),
        litter: false,
      });
      if (simRef.current) {
        simRef.current = null;
        r.setSim(null);
      }
      r.setBuild({
        selectedUid: draft.selected,
        ghost: draft.ghost,
        ghostValid: draft.ghost ? placementOk(g.restaurant.gridSize, activeList, draft.ghost) : false,
        activeFloor: draft.activeFloor,
        paintTileId: draft.paintTileId,
      });
      return;
    }
    if (mode !== "play") return;
    const old = simRef.current;
    const carry = old && !old.readOnly ? old.drain() : null;
    r.setHints(true);
    r.setBuild(null);
    r.setScene({ ...g.restaurant, stars: starsOf(g.restaurant.popularity), litter: !g.swept });
    const sim = new Simulation({
      gridSize: g.restaurant.gridSize,
      layout: g.restaurant.layout,
      menuIds: g.restaurant.menuIds,
      popularity: g.restaurant.popularity,
      mastery: g.restaurant.dishMastery,
      slots: g.cookSlots,
      staff: g.staff,
      clock,
      collect,
      dishOfDay: g.restaurant.dishOfDayId,
      onEvent: (e) => {
        const sfx = SIM_SFX[e];
        if (sfx) sound.play(sfx);
      },
    });
    if (carry) {
      sim.restore(carry);
      sim.setSlots(g.cookSlots);
    }
    simRef.current = sim;
    r.setSim(sim);
  }, [pixiReady, sceneKey, mode, visit, draft, clock, collect]);

  /* ───────── Thao tác ───────── */

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: (v: T) => string | null) => {
      setBusy(true);
      try {
        const v = await fn();
        const msg = ok?.(v);
        if (msg) say(msg, "ok");
        return v;
      } catch (e) {
        say(errText(e), "err");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [say],
  );

  const cook = (stoveUid: string, recipeId: string) =>
    run(
      () => api<LiveRes>("cook", { stoveUid, recipeId }),
      (res) => {
        applyLive(res);
        setPanel(null);
        sound.play("sizzle");
        return "Đã bắt đầu nấu";
      },
    );

  const queueCook = (stoveUid: string, recipeId: string) =>
    run(
      () => api<LiveRes>("cook", { stoveUid, recipeId, queue: true }),
      (res) => (applyLive(res), sound.play("click"), "Đã xếp hàng: bếp tự nấu khi mẻ này được bưng ra"),
    );

  const unqueueCook = (stoveUid: string) => run(() => api<LiveRes>("cook", { stoveUid, unqueue: true }), (res) => (applyLive(res), "Đã huỷ món xếp hàng, trả lại nguyên liệu và vàng"));

  const manualCollect = (stoveUid: string) => run(() => collect(stoveUid).then((ok) => (ok ? "Đã bưng món ra quầy" : null)), (m) => m);

  const collectAllReady = () =>
    run(async () => {
      const sim = simRef.current;
      const g = gameRef.current;
      if (!sim || !g) return 0;
      const ready = g.restaurant.layout
        .filter((i) => FURNITURE[i.itemId]?.kind === "stove" && sim.stoveReady(i.uid))
        .map((i) => i.uid);
      let count = 0;
      for (const uid of ready) if (await collect(uid)) count++;
      return count;
    }, (n) => (n > 0 ? `Đã bưng ${n} mẻ món ra quầy` : null));

  const startRushHour = () => {
    if (simRef.current?.triggerRushHour()) {
      sound.play("vip");
      say("Giờ Vàng bắt đầu! Khách đang kéo vào quán đông gấp đôi trong 60 giây!", "ok");
    }
  };

  const discard = (recipeId: string) => run(() => api<LiveRes>("collect", { discard: recipeId }), (res) => (applyLive(res), "Đã dọn món khỏi quầy"));

  const saveMenu = (menuIds: string[]) =>
    run(
      () => api<LiveRes>("layout", { menuIds }),
      (res) => (applyLive(res), "Đã lưu thực đơn"),
    );

  const saveName = (name: string) => run(() => api<LiveRes>("layout", { name }), (res) => (applyLive(res), "Đã đổi tên quán"));

  const staffAction = async (body: Record<string, unknown>, msg: string) => {
    await flush();
    await run(() => api<LiveRes>("staff", body), (res) => (applyLive(res), msg));
  };

  const claimDaily = () => setGift({ boxes: null, picked: null });

  const pickGift = (boxIndex: 0 | 1 | 2) =>
    run(
      () => api<LiveRes & { reward: DailyReward; boxes: DailyReward[]; picked: number }>("daily", { action: "gift", boxIndex }),
      (res) => {
        applyLive(res);
        setGame((g) => (g ? { ...g, canClaimDaily: false } : g));
        setGift({ boxes: res.boxes, picked: res.picked });
        sound.play("coin");
        return null;
      },
    );

  /* ───────── Nhiệm vụ, hướng dẫn, thành tựu ───────── */
  const claimQuest = (body: Record<string, unknown>) =>
    run(
      () => api<LiveRes & { reward: DailyReward & { item?: string } }>("nhiem-vu", body),
      (res) => {
        applyLive(res);
        if (body.action === "tutorial_skip") return "Đã bỏ qua hướng dẫn";
        sound.play(body.action === "achievement" || body.action === "chest" ? "vip" : "coin");
        const title =
          body.action === "achievement"
            ? `Thành tựu: ${ACHIEVEMENT_BY_ID[String(body.id)]?.title ?? ""}`
            : body.action === "chest"
              ? "Rương Kim Cương"
              : body.action === "tutorial"
                ? "Xong bước hướng dẫn"
                : "Xong nhiệm vụ";
        if (body.action === "tutorial") return `${title}: +${res.reward.coins} vàng`;
        setReward({ title, reward: res.reward });
        return null;
      },
    );

  const claimHire = () =>
    run(
      () => api<LiveRes>("staff", { action: "claim_hire_earnings" }),
      (res) => (applyLive(res), sound.play("coin"), "Đã nhận tiền công từ quán bạn bè"),
    );

  /* ───────── Sạp nguyên liệu ngày ───────── */
  const loadStall = useCallback(() => {
    void api<{ items: StallItem[] }>("sap").then(
      (r) => setStall(r.items),
      (e: unknown) => say(errText(e), "err"),
    );
  }, [say]);

  const stallBuy = (ingredientId: string, qty: number) =>
    run(
      () => api<LiveRes>("sap", { ingredientId, qty }),
      (res) => {
        applyLive(res);
        setStall((list) => list?.map((x) => (x.ingredientId === ingredientId ? { ...x, bought: x.bought + qty } : x)) ?? list);
        sound.play("coin");
        return `Đã mua ${qty} phần`;
      },
    );

  /* ───────── Sổ lưu bút ───────── */
  const loadOwnBook = () => {
    const id = gameRef.current?.restaurant.id;
    if (!id) return;
    void api<VisitDTO>(`tham/${id}`).then(
      (v) => setOwnBook(v.guestbook),
      (e: unknown) => say(errText(e), "err"),
    );
  };

  const deleteOwnBook = (entryId: string) => {
    const id = gameRef.current?.restaurant.id;
    if (!id) return;
    void run(() => api<{ guestbook: GuestbookEntry[] }>(`tham/${id}`, { action: "GUESTBOOK_DELETE", entryId }), (r) => (setOwnBook(r.guestbook), "Đã xoá lời nhắn"));
  };

  const writeVisitBook = (message: string) => {
    if (!visit) return;
    void run(
      () => api<{ guestbook: GuestbookEntry[]; canWrite: boolean }>(`tham/${visit.restaurant.id}`, { action: "GUESTBOOK", message }),
      (r) => (setVisit((v) => (v ? { ...v, guestbook: r.guestbook, canWrite: r.canWrite } : v)), "Đã ghi sổ lưu bút"),
    );
  };

  const deleteVisitBook = (entryId: string) => {
    if (!visit) return;
    void run(
      () => api<{ guestbook: GuestbookEntry[]; canWrite: boolean }>(`tham/${visit.restaurant.id}`, { action: "GUESTBOOK_DELETE", entryId }),
      (r) => (setVisit((v) => (v ? { ...v, guestbook: r.guestbook, canWrite: r.canWrite } : v)), "Đã xoá lời nhắn"),
    );
  };

  /* ───────── Đố vui ───────── */
  const openQuiz = () => {
    setQuiz({ question: null, result: null });
    void api<{ question: QuizView }>("daily", { action: "quiz" }).then(
      (res) => setQuiz({ question: res.question, result: null }),
      (e: unknown) => {
        setQuiz(null);
        say(errText(e), "err");
      },
    );
  };

  const answerQuiz = (choice: number) => {
    const q = quiz?.question;
    if (!q) return;
    void run(
      () => api<LiveRes & { correct: boolean; answer: number; reward: DailyReward; levelUp: boolean; quizLeft: number }>("daily", { action: "answer", qid: q.id, choice }),
      (res) => {
        applyLive(res);
        setGame((g) => (g ? { ...g, quizLeft: res.quizLeft } : g));
        setQuiz({ question: q, result: { correct: res.correct, answer: res.answer, choice, reward: res.reward, quizLeft: res.quizLeft } });
        return res.levelUp ? `Lên cấp ${res.restaurant.level}!` : null;
      },
    );
  };

  /* ───────── Bạn bè, chợ ───────── */
  const loadFriends = useCallback(() => {
    void api<FriendsDTO>("ban-be").then(setFriends, (e: unknown) => say(errText(e), "err"));
  }, [say]);

  const friendAction = (action: "request" | "accept" | "remove", userId: string) =>
    run(
      () => api<FriendsDTO>("ban-be", { action, userId }),
      (res) => {
        setFriends(res);
        return action === "request" ? "Đã gửi lời mời kết bạn" : action === "accept" ? "Đã thành bạn bè" : null;
      },
    );

  const loadTrades = useCallback(() => {
    void api<{ trades: TradeView[] }>("cho").then(
      (r) => setTrades(r.trades),
      (e: unknown) => say(errText(e), "err"),
    );
  }, [say]);

  const market = (body: Record<string, unknown>, msg: string) =>
    run(
      () => api<LiveRes & { trades: TradeView[] }>("cho", body),
      (res) => {
        applyLive(res);
        setTrades(res.trades);
        return msg;
      },
    );

  /* ───────── Ghé quán ───────── */
  const visitNeighbor = async (id: string) => {
    await flush();
    await run(
      () => api<VisitDTO>(`tham/${id}`),
      (v) => {
        offsetRef.current = v.now - Date.now();
        setVisit(v);
        setBookOpen(false);
        setMode("visit");
        setPanel(null);
        return null;
      },
    );
  };

  const goHome = () => {
    setVisit(null);
    setBookOpen(false);
    setMode("play");
    setSceneKey((k) => k + 1);
  };

  const visitAction = (action: VisitAction, el?: HTMLElement) => {
    if (!visit) return;
    const root = rootRef.current;
    const from = el && root ? (() => {
      const a = el.getBoundingClientRect();
      const b = root.getBoundingClientRect();
      return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
    })() : null;
    void run(
      () => api<LiveRes & { message: string; doneToday: VisitAction[] }>(`tham/${visit.restaurant.id}`, { action }),
      (res) => {
        applyLive(res);
        // Quét xong thì vỉa hè quán bạn sạch rác ngay
        setVisit((v) => (v ? { ...v, doneToday: res.doneToday, swept: v.swept || action === "SWEEP" } : v));
        setFriends(null);
        if (from) magnet(action === "EAT" ? "exp" : "coin", from.x, from.y, action === "EAT" ? 3 : 6);
        return res.message;
      },
    );
  };

  const addVisitFriend = () => {
    if (!visit) return;
    void friendAction("request", visit.hostUserId).then((res) => {
      if (res) setVisit((v) => (v ? { ...v, isFriend: res.friends.some((f) => f.userId === v.hostUserId) } : v));
    });
  };

  /* ───────── Trang trí ───────── */

  const prevOwned: PrevFull | null = useMemo(
    () =>
      game
        ? {
            layout: game.restaurant.layout,
            layoutFloor2: game.restaurant.layoutFloor2,
            inventory: game.restaurant.inventory,
            wallTheme: game.restaurant.wallTheme,
            floorTheme: game.restaurant.floorTheme,
            floorTiles: game.restaurant.floorTiles,
            floorTilesFloor2: game.restaurant.floorTilesFloor2,
            exterior: game.restaurant.exterior,
          }
        : null,
    [game],
  );

  const enterBuild = async () => {
    await flush();
    const g = gameRef.current;
    if (!g) return;
    setDraft({
      layout: g.restaurant.layout.map((i) => ({ ...i })),
      layoutFloor2: g.restaurant.layoutFloor2.map((i) => ({ ...i })),
      inventory: g.restaurant.inventory.map((i) => ({ ...i })),
      wallTheme: g.restaurant.wallTheme,
      floorTheme: g.restaurant.floorTheme,
      floorTiles: { ...g.restaurant.floorTiles },
      floorTilesFloor2: { ...g.restaurant.floorTilesFloor2 },
      exterior: { ...g.restaurant.exterior, owned: [...g.restaurant.exterior.owned] },
      activeFloor: 1,
      paintTileId: null,
      selected: null,
      ghost: null,
      dragging: null,
    });
    setPanel(null);
    setMode("build");
  };

  const leaveBuild = () => {
    setDraft(null);
    setMode("play");
    rendererRef.current?.setFloorView(floorView);
    setSceneKey((k) => k + 1);
  };

  const gridSize = game?.restaurant.gridSize ?? 8;
  const buildErrors = useMemo(() => {
    if (!draft) return [];
    const e1 = validateLayout(gridSize, draft.layout, draft.floorTiles).errors;
    const e2 = (game?.restaurant.floors ?? 1) >= 2 ? validateFloor2Layout(gridSize, draft.layoutFloor2).errors : [];
    return [...e1, ...e2];
  }, [draft, gridSize, game?.restaurant.floors]);

  const saveBuild = () => {
    if (!draft) return;
    void run(
      () =>
        api<LiveRes & { cost: { buy: number; refund: number; themes: number } }>("layout", {
          layout: draft.layout,
          layoutFloor2: draft.layoutFloor2,
          inventory: draft.inventory,
          wallTheme: draft.wallTheme,
          floorTheme: draft.floorTheme,
          floorTiles: draft.floorTiles,
          floorTilesFloor2: draft.floorTilesFloor2,
          exterior: draft.exterior,
        }),
      (res) => {
        applyLive(res);
        setDraft(null);
        setMode("play");
        rendererRef.current?.setFloorView(floorView);
        setSceneKey((k) => k + 1);
        sound.play("place");
        return "Đã lưu quán";
      },
    );
  };

  const unlockFloor2 = () =>
    run(
      () => api<LiveRes>("layout", { action: "unlock_floor2" }),
      (res) => {
        applyLive(res);
        sound.play("levelup");
        const r = res.restaurant;
        setFloorView("both");
        setDraft({
          layout: r.layout.map((i) => ({ ...i })),
          layoutFloor2: r.layoutFloor2.map((i) => ({ ...i })),
          inventory: r.inventory.map((i) => ({ ...i })),
          wallTheme: r.wallTheme,
          floorTheme: r.floorTheme,
          floorTiles: { ...r.floorTiles },
          floorTilesFloor2: { ...r.floorTilesFloor2 },
          exterior: { ...r.exterior, owned: [...r.exterior.owned] },
          activeFloor: 2,
          paintTileId: null,
          selected: null,
          ghost: null,
          dragging: null,
        });
        return "Đã mở khóa Tầng 2! Tặng kèm Cầu thang gỗ trong kho.";
      },
    );

  const storeAllDraft = () => {
    const busyStoves = new Set((gameRef.current?.cookSlots ?? []).filter((c) => !c.stoveUid.startsWith("ctr:")).map((c) => c.stoveUid));
    setDraft((d) => {
      if (!d) return d;
      const stored = storeAll({ layout: [...d.layout, ...d.layoutFloor2], inventory: d.inventory }, busyStoves);
      return { ...d, layout: stored.layout, layoutFloor2: [], inventory: stored.inventory, selected: null, ghost: null, dragging: null };
    });
    sound.play("place");
  };

  const applyPresetDraft = (slot: number) => {
    const p = gameRef.current?.restaurant.layoutPresets[slot];
    if (!p) return;
    setDraft((d) => {
      if (!d) return d;
      const applied = applyPreset({ layout: [...d.layout, ...d.layoutFloor2], inventory: d.inventory }, p.layout, gridSize);
      return { ...d, layout: applied.layout, layoutFloor2: [], inventory: applied.inventory, wallTheme: p.wallTheme, floorTheme: p.floorTheme, selected: null, ghost: null, dragging: null };
    });
    sound.play("place");
    say(`Đã bày theo mẫu "${p.name}". Bấm Lưu quán để giữ.`, "info");
  };

  const presetAction = (body: Record<string, unknown>, msg: string) => run(() => api<LiveRes>("layout", body), (res) => (applyLive(res), msg));

  const expandFloor = (currency: "coins" | "gems" = "coins") =>
    run(
      () => api<LiveRes & { expanded: number }>("layout", { action: "expand", currency }),
      (res) => {
        applyLive(res);
        sound.play("levelup");
        const r = res.restaurant;
        setDraft((d) =>
          d
            ? {
                ...d,
                layout: r.layout.map((i) => ({ ...i })),
                layoutFloor2: r.layoutFloor2.map((i) => ({ ...i })),
                inventory: r.inventory.map((i) => ({ ...i })),
                selected: null,
                ghost: null,
                dragging: null,
              }
            : d,
        );
        return `Sàn đã mở rộng thành ${res.expanded}×${res.expanded}`;
      },
    );

  const placeNew = (item: PlacedItem) => {
    sound.play("place");
    setDraft((d) => {
      if (!d) return d;
      const list = d.activeFloor === 2 ? d.layoutFloor2 : d.layout;
      const spot = firstFreeSpot(gridSize, list, item);
      if (!spot) {
        say("Sàn hết chỗ, đã cất vào kho", "info");
        return { ...d, inventory: [...d.inventory, { uid: item.uid, itemId: item.itemId }] };
      }
      return d.activeFloor === 2
        ? { ...d, layoutFloor2: [...d.layoutFloor2, spot], selected: spot.uid }
        : { ...d, layout: [...d.layout, spot], selected: spot.uid };
    });
  };

  const buy = (itemId: string) => placeNew({ uid: newUid("n"), itemId, gx: 0, gy: 0, rot: 0 });

  const placeFromInventory = (uid: string) => {
    const it = draft?.inventory.find((i) => i.uid === uid);
    if (!it) return;
    setDraft((d) => (d ? { ...d, inventory: d.inventory.filter((i) => i.uid !== uid) } : d));
    placeNew({ uid, itemId: it.itemId, gx: 0, gy: 0, rot: 0 });
  };

  const rotateSel = () =>
    setDraft((d) => {
      if (!d?.selected) return d;
      const list = d.activeFloor === 2 ? d.layoutFloor2 : d.layout;
      const it = list.find((i) => i.uid === d.selected);
      if (!it) return d;
      const next = { ...it, rot: rotNext(it.rot) };
      if (!placementOk(gridSize, list, next)) {
        say("Không đủ chỗ để xoay ở đây", "err");
        return d;
      }
      const mapped = list.map((i) => (i.uid === it.uid ? next : i));
      return d.activeFloor === 2 ? { ...d, layoutFloor2: mapped } : { ...d, layout: mapped };
    });

  const storeSel = () =>
    setDraft((d) => {
      if (!d?.selected) return d;
      const list = d.activeFloor === 2 ? d.layoutFloor2 : d.layout;
      const it = list.find((i) => i.uid === d.selected);
      if (!it) return d;
      const filtered = list.filter((i) => i.uid !== it.uid);
      return d.activeFloor === 2
        ? { ...d, layoutFloor2: filtered, inventory: [...d.inventory, { uid: it.uid, itemId: it.itemId }], selected: null }
        : { ...d, layout: filtered, inventory: [...d.inventory, { uid: it.uid, itemId: it.itemId }], selected: null };
    });

  const sellSel = () =>
    setDraft((d) => {
      if (!d?.selected) return d;
      return d.activeFloor === 2
        ? { ...d, layoutFloor2: d.layoutFloor2.filter((i) => i.uid !== d.selected), selected: null }
        : { ...d, layout: d.layout.filter((i) => i.uid !== d.selected), selected: null };
    });

  /* ───────── Tay chạm vào canvas ───────── */

  useEffect(() => {
    handlers.current = {
      onTap: (t: TapInfo) => {
        if (mode === "build") {
          setDraft((d) => (d ? { ...d, selected: t.itemUid && t.itemUid !== d.selected ? t.itemUid : t.itemUid ? d.selected : null } : d));
          return;
        }
        if (mode !== "play" || !game) return;
        if (t.pestId !== null && simRef.current?.swat(t.pestId)) return;
        if (t.staffId) {
          const s = simRef.current?.staff.find((x) => x.id === t.staffId);
          if (s && s.energy <= TIRED) {
            setFeedFor(t.staffId);
            return;
          }
          setFocus(t.staffId);
          setPanel("staff");
          return;
        }
        const item = t.itemUid ? game.restaurant.layout.find((i) => i.uid === t.itemUid) : null;
        const kind = item ? FURNITURE[item.itemId]?.kind : null;
        if (kind === "stove" || kind === "counter") {
          setFocus(kind === "stove" ? item!.uid : null);
          setPanel("menu");
        }
        if (kind === "rest") {
          setFocus(null);
          setPanel("staff");
          if (!friends) loadFriends();
        }
      },
      onDragStart: (t: TapInfo) => {
        if (mode !== "build" || !draft || !t.itemUid || t.itemUid !== draft.selected) return false;
        const list = draft.activeFloor === 2 ? draft.layoutFloor2 : draft.layout;
        const it = list.find((i) => i.uid === t.itemUid);
        if (!it) return false;
        setDraft((d) => (d ? { ...d, dragging: it.uid, ghost: { ...it } } : d));
        return true;
      },
      onDragMove: (c) =>
        setDraft((d) => {
          if (!d?.dragging || !d.ghost) return d;
          const def = FURNITURE[d.ghost.itemId];
          const gx = def?.kind === "door" ? 0 : c.gx;
          const gy = def?.kind === "door" ? Math.max(0, Math.min(gridSize - 1, c.gy)) : c.gy;
          if (d.ghost.gx === gx && d.ghost.gy === gy) return d;
          return { ...d, ghost: { ...d.ghost, gx, gy } };
        }),
      onDragEnd: () =>
        setDraft((d) => {
          if (!d?.dragging) return d;
          const gh = d.ghost;
          const list = d.activeFloor === 2 ? d.layoutFloor2 : d.layout;
          const ok = !!gh && placementOk(gridSize, list, gh);
          if (ok) sound.play("place");
          const mapped = ok && gh ? list.map((i) => (i.uid === d.dragging ? gh : i)) : list;
          return d.activeFloor === 2
            ? { ...d, layoutFloor2: mapped, ghost: null, dragging: null }
            : { ...d, layout: mapped, ghost: null, dragging: null };
        }),
      onPaintTile: (c) =>
        setDraft((d) => {
          if (!d || d.paintTileId === null) return d;
          if (c.gx < 0 || c.gy < 0 || c.gx >= gridSize || c.gy >= gridSize) return d;
          const k = `${c.gx},${c.gy}`;
          const curTiles = d.activeFloor === 2 ? d.floorTilesFloor2 : d.floorTiles;
          const nextTiles = { ...curTiles };
          if (d.paintTileId === "") {
            if (!(k in nextTiles)) return d;
            delete nextTiles[k];
          } else {
            if (nextTiles[k] === d.paintTileId) return d;
            nextTiles[k] = d.paintTileId;
          }
          return d.activeFloor === 2 ? { ...d, floorTilesFloor2: nextTiles } : { ...d, floorTiles: nextTiles };
        }),
      onReward: (kind, x, y) => {
        if (modeRef.current === "play") magnet(kind, x, y);
      },
    };
  });

  /* ───────── Giao diện ───────── */

  const onDock = (id: DockId) => {
    if (id === "build") {
      if (mode === "build") leaveBuild();
      else void enterBuild();
      return;
    }
    if (mode === "build") return;
    if (id === "social") {
      setFocus(null);
      setPanel(null);
      setStreetOpen(true);
      loadFriends();
      return;
    }
    setFocus(null);
    const next = panel === id ? null : id;
    setPanel(next);
    if (next === "staff" && !friends) loadFriends();
    if (next === "pantry") {
      loadTrades();
      setStall(null);
    }
  };

  const hint = useMemo(() => {
    if (!game || mode !== "play" || panel) return null;
    const s = hud.status;
    if (!game.restaurant.menuIds.length) return "Mở Thực đơn & Bếp để chọn món bán hôm nay";
    if (s?.pests) return "Có chuột trong quán! Chạm vào chuột để đuổi đi (+vàng)";
    if (s?.vipInside) return "Khách VIP đang trong quán: phục vụ nhanh để được thưởng lớn";
    if (s?.sleeping) return "Có nhân viên ngủ gật: bấm vào người đó để cho ăn hoặc cho nghỉ";
    if (s && s.dirty >= 3) return "Nhiều đĩa bẩn chưa dọn: thuê tạp vụ để ghế đón khách nhanh hơn";
    if (s?.counterFull) return "Quầy đã đầy: món chín đang chờ chỗ trên quầy";
    const cooking = game.cookSlots.some((c) => !c.stoveUid.startsWith("ctr:"));
    if (!cooking && !hud.piles.length) return "Quán chưa có món nên khách chưa vào: bấm vào bếp (dấu +) để nấu";
    if (s?.waitingNoFood) return "Khách đang chờ món chưa có trên quầy";
    if (s?.lowStock.length) return "Có món sắp hết trên quầy: nấu thêm hoặc xếp hàng nấu tiếp";
    return null;
  }, [game, mode, panel, hud]);

  if (loadError)
    return (
      <GameSplash loading={false}>
        <div className="space-y-3">
          <p className="text-sm font-bold text-rose-600">{loadError}</p>
          <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-rose-500 px-5 py-2 text-sm font-black text-white">
            Thử lại
          </button>
        </div>
      </GameSplash>
    );

  const coins = (game?.restaurant.coins ?? 0) + hud.unsyncedCoins;
  const exp = (game?.restaurant.exp ?? 0) + hud.unsyncedExp;
  const staffLive = (game?.staff ?? []).map((s) => ({ ...s, energy: hud.energies[s.id] ?? s.energy }));
  const dockActive = mode === "build" ? "build" : panel;

  return (
    <div ref={rootRef} className="absolute inset-0">
      <div ref={hostRef} className="absolute inset-0 touch-none" />
      {(!game || !pixiReady) && !pixiError && <GameSplash />}
      {pixiError && (
        <GameSplash loading={false}>
          <p className="max-w-xs text-sm font-bold text-rose-600">{pixiError}</p>
        </GameSplash>
      )}
      {game && pixiReady && (
        <>
          {mode === "visit" && visit ? (
            <VisitBanner
              name={visit.restaurant.name}
              owner={visit.owner}
              level={visit.restaurant.level}
              popularity={visit.restaurant.popularity}
              done={visit.doneToday}
              isFriend={visit.isFriend}
              busy={busy}
              onAction={visitAction}
              coins={coins}
              coinBump={coinBump}
              onAddFriend={addVisitFriend}
              onHome={goHome}
              guestbookCount={visit.guestbook.length}
              onGuestbook={() => setBookOpen(true)}
            />
          ) : (
            <TopHud
              name={game.restaurant.name}
              exp={exp}
              coins={coins}
              popularity={game.restaurant.popularity}
              canClaimDaily={game.canClaimDaily && mode === "play"}
              quizLeft={mode === "play" ? game.quizLeft : 0}
              editable={mode === "play"}
              busy={busy}
              onRename={(n) => void saveName(n)}
              onDaily={() => void claimDaily()}
              onQuiz={openQuiz}
              coinBump={coinBump}
              bgmMuted={bgmMuted}
              sfxMuted={sfxMuted}
              onToggleBgm={() => {
                sound.unlock();
                sound.setBgmMuted(!bgmMuted);
              }}
              onToggleSfx={() => sound.setSfxMuted(!sfxMuted)}
              questBadge={game.quests.unclaimed}
              onQuests={() => setQuestsOpen(true)}
              hireEarnings={game.restaurant.hireEarnings}
              onClaimHire={() => void claimHire()}
            />
          )}
          {mode === "play" && !panel && game.quests.tutorialStep < TUTORIAL_DONE && TUTORIAL_STEPS[game.quests.tutorialStep] && (
            <TutorialBanner
              step={game.quests.tutorialStep}
              total={TUTORIAL_DONE}
              title={TUTORIAL_STEPS[game.quests.tutorialStep].title}
              hint={TUTORIAL_STEPS[game.quests.tutorialStep].hint}
              coins={TUTORIAL_STEPS[game.quests.tutorialStep].coins}
              ready={game.quests.tutorialReady}
              count={game.quests.tutorialStep === 3 && !game.quests.tutorialReady ? `${Math.min(3, game.quests.tutorialCount)}/3 khách` : undefined}
              busy={busy}
              onClaim={() => void claimQuest({ action: "tutorial" })}
              onSkip={() => {
                if (window.confirm("Bỏ qua phần hướng dẫn tân thủ?")) void claimQuest({ action: "tutorial_skip" });
              }}
            />
          )}
          {mode === "play" && (
            <div className="absolute left-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2 sm:left-4">
            <Link
              href="/farm"
              className="flex flex-col items-center gap-0.5 rounded-2xl border-b-[3px] border-emerald-800 bg-gradient-to-b from-lime-400 to-emerald-600 px-2 py-1.5 text-[10px] font-black text-white shadow-md ring-2 ring-white/80 transition-all active:translate-y-[2px] active:border-b-0"
              title="Sang nông trại: trồng rau, nuôi gà, gửi nông sản vào bếp"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 21V11M12 14c-2-1-4-3-4-6 2 0 4 2 4 6zM12 12c2-1 4-3 4-6-2 0-4 2-4 6zM3 21h18" />
              </svg>
              Nông trại
            </Link>
            <Link
              href="/pond"
              className="flex flex-col items-center gap-0.5 rounded-2xl border-b-[3px] border-cyan-800 bg-gradient-to-b from-sky-400 to-cyan-600 px-2 py-1.5 text-[10px] font-black text-white shadow-md ring-2 ring-white/80 transition-all active:translate-y-[2px] active:border-b-0"
              title="Sang ao cá: thả cá giống, cho ăn, vớt cá gửi vào bếp"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12c2-3.5 5-5 8-5s5.5 1.5 7 5c-1.5 3.5-4 5-7 5s-6-1.5-8-5zM18 12l3.5-3.5v7zM7.5 11h.01" />
              </svg>
              Ao cá
            </Link>
            </div>
          )}
          <MapControlsRail
            onIn={() => rendererRef.current?.zoomBy(1.2)}
            onOut={() => rendererRef.current?.zoomBy(1 / 1.2)}
            onFit={() => rendererRef.current?.fit(true)}
            hasFloor2={(mode === "visit" ? (visit?.restaurant.floors ?? 1) : game.restaurant.floors) >= 2}
            floorView={floorView}
            onFloorView={(v) => {
              setFloorView(v);
              rendererRef.current?.setFloorView(v);
            }}
            dayNight={dayNight}
            onDayNight={(v) => {
              setDayNight(v);
              rendererRef.current?.setDayNight(v);
            }}
          />
          {mode !== "visit" && (
            <>
              <GemHudBadge
                gems={game.restaurant.gems ?? 0}
                onTopUp={() => setTopUpTab("topup")}
              />
              {game.isAdmin && (
                <button
                  type="button"
                  onClick={() => setTopUpTab("admin")}
                  className="fixed right-3 top-[92px] z-20 flex cursor-pointer items-center gap-1 rounded-full border-2 border-amber-900/70 bg-gradient-to-b from-amber-300 to-orange-400 px-2.5 py-1 text-[11px] font-black text-amber-950 shadow-md transition hover:brightness-105 active:translate-y-0.5 sm:right-4 sm:top-[100px]"
                  title="Bảng Admin chỉnh tiền & Full tài nguyên test"
                >
                  🛠️ Admin
                </button>
              )}
            </>
          )}
          {mode !== "visit" && !(mode === "build" && draft) && <Dock active={dockActive} onPick={onDock} badge={{ menu: (hud.status?.readyStoves ?? 0) > 0, staff: (hud.status?.sleeping ?? 0) > 0 }} />}
          {mode === "play" && !panel && (
            <button
              type="button"
              disabled={(hud.status?.rushLeft ?? 0) > 0 || (hud.status?.rushCooldown ?? 0) > 0}
              onClick={startRushHour}
              className={`absolute left-2.5 bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+5.8rem)] z-20 flex items-center gap-1.5 rounded-full border-b-[3px] px-3 py-1.5 text-xs font-black shadow-lg transition-all active:translate-y-[2px] active:border-b-0 sm:left-4 ${
                (hud.status?.rushLeft ?? 0) > 0
                  ? "border-rose-700 bg-gradient-to-b from-amber-300 to-rose-500 text-white animate-pulse"
                  : (hud.status?.rushCooldown ?? 0) > 0
                    ? "border-stone-400 bg-stone-200/90 text-stone-500"
                    : "border-amber-700 bg-gradient-to-b from-yellow-300 to-amber-500 text-amber-950 ring-2 ring-white"
              }`}
              title="Hút khách kéo vào quán đông gấp đôi trong 60 giây"
            >
              <span>⚡</span>
              <span>
                {(hud.status?.rushLeft ?? 0) > 0
                  ? `Giờ Vàng ${hud.status!.rushLeft}s`
                  : (hud.status?.rushCooldown ?? 0) > 0
                    ? `Hồi ${Math.floor(hud.status!.rushCooldown / 60)}:${String(hud.status!.rushCooldown % 60).padStart(2, "0")}`
                    : "Giờ Vàng"}
              </span>
            </button>
          )}
          <Hint text={hint} />

          {mode === "play" && panel === "menu" && (
            <MenuPanel
              key={`menu-${focus ?? ""}`}
              level={game.restaurant.level}
              coins={coins}
              pantry={game.restaurant.ingredients}
              mastery={game.restaurant.dishMastery}
              onGoPantry={() => onDock("pantry")}
              menuIds={game.restaurant.menuIds}
              layout={game.restaurant.layout}
              slots={game.cookSlots}
              piles={hud.piles}
              now={hud.now}
              focusStove={focus}
              busy={busy}
              onClose={() => setPanel(null)}
              onSaveMenu={(ids) => void saveMenu(ids)}
              onCook={(s, r) => void cook(s, r)}
              onQueue={(s, r) => void queueCook(s, r)}
              onUnqueue={(s) => void unqueueCook(s)}
              dishOfDay={game.restaurant.dishOfDayId}
              onCollect={(s) => void manualCollect(s)}
              onCollectAll={() => void collectAllReady()}
              onDiscard={(r) => void discard(r)}
            />
          )}
          {mode === "play" && panel === "pantry" && (
            <PantryPanel
              pantry={game.restaurant.ingredients}
              coins={coins}
              trades={trades}
              stall={stall}
              onLoadStall={loadStall}
              onStallBuy={(id, qty) => void stallBuy(id, qty)}
              busy={busy}
              onClose={() => setPanel(null)}
              onBuy={(ingredientId, qty) => void market({ action: "buy", ingredientId, qty }, `Đã mua ${qty} phần`)}
              onCreate={(t) => void market({ action: "create", ...t }, "Đã đăng lời rao")}
              onAccept={(tradeId) => void market({ action: "accept", tradeId }, "Đổi thành công")}
              onCancel={(tradeId) => void market({ action: "cancel", tradeId }, "Đã huỷ lời rao, nguyên liệu về kho")}
            />
          )}
          {mode === "play" && panel === "staff" && (
            <StaffPanel
              staff={staffLive}
              level={game.restaurant.level}
              coins={coins}
              friends={friends?.friends ?? null}
              busy={busy}
              focus={focus}
              onClose={() => setPanel(null)}
              onToggle={(id) => void staffAction({ action: "toggle_rest", staffId: id }, "Đã đổi ca")}
              onFeed={(id) => setFeedFor(id)}
              onFire={(id) => void staffAction({ action: "fire", staffId: id }, "Đã cho nghỉ việc")}
              onRole={(id, role: StaffRole) => void staffAction({ action: "set_role", staffId: id, role }, "Đã đổi vai")}
              onCustomize={(id, name, outfit: Outfit) => void staffAction({ action: "customize", staffId: id, name, outfit }, "Đã lưu diện mạo mới")}
              onHire={(role: StaffRole, friendUserId?: string) => void staffAction({ action: "hire", role, ...(friendUserId ? { friendUserId } : {}) }, "Đã thuê người mới")}
              onFindFriends={() => onDock("social")}
            />
          )}
          <MobileScrollPolish />
      {topUpTab && game && (
        <GemTopUpModal
          game={game}
          isAdmin={Boolean(game.isAdmin)}
          initialTab={topUpTab}
          onClose={() => setTopUpTab(null)}
          onLive={(live, msg) => {
            applyLive(live);
            sound.play("levelup");
            if (msg) say(msg, "ok");
          }}
        />
      )}
      {streetOpen && game && mode !== "build" && (
        <StreetView
          myShop={{
            name: game.restaurant.name,
            owner: game.restaurant.name,
            level: game.restaurant.level,
            popularity: game.restaurant.popularity,
            coins: game.restaurant.coins,
            floors: game.restaurant.floors,
            exterior: game.restaurant.exterior,
          }}
          friends={friends}
          dayNight={dayNight}
          busy={busy}
          onClose={() => setStreetOpen(false)}
          onVisit={(rid) => {
            setStreetOpen(false);
            const fn: (id: string) => unknown = (id) => void visitNeighbor(id);
            void fn(rid);
          }}
          onOpenSocial={() => {
            loadFriends();
            setPanel("social");
          }}
          onSavedExterior={(res) => {
            setGame((prev) => (prev ? { ...prev, ...(res as Partial<typeof prev>) } : prev));
          }}
        />
      )}
      {mode === "play" && panel === "social" && (
            <SocialPanel
              data={friends}
              busy={busy}
              onClose={() => setPanel(null)}
              onVisit={(id) => void visitNeighbor(id)}
              onFriend={(a, id) => void friendAction(a, id)}
              guestbook={ownBook}
              onLoadGuestbook={loadOwnBook}
              onDeleteGuestbook={deleteOwnBook}
            />
          )}
          {mode === "build" && draft && prevOwned && (
            <BuildPanel
              draft={draft}
              prev={prevOwned}
              level={game.restaurant.level}
              coins={game.restaurant.coins}
              gems={game.restaurant.gems ?? 0}
              floors={game.restaurant.floors}
              errors={buildErrors}
              busy={busy}
              onBuy={buy}
              onPlace={placeFromInventory}
              onTheme={(kind, id) =>
                setDraft((d) => (d ? { ...d, ...(kind === "floor" ? { floorTheme: id } : kind === "wall" ? { wallTheme: id } : { wallTheme: id, floorTheme: id }) } : d))
              }
              onExterior={(slot, id) =>
                setDraft((d) =>
                  d
                    ? {
                        ...d,
                        exterior: {
                          ...d.exterior,
                          ...(slot === "roof" ? { roofId: id } : slot === "wall" ? { wallId: id } : slot === "sign" ? { signId: id } : slot === "door" ? { doorId: id } : slot === "awning" ? { awningId: id } : { lightId: id }),
                        },
                      }
                    : d,
                )
              }
              onPaintMode={(paintTileId) => setDraft((d) => (d ? { ...d, paintTileId, selected: null } : d))}
              onSwitchFloor={(activeFloor) => setDraft((d) => (d ? { ...d, activeFloor, selected: null, ghost: null, dragging: null } : d))}
              onUnlockFloor2={() => void unlockFloor2()}
              onDeselect={() => setDraft((d) => (d ? { ...d, selected: null } : d))}
              onSave={saveBuild}
              onCancel={leaveBuild}
              gridSize={game.restaurant.gridSize}
              presets={game.restaurant.layoutPresets}
              friendCount={friends ? friends.friends.length : null}
              onStoreAll={storeAllDraft}
              onApplyPreset={applyPresetDraft}
              onSavePreset={(slot, presetName) => void presetAction({ action: "save_preset", slot, presetName }, "Đã lưu mẫu bố cục")}
              onDeletePreset={(slot) => void presetAction({ action: "delete_preset", slot }, "Đã xoá mẫu bố cục")}
              onExpand={() => void expandFloor()}
            />
          )}
          {mode === "build" && draft?.selected && (
            <BuildToolbar
              key={draft.selected}
              draft={draft}
              prev={prevOwned}
              anchor={() => rendererRef.current?.selectedAnchor() ?? null}
              onRotate={rotateSel}
              onStore={storeSel}
              onSell={sellSel}
            />
          )}
          {gift && <MysteryGiftModal boxes={gift.boxes} picked={gift.picked} busy={busy} onPick={(i) => void pickGift(i)} onClose={() => setGift(null)} />}
          {questsOpen && mode === "play" && <QuestsPanel quests={game.quests} busy={busy} onClose={() => setQuestsOpen(false)} onClaim={(b) => void claimQuest(b)} />}
          {reward && <RewardModal title={reward.title} reward={reward.reward} onClose={() => setReward(null)} />}
          {feedFor && mode === "play" && staffLive.find((x) => x.id === feedFor) && (
            <FeedPopover
              staff={staffLive.find((x) => x.id === feedFor)!}
              coins={coins}
              piles={hud.piles}
              busy={busy}
              onDrink={(drinkId) => {
                setFeedFor(null);
                void staffAction({ action: "feed", staffId: feedFor, drinkId }, "Nhân viên đã khoẻ lại");
              }}
              onDish={(recipeId) => {
                setFeedFor(null);
                void staffAction({ action: "feed", staffId: feedFor, recipeId }, "Nhân viên ăn no, khoẻ lại rồi");
              }}
              onRest={() => {
                setFeedFor(null);
                void staffAction({ action: "toggle_rest", staffId: feedFor }, "Đã đổi ca");
              }}
              onClose={() => setFeedFor(null)}
            />
          )}
          {bookOpen && mode === "visit" && visit && (
            <Modal onClose={() => setBookOpen(false)}>
              <h2 className="mb-3 text-base font-black text-stone-800">Sổ lưu bút · {visit.restaurant.name}</h2>
              <div className="max-h-[60dvh] overflow-y-auto">
                <GuestbookList entries={visit.guestbook} canWrite={visit.canWrite} own={false} busy={busy} onWrite={writeVisitBook} onDelete={deleteVisitBook} />
              </div>
            </Modal>
          )}
          {quiz && <QuizModal question={quiz.question} result={quiz.result} busy={busy} onAnswer={answerQuiz} onNext={openQuiz} onClose={() => setQuiz(null)} />}
        </>
      )}
      {toast && <Toast key={toast.id} text={toast.text} tone={toast.tone} />}
    
      
    </div>
  );
}
