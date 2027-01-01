import 'server-only';
import {adminDb} from './admin';
import {reconcileReverseTrackingOutbox} from './reverseReconciler';
import {drainReverseIntegrationEventIds} from './reverseRelay';

import {resolveSiteOriginTerminal} from './siteTerminalAuthority';
import {exactTerminalAck} from './reverseOutboxRepository';
export {exactTerminalAck};

export async function resolveTerminalSync(id:string,expectedCompletedAt:string){
 const ref=adminDb.collection('deliveries').doc(id);
 const initial=(await ref.get()).data();
 if(!initial||initial.source_system!=='dfl_site'||initial.completed!==true||initial.completed_at!==expectedCompletedAt||/cancel/i.test(String(initial.site_order_status||'')))return {status:'changed',message:'Pedido mudou. Atualize os dados antes de tentar novamente.'};
 if(initial.site_completion_sync_pending===false)return {status:'resolved',message:'Baixa já conciliada pelo servidor.'};
 if(initial.site_completion_sync_pending!==true)return {status:'blocked',message:'Registro sem obrigação terminal confirmada. Revise o pedido.'};
 if(initial.operational_completion_source==='dfl_site'){
  const resolved=await resolveSiteOriginTerminal(id,expectedCompletedAt);
  return resolved ? {status:'resolved',message:'Conclusão do Site comprovada no recibo original. Nenhuma baixa ou mensagem foi repetida.'} : {status:'blocked',message:'Conclusão do Site sem recibo canônico comprovado. Nenhuma baixa foi repetida.'};
 }
 const result=await reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,deliveryId:id,terminalOnly:true});
 const ids=result.eventIds.filter(eventId=>eventId.startsWith('evt-v1__delivery.completed__'+encodeURIComponent(id)+'__terminal-r18-'));
 if(ids.length!==1)return {status:'blocked',message:'Evento terminal não identificado com segurança. Nenhuma baixa foi repetida.'};
 const eventId=ids[0];
 const eventRef=adminDb.collection('integration_outbox').doc(encodeURIComponent(eventId));
 // A identidade terminal R18 só é marcada sent após ACK explícito do Site.
 const recovered=await adminDb.runTransaction(async tx=>{
  const [delivery,event]=await Promise.all([tx.get(ref),tx.get(eventRef)]);
  const d=delivery.data(),e=event.data();
  if(!d||!e||d.completed_at!==expectedCompletedAt||!exactTerminalAck(e,id,d,eventId))return false;
  const now=new Date().toISOString();
  tx.update(ref,{site_completion_sync_pending:false,site_completion_synced_at:e.processed_at,updated_at:now});
  return true;
 });
 if(recovered)return {status:'resolved',message:'Confirmação anterior recuperada, sem reenviar o evento.'};
 const beforeRelay=(await ref.get()).data();
 if(!beforeRelay||beforeRelay.completed_at!==expectedCompletedAt||beforeRelay.completed!==true||beforeRelay.external_order_id!==initial.external_order_id||beforeRelay.site_completion_sync_pending!==true||/cancel/i.test(String(beforeRelay.site_order_status||'')))return {status:'changed',message:'Pedido mudou durante a conferência. Atualize e revise.'};
 const relay=await drainReverseIntegrationEventIds(ids,{respectBackoff:true,recoverTerminalObligation:true,expectedTerminal:{deliveryId:id,completedAt:expectedCompletedAt}});
 const current=(await ref.get()).data();
 if(current?.completed_at===expectedCompletedAt&&current.site_completion_sync_pending===false)return {status:'resolved',message:'Site confirmou a baixa. Nenhuma entrega foi repetida.'};
 return {status:'pending',message:relay.inFlight?'Sincronização em processamento. O alerta permanece até a confirmação.':'Site ainda não confirmou. A fila mantém as tentativas e a proteção contra duplicação.'};
}
