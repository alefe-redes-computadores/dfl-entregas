'use client';
import {MessageCircle,ChevronRight,ShieldCheck,History} from 'lucide-react';
import {useRouter} from 'next/navigation';
import type {Delivery} from '@/types';
import {orderAuditKind,orderConsent} from '@/lib/operation/message-history';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {useLiveHealth} from '@/lib/operation/client/live-health-client';
export function OrderCommunicationPanel({delivery}:{delivery:Delivery}){
 const router=useRouter(),health=useLiveHealth(),kind=orderAuditKind(delivery);
 const channel=health.rows.find(r=>r.id==='whatsapp');
 return <section aria-label="Comunicação do pedido" className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3">
  <div className="flex items-center gap-2"><MessageCircle size={18} className="text-sky-300"/><h2 className="text-sm font-black">Comunicação do pedido</h2></div>
  <div className="divide-y divide-zinc-800 text-xs">
   <div className="flex min-h-11 items-center justify-between gap-3"><span className="text-zinc-400">Consentimento</span><strong className="text-right">{orderConsent(delivery)}</strong></div>
   <div className="flex min-h-11 items-center justify-between gap-3"><span className="text-zinc-400">Canal WhatsApp</span><strong className="text-right text-zinc-300">{channel?.state==='unavailable'?'Indisponível':channel?.state==='operational'?'Operacional':channel?.state==='recovering'?'Em recuperação':'Não aferido'}</strong></div>
   <div className="flex min-h-11 items-center justify-between gap-3"><span className="text-zinc-400">Avisos do pedido</span><span className="text-right text-zinc-300">Consultar recibos</span></div>
   <div className="flex min-h-11 items-center justify-between gap-3"><span className="text-zinc-400">Acompanhamento privado</span><span className="text-right text-zinc-300">Não aferido nesta ficha</span></div>
  </div>
  <p className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-400"><ShieldCheck size={16} className="shrink-0 text-sky-300"/> Consentimento, mensagens, pagamento e conclusão do pedido têm evidências independentes.</p>
  {kind!=='unsupported'?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/comunicacao/pedido?id='+encodeURIComponent(delivery.id),true))} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.06] px-3 text-left text-xs font-bold text-sky-200"><History size={18}/><span className="flex-1">Histórico de comunicação<small className="mt-1 block font-normal text-zinc-400">{kind==='site_relay'?'Eventos da ponte e limites dos recibos':'Mensagens e evidências do pedido'}</small></span><ChevronRight size={16}/></button>:<p className="rounded-xl bg-zinc-950/60 p-3 text-xs text-zinc-400">Esta origem ou identidade ainda não possui auditoria de mensagens vinculada no Entregas.</p>}
 </section>;
}
