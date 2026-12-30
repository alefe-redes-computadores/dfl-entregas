// components/routes/RouteDepartureChecklist.tsx
'use client';

import { destinationNeedsCheck, resolveDestination } from '@/lib/operation/destination-authority';
import { useAppStore } from '@/store/useAppStore';
import { departureStopRisks, departureWaitFacts } from '@/lib/operation/ligeiro-signals';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { LigeiroBriefing, type LigeiroBriefingItem } from '@/components/assistant/LigeiroBriefing';
import { amountBR } from '@/lib/format-money';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { AlertTriangle, CheckCircle2, ChevronRight, Circle, LoaderCircle, Lock, Wallet, X } from 'lucide-react';
import type { Customer, Delivery, Route } from '@/types';
import { deliveryCustomerCharge } from '@/lib/delivery-finance';
import { retryAttemptLabel } from '@/lib/delivery-attempts';
import { routeMoneySummary } from '@/lib/operation/route-money-summary';
import { isSitePixAwaitingAdvance } from '@/lib/integration/site-order';
import { RouteMoneyTotals } from '@/components/routes/RouteMoneyPanel';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { RouteSequenceLine } from '@/components/routes/RouteSequenceLine';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { groupDeliveriesByStop, deliveryStopKey, stopNumberMap } from '@/lib/route-stops';
import { ChangeNotesPlan } from '@/components/routes/ChangeNotesPlan';
import { CashChangeCalculator } from '@/components/routes/CashChangeCalculator';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { departureStopSummary } from '@/lib/operation/departure-stop-summary';
import { aggregateRouteBeverages } from '@/lib/operation/route-beverage-checklist';
import { SiteOrderSnapshot } from '@/components/home/SiteOrderSnapshot';
import { departureManifest,departureTaskKeys,pendingPreparationReviews,departureTaskFingerprints,matchingDepartureTasks,taskContextFingerprint,departureDraftVersion,requiresContextualDepartureInstructions,type DepartureDraftVersion,type DepartureTaskReceipts } from '@/lib/operation/route-departure-readiness';
import { deriveDeliveryPaymentState } from '@/lib/delivery-finance';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

type Props = {
  route: Route;
  deliveries: Delivery[];
  getCustomerById: (id?: string) => Customer | undefined;
  isPrivacyMode?: boolean;
  ifoodConfirmationMode?: 'store' | 'motoboy';
  busy?: boolean;
  onClose: () => void;
  onConfirm: (signature:string) => void | Promise<void>;
  onPrepare?: (signature:string) => void | Promise<void>;
  onSavePartial?: (expected:DepartureDraftVersion, receipts:DepartureTaskReceipts) => void | Promise<void>;
};

