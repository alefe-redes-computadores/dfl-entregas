'use client';

import type { ReactNode } from 'react';

/** ONE: seletor compacto único para alternar recortes e seções. Só apresentação. */
export function Segmented<T extends string>({ items, value, onChange, label, as: Tag = 'div', className = '', children }: {
  items: ReadonlyArray<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  as?: 'div' | 'nav';
  className?: string;
  /** Ação vizinha que pertence à barra, mas não é um recorte. */
  children?: ReactNode;
}) {
  return (
    <Tag {...(Tag === 'div' ? { role: 'group' } : {})} aria-label={label} className={`flex gap-1 rounded-2xl bg-white/[.04] p-1 ${className}`}>
      {items.map((item) => (
        <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}
          className={`min-h-11 min-w-0 flex-1 rounded-xl px-1 text-xs font-bold leading-tight ${value === item.value ? 'bg-white/10 text-zinc-50' : 'text-zinc-400'}`}>
          {item.label}{item.count ? <span className="ml-1 tabular-nums text-amber-300">{item.count}</span> : null}
        </button>
      ))}
      {children}
    </Tag>
  );
}
