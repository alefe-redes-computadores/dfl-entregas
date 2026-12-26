import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { toast as sonnerToast } from 'sonner';

type ToastData = Parameters<typeof sonnerToast.success>[1];
type ToastMessage = Parameters<typeof sonnerToast.success>[0];

const stableId = (kind: string, message: ToastMessage, data?: ToastData) =>
  data?.id ?? `dfl-toast:${kind}:${typeof message === 'string' ? message : 'content'}`;

const pulse = (type: NotificationType) => {
  if (!Capacitor.isNativePlatform()) return;
  try { void Haptics.notification({ type }).catch(() => undefined); } catch { /* feedback tátil não pode alterar o resultado da gravação */ }
};

// Terminal acknowledgements must not remain stuck under a touch-generated hover.
const terminalTimers=new Map<string|number,ReturnType<typeof setTimeout>>();
function clearTerminalTimer(id:string|number){
 const timer=terminalTimers.get(id);
 if(timer!==undefined)clearTimeout(timer);
 terminalTimers.delete(id);
}
/** Erro cru do Firebase (em inglês) nunca chega à pessoa: vira frase de operação. Texto próprio do app passa intacto. */
export function humanFeedback<T>(message:T):T|string{
 if(typeof message!=='string')return message;
 if(/insufficient permissions|permission-denied|PERMISSION_DENIED/i.test(message))return 'Esta conta não tem permissão para essa ação.';
 if(/client is offline|unavailable|network-request-failed|Failed to fetch|deadline-exceeded/i.test(message))return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
 if(/requires-recent-login|user-token-expired|unauthenticated/i.test(message))return 'Entre novamente na conta para continuar.';
 if(/quota|resource-exhausted/i.test(message))return 'O serviço está ocupado agora. Tente de novo em alguns minutos.';
 if(/FirebaseError|^Firebase:/.test(message))return 'Não foi possível concluir. Tente de novo.';
 return message;
}
function present(kind:string,method:typeof sonnerToast.success,message:ToastMessage,data?:ToastData){
 message=humanFeedback(message) as ToastMessage;
 const id=stableId(kind,message,data);
 clearTerminalTimer(id);
 if(kind==='loading')return method(message,{...data,id});
 // Preserve complete textual feedback outside the fixed toast envelope.
 const description=typeof data?.description==='string'?data.description:'';
 if(feedbackOwner&&typeof message==='string'&&(message.length>42||description.length>55)){
  const snapshot:FeedbackDetail={owner:feedbackOwner,title:message,summary:description,rows:[]};
  rememberFeedback(snapshot);
  if(!data?.action&&!data?.cancel)data={...data,description:undefined,action:{label:'Detalhes',onClick:()=>openFeedbackDetail(snapshot)}};
 }
 const actionable=Boolean(data?.action||data?.cancel);
 const defaultMs=kind==='success'?2200:kind==='info'||kind==='message'?2800:kind==='warning'?4200:5000;
 const requested=typeof data?.duration==='number'&&Number.isFinite(data.duration)?data.duration:defaultMs;
 // Every terminal acknowledgement is bounded, even if a caller passes Infinity.
 // Preserve explicit short confirmations (copy / pin) and a usable action window.
 const duration=Math.min(actionable?12000:kind==='success'||kind==='info'||kind==='message'?4000:8000,Math.max(actionable?6500:1800,requested));
 const result=method(message,{...data,id,duration,
  onDismiss:(item)=>{clearTerminalTimer(id);data?.onDismiss?.(item);},
  onAutoClose:(item)=>{clearTerminalTimer(id);data?.onAutoClose?.(item);}
 });
 if(Number.isFinite(duration)&&typeof window!=='undefined'){
  const timer=setTimeout(()=>{if(terminalTimers.get(id)!==timer)return;terminalTimers.delete(id);sonnerToast.dismiss(id);},duration+150);
  terminalTimers.set(id,timer);
 }
 return result;
}
const lastPulse=new Map<string,number>();
const feedback = (
  kind: string,
  type: NotificationType,
  method: typeof sonnerToast.success,
) => (message: ToastMessage, data?: ToastData) => {
  const id=stableId(kind,message,data),key=kind+':'+String(id),now=Date.now();
  for(const [old,at] of lastPulse)if(now-at>1800)lastPulse.delete(old);
  if(!lastPulse.has(key))pulse(type);
  lastPulse.set(key,now);
  return present(kind,method,message,data);
};

const quiet = (
  kind: string,
  method: typeof sonnerToast.success,
) => (message: ToastMessage, data?: ToastData) =>
  present(kind,method,message,data);

export const toast = {
  success: feedback('success', NotificationType.Success, sonnerToast.success),
  error: feedback('error', NotificationType.Error, sonnerToast.error),
  warning: feedback('warning', NotificationType.Warning, sonnerToast.warning),
  info: quiet('info', sonnerToast.info),
  message: quiet('message', sonnerToast.message),
  loading: quiet('loading', sonnerToast.loading),
  dismiss: (id?:string|number)=>{if(id===undefined){for(const key of terminalTimers.keys())clearTerminalTimer(key);}else clearTerminalTimer(id);return sonnerToast.dismiss(id);},
};

