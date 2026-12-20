/** Khóa cuộn trang nền khi hộp thoại mở; giữ chỗ thanh cuộn để trang không giật sang ngang */
export function lockScroll() {
  const html = document.documentElement;
  const body = document.body;
  const gap = window.innerWidth - html.clientWidth;
  const prev = { html: html.style.overflow, body: body.style.overflow, pad: body.style.paddingRight };
  html.style.overflow = "hidden";
  body.style.overflow = "hidden";
  if (gap > 0) body.style.paddingRight = `${gap}px`;
  return () => {
    html.style.overflow = prev.html;
    body.style.overflow = prev.body;
    body.style.paddingRight = prev.pad;
  };
}
