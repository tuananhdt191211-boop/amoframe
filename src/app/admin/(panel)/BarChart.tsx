/**
 * Biểu đồ cột một chuỗi số, vẽ bằng CSS (không thư viện, render trên máy chủ).
 * Một màu (brand), đầu cột bo 4px nằm trên đường gốc, khe 2px giữa các cột, chỉ ghi số trên cột cao nhất,
 * rê chuột vào cột (vùng bấm cả chiều cao) hiện nhãn + giá trị. Kèm bảng ẩn cho trình đọc màn hình.
 */
export type BarPoint = { key: string; label: string; value: number };

export function BarChart({
  series,
  format = (v) => v.toLocaleString("vi-VN"),
  caption,
  height = "h-44",
  labelEvery = 2,
}: {
  series: BarPoint[];
  format?: (v: number) => string;
  caption: string;
  height?: string;
  /** Ghi nhãn trục dưới mỗi n cột */
  labelEvery?: number;
}) {
  const max = Math.max(1, ...series.map((s) => s.value));
  const peak = series.reduce((a, b) => (b.value > a.value ? b : a), series[0]);
  return (
    <figure>
      <div className={`relative mt-6 ${height}`} aria-hidden>
        <div className="absolute inset-x-0 bottom-0 border-t border-stone-300" />
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-stone-200" />
        <span className="absolute -top-2 right-0 bg-white pl-1 text-[10px] text-stone-400">{format(max)}</span>
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {series.map((s) => {
            const pct = (s.value / max) * 100;
            return (
              <div key={s.key} className="group relative flex h-full flex-1 items-end justify-center">
                <div className="w-full max-w-8 rounded-t-[4px] bg-brand transition group-hover:bg-brand-dark" style={{ height: s.value ? `max(${pct}%, 2px)` : 0 }} />
                {s === peak && s.value > 0 && (
                  <span className="absolute whitespace-nowrap text-[11px] font-semibold text-stone-700" style={{ bottom: `calc(${pct}% + 4px)` }}>
                    {format(s.value)}
                  </span>
                )}
                <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md bg-stone-900 px-2 py-1 text-xs text-white group-hover:block">
                  {s.label}: {format(s.value)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-stone-400" aria-hidden>
        {series.map((s, i) => (
          // Điện thoại: chỉ ghi một nửa số nhãn để chữ trục dưới không chồng lên nhau
          <span key={s.key} className={`flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap ${(i / labelEvery) % 2 === 1 ? "max-sm:invisible" : ""}`}>
            {i % labelEvery === 0 ? s.label : ""}
          </span>
        ))}
      </div>
      {/* Bảng cho trình đọc màn hình: bọc trong div sr-only vì bảng không co về 1px, làm trang trượt ngang trên điện thoại */}
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <tbody>
            {series.map((s) => (
              <tr key={s.key}>
                <th>{s.label}</th>
                <td>{format(s.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
