"use client";

import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { T } from "@/components/T";

export function SubmitButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn-primary ${className}`}>
      {pending ? <T vi="Đang xử lý…" en="Working…" /> : children}
    </button>
  );
}

type FieldProps = {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
};

export function Field({ label, name, errors, hint, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const inputId = rest.id ?? id;
  const [revealed, setRevealed] = useState(false);
  const password = rest.type === "password";
  if (!password) return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input name={name} className="field-input" aria-invalid={!!errors?.length} {...rest} />
      {hint && !errors?.length && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
      <FieldErrors errors={errors} />
    </label>
  );
  const message = errors?.[0] || hint;
  return (
    <div className="block">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <div className="relative">
        <input
          name={name}
          className="field-input"
          aria-invalid={!!errors?.length}
          aria-describedby={message ? id + "-info" : undefined}
          {...rest}
          id={inputId}
          type={revealed ? "text" : "password"}
          style={{ ...rest.style, paddingRight: "4.5rem" }}
        />
        <button type="button" className="absolute inset-y-0 right-0 min-w-14 px-3 text-sm font-medium text-brand" aria-controls={inputId} onClick={() => setRevealed(!revealed)}>
            <T vi={revealed ? "Ẩn" : "Hiện"} en={revealed ? "Hide" : "Show"} />
            <span className="sr-only"> {label}</span>
        </button>
      </div>
      {message && <span id={id + "-info"} className={errors?.length ? "mt-1 block text-sm text-red-700" : "mt-1 block text-xs text-stone-600"}>{message}</span>}
    </div>
  );
}

export function TextArea({
  label,
  name,
  errors,
  hint,
  ...rest
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <textarea name={name} rows={4} className="field-input" aria-invalid={!!errors?.length} {...rest} />
      {hint && !errors?.length && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
      <FieldErrors errors={errors} />
    </label>
  );
}

export function FieldErrors({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return <span className="mt-1 block text-sm text-red-600">{errors[0]}</span>;
}

export function FormMessage({ message, ok }: { message?: string; ok?: boolean }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-3 text-sm ${ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
    >
      {message}
    </p>
  );
}
