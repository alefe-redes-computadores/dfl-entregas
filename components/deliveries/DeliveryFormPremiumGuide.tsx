'use client';

import type { ReactNode } from 'react';
import { Bike, List, MessageCircleMore, ShieldCheck, Store } from 'lucide-react';

type Props = { mode:'new'|'edit'; origin:string; fulfillmentMode:string; notifyWhatsapp:boolean; children?:ReactNode };

/** Contextual visual guide, never grants consent, changes data, or sends messages. */
export function DeliveryFormPremiumGuide({mode,origin,fulfillmentMode,notifyWhatsapp,children}:Props) {
  const loja=origin==='loja';
  const authorized=loja&&notifyWhatsapp;
  return <details className="group relative shrink-0" data-dfl-form-compact-guide="true">
    <summary aria-label="Ajuda e seções do pedido" className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 [&::-webkit-details-marker]:hidden">
      <List size={18}/>
    </summary>
    <div className="absolute right-0 top-12 z-40 w-[min(270px,calc(100vw-36px))] space-y-2 rounded-2xl border border-zinc-700 bg-zinc-950 p-3 shadow-2xl">
      <p className="text-xs font-black text-zinc-100">Ir para uma seção</p>
      {children}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"><span className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-400"><Store size={14}/> Origem</span><b className="mt-1 block text-xs text-zinc-100">{origin==='loja'?'Loja':origin==='ifood'?'iFood':origin==='food99'?'99Food':origin==='keeta'?'Keeta':'Outra origem'}</b></div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"><span className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-400"><Bike size={14}/> Modalidade</span><b className="mt-1 block text-xs text-zinc-100">{fulfillmentMode==='delivery'?'Entrega DFL':fulfillmentMode==='pickup'?'Retirada':fulfillmentMode==='counter'?'Balcão':'Entrega parceira'}</b></div>
      </div>
      <p className="flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 text-[11px] leading-relaxed text-zinc-300"><MessageCircleMore size={17} className="mt-0.5 shrink-0 text-emerald-300"/><span>{!loja?'Avisos desta plataforma são regidos pela integração de origem. Não herdam automaticamente o WhatsApp da loja.':authorized?'WhatsApp solicitado para este pedido. Confirme a autorização e o número no formulário; colocar na fila não comprova recebimento.':'WhatsApp sem autorização confirmada. O pedido pode ser salvo sem mensagem; confira a preferência na seção de contato.'}</span></p>
      <p className="flex items-start gap-2 text-[10px] leading-relaxed text-zinc-500"><ShieldCheck size={15} className="shrink-0 text-sky-300"/>{mode==='edit'?'Alterações operacionais não apagam eventos anteriores nem reenviam mensagens por esta interface.':'O registro comercial é independente do resultado da ponte de mensagens.'}</p>
    </div>
  </details>;
}
