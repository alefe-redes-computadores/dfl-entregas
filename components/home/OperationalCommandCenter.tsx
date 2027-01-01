'use client';

import { orderPixQueue, preparationQueue, unroutedMinutes, waitingLabel } from '@/lib/operation/ligeiro-signals';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  MapPin,
  PackageMinus,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { routeIfoodCodeProgress } from '@/lib/operational-home-actions';
import type { Delivery, Route } from '@/types';
import { extractLatLngFromMapsUrl } from '@/lib/maps';
import { useAppStore } from '@/store/useAppStore';
import { buildPendingMotoboySettlements } from '@/lib/motoboy-settlement-tasks';
import { currentOpenShift } from '@/lib/operation/shift-context';
import { deliveryOperationalDateKey } from '@/lib/operational-time';
import { settlementQueueSummary } from '@/lib/operation/settlement-queue-summary';
import { siteInboxSummary } from '@/lib/operation/siteInboxSummary';
import { ifoodSelfConfirmRouteIds } from '@/lib/operation/ifood-self-confirm-route';
import { siteInboxProjection } from '@/lib/operation/siteInboxPolicy';
import { classifyHomeExceptions } from '@/lib/operation/home-exceptions';
import { homeActionQueue } from '@/lib/operation/home-action-queue';
import { CashCertainty } from '@/components/home/CashCertainty';
import { RouteCashPulse } from '@/components/home/RouteCashPulse';
import { OperationReadiness } from '@/components/home/OperationReadiness';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { manualOrderNoticeEligible } from '@/lib/integration/manualMessagingPolicy';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { currentRedeliveryRequest } from '@/lib/operation/redelivery-request';
import { canAutoCloseRoute } from '@/lib/route-closure-eligibility';
import { operationalAttentionTasks } from '@/lib/operational-attention';
import { Inbox, Wallet } from 'lucide-react';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { amountBR } from '@/lib/format-money';
import {TerminalSyncQueue} from '@/components/operation/TerminalSyncQueue';

const noticeDateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const noticeDay=(v:unknown)=>{const n=Date.parse(String(v||''));return Number.isFinite(n)?noticeDateFormatter.format(n):'';};

type ActionRow = {
  key: string;
  label: string;
  description: string;
  count: number;
  badge?: string;
  href: string;
  icon: typeof AlertTriangle;
  tone: 'red' | 'amber' | 'sky';
  priority: number;
};

/** Linhas cuja descrição é análise calculada (prioridade, espera, falta); as demais são avisos comuns. */
const LIGEIRO_DIAGNOSES=new Set(['route-change','unassigned-route','preparation','pix-review']);

