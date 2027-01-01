'use client';
import {useEffect,useMemo,useState} from 'react';
import {ChevronRight,ShoppingBag} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useAppStore} from '@/store/useAppStore';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {readAccordionFlag,writeAccordionFlag,readVisualLimit,writeVisualLimit} from '@/lib/operation/visual-session';
import {relatedPurchases,type PurchaseRelation} from '@/lib/operation/related-purchases';
import {SUPPLY_STATUS_LABELS} from '@/lib/stock-supply';
import { PremiumEmptyState } from '@/components/ui/premium';
export function RelatedPurchases({kind,entityId}:{kind:PurchaseRelation;entityId:string}){
 const router=useRouter(),uid=useAppStore(s=>s.user?.uid),supplies=useAppStore(s=>s.stockSupplies),hydrated=useAppStore(s=>s.hasHydrated);
 const scope=uid?'vi-related-purchases:'+uid+':'+kind+':'+entityId:null;
 const [opened,setOpened]=useState(false),[limit,setLimit]=useState(8);
 useEffect(()=>{setOpened(scope?readAccordionFlag(scope)??false:false);setLimit(scope?readVisualLimit(scope+':limit',8):8);},[scope]);
 const rows=useMemo(()=>opened&&hydrated&&uid?relatedPurchases(supplies,kind,entityId):[],[opened,hydrated,uid,supplies,kind,entityId]);
 if(!uid||!entityId)return null;
 return <section aria-label={kind==='supplier'?'Histórico de compras':'Compras vinculadas'} className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
  <button type="button" aria-expanded={opened} disabled={!hydrated} onClick={()=>{const next=!opened;setOpened(next);if(scope)writeAccordionFlag(scope,next);}} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-black text-zinc-100 disabled:opacity-50"><ShoppingBag size={18} className="shrink-0 text-emerald-300"/><span className="min-w-0 flex-1">{kind==='supplier'?'Histórico de compras':'Compras vinculadas'}{opened&&hydrated?' · '+rows.length:''}<small className="mt-1 block text-[11px] font-normal text-zinc-400">Histórico por vínculo registrado</small></span><ChevronRight size={16} className={opened?'rotate-90 text-zinc-400':'text-zinc-400'}/></button>
  {opened&&hydrated&&<div className="mt-2 space-y-2"><p className="text-[11px] text-zinc-400">Histórico carregado neste aparelho. Compras solicitadas, recebidas e estornadas permanecem distintas.</p>{rows.slice(0,limit).map(row=><button type="button" key={row.id} onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?id='+encodeURIComponent(row.id),true))} className="flex min-h-14 w-full items-center gap-2 rounded-xl border border-zinc-800 p-2.5 text-left"><span className="min-w-0 flex-1"><strong className="block break-words text-xs text-zinc-100">{row.supplier||'Fornecedor não informado'}</strong><small className="mt-1 block text-[11px] text-zinc-400">{Number.isFinite(Date.parse(row.occurred_at))?new Date(row.occurred_at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Data não informada'} · {row.stock_reversed_at?'Integração estornada':SUPPLY_STATUS_LABELS[row.status]||'Situação não informada'}</small></span><ChevronRight size={15} className="shrink-0 text-emerald-300"/></button>)}
  {!rows.length&&<PremiumEmptyState compact title="Nenhuma compra com este vínculo nos dados carregados."/>}{rows.length>limit&&<button type="button" onClick={()=>{const next=limit+8;setLimit(next);if(scope)writeVisualLimit(scope+':limit',next);}} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold text-zinc-200">Mostrar mais · {rows.length-limit} restantes</button>}</div>}
 </section>;
}
