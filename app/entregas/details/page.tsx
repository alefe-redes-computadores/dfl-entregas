// app/entregas/details/page.tsx
'use client';
import { resolveDestination } from '@/lib/operation/destination-authority';
import { reallocationTargets } from '@/lib/operation/reallocation';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { addressDetailsLine } from '@/lib/operation/address-reference';
import { ReallocateSheet } from '@/components/operation/ReallocateSheet';
import { OrderCancellationSheet, REFUND_METHODS } from '@/components/operation/OrderCancellationSheet';
import { cancellationChannel, settleCancellationRefund } from '@/lib/operation/order-cancellation';
import { writeClipboardText } from '@/lib/native/clipboard';
import { agreementLine } from '@/lib/integration/site-order';
import { operationalAttentionTasks } from '@/lib/operational-attention';
import { pixPriorityReason, siteDivergence } from '@/lib/operation/ligeiro-signals';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { LocationStatusCard } from '@/components/deliveries/LocationStatusCard';
import {kickManualPixConfirmation,kickSitePixConfirmation} from '@/lib/integration/client/r76KitchenKick';
import { DeliveryOriginBadge, deliveryShortChannel } from '@/components/deliveries/DeliveryOriginBadge';

import { Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import { reconcileBeverageCatalogLinks } from '@/lib/operation/beverage-normalization';
import { ProfileAvatar } from '@/components/customers/ProfileAvatar';
import { CustomerRelationshipPanel } from '@/components/customers/CustomerRelationshipPanel';
import { CustomerReviewPanel } from '@/components/customers/CustomerReviewPanel';
import { isOperationalCustomer } from '@/lib/customer-analytics';
import { useRouter, useSearchParams } from 'next/navigation';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { Ban, Share2, History,
  AlertTriangle,
  Banknote,
  Bike,
  CheckCircle2,
  Circle,
  CheckCheck,
  PackageCheck,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Clock3,
  CreditCard,
  CupSoda,
  Copy,
  Edit3,
  ExternalLink,
  Globe2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  QrCode,
  ShoppingBag,
  Smartphone,
  Store,
  UserRound,
  ShieldCheck,
  X,
  MoreHorizontal,
  ChefHat,
  RotateCcw, Shuffle } from 'lucide-react';
import { deliveryAttemptTimeline, retryAttemptLabel } from '@/lib/delivery-attempts';
import { isSuperadminUid } from '@/lib/access/roles';
import { deliveryMessageText } from '@/lib/whatsapp';
import { toast } from '@/lib/operational-toast';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SiteOrderSnapshot } from '@/components/home/SiteOrderSnapshot';
import { useAppStore } from '@/store/useAppStore';
import { OrderDetailPane, OrderDetailTabBar, type OrderDetailTab } from '@/components/deliveries/OrderDetailTabs';
import { CustomerRelationshipHistory } from '@/components/customers/CustomerRelationshipHistory';
import { customerAddresses } from '@/lib/customer-contact-book';
import { preparationItems, preparationProgress, hasPendingPreparationReview } from '@/lib/preparation-checklist';
import { PreparationReviewNotice } from '@/components/deliveries/PreparationReviewNotice';
import {
  fulfillmentLabel,
  fulfillmentOperationalLabel,
  getFulfillmentMode,
  isDeliveryFulfillment,
} from '@/lib/delivery-mode';
import { firstValidTimestamp, type TimestampLike } from '@/lib/reports/time';
import { routeStartedAt } from '@/lib/operational-time';
import { TrackingLinkLine } from '@/components/tracking/TrackingLinkLine';
import { AttemptEntry } from '@/components/operation/AttemptEntry';
import { openDflAdmin as openDflAdminBridge } from '@/lib/native/admin-bridge';
import {
  deliveryChannel,
  deliveryChannelLabel,
  deliveryReferenceLabel,
  operationalAddressLabel,
  siteStatusLabel,
  deliveryCustomerDisplayName,
} from '@/lib/delivery-presentation';
import { canMarkSitePickupReady, isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isSitePixAwaitingAdvance, SITE_PIX_HOLD_MESSAGE } from '@/lib/integration/site-order';
import { canMarkManualPickupReady } from '@/lib/integration/site-order';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { kickManualPickup, manualPickupResultDescription, kickBotRecovery } from '@/lib/integration/client/manualMessagingKick';
import { kickR76KitchenStage, kickSiteKitchenStage, kickSitePickupStage } from '@/lib/integration/client/r76KitchenKick';
import { r76KitchenPlan } from '@/lib/integration/r76KitchenPolicy';
import { isManualMarketplacePickup } from '@/lib/integration/manualPickupPolicy';
import { detailActionState } from '@/lib/operation/detail-action-state';
import { ReceiveLaterChoice, receiveLaterPatch, type ReceiveChoice } from '@/components/customers/ReceiveLaterChoice';
import { isPlatformManagedPayment, deriveDeliveryPaymentState, platformPaymentLabel } from '@/lib/delivery-finance';
import { receiptPaymentLabel } from '@/lib/settlement-receipt-presentation';
import { OrderFinanceSummary } from '@/components/operation/OrderFinanceSummary';
import { ObservationQuickEdit } from '@/components/deliveries/ObservationQuickEdit';
import { addressConfidence, addressConfidenceText } from '@/lib/operation/address-confidence';
import { LearnedDestinationCard } from '@/components/customers/LearnedDestinationCard';
import { redeliveryFeeDueCents } from '@/lib/delivery-finance';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { buildReturnHandover, RETURN_HANDOVER_REASONS } from '@/lib/operation/returned-handover';
import { deliveryAttemptLabel } from '@/lib/delivery-attempts';
import { knownDeliveryFee } from '@/lib/operation/delivery-fee';
import {OrderCommunicationPanel} from '@/components/messaging/OrderCommunicationPanel';
import {orderRecipient,maskContact} from '@/lib/operation/order-contact-scope';

const money = (value = 0) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const dateTime = (...values: TimestampLike[]) => {
  const date = firstValidTimestamp(...values);

  return date
    ? date.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
    : 'Não registrado';
};

function DeliveryDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const date = searchParams.get('date') || '';
  const deliveriesReturn = operationalBackTarget('/entregas/details', searchParams.toString()) || (date ? `/entregas?date=${encodeURIComponent(date)}` : '/entregas');
  const dateSuffix = date ? `&date=${encodeURIComponent(date)}` : '';
  const delivery = useAppStore((state) => state.deliveries.find((item) => item.id === id));
  const [previewOpen,setPreviewOpen] = useState(false);
  const privateView = useAppStore(state => state.isPrivacyMode);
  const [sharing,setSharing] = useState(false);
  const siteNote = delivery?.source_system === 'dfl_site' ? delivery.site_order_commercial?.order_note?.trim() : undefined;
  const orderNotes = Array.from(new Set([siteNote, delivery?.observation?.trim()].filter(Boolean))).join('\n');
  const route = useAppStore((state) =>
    state.routes.find((item) => item.id === delivery?.route_id),
  );
  const customer = useAppStore((state) =>
    state.customers.find((item) => item.id === delivery?.customer_id),
  );
  const allDeliveries = useAppStore(state=>state.deliveries);
  const stockProducts=useAppStore(state=>state.stockProducts);
  const beverageProducts=useMemo(()=>new Set(stockProducts.map(product=>product.id)),[stockProducts]);
  const beverageLinks=useMemo(()=>reconcileBeverageCatalogLinks(delivery?.drinks||'',delivery?.drinks_catalog_links),[delivery?.drinks,delivery?.drinks_catalog_links]);
  const driver = useAppStore((state) => state.motoboys.find((item) => item.id === route?.motoboy_id));
  const assemblyMember = useAppStore((state) => state.teamMembers.find((item) => item.id === route?.assembly_member_id));
  const isTrackingOwner = isSuperadminUid(useAppStore((state) => state.user?.uid));
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const allRoutes = useAppStore((state) => state.routes);
  const [reallocateOpen, setReallocateOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const togglePreparationItem = useAppStore((state) => state.togglePreparationItem);
  const acknowledgePreparationReview = useAppStore(state=>state.acknowledgePreparationReview);
  const [reviewBusy,setReviewBusy]=useState(false);
  const ifoodPendingConfirmations = useAppStore(
    (state) => state.ifoodPendingConfirmations,
  );
  const [orderTabRaw,setOrderTab]=useState<OrderDetailTab>('pedido');
  const [pixConfirmOpen,setPixConfirmOpen]=useState(false);
  const [moreOpen,setMoreOpen]=useState(false);
  const [pixConfirmBusy,setPixConfirmBusy]=useState(false);
  const [pixSiteSyncBusy,setPixSiteSyncBusy]=useState(false);
  const pixConfirmLock=useRef(false);
  const [pixRecoveryBusy,setPixRecoveryBusy]=useState(false);
  const [pixRecoveryOpen,setPixRecoveryOpen]=useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [receiveChoice, setReceiveChoice] = useState<ReceiveChoice>('now');
  const [isMarkingReady, setIsMarkingReady] = useState(false);
  const [isMarkingKitchen, setIsMarkingKitchen] = useState(false);
  const [confirmCardPaymentOpen, setConfirmCardPaymentOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverReason, setHandoverReason] = useState('');
  const [confirmCardPaymentBusy, setConfirmCardPaymentBusy] = useState(false);
  const cardPaymentLock = useRef(false);
  const readyLock = useRef(false);
  const kitchenLock = useRef(false);
  const completionLock = useRef(false);
  const [openingAdmin, setOpeningAdmin] = useState(false);
  const [isIfoodModalOpen, setIsIfoodModalOpen] = useState(false);
  const [inputCode, setInputCode] = useState('');

  if (!delivery) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-center">
        <AlertTriangle className="text-amber-400" size={36} />
        <div>
          <h1 className="font-heading text-xl font-bold text-zinc-100">Pedido não encontrado</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Ele pode ter sido removido ou ainda não sincronizou.
          </p>
        </div>
        <button
          onClick={() => router.replace(deliveriesReturn,{scroll:false})}
          className="rounded-xl bg-zinc-800 px-4 py-3 text-sm font-bold text-zinc-200"
        >
          Voltar aos pedidos
        </button>
      </div>
    );
  }


  const cancelled = isCancelledSiteDelivery(delivery);
  const name = deliveryCustomerDisplayName(delivery,customer?.name);
  const phone = orderRecipient(delivery);
  const mode = getFulfillmentMode(delivery);
  const paymentConfirmed = deriveDeliveryPaymentState(delivery) === 'paid';
  // Retirada e balcão: entregar ao cliente é a saída; a loja recusa enquanto o Pix antecipado não for confirmado.
  const pixHold = !cancelled && !delivery.completed && (mode === 'pickup' || mode === 'counter') && isSitePixAwaitingAdvance(delivery);
  const orderTabs: OrderDetailTab[] = ['pedido', ...(customer && isTrackingOwner && !isOperationalCustomer(customer) ? ['cliente' as const] : []), ...(isTrackingOwner ? ['mensagens' as const] : [])];
  const orderTab: OrderDetailTab = orderTabs.includes(orderTabRaw) ? orderTabRaw : 'pedido';
  // Pendência crítica nunca fica escondida: aba Pedido sinaliza Pix aguardando conferência.
  const orderTabAttention: OrderDetailTab[] = !cancelled && !isPlatformManagedPayment(delivery) && delivery.payment_method === 'pix' && !paymentConfirmed ? ['pedido'] : [];
  const isCardPickup = mode === 'pickup' && ['cartao', 'cartao_credito', 'cartao_debito'].includes(delivery.payment_method||'');
  const logistics = isDeliveryFulfillment(delivery);
  const modeLabel = fulfillmentLabel(delivery);
  const ModeIcon = mode === 'pickup' || mode === 'external_delivery' ? ShoppingBag : mode === 'counter' ? Store : Bike;

  const mapsUrl = logistics ? resolveDestination(delivery, customer).url : '';

  const customerCharge = delivery.customer_charge ?? delivery.value;
  const subsidy = delivery.ifood_subsidy || 0;
  // Uma linha por marco semântico, cronologia baseada em datas realmente gravadas.
  const historyRows = new Map<string,{key:string;label:string;at:Date;Icon:typeof Clock3;tone:string;detail?:string}>();
  const recordHistory=(key:string,label:string,Icon:typeof Clock3,tone:string,...values:TimestampLike[])=>{
    const at=firstValidTimestamp(...values);if(!at)return;
    const old=historyRows.get(key);if(!old||at.getTime()<old.at.getTime())historyRows.set(key,{key,label,at,Icon,tone});
  };
  recordHistory('received','Pedido recebido',ShoppingBag,'text-sky-300',delivery.created_at,delivery.createdAt);
  recordHistory('accepted','Pedido aceito',CheckCheck,'text-sky-300',delivery.site_order_accepted_at);
  for(const entry of delivery.site_order_timeline||[]){
    const label=siteStatusLabel(entry.status),key=String(label).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if(/pendente|recebido|cadastrado/.test(key))continue;
    if(/aceit/.test(key))recordHistory('accepted','Pedido aceito',CheckCheck,'text-sky-300',entry.occurred_at);
    else if(/prepar|produc/.test(key))recordHistory('prep','Início do preparo',Clock3,'text-amber-300',entry.occurred_at);
    else if(/pronto/.test(key))recordHistory('ready',mode==='pickup'?'Pronto para retirada':'Pedido pronto',PackageCheck,'text-violet-300',entry.occurred_at);
    else if(/rota|saiu/.test(key))recordHistory('route','Saiu para entrega',Bike,'text-sky-300',entry.occurred_at);
    else if(/final|conclu|entregue/.test(key))recordHistory('done','Pedido concluído',CheckCircle2,'text-emerald-300',entry.occurred_at);
    else if(/cancel/.test(key))recordHistory('cancel','Pedido cancelado',X,'text-red-300',entry.occurred_at);
    else recordHistory('site:'+key,label,Globe2,'text-zinc-300',entry.occurred_at);
  }
  recordHistory('prep','Início do preparo',Clock3,'text-amber-300',delivery.preparation_started_at);
  recordHistory('ready',mode==='pickup'?'Pronto para retirada':'Pedido pronto',PackageCheck,'text-violet-300',delivery.pickup_ready_at,delivery.preparation_ready_at);
  recordHistory('copy','Chave Pix copiada',Copy,'text-cyan-300',delivery.site_pix_key_copied_at);
  recordHistory('paid','Pix confirmado',QrCode,'text-emerald-300',delivery.site_payment_confirmed_at,delivery.manual_pix_confirmed_at);
  if(logistics&&route)recordHistory('route','Saiu para entrega',Bike,'text-sky-300',routeStartedAt(route));
  if(delivery.completed&&!cancelled)recordHistory('done',delivery.return_handover?'Concluído após retorno · '+delivery.return_handover.reason:'Pedido concluído',CheckCircle2,'text-emerald-300',delivery.completed_at);
  const attempts=deliveryAttemptTimeline(delivery.delivery_attempts);
  // Taxa de nova tentativa: recebida, aceita a receber, proposta sem aceite ou inexistente. Nunca soma ao pedido original.
  const retryReceived=(delivery.redelivery_fee_receipts||[]).reduce((sum,item)=>sum+item.amount_cents,0);
  const retryDue=redeliveryFeeDueCents(delivery),retryRequest=delivery.redelivery_request;
  const retryFeeText=retryDue?`${money(retryDue/100)} aceita, a receber`
    :retryRequest?.fee_state==='proposed'&&!delivery.redelivery_closure?`${money((retryRequest.fee_cents||0)/100)} aguardando o aceite do cliente`
    :retryReceived?`${money(retryReceived/100)} recebida`
    :'Sem cobrança adicional registrada';
  for(const attempt of attempts){const at=firstValidTimestamp(attempt.at);if(at)historyRows.set(attempt.key,{key:attempt.key,label:attempt.label,at,Icon:RotateCcw,tone:'text-amber-300',detail:attempt.detail});}
  // Uma jornada só: pedido de nova tentativa, decisão da loja e destino melhorado entram na mesma linha do tempo.
  const redispatched=firstValidTimestamp(delivery.redispatch?.at);
  if(redispatched&&retryAttemptLabel(delivery))historyRows.set('retry-out',{key:'retry-out',label:`${retryAttemptLabel(delivery)} ${delivery.completed?'entregue':'programada'}`,at:redispatched,Icon:RotateCcw,tone:'text-amber-300',detail:''});
  const retryAsked=firstValidTimestamp(retryRequest?.requested_at),retryDecided=firstValidTimestamp(retryRequest?.decided_at);
  if(retryAsked)historyRows.set('retry-asked',{key:'retry-asked',label:'Cliente pediu nova tentativa',at:retryAsked,Icon:RotateCcw,tone:'text-sky-300',detail:retryRequest?.note||retryRequest?.reference||''});
  if(retryDecided)historyRows.set('retry-decided',{key:'retry-decided',label:retryRequest?.status==='declined'?'Loja recusou a nova tentativa':'Loja confirmou a nova tentativa',at:retryDecided,Icon:CheckCircle2,tone:'text-emerald-300',detail:''});
  (delivery.destination_history||[]).forEach((item,index)=>{const at=firstValidTimestamp(item.at);if(at)historyRows.set('destination-'+index,{key:'destination-'+index,label:'Localização ou referência atualizada',at,Icon:RotateCcw,tone:'text-sky-300',detail:item.source==='site'?'Enviada pelo cliente no Site':item.source==='ligacao'?'Informada por ligação':item.source==='whatsapp'?'Informada pelo WhatsApp':'Informada ao operador'});});
  const chronologicalHistory=[...historyRows.values()].sort((a,b)=>a.at.getTime()-b.at.getTime()||a.key.localeCompare(b.key));

  const canConfirmPix=mode!=='external_delivery'&&!delivery.receipt_authority&&isTrackingOwner&&!cancelled&&delivery.payment_method==='pix'&&!paymentConfirmed&&!delivery.payment_splits?.length&&Number.isFinite(customerCharge)&&customerCharge>0&&(delivery.source_system==='dfl_site'||(!delivery.external_order_id&&!delivery.operational_dismissed_at&&!delivery.developer_test&&!delivery.owner_order_context));
  const canRequestPixNotice=delivery.source_system==='dfl_site'||(!delivery.completed&&delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true&&['delivery','pickup'].includes(mode));
  const confirmPixReceipt=async()=>{
    if(!canConfirmPix||pixConfirmLock.current)return;
    pixConfirmLock.current=true;setPixConfirmBusy(true);
    try{
      const requestNotice=canRequestPixNotice;
      const latest=useAppStore.getState().deliveries.find(d=>d.id===delivery.id);
      if(!latest||latest.fulfillment_mode==='external_delivery'||latest.updated_at!==delivery.updated_at||latest.payment_method!=='pix'||deriveDeliveryPaymentState(latest)==='paid'||isCancelledSiteDelivery(latest)||latest.payment_splits?.length){setPixConfirmOpen(false);toast.warning('O pedido mudou. Confira os dados atualizados antes de confirmar.');return;}
      await updateDelivery(delivery.id,{is_paid:true,payment_state:'paid',pix_confirmation_notify_requested:requestNotice});
      setPixConfirmOpen(false);toast.success('Pix registrado. Confira a sincronização e o aviso na auditoria.');
    }catch(error){toast.error('Não foi possível registrar o Pix.',{description:error instanceof Error?error.message:'Confira o estado do pedido antes de tentar novamente.'});}
    finally{pixConfirmLock.current=false;setPixConfirmBusy(false);}
  };

  const paymentIcon =
    delivery.payment_method === 'dinheiro'
      ? Banknote
      : delivery.payment_method === 'pix'
        ? QrCode
        : CreditCard;

  const PaymentIcon = paymentIcon;
  const isIfood = delivery.origin === 'ifood' || !delivery.origin;
  const channel = deliveryChannel(delivery);
  const visibleOrderReference = deliveryReferenceLabel(delivery);
  // O último código do cliente é histórico: nunca preenchê-lo em outra entrega.
  const savedConfirmationCode = orderConfirmationCode(delivery.confirmation_code);
  const normalizedIfoodId = (delivery.ifood_id || '').replace(/\D/g, '').slice(0, 8);
  const normalizedConfirmationCode = savedConfirmationCode;
  const externalPending = isIfood
    ? ifoodPendingConfirmations.find(
        (item) =>
          (item.status || 'pending') === 'pending' &&
          (item.delivery_id === delivery.id ||
            (normalizedIfoodId.length === 8 &&
              (item.ifood_id || '').replace(/\D/g, '').slice(0, 8) ===
                normalizedIfoodId)),
      )
    : undefined;
  const confirmationReturn =
    `/entregas/details?id=${encodeURIComponent(delivery.id)}${dateSuffix}`;
  const routeIsClosed = logistics && route?.status === 'fechada';
  // Pedido que voltou está na loja: a ficha leva ao retorno, sem sugerir a baixa como próximo passo.
  const returnedToStore = !cancelled && isAwaitingRedelivery(delivery);
  const operationalStartedAt = route ? routeStartedAt(route) : '';
  const routeNotStarted =
    logistics && (!route || (route.status === 'aberta' && !operationalStartedAt));
  // R303: um CTA contextual, preservando as duas autoridades de prontidão.
  const sitePickup = delivery.source_system === 'dfl_site' && mode === 'pickup';
  const marketplacePickup = mode === 'pickup' && delivery.source_system !== 'dfl_site' && ['ifood','food99','keeta'].includes(String(delivery.origin)) && !delivery.completed && !delivery.pickup_ready_at;
  const canSetReady = sitePickup ? canMarkSitePickupReady(delivery) : canMarkManualPickupReady(delivery) || marketplacePickup;
  const siteKitchenStatus = String(delivery.site_order_status || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const siteKitchenPreparing = delivery.source_system === 'dfl_site' &&
    /producao|pronto|saiu|finaliz/.test(siteKitchenStatus);
  const siteKitchenReady = delivery.source_system === 'dfl_site' &&
    /pronto|saiu|finaliz/.test(siteKitchenStatus);
  const canManageKitchen = !cancelled && !delivery.completed &&
    (mode === 'pickup' || mode === 'counter' || mode === 'delivery' || (mode==='external_delivery'&&['ifood','food99','keeta'].includes(String(delivery.origin)))) && !operationalStartedAt && !delivery.pickup_ready_at &&
    !(delivery.source_system === 'dfl_site' && /cancel|finaliz|saiu/.test(siteKitchenStatus));
  const actionState = detailActionState({
    pickup: mode === 'pickup', completed: delivery.completed === true, cancelled,
    ready: Boolean(delivery.pickup_ready_at), canMarkReady: canSetReady,
    logistics, routeAvailable: Boolean(route),
    routeStarted: Boolean(operationalStartedAt), routeClosed: Boolean(routeIsClosed),
  });

  // Feedback tátil nunca deve impedir persistência, confirmação ou navegação.
  const vibrate = async (style: ImpactStyle) => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Haptics.impact({ style });
    } catch {
      // Android sem haptics ou plugin indisponível: operação continua normalmente.
    }
  };

  const openDflAdmin = async () => {
    if (!delivery.external_order_id) {
      toast.error("Este pedido não possui vínculo com o DFL Admin.");
      return;
    }

    if (openingAdmin) return;
    setOpeningAdmin(true);
    try {
      await vibrate(ImpactStyle.Light);
      const result = await openDflAdminBridge(
        delivery.external_order_id,
        delivery.completed ? "concluidos" : "expedicao",
      );
      if (!result.opened) {
        toast.error(result.message || "Não foi possível abrir o DFL Admin.");
      } else if (result.target === "browser") {
        toast.info("DFL Admin não instalado. Abrindo no navegador.");
      }
    } finally {
      setOpeningAdmin(false);
    }
  };

  const openWhatsApp = () => {
    if (!phone) {
      toast.error('Este pedido não possui destinatário válido. Confira o contato antes de abrir o WhatsApp.');
      return;
    }

    window.open(`https://wa.me/${phone.slice(1)}`, '_blank','noopener,noreferrer');
  };

  const copyIfoodValue = async (value: string, label: string) => {
    if (!value) {
      toast.error(`${label} não informado.`);
      return;
    }

    try {
      await vibrate(ImpactStyle.Light);
      await writeClipboardText(value);
      toast.success(`${label} copiado.`);
    } catch {
      toast.error(`Não foi possível copiar ${label.toLowerCase()}.`);
    }
  };

  const openIfoodConfirmation = async () => {
    await vibrate(ImpactStyle.Medium);

    if (normalizedIfoodId.length === 8) {
      try {
        await writeClipboardText(normalizedIfoodId);
      } catch {
        // Os dados permanecem visíveis e copiáveis na tela do portal.
      }
    }

    const pendingSuffix = externalPending
      ? `&pendingId=${encodeURIComponent(externalPending.id)}`
      : '';

    router.replace(
      `/confirmar?orderId=${encodeURIComponent(normalizedIfoodId)}&code=${encodeURIComponent(
        normalizedConfirmationCode,
      )}${pendingSuffix}&deliveryId=${encodeURIComponent(delivery.id)}&returnTo=${encodeURIComponent(confirmationReturn)}`,
    );
  };

  const markKitchenStage = async (step:'preparing'|'ready') => {
    if(!canManageKitchen || kitchenLock.current || isMarkingKitchen) return;
    if(step==='ready'&&hasPendingPreparationReview(delivery)){toast.info('Confira as alterações do pedido antes de marcar pronto.');return;}
    if(step==='ready' && ((mode!=='delivery'&&mode!=='external_delivery'&&mode!=='counter') || !(delivery.preparation_started_at || siteKitchenPreparing))) {
      toast.info('Registre o início do preparo antes de marcar pronto.');return;
    }
    if ((step==='preparing' && (delivery.preparation_started_at || siteKitchenPreparing)) ||
        (step==='ready' && (delivery.preparation_ready_at || siteKitchenReady))) return;
    kitchenLock.current=true;setIsMarkingKitchen(true);
    try {
      const now=new Date().toISOString();
      await updateDelivery(delivery.id,step==='preparing'?{preparation_started_at:now}:{preparation_ready_at:now});
      toast.success(step==='preparing'?'Início do preparo registrado.':'Pedido pronto registrado no DFL.');
      if (delivery.source_system === 'dfl_site') {
        // O Site e a unica autoridade de estado comercial e de mensagens.
        // Resposta incerta NUNCA gera um segundo evento automatico.
        void kickSiteKitchenStage(delivery.id,step).then(result=>{
          if(result.status==='queued')toast.success('Etapa de cozinha na fila.',{description:'Acompanhe a confirmação da mensagem separadamente.'});
          else if(result.status==='duplicate')toast.info('Etapa já reconhecida pela integração.');
          else toast.warning('Etapa salva no Entregas. Sincronização com Site pendente de confirmação.',{description:'Não repita o clique; a reconciliação usa o mesmo identificador.'});
        }).catch(()=>toast.warning('Etapa salva. Integração com Site sem confirmação.'));
        return;
      }
      if(mode==='external_delivery'){
        if(delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true&&delivery.manual_contact_revision){
          void kickBotRecovery(delivery.id,delivery.manual_contact_revision,[step==='preparing'?'order.production':'order.ready']).then(result=>{
            if(!result.ok)toast.warning('Etapa salva; aviso não confirmado. Confira a central.');
          }).catch(()=>toast.warning('Etapa salva; aviso sem confirmação.'));
        }
        return;
      }
      if(mode==='pickup'&&(delivery.origin==='loja'||isManualMarketplacePickup(delivery))&&step==='preparing'&&delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true){
        void kickManualPickup(delivery.id,'preparing').then(result=>{
          if(result.status==='queued')toast.info('Aviso de preparo na fila. Recebimento ainda não confirmado.');
          else if(result.status==='duplicate')toast.info('Aviso de preparo já reservado.');
          else toast.info('Preparo registrado; aviso não confirmado.',{description:manualPickupResultDescription(result)});
        }).catch(()=>toast.warning('Preparo registrado; resposta do aviso incerta.'));
        return;
      }
      // R76 P2: falha/indefinição do aviso nunca desfaz a etapa operacional.
      // Apenas entrega DFL consentida, com evidência persistida; servidor revalida.
      if(mode==='delivery' && delivery.notify_whatsapp===true && delivery.manual_messaging_opt_in_v1===true &&
        r76KitchenPlan({...delivery,id:delivery.id,...(step==='preparing'?{preparation_started_at:now}:{preparation_ready_at:now})},step).eligible){
        void kickR76KitchenStage(delivery.id,step).then(result=>{
          if(result.status==='queued')toast.info('Aviso de cozinha na fila. Recebimento não confirmado.');
          else if(result.status==='review_required')toast.warning('Etapa salva; aviso precisa de auditoria. Não reenviar.');
          else if(result.status==='duplicate')toast.info('Aviso desta etapa já reservado.');
        }).catch(()=>toast.warning('Etapa salva; resposta do aviso incerta. Não reenviar.'));
      }
    }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível registrar a etapa.');}
    finally{kitchenLock.current=false;setIsMarkingKitchen(false);}
  };

  const markPickupReady = async () => {
    if (readyLock.current) return;
    if(hasPendingPreparationReview(delivery)){toast.info('Confira as alterações do pedido antes de marcar pronto.');return;}
    if (delivery.source_system === 'dfl_site') {
      if (!canMarkSitePickupReady(delivery) || isMarkingReady) return;
    } else if (marketplacePickup) {
      if (isMarkingReady) return;
    } else if (!canMarkManualPickupReady(delivery) || isMarkingReady) return;
    const manualPickup = canMarkManualPickupReady(delivery)||isManualMarketplacePickup(delivery);
    readyLock.current = true;
    setIsMarkingReady(true);
    void vibrate(ImpactStyle.Light);
    try {
      await updateDelivery(delivery.id, { pickup_ready_at: new Date().toISOString() });
      if (manualPickup) {
        toast.success('Pronto para retirada registrado.');
        if (delivery.notify_whatsapp === true && delivery.manual_messaging_opt_in_v1 === true) {
          // R301: o produtor só consulta o documento após a escrita confirmada.
          void kickManualPickup(delivery.id, 'ready').then(messaging => {
            if (messaging.status === 'queued') toast.info('Aviso de retirada na fila.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'off' || messaging.status === 'skipped') toast.info('Prontidão salva; aviso suprimido.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'duplicate') toast.info('Aviso já reservado.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'failed') toast.warning('Prontidão salva; aviso não confirmado.', {description:manualPickupResultDescription(messaging)});
          }).catch(() => toast.warning('Prontidão salva; status do aviso indisponível.'));
        }
      } else if(marketplacePickup) {
        toast.success('Retirada pronta no DFL. A plataforma continua responsável por seus próprios avisos.');
      } else {
        toast.success('Prontidão registrada no DFL. Sincronizando com o Site...');
        void kickSitePickupStage(delivery.id,'ready').then(result=>{
          if(result.status==='queued'||result.status==='duplicate')toast.success('Atualização de retirada na fila ou já registrada.');
          else toast.warning('Pronto salvo no DFL; confirmação do Site pendente. Não marque novamente.');
        }).catch(()=>toast.warning('Pronto salvo; sincronização com o Site ainda não confirmada.'));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao registrar prontidão.');
    } finally { readyLock.current = false; setIsMarkingReady(false); }
  };

  const executeCompletion = async (codeToSave?: string) => {
    if (returnedToStore && !handoverReason) { toast.error('Informe o motivo para concluir um pedido que voltou.'); return; }
    if (cancelled || delivery.completed || isCompleting || completionLock.current) return;
    if((mode==='pickup'||mode==='counter')&&hasPendingPreparationReview(delivery)){toast.info('Confira as alterações antes de concluir.');return;}
    if ((mode === 'pickup' && !delivery.pickup_ready_at)||(mode==='counter'&&!delivery.preparation_ready_at)) return;
    completionLock.current = true;
    setIsCompleting(true);
    const payload = {
      completed: true,
      ...(codeToSave ? { confirmation_code: codeToSave } : {}),
      ...receiveLaterPatch(delivery, receiveChoice),
    };

    try {
      // Exceção de retorno: motivo, autor e horário vão no pedido, sobre a versão que está na tela.
      if (returnedToStore) await updateDelivery(delivery.id, { ...payload, return_handover: buildReturnHandover(delivery, handoverReason, useAppStore.getState().user?.uid, new Date().toISOString()) }, undefined, delivery.updated_at ?? null);
      else await updateDelivery(delivery.id, payload);
      // Após persistir, falha do plugin não pode ser tratada como falha da baixa.
      void vibrate(ImpactStyle.Medium);
      setIsIfoodModalOpen(false);
      setInputCode('');
      toast.success(
        mode === 'external_delivery'
          ? `Entrega parceira ${delivery.origin === 'keeta' ? 'Keeta' : delivery.origin === 'food99' ? '99Food' : delivery.origin === 'ifood' ? 'iFood' : ''} concluída.`
          : mode === 'pickup'
          ? 'Retirada concluída.'
          : mode === 'counter'
            ? 'Pedido de balcão concluído.'
            : 'Entrega concluída com sucesso.',
      );

      // R299 P5: conclusão persistida devolve à Home operacional e às rotas.
      // A confirmação financeira e a confirmação iFood seguem independentes.
      // R83: a baixa operacional e definitiva mesmo se o relay tiver resposta incerta.
      // A sincronizacao reversa usa identidade estavel; nao reenviar mensagens do Site.
      if(mode==='pickup' && delivery.source_system==='dfl_site') {
        void kickSitePickupStage(delivery.id,'completed').then(result=>{
          if(result.status!=='queued' && result.status!=='duplicate')
            console.warn('[R83 pickup] conclusão salva; Site aguardando confirmação de ACK',result.reason||result.status);
        }).catch(()=>console.warn('[R83 pickup] conclusão salva; ACK do Site incerto'));
      }
      if(mode==='pickup'&&delivery.source_system!=='dfl_site'&&(delivery.origin==='loja'||isManualMarketplacePickup(delivery))&&delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true){
        void kickManualPickup(delivery.id,'completed').then(result=>{
          if(result.status==='queued')toast.info('Aviso de retirada concluída na fila.');
          else if(result.status==='duplicate')toast.info('Aviso de conclusão já reservado.');
          else toast.info('Retirada concluída; aviso não confirmado.',{description:manualPickupResultDescription(result)});
        }).catch(()=>toast.warning('Retirada concluída; status do aviso indisponível.'));
      }
      router.replace(operationalBackTarget('/entregas/details',searchParams.toString())||'/');
    } catch (error) {
      void vibrate(ImpactStyle.Heavy);
      toast.error('Não foi possível concluir o pedido.', {
        description: error instanceof Error && error.message === SITE_PIX_HOLD_MESSAGE
          ? SITE_PIX_HOLD_MESSAGE : 'O estado anterior foi restaurado. Tente novamente.',
      });
    } finally {
      completionLock.current = false;
      setIsCompleting(false);
    }
  };

  // Nunca inferir quitacao a partir de completed: o pagamento precisa de evidencia humana.
  const confirmCardPickupPayment = async () => {
    if (!isCardPickup || !delivery.completed || paymentConfirmed || cancelled || cardPaymentLock.current) return;
    cardPaymentLock.current = true;
    setConfirmCardPaymentBusy(true);
    try {
      await updateDelivery(delivery.id, { is_paid: true, payment_state: 'paid' });
      setConfirmCardPaymentOpen(false);
      toast.success('Pagamento em cartão confirmado e registrado.');
    } catch (error) {
      toast.error('Não foi possível confirmar o cartão.', {
        description: error instanceof Error ? error.message : 'Pagamento preservado para conferência.',
      });
    } finally {
      cardPaymentLock.current = false;
      setConfirmCardPaymentBusy(false);
    }
  };

  const handleCompletionAction = async () => {
    if (cancelled || isCompleting || completionLock.current) return;
    await vibrate(ImpactStyle.Light);

    if (delivery.completed) {
      if (routeIsClosed) {
        toast.error('Reabra a rota antes de desfazer esta baixa.', {
          description: 'Isso evita deixar uma rota fechada com entrega pendente.',
        });
        return;
      }

      completionLock.current = true;
      setIsCompleting(true);
      try {
        await updateDelivery(delivery.id, { completed: false });
        toast.success('Baixa desfeita.');
      } catch {
        toast.error('Não foi possível desfazer a baixa.');
      } finally {
        completionLock.current = false;
        setIsCompleting(false);
      }
      return;
    }

    if ((mode === 'pickup' && !delivery.pickup_ready_at)||(mode==='counter'&&!delivery.preparation_ready_at)) {
      toast.info('Marque o pedido como pronto antes de concluir.');
      return;
    }

    if (logistics) {
      if (!route) {
        toast.error('Esta entrega não possui uma rota válida.');
        return;
      }
      if (route.status === 'fechada') {
        toast.error('A rota está fechada. Reabra-a antes de dar baixa.');
        return;
      }
      if (!routeStartedAt(route)) {
        toast.error('Inicie a rota antes de dar baixa nesta entrega.');
        return;
      }
    }

    const skipsIfoodCode = mode==='external_delivery'||delivery.payment_method === 'dinheiro' || delivery.payment_method?.includes('cartao');
    if (isIfood && !skipsIfoodCode && !savedConfirmationCode) {
      setInputCode('');
      setIsIfoodModalOpen(true);
      return;
    }

    await executeCompletion(savedConfirmationCode);
  };

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-300">
      <header className="flex items-center gap-3">
        <button
          onClick={() => router.replace(deliveriesReturn,{scroll:false})}
          aria-label="Voltar"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-zinc-400"
        >
          <ChevronLeft size={21} />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-amber-500">
            Ficha do pedido
          </p>
          <h1 className="truncate font-heading text-xl font-bold text-zinc-50">{name}</h1>
          {!cancelled&&retryAttemptLabel(delivery)&&<p data-retry-identity className="text-xs font-semibold text-amber-300">{retryAttemptLabel(delivery)}</p>}
        </div>

      </header>

      {logistics&&!cancelled&&!delivery.completed&&orderTab==='pedido'&&<LocationStatusCard key={delivery.id} delivery={delivery} customer={customer} onSaveOrder={link=>updateDelivery(delivery.id,{maps_link:link})} onSaveCustomer={customer&&isTrackingOwner&&!isOperationalCustomer(customer)?patch=>useAppStore.getState().updateCustomer(customer.id,patch):undefined}/>}
      {!cancelled&&siteDivergence(delivery)&&<div data-ligeiro-divergence className="rounded-2xl bg-sky-500/[.05] px-3"><LigeiroNote domain="rotas" text={siteDivergence(delivery)!}/></div>}
      {!cancelled&&!delivery.completed&&operationalAttentionTasks([delivery]).some(task=>task.kind==='pix_pending')&&<div data-ligeiro-pix className="rounded-2xl bg-emerald-500/[.05] px-3"><LigeiroNote domain="financeiro" text={`Pix a conferir · ${pixPriorityReason(delivery,route).toLowerCase()}. Confirme somente após verificar o recebimento.`}/></div>}

      {cancelled && (
        <section className="rounded-2xl border border-red-500/30 bg-red-500/[.06] p-4">
          <p className="font-black uppercase text-red-400">Pedido cancelado</p>
          {delivery.order_cancellation && <>
            <p className="mt-2 break-words text-sm text-zinc-200">{delivery.order_cancellation.reason}</p>
            <p className="mt-1 text-xs text-zinc-400">{delivery.order_cancellation.by_name} · {dateTime(delivery.order_cancellation.at)}</p>
            {delivery.order_cancellation.delivered_before && <p className="mt-1 text-xs text-zinc-400">Cancelado depois de entregue · produtos {delivery.order_cancellation.stock_recovered ? 'voltaram para a loja' : 'não voltaram'}.</p>}
            {delivery.order_cancellation.settlement !== 'unpaid' && <p className={`mt-1 text-xs ${delivery.order_cancellation.settlement === 'refund_pending' ? 'font-bold text-amber-300' : 'text-zinc-400'}`}>
              {delivery.order_cancellation.settlement === 'refund_pending' ? `Estorno pendente de ${money((delivery.order_cancellation.pending_cents || 0) / 100)}`
                : delivery.order_cancellation.settlement === 'refunded' ? `Estorno registrado de ${money((delivery.order_cancellation.refund?.amount_cents || 0) / 100)}`
                : `Valor mantido por acordo: ${delivery.order_cancellation.agreement}`}
            </p>}
            {delivery.order_cancellation.settlement === 'refund_pending' && <PremiumChoicePicker label="Registrar devolução" value="" onChange={value => {
              if (!value) return;
              void updateDelivery(delivery.id, settleCancellationRefund(delivery, { amountCents: delivery.order_cancellation!.pending_cents || 0, method: value as 'pix' }, new Date().toISOString()), undefined, delivery.updated_at ?? null)
                .then(() => toast.success('Devolução registrada.')).catch(() => toast.error('Não foi possível registrar a devolução.'));
            }} options={[{ value: '', label: 'Registrar devolução feita por…' }, ...REFUND_METHODS]} />}
          </>}
          <p className="mt-2 text-xs text-zinc-500">Somente leitura. O histórico está preservado.</p>
        </section>
      )}
      <section aria-label="Situação do pedido" className="space-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <DeliveryOriginBadge channel={channel} square/>
          <div className="min-w-0 flex-1">
            <p className="break-words text-base font-black leading-snug text-zinc-100">{visibleOrderReference}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500"><ModeIcon size={13} aria-hidden="true"/>{deliveryShortChannel(channel)} · {modeLabel}</p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-black ${cancelled ? 'bg-red-500/15 text-red-300' : delivery.completed ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
            {cancelled ? 'Cancelado' : returnedToStore ? 'Voltou à loja' : delivery.completed ? (logistics ? 'Entregue' : 'Concluído') : mode === 'pickup' && delivery.pickup_ready_at ? 'Pronto' : logistics && operationalStartedAt ? 'Em rota' : channel === 'site' && logistics ? (route ? 'Aguardando saída' : 'Aguardando rota') : 'Pendente'}
          </span>
          {channel === 'site' && delivery.external_order_id && (
            <button type="button" onClick={() => void openDflAdmin()} disabled={openingAdmin} aria-label="Abrir pedido no DFL Admin" title="Abrir pedido no DFL Admin" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-sky-300 active:bg-zinc-900 disabled:opacity-50">
              {openingAdmin ? <Loader2 size={18} className="animate-spin"/> : <ExternalLink size={18}/>}
            </button>
          )}
        </div>
        {/* Etapa comercial só informa enquanto o pedido está aberto; depois de concluído ela contradiz a operação. */}
        {channel === 'site' && !cancelled && !delivery.completed && delivery.site_order_status && (
          <p className="text-xs text-zinc-400" aria-label="Preparo comercial informado pelo Site">No Site: <strong className="text-zinc-100">{siteStatusLabel(delivery.site_order_status)}</strong>{!operationalStartedAt && ' · a saída da rota é registrada aqui'}</p>
        )}
        <LearnedDestinationCard delivery={delivery} customer={customer}/>
        <OrderFinanceSummary delivery={delivery} confirmed={paymentConfirmed && !cancelled}
          amount={cancelled ? money(0) : money(customerCharge)}
          note={cancelled ? <p className="mt-1 text-xs text-zinc-500">Valor original: {money(customerCharge)}</p> : subsidy > 0 || knownDeliveryFee(delivery) !== null ? <>{subsidy > 0 && <p className="mt-1 text-[11px] text-zinc-500">Total econômico {money(delivery.value)} · iFood {money(subsidy)}</p>}{knownDeliveryFee(delivery) !== null && <p data-dfl-fee-line className="mt-1 text-[11px] text-zinc-500">{knownDeliveryFee(delivery) === 0 ? 'Entrega grátis' : `Inclui ${money(knownDeliveryFee(delivery)!)} de entrega`}</p>}</> : null}
          status={<>
            <span className="inline-flex items-center justify-end gap-1.5 first-letter:uppercase">
              {isPlatformManagedPayment(delivery)?<ShoppingBag size={15}/>:<PaymentIcon size={15}/>}
              {isPlatformManagedPayment(delivery)?platformPaymentLabel(delivery):delivery.payment_splits?.length?'Dividido':paymentConfirmed ? (delivery.payment_method==='pix'?'Pix confirmado':'Pagamento confirmado') : isCardPickup && delivery.completed ? 'Cartão · recebimento a conferir' : ({pix:'Pix',cartao:'Cartão',dinheiro:'Dinheiro'} as Record<string,string>)[delivery.payment_method||'']||delivery.payment_method}
            </span>
            {!isPlatformManagedPayment(delivery) && delivery.payment_splits?.map(part => <span key={part.method} data-split-part={part.method} className="mt-0.5 block text-xs font-normal tabular-nums text-zinc-300">{receiptPaymentLabel(part.method)} {money(part.amountCents / 100)}</span>)}
            {paymentConfirmed && !cancelled && !isPlatformManagedPayment(delivery) && <span className="mt-0.5 block text-xs font-normal text-zinc-500">{redeliveryFeeDueCents(delivery) ? 'Não cobrar o pedido de novo' : 'Não cobrar'}</span>}
            {paymentConfirmed && !cancelled && delivery.origin==='ifood' && !isPlatformManagedPayment(delivery) && !delivery.manual_pix_confirmed_at && <span className="block text-xs font-normal text-zinc-500">Pedido iFood · repasse da plataforma não é conferido aqui</span>}
          </>} />
      </section>

      <OrderDetailTabBar value={orderTab} onChange={setOrderTab} available={orderTabs} attention={orderTabAttention}/>
      <OrderDetailPane tab="pedido" active={orderTab}>
      {isTrackingOwner && !privateView && mode==='delivery' && route && routeStartedAt(route) && !cancelled && !delivery.completed && !returnedToStore && <TrackingLinkLine deliveryId={delivery.id}/>}
      {isTrackingOwner && !privateView && mode==='delivery' && route && !cancelled && !delivery.completed && (() => {
        const message = previewOpen ? deliveryMessageText(delivery,customer?.name,undefined,[delivery],
          typeof delivery.order_index==='number'?delivery.order_index+1:undefined,
          driver?.ifood_confirmation_mode || 'store', driver?.message_detail_mode || 'compact', customer) : '';
        const act = async (share:boolean) => {
          if (sharing || !message) return;
          setSharing(true);
          try {
            if (share) await navigator.share({text:message});
            else { await writeClipboardText(message); toast.success('Pedido copiado.'); }
          } catch(error) {
            if (!(error instanceof Error && error.name==='AbortError')) toast.error(share?'Não foi possível compartilhar.':'Não foi possível copiar.');
          } finally { setSharing(false); }
        };
        return <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3">
          <button type="button" aria-expanded={previewOpen} onClick={()=>setPreviewOpen(open=>!open)} className="flex min-h-11 w-full items-center gap-2 text-sm font-bold"><Bike size={17}/>Mensagem para o entregador<ChevronRight size={16} className={previewOpen?'ml-auto rotate-90':'ml-auto'}/></button>
          {previewOpen && <>
            <p className="whitespace-pre-wrap rounded-xl bg-emerald-500/[.06] p-3 text-xs leading-relaxed text-zinc-200 [overflow-wrap:anywhere]">{message || 'Prévia indisponível'}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={!message||sharing} onClick={()=>void act(false)} className="min-h-11 flex-1 rounded-xl bg-zinc-800 text-sm font-bold">Copiar</button>
              {typeof navigator!=='undefined' && typeof navigator.share==='function' && <button type="button" disabled={!message||sharing} onClick={()=>void act(true)} className="min-h-11 flex-1 rounded-xl bg-emerald-400 text-sm font-bold text-zinc-950">Compartilhar</button>}
            </div>
          </>}
        </section>;
      })()}
      </OrderDetailPane>
      <OrderDetailPane tab="mensagens" active={orderTab}>
      {isTrackingOwner&&<OrderCommunicationPanel key={delivery.id} delivery={delivery}/>}
      </OrderDetailPane>
      <OrderDetailPane tab="pedido" active={orderTab}>
      {mode!=='external_delivery'&&!cancelled&&delivery.payment_method==='pix'&&(!paymentConfirmed||Boolean(delivery.site_pix_key_copied_at)||(isTrackingOwner&&delivery.source_system==='dfl_site'&&Boolean(delivery.site_payment_confirmed_at)))&&<section aria-label="Conferência Pix" className={'rounded-2xl border p-3.5 '+(paymentConfirmed?'border-emerald-500/25 bg-emerald-500/[.05]':'border-[#BE9C52]/60 bg-[#BE9C52]/[.08]')}>
        <p className={'flex items-center gap-2 text-sm font-black '+(paymentConfirmed?'text-emerald-300':'text-[#D9BE84]')}><QrCode size={17}/>{paymentConfirmed?'Pix confirmado · não cobrar':'Pix aguardando conferência'}<span className="ml-auto tabular-nums">{money(customerCharge)}</span></p>
        {delivery.site_pix_key_copied_at&&<p className="mt-1 text-xs text-zinc-300">Chave Pix copiada · {dateTime(delivery.site_pix_key_copied_at)}. Não comprova pagamento.</p>}
        {isTrackingOwner&&delivery.source_system==='dfl_site'&&paymentConfirmed&&delivery.site_payment_confirmed_at&&<><p className="mt-2 text-xs text-zinc-400">Pagamento registrado. Se o Site ainda estiver pendente, sincronize a confirmação já gravada, sem cobrar ou registrar de novo.</p><button type="button" disabled={pixSiteSyncBusy} onClick={async()=>{if(pixSiteSyncBusy)return;setPixSiteSyncBusy(true);try{const result=await kickSitePixConfirmation(delivery.id);if(result.ok&&result.status==='confirmed')toast.success('Confirmação financeira sincronizada com o Site.');else toast.warning('Sincronização ainda não comprovada. O pagamento continua registrado.');}catch{toast.warning('Sincronização indisponível. O pagamento foi preservado.');}finally{setPixSiteSyncBusy(false);}}} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[.06] px-3 text-xs font-bold text-sky-200">{pixSiteSyncBusy?<Loader2 size={15} className="animate-spin"/>:<CheckCheck size={15}/>} {pixSiteSyncBusy?'Sincronizando…':'Conferir sincronização com o Site'}</button></>}
        {canConfirmPix&&(!pixConfirmOpen?<button type="button" onClick={()=>setPixConfirmOpen(true)} className="mt-3 min-h-11 w-full rounded-xl bg-[#BE9C52] px-3 text-xs font-black text-zinc-950 active:bg-[#A8873F]">Conferir pagamento</button>:<div className="mt-3 space-y-3"><p className="text-xs text-zinc-300">Confirme somente após verificar o crédito de {money(customerCharge)} na conta.</p>{canRequestPixNotice&&<p className="text-xs text-zinc-400">O aviso segue a autorização já registrada no pedido.</p>}<div className="grid grid-cols-2 gap-2"><button type="button" disabled={pixConfirmBusy} onClick={()=>setPixConfirmOpen(false)} className="min-h-11 rounded-xl border border-zinc-700 text-xs">Cancelar</button><button type="button" disabled={pixConfirmBusy} onClick={()=>void confirmPixReceipt()} className="min-h-11 rounded-xl bg-emerald-500 px-2 text-xs font-black text-zinc-950">{pixConfirmBusy?'Registrando…':'Confirmar recebimento'}</button></div></div>)}
      </section>}

      </OrderDetailPane>
      <OrderDetailPane tab="cliente" active={orderTab}>
      {customer && isTrackingOwner && !isOperationalCustomer(customer) && <section className="space-y-2"><CustomerRelationshipHistory key={delivery.id} customer={customer} addressId={delivery.selected_place?.addressId??customerAddresses(customer).find(item=>item.address===delivery.address_string)?.id} delivery={{id:delivery.id,label:`#${delivery.order_id||delivery.id.slice(-6)}`}}/><CustomerRelationshipPanel deliveries={allDeliveries.filter(d=>d.customer_id===customer.id)} internal={customer.exclude_from_analytics===true}/><CustomerReviewPanel key={delivery.id} customer={customer} deliveries={[delivery]} initialDeliveryId={delivery.id}/></section>}
      </OrderDetailPane>
      <OrderDetailPane tab="pedido" active={orderTab}>
      <SiteOrderSnapshot delivery={delivery} privacy showNote={false} />
      {orderNotes && <section aria-label="Observações do pedido" className="rounded-2xl border border-amber-500/35 bg-amber-500/[.07] p-3.5"><h2 className="flex items-center gap-2 text-xs font-black text-amber-200"><AlertTriangle size={17}/> Observações do pedido</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm font-semibold text-zinc-100">{orderNotes}</p></section>}
      {!cancelled&&agreementLine(delivery)&&<p data-dfl-agreement className="px-1 text-xs text-sky-200"><b className="text-sky-300">Pedido pelo cliente: </b>{agreementLine(delivery)}</p>}
      {!delivery.completed&&!cancelled&&<ObservationQuickEdit value={delivery.observation?.trim()||''} onSave={observation=>updateDelivery(delivery.id,{observation})}/>}

      {isTrackingOwner&&delivery.source_system!=='dfl_site'&&!delivery.external_order_id&&!delivery.completed&&!cancelled&&delivery.payment_method==='pix'&&paymentConfirmed&&!delivery.payment_splits?.length&&delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true&&['delivery','pickup'].includes(mode)&&<section className="rounded-2xl border border-emerald-500/20 bg-zinc-900/45 p-3">
        <p className="text-xs font-black text-emerald-200">Aviso de confirmação Pix</p>
        <p className="mt-1 text-xs text-zinc-400">Confira o envio sem alterar o pagamento nem repetir avisos anteriores.</p>
        {!pixRecoveryOpen?<button type="button" onClick={()=>setPixRecoveryOpen(true)} className="mt-2 min-h-11 rounded-xl border border-emerald-500/30 px-3 text-xs font-bold text-emerald-300">Conferir aviso Pix</button>:<><p className="mt-2 text-xs text-zinc-300">O crédito já entrou na conta? Se ainda não houver aviso reservado, será encaminhado ao WhatsApp autorizado deste pedido.</p><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" disabled={pixRecoveryBusy} onClick={()=>setPixRecoveryOpen(false)} className="min-h-11 rounded-xl border border-zinc-700 text-xs">Cancelar</button><button type="button" disabled={pixRecoveryBusy} onClick={async()=>{if(pixRecoveryBusy)return;setPixRecoveryBusy(true);try{const result=await kickManualPixConfirmation(delivery.id,true);if(result.ok){toast.info('Aviso encaminhado ou já reservado.');setPixRecoveryOpen(false);}else toast.warning('Aviso não confirmado. Consulte a auditoria.');}finally{setPixRecoveryBusy(false);}}} className="min-h-11 rounded-xl bg-emerald-500 px-2 text-xs font-black text-zinc-950">{pixRecoveryBusy?'Conferindo…':'Confirmar aviso'}</button></div></>}
      </section>}
      {isCardPickup && delivery.completed && !paymentConfirmed && !cancelled && (
        <section className="rounded-[24px] border border-amber-500/25 bg-amber-500/[.06] p-4" aria-label="Conferência financeira da retirada">
          <p className="text-sm font-black text-amber-200">Retirada concluída · cartão a conferir</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">A entrega do pedido foi registrada, mas ainda falta confirmar que o valor entrou pela maquininha. A conclusão não quita a venda automaticamente.</p>
          <button type="button" disabled={confirmCardPaymentBusy} onClick={() => setConfirmCardPaymentOpen(true)} className="mt-3 min-h-11 w-full rounded-xl border border-amber-500/30 bg-amber-500/15 px-3 text-xs font-black text-amber-200 disabled:opacity-45">Confirmar cartão recebido</button>
        </section>
      )}
      {confirmCardPaymentOpen && (
        <div role="dialog" aria-modal="true" aria-label="Confirmar pagamento da retirada" className="fixed inset-0 z-[180] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm" onClick={() => { if (!confirmCardPaymentBusy) setConfirmCardPaymentOpen(false); }}>
          <section className="w-full max-w-md rounded-[24px] border border-amber-500/25 bg-zinc-950 p-5 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()}>
            <p className="text-[11px] font-black text-amber-400">Conferência do cartão</p>
            <h3 className="mt-2 text-base font-black text-zinc-100">O pagamento foi recebido?</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">Confirme somente depois de verificar a aprovação na maquininha. A retirada já está concluída; esta ação registra apenas a quitação financeira.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" disabled={confirmCardPaymentBusy} onClick={() => setConfirmCardPaymentOpen(false)} className="h-12 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 disabled:opacity-45">Cancelar</button>
              <button type="button" disabled={confirmCardPaymentBusy || paymentConfirmed} aria-busy={confirmCardPaymentBusy} onClick={() => void confirmCardPickupPayment()} className="h-12 px-2 text-xs rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">{confirmCardPaymentBusy ? 'Registrando…' : 'Sim, cartão recebido'}</button>
            </div>
          </section>
        </div>
      )}

      </OrderDetailPane>
      {/* Sem a aba Mensagens (perfil sem acompanhamento), a linha do tempo fica na aba Pedido. */}
      <OrderDetailPane tab={orderTabs.includes('mensagens')?'mensagens':'pedido'} active={orderTab}>
      {attempts.length>0&&!cancelled&&<section className="mb-3 rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-4" aria-label="Situação financeira da retentativa">
        <h2 className="text-sm font-black text-zinc-100">Situação financeira</h2>
        <dl className="mt-3 space-y-2 text-xs">
          <div className="flex justify-between gap-3"><dt className="text-zinc-400">Pedido original</dt><dd className="text-right font-bold text-zinc-100">{money(customerCharge)} · {paymentConfirmed?'pagamento confirmado':'sem confirmação de pagamento'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-zinc-400">Nova tentativa</dt><dd className="text-right font-bold text-zinc-100">{retryFeeText}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-zinc-400">Motoboy</dt><dd className="text-right font-bold text-zinc-100">Calculado no acerto, à parte</dd></div>
        </dl>
      </section>}
      {chronologicalHistory.length>0&&<section id="historico-do-pedido" className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-4" aria-label="Linha do tempo do pedido">
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-black text-zinc-100">Histórico do pedido</h2><span className="text-[11px] text-zinc-400">{chronologicalHistory.length} {chronologicalHistory.length===1?"registro":"registros"}</span></div>
        <ol className="mt-4 space-y-3">{chronologicalHistory.map(({key,label,at,Icon,tone,detail})=><li key={key} className="flex items-center gap-3"><span className={'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-zinc-700 bg-zinc-950/60 '+tone}><Icon size={17}/></span><span className="min-w-0 flex-1"><b className="block text-xs text-zinc-100">{label}</b><small className="block text-[11px] text-zinc-400">{dateTime(at)}</small>{detail&&<small className="block break-words text-[11px] text-zinc-300">{detail}</small>}</span></li>)}</ol>
        {!delivery.completed&&!cancelled&&<p className="mt-3 border-t border-zinc-800 pt-3 text-[11px] text-zinc-400">Conclusão ainda pendente.</p>}
        {orderTabs.includes('mensagens')&&<button type="button" onClick={()=>setOrderTab('mensagens')} className="mt-3 flex min-h-11 w-full items-center gap-2 border-t border-zinc-800 pt-3 text-xs font-bold text-zinc-200"><MessageCircle size={16} className="text-emerald-300"/><span className="flex-1 text-left">Histórico de comunicações</span><ChevronRight size={16} className="text-zinc-500"/></button>}
      </section>}
      </OrderDetailPane>

      <OrderDetailPane tab="pedido" active={orderTab}>
      <section className="overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">
        {/* Sem cadastro, o nome já está no título da ficha. */}
        {customer && <InfoRow icon={UserRound} label="Cliente" value={name} avatar={<ProfileAvatar value={customer.avatar} />} onClick={() => router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(customer.id)}`,true))} />}
        <InfoRow icon={Phone} label="Contato do pedido" value={maskContact(delivery.phone)} />

        {logistics && (
          <InfoRow
            icon={MapPin}
            label="Endereço"
            value={[operationalAddressLabel(delivery.address_string, customer?.neighborhood)||'Não informado',delivery.selected_place?.addressSnapshot===delivery.address_string?delivery.selected_place.unitLabel:null,addressDetailsLine(delivery)].filter(Boolean).join(' · ')}
          />
        )}

        {logistics && (()=>{const confidence=addressConfidence(delivery,useAppStore.getState().deliveries);return confidence?<p data-dfl-address-confidence className="px-1 text-xs text-emerald-300">{addressConfidenceText(confidence)}</p>:null;})()}

        {!logistics && (
          <InfoRow
            icon={ModeIcon}
            label="Fluxo"
            value={
              mode === 'pickup'
                ? 'Cliente retira o pedido na loja'
                : fulfillmentOperationalLabel(delivery)
            }
          />
        )}

        {delivery.manual_order_items && delivery.origin === 'loja' && (
          <InfoRow icon={ShoppingBag} label="Itens deste pedido" value={delivery.manual_order_items} />
        )}
        {delivery.drinks && (
          <InfoRow icon={CupSoda} label="Bebidas" value={delivery.drinks} />
        )}
        {beverageLinks.length>0&&<details className="rounded-xl border border-zinc-800 p-2.5"><summary className="min-h-10 cursor-pointer text-xs font-bold text-zinc-300">Bebidas vinculadas ao catálogo · {beverageLinks.length}</summary><p className="mb-2 text-[11px] text-zinc-400">Vínculos registrados. Não representam baixa de estoque.</p>{beverageLinks.map(link=>beverageProducts.has(link.product_id)?<button key={link.product_id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/detalhes?id='+encodeURIComponent(link.product_id),true))} className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-zinc-800 text-left text-xs font-bold text-sky-300"><span className="min-w-0 break-words">{link.name} · {link.qty} un</span><ChevronRight size={15} className="shrink-0"/></button>:<p key={link.product_id} className="border-t border-zinc-800 py-2 text-xs text-amber-300">{link.name} · produto não localizado na amostra</p>)}</details>}

      </section>

      {isIfood && (
        <section className="rounded-[24px] border border-red-500/20 bg-red-500/[.045] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-black text-red-400">
                Confirmação iFood
              </p>
              <p className="mt-1 text-sm font-black text-zinc-100">
                {externalPending
                  ? 'Confirmação externa ainda pendente'
                  : delivery.completed
                    ? 'Sem pendência externa registrada'
                    : 'Dados prontos para o portal'}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                normalizedIfoodId.length === 8
                  ? normalizedConfirmationCode.length === 4
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-amber-500/10 text-amber-400'
                  : 'bg-red-500/10 text-red-400'
              }`}
            >
              {normalizedIfoodId.length !== 8
                ? 'Falta ID'
                : normalizedConfirmationCode.length === 4
                  ? 'ID + código prontos'
                  : 'Código pendente'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => copyIfoodValue(normalizedIfoodId, 'ID do pedido')}
              className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.99]"
            >
              <span className="text-[11px] font-black text-zinc-600">
                ID de 8 dígitos
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <strong className="truncate font-mono text-sm text-zinc-100">
                  {normalizedIfoodId || 'Não informado'}
                </strong>
                <Copy size={14} className="shrink-0 text-sky-400" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => copyIfoodValue(normalizedConfirmationCode, 'Código do cliente')}
              className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.99]"
            >
              <span className="text-[11px] font-black text-zinc-600">
                Código do cliente
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <strong className="truncate font-mono text-sm text-amber-400">
                  {normalizedConfirmationCode || 'Pendente'}
                </strong>
                <Copy size={14} className="shrink-0 text-amber-400" />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={openIfoodConfirmation}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-500 font-black text-white active:scale-[0.98]"
          >
            <ExternalLink size={16} />
            Abrir portal de confirmação
          </button>
        </section>
      )}

      {!cancelled&&!delivery.completed&&delivery.preparation_review&&<PreparationReviewNotice review={delivery.preparation_review} busy={reviewBusy} onAcknowledge={async(selected)=>{if(reviewBusy||!delivery.preparation_review)return;setReviewBusy(true);try{await acknowledgePreparationReview(delivery.id,delivery.preparation_review.event_id,selected);toast.success('Revisão conferida.');}catch(error){toast.warning(error instanceof Error?error.message:'Não foi possível confirmar a revisão.');}finally{setReviewBusy(false);}}}/>}
      {canManageKitchen && <section className="rounded-[24px] border border-amber-500/20 bg-amber-500/[.045] p-4" aria-label="Etapas reais de preparo">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300"><ChefHat size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-zinc-100">Preparo do pedido</h2>
            <p className="truncate text-[11px] text-zinc-400">#{delivery.order_id||delivery.id.slice(-6)} · {name}</p>
          </div>
          <span className={'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-black '+(delivery.preparation_ready_at||siteKitchenReady?'border-emerald-500/30 bg-emerald-500/10 text-emerald-300':delivery.preparation_started_at||siteKitchenPreparing?'border-amber-500/30 bg-amber-500/10 text-amber-200':'border-zinc-700 text-zinc-400')}>{delivery.preparation_ready_at||siteKitchenReady?'Pronto':delivery.preparation_started_at||siteKitchenPreparing?'Em preparo':'Aguardando'}</span>
        </div>
        {(()=>{
          const rows=preparationItems(delivery);
          if(!rows.length||hasPendingPreparationReview(delivery))return null;
          const items=rows.filter(item=>item.kind!=='note');
          const notes=rows.filter(item=>item.kind==='note');
          const progress=preparationProgress(rows,delivery.preparation_checklist);
          const done=items.filter(item=>progress.checked.has(item.key)).length;
          const locked=Boolean(delivery.preparation_ready_at||siteKitchenReady);
          // HF04: um produto só não precisa de marcação; a prontidão confirma o pedido.
          const checkable=items.length>1&&!locked;
          const body=(item:(typeof items)[number])=><span className="min-w-0 flex-1 py-2"><span className="block break-words text-sm font-semibold text-zinc-100">{item.label}</span>{item.details?.filter(detail=>delivery.source_system!=='dfl_site'||!detail.startsWith('Adicional')).map((detail,i)=><span key={i} className={'mt-0.5 block break-words text-xs '+(detail.startsWith('Observação')||detail.startsWith('Composição')?'text-amber-300':detail.startsWith('Adicional')?'text-emerald-300':'text-zinc-400')}>{detail}</span>)}</span>;
          return <div className="mt-3" aria-label="Itens do preparo">
            {checkable&&items.length>1&&<p className="text-xs text-zinc-400">{done} de {items.length} produtos separados</p>}
            {progress.stale>0&&progress.done<progress.total&&<div role="status" className="mt-2 flex items-start gap-2 text-xs text-amber-200"><AlertTriangle size={15} className="mt-0.5 shrink-0"/><span>{locked?'O conteúdo mudou desde a conferência. Confira a revisão com a cozinha antes do despacho.':'Há itens alterados ou removidos desde a conferência. Confira a composição atual.'}</span></div>}
            <ul className="divide-y divide-zinc-800/70">{items.map(item=>{const on=progress.checked.has(item.key);return <li key={item.key}>{checkable?<button type="button" role="checkbox" aria-checked={on} disabled={isMarkingKitchen} onClick={()=>{void togglePreparationItem(delivery.id,item.key,!on).catch(()=>toast.error('Não foi possível salvar a marcação. Tente novamente.'));}} className="flex min-h-11 w-full items-start gap-2.5 text-left">{on?<CheckCircle2 size={20} className="mt-2 shrink-0 text-emerald-400"/>:<Circle size={20} className="mt-2 shrink-0 text-zinc-500"/>}{body(item)}</button>:<div className="flex">{body(item)}</div>}</li>;})}</ul>
            {notes.map(note=><p key={note.key} className="mt-1 break-words text-xs text-amber-300">{note.label}: {note.details?.join(' · ')}</p>)}
          </div>;
        })()}
        {(()=>{
          const started=Boolean(delivery.preparation_started_at)||siteKitchenPreparing;
          const ready=Boolean(delivery.preparation_ready_at||siteKitchenReady||(mode==='pickup'&&delivery.pickup_ready_at));
          const primary="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 active:scale-[0.99] disabled:opacity-50";
          if(ready)return <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-emerald-300"><PackageCheck size={17} aria-hidden="true"/>Pedido pronto</p>;
          if(!started)return <button type="button" onClick={()=>void markKitchenStage('preparing')} disabled={isMarkingKitchen} className={primary}><ChefHat size={17} aria-hidden="true"/>Iniciar preparo</button>;
          return <button type="button" onClick={()=>{if(mode==='pickup')void markPickupReady();else void markKitchenStage('ready');}} disabled={hasPendingPreparationReview(delivery)||isMarkingKitchen||(mode==='pickup'&&(!canSetReady||isMarkingReady))} className={primary}><PackageCheck size={17} aria-hidden="true"/>{isMarkingReady?'Registrando…':'Marcar pedido como pronto'}</button>;
        })()}
      </section>}
      {returnedToStore && <section className="rounded-[24px] border border-amber-500/25 bg-amber-500/[.06] p-4" aria-label="Retorno à loja">
        <p className="flex items-center gap-2 text-sm font-black text-amber-200"><RotateCcw size={18} aria-hidden="true"/>Este pedido voltou para a loja</p>
        <p className="mt-1 text-xs text-zinc-400">{deliveryAttemptLabel(delivery.return_to_store!.reason)} · {dateTime(delivery.return_to_store!.at)}</p>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/retornos',true))} className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-black text-zinc-950 active:scale-[0.99]">Resolver retorno<ChevronRight size={17} aria-hidden="true"/></button>
        {delivery.site_finalized_while_returned?.attempt_id===delivery.return_to_store!.attempt_id && <p role="status" className="mt-2 text-xs text-sky-200">O Site marcou este pedido como finalizado. Confira antes de concluir.</p>}
        <button type="button" aria-expanded={handoverOpen} onClick={()=>{setHandoverOpen(value=>!value);setHandoverReason('');}} disabled={isCompleting} className="mt-2 min-h-11 w-full rounded-xl px-3 text-xs font-bold text-zinc-400 active:bg-zinc-800 disabled:opacity-40">O cliente já recebeu este pedido</button>
        {handoverOpen && <div className="mt-1 space-y-2">
          <p className="text-xs text-zinc-400">Como o pedido chegou ao cliente?</p>
          <div role="radiogroup" aria-label="Motivo da conclusão" className="flex flex-wrap gap-2">{RETURN_HANDOVER_REASONS.map(reason=><button key={reason} type="button" role="radio" aria-checked={handoverReason===reason} onClick={()=>setHandoverReason(reason)} className={'min-h-11 rounded-xl border px-3 text-xs font-bold '+(handoverReason===reason?'border-amber-400/40 bg-amber-500/15 text-amber-100':'border-zinc-800 text-zinc-300')}>{reason}</button>)}</div>
          <button type="button" disabled={!handoverReason||isCompleting} onClick={()=>handleCompletionAction()} className="min-h-12 w-full rounded-xl border border-amber-500/30 text-xs font-black text-amber-200 disabled:opacity-40">Concluir com este motivo</button>
        </div>}
      </section>}
      {!returnedToStore && <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4" aria-label="Ação operacional do pedido">
        {(!delivery.completed || cancelled) && <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-black text-zinc-500">{delivery.completed||cancelled?'Encerramento':'Próximo passo'}</p>
            <h2 className="mt-1 text-sm font-black text-zinc-100">
              {cancelled ? 'Pedido cancelado' : delivery.completed ? (mode === 'pickup' ? 'Retirada finalizada' : 'Atendimento finalizado') : mode === 'pickup' ? 'Retirada na loja' : 'Entrega operacional'}
            </h2>
          </div>
          {logistics && !delivery.completed && !cancelled && (
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${routeIsClosed ? 'bg-zinc-800 text-zinc-400' : routeNotStarted ? 'bg-amber-400/10 text-amber-200' : 'bg-sky-500/10 text-sky-300'}`}>
              {routeIsClosed ? 'Rota fechada' : routeNotStarted ? 'Rota não iniciada' : 'Em rota'}
            </span>
          )}
        </div>}

        {actionState === 'pickup_prepare' && !canManageKitchen && (
          <button type="button" onClick={markPickupReady}
            disabled={hasPendingPreparationReview(delivery)||isMarkingReady || isCompleting} aria-busy={isMarkingReady}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-black text-zinc-950 shadow-sm shadow-amber-900/10 active:scale-[0.99] disabled:opacity-55">
            {isMarkingReady ? <Loader2 size={19} className="animate-spin" /> : <PackageCheck size={19} />}
            {isMarkingReady ? 'Registrando prontidão…' : 'Marcar pronto para retirada'}
          </button>
        )}

        {(actionState === 'pickup_confirm' || actionState === 'delivery_complete' || actionState === 'service_complete') && (
          <div className="mb-3 empty:hidden">{pixHold
            ? <p data-pix-hold role="status" className="px-1 text-xs font-medium text-amber-700 dark:text-amber-200">{SITE_PIX_HOLD_MESSAGE}</p>
            : <ReceiveLaterChoice delivery={delivery} value={receiveChoice} onChange={setReceiveChoice} disabled={isCompleting}
                onAdjustLimit={()=>router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(delivery.customer_id)}&condicoes=1`,true))} />}</div>
        )}
        {actionState === 'pickup_confirm' && (
          <>
            <p role="status" className="mb-3 flex items-center gap-2 text-xs font-medium text-sky-300">
              <PackageCheck size={15} /> Pronto para retirada · Aguardando cliente
            </p>
            <button type="button" onClick={handleCompletionAction}
              disabled={pixHold||hasPendingPreparationReview(delivery)||isCompleting || isMarkingReady} aria-busy={isCompleting}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-black text-zinc-950 active:scale-[0.99] disabled:opacity-55">
              {isCompleting ? <Loader2 size={19} className="animate-spin" /> : <CheckCheck size={19} />}
              {isCompleting ? 'Confirmando retirada…' : 'Confirmar retirada pelo cliente'}
            </button>
          </>
        )}

        {(actionState === 'delivery_complete' || actionState === 'service_complete') && (mode!=='counter'||Boolean(delivery.preparation_ready_at)) && (
          <button type="button" onClick={handleCompletionAction} disabled={pixHold || isCompleting || cancelled || (mode==='counter'&&hasPendingPreparationReview(delivery))} aria-busy={isCompleting}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-black text-zinc-950 active:scale-[0.99] disabled:opacity-55">
            {isCompleting ? <Loader2 size={19} className="animate-spin" /> : <CheckCheck size={19} />}
            {isCompleting ? 'Registrando conclusão…' : mode === 'external_delivery' ? 'Confirmar entrega parceira' : mode === 'counter' ? 'Concluir atendimento de balcão' : 'Confirmar entrega ao cliente'}
          </button>
        )}

        {actionState === 'completed' && (
          <>
            <div role="status" className="flex items-center gap-3">
              <CheckCircle2 size={21} className="shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-zinc-100">{mode === 'pickup' ? 'Retirada concluída' : mode === 'delivery' ? 'Entrega concluída' : 'Atendimento concluído'}</p>
                {Boolean(delivery.completed_at) && <p className="mt-0.5 text-xs text-zinc-500">{dateTime(delivery.completed_at)}</p>}
              </div>
              <button type="button" onClick={handleCompletionAction} disabled={isCompleting || routeIsClosed} aria-label="Desfazer conclusão"
                className="min-h-11 shrink-0 rounded-xl px-3 text-xs font-bold text-zinc-400 active:bg-zinc-800 disabled:opacity-40">
                {isCompleting ? 'Desfazendo conclusão…' : 'Desfazer'}
              </button>
            </div>
            {routeIsClosed && <p className="mt-2 text-[11px] text-zinc-500">Reabra a rota para desfazer a baixa.</p>}
          </>
        )}

        {actionState === 'pickup_wait' && (
          <p role="status" className="rounded-2xl border border-zinc-800 bg-zinc-950/45 p-3 text-xs text-zinc-400">
            A prontidão deste pedido não está disponível nesta etapa. Verifique o estado comercial no {sitePickup ? 'DFL Admin' : 'cadastro'}.
          </p>
        )}
        {actionState === 'route_blocked' && (
          <p role="status" className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-3 text-xs text-amber-200">
            {!route ? 'Esta entrega não está vinculada a uma rota válida.' : routeIsClosed ? 'Rota fechada. Reabra a rota antes de concluir.' : 'Inicie a rota para habilitar a conclusão.'}
          </p>
        )}
        {actionState === 'cancelled' && (
          <p role="status" className="rounded-2xl border border-zinc-800 bg-zinc-950/45 p-3 text-xs text-zinc-400">Cancelado · somente leitura, sem conclusão operacional.</p>
        )}
        {sitePickup && !delivery.completed && !cancelled && (
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">Pedido do Site · prontidão sincronizada pelo fluxo comercial existente. Não usa o produtor manual.</p>
        )}
        {logistics && route && !cancelled && !delivery.completed && <div className="mt-2"><AttemptEntry route={route} deliveries={[delivery]} /></div>}
      </section>}

      </OrderDetailPane>
      <nav aria-label="Ações do pedido" data-dfl-hide-on-keyboard className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-zinc-950/95 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-4 gap-2">
          <button type="button" onClick={openWhatsApp} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-bold text-zinc-200 active:bg-zinc-900">
            <MessageCircle size={19} className="text-emerald-300" />Contato
          </button>
          <button type="button" disabled={!logistics||!mapsUrl} onClick={() => window.open(mapsUrl, '_blank')} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-bold text-zinc-200 active:bg-zinc-900 disabled:opacity-35">
            <Navigation size={19} className="text-sky-300" />Destino
          </button>
          <button type="button" disabled={cancelled} onClick={() => { if (!cancelled) router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${delivery.id}${dateSuffix}`,true)); }} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-bold text-zinc-200 active:bg-zinc-900 disabled:opacity-35">
            <Edit3 size={19} className="text-amber-300" />Editar
          </button>
          <div className="relative">
            <button type="button" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => setMoreOpen(open => !open)} className="flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-bold text-zinc-200 active:bg-zinc-900">
              <MoreHorizontal size={19} className="text-zinc-400" />Mais
            </button>
            {moreOpen && <div role="menu" className="absolute bottom-16 right-0 w-52 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
              {orderTabs.includes('mensagens') && <button role="menuitem" type="button" onClick={() => { setOrderTab('mensagens'); setMoreOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><MessageCircle size={16} />Mensagens do pedido</button>}
              {orderTabs.includes('cliente') && <button role="menuitem" type="button" onClick={() => { setOrderTab('cliente'); setMoreOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><UserRound size={16} />Cliente e relacionamento</button>}
              <button role="menuitem" type="button" onClick={() => { setMoreOpen(false); setOrderTab(orderTabs.includes('mensagens') ? 'mensagens' : 'pedido'); setTimeout(() => document.getElementById('historico-do-pedido')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><History size={16} className="text-violet-300" />Histórico</button>
              <button role="menuitem" type="button" onClick={() => { setMoreOpen(false); const text = deliveryMessageText(delivery, customer?.name, undefined, [delivery], typeof delivery.order_index === 'number' ? delivery.order_index + 1 : undefined, driver?.ifood_confirmation_mode || 'store', driver?.message_detail_mode || 'compact', customer); const share = typeof navigator.share === 'function'; void (share ? navigator.share({ text }) : writeClipboardText(text).then(() => { toast.success('Pedido copiado.'); })).catch(error => { if (!(error instanceof Error && error.name === 'AbortError')) toast.error('Não foi possível compartilhar.'); }); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><Share2 size={16} className="text-sky-300" />Compartilhar pedido</button>
              {isTrackingOwner && reallocationTargets(delivery, allRoutes).length > 0 && <button role="menuitem" type="button" onClick={() => { setMoreOpen(false); setReallocateOpen(true); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><Shuffle size={16} />Realocar entrega</button>}
              {delivery.address_string && <button role="menuitem" type="button" onClick={() => { void writeClipboardText(delivery.address_string).then(() => toast.success('Endereço copiado.')).catch(() => toast.error('Não foi possível copiar.')); setMoreOpen(false); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200 active:bg-zinc-800"><Copy size={16} />Copiar endereço</button>}
              {isTrackingOwner && cancellationChannel(delivery) === 'local' && <button role="menuitem" type="button" onClick={() => { setMoreOpen(false); setCancelOpen(true); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-red-300 active:bg-zinc-800"><Ban size={16} />Cancelar pedido</button>}
              {cancellationChannel(delivery) === 'site' && delivery.external_order_id && <button role="menuitem" type="button" onClick={() => { setMoreOpen(false); void openDflAdmin(); }} className="flex min-h-12 w-full items-center gap-2 border-t border-zinc-800 px-3 text-left text-xs font-bold text-red-300 active:bg-zinc-800"><Ban size={16} />Cancelar no Site</button>}
            </div>}
          </div>
        </div>
      </nav>
      <OrderDetailPane tab="pedido" active={orderTab}>

      <section className="empty:hidden overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">
        {logistics && (
          <InfoRow
            icon={Bike}
            label="Rota"
            value={route?.name || 'Rota não encontrada'}
            onClick={route ? () => router.push(withCurrentOperationalReturnTo(`/rotas/details?id=${encodeURIComponent(route.id)}${dateSuffix}`,true)) : undefined}
          />
        )}

        {logistics && route && (
          <InfoRow
            icon={Bike}
            label="Motoboy"
            value={driver?.name || route.motoboy_name || 'Não informado'}
            avatar={driver ? <ProfileAvatar value={driver.avatar} fallbackIcon="bike" fallbackTone="amber" /> : undefined}
            onClick={driver ? () => router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${encodeURIComponent(driver.id)}`,true)) : undefined}
          />
        )}
        {logistics && route && (route.assembly_member_id || route.assembly_member_name) && (
          <InfoRow
            icon={UserRound}
            label="Responsável pela montagem"
            value={assemblyMember?.name || route.assembly_member_name || 'Cadastro não encontrado'}
            avatar={assemblyMember ? <ProfileAvatar value={assemblyMember.avatar} fallbackTone="violet" /> : undefined}
            onClick={assemblyMember ? () => router.push(withCurrentOperationalReturnTo(`/equipe?id=${encodeURIComponent(assemblyMember.id)}`,true)) : undefined}
          />
        )}

        {delivery.ifood_id && (
          <InfoRow
            icon={Smartphone}
            label="ID iFood"
            value={delivery.ifood_id}
          />
        )}

        {savedConfirmationCode ? (
          <InfoRow icon={ShieldCheck} label="Código deste pedido" value={savedConfirmationCode} />
        ) : isIfood ? (
          <InfoRow icon={AlertTriangle} label="Código deste pedido" value="Não informado — solicite ao cliente" />
        ) : null}
      </section>
      {isTrackingOwner && <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/mais/acompanhamento?id=${encodeURIComponent(delivery.id)}`,true))}
        className="flex min-h-12 w-full items-center gap-3 border-t border-zinc-800 text-left text-sm text-zinc-300">
        <ShieldCheck size={17} className="text-zinc-500" aria-hidden="true"/><span className="flex-1">Histórico e acompanhamento</span><ChevronRight size={16} className="text-zinc-500" aria-hidden="true"/>
      </button>}
      </OrderDetailPane>
      {cancelOpen && <OrderCancellationSheet delivery={delivery} onClose={() => setCancelOpen(false)} />}
      {reallocateOpen && <ReallocateSheet delivery={delivery} from={route} targets={reallocationTargets(delivery, allRoutes)} onClose={() => setReallocateOpen(false)} />}
      {/* Reserva o espaço da barra de ações fixa: nenhum conteúdo fica escondido embaixo dela. */}
      <div aria-hidden className="h-[calc(5rem+env(safe-area-inset-bottom))]" />

      {isIfoodModalOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-sm rounded-[32px] border border-red-500/25 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400">
                  <Smartphone size={20} />
                </div>
                <div>
                  <h3 className="font-heading text-base font-black text-zinc-50">
                    Código iFood
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {delivery.order_id ? `Pedido #${delivery.order_id}` : 'Pedido iFood'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsIfoodModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-zinc-500 active:scale-95"
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <label className="mt-5 block text-xs font-bold text-zinc-400">
              Digite os 4 dígitos informados pelo cliente
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              placeholder="0000"
              value={inputCode}
              onChange={(event) => setInputCode(event.target.value.replace(/\D/g, '').slice(0, 4))}
              className="mt-2 h-16 w-full rounded-2xl border-2 border-red-500/40 bg-zinc-950 px-4 text-center font-mono text-2xl font-black tracking-[0.25em] text-zinc-50 outline-none focus:border-red-500"
            />

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (inputCode.length !== 4) {
                    await vibrate(ImpactStyle.Heavy);
                    toast.error('Digite os 4 dígitos ou use a opção sem código.');
                    return;
                  }
                  await executeCompletion(inputCode);
                }}
                disabled={isCompleting}
                className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950 active:scale-95 disabled:opacity-60"
              >
                <ShieldCheck size={18} />
                Concluir com código
              </button>
              <button
                type="button"
                onClick={() => executeCompletion()}
                disabled={isCompleting}
                className="h-12 rounded-2xl bg-zinc-800 font-bold text-zinc-300 active:scale-95 disabled:opacity-60"
              >
                Concluir sem código
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  avatar,
  onClick,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
  avatar?: ReactNode;
  onClick?: () => void;
}) {
  const content = (<>

      {avatar || <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400">
        <Icon size={17} />
      </div>}
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-zinc-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold leading-relaxed text-zinc-200">
          {value}
        </p>
      </div>
      {onClick && <ChevronRight size={16} className="ml-auto mt-2 shrink-0 text-sky-300" />}
    </>);
  const className = 'flex w-full items-start gap-3 border-b border-zinc-800/80 p-4 text-left last:border-0';
  return onClick ? <button type="button" onClick={onClick} className={className}>{content}</button> : <div className={className}>{content}</div>;
}

export default function DeliveryDetailsPage() {
  return (
    <Suspense
      fallback={<div className="p-10 text-center text-zinc-500">Carregando pedido...</div>}
    >
      <DeliveryDetailsContent />
    </Suspense>
  );
}