/** A single short-lived confirmation per route, counting only server-confirmed stops. */
const stopFeedback = new Map<string, { at: number; stops: Set<string>; action: 'pin' | 'unpin' | 'move' }>();
export function confirmRouteStopFeedback(routeId: string, stopId: string, action: 'pin' | 'unpin' | 'move') {
  const now = Date.now();
  for (const [key, value] of stopFeedback) if (now - value.at > 1800) stopFeedback.delete(key);
  const previous = stopFeedback.get(routeId);
  const stops = previous?.action === action ? previous.stops : new Set<string>();
  stops.add(stopId);
  stopFeedback.set(routeId, { at: now, stops, action });
  const count = stops.size;
  const message = action === 'move' ? (count === 1 ? 'Parada movida.' : 'Ordem da rota atualizada.')
    : action === 'pin' ? (count === 1 ? 'Parada fixada.' : count + ' paradas fixadas.')
    : (count === 1 ? 'Parada desfixada.' : count + ' paradas desfixadas.');
  if (!previous || previous.action !== action) pulse(NotificationType.Success);
  present('success',sonnerToast.success,message,{id:'dfl-stop-feedback:'+routeId,duration: 1800});
}

/** Cada cópia confirmada é uma ação distinta. O toast é reaproveitado, mas o feedback tátil não é suprimido por texto repetido. */
export function confirmClipboardFeedback(message: string) {
  pulse(NotificationType.Success);
  present('success',sonnerToast.success,message,{id:'dfl-clipboard-feedback',duration: 1800});
}

/** Ephemeral details only: never persist error objects, payloads or customer data. */
export const FEEDBACK_DETAILS_EVENT='dfl:operational-feedback-details';
export type FeedbackDetail={owner:string;title:string;summary:string;rows:readonly {label:string;detail:string}[]};
export const FEEDBACK_HISTORY_EVENT='dfl:operational-feedback-history';
let feedbackOwner:string|null=null;
let recentFeedback:readonly FeedbackDetail[]=[];
function notifyFeedbackHistory(){if(typeof window!=='undefined')window.dispatchEvent(new Event(FEEDBACK_HISTORY_EVENT));}
export function setFeedbackOwner(owner:string|null){if(owner!==feedbackOwner){feedbackOwner=owner;recentFeedback=[];notifyFeedbackHistory();}}
export function readFeedbackDetails(owner:string|null|undefined):readonly FeedbackDetail[]{return owner&&owner===feedbackOwner?recentFeedback:[];}
function rememberFeedback(detail:FeedbackDetail){
 if(!feedbackOwner||detail.owner!==feedbackOwner)return;
 const key=JSON.stringify([detail.title,detail.summary,detail.rows]);
 recentFeedback=[detail,...recentFeedback.filter(item=>JSON.stringify([item.title,item.summary,item.rows])!==key)].slice(0,20);
 notifyFeedbackHistory();
}
export function openFeedbackDetail(detail:FeedbackDetail){
 if(typeof window!=='undefined'&&feedbackOwner&&detail.owner===feedbackOwner)window.dispatchEvent(new CustomEvent(FEEDBACK_DETAILS_EVENT,{detail}));
}
export function operationalErrorExplanation(error:unknown):string{
 const code=typeof error==='object'&&error&&'code' in error&&typeof error.code==='string'?error.code.replace(/^firestore\//,''):'';
 switch(code){
 case 'permission-denied':return 'O servidor recusou a gravação. Confira o acesso.';
 case 'unauthenticated':return 'Sessão não autorizada. Confira o acesso e o estado do registro.';
 case 'not-found':return 'Registro vinculado não encontrado. Atualize os dados antes de repetir.';
 case 'unavailable':return 'Servidor temporariamente indisponível. Confira o estado antes de repetir.';
 case 'deadline-exceeded':return 'Tempo de confirmação excedido. Confira se a gravação ocorreu antes de repetir.';
 case 'aborted':return 'Operação interrompida. Confira o estado atual antes de repetir.';
 default:return 'A confirmação não foi obtida. Confira o registro antes de repetir.';
 }
}
/** Mensagem própria do app segue como está; erro técnico (com código, em inglês) vira explicação em português. */
export function readableError(error:unknown,fallback:string):string{
 if(!(error instanceof Error)||!error.message)return fallback;
 const code='code' in error&&typeof error.code==='string'?error.code.replace(/^firestore\//,''):'';
 if(['permission-denied','unauthenticated','not-found','unavailable','deadline-exceeded','aborted'].includes(code))return operationalErrorExplanation(error);
 return code||/insufficient permissions|failed to fetch|network ?error|firebase|firestore/i.test(error.message)?fallback:error.message;
}
export function feedbackWithDetails(kind:'error'|'warning'|'success'|'info',title:string,detail:FeedbackDetail,data?:ToastData){
 const {owner,summary,rows}=detail;
 const snapshot:FeedbackDetail={owner,title:detail.title,summary,rows:rows.map(r=>({label:r.label,detail:r.detail}))};
 rememberFeedback(snapshot);
 return toast[kind](title,{...data,action:{label:'Detalhes',onClick:()=>openFeedbackDetail(snapshot)}});
}
/** Count only confirmed writes. A rejected/uncertain promise never proves the remote state. */
export function batchCompletionFeedback(total:number,confirmed:number){
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(confirmed)||total<1||confirmed<0||confirmed>total)throw Error('Invalid batch counts');
 const unconfirmed=total-confirmed;
 return {confirmed,unconfirmed,kind:unconfirmed?'error':'success',title:unconfirmed?(confirmed?confirmed+' '+(confirmed===1?'confirmada':'confirmadas')+' · '+unconfirmed+' sem confirmação':unconfirmed+' '+(unconfirmed===1?'entrega':'entregas')+' sem confirmação'):(total===1?'Entrega concluída.':total+' entregas concluídas na parada.')};
}
