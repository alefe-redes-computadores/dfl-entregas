'use client';
import { Bike,ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { pickupRouteProjection } from '@/lib/operation/stock-freight';
import { money } from '@/lib/stock-supply';
type Pickup=NonNullable<ReturnType<typeof pickupRouteProjection>>;
export function StockPickupRoutes({rows}:{rows:Pickup[]}){
 const router=useRouter();
 if(!rows.length)return null;
 return <section aria-label="Rotas de coleta" className="space-y-2"><h2 className="text-xs font-black uppercase tracking-wider text-sky-300">Coletas · Rota 0</h2>{rows.map(row=><button key={row.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/abastecimentos/detalhes?id=${encodeURIComponent(row.supplyId)}`,true))} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-sky-500/20 bg-zinc-900/65 p-3 text-left"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><Bike size={19}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-black text-zinc-100">{row.supplier}</span><span className="block truncate text-[11px] text-zinc-400">{row.motoboyName} · {money(row.amount)}</span><span className="block text-[10px] text-sky-300">{row.received?(row.posted?'Recebida · taxa registrada':'Recebida · conferir taxa'):'Aguardando coleta'}</span></span><ChevronRight size={17} className="shrink-0 text-zinc-500"/></button>)}<p className="text-[10px] text-zinc-500">Coletas não compõem pedidos, faturamento ou diária de entregas.</p></section>;
}
