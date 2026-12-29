'use client';
import {FieldRequirement} from '@/components/ui/FieldRequirement';
import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, History, ShieldCheck, ThumbsUp, ChevronRight } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { customerReviewLabel, customerReviewCategoryLabel } from '@/lib/customer-review';
import { recordCustomerReview } from '@/lib/customer-review-store';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import type { Customer, CustomerReviewState, CustomerReviewCategory, Delivery } from '@/types';

function commercialLabel(d?:Delivery){
 if(!d)return 'Pedido fora do histórico disponível';
 const number=[d.order_id,d.ifood_id,d.external_order_id].find(v=>v&&v!==d.id&&!/^[a-f0-9]{8}(?:-|$)|^[a-f0-9]{20,}$/i.test(String(v)));
 return [number?'Pedido '+number:'Pedido',d.origin==='loja'?'Loja':d.origin,Number.isFinite(Date.parse(d.created_at||d.createdAt||''))?new Date(d.created_at||d.createdAt||'').toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):null,typeof d.value==='number'?d.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):null].filter(Boolean).join(' · ');
}
const options: {value:CustomerReviewState;label:string}[] = [
  {value:'normal',label:'Sem ocorrência ativa'},
  {value:'observacao',label:'Em observação'},
  {value:'revisado',label:'Revisado / resolvido'},
];

