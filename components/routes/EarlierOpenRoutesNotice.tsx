'use client';

import { ChevronRight, History } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { dateKey } from '@/lib/operational-time';
import { currentOpenShift } from '@/lib/operation/shift-context';
import { splitOpenRoutes } from '@/lib/operation/open-routes';
import { useAppStore } from '@/store/useAppStore';

/** Só aparece quando há rota esquecida aberta; leva ao dia da mais antiga. */
export function EarlierOpenRoutesNotice() {
  const router = useRouter();
  const routes = useAppStore(state => state.routes);
  const settings = useAppStore(state => state.storeSettings);
  const today = currentOpenShift(settings, new Date())?.date || dateKey(new Date());
  const { earlier, oldestDateKey } = useMemo(() => splitOpenRoutes(routes, today), [routes, today]);
  if (!oldestDateKey) return null;
  const day = oldestDateKey.split('-').reverse().slice(0, 2).join('/');
  return (
    <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/rotas?date=${oldestDateKey}&filter=abertas`, true))}
      className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-amber-500/10 px-3.5 py-2 text-left">
      <History size={18} className="shrink-0 text-amber-300" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-xs text-zinc-300"><strong className="block text-[13px] font-semibold text-amber-200">{earlier.length === 1 ? '1 rota de outro dia segue aberta' : `${earlier.length} rotas de dias anteriores seguem abertas`}</strong>A mais antiga é de {day}. Toque para conferir.</span>
      <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true" />
    </button>
  );
}
