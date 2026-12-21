'use client';
import {CalendarDays,CheckCircle2,ChevronRight,ClipboardCheck,FileText,MapPin,Truck,Wallet,Plus} from 'lucide-react';
import {useMemo} from 'react';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {readAccordionFlag,writeAccordionFlag} from '@/lib/operation/visual-session';
import {useRouter} from 'next/navigation';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {pickupRouteProjection} from '@/lib/operation/stock-freight';
import {collectionCompensationContext} from '@/lib/operation/recorded-settlement';
import {useAppStore} from '@/store/useAppStore';
import {StockCollectionShareActions} from '@/components/stock-supplies/StockCollectionShareActions';

type Pickup=NonNullable<ReturnType<typeof pickupRouteProjection>>;
export function StockPickupRoutes({rows,scope='routes',section='all',canCreate=false,driverId}:{rows:Pickup[];scope?:string;section?:'all'|'active'|'history';canCreate?:boolean;driverId?:string|null}){
 const router=useRouter();
 const uid=useAppStore(s=>s.user?.uid);
 const suppliers=useAppStore(s=>s.stockSuppliers);
 const drivers=useAppStore(s=>s.motoboys);
 const supplies=useAppStore(s=>s.stockSupplies);
 const expenses=useAppStore(s=>s.operationalExpenses);
 const supplyById=useMemo(()=>new Map(supplies.map(s=>[s.id,s])),[supplies]);
 const supplierById=useMemo(()=>new Map(suppliers.map(s=>[s.id,s])),[suppliers]);
 const open=rows.filter(row=>!row.received),completed=rows.filter(row=>row.received);
 const detail=(row:Pickup,receive=false)=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?id='+encodeURIComponent(row.supplyId)+'&collection=1'+(receive?'&receive=1':''),true));
 const edit=(row:Pickup)=>router.push(withCurrentOperationalReturnTo('/abastecimentos/coleta?id='+encodeURIComponent(row.supplyId),true));
 const create=()=>{temporalTouch();router.push(withCurrentOperationalReturnTo('/abastecimentos/novo?collection=1'+(driverId?'&motoboy='+encodeURIComponent(driverId):''),true));};
 const visible=section==='active'?open:section==='history'?completed:[...open,...completed];
 if(!visible.length&&!canCreate)return null;
 return <section aria-label={section==='history'?'Coletas recebidas':'Rotas de coleta'} className="space-y-2">
  <div className="flex items-center justify-between gap-2 px-1">
   <div><p className="text-[9px] font-black uppercase tracking-[.18em] text-sky-400">{section==='history'?'Histórico do período':'Abastecimento · Rota 0'}</p><h2 className="font-heading text-base font-black text-zinc-100">{section==='history'?'Coletas recebidas':'Coletas'}</h2></div>
   {section==='history'?<span className="text-[10px] text-zinc-400">{completed.length} concluída{completed.length===1?'':'s'}</span>:canCreate?<button type="button" onClick={create} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-500/20 bg-sky-500/10 px-3 text-xs font-bold text-sky-300"><Plus size={16}/> Adicionar</button>:null}
  </div>
  {visible.map(row=>{
   const driver=drivers.find(d=>d.id===row.motoboyId);
   const supply=supplyById.get(row.supplyId);
   const compensation=supply?collectionCompensationContext(supply,driver,expenses):null;
   const address=row.supplierId?supplierById.get(row.supplierId)?.address?.trim():undefined;
   return <article key={row.id} className={'rounded-[18px] border p-3 space-y-2 '+(row.received?'border-zinc-800/60 bg-zinc-900/25':'border-sky-500/25 bg-sky-500/[.045]')}>
    <button type="button" aria-label={'Abrir coleta '+row.supplier} onClick={()=>detail(row)} className="flex min-h-14 w-full items-center gap-3 text-left">
     <span className={'grid h-12 w-12 shrink-0 place-items-center rounded-2xl '+(row.received?'bg-emerald-500/10 text-emerald-300':'bg-sky-500/10 text-sky-300')}>{row.received?<CheckCircle2 size={23}/>:<Truck size={23}/>}</span>
     <span className="min-w-0 flex-1"><span className={'block break-words font-heading text-sm font-black '+(row.received?'text-zinc-300':'text-zinc-100')}>{row.supplier}</span><span className="mt-1 block text-xs text-zinc-400">{row.motoboyName} · {row.date.split('-').reverse().join('/')}</span>{!row.received&&<span className="mt-1 block break-words text-[11px] text-amber-200">{row.paymentState==='paid'?'Fornecedor já pago':row.paymentState==='pay_on_pickup'&&row.paymentAmount>0?'Pagar no fornecedor · '+row.paymentAmount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Pagamento a conferir'}</span>}</span>
     <span className={'text-[10px] font-bold '+(row.received?'text-zinc-400':'text-sky-300')}>{row.received?'Recebida':(supply?.status==='solicitado'?'Em andamento':'Aguardando')}</span><ChevronRight size={16} className="shrink-0 text-zinc-500"/>
    </button>
    <details open={readAccordionFlag(`collections:${uid}:${scope}:${row.id}`)??false} onToggle={e=>writeAccordionFlag(`collections:${uid}:${scope}:${row.id}`,e.currentTarget.open)} className="group"><summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-2 text-[11px] font-bold text-zinc-400">Ações da coleta <ChevronRight size={15} className="group-open:rotate-90"/></summary><div className="space-y-2 border-t border-zinc-800 pt-2"><div className="space-y-1.5"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-black text-emerald-300"><Wallet size={17}/>{compensation?.value||'Conferir registro'}</span><span className="flex items-center gap-1 text-[11px] text-zinc-400"><CalendarDays size={13}/>{row.date.split('-').reverse().join('/')}</span></div><p className="text-[11px] text-zinc-400">{compensation?.detail||'Dados da coleta não carregados.'}</p>{row.received&&<p className="text-[11px] text-zinc-400">{row.reversed?'Integração estornada':row.integrated?'Estoque integrado':row.feeOnly?'Sem produtos · nenhuma entrada de estoque':row.hasItems?'Integração de estoque não confirmada':'Itens pendentes de conferência'}</p>}</div>
    {address&&<p className="flex items-start gap-1.5 text-[11px] text-zinc-400"><MapPin size={14} className="mt-0.5 shrink-0 text-sky-300"/><span className="break-words">{address}</span></p>}
    <button type="button" onClick={()=>detail(row)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-700 px-3 text-left text-xs font-bold text-zinc-100"><FileText size={17} className="text-sky-300"/><span className="flex-1">Ver detalhes da coleta</span><ChevronRight size={17}/></button>
    <StockCollectionShareActions row={row} onEdit={()=>edit(row)}/>
    {!address&&row.supplierId&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores?id='+encodeURIComponent(row.supplierId!),true))} className="min-h-11 w-full rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200">Completar endereço do fornecedor</button>}
    </div></details>
    {!row.received&&<button type="button" onClick={()=>detail(row,true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950"><ClipboardCheck size={19}/>Conferir recebimento</button>}
    {row.received&&row.hasItems&&!row.integrated&&!row.reversed&&row.status==='recebido'&&<button type="button" onClick={()=>detail(row,true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-black text-emerald-300"><ClipboardCheck size={18}/>Conferir estoque</button>}
   </article>;
  })}

 </section>;
}
