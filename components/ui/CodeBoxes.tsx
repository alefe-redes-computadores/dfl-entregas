'use client';
import type { InputHTMLAttributes } from 'react';

/** DS20: casas do código. O campo real fica por cima, invisível, e guarda o texto (zero à esquerda incluído). */
export function CodeBoxes({ value, length = 4, ...input }: InputHTMLAttributes<HTMLInputElement> & { value: string; length?: number }) {
  return (
    <span className={`group relative block ${input.disabled ? 'opacity-40' : ''}`}>
      <span aria-hidden="true" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
        {Array.from({ length }, (_, index) => (
          <span key={index} data-code-box className={`flex h-12 items-center justify-center rounded-xl border bg-zinc-950 font-mono text-xl font-black text-zinc-50 ${index === Math.min(value.length, length - 1) ? 'border-zinc-700 group-focus-within:border-red-400' : 'border-zinc-800'}`}>{value[index] ?? ''}</span>
        ))}
      </span>
      <input {...input} type="text" inputMode="none" maxLength={length} value={value} className="absolute inset-0 h-full w-full opacity-0" />
    </span>
  );
}
