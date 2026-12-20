/* eslint-disable @next/next/no-img-element -- ảnh SVG data URL / ảnh Admin, không qua next/image */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ANIMALS, CROPS, FARM, PRODUCTS, barnItem, type CropDef } from "../data/farm";
import type { FarmActionRes, FarmDTO, Gained, PlotView, VisitRes } from "../data/farm-types";
import { activeEvents, advanceAnimal, isHungry, nextProductIn, stageOf, stealable, type FarmEventKind } from "../engine/farm-rules";
import { cropSpriteId, farmArt } from "../art/farm-svg";
import { duration, errText, fmt } from "../ui/api";
import { btnBuy, btnCoral, btnGo, btnPlain, darkPill } from "../ui/cozy";
import { Toast } from "../ui/Hud";
import { BarnIcon, BugIcon, CanIcon, FriendsIcon, HandIcon, HoeIcon, LockIcon, LogIcon, PotIcon, SackIcon, SeedIcon, ShopIcon, WeedIcon, FishIcon } from "./farm-icons";
import { BarnSheet, FriendsSheet, LogSheet, PlotSheet, ShopSheet, farmApi, type ShopTab } from "./farm-panels";

/* ───────── Hình học cảnh (px logic) ───────── */

const TW = 112;
const TH = 56;
const ORIGIN = { x: 430, y: 250 };
const SCENE = { w: 1160, h: 800 };
const ROWS = Math.ceil(FARM.maxPlots / FARM.cols);
/** Giữa ruộng (6 x 4 ô) */
const FIELD_CENTER = { x: 486, y: 330 };

const plotPos = (i: number) => {
  const c = i % FARM.cols;
  const r = Math.floor(i / FARM.cols);
  return { x: ORIGIN.x + (c - r) * (TW / 2), y: ORIGIN.y + (c + r) * (TH / 2) };
};

/** Chuồng chó: giữa nhà và kho, trên hàng ô đầu */
const DOGHOUSE = { x: 545, y: 212 };

/** Đồng cỏ (bên phải luống) và vị trí vật nuôi trong đó */
const PASTURE = { x: 900, y: 470 };
const animalPos = (k: number) => {
  const c = k % 4;
  const r = Math.floor(k / 4);
  return { x: PASTURE.x + (c - r) * 52 - 30, y: PASTURE.y - 70 + (c + r) * 30 };
};

type Tool = "hand" | "hoe" | "water" | "weed" | "bug" | "fert" | "seed";
const TOOL_EVENT: Partial<Record<Tool, FarmEventKind>> = { water: "dry", weed: "weed", bug: "bug" };

interface Float {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: "coin" | "exp" | "item" | "bad";
}

type Panel = { kind: "shop"; tab: ShopTab } | { kind: "barn" } | { kind: "friends" } | { kind: "log" } | { kind: "plot"; i: number } | null;

