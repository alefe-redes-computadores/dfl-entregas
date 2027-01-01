'use client';
import {useMemo,useState} from 'react';
import {CheckCircle2,Clock3,AlertTriangle,ChevronRight,MessageCircle} from 'lucide-react';
import {MESSAGE_LABELS,messageCoverageCounts,projectMessageHistory,filterMessagePeriod,groupedMessageHistory,messageDay,userMessageSummary,userMessageLabel,type MessageState,type MessageHistoryPeriod} from '@/lib/operation/message-history';
import type {R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
const format=(at:string|null)=>at&&Number.isFinite(Date.parse(at))?new Date(at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}):'Não aferida';
const tone:Record<MessageState,string>={requested:'text-zinc-300',queued:'text-sky-300',accepted:'text-sky-300',delivered:'text-emerald-300',read:'text-emerald-300',suppressed:'text-zinc-400',failed:'text-rose-300',uncertain:'text-amber-300'};
export function MessageHistoryView({audit,context}:{audit:R75AuditView;context?:{reference:string;origin:string;consent:string}}){
 const rows=useMemo(()=>projectMessageHistory(audit),[audit]),[filter,setFilter]=useState<'all'|MessageState>('all');
 const [period,setPeriod]=useState<MessageHistoryPeriod>('all');
 const today=messageDay(new Date().toISOString())||'';
 const scoped=useMemo(()=>filterMessagePeriod(rows,period,today),[rows,period,today]);
 const counts=messageCoverageCounts(scoped),shown=filter==='all'?scoped:scoped.filter(r=>r.state===filter);
 const groups=groupedMessageHistory(shown);
 if(audit.status!=='ok')return <p role="status" className="rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 text-xs text-zinc-300">{audit.status==='not_applicable'?'Esta origem não está coberta pela auditoria manual.':audit.status==='not_configured'?'Ponte de auditoria não configurada. Não comprova falha de envio.':'Auditoria indisponível. Não reenviar com base nesta ausência de resposta.'}</p>;
 return <div className="space-y-3">
  {(()=>{const sum=userMessageSummary(scoped);const cells=([['Aguardando','text-sky-300'],['Enviada','text-sky-300'],['Entregue','text-emerald-300'],['Superada','text-zinc-300'],['Falha','text-rose-300'],['Sem confirmação','text-amber-300']] as const).filter(([label])=>sum[label]>0||label==='Aguardando'||label==='Enviada'||label==='Entregue');
  return <section aria-label="Resumo das mensagens ao cliente" className="rounded-xl border border-zinc-800 bg-zinc-900/45 p-3"><p className="mb-2 text-[11px] font-black text-zinc-400">Mensagens ao cliente</p><div className="grid grid-cols-3 gap-2">{cells.map(([label,color])=><div key={label} className="rounded-lg bg-zinc-950/50 p-2 text-center"><strong className={'block text-base tabular-nums '+color}>{sum[label]}</strong><span className="text-[11px] text-zinc-400">{label}</span></div>)}</div><p className="mt-2 text-[11px] leading-relaxed text-zinc-500">Enviada = aceita pelo provedor. Entrega ao aparelho só aparece quando a fonte comprova; ausência de recibo não é falha.</p></section>;})()}
  <details className="group rounded-xl border border-zinc-800/70"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-xs font-bold text-zinc-300"><span className="flex-1">Filtrar por período e situação</span><ChevronRight size={15} className="text-zinc-500 group-open:rotate-90"/></summary><div className="space-y-2 px-3 pb-3">
  <section aria-label="Período da amostra" className="space-y-2"><p className="text-[11px] font-black text-zinc-400">Período · registro na fila</p><div role="group" aria-label="Filtrar período" className="grid grid-cols-2 gap-1.5">{([['all','Todo o histórico'],['today','Hoje'],['earlier','Anteriores'],['undated','Sem data']] as const).map(([value,label])=><button type="button" key={value} aria-pressed={period===value} onClick={()=>setPeriod(value)} className={'min-h-10 rounded-lg border px-2 text-xs font-bold '+(period===value?'border-sky-500/50 bg-sky-500/10 text-sky-200':'border-zinc-800 text-zinc-400')}>{label}</button>)}</div></section>
  <section aria-label="Estados da amostra" className="grid grid-cols-2 gap-2">
   {(['queued','accepted','suppressed','uncertain'] as const).map(s=><button type="button" key={s} aria-pressed={filter===s} onClick={()=>setFilter(f=>f===s?'all':s)} className={'min-h-14 rounded-xl border p-2.5 text-left '+(filter===s?'border-sky-500/50 bg-sky-500/10':'border-zinc-800 bg-zinc-900/45')}><strong className={'block text-base tabular-nums '+tone[s]}>{counts[s]}</strong><span className="text-[11px] text-zinc-400">{MESSAGE_LABELS[s]}</span></button>)}
  </section>
  </div></details>
  <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-zinc-300">{shown.length} de {scoped.length} {scoped.length===1?'registro':'registros'} da amostra</p><button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')} className="min-h-10 rounded-lg px-2 text-xs font-bold text-sky-300">Todas</button></div>
  {!shown.length?<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">{rows.length?'Nenhum registro neste filtro.':'Nenhum registro retornado nesta consulta. Isso não comprova ausência de mensagens.'}</p>:groups.map(([day,items])=><section key={day} aria-label={day==='undated'?'Sem horário registrado':day} className="space-y-2"><h3 className="px-1 text-[11px] font-black text-zinc-400">{day==='undated'?'Sem data aferida':day===today?'Hoje · '+day.split('-').reverse().join('/'):day.split('-').reverse().join('/')}</h3>{items.map(r=>{
   const Icon=r.state==='uncertain'?AlertTriangle:r.state==='accepted'?CheckCircle2:r.state==='queued'?Clock3:MessageCircle;
   return <details key={r.key} className="group rounded-xl border border-zinc-800 bg-zinc-900/45 p-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2"><Icon size={18} className={'shrink-0 '+tone[r.state]}/><span className="min-w-0 flex-1"><strong className="block text-xs text-zinc-100">{r.title}</strong><small className={'mt-1 block text-[11px] '+tone[r.state]}>{MESSAGE_LABELS[r.state]} · {format(r.acceptedAt||r.queuedAt)}</small></span><ChevronRight size={15} className="shrink-0 text-zinc-500 group-open:rotate-90"/></summary>
    <div className="mt-2 space-y-2 border-t border-zinc-800 pt-3"><p className="text-[11px] font-black text-zinc-500">Linha do tempo · WhatsApp</p>
      {context&&<p className="rounded-lg bg-zinc-950/60 p-2 text-[11px] text-zinc-400">{context.reference} · {context.origin}<span className="mt-1 block">Consentimento atual: {context.consent}. Não comprova a autorização no instante de um aviso histórico.</span></p>}
      {([['Solicitada',null],['Registro na fila',r.queuedAt],['Aceita',r.acceptedAt],['Entregue',null],['Leitura',null]] as const).map(([label,at])=><div key={label} className="flex items-start justify-between gap-3 text-[11px]"><span className="text-zinc-300">{label}</span><span className="text-right text-zinc-400">{label==='Aceita'&&r.state==='accepted'&&!at?'Confirmada · horário não aferido':format(at)}</span></div>)}
      {r.conflict&&<p className="text-xs text-amber-200">Evidências conflitantes para a mesma identidade. Requer reconciliação.</p>}
      {r.state==='uncertain'&&<p className="text-xs leading-relaxed text-amber-200">O resultado final não foi confirmado. Não repetir antes de reconciliar as evidências.</p>}
      {r.state==='suppressed'&&<p className="text-xs text-zinc-400">Supressão registrada pela fila. Motivo detalhado não aferido neste contrato.</p>}
      {r.failureCode&&<details className="rounded-lg border border-zinc-800 p-2"><summary className="cursor-pointer text-xs text-zinc-300">Evidência técnica sanitizada</summary><p className="mt-2 break-all text-[11px] text-zinc-400">{r.failureCode}</p></details>}
    </div>
   </details>;
  })}</section>)}
  <p className="text-[11px] leading-relaxed text-zinc-400">Consulta em {format(audit.checkedAt)}. {audit.sampleLimited?'Amostra limitada a 24 registros; histórico não integral.':'Contagens da amostra retornada, não totais globais.'} Solicitadas, entregues, lidas e falhas finais não aferidas pela fonte atual.</p>
 </div>;
}
