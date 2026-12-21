import type { ReactNode } from 'react';

/** Estado vazio ONE: explica o motivo e oferece o próximo passo, com o mesmo acabamento da tela. */
export function PremiumEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-6 text-center">
      {icon && <div className="grid h-10 w-10 place-items-center rounded-2xl bg-zinc-900 text-zinc-400">{icon}</div>}
      <p className="text-sm font-semibold text-zinc-200">{title}</p>
      {description && <p className="max-w-xs text-xs leading-relaxed text-zinc-500">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