export default function FarmClient({ sprites }: { sprites: Record<string, string> }) {
  const sprite = useCallback((id: string) => sprites[id] ?? farmArt(id), [sprites]);
  const [farm, setFarm] = useState<FarmDTO | null>(null);
  const [visit, setVisit] = useState<VisitRes | null>(null);
  const [myCoins, setMyCoins] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [tool, setTool] = useState<Tool>("hand");
  const [seed, setSeed] = useState<string>("rau_thom");
  const [fert, setFert] = useState<string>("thuong");
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" | "info"; id: number } | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const floatId = useRef(0);

  const view = visit ?? farm;
  const visiting = !!visit;
  const t = now + offset;

  const say = useCallback((text: string, tone: "ok" | "err" | "info" = "info") => setToast({ text, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  const accept = useCallback((d: FarmDTO) => setOffset(d.now - Date.now()), []);

  const load = useCallback(async () => {
    try {
      const d = await farmApi<FarmDTO>("state");
      accept(d);
      setFarm(d);
      setLoadErr(null);
    } catch (e) {
      setLoadErr(errText(e));
    }
  }, [accept]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp dữ liệu lần đầu
    void load();
  }, [load]);

  // Đồng hồ: cây lớn, sự cố hiện, vật nuôi đẻ theo thời gian thật
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);

  // Bạn bè có thể ghé hái trộm: làm mới vườn nhà mỗi phút khi đang xem
  useEffect(() => {
    if (visiting) return;
    const h = setInterval(() => {
      if (document.visibilityState === "visible" && !busy) void load();
    }, 60_000);
    return () => clearInterval(h);
  }, [visiting, busy, load]);

  const addFloats = useCallback((x: number, y: number, g: Gained | undefined, extra?: string) => {
    if (!g && !extra) return;
    const list: Omit<Float, "id">[] = [];
    if (extra) list.push({ x, y, text: extra, tone: "bad" });
    for (const [id, q] of Object.entries(g?.items ?? {})) list.push({ x, y, text: `+${q} ${barnItem(id)?.name ?? id}`, tone: "item" });
    if (g?.coins) list.push({ x, y, text: `${g.coins > 0 ? "+" : ""}${g.coins} vàng`, tone: g.coins > 0 ? "coin" : "bad" });
    if (g?.exp) list.push({ x, y, text: `+${g.exp} EXP`, tone: "exp" });
    const made = list.map((f, k) => ({ ...f, y: f.y - k * 22, id: ++floatId.current }));
    setFloats((cur) => [...cur, ...made]);
    setTimeout(() => setFloats((cur) => cur.filter((f) => !made.some((m) => m.id === f.id))), 1600);
  }, []);

  /** Gửi một thao tác trên vườn nhà; (x, y) là chỗ hiện số bay */
  const act = useCallback(
    async (body: Record<string, unknown>, at?: { x: number; y: number }, okText?: string) => {
      if (busy) return null;
      setBusy(true);
      try {
        const d = await farmApi<FarmActionRes>("action", body);
        accept(d);
        setFarm(d);
        if (at) addFloats(at.x, at.y, d.gained);
        if (d.levelUp) say(`Lên cấp ${d.levelUp}! Mở thêm hạt giống và vật nuôi mới`, "ok");
        else if (okText) say(okText, "ok");
        return d;
      } catch (e) {
        say(errText(e), "err");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [busy, accept, addFloats, say],
  );

  const visitAct = useCallback(
    async (action: "steal" | "help", plots: number[], at?: { x: number; y: number }) => {
      if (busy || !visit) return;
      setBusy(true);
      try {
        const d = await farmApi<VisitRes>(`tham/${visit.owner.userId}`, { action, plots });
        accept(d);
        setVisit(d);
        if (d.myCoins != null) setMyCoins(d.myCoins);
        const pos = at ?? { x: plotPos(7).x, y: plotPos(7).y - 40 };
        if (d.caught) {
          addFloats(pos.x, pos.y, d.gained, "Bị chó đuổi!");
          say(`Chó giữ nhà phát hiện, bạn bị phạt ${-(d.gained?.coins ?? 0)} vàng`, "err");
        } else {
          addFloats(pos.x, pos.y, d.gained);
          if (d.levelUp) say(`Lên cấp ${d.levelUp}!`, "ok");
        }
      } catch (e) {
        say(errText(e), "err");
      } finally {
        setBusy(false);
      }
    },
    [busy, visit, accept, addFloats, say],
  );

  const openVisit = useCallback(
    async (userId: string) => {
      setBusy(true);
      try {
        const d = await farmApi<VisitRes>(`tham/${userId}`);
        accept(d);
        setVisit(d);
        setMyCoins(farm?.owner.coins ?? null);
        setPanel(null);
        setTool("hand");
      } catch (e) {
        say(errText(e), "err");
      } finally {
        setBusy(false);
      }
    },
    [accept, farm, say],
  );

  const goHome = useCallback(() => {
    setVisit(null);
    void load();
  }, [load]);

  /* ───────── Chạm vào ô đất ───────── */

  const onPlot = (i: number) => {
    if (!view) return;
    const pos = plotPos(i);
    const at = { x: pos.x, y: pos.y - 50 };
    if (i >= view.plotCount) {
      if (!visiting && i === view.plotCount && view.nextPlot) setPanel({ kind: "shop", tab: "land" });
      return;
    }
    const p = view.plots[i];
    const st = stageOf(p, t);
    const ev = activeEvents(p, t);

    if (visiting) {
      if (ev.length) return void visitAct("help", [i], at);
      if (st === 4 && p.crop) {
        if (p.mine) return say("Bạn đã hái ở ô này rồi", "info");
        if (stealable(p, CROPS[p.crop], t) <= 0) return say("Ô này còn ít quá, để lại cho chủ vườn", "info");
        return void visitAct("steal", [i], at);
      }
      return;
    }

    if (tool === "hoe") return p.dead ? void act({ action: "hoe", plots: [i] }, at) : say("Chỉ xới được ô cây đã khô héo", "info");
    if (TOOL_EVENT[tool]) {
      const k = TOOL_EVENT[tool]!;
      return ev.some((e) => e.k === k) ? void act({ action: "tend", plots: [i], kind: k }, at) : say("Ô này không cần việc đó", "info");
    }
    if (tool === "fert") {
      if (st == null || st === 4) return say("Chỉ bón cho cây đang lớn", "info");
      return void act({ action: "fertilize", plot: i, fert }, at, "Đã bón phân, cây lớn nhanh hơn");
    }
    if (tool === "seed") {
      if (p.crop || p.dead) return say(p.dead ? "Xới đất trước khi gieo" : "Ô này đang có cây", "info");
      return void act({ action: "plant", crop: seed, plots: [i] }, at);
    }
    // Tay: làm việc hợp lý nhất cho ô
    if (p.dead) return void act({ action: "hoe", plots: [i] }, at);
    if (ev.length) return void act({ action: "tend", plots: [i] }, at);
    if (st === 4) return void act({ action: "harvest", plots: [i] }, at);
    if (!p.crop) return setPanel({ kind: "shop", tab: "seeds" });
    setPanel({ kind: "plot", i });
  };

  const onAnimal = (uid: string, at: { x: number; y: number }) => {
    if (!view || visiting) return;
    const a = view.animals.find((x) => x.uid === uid);
    if (!a) return;
    const cur = advanceAnimal(a, t);
    if (cur.stock > 0) return void act({ action: "collect", uids: [uid] }, at);
    if (isHungry(a, t)) return void act({ action: "feed", uids: [uid] }, at, `${ANIMALS[a.kind].name} đã no`);
    const n = nextProductIn(a, t);
    const def = ANIMALS[a.kind];
    say(n == null ? `${def.name} đang nghỉ` : `${PRODUCTS[def.product].name} tiếp theo sau ${duration(n / 1000)}${def.needsFeed ? `, no thêm ${duration(Math.max(0, a.fedUntil - t) / 1000)}` : ""}`, "info");
  };

  /* ───────── Số liệu cho nút làm hàng loạt ───────── */

  const counts = useMemo(() => {
    const c = { ripe: 0, ev: 0, dead: 0, empty: 0, steal: 0, help: 0, eggs: 0, hungry: 0 };
    if (!view) return c;
    for (const p of view.plots) {
      if (p.i >= view.plotCount) continue;
      const st = stageOf(p, t);
      if (st === 4) c.ripe++;
      if (activeEvents(p, t).length) c.ev++;
      if (p.dead) c.dead++;
      if (!p.crop && !p.dead) c.empty++;
      if (st === 4 && p.crop && !p.mine && stealable(p, CROPS[p.crop], t) > 0) c.steal++;
    }
    c.help = c.ev;
    for (const a of view.animals) {
      if (advanceAnimal(a, t).stock > 0) c.eggs++;
      if (isHungry(a, t)) c.hungry++;
    }
    return c;
  }, [view, t]);

  if (!view)
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#9fd36f] p-6 text-center">
        {loadErr ? (
          <div className="space-y-3">
            <p className="font-bold text-emerald-950">{loadErr}</p>
            <button type="button" className={btnGo} onClick={() => void load()}>
              Thử lại
            </button>
          </div>
        ) : (
          <p className="font-bold text-emerald-900">Đang ra đồng…</p>
        )}
      </div>
    );

  const coins = visiting ? (myCoins ?? 0) : view.owner.coins;
  const center = { x: plotPos(Math.floor(FARM.cols / 2) + FARM.cols).x + 120, y: plotPos(FARM.cols + 2).y + 40 };

  return (
    <div className="absolute inset-0">
      <Scene center={center}>
        <Backdrop />
        <SceneProp id="farm_house" sprite={sprite} x={190} y={250} w={250} />
        <SceneProp id="farm_barn" sprite={sprite} x={700} y={190} w={190} onTap={visiting ? undefined : () => setPanel({ kind: "barn" })} label={visiting ? undefined : "Kho"} />
        <SceneProp id="farm_doghouse" sprite={sprite} x={DOGHOUSE.x} y={DOGHOUSE.y} w={92} onTap={visiting ? undefined : () => (view.hasDog ? void act({ action: "feed_dog" }, { x: DOGHOUSE.x, y: DOGHOUSE.y - 60 }, "Chó đã no, canh vườn thêm 24 giờ") : setPanel({ kind: "shop", tab: "dog" }))} />
        {view.hasDog && (
          <div className="absolute" style={{ left: DOGHOUSE.x + 45 - 34, top: DOGHOUSE.y + 18 - 62, width: 68, height: 68, zIndex: DOGHOUSE.y + 18 }}>
            <img src={sprite("farm_dog")} alt="" className={`size-full object-contain ${view.dogFedUntil > t ? "fm-bob" : "opacity-70 grayscale-[.4]"}`} draggable={false} />
            {view.dogFedUntil <= t && !visiting && <Bubble tone="amber">Đói</Bubble>}
          </div>
        )}

        {Array.from({ length: ROWS * FARM.cols }, (_, i) => i).map((i) => (
          <PlotTile key={i} i={i} view={view} t={t} sprite={sprite} visiting={visiting} tool={tool} onTap={() => onPlot(i)} />
        ))}

        {view.animals.map((a, k) => {
          const pos = animalPos(k);
          return <AnimalSprite key={a.uid} a={a} k={k} x={pos.x} y={pos.y} t={t} sprite={sprite} own={!visiting} onTap={() => onAnimal(a.uid, { x: pos.x, y: pos.y - 70 })} />;
        })}

        {floats.map((f) => (
          <span
            key={f.id}
            className={`fm-float pointer-events-none absolute whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-black shadow ring-2 ring-white ${
              f.tone === "coin" ? "bg-amber-300 text-amber-950" : f.tone === "exp" ? "bg-sky-400 text-white" : f.tone === "bad" ? "bg-rose-500 text-white" : "bg-emerald-500 text-white"
            }`}
            style={{ left: f.x, top: f.y, zIndex: 5000 }}
          >
            {f.text}
          </span>
        ))}
      </Scene>

      <TopBar view={view} coins={coins} visiting={visiting} onHome={goHome} helpsLeft={visit?.helpsLeft} t={t} />

      {toast && <Toast key={toast.id} text={toast.text} tone={toast.tone} />}

      {/* Nút làm hàng loạt */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+5.4rem)] z-20 flex flex-wrap justify-center gap-1.5 px-2">
        {visiting ? (
          <>
            {counts.steal > 0 && (
              <button type="button" disabled={busy} className={`${btnCoral} pointer-events-auto`} onClick={() => void visitAct("steal", [])}>
                Hái trộm {counts.steal} ô
              </button>
            )}
            {counts.help > 0 && (visit?.helpsLeft ?? 0) > 0 && (
              <button type="button" disabled={busy} className={`${btnGo} pointer-events-auto`} onClick={() => void visitAct("help", [])}>
                Giúp {counts.help} ô
              </button>
            )}
          </>
        ) : (
          <>
            {counts.ripe > 0 && (
              <BatchBtn busy={busy} cls={btnGo} onClick={() => void act({ action: "harvest", plots: [] }, center)}>
                Thu hoạch {counts.ripe} ô
              </BatchBtn>
            )}
            {counts.ev > 0 && (
              <BatchBtn busy={busy} cls={btnGo} onClick={() => void act({ action: "tend", plots: [] }, center)}>
                Chăm {counts.ev} ô
              </BatchBtn>
            )}
            {counts.dead > 0 && (
              <BatchBtn busy={busy} cls={btnPlain} onClick={() => void act({ action: "hoe", plots: [] }, center)}>
                Xới {counts.dead} ô
              </BatchBtn>
            )}
            {counts.empty > 0 && (
              <BatchBtn busy={busy} cls={btnBuy} onClick={() => void act({ action: "plant", crop: seed, plots: [] }, center)}>
                Gieo {CROPS[seed]?.name} ({counts.empty} ô · {fmt(counts.empty * (CROPS[seed]?.seed ?? 0))})
              </BatchBtn>
            )}
            {counts.eggs > 0 && (
              <BatchBtn busy={busy} cls={btnGo} onClick={() => void act({ action: "collect", uids: [] }, { x: PASTURE.x, y: PASTURE.y - 120 })}>
                Nhặt sản phẩm
              </BatchBtn>
            )}
            {counts.hungry > 0 && (
              <BatchBtn busy={busy} cls={btnBuy} onClick={() => void act({ action: "feed", uids: [] }, { x: PASTURE.x, y: PASTURE.y - 120 }, "Cả đàn đã no")}>
                Cho {counts.hungry} con ăn
              </BatchBtn>
            )}
          </>
        )}
      </div>

      {!visiting && (
        <ToolDock
          tool={tool}
          seed={seed}
          sprite={sprite}
          onTool={(x) => {
            if (x === "seed") setPanel({ kind: "shop", tab: "seeds" });
            if (x === "fert") setPanel({ kind: "shop", tab: "fert" });
            setTool(x);
          }}
          onPanel={(k) => setPanel(k === "shop" ? { kind: "shop", tab: "seeds" } : { kind: k })}
          badgeLog={view.log.length > 0 && view.log[0].t > Number(globalThis.localStorage?.getItem("nong-trai:log-seen") ?? 0)}
        />
      )}

      {panel?.kind === "shop" && farm && (
        <ShopSheet
          farm={farm}
          t={t}
          tab={panel.tab}
          busy={busy}
          sprite={sprite}
          seed={seed}
          fert={fert}
          onTab={(tab) => setPanel({ kind: "shop", tab })}
          onClose={() => setPanel(null)}
          onPickSeed={(id) => {
            setSeed(id);
            setTool("seed");
            setPanel(null);
            say(`Chạm ô trống để gieo ${CROPS[id].name}, hoặc bấm "Gieo" để gieo hết`, "info");
          }}
          onPickFert={(id) => {
            setFert(id);
            setTool("fert");
            setPanel(null);
            say("Chạm vào cây đang lớn để bón phân", "info");
          }}
          act={act}
        />
      )}
      {panel?.kind === "barn" && farm && <BarnSheet farm={farm} busy={busy} sprite={sprite} onClose={() => setPanel(null)} act={act} />}
      {panel?.kind === "friends" && <FriendsSheet onClose={() => setPanel(null)} onVisit={(id) => void openVisit(id)} />}
      {panel?.kind === "log" && farm && (
        <LogSheet
          farm={farm}
          t={t}
          onClose={() => {
            globalThis.localStorage?.setItem("nong-trai:log-seen", String(farm.log[0]?.t ?? Date.now()));
            setPanel(null);
          }}
        />
      )}
      {panel?.kind === "plot" && farm && farm.plots[panel.i]?.crop && (
        <PlotSheet
          plot={farm.plots[panel.i]}
          t={t}
          sprite={sprite}
          busy={busy}
          level={farm.owner.level}
          onClose={() => setPanel(null)}
          onFert={(id) => void act({ action: "fertilize", plot: panel.i, fert: id }, { x: plotPos(panel.i).x, y: plotPos(panel.i).y - 50 }, "Đã bón phân, cây lớn nhanh hơn")}
        />
      )}
    </div>
  );
}

function BatchBtn({ busy, cls, onClick, children }: { busy: boolean; cls: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={busy} className={`${cls} fm-pop pointer-events-auto`} onClick={onClick}>
      {children}
    </button>
  );
}

/* ───────── Cảnh kéo / phóng ───────── */

function Scene({ center, children }: { center: { x: number; y: number }; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<{ x: number; y: number; z: number } | null>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; cx: number; cy: number; moved: boolean } | null>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);

  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    // Điện thoại: ưu tiên ruộng to vừa ngón tay (kéo để xem đồng cỏ); máy tính: thấy cả vườn
    const phone = w < 700;
    const z = phone ? Math.max(0.5, Math.min(0.9, Math.min(w / 590, (h - 190) / 470))) : Math.max(0.42, Math.min(1.25, Math.min(w / 820, (h - 150) / 560)));
    const cx = phone ? FIELD_CENTER.x : center.x;
    const cy = phone ? FIELD_CENTER.y : center.y;
    setCam({ x: w / 2 - cx * z, y: h / 2 + (phone ? 20 : 10) - cy * z, z });
  }, [center.x, center.y]);

  useEffect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [fit]);

  const clamp = (c: { x: number; y: number; z: number }) => {
    const el = box.current;
    if (!el) return c;
    const w = el.clientWidth;
    const h = el.clientHeight;
    return {
      z: c.z,
      x: Math.min(w * 0.6, Math.max(w * 0.4 - SCENE.w * c.z, c.x)),
      y: Math.min(h * 0.6, Math.max(h * 0.4 - SCENE.h * c.z, c.y)),
    };
  };

  const zoomAt = (px: number, py: number, nz: number) =>
    setCam((c) => {
      if (!c) return c;
      const z = Math.max(0.35, Math.min(1.8, nz));
      return clamp({ z, x: px - ((px - c.x) / c.z) * z, y: py - ((py - c.y) / c.z) * z });
    });

  const zoomStep = (f: number) => {
    const el = box.current;
    if (el && cam) zoomAt(el.clientWidth / 2, el.clientHeight / 2, cam.z * f);
  };

  return (
    <div
      ref={box}
      className="fm-scene absolute inset-0 overflow-hidden bg-[#a3e635]"
      onPointerDown={(e) => {
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.current.size === 2) {
          const [a, b] = [...pts.current.values()];
          pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam?.z ?? 1 };
          if (drag.current) drag.current.moved = true;
          return;
        }
        if (cam) drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      }}
      onPointerMove={(e) => {
        if (!pts.current.has(e.pointerId)) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current && pts.current.size === 2) {
          const [a, b] = [...pts.current.values()];
          const r = box.current!.getBoundingClientRect();
          zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
          return;
        }
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < 7) return;
        d.moved = true;
        setCam((c) => (c ? clamp({ z: c.z, x: d.cx + dx, y: d.cy + dy }) : c));
      }}
      onPointerUp={(e) => {
        pts.current.delete(e.pointerId);
        if (pts.current.size < 2) pinch.current = null;
      }}
      onPointerCancel={(e) => {
        pts.current.delete(e.pointerId);
        pinch.current = null;
        drag.current = null;
      }}
      onClickCapture={(e) => {
        // Kéo xong thì không tính là chạm
        if (drag.current?.moved) {
          e.stopPropagation();
          e.preventDefault();
        }
        drag.current = null;
      }}
      onWheel={(e) => {
        const r = box.current!.getBoundingClientRect();
        zoomAt(e.clientX - r.left, e.clientY - r.top, (cam?.z ?? 1) * (e.deltaY < 0 ? 1.1 : 0.9));
      }}
    >
      {cam && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: SCENE.w, height: SCENE.h, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})` }}>
          {children}
        </div>
      )}
      <div className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1 rounded-full bg-stone-900/40 p-1 backdrop-blur-md sm:right-4">
        {(
          [
            ["+", 1.2, "Phóng to"],
            ["−", 1 / 1.2, "Thu nhỏ"],
            ["◎", 0, "Vừa khung"],
          ] as const
        ).map(([label, f, title]) => (
          <button
            key={label}
            type="button"
            onClick={() => (f ? zoomStep(f) : fit())}
            title={title}
            className="grid size-8 place-items-center rounded-full border-b-2 border-[#d9c3a8] bg-[#fffbf5] text-xs font-black text-amber-900 shadow-sm ring-1 ring-[#e7d5c0] active:translate-y-[1px] active:border-b-0 sm:size-9"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Nền: cỏ, lối đi, ao, hàng rào, cây (vẽ một lần) */
function Backdrop() {
  const fence = (x1: number, y1: number, x2: number, y2: number, n: number) =>
    Array.from({ length: n + 1 }, (_, k) => {
      const x = x1 + ((x2 - x1) * k) / n;
      const y = y1 + ((y2 - y1) * k) / n;
      return <path key={k} d={`M${x} ${y} v-22`} stroke="#3f2e21" strokeWidth="6" strokeLinecap="round" />;
    });
  const posts = (x1: number, y1: number, x2: number, y2: number, n: number) => (
    <g>
      {fence(x1, y1, x2, y2, n)}
      <path d={`M${x1} ${y1 - 8} L${x2} ${y2 - 8} M${x1} ${y1 - 17} L${x2} ${y2 - 17}`} stroke="#3f2e21" strokeWidth="6" />
      <path d={`M${x1} ${y1 - 8} L${x2} ${y2 - 8} M${x1} ${y1 - 17} L${x2} ${y2 - 17}`} stroke="#fef3c7" strokeWidth="3.4" />
      {Array.from({ length: n + 1 }, (_, k) => {
        const x = x1 + ((x2 - x1) * k) / n;
        const y = y1 + ((y2 - y1) * k) / n;
        return <path key={k} d={`M${x} ${y} v-22`} stroke="#fff7ed" strokeWidth="3.4" strokeLinecap="round" />;
      })}
    </g>
  );
  const tree = (x: number, y: number, s = 1) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="4" rx="34" ry="10" fill="#000" opacity=".12" />
      <rect x="-7" y="-40" width="14" height="44" rx="4" fill="#92400e" stroke="#3f2e21" strokeWidth="3" />
      <circle cx="0" cy="-66" r="38" fill="#16a34a" stroke="#3f2e21" strokeWidth="3" />
      <circle cx="-22" cy="-50" r="24" fill="#15803d" stroke="#3f2e21" strokeWidth="3" />
      <circle cx="22" cy="-48" r="24" fill="#22c55e" stroke="#3f2e21" strokeWidth="3" />
      <circle cx="-10" cy="-80" r="12" fill="#4ade80" opacity=".7" />
    </g>
  );
  const flowers = [
    [120, 560], [150, 600], [600, 690], [640, 720], [1050, 300], [1090, 330], [80, 420], [980, 690],
  ];
  return (
    <svg className="pointer-events-none absolute inset-0 overflow-visible" width={SCENE.w} height={SCENE.h} viewBox={`0 0 ${SCENE.w} ${SCENE.h}`} aria-hidden>
      <defs>
        <radialGradient id="fm-grass" cx="50%" cy="45%" r="75%">
          <stop offset="0" stopColor="#bef264" />
          <stop offset=".55" stopColor="#a3e635" />
          <stop offset="1" stopColor="#a3e635" />
        </radialGradient>
        <pattern id="fm-tufts" width="60" height="40" patternUnits="userSpaceOnUse">
          <path d="M10 30 l3 -8 l3 8 M40 14 l2 -6 l2 6" stroke="#65a30d" strokeWidth="2" fill="none" strokeLinecap="round" />
        </pattern>
      </defs>
      <rect x={-2000} y={-2000} width={SCENE.w + 4000} height={SCENE.h + 4000} fill="#a3e635" />
      <rect width={SCENE.w} height={SCENE.h} fill="url(#fm-grass)" />
      <rect x={-2000} y={-2000} width={SCENE.w + 4000} height={SCENE.h + 4000} fill="url(#fm-tufts)" opacity=".6" />
      {/* Lối đi đất từ nhà ra ruộng và đồng cỏ */}
      <path d="M260 300 C 330 340 300 400 250 470 C 200 540 260 620 420 660 C 600 700 760 640 880 600" fill="none" stroke="#e7c48d" strokeWidth="40" strokeLinecap="round" />
      <path d="M260 300 C 330 340 300 400 250 470 C 200 540 260 620 420 660 C 600 700 760 640 880 600" fill="none" stroke="#f3dbb0" strokeWidth="26" strokeLinecap="round" strokeDasharray="2 18" />
      {/* Ao */}
      <ellipse cx="130" cy="700" rx="120" ry="58" fill="#0ea5e9" stroke="#3f2e21" strokeWidth="4" />
      <ellipse cx="130" cy="694" rx="104" ry="46" fill="#38bdf8" />
      <ellipse cx="96" cy="684" rx="30" ry="8" fill="#e0f2fe" opacity=".7" />
      <ellipse cx="170" cy="712" rx="14" ry="6" fill="#4ade80" stroke="#166534" strokeWidth="2" />
      {/* Đồng cỏ có rào */}
      <path d={`M${PASTURE.x - 210} ${PASTURE.y - 40} L${PASTURE.x} ${PASTURE.y - 145} L${PASTURE.x + 220} ${PASTURE.y - 35} L${PASTURE.x + 10} ${PASTURE.y + 75}Z`} fill="#bbf7d0" opacity=".55" />
      {posts(PASTURE.x - 210, PASTURE.y - 40, PASTURE.x, PASTURE.y - 145, 7)}
      {posts(PASTURE.x, PASTURE.y - 145, PASTURE.x + 220, PASTURE.y - 35, 7)}
      <g>
        <ellipse cx={PASTURE.x + 150} cy={PASTURE.y - 20} rx="34" ry="12" fill="#a16207" stroke="#3f2e21" strokeWidth="3" />
        <ellipse cx={PASTURE.x + 150} cy={PASTURE.y - 24} rx="26" ry="7" fill="#fde047" />
      </g>
      {posts(PASTURE.x - 210, PASTURE.y - 40, PASTURE.x + 10, PASTURE.y + 75, 7)}
      {posts(PASTURE.x + 10, PASTURE.y + 75, PASTURE.x + 220, PASTURE.y - 35, 7)}
      {tree(60, 230, 0.9)}
      {tree(470, 110, 0.8)}
      {tree(1080, 200, 1)}
      {tree(1100, 640, 0.85)}
      {tree(360, 760, 0.8)}
      {flowers.map(([x, y]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="5" fill="#f472b6" stroke="#3f2e21" strokeWidth="1.4" />
          <circle cx={x + 12} cy={y + 6} r="4" fill="#fde047" stroke="#3f2e21" strokeWidth="1.4" />
          <circle cx={x - 10} cy={y + 8} r="4" fill="#fff" stroke="#3f2e21" strokeWidth="1.4" />
        </g>
      ))}
    </svg>
  );
}

function SceneProp({ id, sprite, x, y, w, onTap, label }: { id: string; sprite: (id: string) => string; x: number; y: number; w: number; onTap?: () => void; label?: string }) {
  const style = { left: x - w / 2, top: y - w, width: w, height: w, zIndex: Math.round(y) };
  const img = <img src={sprite(id)} alt="" className="size-full object-contain" draggable={false} />;
  return onTap ? (
    <button type="button" onClick={onTap} className="absolute transition-transform active:scale-95" style={style} aria-label={label}>
      {img}
      {label && <span className="absolute bottom-[12%] left-1/2 -translate-x-1/2 rounded-full bg-stone-900/70 px-2 py-0.5 text-[11px] font-black text-white">{label}</span>}
    </button>
  ) : (
    <div className="pointer-events-none absolute" style={style}>
      {img}
    </div>
  );
}

function Bubble({ tone, children }: { tone: "amber" | "green" | "white"; children: React.ReactNode }) {
  const c = tone === "amber" ? "bg-amber-300 text-amber-950" : tone === "green" ? "bg-emerald-500 text-white" : "bg-white text-stone-800";
  return <span className={`fm-bob absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-black shadow ring-2 ring-white ${c}`}>{children}</span>;
}

function PlotTile({ i, view, t, sprite, visiting, tool, onTap }: { i: number; view: FarmDTO; t: number; sprite: (id: string) => string; visiting: boolean; tool: Tool; onTap: () => void }) {
  const { x, y } = plotPos(i);
  const locked = i >= view.plotCount;
  if (locked && (visiting || i > view.plotCount)) {
    return (
      <svg className="pointer-events-none absolute" style={{ left: x - TW / 2, top: y - TH / 2, zIndex: Math.round(y) - 30 }} width={TW} height={TH} aria-hidden>
        <polygon points={`${TW / 2},3 ${TW - 3},${TH / 2} ${TW / 2},${TH - 3} 3,${TH / 2}`} fill="#a3c56a" stroke="#65a30d" strokeWidth="2" strokeDasharray="5 5" opacity=".7" />
      </svg>
    );
  }
  const p: PlotView = view.plots[i] ?? { i };
  const st = locked ? null : stageOf(p, t);
  const ev = locked ? [] : activeEvents(p, t);
  const dry = ev.some((e) => e.k === "dry");
  const crop: CropDef | undefined = p.crop ? CROPS[p.crop] : undefined;
  const soil = locked ? "#bfa27a" : dry ? "#c79a63" : "#8b5a2b";
  const soilTop = locked ? "#d6bd94" : dry ? "#dcb27a" : "#a86d3a";
  const canSteal = visiting && st === 4 && crop && !p.mine && stealable(p, crop, t) > 0;
  const left = st != null && st < 4 && p.ripe ? Math.max(0, p.ripe - t) : 0;
  const pct = st != null && st < 4 && p.ripe && p.at ? Math.min(100, ((t - p.at) / (p.ripe - p.at)) * 100) : 0;
  const plantSize = st === 4 || st === 3 ? 104 : 92;

  return (
    <button
      type="button"
      onClick={onTap}
      className="group absolute"
      style={{ left: x - TW / 2, top: y - TH / 2 - 70, width: TW, height: TH + 70, zIndex: Math.round(y) }}
      aria-label={locked ? "Mở ô đất mới" : crop ? `${crop.name}` : p.dead ? "Ô khô héo" : "Ô trống"}
    >
      <svg className="absolute bottom-0 left-0" width={TW} height={TH + 10} aria-hidden>
        <polygon points={`${TW / 2},${TH + 8} ${TW - 2},${TH / 2 + 8} ${TW - 2},${TH / 2 + 2} ${TW / 2},${TH + 2} 2,${TH / 2 + 2} 2,${TH / 2 + 8}`} fill="#5b3a1e" />
        <polygon points={`${TW / 2},2 ${TW - 2},${TH / 2 + 2} ${TW / 2},${TH + 2} 2,${TH / 2 + 2}`} fill={soil} stroke="#3f2e21" strokeWidth="2" className="transition-[filter] group-hover:brightness-110" />
        <polygon points={`${TW / 2},10 ${TW - 16},${TH / 2 + 2} ${TW / 2},${TH - 6} 16,${TH / 2 + 2}`} fill={soilTop} />
        {!locked &&
          [0.3, 0.5, 0.7].map((f) => (
            <path key={f} d={`M${TW * f - 14} ${TH * f + 2 - 6} l28 14`} stroke={dry ? "#a16207" : "#6b4220"} strokeWidth="2" strokeLinecap="round" opacity=".6" transform={`translate(${(0.5 - f) * 20} ${(f - 0.5) * 6})`} />
          ))}
        {dry && <path d={`M${TW / 2 - 20} ${TH / 2} l8 4 l-4 6 M${TW / 2 + 10} ${TH / 2 - 4} l6 6 l6 -2`} stroke="#78350f" strokeWidth="1.6" fill="none" />}
      </svg>
      {locked && (
        <span className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-stone-900/70 px-2 py-0.5 text-[11px] font-black text-white">
          <LockIcon className="size-3.5" />
          {view.nextPlot ? `${fmt(view.nextPlot.cost)} · cấp ${view.nextPlot.level}` : ""}
        </span>
      )}
      {(crop || p.dead) && (
        <img
          src={sprite(p.dead ? "farm_dead" : cropSpriteId(p.crop!, st ?? 0))}
          alt=""
          draggable={false}
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 object-contain ${st === 4 ? "drop-shadow-[0_0_6px_rgba(253,224,71,.9)]" : ""}`}
          style={{ width: plantSize, height: plantSize, bottom: TH / 2 - plantSize * 0.1 }}
        />
      )}
      {ev.some((e) => e.k === "weed") && <img src={sprite("farm_weed")} alt="" draggable={false} className="pointer-events-none absolute object-contain" style={{ width: 44, height: 44, left: 8, bottom: 10 }} />}
      {ev.some((e) => e.k === "bug") && <img src={sprite("farm_bug")} alt="" draggable={false} className="fm-bob pointer-events-none absolute object-contain" style={{ width: 38, height: 38, right: 18, bottom: TH / 2 + 22 }} />}
      {(dry || ev.length > 0) && (
        <span className="fm-bob pointer-events-none absolute left-1/2 top-0 flex -translate-x-1/2 gap-0.5 rounded-full bg-white px-1.5 py-0.5 shadow ring-2 ring-amber-300">
          {dry && <img src={farmArt("farm_drop")} alt="" className="size-4" />}
          {ev.some((e) => e.k === "weed") && <WeedIcon className="size-4 text-lime-700" />}
          {ev.some((e) => e.k === "bug") && <BugIcon className="size-4 text-emerald-800" />}
        </span>
      )}
      {st === 4 && !ev.length && (
        <span className="fm-ripe pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black text-amber-950 shadow ring-2 ring-white">
          {visiting ? (canSteal ? "Hái" : p.mine ? "Đã hái" : "Chín") : "Chín"}
        </span>
      )}
      {st != null && st < 4 && !ev.length && !visiting && (tool === "hand" || tool === "fert") && (
        <span className="pointer-events-none absolute bottom-0 left-1/2 w-16 -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="block h-1.5 overflow-hidden rounded-full bg-stone-900/40">
            <span className="block h-full rounded-full bg-lime-300" style={{ width: `${pct}%` }} />
          </span>
          <span className="mt-0.5 block text-center text-[10px] font-black text-white [text-shadow:0_1px_2px_#000]">{duration(left / 1000)}</span>
        </span>
      )}
    </button>
  );
}

