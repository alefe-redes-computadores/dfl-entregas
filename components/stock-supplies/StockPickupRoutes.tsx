'use client';
import {CalendarDays,CheckCircle2,ChevronRight,ClipboardCheck,FileText,MapPin,Truck,Wallet} from 'lucide-react';
import {useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {pickupRouteProjection} from '@/lib/operation/stock-freight';
import {money} from '@/lib/stock-supply';
import {collectionUsesFixedQuota} from '@/lib/motoboy-analytics';
import {useAppStore} from '@/store/useAppStore';
import {StockCollectionShareActions} from '@/components/stock-supplies/StockCollectionShareActions';

type Pickup=NonNullable<ReturnType<typeof pickupRouteProjection>>;
export function StockPickupRoutes({rows,scope='routes'}:{rows:Pickup[];scope?:string}){
 const router=useRouter();
 const uid=useAppStore(s=>s.user?.uid);
 const suppliers=useAppStore(s=>s.stockSuppliers);
 const drivers=useAppStore(s=>s.motoboys);
 const supplierById=useMemo(()=>new Map(suppliers.map(s=>[s.id,s])),[suppliers]);
 const open=rows.filter(row=>!row.received),completed=rows.filter(row=>row.received);
 const viewKey=uid?'dfl:collections:tab:'+uid+':'+scope:null;
 const [selection,setSelection]=useState<{key:string;tab:'pending'|'received'}|null>(null);
 const tab=selection&&selection.key===viewKey?selection.tab:open.length?'pending':'received';
 useEffect(()=>{
  if(!viewKey)return;
  try{const saved=sessionStorage.getItem(viewKey);if(saved==='pending'||saved==='received')setSelection({key:viewKey,tab:saved});}catch{}
 },[viewKey]);
 const choose=(next:'pending'|'received')=>{
  if(!viewKey)return;setSelection({key:viewKey,tab:next});
  try{sessionStorage.setItem(viewKey,next);}catch{}
 };
 const detail=(row:Pickup,receive=false)=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?id='+encodeURIComponent(row.supplyId)+'&collection=1'+(receive?'&receive=1':''),true));
 const edit=(row:Pickup)=>router.push(withCurrentOperationalReturnTo('/abastecimentos/coleta?id='+encodeURIComponent(row.supplyId),true));
 if(!rows.length)return null;
 return <section aria-label="Rotas de coleta" className="space-y-3">
  <div className="flex items-center justify-between gap-2 px-1"><div><p className="text-[9px] font-black uppercase tracking-[.18em] text-sky-400">Abastecimento · Rota 0</p><h2 className="font-heading text-base font-black text-zinc-100">Coletas</h2></div><span className="text-[10px] font-bold text-sky-300">ABASTECIMENTO</span></div>
  <div role="group" aria-label="Estado das coletas" className="grid grid-cols-2 gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-1">
   <button type="button" aria-pressed={tab==='pending'} onClick={()=>choose('pending')} className={'min-h-11 rounded-xl text-xs font-bold '+(tab==='pending'?'bg-zinc-800 text-zinc-100':'text-zinc-400')}>Pendentes · {open.length}</button>
   <button type="button" aria-pressed={tab==='received'} onClick={()=>choose('received')} className={'min-h-11 rounded-xl text-xs font-bold '+(tab==='received'?'bg-zinc-800 text-emerald-300':'text-zinc-400')}>Recebidas · {completed.length}</button>
  </div>
  {(tab==='pending'?open:completed).map(row=>{
   const driver=drivers.find(d=>d.id===row.motoboyId);
   const quota=Boolean(driver&&collectionUsesFixedQuota(driver));
   const address=row.supplierId?supplierById.get(row.supplierId)?.address?.trim():undefined;
   return <article key={row.id} className={'rounded-[22px] border bg-zinc-900/55 p-3.5 space-y-3 '+(row.received?'border-zinc-800':'border-sky-500/20')}>
    <button type="button" aria-label={'Abrir coleta '+row.supplier} onClick={()=>detail(row)} className="flex min-h-14 w-full items-center gap-3 text-left">
     <span className={'grid h-12 w-12 shrink-0 place-items-center rounded-2xl '+(row.received?'bg-emerald-500/10 text-emerald-300':'bg-sky-500/10 text-sky-300')}>{row.received?<CheckCircle2 size={23}/>:<Truck size={23}/>}</span>
     <span className="min-w-0 flex-1"><span className="block text-[10px] font-bold text-sky-300">COLETA · ROTA 0</span><span className="mt-1 block break-words font-heading text-base font-black text-zinc-100">{row.supplier}</span><span className="mt-1 block text-xs text-zinc-400">{row.motoboyName}</span></span>
     <span className={'text-[10px] font-bold '+(row.received?'text-emerald-300':'text-amber-300')}>{row.received?'Recebida':'Pendente'}</span>
    </button>
    <div className="space-y-1.5 border-t border-zinc-800 pt-3"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-black text-emerald-300"><Wallet size={17}/>{quota?'1 serviço na regra atual':money(row.amount)}</span><span className="flex items-center gap-1 text-[11px] text-zinc-400"><CalendarDays size={13}/>{row.date.split('-').reverse().join('/')}</span></div><p className="text-[11px] text-zinc-400">{quota?(row.posted?'Regra atual de conferência · consulte o recibo original se já fechado':'Conta na franquia após recebimento; excedente pela regra do motoboy'):(row.posted?'Taxa registrada no acerto · pagamento não confirmado':'Taxa de coleta · lançamento após recebimento')}</p>{row.received&&<p className="text-[11px] text-zinc-400">{row.reversed?'Integração estornada':row.integrated?'Estoque integrado':row.feeOnly?'Sem produtos · nenhuma entrada de estoque':row.hasItems?'Integração de estoque não confirmada':'Itens pendentes de conferência'}</p>}</div>
    {address&&<p className="flex items-start gap-1.5 text-[11px] text-zinc-400"><MapPin size={14} className="mt-0.5 shrink-0 text-sky-300"/><span className="break-words">{address}</span></p>}
    <button type="button" onClick={()=>detail(row)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-700 px-3 text-left text-xs font-bold text-zinc-100"><FileText size={17} className="text-sky-300"/><span className="flex-1">Ver detalhes da coleta</span><ChevronRight size={17}/></button>
    <StockCollectionShareActions row={row} onEdit={()=>edit(row)}/>
    {!address&&row.supplierId&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores?id='+encodeURIComponent(row.supplierId!),true))} className="min-h-11 w-full rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200">Completar endereço do fornecedor</button>}
    {!row.received&&<button type="button" onClick={()=>detail(row,true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950"><ClipboardCheck size={19}/>Conferir recebimento</button>}
    {row.received&&row.hasItems&&!row.integrated&&!row.reversed&&row.status==='recebido'&&<button type="button" onClick={()=>detail(row,true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-black text-emerald-300"><ClipboardCheck size={18}/>Conferir estoque</button>}
   </article>;
  })}
  {!(tab==='pending'?open:completed).length&&<p className="rounded-xl border border-zinc-800 p-3 text-center text-xs text-zinc-400">{tab==='pending'?'Nenhuma coleta pendente neste recorte.':'Nenhuma coleta recebida neste recorte.'}</p>}
  <p className="px-1 text-[10px] leading-relaxed text-zinc-500">Coletas confirmadas entram na franquia dos fixos com diária contratada ou na taxa separada dos demais. Não compõem pedidos nem faturamento.</p>
 </section>;
}
