'use client';
import { Search } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { GLOBAL_SEARCH_REQUEST, isGlobalSearchSurface } from '@/lib/operation/search-surface';

/** Listas sem a lupa no cabeçalho: quem digita na busca da tela pode ampliar para a Busca 360. */
export function SearchEverywhere({ query }: { query: string }) {
  const path = usePathname();
  const uid = useAppStore(state => state.user?.uid);
  if (!query.trim() || !isSuperadminUid(uid) || !isGlobalSearchSurface(path)) return null;
  return <button type="button" onClick={() => window.dispatchEvent(new Event(GLOBAL_SEARCH_REQUEST))} className="flex min-h-11 items-center gap-1.5 self-start px-1 text-xs font-bold text-amber-300"><Search size={14} />Buscar em todo o app</button>;
}
