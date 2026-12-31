"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { SiteLang } from "@/lib/site-lang";

/**
 * Nút tim bình chọn mẫu thiệp (thư viện mẫu và trang xem mẫu). Trang vẫn tĩnh: số tim tải sau,
 * một lần cho cả trang (GET /api/mau-thiep/tim), mọi nút dùng chung một kho trong bộ nhớ.
 * Bấm là đổi ngay trên màn hình, gửi lên máy chủ sau; lỗi thì trả lại như cũ.
 */
type State = { counts: Record<string, number>; mine: Set<string>; loaded: boolean };

let state: State = { counts: {}, mine: new Set(), loaded: false };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const EMPTY: State = { counts: {}, mine: new Set(), loaded: false };

function load() {
  loading ??= fetch("/api/mau-thiep/tim", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { counts: Record<string, number>; mine: string[] } | null) => {
      if (d) emit({ counts: d.counts, mine: new Set(d.mine), loaded: true });
    })
    .catch(() => {
      loading = null;
    });
  return loading;
}

// Bắt đầu tải ngay khi mã của nút chạy trên trình duyệt (trước cả khi React gắn xong trang)
if (typeof window !== "undefined") void load();

async function toggle(id: string, onError: (msg: "slow" | "fail") => void) {
  const was = state.mine.has(id);
  const on = !was;
  const apply = (liked: boolean, count: number) => {
    const mine = new Set(state.mine);
    if (liked) mine.add(id);
    else mine.delete(id);
    emit({ ...state, mine, counts: { ...state.counts, [id]: Math.max(0, count) } });
  };
  const before = state.counts[id] ?? 0;
  apply(on, before + (on ? 1 : -1));
  try {
    const r = await fetch("/api/mau-thiep/tim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, on }),
    });
    if (!r.ok) throw new Error(r.status === 429 ? "slow" : "fail");
    const d = (await r.json()) as { count: number; liked: boolean };
    apply(d.liked, d.count);
  } catch (e) {
    apply(was, before);
    onError(e instanceof Error && e.message === "slow" ? "slow" : "fail");
  }
}

const TEXT = {
  vi: { like: "Thả tim mẫu này", unlike: "Bỏ tim mẫu này", slow: "Bạn thả tim nhanh quá, thử lại sau ít phút nhé", fail: "Chưa lưu được tim, thử lại nhé", label: "Yêu thích" },
  en: { like: "Like this template", unlike: "Unlike this template", slow: "Too many taps, try again in a few minutes", fail: "Couldn't save your like, please try again", label: "Like" },
};

export function useLikes() {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

const compact = (n: number, lang: SiteLang) =>
  n >= 1000 ? new Intl.NumberFormat(lang === "en" ? "en" : "vi-VN", { notation: "compact", maximumFractionDigits: 1 }).format(n) : String(n);

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[1.1em] w-[1.1em]" aria-hidden>
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.6}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * `variant="card"`: nút tròn nhỏ nổi ở góc thẻ mẫu (đặt trong phần tử `relative`, ngoài thẻ <a>).
 * `variant="pill"`: nút có chữ trên trang xem mẫu.
 */
export function TemplateHeart({ id, lang, variant = "card" }: { id: string; lang: SiteLang; variant?: "card" | "pill" }) {
  const s = useLikes();
  const t = TEXT[lang];
  const [err, setErr] = useState("");
  const [pop, setPop] = useState(0);
  const liked = s.mine.has(id);
  const n = s.counts[id] ?? 0;

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!err) return;
    const h = setTimeout(() => setErr(""), 3500);
    return () => clearTimeout(h);
  }, [err]);

  const onClick = () => {
    if (!liked) setPop((p) => p + 1);
    void toggle(id, (m) => setErr(t[m]));
  };

  const common = {
    type: "button" as const,
    onClick,
    "aria-pressed": liked,
    "aria-label": `${liked ? t.unlike : t.like}${n ? ` (${n})` : ""}`,
    title: err || (liked ? t.unlike : t.like),
  };

  if (variant === "pill") {
    return (
      <span className="relative inline-flex">
        <button {...common} className={`tpl-heart-pill ${liked ? "is-on" : ""}`}>
          <span key={pop} className={pop ? "tpl-heart-pop" : ""}>
            <HeartIcon filled={liked} />
          </span>
          <span>{t.label}</span>
          {s.loaded && n > 0 && <span className="tabular-nums opacity-80">{compact(n, lang)}</span>}
        </button>
        {err && (
          <span role="status" className="absolute left-0 top-full mt-2 w-64 text-xs text-rose-700">
            {err}
          </span>
        )}
      </span>
    );
  }

  return (
    <button {...common} className={`tpl-heart ${liked ? "is-on" : ""} ${err ? "is-err" : ""}`}>
      <span key={pop} className={pop ? "tpl-heart-pop" : ""}>
        <HeartIcon filled={liked} />
      </span>
      {s.loaded && n > 0 && <span className="tabular-nums">{compact(n, lang)}</span>}
      {err && <span className="sr-only" role="status">{err}</span>}
    </button>
  );
}