export function useOperationalActionProjection(routes:Route[],deliveries:Delivery[],globalAlerts=false) {
  const confirmationBacklog = useAppStore(
    (state) => state.ifoodPendingConfirmations,
  );
  const allDeliveries = useAppStore((state) => state.deliveries);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const customers = useAppStore((state) => state.customers);
  const motoboys = useAppStore((state) => state.motoboys);
  const operationalExpenses = useAppStore((state) => state.operationalExpenses);
  const motoboyAdjustments=useAppStore(s=>s.motoboyAdjustments);
  const stockSupplies=useAppStore(s=>s.stockSupplies);

  // A politica ifood_confirmation_mode do motoboy e indexada uma vez no helper.
  const selfConfirmRouteIds = useMemo(() => ifoodSelfConfirmRouteIds(routes, motoboys), [routes, motoboys]);
  const openRoutes = useMemo(()=>routes.filter((route) => route.status === 'aberta'),[routes]);
  // R166_HOME_ARCHIVED: encerramentos operacionais nao retornam como alertas ativos.
  const pending = useMemo(()=>deliveries.filter((delivery) => !delivery.completed && !delivery.operational_dismissed_at && !isCancelledSiteDelivery(delivery) && isDeliveryFulfillment(delivery)),[deliveries]);

  // Backlog comercial global: não depende do dia nem da rota.
  // A regra canônica também exige pedido operacionalmente não concluído:
  // snapshot comercial "Pendente" em pedido já finalizado não gera ação fantasma.
  const siteInbox = useMemo(() => siteInboxProjection(allDeliveries), [allDeliveries]);
  const allRoutes = useAppStore(state => state.routes);
  const allRouteIds = useMemo(() => new Set(allRoutes.map(route => route.id)), [allRoutes]);
  // R88: classificar a fila em uma passagem, usando clientes ja carregados.
  const { unassigned, corruptLinks, noAddress, addressOnly: locationCandidates } = useMemo(
    () => classifyHomeExceptions(pending, customers, allRouteIds),
    [deliveries, customers, allRouteIds],
  );
  // R77: preservar a conferencia geografica no painel, inclusive quando os
  // dados do pedido mudam durante uma operacao. Só revalida candidatos.
  const addressOnly = useMemo(() => locationCandidates.filter(
    (delivery) =>
      !/\b\d{1,5}\b/.test(delivery.address_string || '') &&
      !extractLatLngFromMapsUrl(delivery.maps_link),
  ), [locationCandidates]);

  // Show exactly who needs action. No vague warning for a complete street
  // address simply because a GPS link was not supplied.
  const deliveryHint = (item?: Delivery) => item
    ? `${item.customer_name?.trim() || 'Cliente sem nome'}${item.order_id ? ` · #${item.order_id}` : ''}`
    : 'Nenhum pedido selecionado';

  // Quando há mais de um caso, abrimos o primeiro pedido concreto; após
  // sua correção, os demais continuam na fila, sem ação fantasma.
  const deliveryActionHref = (item?: Delivery) =>
    item?.id ? `/entregas/editar?id=${encodeURIComponent(item.id)}` : '/entregas';
  const openRouteIds = useMemo(()=>new Set(openRoutes.map(route=>route.id)),[openRoutes]);
  // The progress and detail queue share one population (including completed
  // orders on an open route which still need a code; never canceled orders).
  const codeDeliveries=useMemo(()=>deliveries.filter(d=>d.origin==='ifood'&&d.route_id&&openRouteIds.has(d.route_id)&&!isCancelledSiteDelivery(d)&&!d.operational_dismissed_at&&!selfConfirmRouteIds.has(d.route_id)),[deliveries,openRouteIds,selfConfirmRouteIds]);
  const missingCodeDeliveries=useMemo(()=>codeDeliveries.filter(item=>!String(item.confirmation_code||'').replace(/\D/g,'').match(/^\d{4}$/)),[codeDeliveries]);
  const firstMissingIfoodCode=missingCodeDeliveries[0];
  const routeCodes=useMemo(()=>routeIfoodCodeProgress(codeDeliveries,openRouteIds),[codeDeliveries,openRouteIds]);

  const externalPending = confirmationBacklog.filter(
    (item) => (item.status || 'pending') === 'pending' && (!item.route_id || !selfConfirmRouteIds.has(item.route_id)),
  );

  const routeSpecificPending = externalPending.filter((item) => item.route_id);
  const standalonePending = externalPending.filter((item) => !item.route_id);
  const pendingRouteIds = Array.from(
    new Set(
      routeSpecificPending
        .map((item) => item.route_id)
        .filter((routeId): routeId is string => Boolean(routeId)),
    ),
  );
  const firstPendingRoute = routeSpecificPending[0];

  // Deep-link só quando toda a fila pertence à mesma rota.
  const confirmationHref =
    pendingRouteIds.length === 1 &&
    standalonePending.length === 0 &&
    firstPendingRoute?.route_id
      ? `/confirmacoes?route=${encodeURIComponent(
          firstPendingRoute.route_id,
        )}&routeName=${encodeURIComponent(
          firstPendingRoute.route_name || 'Rota finalizada',
        )}`
      : '/confirmacoes';

  const stockProducts=useAppStore(s=>s.stockProducts);
  // E15: divergência de estoque vira uma pendência única, sem aviso repetido a cada abertura.
  const negativeStock=useMemo(()=>stockProducts.filter(p=>p.active!==false&&Number(p.current_quantity)<0),[stockProducts]);
  const shiftOpen=useAppStore(s=>s.storeSettings.isOpen);
  const settlementShift=useAppStore(s=>s.storeSettings.settlementShift);
  const settlementToday=noticeDay(new Date().toISOString());
  const settlementTasks = useMemo(() => {
    const closedShiftDate=!shiftOpen&&settlementShift?.closedAt?settlementShift.date:undefined;
    const activeShiftDate=currentOpenShift({isOpen:shiftOpen,settlementShift},new Date())?.date;
    const days=[...new Set([settlementToday,activeShiftDate,closedShiftDate].filter((d):d is string=>Boolean(d)))];
    return days.flatMap(dateKey=>buildPendingMotoboySettlements({
      motoboys,routes:allRoutes,deliveries:allDeliveries,expenses:operationalExpenses,
      adjustments:motoboyAdjustments,stockSupplies,dateKey,reminder:{closedShiftDate},
    }));
  }, [motoboys,allRoutes,allDeliveries,operationalExpenses,motoboyAdjustments,stockSupplies,shiftOpen,settlementShift,settlementToday]);
  const firstSettlementTask = settlementTasks[0];
  const settlementPulse = useMemo(() => settlementQueueSummary(settlementTasks), [settlementTasks]);
  const cashPulseRoutes = useMemo(() => routes.filter((route) => route.status === 'aberta'), [routes]);

  const todayNoticeDay=noticeDay(new Date().toISOString());
  const activeNoticeShiftDate=currentOpenShift({isOpen:shiftOpen,settlementShift},new Date())?.date;
  const missingNoticeConsent=useMemo(()=>allDeliveries.filter(d=>!d.completed&&!d.operational_dismissed_at&&!isCancelledSiteDelivery(d)&&d.source_system!=='dfl_site'&&!d.external_order_id&&!d.developer_test&&!d.owner_order_context&&!d.exclude_from_reports&&(d.notify_whatsapp!==true||d.manual_messaging_opt_in_v1!==true)&&[todayNoticeDay,activeNoticeShiftDate].includes(deliveryOperationalDateKey(d))&&manualOrderNoticeEligible({phone:d.phone||'',origin:d.origin||'',fulfillmentMode:d.fulfillment_mode||'',allowExternalKitchen:true})),[allDeliveries,todayNoticeDay,activeNoticeShiftDate]);
  const returns=useMemo(()=>allDeliveries.filter(d=>isAwaitingRedelivery(d)&&!isCancelledSiteDelivery(d)&&!d.operational_dismissed_at),[allDeliveries]);
  const retryRequests=useMemo(()=>returns.filter(d=>currentRedeliveryRequest(d)?.status==='requested'),[returns]);
  const pendingSiteSync=useMemo(()=>allDeliveries.filter(d=>d.completed&&d.source_system==='dfl_site'&&d.site_completion_sync_pending===true&&!isCancelledSiteDelivery(d)),[allDeliveries]);
  const pixQueue=useMemo(()=>{const ids=new Set(operationalAttentionTasks(deliveries).filter(t=>t.kind==='pix_pending').map(t=>t.deliveryId));return orderPixQueue(deliveries.filter(d=>ids.has(d.id)),routes);},[deliveries,routes]);
  const pendingPix=pixQueue.list;
  const finishRoutes=useMemo(()=>{const byRoute=new Map<string,Delivery[]>();for(const d of deliveries){const group=byRoute.get(d.route_id)||[];group.push(d);byRoute.set(d.route_id,group);}return openRoutes.filter(r=>canAutoCloseRoute(r,byRoute.get(r.id)||[]));},[deliveries,openRoutes]);
  const preparing=useMemo(()=>preparationQueue({deliveries,routes,nowMs:Date.now()}),[deliveries,routes]);
  const changeShort=useMemo(()=>departureChangeShortfalls(routes,deliveries),[routes,deliveries]);
  const rows = [
    {key:'route-change',label:changeShort.length===1?`Faltam ${isPrivacyMode?'R$ •••':`R$ ${amountBR(changeShort[0].shortfall)}`} de troco`:'Troco insuficiente para a saída',description:changeShort.length===1?`${changeShort[0].name} · reforce o fundo ou combine Pix antes da saída.`:`${changeShort.length} rotas sem troco suficiente. Reforce o fundo ou combine Pix.`,count:changeShort.length,href:changeShort.length===1?`/rotas/details?id=${encodeURIComponent(changeShort[0].id)}`:'/rotas',icon:Wallet,tone:'amber' as const,priority:110},
    {
      key: 'site-inbox',
      label: 'Pedidos do Site',
      description: siteInboxSummary(siteInbox),
      count: siteInbox.total,
      href: siteInbox.rows.length === 1
        ? `/loja/caixa-de-entrada?aba=site&pedido=${encodeURIComponent(siteInbox.rows[0].delivery.id)}`
        : '/loja/caixa-de-entrada?aba=site',
      icon: Inbox,
      tone: 'amber',
      priority: 115,
    },
    {
      key: 'unassigned-route',
      label: 'Entregas sem rota',
      description: (()=>{const oldest=unassigned.map(item=>({item,minutes:unroutedMinutes(item,Date.now())})).filter(row=>row.minutes!==null).sort((a,b)=>b.minutes!-a.minutes!)[0];return oldest?`${deliveryHint(oldest.item)} · sem rota ${waitingLabel(oldest.minutes!)}`:`${deliveryHint(unassigned[0])} · escolha a rota`;})(),
      count: unassigned.length,
      href: deliveryActionHref(unassigned[0]),
      icon: ShieldAlert,
      tone: 'red',
      priority: 114,
    },
    {
      key: 'preparation',
      label: 'Preparo em andamento',
      description: preparing[0]?`${deliveryHint(preparing[0].delivery)} primeiro · ${preparing[0].route?'a rota espera':'sem rota'} · em preparo ${waitingLabel(preparing[0].minutes)}`:'',
      count: preparing.length,
      href: preparing[0]?deliveryActionHref(preparing[0].delivery):'/entregas',
      icon: ShieldAlert,
      tone: 'amber',
      priority: 101,
    },
    {
      key: 'broken-route-link',
      label: 'Corrigir vínculo de rota',
      description: `${deliveryHint(corruptLinks[0])} · vínculo de rota inválido`,
      count: corruptLinks.length,
      href: deliveryActionHref(corruptLinks[0]),
      icon: ShieldAlert,
      tone: 'red',
      priority: 112,
    },
    {
      key: 'address',
      label: 'Completar endereço',
      description: `${deliveryHint(noAddress[0])} · endereço incompleto`,
      count: noAddress.length,
      href: deliveryActionHref(noAddress[0]),
      icon: AlertTriangle,
      tone: 'red',
      priority: 100,
    },
    {
      key: 'ifood-external',
      label: 'Confirmar pedidos no iFood',
      description:
        pendingRouteIds.length > 1 || standalonePending.length > 0
          ? `${routeSpecificPending.length} de rota · ${standalonePending.length} avulso${standalonePending.length === 1 ? '' : 's'}`
          : 'Entrega concluída não confirma o pedido no portal',
      count: externalPending.length,
      href: confirmationHref,
      icon: ShieldAlert,
      tone: 'red',
      priority: 95,
    },
    {
      key: 'stock-negative',
      label: negativeStock.length===1 ? `${negativeStock[0].name} com saldo negativo` : `${negativeStock.length} produtos com saldo negativo`,
      description: 'A venda já foi registrada; confira a quantidade física.',
      count: negativeStock.length,
      href: negativeStock.length===1 ? `/estoque/reconciliar?id=${encodeURIComponent(negativeStock[0].id)}` : '/estoque/contagem',
      icon: PackageMinus,
      tone: 'amber',
      priority: 60,
    },
    {
      key: 'motoboy-settlement',
      label:
        settlementTasks.length === 1
          ? `Fazer acerto de ${firstSettlementTask?.motoboy.name || 'motoboy'}`
          : 'Fazer acertos dos motoboys',
      description: settlementTasks.length===1&&firstSettlementTask
        ? `${firstSettlementTask.routes} ${firstSettlementTask.routes===1?'rota':'rotas'} · ${firstSettlementTask.deliveries} ${firstSettlementTask.deliveries===1?'pedido concluído':'pedidos concluídos'} sem acerto`
        : `${settlementTasks.reduce((sum,task)=>sum+task.deliveries,0)} pedidos concluídos sem acerto`,
      count: settlementTasks.length,
      href:
        settlementTasks.length === 1 && firstSettlementTask
          ? `/motoboys/acerto?id=${encodeURIComponent(firstSettlementTask.motoboy.id)}&date=${encodeURIComponent(firstSettlementTask.date)}`
          : '/motoboys',
      icon: CheckCircle2,
      tone: 'amber',
      priority: 90,
    },
    {
      key: 'ifood-code',
      label: 'Códigos iFood da rota',
      description:
        `${routeCodes.collected} de ${routeCodes.active} coletados · conferir agora na Central, mesmo com a rota em andamento`,
      count: routeCodes.missing,
      badge: `${routeCodes.collected}/${routeCodes.active}`,
       href: firstMissingIfoodCode?.route_id
         ? `/confirmacoes?route=${encodeURIComponent(firstMissingIfoodCode.route_id)}&routeName=${encodeURIComponent(routes.find(r=>r.id===firstMissingIfoodCode.route_id)?.name || 'Rota em andamento')}`
         : deliveryActionHref(firstMissingIfoodCode),
      icon: ShieldAlert,
      tone: 'sky',
      priority: 80,
    },
    {
      key: 'notice-consent',
      label: 'Contato existente · avisos desativados',
      description: 'Opcional. Confira o consentimento individual; nenhum disparo automático.',
      count: missingNoticeConsent.length,
      href: deliveryActionHref(missingNoticeConsent[0]),
      icon: AlertTriangle,
      tone: 'sky',
      priority: 20,
    },
    {
      key: 'location',
      label: 'Revisar endereço sem número',
      description: `${deliveryHint(addressOnly[0])} · falta número e localização válida`,
      count: addressOnly.length,
      href: deliveryActionHref(addressOnly[0]),
      icon: MapPin,
      tone: 'sky',
      priority: 40,
    },
    ...(globalAlerts?[
      // OI08: quando há pedido do cliente esperando decisão, o alerta diz quem pediu e o que chegou.
      {key:'return-to-store',label:retryRequests.length===1?`${isPrivacyMode?'Cliente':(retryRequests[0].customer_name||'Cliente').split(' ')[0]} pediu nova tentativa`:retryRequests.length>1?`${retryRequests.length} clientes pediram nova tentativa`:'Retornos aguardando nova tentativa',description:retryRequests.length?(retryRequests.some(d=>d.redelivery_request?.location)?'Localização nova recebida. Analise a solicitação.':'Analise a solicitação para voltar à rota.'):'Replaneje os pedidos que voltaram à loja.',count:returns.length,href:'/entregas/retornos',icon:AlertTriangle,tone:'amber' as const,priority:retryRequests.length?108:105},
      {key:'site-completion-sync',label:'Baixas do Site aguardando sincronização',description:'Entrega salva; confira a integração sem repetir a baixa.',count:pendingSiteSync.length,href:'/mais/comunicacao',icon:ShieldAlert,tone:'amber' as const,priority:92},
      {key:'route-finish',label:'Rotas prontas para finalizar',description:'Todas as entregas ativas estão resolvidas; confirme o fechamento.',count:finishRoutes.length,href:'/rotas',icon:CheckCircle2,tone:'amber' as const,priority:91},
      {key:'pix-review',label:'Pix aguardando conferência',description:(pendingPix.length>1?`Comece pelo de ${pendingPix[0].customer_name||'cliente sem nome'} · ${pixQueue.reason.toLowerCase()}. `:pendingPix.length===1&&pendingPix[0]?`Pedido #${pendingPix[0].order_id||pendingPix[0].id.slice(-6)} · ${isPrivacyMode?'R$ •••':`R$ ${amountBR(Number(pendingPix[0].customer_charge??pendingPix[0].value??0))}`}. `:'')+'Confirme somente após verificar o recebimento.',count:pendingPix.length,href:deliveryActionHref(pendingPix[0]),icon:AlertTriangle,tone:'amber' as const,priority:94},
    ]:[]),
  ] satisfies ActionRow[];


  // R134_ACTION_QUEUE — apenas dados ja carregados. Nao consulta Firestore.
  const actionQueues: Record<string, Delivery[]> = {
    'unassigned-route': unassigned,
    'broken-route-link': corruptLinks,
    'address': noAddress,
    'location': addressOnly,
    'notice-consent': missingNoticeConsent,
    'pix-review':pendingPix,
    'site-completion-sync':pendingSiteSync,
    'ifood-code':missingCodeDeliveries,
  };
  const visibleActionRows = rows
    .filter((item) => item.count > 0)
    .sort((a, b) => b.priority - a.priority);

  return {visibleActionRows,actionQueues,openRoutes,pending,settlementTasks,settlementPulse,cashPulseRoutes,siteInbox};
}
export type OperationalActionProjection=ReturnType<typeof useOperationalActionProjection>;
export function OperationalCommandCenter({routes,deliveries,alertsOnly=false,summaryOnly=false,onNavigate,quietState}:{routes:Route[];deliveries:Delivery[];alertsOnly?:boolean;summaryOnly?:boolean;onNavigate?:()=>void;quietState?:ReactNode}) {
  const projection=useOperationalActionProjection(routes,deliveries,alertsOnly);
  return <OperationalCommandCenterView routes={routes} deliveries={deliveries} projection={projection} alertsOnly={alertsOnly} summaryOnly={summaryOnly} onNavigate={onNavigate} quietState={quietState}/>;
}
export function OperationalCommandCenterView({routes,deliveries,projection,alertsOnly=false,summaryOnly=false,onNavigate,onDeferOptional,quietState}:{quietState?:ReactNode;routes:Route[];deliveries:Delivery[];projection:OperationalActionProjection;alertsOnly?:boolean;summaryOnly?:boolean;onNavigate?:()=>void;onDeferOptional?:()=>void}) {
  const router=useRouter();
  const [showAllActions,setShowAllActions]=useState(alertsOnly);
  const queueId=useId();
  const [expandedQueue,setExpandedQueue]=useState<string|null>(null);
  const [showSettlementQueue,setShowSettlementQueue]=useState(false);
  const navigate=(href:string)=>{onNavigate?.();router.push(alertsOnly?withCurrentOperationalReturnTo(href,true):href);};
  const {visibleActionRows,actionQueues,openRoutes,pending,settlementTasks,settlementPulse,cashPulseRoutes,siteInbox}=projection;
  // Duas prioridades à primeira vista; as demais são acessíveis sem ficar ocultas.
  const visibleRows = showAllActions ? visibleActionRows : visibleActionRows.slice(0, 2);
  const hiddenActions = visibleActionRows.length - visibleRows.length;

  if(summaryOnly&&!alertsOnly){
    const highlights=visibleActionRows.filter(item=>item.key!=='notice-consent');
    const hasOperation=openRoutes.length>0||pending.length>0||settlementTasks.length>0||siteInbox.total>0||highlights.length>0;
    if(!hasOperation&&!quietState)return null;
    return <section aria-label="Prontidão e dinheiro nas rotas" className="space-y-2.5">{hasOperation&&<><OperationReadiness routes={routes} deliveries={deliveries} pendingSettlements={settlementTasks.length} pendingSiteOrders={siteInbox.total} summaryOnly highlights={highlights} onOpen={navigate}/><RouteCashPulse routes={cashPulseRoutes} deliveries={deliveries}/><CashCertainty routes={routes} deliveries={deliveries}/></>}{!hasOperation&&quietState}</section>;
  }
  if (visibleRows.length === 0) {
    if(alertsOnly)return <p className="rounded-xl border border-emerald-500/20 p-4 text-sm text-emerald-300">Nenhuma pendência operacional identificada neste recorte.</p>;
    // R55: sem pendencias o dinheiro nas rotas nao pode sumir.
    // O ramo abaixo e exclusivo: pulso nao aparece duas vezes na tela.
    if (openRoutes.length === 0 && pending.length === 0 && settlementTasks.length === 0) return null;

    return (
      <section aria-label="Prontidão e dinheiro nas rotas" className="space-y-2.5">
        <OperationReadiness routes={routes} deliveries={deliveries} pendingSettlements={settlementTasks.length} pendingSiteOrders={siteInbox.total} />
        <RouteCashPulse routes={cashPulseRoutes} deliveries={deliveries} /><CashCertainty routes={routes} deliveries={deliveries} />
      </section>
    );
  }

  return (
    <section aria-label="Prioridades e pulso operacional" className={alertsOnly?'':'rounded-[24px] border border-amber-500/15 bg-amber-500/[0.035] p-3'}>
      {/* No painel do sino o título e a contagem já vêm da Central de alertas. */}
      {!alertsOnly&&<div className="mb-2 flex items-center justify-between gap-3 px-1">
        <div>
          <p className="text-[11px] font-black text-amber-400">
            Ações recomendadas
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-600">
            Só aparece o que pede decisão agora
          </p>
        </div>
        <span className="rounded-full border border-zinc-700/70 bg-zinc-950/50 px-2.5 py-1 text-[11px] font-black tabular-nums text-zinc-300">
          {visibleActionRows.length} {visibleActionRows.length===1?'frente':'frentes'}
        </span>
      </div>}

      {!alertsOnly&&<><OperationReadiness routes={routes} deliveries={deliveries} pendingSettlements={settlementTasks.length} pendingSiteOrders={siteInbox.total} />
      <RouteCashPulse routes={cashPulseRoutes} deliveries={deliveries} /><CashCertainty routes={routes} deliveries={deliveries} /></>}

      <div className={alertsOnly?'divide-y divide-zinc-800/70 [&_[data-dfl-action-title]]:text-sm [&_[data-dfl-action-title]]:font-bold [&_[data-dfl-action-title]]:text-zinc-100 [&_[data-dfl-action-description]]:mt-1 [&_[data-dfl-action-description]]:text-xs':'space-y-1.5'}>
        {visibleRows.map((item) => {
          const queue = homeActionQueue(actionQueues[item.key] || []);
          const Icon = item.icon;
          const toneText = item.tone === 'red' ? 'text-red-400' : item.tone === 'amber' ? 'text-amber-400' : 'text-sky-400';
          // Na Central o item é uma linha de lista (cor só no ícone); fora dela mantém o cartão.
          const style = alertsOnly ? `${toneText} active:bg-zinc-900` :
            (item.tone === 'red' ? 'rounded-[16px] border border-red-500/20 bg-red-500/[0.05] px-3 '
              : item.tone === 'amber' ? 'rounded-[16px] border border-amber-500/20 bg-amber-500/[0.05] px-3 '
                : 'rounded-[16px] border border-sky-500/20 bg-sky-500/[0.05] px-3 ') + toneText;

          return (
            <div key={item.key} className="space-y-1">
            <button
              key={item.key}
              type="button"
              onClick={() => item.key==='site-completion-sync'?setExpandedQueue(current=>current===item.key?null:item.key):navigate(item.href)}
              aria-label={`${item.label}: ${item.count} pendência${item.count === 1 ? '' : 's'}. ${item.description}`}
              className={`flex min-h-14 w-full ${alertsOnly?'items-start':'items-center'} gap-3 py-2.5 text-left transition active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${style}`}
            >
              {/* Desenhos 24/25: na Central cada aviso é uma linha com ícone em quadro e link de ação. */}
              <span className={`grid shrink-0 place-items-center rounded-xl ${alertsOnly?`h-10 w-10 ${item.tone==='red'?'bg-red-500/10':item.tone==='amber'?'bg-amber-500/10':'bg-sky-500/10'}`:'h-8 w-8 bg-black/10'}`}>
                <Icon size={alertsOnly?19:14} />
              </span>

              <div className="min-w-0 flex-1">
                <p data-dfl-action-title className="break-words text-[11px] font-black leading-snug text-zinc-200">
                  {item.label}
                </p>
                <p data-dfl-action-description className="mt-0.5 break-words text-[11px] leading-relaxed text-zinc-400">
                  {LIGEIRO_DIAGNOSES.has(item.key)&&<><Zap size={11} aria-hidden="true" className="mr-0.5 inline text-sky-300"/><span className="font-bold text-sky-300">Ligeiro </span></>}{item.description}
                </p>
                {item.key==='pix-review'&&item.count===1&&<span aria-hidden="true" className="mt-1 block text-xs font-bold text-amber-300">Conferir pagamento</span>}
              </div>

              {(!alertsOnly||item.badge!==undefined||item.count>1)&&<span aria-hidden="true" className="shrink-0 rounded-lg bg-zinc-950/30 px-1.5 py-1 text-xs font-black tabular-nums">{item.badge ?? item.count}</span>}
              <ChevronRight size={14} className="shrink-0 opacity-60" />
            </button>
            {alertsOnly&&item.key==='notice-consent'&&onDeferOptional&&<button type="button" onClick={onDeferOptional} className="min-h-10 rounded-lg px-3 text-xs font-bold text-sky-300">Adiar lembrete por 1h</button>}
            {item.key==='site-completion-sync'&&expandedQueue===item.key&&<TerminalSyncQueue items={actionQueues[item.key]||[]} navigate={navigate}/>}
            {item.key!=='site-completion-sync'&&queue.total > 1 && (
              <div className={alertsOnly?'pl-11':'rounded-xl border border-zinc-800/80 bg-zinc-950/35 p-1.5'}>
                <button type="button" aria-expanded={expandedQueue === item.key}
                  aria-controls={`dfl-action-queue-${queueId}-${item.key}`}
                  onClick={() => setExpandedQueue((current) => current === item.key ? null : item.key)}
                  className="flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 text-[11px] font-bold text-sky-300 transition active:bg-zinc-900">
                  <span>Escolher entrega específica ({queue.total})</span>
                  <ChevronRight size={14} aria-hidden="true"
                    className={expandedQueue === item.key ? 'rotate-90 transition-transform' : 'transition-transform'} />
                </button>
                {expandedQueue === item.key && (
                  <div id={`dfl-action-queue-${queueId}-${item.key}`} className="max-h-80 space-y-1 overflow-y-auto px-1 pb-1">
                    {queue.entries.map((entry) => (
                      <button key={entry.id} type="button" onClick={() => navigate(entry.href)}
                        aria-label={`Abrir ${entry.title} para corrigir ${item.label.toLowerCase()}`}
                        className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-900/50 px-3 py-2 text-left transition active:bg-zinc-800">
                        <span className="min-w-0"><span className="block truncate text-[11px] font-black text-zinc-200">{entry.title}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-zinc-500">{entry.subtitle}</span></span>
                        <ChevronRight size={14} className="shrink-0 text-sky-400" aria-hidden="true" />
                      </button>
                    ))}
                    {queue.omitted > 0 && (
                      <p className="px-2 py-2 text-[11px] text-zinc-500">
                        Mais {queue.omitted} pendência{queue.omitted === 1 ? '' : 's'}.
                        Exibindo primeiro os {queue.entries.length} casos desta fila.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            </div>
          );
        })}
      </div>
      {settlementTasks.length > 1 && (
        <div className={alertsOnly?'border-t border-zinc-800/70 pt-1':'mt-2 rounded-2xl border border-amber-500/20 bg-zinc-950/60 p-2'}>
          <button type="button" aria-expanded={showSettlementQueue}
            onClick={() => setShowSettlementQueue((value) => !value)}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-xs font-black text-amber-200">
            <span>Acertos do expediente · {settlementPulse.people} pendência{settlementPulse.people===1?'':'s'}</span>
            <ChevronRight size={16} aria-hidden="true" className={showSettlementQueue ? 'rotate-90' : ''} />
          </button>
          {showSettlementQueue && (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {settlementTasks.map((task) => (
                <button key={task.sourceId} type="button"
                  onClick={() => navigate(`/motoboys/acerto?id=${encodeURIComponent(task.motoboy.id)}&date=${encodeURIComponent(task.date)}`)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-left active:bg-zinc-800">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-zinc-100">{task.motoboy.name}</span>
                    <span className="block text-[11px] text-zinc-500">{task.routes} rota{task.routes === 1 ? '' : 's'} · {task.deliveries} pedido{task.deliveries === 1 ? '' : 's'}</span>
                  </span>
                  <ChevronRight size={15} className="shrink-0 text-amber-400" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!alertsOnly && visibleActionRows.length > 2 && (
        <button
          type="button"
          aria-expanded={showAllActions}
          onClick={() => setShowAllActions((value) => !value)}
          className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/30 px-3 text-[11px] font-bold text-zinc-300 transition active:bg-zinc-800"
        >
          {showAllActions ? 'Recolher ações' : `Ver mais ${hiddenActions} ação${hiddenActions === 1 ? '' : 'ões'}`}
          <ChevronRight size={14} className={showAllActions ? '-rotate-90' : 'rotate-90'} />
        </button>
      )}
    </section>
  );
}
