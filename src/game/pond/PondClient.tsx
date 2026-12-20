/* eslint-disable @next/next/no-img-element -- ảnh SVG data URL / ảnh Admin, không qua next/image */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { barnItem } from "../data/farm";
import { FISH, POND, POND_EVENT_LABEL, STAGE_SCALE } from "../data/pond";
import type { FarmActionRes, FarmDTO, FishView, Gained, PondActionRes, PondDTO, PondVisitRes } from "../data/farm-types";
import { activePondEvents, fishStage, fishStealable, type PondEvent } from "../engine/pond-rules";
import { farmArt } from "../art/farm-svg";
import { POND_EVENT_SPRITE, fishSpriteId } from "../art/pond-svg";
import { duration, errText, fmt } from "../ui/api";
import { btnBuy, btnCoral, btnGo, btnPlain, darkPill } from "../ui/cozy";
import { Modal, Toast } from "../ui/Hud";
import { BarnIcon, BookIcon, FriendsIcon, LogIcon, PotIcon, SeedIcon, ShopIcon } from "../farm/farm-icons";
import { BarnSheet, FriendsSheet, LogSheet, farmApi } from "../farm/farm-panels";
import { BookSheet, FishSheet, PondShopSheet, Rarity, type PondShopTab } from "./pond-panels";

interface Float {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: "coin" | "exp" | "item" | "bad";
}

type Panel = { kind: "shop"; tab: PondShopTab } | { kind: "book" } | { kind: "friends" } | { kind: "barn" } | { kind: "log" } | { kind: "fish"; uid: string } | null;
type At = { x: number; y: number };

/** Số giả ngẫu nhiên ổn định theo uid (làn bơi, tốc độ) */
function hash(s: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const centerOf = (el: Element): At => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top };
};
const screenMid = (): At => ({ x: window.innerWidth / 2, y: window.innerHeight * 0.45 });