export function CustomerReviewPanel({customer,deliveries,initialDeliveryId}:{customer:Customer;deliveries:readonly Delivery[];initialDeliveryId?:string}) {
  const owner = useAppStore(s=>s.user);
  const allowed = isSuperadminUid(owner?.uid);
  const [state,setState] = useState<CustomerReviewState>(customer.operational_review?.state||'normal');
  const [category,setCategory] = useState<CustomerReviewCategory>('informative');
  const [reason,setReason] = useState('');
  const [deliveryId,setDeliveryId] = useState(initialDeliveryId||'');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [sheet,setSheet]=useState<'record'|'history'|null>(null);
  const lock = useRef(false);
  const current = customer.operational_review;
  const latest = useMemo(()=>deliveries.filter((d,i)=>i<12||d.id===deliveryId),[deliveries,deliveryId]);
  const openRecord=(next:CustomerReviewCategory)=>{setCategory(next);if(!reason.trim())setState(current?.state||'normal');setMessage('');setSheet('record');};
  const length=reason.trim().replace(/\s+/g,' ').length;
 const submit = async()=>{
    if (!allowed || busy || lock.current) return;
    if (length < 12) {setMessage('Descreva um fato concreto com pelo menos 12 caracteres.');return;}
    lock.current=true;setBusy(true);setMessage('');
    try {
      await recordCustomerReview({customerId:customer.id,state,category,reason,relatedDeliveryId:deliveryId||undefined});
      setReason('');setDeliveryId(initialDeliveryId||'');setMessage('Registro confirmado.');setSheet(null);
    } catch(e) {setMessage(e instanceof Error?e.message:'Falha ao registrar. Confira a conexão e permissões.');}
    finally{lock.current=false;setBusy(false);}
  };
  if (!allowed) return <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">Somente o proprietário pode registrar ou consultar ocorrências.</section>;
  return <section aria-label="Revisão operacional do cliente" className="space-y-3 rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-3">
    <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-black text-zinc-100"><ShieldCheck size={19} className="shrink-0 text-emerald-300"/>Relacionamento com o cliente</div><span className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${current?.state==='observacao'?'border-amber-500/40 bg-amber-500/10 text-amber-200':'border-zinc-700 text-zinc-300'}`}>{customerReviewLabel(current?.state)}</span></div>
    <p className="text-[11px] leading-relaxed text-zinc-400">Experiências e ocorrências registradas pela gestão.</p>
    {current?.reason&&<p className="rounded-xl bg-zinc-950/60 p-3 text-[11px] leading-relaxed text-zinc-300"><AlertTriangle size={13} className="mr-1 inline text-amber-400"/>Último motivo: {current.reason}</p>}
    <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>openRecord('positive')} className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[.07] px-2 text-xs font-bold text-emerald-200"><ThumbsUp size={16} className="shrink-0"/>Experiência positiva</button><button type="button" onClick={()=>openRecord('informative')} className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/[.06] px-2 text-xs font-bold text-amber-200"><ClipboardCheck size={16} className="shrink-0"/>Registrar ocorrência</button></div>
    <button type="button" aria-label="Histórico de revisões" onClick={()=>setSheet('history')} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200"><History size={16} className="text-zinc-400"/><span className="flex-1">Histórico de registros</span><span className="tabular-nums text-zinc-400">{current?.events.length||0}</span><ChevronRight size={15} className="text-zinc-500"/></button>
    {sheet==='history'&&<FilterSheet title="Histórico de registros" closeLabel="Fechar histórico" headerIcon={<History size={20}/>} onClose={()=>setSheet(null)}><div className="mt-3 space-y-2">{[...(current?.events||[])].reverse().map(event=><div key={event.id} className="border-t border-zinc-800 pt-2 text-[11px] text-zinc-300"><p className="font-bold">{customerReviewLabel(event.state)} · <span className={event.category==='positive'?'text-emerald-300':event.category==='attention'?'text-amber-300':'text-sky-300'}>{customerReviewCategoryLabel(event.category)}</span> · {new Date(event.occurred_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</p><p className="mt-1 break-words">{event.reason}</p>{event.related_delivery_id&&<p className="mt-1 text-zinc-500">{commercialLabel(deliveries.find(d=>d.id===event.related_delivery_id))}</p>}<p className="mt-1 text-[11px] text-zinc-500">Autor: {event.actor_uid===owner?.uid?'Proprietário':'Outro operador autorizado'}</p></div>)}{!current?.events.length&&<p className="text-[11px] text-zinc-500">Nenhum registro no histórico.</p>}</div></FilterSheet>}
    {sheet==='record'&&<FilterSheet title="Registrar experiência ou ocorrência" closeLabel="Fechar registro" headerIcon={<ClipboardCheck size={20}/>} onClose={()=>{if(!lock.current)setSheet(null);}}><p className="text-xs text-zinc-400">{category==='positive'?'Descreva o que tornou a experiência positiva.':'Descreva um fato verificável. Uma conta nova, telefone incompleto ou pedido incomum não comprovam fraude.'}</p><div className="mt-3 space-y-3"><div role="group" aria-label="Categoria da experiência" className="grid grid-cols-3 gap-1">{(['positive','informative','attention'] as const).map(value=><button key={value} type="button" aria-pressed={category===value} onClick={()=>setCategory(value)} className={'min-h-11 min-w-0 break-words rounded-xl border px-1 text-[11px] font-bold '+(category===value?(value==='positive'?'border-emerald-500/40 bg-emerald-500/10 text-emerald-200':value==='attention'?'border-amber-500/40 bg-amber-500/10 text-amber-200':'border-sky-500/40 bg-sky-500/10 text-sky-200'):'border-zinc-800 text-zinc-400')}>{customerReviewCategoryLabel(value)}</button>)}</div>{category!=="positive"&&<div className="space-y-1.5 text-[11px] font-bold text-zinc-300"><p>Situação do acompanhamento</p><PremiumChoicePicker label="Estado da revisão" value={state} onChange={value=>setState(value as CustomerReviewState)} options={options} /></div>}<label className="block text-[11px] font-bold text-zinc-300">O que aconteceu? (obrigatório)<textarea required maxLength={450} aria-describedby="review-length" aria-invalid={length>0&&length<12} value={reason} onChange={e=>setReason(e.target.value.slice(0,450))} rows={3} placeholder={category==='positive'?'O que tornou a experiência positiva?':category==='attention'?'Qual fato exige acompanhamento?':'O que vale lembrar no próximo pedido?'} className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-xs"/></label><FieldRequirement id="review-length" length={length} min={12} max={450} label="Informe o que aconteceu."/><div className="space-y-1.5 text-[11px] font-bold text-zinc-300"><p>Pedido relacionado (opcional)</p><PremiumChoicePicker label="Pedido relacionado" value={deliveryId} onChange={setDeliveryId} options={[{value:'',label:'Sem pedido vinculado'},...latest.map(d=>({value:d.id,label:commercialLabel(d)}))]} /></div><button type="button" disabled={busy||length<12} onClick={()=>void submit()} className="min-h-11 w-full rounded-xl bg-amber-500/15 px-3 text-xs font-black text-amber-200 disabled:opacity-40">{busy?'Registrando…':'Salvar registro'}</button><p className="text-[11px] text-zinc-500">O registro deve descrever fatos verificáveis. A classificação não altera o score nem bloqueia pedidos automaticamente.</p></div>{message&&<p role="status" className="text-xs text-amber-200">{message}</p>}</FilterSheet>}
    {message&&sheet!=="record"&&<p role="status" className="text-xs text-emerald-200">{message}</p>}
  </section>;
}
