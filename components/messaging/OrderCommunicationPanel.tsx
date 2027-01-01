'use client';
import {isHmlOperator} from '@/lib/access/roles';
import {useEffect,useRef,useState} from 'react';
import {MessageRecoveryCard} from '@/components/messaging/MessageRecoveryCard';
import {isSuperadminUid} from '@/lib/access/roles';
import {OrderContactCorrectionSheet} from '@/components/messaging/OrderContactCorrectionSheet';
import {maskContact,orderRecipient} from '@/lib/operation/order-contact-scope';
import {LigeiroNote} from '@/components/assistant/LigeiroNote';
import {isCancelledSiteDelivery} from '@/lib/integration/site-order';
import {MessageCircle,ClipboardList,Bike,ChevronRight,ChevronDown,ShieldCheck,History,Phone,RefreshCw,Clock3,CheckCircle2,AlertTriangle} from 'lucide-react';
import {useRouter} from 'next/navigation';
import type {Delivery} from '@/types';
import {orderAuditKind,orderConsent,parseRelayHistory,projectMessageHistory,groupedMessageHistory,messageDay,userMessageLabel,userMessageSummary,type HistoryMessage,type RelayHistory,type UserMessageLabel} from '@/lib/operation/message-history';
import {parseOrderAudit,type R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {readOwnerDiagnostic,useLiveHealth} from '@/lib/operation/client/live-health-client';
import {useAppStore} from '@/store/useAppStore';

type Result={kind:'manual';audit:R75AuditView}|RelayHistory;
const when=(at:string|null)=>at&&Number.isFinite(Date.parse(at))?new Date(at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'Horário não aferido';
const labelTone:Record<UserMessageLabel,string>={Aguardando:'text-sky-300',Enviada:'text-sky-300',Entregue:'text-emerald-300',Superada:'text-zinc-300',Suprimida:'text-zinc-400','Falha':'text-rose-300','Sem confirmação':'text-amber-300'};
const COUNTERS:readonly UserMessageLabel[]=['Aguardando','Enviada','Entregue','Superada','Falha','Sem confirmação'];

const STATE_HELP:Record<UserMessageLabel,string>={Aguardando:'Está na fila e ainda não saiu.',Enviada:'O provedor aceitou a mensagem. A chegada ao aparelho não é informada.',Entregue:'A chegada ao aparelho foi comprovada.',Superada:'Outra informação substituiu este aviso.',Suprimida:'A fila não enviou este aviso.','Falha':'O envio falhou.','Sem confirmação':'O resultado deste envio não foi confirmado.'};

// V10: o desenho diz do que se trata; a cor diz a situação.
const subjectIcon=(type:string)=>type.startsWith('delivery.')?Bike:type.startsWith('order.')?ClipboardList:MessageCircle;
const dayTitle=(day:string)=>{if(day==='undated')return 'Sem horário';const today=messageDay(new Date().toISOString()),yesterday=messageDay(new Date(Date.now()-86_400_000).toISOString());return day===today?'Hoje':day===yesterday?'Ontem':day.split('-').reverse().slice(0,2).join('/');};
const hour=(at:string|null)=>at&&Number.isFinite(Date.parse(at))?new Date(at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'Horário não aferido';

function MessageRow({row,recipient}:{row:HistoryMessage;recipient:string}){
 const label=userMessageLabel(row),Icon=subjectIcon(row.eventType);
 const doubtful=label==='Sem confirmação'||label==='Falha';
 return <li className="rounded-xl bg-zinc-950/50">
  <details className="group">
   <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-3 py-2">
    <Icon size={17} className={'shrink-0 '+labelTone[label]} aria-hidden="true"/>
    <span className="min-w-0 flex-1"><strong className="block truncate text-xs text-zinc-100">{row.title}</strong><span className="block text-[11px] text-zinc-500">WhatsApp · {hour(row.queuedAt)}</span></span>
    <span className={'shrink-0 text-[11px] font-bold '+labelTone[label]}>{label}</span>
    <ChevronDown size={14} className="shrink-0 text-zinc-500 transition-transform group-open:rotate-180" aria-hidden="true"/>
   </summary>
   <div className="space-y-1 border-t border-zinc-800 px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
    <p>Destinatário: <span className="text-zinc-200">{recipient}</span></p>
    {row.conflict&&<p className="text-amber-200">Há registros diferentes para o mesmo aviso.</p>}
    {doubtful?<LigeiroNote domain="clientes" text="Não dá para confirmar que esta mensagem chegou. Confira a conversa no WhatsApp antes de avisar de novo."/>:<p>{STATE_HELP[label]}</p>}
   </div>
  </details>
 </li>;
}

export function OrderCommunicationPanel({delivery}:{delivery:Delivery}){
 const router=useRouter(),health=useLiveHealth(),kind=orderAuditKind(delivery),uid=useAppStore(s=>s.user?.uid);
 const channel=health.rows.find(r=>r.id==='whatsapp');
 const [correction,setCorrection]=useState(false);
 // V14: avisos ao cliente e troca entre sistemas são assuntos diferentes.
 const [tab,setTab]=useState<'cliente'|'integracao'>(kind==='site_relay'?'integracao':'cliente');
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),lock=useRef(false);
 const inspect=async()=>{
  if(lock.current||kind==='unsupported'||!uid)return;
  lock.current=true;setBusy(true);setError(false);
  try{
   const id=encodeURIComponent(delivery.id);
   const raw=await readOwnerDiagnostic(uid,kind==='manual'?'/api/integration/messaging-diagnostics?scope=order&deliveryId='+id:'/api/integration/diagnostic/message-trace?id='+id);
   const next:Result|null=kind==='manual'?(()=>{const parsed=parseOrderAudit(raw,delivery.id);return parsed?{kind:'manual' as const,audit:parsed}:null;})():parseRelayHistory(raw,delivery.id,delivery.external_order_id);
   if(!next)throw Error('invalid audit');
   setResult(next);
  }catch{setError(true);}finally{lock.current=false;setBusy(false);}
 };
 // MSG04: a consulta é somente leitura, então abre junto com a aba; o botão continua para atualizar.
 const auto=Boolean(uid&&isSuperadminUid(uid)&&!isHmlOperator(uid)&&kind!=='unsupported');
 useEffect(()=>{if(auto)void inspect();// eslint-disable-next-line react-hooks/exhaustive-deps
 },[auto,delivery.id]);
 const rows=result?.kind==='manual'?projectMessageHistory(result.audit):[];
 const summary=userMessageSummary(rows);
 // GOLD MSG 01: cada etapa do pedido aparece, mesmo sem registro; ausência nunca vira "não enviado".
 const startedAt=useAppStore(s=>s.routes.find(r=>r.id===delivery.route_id)?.started_at),pickup=delivery.fulfillment_mode==='pickup';
 const stages=([['order.created','Pedido recebido',true],pickup?['order.ready','Pronto para retirada',Boolean(delivery.pickup_ready_at)]:['delivery.started','Saiu para entrega',Boolean(startedAt)],[pickup?'order.pickup_completed':'delivery.completed',pickup?'Retirada concluída':'Pedido entregue',Boolean(delivery.completed)]] as Array<[string,string,boolean]>).filter(([type])=>!rows.some(row=>row.eventType===type));
 const historyHref=withCurrentOperationalReturnTo('/mais/comunicacao/pedido?id='+encodeURIComponent(delivery.id),true);
 const channelDown=channel?.state==='unavailable'||channel?.state==='recovering';
 return <section aria-label="Comunicação do pedido" className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3">
  <div className="flex items-center gap-2"><MessageCircle size={18} className="text-sky-300"/><h2 className="flex-1 text-sm font-black">Comunicação do pedido</h2>
   {kind!=='unsupported'&&!(uid&&isHmlOperator(uid))&&<button type="button" onClick={()=>void inspect()} disabled={busy} aria-label={result?'Atualizar mensagens ao cliente':'Consultar mensagens ao cliente'} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 text-xs font-bold text-sky-200 disabled:opacity-60"><RefreshCw size={14} className={busy?'animate-spin':''}/>{busy?'Consultando…':result?'Atualizar':'Consultar'}</button>}
  </div>
  {channelDown&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-amber-500/20 px-3 text-left text-xs text-amber-200"><MessageCircle size={16}/><span className="flex-1">{channel?.state==='unavailable'?'WhatsApp indisponível':'WhatsApp em recuperação'}</span><ChevronRight size={15}/></button>}

  {uid&&isHmlOperator(uid)
   ?<p role="status" className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Consulta de mensagens desligada na homologação. Nenhuma mensagem real é enviada.</p>
   :kind==='unsupported'
   ?<p className="rounded-xl bg-zinc-950/60 p-3 text-xs text-zinc-400">Esta origem ou identidade ainda não possui auditoria de mensagens vinculada no Entregas.</p>
   :<section aria-label="Mensagens ao cliente" className="space-y-2">
    <div role="tablist" aria-label="Tipo de comunicação" className="flex gap-1.5">{([['cliente','Cliente'],['integracao','Integração']] as const).map(([value,label])=><button type="button" role="tab" key={value} aria-selected={tab===value} onClick={()=>setTab(value)} className={'min-h-11 rounded-xl px-4 text-xs font-bold '+(tab===value?'bg-zinc-800 text-zinc-50':'text-zinc-400')}>{label}</button>)}</div>
    {tab==='cliente'&&kind==='site_relay'&&<p className="rounded-xl border border-zinc-800 p-3 text-xs leading-relaxed text-zinc-400">As mensagens ao cliente deste pedido saem pelo Site e não são consultadas aqui.</p>}
    {tab==='integracao'&&kind==='manual'&&<p className="rounded-xl border border-zinc-800 p-3 text-xs leading-relaxed text-zinc-400">Pedido lançado aqui no app: não há troca de avisos com o Site.</p>}
    {(tab==='cliente')===(kind==='manual')&&<>
    <MessageRecoveryCard delivery={delivery} onFixPhone={()=>setCorrection(true)} onSent={()=>void inspect()}/>
    {error&&<div role="alert" className="rounded-2xl border border-amber-500/20 bg-amber-500/[.06] p-3">
     <p className="flex items-center gap-2 text-sm font-black text-amber-200"><AlertTriangle size={17} aria-hidden="true"/>Não foi possível consultar</p>
     <p className="mt-1 text-xs leading-relaxed text-zinc-300">O servidor de mensagens não respondeu. {result?'Abaixo está a consulta anterior, não uma confirmação atual. ':'Não dá para confirmar quais avisos foram enviados. '}Não reenvie com base nesta ausência.</p>
     <div className="mt-2 flex items-center justify-between gap-2 border-t border-amber-500/15 pt-1"><button type="button" onClick={()=>void inspect()} disabled={busy} className="flex min-h-11 items-center gap-2 text-xs font-black text-amber-200 disabled:opacity-60"><RefreshCw size={15} className={busy?'animate-spin':''}/>Tentar novamente</button><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))} className="min-h-11 text-xs text-zinc-400">Ver detalhes</button></div>
     <p className="flex items-center gap-1.5 text-[11px] text-zinc-400"><ShieldCheck size={14} className="text-emerald-300" aria-hidden="true"/>Pedido e autorização preservados.</p>
    </div>}
    {!result&&!error&&<p role="status" className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">{busy?'Consultando as mensagens deste pedido…':'Toque em Consultar para ver as mensagens deste pedido.'}</p>}
    {result?.kind==='manual'&&(result.audit.status!=='ok'
     ?<p role="status" className="rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 text-xs text-zinc-300">{result.audit.status==='not_applicable'?'Esta origem não está coberta pela auditoria manual.':result.audit.status==='not_configured'?'Ponte de auditoria não configurada. Não comprova falha de envio.':'Auditoria indisponível. Não reenviar com base nesta ausência.'}</p>
     :<>
      {rows.length>0&&<div role="group" aria-label="Resumo das mensagens ao cliente" className="flex flex-wrap gap-1.5">
       {COUNTERS.filter(label=>summary[label]>0||label==='Aguardando'||label==='Enviada'||label==='Entregue').map(label=><div key={label} className="min-w-0 flex-1 basis-[28%] rounded-xl bg-zinc-950/50 px-2 py-2 text-center"><b className={'block text-base tabular-nums '+labelTone[label]}>{summary[label]}</b><span className="block truncate text-[11px] text-zinc-500">{label}</span></div>)}
      </div>}
      {groupedMessageHistory(rows.slice(0,6)).map(([day,list])=><div key={day} className="space-y-1.5"><h3 className="px-1 text-[11px] font-semibold text-zinc-500">{dayTitle(day)}</h3><ul aria-label={`Mensagens · ${dayTitle(day)}`} className="space-y-1.5">{list.map(row=><MessageRow key={row.key} row={row} recipient={maskContact(delivery.phone)}/>)}</ul></div>)}
      <ul aria-label="Mensagens do pedido" className="space-y-1.5">
       {stages.map(([type,title,reached])=><li key={type} className="flex min-h-12 items-center gap-2.5 rounded-xl border border-zinc-800/70 px-3 py-2"><Clock3 size={17} className="shrink-0 text-zinc-500" aria-hidden="true"/><span className="min-w-0 flex-1"><strong className="block truncate text-xs text-zinc-200">{title}</strong><span className="block text-[11px] text-zinc-500">{reached?'Nenhum envio retornado nesta consulta':'Aguardando etapa do pedido'}</span></span></li>)}
      </ul>
      {!rows.length&&<p className="px-1 text-xs text-zinc-400">Nenhum registro retornado nesta consulta. Isso não comprova ausência de mensagens.</p>}
      <p className="text-[11px] leading-relaxed text-zinc-500">Consulta de {when(result.audit.checkedAt)}. {result.audit.sampleLimited?'Amostra limitada; histórico não integral. ':''}Entrega e leitura só aparecem quando comprovadas pela fonte.</p>
     </>)}
    {result?.kind==='site_relay'&&<div className="space-y-1.5"><p className="text-[11px] font-bold text-sky-200">Eventos Entregas → Site</p>{result.rows.length?<ul className="space-y-1.5">{result.rows.slice(0,6).map(r=><li key={r.key} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-zinc-950/50 px-3 py-2"><span className="min-w-0 flex-1"><strong className="block truncate text-xs text-zinc-100">{r.event}</strong><span className="block text-[11px] text-zinc-500">{when(r.at)}{r.conflict?' · evidências conflitantes':''}</span></span><span className="shrink-0 text-[11px] font-bold text-sky-300">{r.state}</span></li>)}</ul>:<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Nenhum evento retornado nesta consulta.</p>}</div>}
    </>}
    <button type="button" onClick={()=>router.push(historyHref)} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.06] px-3 text-left text-xs font-bold text-sky-200"><History size={17}/><span className="flex-1">Histórico de comunicação<small className="mt-0.5 block font-normal text-zinc-400">{kind==='site_relay'?'Avisos e confirmações disponíveis':'Envios, tentativas e confirmações'}</small></span><ChevronRight size={16}/></button>
   </section>}

  <details className="group rounded-xl border border-zinc-800 bg-zinc-950/30">
   <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-xs"><ShieldCheck size={16} className="shrink-0 text-sky-300"/><span className="flex-1 text-zinc-300">Destinatário e consentimento</span><strong className="text-right text-zinc-200">{orderRecipient(delivery)?orderConsent(delivery):'Sem destinatário válido'}</strong><ChevronDown size={15} className="shrink-0 text-zinc-500 transition-transform group-open:rotate-180"/></summary>
   <div className="space-y-2 border-t border-zinc-800 p-3 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-zinc-400">Consentimento</span><strong className="text-right">{orderRecipient(delivery)?orderConsent(delivery):'Sem destinatário válido'}</strong></div>
    <div><p className="text-zinc-400">Destinatário deste pedido · {delivery.source_system==='dfl_site'?'Site':'Entregas'}</p><p className="mt-1 font-bold">{maskContact(delivery.phone)}</p>{!isCancelledSiteDelivery(delivery)&&<button type="button" onClick={()=>setCorrection(true)} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-sky-500/20 px-3 text-sky-200"><Phone size={16}/>Corrigir telefone</button>}</div>
    {!channelDown&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-xs text-zinc-400"><ShieldCheck size={16} className="shrink-0 text-sky-300"/><span className="flex-1">{channel?.state==='operational'?'Canal WhatsApp operacional':'Consultar situação da comunicação'}</span><ChevronRight size={14}/></button>}
   </div>
  </details>
  {correction&&<OrderContactCorrectionSheet delivery={delivery} onClose={()=>setCorrection(false)}/>}
 </section>;
}
