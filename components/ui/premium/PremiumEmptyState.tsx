import type { ReactNode } from 'react';

/** Estado vazio ONE: explica o motivo e oferece o próximo passo, com o mesmo acabamento da tela.
 * `compact` serve a listas e filtros (uma frase, sem ícone obrigatório). */
export function PremiumEmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  role,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  role?: 'status';
}) {
  return (
    <div role={role} className={`flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 text-center ${compact ? 'py-4' : 'py-6'}`}>
      {icon && <div className="grid h-10 w-10 place-items-center rounded-2xl bg-zinc-900 text-zinc-400">{icon}</div>}
      <p className={compact ? 'text-xs font-semibold leading-relaxed text-zinc-300' : 'text-sm font-semibold text-zinc-200'}>{title}</p>
      {description && <p className="max-w-xs text-xs leading-relaxed text-zinc-500">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
