'use client';
import {useEffect,useMemo,useState} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {AlertTriangle,ChevronRight} from 'lucide-react';
import {LigeiroMark} from '@/components/assistant/LigeiroNote';
import {useAppStore} from '@/store/useAppStore';
import {isSuperadminUid} from '@/lib/access/roles';
import {isSyntheticOperationalRoute} from '@/lib/operational-time';
import {inspectLoadedRelations,type RelationKind} from '@/lib/operation/relational-coverage';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {readAccordionFlag,writeAccordionFlag,readVisualLimit,writeVisualLimit} from '@/lib/operation/visual-session';
const labels:Record<RelationKind,string>={customer:'Pedido → cliente',route:'Pedido → rota',courier:'Rota → motoboy',assembly:'Rota → equipe',beverage:'Pedido → bebida do catálogo',supplier:'Compra → fornecedor',freight:'Coleta → motoboy',expense:'Despesa → motoboy',stockProduct:'Movimento → produto',stockSupply:'Movimento → compra',adjustmentCourier:'Acerto → motoboy',adjustmentSupply:'Ajuste → compra',adjustmentDelivery:'Ajuste → pedido',purchaseBuyer:'Compra → comprador',purchaseProduct:'Compra → produto',movementTeam:'Movimento → equipe',movementDelivery:'Movimento → pedido',freightExpense:'Coleta → despesa',freightAdjustment:'Coleta → ajuste de acerto'};
export function RelationalEvidence(){
 const router=useRouter(),uid=useAppStore(s=>s.user?.uid),hydrated=useAppStore(s=>s.hasHydrated);
 const deliveries=useAppStore(s=>s.deliveries),routes=useAppStore(s=>s.routes),customers=useAppStore(s=>s.customers),motoboys=useAppStore(s=>s.motoboys),teamMembers=useAppStore(s=>s.teamMembers),stockSupplies=useAppStore(s=>s.stockSupplies),stockSuppliers=useAppStore(s=>s.stockSuppliers),stockProducts=useAppStore(s=>s.stockProducts),operationalExpenses=useAppStore(s=>s.operationalExpenses),stockMovements=useAppStore(s=>s.stockMovements),motoboyAdjustments=useAppStore(s=>s.motoboyAdjustments);
 const pathname=usePathname();
 const scope=uid&&isSuperadminUid(uid)?'vi-relations:'+uid+':'+(pathname.startsWith('/mais/inteligencia')?'intelligence':'diagnostic'):null;
 const [opened,setOpened]=useState(false),[limit,setLimit]=useState(12);
 useEffect(()=>{setOpened(scope?(readAccordionFlag(scope)??false):false);setLimit(scope?readVisualLimit(scope+':limit',12):12);},[scope]);
 const toggle=()=>{const next=!opened;setOpened(next);if(scope)writeAccordionFlag(scope,next);};
 const more=()=>{const next=limit+12;setLimit(next);if(scope)writeVisualLimit(scope+':limit',next);};
 const data=useMemo(()=>opened&&hydrated&&isSuperadminUid(uid)?inspectLoadedRelations({deliveries:deliveries.map(d=>d.route_id&&isSyntheticOperationalRoute(d.route_id)?{...d,route_id:''}:d),routes,customers,motoboys,teamMembers,stockSupplies,stockSuppliers,stockProducts,operationalExpenses,stockMovements,motoboyAdjustments}):null,[opened,hydrated,uid,deliveries,routes,customers,motoboys,teamMembers,stockSupplies,stockSuppliers,stockProducts,operationalExpenses,stockMovements,motoboyAdjustments]);
 if(!isSuperadminUid(uid))return null;
 return <section aria-label="Integridade relacional" className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3.5">
   <div className="flex items-center gap-3"><LigeiroMark domain="clientes"/><div className="min-w-0 flex-1"><p className="text-[13px] font-semibold text-violet-300">Ligeiro</p><h2 className="text-xs text-zinc-400">Integridade dos vínculos</h2></div></div>
   <p data-ligeiro-diagnosis className="mt-3 text-sm font-bold leading-snug text-zinc-50">{!opened||!data?'Posso conferir se pedidos, rotas e compras apontam para cadastros que existem.':data.findings.length?`${data.findings.length} ${data.findings.length===1?'ligação aponta':'ligações apontam'} para um cadastro que não encontrei aqui.`:data.checked?'Não encontrei ligação quebrada no que conferi.':'Ainda não há ligações para conferir.'}</p>
   <p className="mt-1 text-xs leading-relaxed text-zinc-400">{opened&&data&&data.findings.length?'Abra cada uma e confirme antes de corrigir. Nada é alterado sozinho.':'Vejo só o que está carregado neste aparelho, sem consultar a nuvem nem alterar nada.'}</p>
   <button type="button" aria-expanded={opened} disabled={!hydrated} onClick={toggle} className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-violet-500/25 px-3 text-left text-xs font-bold text-violet-200 disabled:opacity-50">{opened?'Recolher evidências':'Inspecionar vínculos carregados'}<ChevronRight size={15} className={opened?'rotate-90':''}/></button>
   {opened&&data&&<div className="mt-3 space-y-2"><div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-zinc-950/70 p-3"><b className="block text-xl tabular-nums text-zinc-100">{data.checked}</b><span className="text-xs text-zinc-400">Vínculos examinados</span></div><div className="rounded-xl bg-zinc-950/70 p-3"><b className="block text-xl tabular-nums text-amber-200">{data.findings.length}</b><span className="text-xs text-zinc-400">Para conferir</span></div></div><p className="text-[11px] leading-relaxed text-zinc-400">Fonte: snapshot local da sessão atual. Ausência local não comprova exclusão no servidor. Não mede vínculos sem identificador, nem certifica todos os dados.</p>
   {data.findings.slice(0,limit).map((row,i)=><button key={JSON.stringify([row.kind,row.sourceId,row.targetId])} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(row.href,true))} className="flex min-h-14 w-full items-center gap-2 rounded-xl border border-zinc-800 p-2.5 text-left"><AlertTriangle size={16} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1"><b className="block text-xs text-zinc-100">{labels[row.kind]}</b><small className="block text-[11px] text-zinc-400">{row.reason==='merged'?'Vínculo aponta para cadastro incorporado':row.reason==='ambiguous'?'Identificador repetido na amostra':'Destino não encontrado na amostra'} · ocorrência {i+1}</small></span><ChevronRight size={15} className="shrink-0 text-zinc-400"/></button>)}
   {!data.findings.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300">{data.checked?'Nenhuma divergência encontrada nos vínculos examinados.':'Não há vínculos explícitos na amostra.'}</p>}
   {data.findings.length>limit&&<button type="button" onClick={more} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold text-zinc-200">Mostrar mais · {data.findings.length-limit} restantes</button>}</div>}
 </section>;
}
