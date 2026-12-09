'use client';
import {Suspense,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {MessageCircle,RefreshCw,ShieldCheck,ChevronRight} from 'lucide-react';
import {PageHeader} from '@/components/layout/PageHeader';
import {useAppStore} from '@/store/useAppStore';
import {isSuperadminUid} from '@/lib/access/roles';
import {readOwnerDiagnostic} from '@/lib/operation/client/live-health-client';
import {orderAuditKind,orderConsent} from '@/lib/operation/message-history';
import {parseOrderAudit,type R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
import {MessageHistoryView} from '@/components/messaging/MessageHistoryView';
import {deliveryReferenceLabel,deliveryChannelLabel} from '@/lib/delivery-presentation';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import type {Delivery} from '@/types';
type RelayRow={event:string;state:string;at:string|null};
type Result={kind:'manual';audit:R75AuditView}|{kind:'site_relay';rows:RelayRow[];limited:boolean};
const eventNames:Record<string,string>={'delivery.out_for_delivery':'Saiu para entrega','delivery.next_stop':'Próxima parada','delivery.completed':'Conclusão da entrega','delivery.failed':'Ocorrência'};
function parseRelay(raw:unknown,id:string):Result|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Record<string,unknown>,d=v.delivery as Record<string,unknown>|undefined,s=v.sample as Record<string,unknown>|undefined;
 if(v.ok!==true||v.readOnly!==true||v.whatsappVerified!==false||v.diagnosticScope!=='entregas_to_site_only'||d?.id!==id||!s||typeof s.incomplete!=='boolean'||!Array.isArray(v.events)||v.events.length>50)return null;
 const rows:RelayRow[]=[];
 for(const e of v.events){
  if(!e||typeof e!=='object'||typeof e.eventType!=='string'||typeof e.status!=='string')return null;
  const state=e.status==='sent'?'Aceite do Site':e.status==='pending'||e.status==='processing'?'Pendente na ponte':e.status==='failed'||e.status==='dead_letter'?'Falha registrada na ponte':'Estado não aferido';
  rows.push({event:eventNames[e.eventType]||'Evento logístico',state,at:typeof e.occurredAt==='string'&&Number.isFinite(Date.parse(e.occurredAt))?e.occurredAt:null});
 }
 return {kind:'site_relay',rows,limited:s.incomplete};
}
function HistoryContent({delivery,uid}:{delivery:Delivery;uid:string}){
 const router=useRouter(),kind=orderAuditKind(delivery),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),lock=useRef(false);
 const inspect=async()=>{
  if(lock.current||kind==='unsupported')return;
  lock.current=true;setBusy(true);setError(false);
  try{
   const id=encodeURIComponent(delivery.id);
   const raw=await readOwnerDiagnostic(uid,kind==='manual'?'/api/integration/messaging-diagnostics?scope=order&deliveryId='+id:'/api/integration/diagnostic/message-trace?id='+id);
   const parsed=kind==='manual'?parseOrderAudit(raw,delivery.id):null;
   const next:Result|null=kind==='manual'?(parsed?{kind:'manual',audit:parsed}:null):parseRelay(raw,delivery.id);
   if(!next)throw Error('invalid audit');
   setResult(next);
  }catch{setError(true);}finally{lock.current=false;setBusy(false);}
 };
 return <div className="space-y-3">
  <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3"><p className="flex items-center gap-2 text-xs font-black"><MessageCircle size={18} className="text-sky-300"/> {deliveryReferenceLabel(delivery)}</p><p className="mt-1 text-xs text-zinc-400">{deliveryChannelLabel(delivery)} · {orderConsent(delivery)}</p><button type="button" disabled={busy||kind==='unsupported'} onClick={()=>void inspect()} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs font-bold text-sky-200 disabled:opacity-50"><RefreshCw size={16} className={busy?'animate-spin':''}/>{busy?'Consultando…':'Consultar histórico'}</button></section>
  {error&&<p role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[.06] p-3 text-xs text-amber-200">Consulta indisponível. {result?'Exibindo a evidência anterior, não uma confirmação atual. ':''}Não reenviar com base nessa ausência de resposta.</p>}
  {!result&&!error&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">{kind==='unsupported'?'Auditoria não disponível para esta origem.':'Consulta somente leitura, vinculada à identidade inteira do pedido.'}</p>}
  {result?.kind==='manual'&&<MessageHistoryView audit={result.audit} context={{reference:deliveryReferenceLabel(delivery),origin:deliveryChannelLabel(delivery),consent:orderConsent(delivery)}}/>}
  {result?.kind==='site_relay'&&<section className="space-y-2"><div className="rounded-xl border border-sky-500/20 bg-sky-500/[.06] p-3"><p className="text-xs font-black text-sky-200">Eventos Entregas → Site</p><p className="mt-1 text-xs text-zinc-400">O aceite do Site não comprova envio, entrega ou leitura no WhatsApp. A auditoria de mensagens do Site permanece na sua autoridade.</p></div>{result.rows.length?result.rows.map((r,i)=><div key={i} className="rounded-xl border border-zinc-800 p-3"><p className="text-xs font-bold">{r.event}</p><p className="mt-1 text-[11px] text-zinc-400">{r.state} · {r.at?new Date(r.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Horário não aferido'}</p></div>):<p className="text-xs text-zinc-400">Nenhum evento retornado na amostra.</p>}{result.limited&&<p className="text-xs text-amber-200">Amostra limitada; histórico incompleto.</p>}</section>}
  <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(delivery.id),true))} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-zinc-800 px-3 text-xs font-bold"><ShieldCheck size={16} className="text-sky-300"/> Consultar pedido vinculado <ChevronRight size={16} className="ml-auto"/></button>
 </div>;
}
function Content(){
 const id=useSearchParams().get('id'),delivery=useAppStore(s=>s.deliveries.find(d=>d.id===id)),uid=useAppStore(s=>s.user?.uid);
 return <main className="dfl-page mx-auto max-w-2xl"><PageHeader title="Histórico de comunicação" subtitle="Mensagens e evidências por pedido" to="/mais/comunicacao" tone="sky"/>{uid&&isSuperadminUid(uid)&&delivery?<HistoryContent key={uid+':'+delivery.id+':'+orderAuditKind(delivery)} uid={uid} delivery={delivery}/>:<p className="rounded-xl border border-zinc-800 p-4 text-xs text-zinc-400">Pedido não localizado no escopo autorizado.</p>}</main>;
}
export default function OrderCommunicationPage(){return <Suspense fallback={<p role="status" className="p-4 text-xs text-zinc-400">Preparando histórico…</p>}><Content/></Suspense>;}
