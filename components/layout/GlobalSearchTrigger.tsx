'use client';
import {Search} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {GLOBAL_SEARCH_REQUEST,isGlobalSearchSurface} from '@/lib/operation/search-surface';
export function GlobalSearchTrigger(){
 const path=usePathname();
 if(!isGlobalSearchSurface(path)||['/','/loja','/relatorios','/mais'].includes(path.replace(/\/$/,'')||'/'))return null;
 return <button type="button" aria-label="Abrir busca do Ligeiro" title="Busca do Ligeiro · Ctrl+K" onClick={()=>window.dispatchEvent(new Event(GLOBAL_SEARCH_REQUEST))} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-amber-500/25 bg-amber-500/[.06] text-amber-300 active:bg-amber-500/15"><Search size={18}/></button>;
}
