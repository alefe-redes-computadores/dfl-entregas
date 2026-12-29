'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarClock, CheckCircle2, RotateCcw, Truck, MessageCircle } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { isSyntheticOperationalRoute } from '@/lib/operational-time';
import { isSuperadminUid } from '@/lib/access/roles';
import { HmlRelayButton } from '@/components/hml/HmlRelayButton';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { deliveryAttemptLabel } from '@/lib/delivery-attempts';
import { currentRedeliveryRequest, decideRedelivery } from '@/lib/operation/redelivery-request';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { deliveryCommercialNumber } from '@/lib/delivery-presentation';
import { CustomerReturnSheet } from '@/components/operation/CustomerReturnSheet';
import { acceptManualFee, destinationPatch, pointLink, registerCustomerReturn } from '@/lib/operation/redelivery-destination';
import { RedeliveryRequestPanel } from '@/components/operation/RedeliveryRequestPanel';
import { closeRedelivery, hasPendingRefund, needsRedeliveryDecision, settlePendingRefund, type RefundMethod } from '@/lib/operation/redelivery-closure';
import { settleCancellationRefund } from '@/lib/operation/order-cancellation';
import { PendingRefunds } from '@/components/operation/PendingRefunds';
import { RedeliveryClosureForm } from '@/components/operation/RedeliveryClosureForm';
import { RedeliveryContact } from '@/components/operation/RedeliveryContact';
import { redeliveryMessage } from '@/lib/operation/redelivery-message';
import { PageHeader } from '@/components/layout/PageHeader';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';

