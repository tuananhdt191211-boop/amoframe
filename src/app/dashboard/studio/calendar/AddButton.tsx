"use client";

/** Mở ô "Thêm lịch" (dù đang thu gọn) rồi cuộn tới đó */
export function AddButton({ className, label, children }: { className: string; label?: string; children: React.ReactNode }) {
  return (
    <a
      href="#them-lich"
      aria-label={label}
      className={className}
      onClick={(ev) => {
        const box = document.getElementById("them-lich");
        if (!(box instanceof HTMLDetailsElement)) return;
        ev.preventDefault();
        box.open = true;
        box.scrollIntoView({ behavior: "smooth", block: "start" });
        box.querySelector<HTMLInputElement>("input[name=clientName], input[name=title]")?.focus({ preventScroll: true });
      }}
    >
      {children}
    </a>
  );
}
