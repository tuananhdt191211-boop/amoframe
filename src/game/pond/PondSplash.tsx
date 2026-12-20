import Link from "next/link";

/** Màn mở đầu của ao cá (khi đang tải và khi chưa đăng nhập), vẽ bằng SVG */
export function PondSplash({ loading = true, children }: { loading?: boolean; children?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[radial-gradient(circle_at_50%_35%,#ecfeff,#a5f3fc_55%,#22d3ee)] px-6 text-center">
      <svg viewBox="0 0 200 120" className="w-56 max-w-[70vw] drop-shadow-md" aria-hidden>
        <ellipse cx="100" cy="72" rx="92" ry="40" fill="#a16207" stroke="#3f2e21" strokeWidth="2.4" />
        <ellipse cx="100" cy="70" rx="84" ry="34" fill="#22d3ee" />
        <path d="M40 60 q10 -5 20 0 q10 5 20 0 M120 84 q10 -5 20 0 q10 5 20 0" fill="none" stroke="#ecfeff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
        {[
          [70, 74, "#f97316", 0],
          [128, 62, "#ca8a04", 0.6],
          [98, 88, "#fafaf9", 1.2],
        ].map(([x, y, c, d]) => (
          <g key={String(x)} className={loading ? "fm-bob" : ""} style={{ animationDelay: `${d}s` }}>
            <path d={`M${Number(x) - 14} ${y} l-10 -7 q3 7 0 14z`} fill={String(c)} stroke="#3f2e21" strokeWidth="1.6" strokeLinejoin="round" />
            <ellipse cx={Number(x)} cy={Number(y)} rx="15" ry="8" fill={String(c)} stroke="#3f2e21" strokeWidth="1.8" />
            <circle cx={Number(x) + 8} cy={Number(y) - 2} r="1.8" fill="#3f2e21" />
          </g>
        ))}
        <circle cx="166" cy="22" r="12" fill="#fde047" stroke="#f59e0b" strokeWidth="3" />
      </svg>
      <div>
        <h1 className="inline-block rounded-2xl border-b-[5px] border-cyan-800 bg-gradient-to-b from-sky-500 to-cyan-600 px-5 py-2 text-3xl font-black tracking-tight text-white shadow-lg ring-2 ring-cyan-100 [text-shadow:0_2px_0_#164e63] sm:text-4xl">
          Ao Cá Nhà Mình
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm font-semibold text-cyan-950/80">Thả cá giống, cho ăn bằng lúa ngô ngoài vườn, vớt cá gửi vào bếp của quán và ghé ao bạn bè.</p>
      </div>
      {children ?? (loading ? <p className="text-sm font-semibold text-cyan-800">Đang ra ao…</p> : null)}
      <Link href="/" className="text-xs font-semibold text-stone-600 underline-offset-4 hover:underline">
        Về trang chủ
      </Link>
    </div>
  );
}