function AnimalSprite({ a, k, x, y, t, sprite, own, onTap }: { a: FarmDTO["animals"][number]; k: number; x: number; y: number; t: number; sprite: (id: string) => string; own: boolean; onTap: () => void }) {
  const def = ANIMALS[a.kind];
  const cur = advanceAnimal(a, t);
  const hungry = isHungry(a, t);
  const size = a.kind === "bo" || a.kind === "cuu" ? 92 : a.kind === "ong" ? 74 : 64;
  return (
    <button
      type="button"
      onClick={onTap}
      disabled={!own}
      className={`absolute ${a.kind === "ong" ? "" : "fm-wander"}`}
      style={{ left: x - size / 2, top: y - size, width: size, height: size, zIndex: Math.round(y) + 1, animationDelay: `${-k * 3.1}s` }}
      aria-label={def.name}
    >
      <img src={sprite(`farm_animal_${a.kind}`)} alt="" draggable={false} className={`size-full object-contain ${hungry ? "opacity-75" : "fm-bob"}`} style={{ animationDelay: `${-k * 0.4}s` }} />
      {own && cur.stock > 0 && (
        <span className="fm-bob absolute -top-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-[11px] font-black text-stone-800 shadow ring-2 ring-emerald-400">
          <img src={sprite(`farm_item_${def.product}`)} alt="" className="size-5" />×{cur.stock}
        </span>
      )}
      {own && hungry && cur.stock === 0 && <Bubble tone="amber">Đói</Bubble>}
    </button>
  );
}