export default function PondClient({ sprites }: { sprites: Record<string, string> }) {
  const sprite = useCallback((id: string) => sprites[id] ?? farmArt(id), [sprites]);
  const [pond, setPond] = useState<PondDTO | null>(null);
  const [visit, setVisit] = useState<PondVisitRes | null>(null);
  const [farm, setFarm] = useState<FarmDTO | null>(null);
  const [myCoins, setMyCoins] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" | "info"; id: number } | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [pellets, setPellets] = useState<{ id: number; x: number; y: number; d: number }[]>([]);
  const [netFish, setNetFish] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const floatId = useRef(0);

  const view = visit ?? pond;
  const visiting = !!visit;
  const t = now + offset;

  const say = useCallback((text: string, tone: "ok" | "err" | "info" = "info") => setToast({ text, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  const accept = useCallback((d: { now: number }) => setOffset(d.now - Date.now()), []);

  const load = useCallback(async () => {
    try {
      const d = await farmApi<PondDTO>("ao");
      accept(d);
      setPond(d);
      setLoadErr(null);
    } catch (e) {
      setLoadErr(errText(e));
    }
  }, [accept]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp dữ liệu lần đầu
    void load();
  }, [load]);

  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);

  // Bạn bè có thể ghé câu trộm: làm mới ao nhà mỗi phút khi đang xem
  useEffect(() => {
    if (visiting) return;
    const h = setInterval(() => {
      if (document.visibilityState === "visible" && !busy) void load();
    }, 60_000);
    return () => clearInterval(h);
  }, [visiting, busy, load]);

  const addFloats = useCallback((at: At, g: Gained | undefined, extra?: string) => {
    if (!g && !extra) return;
    const list: Omit<Float, "id">[] = [];
    if (extra) list.push({ ...at, text: extra, tone: "bad" });
    for (const [id, q] of Object.entries(g?.items ?? {})) list.push({ ...at, text: `+${q} ${barnItem(id)?.name ?? id}`, tone: "item" });
    if (g?.coins) list.push({ ...at, text: `${g.coins > 0 ? "+" : ""}${g.coins} vàng`, tone: g.coins > 0 ? "coin" : "bad" });
    if (g?.exp) list.push({ ...at, text: `+${g.exp} EXP`, tone: "exp" });
    const made = list.map((f, k) => ({ ...f, y: f.y - k * 24, id: ++floatId.current }));
    setFloats((cur) => [...cur, ...made]);
    setTimeout(() => setFloats((cur) => cur.filter((f) => !made.some((m) => m.id === f.id))), 1600);
  }, []);

  const sprinkle = useCallback(() => {
    const made = Array.from({ length: 16 }, () => ({ id: ++floatId.current, x: 15 + Math.random() * 70, y: 25 + Math.random() * 45, d: Math.random() * 0.4 }));
    setPellets(made);
    setTimeout(() => setPellets([]), 1800);
  }, []);

  /** Thao tác trên ao nhà; `at` là chỗ hiện số bay (toạ độ màn hình) */
  const act = useCallback(
    async (body: Record<string, unknown>, at?: At, okText?: string) => {
      if (busy) return null;
      setBusy(true);
      try {
        const d = await farmApi<PondActionRes>("ao", body);
        accept(d);
        setPond(d);
        addFloats(at ?? screenMid(), d.gained);
        if (body.action === "feed") sprinkle();
        if (d.netFish) setNetFish(d.netFish);
        if (d.levelUp) say(`Lên cấp ${d.levelUp}! Mở thêm cá giống mới`, "ok");
        else if (d.firstCatch?.length) say(`Lần đầu vớt được ${d.firstCatch.map((k) => FISH[k].name).join(", ")}! EXP ×${POND.firstCatchExp}`, "ok");
        else if (okText) say(okText, "ok");
        return d;
      } catch (e) {
        say(errText(e), "err");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [busy, accept, addFloats, sprinkle, say],
  );

  const visitAct = useCallback(
    async (action: "steal" | "help", uids: string[], at?: At) => {
      if (busy || !visit) return;
      setBusy(true);
      try {
        const d = await farmApi<PondVisitRes>(`tham/${visit.owner.userId}/ao`, { action, uids });
        accept(d);
        setVisit(d);
        if (d.myCoins != null) setMyCoins(d.myCoins);
        if (d.caught) {
          addFloats(at ?? screenMid(), d.gained, "Bị chó đuổi!");
          say(`Chó giữ nhà phát hiện, bạn bị phạt ${-(d.gained?.coins ?? 0)} vàng`, "err");
        } else {
          addFloats(at ?? screenMid(), d.gained);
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
        const d = await farmApi<PondVisitRes>(`tham/${userId}/ao`);
        accept(d);
        setVisit(d);
        setMyCoins(pond?.owner.coins ?? null);
        setPanel(null);
      } catch (e) {
        say(errText(e), "err");
      } finally {
        setBusy(false);
      }
    },
    [accept, pond, say],
  );

  const goHome = useCallback(() => {
    setVisit(null);
    void load();
  }, [load]);

  /** Kho và nhật ký dùng chung với nông trại: nạp dữ liệu nông trại khi mở */
  const openFarmPanel = useCallback(
    async (kind: "barn" | "log") => {
      try {
        const d = await farmApi<FarmDTO>("state");
        setFarm(d);
        setPanel({ kind });
      } catch (e) {
        say(errText(e), "err");
      }
    },
    [say],
  );

  const farmAct = useCallback(
    async (body: Record<string, unknown>, _at?: At, okText?: string) => {
      if (busy) return null;
      setBusy(true);
      try {
        const d = await farmApi<FarmActionRes>("action", body);
        setFarm(d);
        setPond((p) => (p ? { ...p, owner: { ...p.owner, coins: d.owner.coins, level: d.owner.level, exp: d.owner.exp, expInto: d.owner.expInto, expNeed: d.owner.expNeed }, feed: { lua: d.barn.lua ?? 0, ngo: d.barn.ngo ?? 0 } } : p));
        if (d.gained.coins) addFloats(screenMid(), d.gained);
        if (okText) say(okText, "ok");
        return d;
      } catch (e) {
        say(errText(e), "err");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [busy, addFloats, say],
  );

  /* ───────── Chạm vào cá và sự cố ───────── */

  const onFish = (f: FishView, at: At) => {
    if (!view) return;
    const st = fishStage(f, view.fedUntil, t);
    const d = FISH[f.kind];
    if (visiting) {
      if (st < 3) return say(`${d.name} chưa lớn`, "info");
      if (f.mine) return say("Bạn đã câu con này rồi", "info");
      if (fishStealable(f, d, activePondEvents(view.ev, t).length) <= 0) return say("Con này còn ít quá, để lại cho chủ ao", "info");
      return void visitAct("steal", [f.uid], at);
    }
    if (st === 3) return void act({ action: "harvest", uids: [f.uid] }, at);
    setPanel({ kind: "fish", uid: f.uid });
  };

  const onEvent = (at: At) => {
    if (visiting) return void visitAct("help", [], at);
    void act({ action: "clean" }, at, "Ao sạch rồi");
  };

  const counts = useMemo(() => {
    const c = { ripe: 0, steal: 0, ev: 0 };
    if (!view) return c;
    const bad = activePondEvents(view.ev, t).length;
    c.ev = bad;
    for (const f of view.fish) {
      if (fishStage(f, view.fedUntil, t) !== 3) continue;
      c.ripe++;
      if (!f.mine && fishStealable(f, FISH[f.kind], bad) > 0) c.steal++;
    }
    return c;
  }, [view, t]);

  if (!view)
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#22d3ee] p-6 text-center">
        {loadErr ? (
          <div className="space-y-3">
            <p className="font-bold text-cyan-950">{loadErr}</p>
            <button type="button" className={btnGo} onClick={() => void load()}>
              Thử lại
            </button>
          </div>
        ) : (
          <p className="font-bold text-cyan-950">Đang ra ao…</p>
        )}
      </div>
    );

  const coins = visiting ? (myCoins ?? 0) : view.owner.coins;
  const hungry = view.fedUntil <= t;
  const fedLeft = Math.max(0, view.fedUntil - t);
  const evs = activePondEvents(view.ev, t);
  const feedCost = Math.max(0, view.fish.length - view.feed.lua - view.feed.ngo) * POND.feedCoins;
  const canFeed = view.fish.length > 0 && fedLeft < (POND.maxFedHours - 1) * 3_600_000;
  const openFish = panel?.kind === "fish" ? view.fish.find((f) => f.uid === panel.uid) : undefined;

  return (
    <div className="absolute inset-0">
      {/* Nền ao */}
      <div className="absolute inset-0 overflow-hidden">
        <img src={sprite("pond_bg")} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
        {hungry && view.fish.length > 0 && <div className="pointer-events-none absolute inset-0 bg-amber-900/10" />}
      </div>

      {/* Vùng cá bơi */}
      <div className="pd-swim isolate z-0 absolute inset-x-[4%] bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+9rem)] top-[calc(max(env(safe-area-inset-top),0.5rem)+6.5rem)] sm:inset-x-[10%] sm:top-[calc(max(env(safe-area-inset-top),0.5rem)+5rem)]">
        {view.fish.map((f) => (
          <SwimFish key={f.uid} f={f} view={view} t={t} sprite={sprite} visiting={visiting} onTap={(at) => onFish(f, at)} />
        ))}
        {evs.map((e) => (
          <EventSpot key={`${e.k}-${e.t}`} e={e} sprite={sprite} onTap={onEvent} />
        ))}
        {pellets.map((p) => (
          <img key={p.id} src={sprite("pond_food")} alt="" className="pd-sink pointer-events-none absolute size-5 object-contain" style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${p.d}s` }} />
        ))}
        {!view.fish.length && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="max-w-xs rounded-3xl bg-white/85 px-5 py-4 text-center shadow-lg ring-2 ring-white">
              <p className="font-black text-cyan-900">{visiting ? "Ao này chưa có cá" : "Ao còn trống"}</p>
              {!visiting && (
                <>
                  <p className="mt-1 text-sm font-semibold text-stone-600">Mua cá giống ở cửa hàng, hoặc thả lưới may mắn mỗi ngày để nhận một con miễn phí.</p>
                  <button type="button" className={`${btnBuy} mt-3`} onClick={() => setPanel({ kind: "shop", tab: "fry" })}>
                    Mua cá giống
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {floats.map((f) => (
        <span
          key={f.id}
          className={`fm-float pointer-events-none fixed z-50 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-black shadow ring-2 ring-white ${
            f.tone === "coin" ? "bg-amber-300 text-amber-950" : f.tone === "exp" ? "bg-sky-500 text-white" : f.tone === "bad" ? "bg-rose-500 text-white" : "bg-emerald-500 text-white"
          }`}
          style={{ left: f.x, top: f.y }}
        >
          {f.text}
        </span>
      ))}

      <TopBar view={view} coins={coins} visiting={visiting} onHome={goHome} helpsLeft={visit?.helpsLeft} t={t} hungry={hungry} fedLeft={fedLeft} />

      {toast && <Toast key={toast.id} text={toast.text} tone={toast.tone} />}

      {/* Nút làm hàng loạt */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.5rem)+5.4rem)] z-20 flex flex-wrap justify-center gap-1.5 px-2">
        {visiting ? (
          <>
            {counts.steal > 0 && (
              <button type="button" disabled={busy} className={`${btnCoral} fm-pop pointer-events-auto`} onClick={() => void visitAct("steal", [])}>
                Câu trộm {counts.steal} con
              </button>
            )}
            {counts.ev > 0 && (visit?.helpsLeft ?? 0) > 0 && (
              <button type="button" disabled={busy} className={`${btnGo} fm-pop pointer-events-auto`} onClick={() => void visitAct("help", [])}>
                Giúp dọn {counts.ev} chỗ
              </button>
            )}
          </>
        ) : (
          <>
            {canFeed && (
              <button type="button" disabled={busy} className={`${hungry ? btnCoral : btnBuy} fm-pop pointer-events-auto`} onClick={() => void act({ action: "feed" }, undefined, `Cá no thêm ${POND.feedHours} giờ`)}>
                Cho ăn{feedCost > 0 ? ` · ${fmt(feedCost)} vàng` : ` · ${view.fish.length} lúa/ngô`}
              </button>
            )}
            {counts.ripe > 0 && (
              <button type="button" disabled={busy} className={`${btnGo} fm-pop pointer-events-auto`} onClick={() => void act({ action: "harvest", uids: [] })}>
                Vớt {counts.ripe} con
              </button>
            )}
            {counts.ev > 0 && (
              <button type="button" disabled={busy} className={`${btnGo} fm-pop pointer-events-auto`} onClick={() => void act({ action: "clean" }, undefined, "Ao sạch rồi")}>
                Dọn {counts.ev} chỗ
              </button>
            )}
            {view.netReady && (
              <button type="button" disabled={busy} className={`${btnPlain} fm-pop pointer-events-auto`} onClick={() => void act({ action: "net" })}>
                <img src={sprite("pond_net")} alt="" className="size-5 object-contain" /> Thả lưới may mắn
              </button>
            )}
          </>
        )}
      </div>

      {!visiting && (
        <Dock
          onPanel={(k) => {
            if (k === "barn" || k === "log") void openFarmPanel(k);
            else setPanel(k === "shop" ? { kind: "shop", tab: "fry" } : { kind: k });
          }}
          badgeLog={view.log.length > 0 && view.log[0].t > Number(globalThis.localStorage?.getItem("nong-trai:log-seen") ?? 0)}
        />
      )}

      {panel?.kind === "shop" && pond && <PondShopSheet pond={pond} tab={panel.tab} busy={busy} sprite={sprite} onTab={(tab) => setPanel({ kind: "shop", tab })} onClose={() => setPanel(null)} act={act} />}
      {panel?.kind === "book" && pond && <BookSheet pond={pond} sprite={sprite} onClose={() => setPanel(null)} />}
      {panel?.kind === "friends" && <FriendsSheet pond onClose={() => setPanel(null)} onVisit={(id) => void openVisit(id)} />}
      {panel?.kind === "barn" && farm && <BarnSheet farm={farm} busy={busy} sprite={sprite} onClose={() => setPanel(null)} act={farmAct} />}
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
      {openFish && pond && <FishSheet fish={openFish} pond={pond} t={t} sprite={sprite} busy={busy} onClose={() => setPanel(null)} onRelease={() => void act({ action: "release", uid: openFish.uid }, undefined, "Đã thả cá về sông").then(() => setPanel(null))} />}

      {netFish && FISH[netFish] && (
        <Modal onClose={() => setNetFish(null)}>
          <div className="text-center">
            <p className="text-xs font-black uppercase tracking-wider text-cyan-700">Lưới kéo lên được</p>
            <img src={sprite(fishSpriteId(netFish))} alt="" className="fm-pop mx-auto my-3 h-28 w-40 object-contain" />
            <p className="flex items-center justify-center gap-1.5 text-lg font-black text-stone-800">
              {FISH[netFish].name} <Rarity d={FISH[netFish]} />
            </p>
            <p className="mt-1 text-sm font-semibold text-stone-500">Con giống đã được thả vào ao. Mai quay lại thả lưới tiếp nhé.</p>
            <button type="button" className={`${btnGo} mt-4`} onClick={() => setNetFish(null)}>
              Tuyệt
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ───────── Cá bơi ───────── */

function SwimFish({ f, view, t, sprite, visiting, onTap }: { f: FishView; view: PondDTO; t: number; sprite: (id: string) => string; visiting: boolean; onTap: (at: At) => void }) {
  const d = FISH[f.kind];
  const st = fishStage(f, view.fedUntil, t);
  const hungry = view.fedUntil <= t;
  const lane = 6 + hash(f.uid, 1) * 80;
  const a = 2 + hash(f.uid, 2) * 22;
  const b = 58 + hash(f.uid, 3) * 22;
  const dur = (16 + hash(f.uid, 4) * 14) * (hungry ? 1.8 : 1) * (d.body === "crab" ? 1.6 : 1);
  const delay = -hash(f.uid, 5) * dur;
  const canSteal = visiting && st === 3 && !f.mine && fishStealable(f, d, activePondEvents(view.ev, t).length) > 0;
  const size = STAGE_SCALE[st];
  return (
    <div className="pd-lane pointer-events-none absolute left-0 h-0 w-full" style={{ top: `${lane}%`, ["--a" as string]: `${a}%`, ["--b" as string]: `${b}%`, animationDuration: `${dur}s`, animationDelay: `${delay}s`, zIndex: Math.round(lane) }}>
      <button
        type="button"
        onClick={(e) => onTap(centerOf(e.currentTarget))}
        className="pointer-events-auto absolute left-0 -translate-y-1/2 transition-transform active:scale-90"
        style={{ width: `calc(var(--fish) * ${size * 1.5})`, height: `calc(var(--fish) * ${size})` }}
        aria-label={`${d.name}, ${st === 3 ? "trưởng thành" : "đang lớn"}`}
      >
        <span className="pd-face block size-full" style={{ animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>
          <img
            src={sprite(fishSpriteId(d.id))}
            alt=""
            draggable={false}
            className={`size-full object-contain ${hungry ? "opacity-80 saturate-50" : "fm-bob"} ${st === 3 ? "drop-shadow-[0_0_8px_rgba(253,224,71,.95)]" : "drop-shadow-[0_3px_2px_rgba(8,51,68,.35)]"}`}
          />
        </span>
        {st === 3 && (
          <span className="fm-ripe absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black text-amber-950 shadow ring-2 ring-white">
            {visiting ? (canSteal ? "Câu" : f.mine ? "Đã câu" : "Lớn") : "Vớt"}
          </span>
        )}
      </button>
    </div>
  );
}

function EventSpot({ e, sprite, onTap }: { e: PondEvent; sprite: (id: string) => string; onTap: (at: At) => void }) {
  return (
    <button
      type="button"
      onClick={(ev) => onTap(centerOf(ev.currentTarget))}
      className="fm-bob absolute z-[95] size-14 -translate-x-1/2 -translate-y-1/2 sm:size-16"
      style={{ left: `${e.x * 100}%`, top: `${e.y * 100}%` }}
      aria-label={POND_EVENT_LABEL[e.k]}
      title={POND_EVENT_LABEL[e.k]}
    >
      <img src={sprite(POND_EVENT_SPRITE[e.k])} alt="" draggable={false} className="size-full object-contain" />
      <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-1.5 text-[10px] font-black text-cyan-900 shadow ring-1 ring-cyan-200">{POND_EVENT_LABEL[e.k]}</span>
    </button>
  );
}

/* ───────── HUD ───────── */

function TopBar(props: { view: PondDTO; coins: number; visiting: boolean; onHome: () => void; helpsLeft?: number; t: number; hungry: boolean; fedLeft: number }) {
  const { view, coins, visiting, onHome, helpsLeft, t, hungry, fedLeft } = props;
  const pct = view.owner.expNeed ? Math.min(100, (view.owner.expInto / view.owner.expNeed) * 100) : 100;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] sm:px-4">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-2xl border-b-[3px] border-cyan-900 bg-gradient-to-b from-sky-500 to-cyan-700 py-1 pl-1 pr-3 shadow-md ring-1 ring-cyan-950/40">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-300 text-lg font-black text-amber-950 shadow-inner ring-2 ring-amber-100" title="Cấp">
          {view.owner.level}
        </span>
        <span className="min-w-0">
          <span className="block max-w-[46vw] truncate text-sm font-black text-white [text-shadow:0_1px_0_#164e63]">{visiting ? `Ao của ${view.owner.name}` : "Ao Cá Nhà Mình"}</span>
          <span className="mt-0.5 block h-2 w-28 overflow-hidden rounded-full bg-cyan-950/40 sm:w-36" title={`${fmt(view.owner.expInto)}/${fmt(view.owner.expNeed)} EXP`}>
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
            Về ao nhà
          </button>
        ) : (
          <>
            <Link href="/farm" className={btnPlain} title="Sang nông trại (kho nông sản dùng chung)">
              <SeedIcon className="size-4" /> Vườn
            </Link>
            <Link href="/restaurant" className={btnPlain} title="Sang quán (dùng chung vàng, cấp và kho bếp)">
              <PotIcon className="size-4" /> Quán
            </Link>
          </>
        )}
      </div>
      <div className="basis-full">
        {visiting ? (
          <p className="pointer-events-none mx-auto max-w-md rounded-2xl bg-stone-900/70 px-3 py-1.5 text-center text-xs font-bold text-white backdrop-blur-md">
            Chạm cá lớn để câu trộm, chạm rêu / rác / nước đục để giúp ({helpsLeft ?? 0} lượt giúp còn lại hôm nay){view.hasDog && view.dogFedUntil > t ? " · Cẩn thận chó giữ nhà!" : ""}
          </p>
        ) : (
          view.fish.length > 0 && (
            <p className={`pointer-events-none mx-auto w-fit rounded-full px-3 py-1 text-center text-xs font-black shadow ${hungry ? "bg-rose-500 text-white" : "bg-white/85 text-cyan-900"}`}>
              {hungry ? "Cá đang đói, ngừng lớn" : `No thêm ${duration(fedLeft / 1000)}`} · {view.fish.length}/{view.cap} con
            </p>
          )
        )}
      </div>
    </div>
  );
}

type DockKey = "shop" | "book" | "barn" | "friends" | "log";

function Dock({ onPanel, badgeLog }: { onPanel: (k: DockKey) => void; badgeLog: boolean }) {
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
      <div className="gm-wood flex w-full max-w-md items-end justify-between gap-0.5 rounded-[1.4rem] border-b-[5px] border-[#6b3a12] p-1.5 shadow-[0_8px_20px_rgba(63,46,33,.35)] ring-1 ring-[#3f2e21]/50">
        {(
          [
            ["shop", "Cá giống", ShopIcon],
            ["book", "Sổ cá", BookIcon],
            ["barn", "Kho", BarnIcon],
            ["friends", "Bạn bè", FriendsIcon],
            ["log", "Nhật ký", LogIcon],
          ] as const
        ).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => onPanel(k)} className="relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 active:translate-y-0.5">
            <span className="grid size-10 place-items-center rounded-full border-b-[3px] border-black/25 bg-gradient-to-b from-sky-400 to-cyan-600 text-white shadow ring-2 ring-[#3f2e21]/30 sm:size-11">
              <Icon className="size-5 sm:size-6" />
            </span>
            <span className="whitespace-nowrap rounded-full px-1 text-[10px] font-black leading-4 text-amber-50 [text-shadow:0_1px_0_#5b2d0b]">{label}</span>
            {k === "log" && badgeLog && <span className="absolute right-[18%] top-0 size-3 rounded-full border-2 border-white bg-rose-500" />}
          </button>
        ))}
      </div>
    </nav>
  );
}