/** Owner-controlled retry queue. Moving a delivery never completes it or charges the customer. */
export default function DeliveryReturnsPage(){
  const router=useRouter();
  const deliveries=useAppStore(s=>s.deliveries);
  const routes=useAppStore(s=>s.routes);
  const customers=useAppStore(s=>s.customers);
  const updateDelivery=useAppStore(s=>s.updateDelivery);
  const user=useAppStore(s=>s.user);
  const initData=useAppStore(state=>state.initData);
  const [refreshing,setRefreshing]=useState(false);
  const [chosen,setChosen]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState<string|null>(null);
  const [updating,setUpdating]=useState<string|null>(null);
  const [confirmId,setConfirmId]=useState<string|null>(null);
  const [reinserting,setReinserting]=useState<string|null>(null);
  const pending=useMemo(()=>deliveries.filter(needsRedeliveryDecision)
    .sort((a,b)=>(a.return_to_store?.at||'').localeCompare(b.return_to_store?.at||'')),[deliveries]);
  const openRoutes=routes.filter(r=>r.status==='aberta' && !isSyntheticOperationalRoute(r));
  // Pedido do cliente sem resposta, ou taxa sem aceite: a nova saída espera.
  const awaitingDecision=(item:(typeof pending)[number])=>{const request=currentRedeliveryRequest(item);return Boolean(request&&(request.status==='requested'||request.fee_state==='proposed'));};
  const failure=(e:unknown,fallback:string)=>['unavailable','deadline-exceeded','aborted','cancelled'].includes(String((e as {code?:string})?.code||''))
    ?'O servidor não confirmou. Confira o pedido antes de repetir.':e instanceof Error?e.message:fallback;
  // Sem conexão a decisão não é mostrada como feita: outro aparelho pode ter decidido antes.
  const online=()=>{if(typeof navigator==='undefined'||navigator.onLine!==false)return true;toast.warning('Sem conexão: a decisão não foi registrada. Tente de novo quando a internet voltar.');return false;};
  const onReinsert=async(id:string)=>{
    if(busy || confirmId!==id)return;
    const delivery=deliveries.find(x=>x.id===id);
    const newRoute=chosen[id];
    const target=routes.find(x=>x.id===newRoute && x.status==='aberta' && !isSyntheticOperationalRoute(x));
    if(!delivery || !isAwaitingRedelivery(delivery) || !target || target.id===delivery.route_id){
      toast.warning('Escolha outra rota operacional aberta.');return;
    }
    if(!online())return;
    setConfirmId(null);
    setReinserting(id);
    setBusy(id);
    try {
      await updateDelivery(id,{route_id:target.id,return_to_store:null},undefined,delivery.updated_at??null);
      toast.success('Pedido reinserido na nova rota, sem dar baixa.');
    }catch(e){toast.error(failure(e,'Não foi possível reinserir a entrega.'));}
    finally{setBusy(null);setReinserting(null);}
  };
  // Decisão e dinheiro só gravam sobre a versão que está na tela: outro aparelho não é sobrescrito.
  const onDecide=async(id:string,choice:{decision:'confirmed'|'declined';feeCents?:number|null})=>{
    const delivery=deliveries.find(x=>x.id===id);
    if(busy||!delivery||!online())return;
    setBusy(id);
    try{
      const at=new Date().toISOString(),decided=decideRedelivery(delivery,choice,at);
      // Confirmado: o ponto e a referência passam a valer em card, mapas e cópia de rota; o anterior fica guardado.
      const destination=choice.decision==='confirmed'?destinationPatch(delivery,{mapsLink:decided.location?pointLink(decided.location):'',reference:decided.reference},decided.channel||'site',at):null;
      await updateDelivery(id,{...destination,redelivery_request:decided},undefined,delivery.updated_at??null);
      toast.success(choice.decision==='declined'?'Pedido do cliente recusado.':choice.feeCents?'Taxa proposta. A saída espera o aceite do cliente.':'Nova tentativa confirmada, sem cobrança.');
    }catch(e){toast.error(failure(e,'Não foi possível registrar a decisão.'));}
    finally{setBusy(null);}
  };
  const onAccepted=async(id:string)=>{
    const delivery=deliveries.find(x=>x.id===id);
    if(busy||!delivery||!online())return;
    setBusy(id);
    try{await updateDelivery(id,{redelivery_request:acceptManualFee(delivery)},undefined,delivery.updated_at??null);toast.success('Aceite registrado. A taxa será cobrada na entrega.');}
    catch(e){toast.error(failure(e,'Não foi possível registrar o aceite.'));}
    finally{setBusy(null);}
  };
  const onReturnInfo=async(id:string,input:Parameters<typeof registerCustomerReturn>[1])=>{
    const delivery=deliveries.find(x=>x.id===id);
    if(busy||!delivery||!online())return;
    setBusy(id);
    try{await updateDelivery(id,registerCustomerReturn(delivery,input,new Date().toISOString()),undefined,delivery.updated_at??null);toast.success('Informações atualizadas no pedido.');setUpdating(null);}
    catch(e){toast.error(failure(e,'Não foi possível salvar a atualização.'));}
    finally{setBusy(null);}
  };
  const onClose=async(id:string,input:Parameters<typeof closeRedelivery>[1])=>{
    const delivery=deliveries.find(x=>x.id===id);
    if(busy||!delivery||!online())return;
    setBusy(id);
    try{
      await updateDelivery(id,closeRedelivery(delivery,input,new Date().toISOString()),undefined,delivery.updated_at??null);
      toast.success('Retorno encerrado. O pagamento original continua no histórico.');
    }catch(e){toast.error(failure(e,'Não foi possível encerrar.'));}
    finally{setBusy(null);}
  };
  const onSettle=async(id:string,refund:{amountCents:number;method:RefundMethod})=>{
    const delivery=deliveries.find(x=>x.id===id);
    if(busy||!delivery||!online())return;
    setBusy(id);
    try{
      await updateDelivery(id,delivery.order_cancellation?.settlement==='refund_pending'?settleCancellationRefund(delivery,refund,new Date().toISOString()):settlePendingRefund(delivery,refund,new Date().toISOString()),undefined,delivery.updated_at??null);
      toast.success('Devolução registrada.');
    }catch(e){toast.error(failure(e,'Não foi possível registrar a devolução.'));}
    finally{setBusy(null);}
  };
  // A resposta do cliente chega ao servidor; a tela só a recebe quando busca de novo.
  const waitingCustomer=pending.some(item=>currentRedeliveryRequest(item)?.fee_state==='proposed');
  const refresh=async()=>{setRefreshing(true);try{await initData();}catch{toast.error('Não foi possível buscar agora. Confira a conexão.');}finally{setRefreshing(false);}};
  const confirmDelivery=confirmId ? deliveries.find(x=>x.id===confirmId) : undefined;
  const confirmTarget=confirmId ? openRoutes.find(x=>x.id===chosen[confirmId]) : undefined;
  if (!isSuperadminUid(user?.uid)) return <main className="dfl-page p-5 text-sm text-zinc-400">Esta fila operacional exige autorização do proprietário.</main>;
  return <main className="dfl-page mx-auto max-w-3xl space-y-4 pb-28">
    <PageHeader title="Retornos à loja" subtitle="Gerencie novas tentativas de entrega." to="/entregas" />
    <HmlRelayButton uid={user?.uid}/>
    {pending.length>0&&<section aria-live="polite" className="flex items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4"><AlertTriangle className="text-amber-300" size={24}/><div><b className="text-xl tabular-nums">{pending.length}</b><p className="text-xs text-zinc-400">pendência{pending.length===1?'':'s'} para replanejar; permanecem visíveis após o expediente</p></div></section>}
    {waitingCustomer&&<button type="button" disabled={refreshing} onClick={()=>void refresh()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/30 px-3 text-xs font-bold text-sky-200 disabled:opacity-50"><RotateCcw size={15} className={refreshing?'animate-spin motion-reduce:animate-none':''} aria-hidden="true"/>{refreshing?'Buscando respostas…':'Ver se o cliente já respondeu'}</button>}
    {pending.map(item=>{const returned=item.return_to_store!;const customer=customers.find(c=>c.id===item.customer_id);const lastRoute=routes.find(r=>r.id===returned.route_id);return <article key={item.id} className="space-y-3 rounded-[24px] border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="flex items-start gap-3"><RotateCcw size={20} className="mt-1 shrink-0 text-amber-300"/><div className="min-w-0"><h2 className="font-black text-zinc-100">{item.customer_name||customer?.name||'Cliente'}</h2><p className="text-xs text-zinc-400">{item.address_string||customer?.address||'Endereço não informado'}</p><p className="mt-1 text-xs text-amber-200">{deliveryAttemptLabel(returned.reason)} · {lastRoute?.name||'Rota de origem'}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500"><CalendarClock size={12}/>{new Date(returned.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</p></div></div>
      {/* Mostra a mensagem antes; nada é enviado pelo app. */}
      {(()=>{const digits=String(item.phone||customer?.phone||'').replace(/\D/g,'');return digits.length>=10?<RedeliveryContact key={`${currentRedeliveryRequest(item)?.status||'-'}:${currentRedeliveryRequest(item)?.fee_state||'-'}`} digits={digits} message={redeliveryMessage(item,customer?.name)}/>:null;})()}
      {currentRedeliveryRequest(item)&&<RedeliveryRequestPanel request={currentRedeliveryRequest(item)!} disabled={busy!==null} onDecide={choice=>void onDecide(item.id,choice)} onAccepted={()=>void onAccepted(item.id)}/>}
      <button type="button" disabled={busy!==null} onClick={()=>setUpdating(item.id)} className="flex min-h-11 w-full items-center justify-center gap-2 text-xs font-bold text-sky-300 disabled:opacity-40"><MessageCircle size={15} aria-hidden="true"/>Atualizar informações do cliente</button>
      <div className="space-y-2">
        {busy===item.id&&reinserting!==item.id&&<p role="status" className="text-xs font-semibold text-amber-300">Aguardando a confirmação do servidor…</p>}
        <p className="text-xs font-semibold text-zinc-300">Nova rota para tentativa real</p>
        <PremiumChoicePicker label="Nova rota para reentrega" value={chosen[item.id]||''} disabled={busy!==null} onChange={value=>setChosen(old=>({...old,[item.id]:value}))} options={[{value:'',label:'Selecione uma rota aberta'},...openRoutes.filter(r=>r.id!==item.route_id).map(r=>({value:r.id,label:r.name}))]} />
      </div>
      <button type="button" disabled={Boolean(busy)||!chosen[item.id]||awaitingDecision(item)} onClick={()=>setConfirmId(item.id)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40"><Truck size={17}/>{reinserting===item.id?'Reinserindo…':'Reinserir na rota selecionada'}</button>
      <RedeliveryClosureForm delivery={item} disabled={busy!==null} onClose={input=>void onClose(item.id,input)}/>
    </article>})}
    <PendingRefunds items={deliveries.filter(hasPendingRefund)} disabled={busy!==null} onSettle={(id,refund)=>void onSettle(id,refund)}/>
    {confirmId&&<div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-3 pb-[calc(env(safe-area-inset-bottom)+.75rem)] backdrop-blur-sm sm:items-center"
      onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setConfirmId(null);}}
      onKeyDown={event=>{if(event.key==='Escape'&&!busy){event.stopPropagation();setConfirmId(null);}}}>
      <section role="dialog" aria-modal="true" aria-labelledby="r73-return-title" className="w-full max-w-md space-y-4 rounded-[24px] border border-amber-400/30 bg-zinc-950 p-5 shadow-2xl">
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500/10 text-amber-300"><RotateCcw size={22}/></span><div><p className="text-[11px] font-black text-amber-300">Conferência da operação</p><h2 id="r73-return-title" className="text-base font-black text-zinc-100">Reinserir na rota?</h2></div></div>
        <p className="text-xs leading-relaxed text-zinc-300">{confirmDelivery?.customer_name||'Pedido'} será reinserido em <strong className="text-amber-200">{confirmTarget?.name||'rota não disponível'}</strong>. A operação não marca entrega concluída, não cria nova venda{confirmDelivery&&currentRedeliveryRequest(confirmDelivery)?.fee_state==='accepted'?'. A taxa aceita pelo cliente deve ser cobrada na entrega.':' e não cobra o cliente.'}</p>
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-[11px] text-zinc-400">Confira a rota antes de confirmar. Se a seleção mudou, cancele e escolha novamente.</p>
        <div className="grid grid-cols-2 gap-2"><button type="button" autoFocus disabled={Boolean(busy)} onClick={()=>setConfirmId(null)} className="min-h-12 rounded-xl border border-zinc-700 px-3 text-xs font-bold text-zinc-200">Cancelar</button><button type="button" disabled={Boolean(busy)||!confirmTarget||!confirmDelivery||confirmTarget.id===confirmDelivery.route_id} onClick={()=>void onReinsert(confirmId)} className="min-h-12 rounded-xl bg-emerald-400 px-3 text-xs font-black text-zinc-950 disabled:opacity-40">Confirmar rota</button></div>
      </section>
    </div>}
    {!pending.length&&<div role="status" className="flex flex-col items-center gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-9 text-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><CheckCircle2 size={24}/></span><p className="mt-1 text-sm font-black text-zinc-100">Tudo em dia</p><p className="text-xs text-zinc-500">Nenhum pedido aguardando nova tentativa. As tentativas anteriores ficam no histórico dos pedidos.</p></div>}
    {updating&&deliveries.find(x=>x.id===updating)&&(()=>{const target=deliveries.find(x=>x.id===updating)!;const ref=(d:typeof target)=>{const code=deliveryCommercialNumber(d).replace(/^#/,'');return code?'o pedido #'+code:'o pedido de '+(d.address_string||'endereço não informado');};const others=target.customer_id?deliveries.filter(x=>x.id!==target.id&&x.customer_id===target.customer_id&&!x.completed&&!x.operational_dismissed_at&&!isCancelledSiteDelivery(x)).map(ref):[];return <CustomerReturnSheet orderLabel={ref(target)} otherActive={others} name={target.customer_name||'Cliente'} hasRequest={Boolean(currentRedeliveryRequest(target))} saving={busy===updating} onClose={()=>setUpdating(null)} onSave={input=>void onReturnInfo(updating,input)}/>;})()}
  </main>;
}
