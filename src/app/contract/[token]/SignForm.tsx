"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { signContract } from "@/app/actions/contracts";
import type { FormState } from "@/lib/validation";
import { useTr } from "@/components/useSiteLang";

/** Khung ký tên: vẽ bằng ngón tay / chuột, xuất PNG nét mực trên nền trong */
function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tr = useTr();
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const fit = () => {
      const r = c.getBoundingClientRect();
      // Ảnh xuất ra rộng tối đa 900px: đủ nét khi in, nhỏ khi gửi lên
      const scale = Math.min(2, 900 / Math.max(1, r.width));
      c.width = Math.round(r.width * scale);
      c.height = Math.round(r.height * scale);
      const ctx = c.getContext("2d")!;
      ctx.scale(scale, scale);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 2.4;
      setEmpty(true);
      onChange("");
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(c);
    return () => ro.disconnect();
  }, [onChange]);

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    onChange(ref.current!.toDataURL("image/png"));
  };

  return (
    <div>
      <div className="relative">
        <canvas
          ref={ref}
          className="h-44 w-full touch-none rounded-2xl bg-white ring-1 ring-stone-300"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            last.current = pos(e);
            const ctx = ref.current!.getContext("2d")!;
            ctx.beginPath();
            ctx.arc(last.current.x, last.current.y, 1.1, 0, Math.PI * 2);
            ctx.fillStyle = "#1c1917";
            ctx.fill();
            setEmpty(false);
          }}
          onPointerMove={(e) => {
            if (!drawing.current || !last.current) return;
            const p = pos(e);
            const ctx = ref.current!.getContext("2d")!;
            ctx.beginPath();
            ctx.moveTo(last.current.x, last.current.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            last.current = p;
          }}
          onPointerUp={end}
          onPointerCancel={end}
          aria-label={tr("Khung ký tên", "Signature pad")}
        />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-content-center text-sm text-stone-400">{tr("Ký tên bằng ngón tay vào đây", "Sign here with your finger")}</span>}
        <span className="pointer-events-none absolute inset-x-6 bottom-10 border-b border-dashed border-stone-300" />
      </div>
      <button
        type="button"
        onClick={() => {
          const c = ref.current!;
          c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
          setEmpty(true);
          onChange("");
        }}
        className="mt-2 text-xs font-semibold text-stone-500 hover:text-stone-900"
      >
        ↺ {tr("Ký lại", "Clear")}
      </button>
    </div>
  );
}

export function SignForm({ token, clientName }: { token: string; clientName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signContract.bind(null, token), {});
  const [sig, setSig] = useState("");
  const tr = useTr();
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="signature" value={sig} />
      <label className="block">
        <span className="field-label">{tr("Họ tên của bạn", "Your full name")}</span>
        <input name="signedName" defaultValue={(state.values as Record<string, string> | undefined)?.signedName ?? clientName} required maxLength={100} autoComplete="name" className="field-input" />
        {e.signedName && <span className="mt-1 block text-xs text-red-600">{e.signedName[0]}</span>}
      </label>
      <div>
        <span className="field-label">{tr("Chữ ký", "Signature")}</span>
        <SignaturePad onChange={setSig} />
        {e.signature && <span className="mt-1 block text-xs text-red-600">{e.signature[0]}</span>}
      </div>
      <label className="flex items-start gap-3 text-sm text-stone-700">
        <input type="checkbox" name="agree" required className="mt-1 h-4 w-4 accent-rose-500" />
        <span>{tr("Tôi đã đọc và đồng ý với toàn bộ nội dung hợp đồng ở trên.", "I have read and agree to the whole contract above.")}</span>
      </label>
      {e.agree && <p className="text-xs text-red-600">{e.agree[0]}</p>}
      {state.message && !state.ok && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.message}</p>}
      <button disabled={pending || !sig} className="btn-primary w-full !py-3">
        {pending ? tr("Đang ký…", "Signing…") : tr("Ký hợp đồng", "Sign contract")}
      </button>
      <p className="text-center text-[11px] text-stone-500">
        {tr("Thời điểm ký và chữ ký của bạn được lưu kèm hợp đồng để hai bên đối chiếu.", "The signing time and your signature are stored with the contract for both parties.")}
      </p>
    </form>
  );
}