/* ───────── HUD ───────── */

function TopBar({ view, coins, visiting, onHome, helpsLeft, t }: { view: FarmDTO; coins: number; visiting: boolean; onHome: () => void; helpsLeft?: number; t: number }) {
  const pct = view.owner.expNeed ? Math.min(100, (view.owner.expInto / view.owner.expNeed) * 100) : 100;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] sm:px-4">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-2xl border-b-[3px] border-emerald-900 bg-gradient-to-b from-emerald-500 to-green-700 py-1 pl-1 pr-3 shadow-md ring-1 ring-emerald-950/40">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-300 text-lg font-black text-amber-950 shadow-inner ring-2 ring-amber-100" title="Cấp">
          {view.owner.level}
        </span>
        <span className="min-w-0">
          <span className="block max-w-[46vw] truncate text-sm font-black text-white [text-shadow:0_1px_0_#14532d]">{visiting ? `Vườn của ${view.owner.name}` : "Nông Trại Nhà Mình"}</span>
          <span className="mt-0.5 block h-2 w-28 overflow-hidden rounded-full bg-emerald-950/40 sm:w-36" title={`${fmt(view.owner.expInto)}/${fmt(view.owner.expNeed)} EXP`}>
            <span className="block h-full rounded-full bg-gradient-to-r from-lime-200 to-yellow-300" style={{ width: `${pct}%` }} />
          </span>
        </span>
      </div>
      <div className="pointer-events-auto flex items-center gap-1.5">
        <span className={darkPill} title="Vàng (dùng chung với quán)">
          <span className="grid size-5 place-items-center rounded-full bg-gradient-to-b from-yellow-200 to-amber-500 text-[10px] font-black text-amber-950 ring-1 ring-amber-700">$</span>
          <span className="tabular-nums">{fmt(coins)}</span>
        </span>
        {visiting ? (
          <button type="button" onClick={onHome} className={btnGo}>
            Về vườn nhà
          </button>
        ) : (
          <>
            <Link href="/pond" className={btnPlain} title="Sang ao cá (thức ăn là lúa, ngô trong kho)">
              <FishIcon className="size-4" /> Ao cá
            </Link>
            <Link href="/restaurant" className={btnPlain} title="Sang quán (dùng chung vàng, cấp và kho bếp)">
              <PotIcon className="size-4" /> Quán
            </Link>
          </>
        )}
      </div>
      {visiting && (
        <div className="basis-full"><p className="pointer-events-none mx-auto max-w-md rounded-2xl bg-stone-900/70 px-3 py-1.5 text-center text-xs font-bold text-white backdrop-blur-md">
          Chạm ô chín để hái trộm, ô có cỏ / sâu / khô để giúp ({helpsLeft ?? 0} lượt giúp còn lại hôm nay){view.hasDog && view.dogFedUntil > t ? " · Cẩn thận chó giữ nhà!" : ""}
          </p>
        </div>
      )}
    </div>
  );
}

