'use client';
import {useRef,useState} from 'react';
import {ClipboardCopy,Edit3,Send,Truck,MapPin} from 'lucide-react';
import {collectionUsesFixedQuota} from '@/lib/motoboy-analytics';
import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {locationEvidence} from '@/lib/location-evidence';
import {pickupRouteProjection,pickupDispatchMessage,pickupHistoryMessage} from '@/lib/operation/stock-freight';
import {useAppStore} from '@/store/useAppStore';
import {toast} from '@/lib/operational-toast';

type Pickup=NonNullable<ReturnType<typeof pickupRouteProjection>>;
export function StockCollectionShareActions({row,onEdit}:{row:Pickup;onEdit:()=>void}){
 const uid=useAppStore(s=>s.user?.uid);
 const supply=useAppStore(s=>s.stockSupplies.find(v=>v.id===row.supplyId));
 const supplier=useAppStore(s=>s.stockSuppliers.find(v=>v.id===row.supplierId));
 const driver=useAppStore(s=>s.motoboys.find(v=>v.id===row.motoboyId));
 const quota=Boolean(driver&&collectionUsesFixedQuota(driver));
 const storeAddress=useAppStore(s=>s.storeSettings.storeAddress);
 const address=supplier?.address?.trim()||'';
 const mapsUrl=locationEvidence(address,supplier?.maps_link).mapsUrl;
 const [options,setOptions]=useState<{copyOnly:boolean;signature:string}|null>(null);
 const [includeFee,setIncludeFee]=useState(false),[includeItems,setIncludeItems]=useState(false),[includeObservation,setIncludeObservation]=useState(false),[includeReferences,setIncludeReferences]=useState(false);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const signature=JSON.stringify([uid,supply,supplier?.id,supplier?.address,supplier?.maps_link,supplier?.observation,driver?.id,driver?.type,driver?.payment_rule,storeAddress]);
 const canDispatch=Boolean(uid&&supply&&!row.received&&!row.posted&&address&&(driver?.type!=='avulso'||storeAddress?.trim()));
 const canCopy=row.received?Boolean(uid&&supply):canDispatch;
 const stale=options?.signature!==signature;
 const message=row.received?pickupHistoryMessage(row,{address,mapsUrl}):pickupDispatchMessage(row,{
   address,mapsUrl,includeFee:quota?false:includeFee,fixedQuota:quota,driverType:driver?.type,storeAddress,
   items:includeItems?supply?.items.map(({name,quantity,unit})=>({name,quantity,unit})):undefined,
   observation:includeObservation?supply?.observation:undefined,
   reference:includeReferences?supplier?.observation:undefined,
 });
 const choose=(copyOnly:boolean)=>{
  setIncludeFee(driver?.type!=='fixo');setIncludeItems(false);setIncludeObservation(false);setIncludeReferences(false);
  setOptions({copyOnly,signature});
 };
 const share=async()=>{
  if(!options||lock.current||stale||!canCopy||(!options.copyOnly&&!canDispatch))return;
  const current=useAppStore.getState();
  const fresh=current.stockSupplies.find(v=>v.id===row.supplyId);
  const freshSupplier=current.stockSuppliers.find(v=>v.id===row.supplierId);
  const freshDriver=current.motoboys.find(v=>v.id===row.motoboyId);
  if(signature!==JSON.stringify([current.user?.uid,fresh,freshSupplier?.id,freshSupplier?.address,freshSupplier?.maps_link,freshSupplier?.observation,freshDriver?.id,freshDriver?.type,freshDriver?.payment_rule,current.storeSettings.storeAddress])){
   toast.warning('A coleta mudou. Abra a prévia novamente.');setOptions(null);return;
  }
  lock.current=true;setBusy(true);
  try{
   if(!options.copyOnly&&Capacitor.isNativePlatform())await Share.share({title:'Ordem de coleta · '+row.supplier,text:message,dialogTitle:'Compartilhar ordem de coleta'});
   else if(!options.copyOnly&&navigator.share)await navigator.share({title:'Ordem de coleta · '+row.supplier,text:message});
   else{
    if(!navigator.clipboard?.writeText)throw Error('Área de transferência indisponível.');
    await navigator.clipboard.writeText(message);
    toast.success(row.received?'Registro de coleta copiado.':'Ordem de coleta copiada.');
   }
   setOptions(null);
  }catch(error){if(!(error instanceof Error&&error.name==='AbortError'))toast.error('Não foi possível compartilhar a coleta.',{description:'Nenhuma coleta foi alterada.'});}
  finally{lock.current=false;setBusy(false);}
 };
 return <div className="space-y-2">
  <div className="grid grid-cols-2 gap-2">
   <button type="button" disabled={busy||!canCopy} onClick={()=>choose(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-zinc-700 px-2 text-xs font-bold text-zinc-200 disabled:opacity-40"><ClipboardCopy size={19} className="text-sky-300"/>{row.received?'Copiar registro':'Copiar rota'}</button>
   <button type="button" disabled={busy} onClick={onEdit} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-zinc-700 px-2 text-xs font-bold text-zinc-200 disabled:opacity-40"><Edit3 size={19} className="text-zinc-400"/>{row.received?'Corrigir coleta':'Editar coleta'}</button>
  </div>
  {!row.received&&<button type="button" disabled={busy||!canDispatch} onClick={()=>choose(false)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.05] text-xs font-bold text-sky-300 disabled:opacity-40"><Send size={15}/>Enviar ao motoboy</button>}
  {!row.received&&!canDispatch&&<p className="text-[11px] text-amber-200">Confira o endereço do fornecedor{driver?.type==='avulso'?' e da loja':''} antes de compartilhar.</p>}
  {options&&<FilterSheet title="Compartilhar coleta" headerIcon={<ClipboardCopy size={20}/>} closeLabel="Fechar compartilhamento" onClose={()=>{if(!lock.current)setOptions(null);}}>
   <div className="space-y-2 rounded-2xl border border-sky-500/20 bg-sky-500/[.05] p-3"><div className="flex items-center gap-2.5"><Truck size={22} className="shrink-0 text-sky-300"/><div className="min-w-0 flex-1"><p className="text-[10px] font-black text-sky-300">{row.received?'REGISTRO DE COLETA':'ORDEM DE COLETA'} · ROTA 0</p><p className="break-words text-sm font-black text-zinc-100">{row.supplier}</p><p className="text-xs text-zinc-400">{row.motoboyName}</p></div></div>{address&&<p className="flex items-start gap-2 break-words text-xs text-zinc-300"><MapPin size={15} className="shrink-0 text-sky-300"/>{address}</p>}{quota&&!row.received&&<p className="rounded-lg bg-emerald-500/10 p-2 text-[11px] text-emerald-200">1 serviço na diária após recebimento · excedentes pela regra cadastrada, sem taxa adicional automática.</p>}</div>
   {!row.received&&<div className="space-y-2">
    {!quota&&<label className="flex items-center gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-200"><input type="checkbox" checked={includeFee} disabled={busy||driver?.type==='avulso'} onChange={e=>setIncludeFee(e.target.checked)} className="h-5 w-5 accent-sky-500"/>Incluir valor da taxa</label>}
    {!!supply?.items.length&&<label className="flex items-center gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-200"><input type="checkbox" checked={includeItems} disabled={busy} onChange={e=>setIncludeItems(e.target.checked)} className="h-5 w-5 accent-sky-500"/>Incluir itens e quantidades, sem preços</label>}
    {supplier?.observation?.trim()&&<label className="flex items-center gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-200"><input type="checkbox" checked={includeReferences} disabled={busy} onChange={e=>setIncludeReferences(e.target.checked)} className="h-5 w-5 accent-sky-500"/>Incluir referências do fornecedor após conferir o conteúdo</label>}
    {supply?.observation?.trim()&&<label className="flex items-center gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-200"><input type="checkbox" checked={includeObservation} disabled={busy} onChange={e=>setIncludeObservation(e.target.checked)} className="h-5 w-5 accent-sky-500"/>Incluir observação da compra após conferir se é apropriada ao motoboy</label>}
   </div>}
   <section aria-label="Prévia da mensagem" className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3"><p className="text-[10px] font-black uppercase tracking-wide text-zinc-400">Prévia da mensagem</p><p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-200">{message}</p></section>
   {stale&&<p role="alert" className="text-xs text-amber-200">Os dados mudaram. Feche e abra uma nova prévia.</p>}
   <button type="button" disabled={busy||stale||!canCopy||(!options.copyOnly&&!canDispatch)} onClick={()=>void share()} className="min-h-12 w-full rounded-2xl bg-sky-500 font-black text-zinc-950 disabled:opacity-40">{busy?'Preparando…':options.copyOnly?(row.received?'Copiar registro':'Copiar coleta'):'Compartilhar'}</button>
   <button type="button" disabled={busy} onClick={()=>setOptions(null)} className="min-h-10 w-full text-xs text-zinc-400">Cancelar</button>
  </FilterSheet>}
 </div>;
}
