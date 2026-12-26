import type { ReactNode } from 'react';

/** Cabeçalho de seção ONE: título, contagem opcional e ação contextual, com ritmo vertical fixo. */
export function PremiumSectionHeader({
  title,
  count,
  description,
  action,
}: {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-zinc-100">
          {title}
          {count !== undefined && <span className="ml-2 text-xs font-medium text-zinc-500">{count}</span>}
        </h2>
        {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