const TOOLS: { id: Tool; label: string; Icon: (p: { className?: string }) => React.ReactNode }[] = [
  { id: "hand", label: "Tay", Icon: HandIcon },
  { id: "seed", label: "Gieo", Icon: SeedIcon },
  { id: "water", label: "Tưới", Icon: CanIcon },
  { id: "weed", label: "Nhổ cỏ", Icon: WeedIcon },
  { id: "bug", label: "Bắt sâu", Icon: BugIcon },
  { id: "fert", label: "Bón", Icon: SackIcon },
  { id: "hoe", label: "Xới", Icon: HoeIcon },
];

function ToolDock({ tool, seed, sprite, onTool, onPanel, badgeLog }: { tool: Tool; seed: string; sprite: (id: string) => string; onTool: (t: Tool) => void; onPanel: (k: "shop" | "barn" | "friends" | "log") => void; badgeLog: boolean }) {
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
      <div className="gm-wood flex w-full max-w-xl items-end justify-between gap-0.5 rounded-[1.4rem] border-b-[5px] border-[#6b3a12] p-1.5 shadow-[0_8px_20px_rgba(63,46,33,.35)] ring-1 ring-[#3f2e21]/50">
        {TOOLS.map(({ id, label, Icon }) => {
          const on = tool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTool(id)}
              aria-pressed={on}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 transition-all ${on ? "-translate-y-1.5" : "active:translate-y-0.5"}`}
            >
              <span className={`grid size-10 place-items-center rounded-full border-b-[3px] text-white shadow ring-2 sm:size-11 ${on ? "border-amber-800 bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 ring-[#fffbf5]" : "border-black/25 bg-gradient-to-b from-lime-400 to-emerald-600 ring-[#3f2e21]/30"}`}>
                {id === "seed" && CROPS[seed] ? <img src={sprite(`farm_item_${seed}`)} alt="" className="size-6 object-contain" /> : <Icon className="size-5 sm:size-6" />}
              </span>
              <span className={`whitespace-nowrap rounded-full px-1 text-[10px] font-black leading-4 ${on ? "bg-[#fffbf5] text-amber-900" : "text-amber-50 [text-shadow:0_1px_0_#5b2d0b]"}`}>{label}</span>
            </button>
          );
        })}
        <span className="mx-0.5 hidden h-10 w-px self-center bg-[#3f2e21]/30 sm:block" />
        <MenuButtons onPanel={onPanel} badgeLog={badgeLog} cls="hidden sm:flex" />
      </div>
      <div className="fixed left-2 top-1/2 flex -translate-y-1/2 flex-col gap-1.5 sm:hidden">
        <MenuButtons onPanel={onPanel} badgeLog={badgeLog} cls="flex" />
      </div>
    </nav>
  );
}

function MenuButtons({ onPanel, badgeLog, cls }: { onPanel: (k: "shop" | "barn" | "friends" | "log") => void; badgeLog: boolean; cls: string }) {
  return (
    <>
        {(
          [
            ["shop", "Cửa hàng", ShopIcon],
            ["barn", "Kho", BarnIcon],
            ["friends", "Bạn bè", FriendsIcon],
            ["log", "Nhật ký", LogIcon],
          ] as const
        ).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => onPanel(k)} className={`${cls} relative min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 active:translate-y-0.5`}>
            <span className="grid size-10 place-items-center rounded-full border-b-[3px] border-black/25 bg-gradient-to-b from-orange-300 to-rose-500 text-white shadow ring-2 ring-[#3f2e21]/30 sm:size-11">
              <Icon className="size-5 sm:size-6" />
            </span>
            <span className="whitespace-nowrap rounded-full px-1 text-[10px] font-black leading-4 text-amber-50 [text-shadow:0_1px_0_#5b2d0b] max-sm:bg-stone-900/60">{label}</span>
            {k === "log" && badgeLog && <span className="absolute right-[18%] top-0 size-3 rounded-full border-2 border-white bg-rose-500" />}
          </button>
        ))}
    </>
  );
}

