/** Ảnh đại diện tròn của tài khoản; chưa có ảnh thì hiện chữ cái đầu trên nền mực */
export function UserAvatar({ url, name, size = 32, className = "" }: { url: string | null; name: string; size?: number; className?: string }) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={style} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  return (
    <span style={style} className={`flex shrink-0 items-center justify-center rounded-full bg-stone-900 font-medium text-[#f1dcc9] ${className}`}>
      {initial}
    </span>
  );
}