export function RouteDepartureChecklist({
  route,
  deliveries:allDeliveries,
  getCustomerById,
  isPrivacyMode = false,
  ifoodConfirmationMode = 'store',
  busy = false,
  onClose,
  onConfirm,
  onPrepare,
  onSavePartial,
}: Props) {
  const { active: deliveries, signature, ready } = useMemo(
    () => departureManifest(route, allDeliveries), [route, allDeliveries],
  );
  const draftStorageKey = `dfl-departure-draft-v1:${route.id}`;
  const readStoredDraft = (): DepartureTaskReceipts | null => {
    if (typeof window === 'undefined' || !route.id || route.status !== 'aberta' || route.started_at || route.departure_time) return null;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const allowed = new Set(['packages', 'beverages', 'card', 'cash', 'instructions']);
      const clean: DepartureTaskReceipts = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (allowed.has(k) && typeof v === 'string' && v.length > 0) clean[k as keyof DepartureTaskReceipts] = v;
      }
      return Object.keys(clean).length ? clean : null;
    } catch { return null; }
  };
  const clearStoredDraft = () => {
    if (typeof window === 'undefined') return;
    try { window.sessionStorage.removeItem(draftStorageKey); } catch { /* ignore storage errors */ }
  };
  const [draft,setDraft]=useState<DepartureTaskReceipts|null>(()=>readStoredDraft());
  const draftVersion=useRef<DepartureDraftVersion|null>(null);
  const panelRef=useRef<HTMLDivElement>(null),closeRef=useRef<HTMLButtonElement>(null);
  const submitFlight=useRef(false);
  const [openTasks,setOpenTasks]=useState<Record<string,boolean>>({});
  const [submitMode,setSubmitMode]=useState<'prepare'|'depart'|'partial'|null>(null);

  useEffect(() => {
    if (route.status !== 'aberta' || route.started_at || route.departure_time) clearStoredDraft();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.status, route.started_at, route.departure_time, draftStorageKey]);

  const router=useRouter();
  const kitchenReviews=pendingPreparationReviews(deliveries);
  const revisionInFlight=deliveries.some(d=>d.site_commercial_revision_fence);
  const [busySeconds, setBusySeconds] = useState(0);
  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => { setPortalReady(true); }, []);
  const hasIfoodOrders = deliveries.some(item => item.origin === 'ifood');
  const driverConfirmsIfood = hasIfoodOrders && ifoodConfirmationMode === 'motoboy';

  useEffect(() => {
    if (!busy) {
      setBusySeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(
      () => setBusySeconds(Math.floor((Date.now() - startedAt) / 1000)),
      500,
    );
    return () => window.clearInterval(timer);
  }, [busy]);

  useOperationalDialog(panelRef,()=>{if(!busy&&!submitFlight.current)onClose();},{enabled:portalReady,priority:500,initialFocus:closeRef});

  const stopGroups = useMemo(() => groupDeliveriesByStop(deliveries), [deliveries]);
  const stopSummary = useMemo(() => departureStopSummary(stopGroups), [stopGroups]);
  // HF02: a parada é reconhecida pelo cliente; o bairro nunca ocupa o lugar do nome.
  const stopIdentity = (key: string) => {
    const orders = stopGroups.find(group => group.key === key)?.deliveries ?? [];
    const names = Array.from(new Set(orders.map(order => getCustomerById(order.customer_id)?.name || order.customer_name || '').filter(Boolean)));
    const address = orders[0]?.address_string || '';
    return {
      name: names.join(' · ') || 'Cliente não informado',
      neighborhood: canonicalizeOperationalAddress(address).neighborhood || '',
      address: address || 'Endereço não informado',
    };
  };
  const physicalStops = stopSummary.length;
  const stopRetry = (key: string) => (stopGroups.find(group => group.key === key)?.deliveries ?? []).map(retryAttemptLabel).find(Boolean) || '';
  const groupedStops = stopSummary.filter((item) => item.orderIds.length > 1);
  const checklist = useMemo(() => deliveries.map((delivery) => {
    const customer = getCustomerById(delivery.customer_id);
    return {
      id: delivery.id,
      name: customer?.name || delivery.customer_name || 'Cliente',
      drinks: delivery.drinks?.trim() || '',
      change:
        deriveDeliveryPaymentState(delivery) === 'collect_on_delivery' &&
        delivery.payment_method === 'dinheiro' &&
        delivery.change_for &&
        delivery.change_for > deliveryCustomerCharge(delivery)
          ? Math.max(0, delivery.change_for - deliveryCustomerCharge(delivery))
          : 0,
      missingAddress: !(delivery.address_string || customer?.address)?.trim(),
      missingConfirmation:
        delivery.origin === 'ifood' &&
        !orderConfirmationCode(delivery.confirmation_code),
    };
  }), [deliveries, getCustomerById]);

  const drinks = checklist.filter((item) => item.drinks);
  const beverageReview = useMemo(() => aggregateRouteBeverages(checklist.map(item => ({id:item.id,name:item.name,drinks:item.drinks}))),[checklist]);
  const change = checklist.filter((item) => item.change > 0);
  const warnings = checklist.filter(
    (item) => item.missingAddress || item.missingConfirmation,
  );
  const cashFlow = useMemo(
    () => routeCashFlow(deliveries, route.change_money, 'initial_fund_only'),
    [deliveries, route.change_money],
  );
  const requiredChange = cashFlow.requiredChange;
  const routeCash = cashFlow.initialCash;
  const routeCashShortage = cashFlow.plannedPixChange;
  // L12 — em qual parada o fundo separado deixa de cobrir, na mesma ordem de paradas da Home.
  const shortFrom=useMemo(()=>{if(!(cashFlow.plannedPixChange>0))return null;const ordered=groupDeliveriesByStop(deliveries).flatMap(stop=>stop.deliveries);const line=routeCashFlow(ordered,route.change_money,'initial_fund_only').changeAllocations.find(item=>item.pixChange>0);return ordered.find(item=>item.id===line?.id)?.customer_name?.trim()||null;},[cashFlow.plannedPixChange,deliveries,route.change_money]);
  const changeStops=useMemo(()=>{const ordered=groupDeliveriesByStop(deliveries).flatMap(stop=>stop.deliveries);const numbers=stopNumberMap(ordered);return routeCashFlow(ordered,route.change_money,'initial_fund_only').changeAllocations.flatMap(item=>{const order=ordered.find(d=>d.id===item.id);const changeCents=Math.round((item.cashChange+item.pixChange)*100);return order&&changeCents>0?[{stop:numbers.get(deliveryStopKey(order))||1,label:order.customer_name||getCustomerById(order.customer_id)?.name||'Cliente',changeCents}]:[];});},[deliveries,route.change_money,getCustomerById]);
  const storeDeliveries=useAppStore(state=>state.deliveries);
  const allStopRisks=useMemo(()=>departureStopRisks({orders:deliveries,history:storeDeliveries,phoneOf:d=>d.phone||(d.customer_id?getCustomerById(d.customer_id)?.phone:undefined),mapOf:d=>resolveDestination(d,d.customer_id?getCustomerById(d.customer_id):undefined).savedLink}),[deliveries,storeDeliveries,getCustomerById]);
  // AD12: destinos efetivos da rota, confirmados × a conferir (mesma autoridade das mensagens).
  const destinations=useMemo(()=>{const rows=groupDeliveriesByStop(deliveries).map(stop=>stop.deliveries[0]).map(d=>({d,state:resolveDestination(d,d.customer_id?getCustomerById(d.customer_id):undefined).state}));return {confirmed:rows.filter(row=>!destinationNeedsCheck(row.state)).length,pending:rows.filter(row=>destinationNeedsCheck(row.state))};},[deliveries,getCustomerById]);
  const unresolved=destinations.pending.length;
  const pixHold=deliveries.filter(isSitePixAwaitingAdvance);
  // O risco de endereço sem número já aparece na lista de destinos: não repetir o mesmo aviso.
  const stopRisks=allStopRisks.map(risk=>destinations.pending.some(row=>row.d.id===risk.id)?{...risk,reasons:risk.reasons.filter(reason=>reason!=='sem número nem ponto no mapa')}:risk).filter(risk=>risk.reasons.length);
  const openOrder=(id:string)=>{onClose();router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(id)));};
  const waitFacts=useMemo(()=>departureWaitFacts({routeId:route.id,orders:deliveries,deliveries:storeDeliveries,nowMs:Date.now()}),[route.id,deliveries,storeDeliveries]);
  const needsCard=deliveries.some(item=>deriveDeliveryPaymentState(item)==='collect_on_delivery'&&
    (item.payment_splits?.length?Boolean(deliverySplitStatus(item)?.valid&&deliverySplitStatus(item)?.cardCents):item.payment_method?.includes('cartao')));
  const taskKeys=departureTaskKeys({orders:deliveries.length,hasBeverages:drinks.length>0,hasCash:cashFlow.cashOrders.length>0||routeCash>0,needsCard});
  const taskRows={
    packages:{title:'Pedidos e embalagens',detail:deliveries.length+' '+(deliveries.length===1?'pedido':'pedidos')+' · '+physicalStops+' '+(physicalStops===1?'parada':'paradas')},
    beverages:{title:'Bebidas',detail:beverageReview.totalUnits+' '+(beverageReview.totalUnits===1?'unidade identificada':'unidades identificadas')+(beverageReview.unknown.length?' · conferir itens não identificados':'')},
    card:{title:'Máquina de cartão',detail:'Conferir equipamento e cobrança'},
    cash:{title:'Dinheiro e troco',detail:'Conferir os valores e a bag'},
    instructions:{title:'Destinos e instruções',detail:hasIfoodOrders?'Endereços, referências e códigos iFood':'Endereços e referências'},
  };
  const taskFingerprints=departureTaskFingerprints(route,deliveries);
  // The store receipt covers delivery facts, not mutable external customer/courier preferences.
  // Require contextual instructions again whenever these need independent verification.
  const contextualInstructions=requiresContextualDepartureInstructions(deliveries);
  if(contextualInstructions){
    taskFingerprints.instructions+=taskContextFingerprint([ifoodConfirmationMode,checklist.map(item=>[item.id,item.missingAddress]),deliveries.map(d=>getCustomerById(d.customer_id)?.address??null)]);
  }
  const savedTaskReceipts=route.departure_task_receipts??(ready?taskFingerprints:null);
  const checked=matchingDepartureTasks(taskFingerprints,draft??savedTaskReceipts,taskKeys);
  const reviewKeys=!ready&&savedTaskReceipts?taskKeys.filter(key=>savedTaskReceipts[key]!==taskFingerprints[key]):[];
  const pendingChanged=reviewKeys.filter(key=>!checked.includes(key));
  const done=taskKeys.filter(k=>checked.includes(k)).length;
  const complete=Boolean(route.status==='aberta'&&!route.started_at&&!route.departure_time&&signature&&taskKeys.length&&done===taskKeys.length);
  const submit=async(prepare:boolean)=>{
    if(busy||submitFlight.current||!complete||!signature)return;
    submitFlight.current=true;
    setSubmitMode(prepare?'prepare':'depart');
    try{
      if(prepare&&onPrepare){await onPrepare(signature);clearStoredDraft();}
      else if(!prepare){await onConfirm(signature);clearStoredDraft();}
    }
    finally{submitFlight.current=false;setSubmitMode(null);}
  };

  const partialReceipts:DepartureTaskReceipts={};
  for(const key of checked)if(key!=='instructions'||!contextualInstructions)partialReceipts[key]=taskFingerprints[key];
  const currentDraftVersion=departureDraftVersion(route);
  // A gravação da própria saída ou conferência não é uma mudança vinda de fora.
  const draftStale=!busy&&submitMode===null&&!route.started_at&&!route.departure_time&&draftVersion.current!==null&&(draftVersion.current.updated_at!==currentDraftVersion.updated_at||draftVersion.current.ready_revision!==currentDraftVersion.ready_revision);
  const partialChanged=Object.keys({...partialReceipts,...savedTaskReceipts}).some(key=>
    partialReceipts[key as keyof DepartureTaskReceipts]!==savedTaskReceipts?.[key as keyof DepartureTaskReceipts]);
  const canSavePartial=Boolean(onSavePartial&&!revisionInFlight&&draft&&partialChanged&&!draftStale&&taskKeys.length&&
    route.status==='aberta'&&!route.started_at&&!route.departure_time);
  const submitPartial=async()=>{
    if(busy||submitFlight.current||!canSavePartial||!onSavePartial||!draftVersion.current)return;
    submitFlight.current=true;
    setSubmitMode('partial');
    try{await onSavePartial(draftVersion.current,partialReceipts);clearStoredDraft();}
    finally{submitFlight.current=false;setSubmitMode(null);}
  };

  const moneySummary=routeMoneySummary(deliveries);
  const money=(cents:number)=>isPrivacyMode?'R$ •••••':(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const stats=[
    {label:deliveries.length===1?'Pedido':'Pedidos',value:String(deliveries.length)},
    {label:physicalStops===1?'Parada':'Paradas',value:String(physicalStops)},
    drinks.length>0
      ?{label:beverageReview.totalUnits===1&&!beverageReview.unknown.length?'Bebida':'Bebidas',value:beverageReview.totalUnits?`${beverageReview.totalUnits}${beverageReview.unknown.length?'+':''}`:'Conferir'}
      :null,
  ].filter((stat):stat is {label:string;value:string}=>stat!==null);
  const hasDetail:Record<typeof taskKeys[number],boolean>={packages:true,beverages:drinks.length>0,card:false,cash:cashFlow.cashOrders.length>0||routeCash>0,instructions:hasIfoodOrders};
  // Exceção abre sozinha; o restante fica sob demanda.
  const needsAttention:Partial<Record<typeof taskKeys[number],boolean>>={beverages:beverageReview.unknown.length>0,cash:routeCashShortage>0,instructions:warnings.some(item=>item.missingConfirmation||item.missingAddress)};
  // L10 — o que pede atenção sobe; marcar um item não muda a ordem sob o dedo.
  const orderedKeys=[...taskKeys].sort((a,b)=>Number(Boolean(needsAttention[b]))-Number(Boolean(needsAttention[a])));

  if (!portalReady || typeof document === 'undefined') return null;
  return createPortal(
    <div
      data-dfl-route-departure-dialog="true"
      className="fixed inset-0 z-[500] flex items-end justify-center bg-black/85 backdrop-blur-sm"
      onClick={() => !busy && !submitFlight.current && onClose()}
      role="dialog"
      aria-modal="true"
      aria-busy={busy}
      aria-labelledby="route-departure-title"
    >
      <div
        ref={panelRef}
        className="flex max-h-[calc(100dvh-12px)] min-h-0 w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] border-t border-zinc-700 bg-[#151515]"
        onClick={(event) => event.stopPropagation()}
      >
        <div data-dfl-checklist-scroll="true" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-3 pt-4">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-700" />

        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="route-departure-title" className="font-heading text-xl font-black text-zinc-50">
              Conferir saída
            </h3>
            <p className="mt-0.5 truncate text-xs text-zinc-400">{route.name}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            ref={closeRef}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-400 disabled:opacity-40"
            aria-label="Fechar checklist"
          >
            <X size={18} />
          </button>
        </div>

        <dl className="grid grid-cols-3 rounded-2xl bg-white/[.04] py-3 text-center" aria-label="Resumo da saída">
          {stats.map(stat=><div key={stat.label} className="flex min-w-0 flex-col-reverse px-1">
            <dt className="text-[11px] text-zinc-400">{stat.label}</dt>
            <dd className="whitespace-nowrap text-lg font-black tabular-nums text-zinc-50">{stat.value}</dd>
          </div>)}
        </dl>
        <div className="mt-3 border-t border-white/[.07] pt-1"><RouteMoneyTotals summary={moneySummary} money={money} /></div>

        {revisionInFlight&&<p role="status" className="mt-3 text-xs text-amber-300">Revisão comercial em andamento. Aguarde a conciliação para conferir e liberar a rota.</p>}
        <LigeiroBriefing domain="rotas" when="Antes de sair" more={stopRisks.length>3?`Mais ${stopRisks.length-3} destinos na mesma situação.`:undefined} items={[
          ...stopRisks.slice(0,3).map((risk):LigeiroBriefingItem=>({id:risk.id,kind:'attention',title:`Confira o endereço de ${risk.name}`,detail:`${risk.reasons.join(' e ').replace(/^./,c=>c.toUpperCase())}.`,action:'Abrir pedido',onAction:()=>{onClose();router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(risk.id)}`,true));}})),
          ...(waitFacts?[{id:'espera',kind:'context' as const,...waitFacts}]:[]),
        ]}/>
        {unresolved>0&&<section className="mt-5" aria-label="Destinos da rota" data-route-destinations>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-emerald-500/[.08] p-3"><p className="text-xl font-black tabular-nums text-emerald-300">{destinations.confirmed}</p><p className="text-[11px] text-zinc-400">{destinations.confirmed===1?'Destino confirmado':'Destinos confirmados'}</p></div>
            <div className="rounded-2xl bg-amber-500/[.09] p-3"><p className="text-xl font-black tabular-nums text-amber-300">{unresolved}</p><p className="text-[11px] text-zinc-400">{unresolved===1?'Precisa de conferência':'Precisam de conferência'}</p></div>
          </div>
          {destinations.pending.map(({d,state})=><button key={d.id} type="button" onClick={()=>openOrder(d.id)} className="flex min-h-14 w-full items-center gap-3 border-b border-zinc-800 py-2 text-left">
            <AlertTriangle size={17} className="shrink-0 text-amber-300" aria-hidden="true"/>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">{d.customer_name||getCustomerById(d.customer_id||'')?.name||'Cliente'}</span><span className="block text-[11px] text-zinc-400">{state==='not_found'?'Endereço não localizado no mapa.':state==='suggested'?'Só há um local aproximado.':state==='missing'?'Sem endereço de entrega.':'Localização ainda não confirmada.'}</span><span className="block text-xs font-bold text-amber-300">Resolver localização</span></span>
            <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/>
          </button>)}
          <LigeiroNote domain="rotas" text={unresolved===1?'Resolva o destino pendente antes de enviar a rota. Isso evita atrasos e nova tentativa.':'Resolva os destinos pendentes antes de enviar a rota. Isso evita atrasos e nova tentativa.'}/>
        </section>}
        <section className="mt-5" aria-label="Conferência da rota">
          {pendingChanged.length>0&&<p role="status" className="text-xs text-amber-300">{pendingChanged.length===taskKeys.length?'A rota mudou. Confira os itens novamente.':'A rota mudou. Confira apenas: '+pendingChanged.map(k=>taskRows[k].title).join(', ')+'.'}</p>}
          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-zinc-200"><span className="text-sm font-black">Conferência da rota</span><span className={"shrink-0 tabular-nums "+(done===taskKeys.length&&done>0?"text-emerald-300":"text-zinc-400")}>{done} de {taskKeys.length} {taskKeys.length===1?'item':'itens'}</span></div>
          <div role="progressbar" aria-label="Itens conferidos" aria-valuemin={0} aria-valuemax={taskKeys.length||1} aria-valuenow={done} className="h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{width:(taskKeys.length?done/taskKeys.length*100:0)+'%'}}/></div>
          {orderedKeys.map(key=>{
            const row=taskRows[key],marked=checked.includes(key);
            const expanded=hasDetail[key]&&(openTasks[key]??Boolean(needsAttention[key]));
            return <div key={key} className="border-b border-zinc-800 last:border-b-0"><div className="flex items-center"><button type="button" role="checkbox" aria-checked={marked} disabled={busy}
              onClick={()=>{
                if(!draftVersion.current)draftVersion.current=departureDraftVersion(route);
                setDraft(previous=>{
                const next:{[K in typeof key]?:string}={...(previous??savedTaskReceipts??{})};
                if(marked)delete next[key];else next[key]=taskFingerprints[key];
                if(typeof window!=='undefined'){
                  try{
                    const persistable={...next};
                    if(contextualInstructions)delete persistable.instructions;
                    if(Object.keys(persistable).length)window.sessionStorage.setItem(draftStorageKey,JSON.stringify(persistable));
                    else window.sessionStorage.removeItem(draftStorageKey);
                  }catch{/* ignore storage errors */}
                }
                return next;
              });}}
              className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
              {marked?<CheckCircle2 size={22} className="shrink-0 text-emerald-400"/>:<Circle size={22} className="shrink-0 text-zinc-500"/>}
              <span className="min-w-0"><span className="block text-sm font-bold text-zinc-100">{row.title}</span><span className="mt-0.5 block text-xs text-zinc-400">{row.detail}</span></span>
            </button>
            {hasDetail[key]&&<button type="button" aria-expanded={expanded} aria-label={`Detalhes de ${row.title}`} onClick={()=>setOpenTasks(previous=>({...previous,[key]:!expanded}))} className="grid h-11 w-11 shrink-0 place-items-center text-zinc-500"><ChevronRight size={18} className={expanded?'rotate-90 transition-transform':'transition-transform'}/></button>}
            </div>
            {key==='packages'&&<div hidden={!expanded} className="pb-3">        {deliveries.map(order=>{
            const note=order.observation?.trim();
            const items=order.manual_order_items?.trim();
            const distinct=note&&note!==order.site_order_commercial?.order_note?.trim();
            if(!items&&!distinct)return null;
            return <div key={order.id} className="mt-2 break-words px-2 py-1 text-sm">
              <strong>{order.customer_name||getCustomerById(order.customer_id)?.name||'Pedido'}</strong>
              {items&&<p className="whitespace-pre-wrap">{items}</p>}
              {distinct&&<p className="whitespace-pre-wrap text-amber-300">Observação · {note}</p>}
            </div>;
          })}
          {deliveries.map(order => order.source_system === 'dfl_site' && order.site_order_commercial && (
          <details key={order.id} className="mt-2 rounded-xl bg-zinc-900/60 p-3">
            <summary className="cursor-pointer break-words text-xs font-bold text-zinc-200">
              Conferir pedido · {order.order_id && order.order_id!==order.id?order.order_id:order.customer_name||'Site'}
                {Boolean(order.site_order_commercial.items?.length)&&<span className="ml-2 text-xs font-normal text-zinc-400">{order.site_order_commercial.items?.length||0} {order.site_order_commercial.items?.length===1?'item':'itens'}</span>}
              {order.site_order_commercial.order_note && <span className="block whitespace-pre-wrap text-amber-300">{order.site_order_commercial.order_note}</span>}
            </summary>
            <SiteOrderSnapshot delivery={order} privacy showNote={false} />
          </details>
        ))}
        {stopSummary.length > 0 && (
          <section className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3" aria-label="Conferência por parada física">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black text-zinc-300">Paradas desta rota</p>
              <span className="text-[11px] font-bold text-sky-300">{groupedStops.length} com múltiplos pedidos</span>
            </div>
            <RouteSequenceLine label="Sequência da conferência" originLabel="Saída da loja" stops={stopSummary.map((stop, index) => ({
              key: stop.key,
              title: stopIdentity(stop.key).name,
              body: <>{stopRetry(stop.key)&&<p data-retry-identity className="text-xs font-semibold text-amber-300">{stopRetry(stop.key)}</p>}{stopIdentity(stop.key).neighborhood && <p className="text-xs font-medium text-zinc-300">{stopIdentity(stop.key).neighborhood}</p>}<p className="break-words text-[11px] text-zinc-400">{stopIdentity(stop.key).address}</p><p className="mt-0.5 break-words text-[11px] text-zinc-500">{stop.orderIds.join(' · ')}</p>{stop.warnings.length > 0 && <p className="mt-1 text-[11px] text-amber-300">Revisar: {stop.warnings.join(' · ')}</p>}</>,
            }))}/>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">Cada código iFood e pagamento continua individual, mesmo quando vários pedidos usam a mesma parada.</p>
          </section>
        )}

</div>}
            {key==='beverages'&&<div hidden={!expanded} className="pb-3">        {drinks.length > 0 && (
          <section className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/[.06] p-4">
            <p className="text-[11px] font-black text-sky-400">
              Bebidas para pegar
            </p>
            <div data-dfl-beverage-totals="true" className="mt-3 space-y-2">
              {beverageReview.items.map((item) => (
                <div key={item.name} className="flex items-center gap-3 rounded-xl border border-sky-500/10 bg-zinc-950/60 px-3 py-3">
                  <CheckCircle2 size={16} className="shrink-0 text-sky-400" />
                  <p className="min-w-0 flex-1 text-xs font-black text-zinc-100">{item.name}</p>
                  <span className="rounded-lg bg-sky-500/10 px-2.5 py-1 font-mono text-sm font-black text-sky-200">{item.qty}×</span>
                </div>
              ))}
              {beverageReview.unknown.length > 0 && (
                <div role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/[.07] p-3 text-xs text-amber-200">
                  {beverageReview.unknown.length} {beverageReview.unknown.length===1?'bebida':'bebidas'} com texto não padronizado: confira manualmente antes da saída. Nenhuma quantidade foi adivinhada.
                  {beverageReview.unknown.map(item=><p key={item.id} className="mt-1 break-words text-amber-100">{item.name}: {item.drinks}</p>)}
                </div>
              )}
            </div>
            <details data-dfl-beverage-customer-review="true" className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
              <summary className="cursor-pointer text-xs font-bold text-zinc-400">Ver bebidas por cliente · {drinks.length} {drinks.length===1?'pedido':'pedidos'}</summary>
              <div className="mt-3 space-y-2">
                {drinks.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-xl bg-zinc-900/50 px-3 py-2.5">
                    <div className="min-w-0"><p className="truncate text-xs font-black text-zinc-200">{item.name}</p><p className="mt-0.5 break-words text-xs text-zinc-400">{item.drinks}</p></div>
                  </div>
                ))}
              </div>
            </details>
          </section>
        )}

</div>}
            {key==='cash'&&<div hidden={!expanded} className="pb-3">        {(cashFlow.cashOrders.length > 0 || routeCash > 0) && (
          <section className="mt-3 rounded-2xl border border-amber-500/20 bg-amber-500/[.06] p-4">
            <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-black text-amber-400">Caixa da rota</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Necessidade dos pedidos é referência; “na bag” é o dinheiro físico realmente separado.</p></div><Wallet size={17} className="shrink-0 text-amber-400" /></div>
            <div className="mt-3 space-y-1 text-xs text-zinc-300"><div className="flex justify-between"><span>Cobrar em dinheiro</span><b>{isPrivacyMode?'R$ •••••':cashFlow.customerCharges.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</b></div><div className="flex justify-between"><span>Cliente entrega</span><b>{isPrivacyMode?'R$ •••••':cashFlow.tenderedCash.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</b></div></div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-zinc-950/50 p-3"><p className="text-[11px] font-bold uppercase text-zinc-600">Troco pedido</p><p className="mt-1 text-sm font-black text-zinc-200">{isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(requiredChange)}`}</p></div>
              <div className="rounded-xl bg-zinc-950/50 p-3"><p className="text-[11px] font-bold uppercase text-zinc-600">Dinheiro</p><p className="mt-1 text-sm font-black text-amber-300">{isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(cashFlow.plannedCashChange)}`}</p></div>
              <div className="rounded-xl bg-zinc-950/50 p-3"><p className="text-[11px] font-bold uppercase text-zinc-600">Pix previsto</p><p className="mt-1 text-sm font-black text-emerald-300">{isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(cashFlow.plannedPixChange)}`}</p></div>
            </div>
            {shortFrom&&<div className="mt-2"><LigeiroNote domain="financeiro" text={`Na ordem atual, o fundo deixa de cobrir o troco a partir do pedido de ${shortFrom}.`}/></div>}
            {routeCashShortage > 0 && <div className="mt-3 flex gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[.06] p-3"><AlertTriangle size={15} className="shrink-0 text-emerald-400"/><p className="text-[11px] text-emerald-300">Faltam {isPrivacyMode ? 'parte do troco em espécie' : `R$ ${amountBR(routeCashShortage)} em espécie`}. Planejamento: devolver essa parte via Pix. Ajuste o troco inicial se quiser levar mais dinheiro.</p></div>}
            {cashFlow.expectedPhysicalReturn > 0 && <p className="mt-3 text-[11px] text-zinc-500">Retorno físico previsto para o caixa: <strong className="text-zinc-300">{isPrivacyMode?'R$ •••••':`R$ ${amountBR(cashFlow.expectedPhysicalReturn)}`}</strong>. É previsão de saída; o fechamento continua sendo o realizado.</p>}
            {!isPrivacyMode&&<ChangeNotesPlan routeId={route.id} stops={changeStops}/>}
            <details data-dfl-change-calculator="true" className="mt-3 rounded-xl border border-amber-500/15 bg-zinc-950/40 px-3 py-2">
              <summary className="flex min-h-10 cursor-pointer items-center justify-between text-xs font-bold text-amber-200">Calculadora de troco<span className="text-[11px] font-normal text-zinc-500">opcional</span></summary>
            <CashChangeCalculator initialCash={routeCash} />
            </details>
            {change.length > 0 && <p className="mt-4 text-[11px] font-black text-zinc-500">Pedidos que pedem troco</p>}
            <div className="mt-3 space-y-2">
              {change.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate font-bold text-zinc-300">{item.name}</span>
                  <span className="shrink-0 font-black text-amber-300">
                    {isPrivacyMode
                      ? 'R$ •••••'
                      : `R$ ${amountBR(item.change)}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

</div>}
            {key==='instructions'&&hasIfoodOrders&&<div hidden={!expanded} className="pb-3">        {hasIfoodOrders && (
          <section className={`mt-3 rounded-2xl border p-4 ${driverConfirmsIfood ? 'border-red-500/25 bg-red-500/[.06]' : 'border-sky-500/20 bg-sky-500/[.05]'}`} aria-label="Responsável pela confirmação iFood">
            <p className="text-[11px] font-black text-zinc-200">{driverConfirmsIfood ? 'Motoboy confirma no iFood' : 'Loja confirma no iFood'}</p>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">{driverConfirmsIfood ? 'Solicite o código de 4 dígitos ao cliente, localize o pedido pelo ID iFood e confirme externamente.' : 'Solicite o código de 4 dígitos ao cliente e informe à loja. Não faça confirmação no portal.'}</p>
            {driverConfirmsIfood && <a href="https://confirmacao-entrega-propria.ifood.com.br/" target="_blank" rel="noopener noreferrer" className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 px-3 text-center text-xs font-black text-red-200">Abrir portal de confirmação iFood ↗</a>}
          </section>
        )}

</div>}
            </div>;
          })}
        </section>

        {kitchenReviews.length>0&&<section role="status" aria-label="Revisões de preparo" className="mt-3 rounded-2xl bg-amber-500/[.09] p-3">
          <div className="flex items-start gap-2"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300"/><div className="min-w-0"><h4 className="text-sm font-black text-amber-200">{kitchenReviews.length===1?'Revisão de pedido pendente':'Revisões de pedidos pendentes'}</h4><p className="mt-1 text-xs text-zinc-300">{done>0?'Os itens já conferidos foram preservados.':'Confira com a cozinha para liberar a saída.'}</p></div></div>
          <div className="mt-2 space-y-1">{kitchenReviews.map(delivery=><button key={delivery.id} type="button" disabled={busy} onClick={()=>{onClose();router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(delivery.id),true));}} className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-amber-500/15 text-left text-sm font-bold text-zinc-100"><span>Pedido #{delivery.order_id||delivery.id.slice(-6)}</span><span className="text-amber-200">Conferir</span></button>)}</div>
        </section>}
        {warnings.length > 0 && (
          <section className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/[.05] p-4">
            <p className="text-[11px] font-black text-red-400">
              Atenção antes da saída
            </p>
            <div className="mt-3 space-y-2">
              {warnings.map((item) => (
                <div key={item.id} className="rounded-xl bg-zinc-950/50 px-3 py-2.5 text-xs">
                  <p className="font-black text-zinc-200">{item.name}</p>
                  <p className="mt-1 text-zinc-500">
                    {[
                      item.missingAddress ? 'endereço ausente' : '',
                      item.missingConfirmation ? 'código iFood pendente' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        </div>
        <div data-dfl-checklist-footer="true" className="shrink-0 border-t border-zinc-800 bg-[#151515] px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {pixHold.length>0&&<div role="alert" className="mb-2 text-xs text-amber-300"><p>Pix antecipado aguardando confirmação. A rota só sai depois de confirmar o recebimento.</p>
          {pixHold.map(order=><button key={order.id} type="button" disabled={busy} onClick={()=>openOrder(order.id)} className="min-h-11 pr-3 font-bold underline">Conferir {order.customer_name||'pedido'}</button>)}</div>}
        {!complete&&!busy&&taskKeys.length-done>0&&<p role="status" className="mb-2 text-xs text-zinc-300">{(taskKeys.length-done===1?'Falta 1 item':`Faltam ${taskKeys.length-done} ${(taskKeys.length-done)===1?'item':'itens'}`)+' · marque cada item conferido'}</p>}
          <button
          type="button"
          disabled={busy||!complete||pixHold.length>0}
          onClick={() => void submit(false)}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-black text-zinc-950 active:scale-[0.98] disabled:bg-zinc-800 disabled:text-zinc-500"
        >
          {busy ? <LoaderCircle size={18} className="animate-spin" /> : complete ? <CheckCircle2 size={18} /> : <Lock size={17} />}
          {busy
            ? submitMode==='prepare'||submitMode==='partial' ? 'Salvando conferência…' : busySeconds >= 4
              ? 'Conferindo gravação da rota…'
              : 'Registrando saída...'
            : complete?unresolved?`Iniciar rota sem confirmar ${unresolved} ${unresolved===1?'destino':'destinos'}`:'Tudo conferido · Iniciar rota':'Iniciar rota'}
        </button>
        {onPrepare&&(!onSavePartial||complete)&&<button type="button" disabled={busy||!complete||pixHold.length>0} onClick={()=>void submit(true)} className="mt-2 min-h-11 w-full rounded-xl text-xs font-bold text-sky-300 disabled:text-zinc-600">Salvar conferência para sair depois</button>}
        {!complete&&onSavePartial&&<>
          {contextualInstructions&&checked.includes('instructions')&&<p className="mt-1 text-xs text-zinc-300">Destinos com dados externos serão conferidos novamente ao reabrir.</p>}
          {draftStale&&<p role="status" className="mt-1 text-xs text-amber-300">A rota foi atualizada. Reabra a conferência para salvar o progresso.</p>}
          <button type="button" disabled={busy||!canSavePartial} onClick={()=>void submitPartial()} className="mt-2 min-h-11 w-full rounded-xl text-xs font-bold text-sky-300 disabled:text-zinc-600">Salvar conferência parcial</button>
        </>}
        {busy && (
          <div className="mt-3" aria-live="polite">
            <div className="h-1 overflow-hidden rounded-full bg-zinc-900">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-400" />
            </div>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-500">
              {(submitMode==='prepare'||submitMode==='partial')
                ? 'Salvando apenas a conferência, sem registrar saída.'
                : busySeconds >= 4
                ? 'A confirmação da saída está em andamento. Aguarde o resultado.'
                : 'Salvando horário, responsável e estado operacional da rota.'}
            </p>
          </div>
        )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
