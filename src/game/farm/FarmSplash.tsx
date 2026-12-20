import Link from "next/link";

/** Màn mở đầu của nông trại (khi đang tải và khi chưa đăng nhập), vẽ bằng SVG */
export function FarmSplash({ loading = true, children }: { loading?: boolean; children?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[radial-gradient(circle_at_50%_35%,#f7fee7,#d9f99d_55%,#86efac)] px-6 text-center">
      <svg viewBox="0 0 200 140" className="w-56 max-w-[70vw] drop-shadow-md" aria-hidden>
        <ellipse cx="100" cy="128" rx="90" ry="10" fill="#65a30d" opacity=".35" />
        <path d="M20 116 Q 100 86 180 116 L180 128 L20 128Z" fill="#8b5a2b" stroke="#3f2e21" strokeWidth="2" />
        {[40, 70, 100, 130, 160].map((x, i) => (
          <g key={x} className={loading ? "fm-sway" : ""} style={{ animationDelay: `${i * 0.15}s`, transformOrigin: `${x}px 110px` }}>
            <path d={`M${x} 112 L${x} 92`} stroke="#3f2e21" strokeWidth="4" strokeLinecap="round" />
            <path d={`M${x} 112 L${x} 92`} stroke="#65a30d" strokeWidth="2.2" strokeLinecap="round" />
            <ellipse cx={x - 7} cy="96" rx="7" ry="3.5" fill="#84cc16" stroke="#3f2e21" strokeWidth="1.4" transform={`rotate(-30 ${x - 7} 96)`} />
            <ellipse cx={x + 7} cy="94" rx="7" ry="3.5" fill="#a3e635" stroke="#3f2e21" strokeWidth="1.4" transform={`rotate(30 ${x + 7} 94)`} />
            <circle cx={x} cy="88" r="5" fill={["#ef4444", "#facc15", "#fb7185", "#f97316", "#a3e635"][i]} stroke="#3f2e21" strokeWidth="1.4" />
          </g>
        ))}
        <circle cx="160" cy="30" r="14" fill="#fde047" stroke="#f59e0b" strokeWidth="3" />
      </svg>
      <div>
        <h1 className="inline-block rounded-2xl border-b-[5px] border-emerald-800 bg-gradient-to-b from-emerald-500 to-green-600 px-5 py-2 text-3xl font-black tracking-tight text-white shadow-lg ring-2 ring-lime-200 [text-shadow:0_2px_0_#14532d] sm:text-4xl">
          Nông Trại Nhà Mình
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm font-semibold text-emerald-950/80">Gieo hạt, chăm cây, nuôi gà vịt, mang nông sản về bếp của quán và ghé vườn bạn bè.</p>
      </div>
      {children ?? (loading ? <p className="text-sm font-semibold text-emerald-800">Đang ra đồng…</p> : null)}
      <Link href="/" className="text-xs font-semibold text-stone-600 underline-offset-4 hover:underline">
        Về trang chủ
      </Link>
    </div>
  );
}
