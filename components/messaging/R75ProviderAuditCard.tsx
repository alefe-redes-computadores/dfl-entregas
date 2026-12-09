'use client';
/** Read-only owner diagnostics; presentation reused by the contextual order history. */
import {ShieldCheck} from 'lucide-react';
import type {R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
import {MessageHistoryView} from './MessageHistoryView';
export function R75ProviderAuditCard({audit}:{audit:R75AuditView}){
 return <section aria-label="Auditoria real dos avisos WhatsApp" className="space-y-3 rounded-2xl border border-zinc-700/75 bg-zinc-950/80 p-3.5">
 <div className="flex items-start gap-2"><ShieldCheck size={17} className="shrink-0 text-sky-300"/><div><h3 className="text-xs font-black text-zinc-100">Fila WhatsApp · resultado real</h3><p className="mt-1 text-[11px] text-zinc-400">Consulta protegida por pedido. Nenhuma mensagem é disparada pela consulta.</p></div></div>
 <MessageHistoryView audit={audit}/>
 </section>;
}
