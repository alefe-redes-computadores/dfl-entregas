'use client';
import { resolveDestination } from '@/lib/operation/destination-authority';
import { writeClipboardText } from '@/lib/native/clipboard';
import { agreementLine, isSitePixAwaitingAdvance } from '@/lib/integration/site-order';
import { CardRedeliveryDecision } from '@/components/operation/CardRedeliveryDecision';
import { PixReceiptCheck } from '@/components/operation/PixReceiptCheck';
import { amountBR } from '@/lib/format-money';
import { DeliveryOriginBadge } from '@/components/deliveries/DeliveryOriginBadge';

import { useEffect, useMemo, useState, useRef } from 'react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { CircleHelp,
  ShoppingBag, Banknote, CreditCard, QrCode, CupSoda, CheckCircle2, Pencil,
  Smartphone, Store, Globe2, Bike, UtensilsCrossed, Layers3, ArrowUp, ArrowDown, MapPin, ChevronDown, X, Maximize2, Minimize2, Navigation, MessageCircle, AlertTriangle, Copy, Crown, Map as MapIcon, CheckSquare, Trash2, LoaderCircle, Pin, PinOff, ReceiptText, MoreHorizontal,
  RotateCcw
} from 'lucide-react';
import { redeliveryCardNote } from '@/lib/operation/redelivery-card';
import { toast, confirmRouteStopFeedback, confirmClipboardFeedback, feedbackWithDetails, operationalErrorExplanation, batchCompletionFeedback } from '@/lib/operational-toast';
import { confirmOperationalAction, requestOperationalConfirmation } from '@/lib/operation/operational-confirmation';
import { CodeKeypad } from '@/components/ui/CodeKeypad';
import { addressDetailsLine } from '@/lib/operation/address-reference';
import { CodeBoxes } from '@/components/ui/CodeBoxes';
import clsx from 'clsx';
import type { Delivery, Customer, Route } from '@/types';
import { copyDeliveryToClipboard } from '@/lib/whatsapp';
import { MiniMap } from '@/components/deliveries/MiniMap';
import { LocationEvidencePreview } from '@/components/deliveries/LocationEvidencePreview';
import { locationEvidence } from '@/lib/location-evidence';
import { appendDeliveryAttempt, deliveryAttemptLabel, deliveryAttemptSummary, DELIVERY_ATTEMPT_REASONS, DELIVERY_ATTEMPT_NOTE_SUGGESTIONS } from '@/lib/delivery-attempts';
import type { DeliveryAttemptReason } from '@/lib/delivery-attempts';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { appendConfirmedReturnVisit } from '@/lib/delivery-return-visits';
import { buildNavigationLinks } from '@/lib/navigation-links';
import { useAppStore } from '@/store/useAppStore';
import { canSwipeCompleteOrUndo } from '@/lib/operation/swipe-stop-eligibility';
import { firstActionableCardIssue } from '@/lib/operation/operational-card-issues';
import { isCancelledSiteDelivery, SITE_PIX_HOLD_MESSAGE } from '@/lib/integration/site-order';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { dateKey, deliveryDate, routeDate, routeStartedAt } from '@/lib/operational-time';
import { addressWithComplement, compactAddressForCard, hasHouseNumber } from "@/lib/operational-address";
import { auditOperationalAddress } from '@/lib/address-quality';
import { SiteOrderSnapshot } from '@/components/home/SiteOrderSnapshot';
import { customerRecurrence } from '@/lib/customer-recurrence';
import { isDeliveryExpanded } from '@/lib/delivery-expansion-index';
import { recordActionLatency } from '@/lib/operation/action-latency';
import { pendingOperationalStopDeliveries } from '@/lib/delivery-stop-pending';
import { CompletionReceiptNote, ReceiveLaterChoice, receiveLaterPatch, type ReceiveChoice } from '@/components/customers/ReceiveLaterChoice';
import { deliveryPaymentStateLabel, deriveDeliveryPaymentState, platformPaymentLabel, isPlatformManagedPayment, deliveryCustomerCharge, deliveryEconomicValue, hasDirectPaymentPending } from '@/lib/delivery-finance';
import { summarizeStopFinance } from '@/lib/delivery-stop-finance';
import { StopFinanceLine } from '@/components/home/StopFinanceLine';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { ownerContextLabel } from '@/lib/owner-order-context';
import { deliveryCommercialNumber, deliveryChannel, deliveryCustomerDisplayName } from '@/lib/delivery-presentation';
import { verifiedInternalCustomer } from '@/lib/internal-owner-identity';

interface DeliveryCardProps {
  delivery: Delivery & { is_expanded?: boolean };
  customer?: Customer;
  route: Route;
  isNeighbor?: boolean;
  position?: number;
  pendingCount?: number;
  neighborPosition?: number;
  neighborTotal?: number;
  stopDeliveries?: (Delivery & { is_expanded?: boolean })[];
  attemptOnly?: { onClose: () => void };
}

const PAYMENT_CONFIG = {
  dinheiro: { label: 'Dinheiro', icon: Banknote, className: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  pix: { label: 'Pix', icon: QrCode, className: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' },
  cartao: { label: 'Cartão', icon: CreditCard, className: 'text-sky-400 bg-sky-400/10 border-sky-400/20' },
  cartao_credito: { label: 'Cartão', icon: CreditCard, className: 'text-sky-400 bg-sky-400/10 border-sky-400/20' },
  cartao_debito: { label: 'Cartão', icon: CreditCard, className: 'text-sky-400 bg-sky-400/10 border-sky-400/20' },
} as const;
// Sem forma informada não se presume dinheiro.
const UNKNOWN_PAYMENT = { label: 'Forma a confirmar', icon: CircleHelp, className: 'text-zinc-300 bg-zinc-500/10 border-zinc-500/20' } as const;

export function DeliveryCard({ delivery, customer, route, isNeighbor = false, position, pendingCount = 0, neighborPosition, neighborTotal, stopDeliveries, attemptOnly }: DeliveryCardProps) {
  const router = useRouter();
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const deleteDelivery = useAppStore((state) => state.deleteDelivery);
  const moveDeliveryToIndex = useAppStore((state) => state.moveDeliveryToIndex);
  const setStopPinned = useAppStore((state) => state.setStopPinned);
  const toggleDeliveryExpansion = useAppStore((state) => state.toggleDeliveryExpansion);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const getDeliveriesByRoute = useAppStore((state) => state.getDeliveriesByRoute);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const ifoodConfirmationMode = useAppStore((state) => (state.motoboys.find(item => item.id === route.motoboy_id) || state.motoboys.find(item => item.name === route.motoboy_name))?.ifood_confirmation_mode || 'store');
  const messageDetailMode = useAppStore((state) => (state.motoboys.find(item => item.id === route.motoboy_id) || state.motoboys.find(item => item.name === route.motoboy_name))?.message_detail_mode === 'guided' ? 'guided' : 'compact');
  const isExpanded = useAppStore((state) => isDeliveryExpanded(state.deliveries, delivery.id));
  const groupedDeliveries = useMemo(() => [...new Map((stopDeliveries?.length ? stopDeliveries : [delivery]).map(item=>[item.id,item] as const)).values()], [stopDeliveries,delivery]);
  const destinationLink = resolveDestination(delivery, customer).savedLink;
  const navigationLinks = useMemo(() => buildNavigationLinks(delivery.address_string, resolveDestination(delivery, customer).savedLink), [delivery, customer]);
  const isGroupedStop = groupedDeliveries.length > 1;
  const groupedFinance = useMemo(() => summarizeStopFinance(groupedDeliveries), [stopDeliveries, delivery]);
  const groupedTotal = groupedFinance.economicTotal;
  const groupedPending = pendingOperationalStopDeliveries(groupedDeliveries).length;
  // O estado visual representa a parada física inteira, não só o pedido representante.
  const stopCompleted = isGroupedStop ? groupedPending === 0 : delivery.completed;
  const groupedPaymentRows = useMemo(() => {
    const toCollect: Delivery[] = [];
    const pixPending: Delivery[] = [];
    for (const item of groupedDeliveries) {
      const state = deriveDeliveryPaymentState(item);
      if (state === 'collect_on_delivery') toCollect.push(item);
      else if (state === 'pending') pixPending.push(item);
    }
    return {toCollect, pixPending};
  }, [stopDeliveries, delivery]);
  const groupedToCollect = groupedPaymentRows.toCollect;
  const groupedPixPending = groupedPaymentRows.pixPending;
  const groupedCodes = groupedDeliveries.map((item) => orderConfirmationCode(item.confirmation_code));
  // O atalho coletivo só existe se TODOS os pedidos são iFood e possuem o MESMO
  // código válido. Um pedido sem código não pode herdar o do vizinho.
  const commonConfirmationCode = groupedDeliveries.length > 0 &&
    groupedDeliveries.every((item) => item.origin === 'ifood' && orderConfirmationCode(item.confirmation_code) === groupedCodes[0])
    ? groupedCodes[0] : '';

  // R78: uma parada aberta permanece assim até o operador minimizá-la.
  // Não redefinir is_expanded quando o cartão remonta ou muda a ordem.

  // Movimentar o cartão via ref evita renderizar ~1.000 linhas de JSX a cada pixel.
  const swipeSurfaceRef = useRef<HTMLDivElement | null>(null);
  const swipeOffsetRef = useRef(0);
  const swipeFrameRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (swipeFrameRef.current !== null) {
      window.cancelAnimationFrame(swipeFrameRef.current);
      swipeFrameRef.current = null;
    }
  }, []);
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [isSwiping, setIsSwiping] = useState(false);
  const reorderBusyRef = useRef(false);
  const [reorderBusy, setReorderBusy] = useState(false);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const touchCurrentX = useRef(0);
  const touchCurrentY = useRef(0);
  const swipeAxis = useRef<'pending' | 'horizontal' | 'vertical' | null>(null);
  const suppressCardClick = useRef(false);
  const completionBusyRef = useRef(false);
  // R182: trava sincrona. Estado React isolado nao impede dois taps no mesmo frame.
  const attemptBusyRef = useRef(false);
  const paymentReceiptLock = useRef(false);
  const [paymentReceiptBusy, setPaymentReceiptBusy] = useState(false);
  const copyBusyRef = useRef(false);
  const [copyBusy, setCopyBusy] = useState(false);
  const [completionBusy, setCompletionBusy] = useState(false);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [attemptOpen, setAttemptOpen] = useState(Boolean(attemptOnly));
  const moveSheetRef = useRef<HTMLDivElement>(null);
  const attemptDialogRef = useRef<HTMLElement>(null);
  useOperationalDialog(moveSheetRef, () => setMoveSheetOpen(false), { enabled: moveSheetOpen, priority: 330 });
  useOperationalDialog(attemptDialogRef, () => { if (!attemptBusy) setAttemptOpen(false); }, { enabled: attemptOpen, priority: 330 });
  useEffect(() => { if (attemptOnly && !attemptOpen) attemptOnly.onClose(); }, [attemptOnly, attemptOpen]);
  const [attemptReason, setAttemptReason] = useState<DeliveryAttemptReason>('customer_absent');
  const [attemptTargetId, setAttemptTargetId] = useState(delivery.id);
  const [attemptNote, setAttemptNote] = useState('');
  const [attemptMoveLast, setAttemptMoveLast] = useState(false);
  const [attemptReturnToStore,setAttemptReturnToStore] = useState(false);
  const [attemptBusy, setAttemptBusy] = useState(false);
  const [isIfoodModalOpen, setIsIfoodModalOpen] = useState(false);
  const [receiveChoice, setReceiveChoice] = useState<ReceiveChoice>('now');
  const [inputCode, setInputCode] = useState('');
  const [groupedCodeDrafts, setGroupedCodeDrafts] = useState<Record<string, string>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const impact = (style: ImpactStyle) => {
    if (!Capacitor.isNativePlatform()) return;
    // Feedback tátil nunca pode bloquear abertura de modal, baixa ou navegação.
    void Haptics.impact({ style }).catch(() => undefined);
  };

  const payment = PAYMENT_CONFIG[delivery.payment_method as keyof typeof PAYMENT_CONFIG] || UNKNOWN_PAYMENT;
  const PaymentIcon = payment.icon;
  const paymentState = deriveDeliveryPaymentState(delivery);
  const paymentStateLabel = deliveryPaymentStateLabel(delivery);
  const cashTendered = Number(delivery.change_for || 0);
  const cashChange = paymentState === 'collect_on_delivery' && delivery.payment_method === 'dinheiro' &&
    cashTendered > deliveryCustomerCharge(delivery)
      ? cashTendered - deliveryCustomerCharge(delivery) : 0;
  const isIfood = delivery.origin === 'ifood' || !delivery.origin;
  const isSiteOrder = delivery.source_system === 'dfl_site';
  const visualOrigin = deliveryChannel(delivery);
  // DE08: o número comercial do canal vem sempre abaixo do nome. ID técnico e código ficam à parte.
  const commercialNumber = isGroupedStop ? '' : deliveryCommercialNumber(delivery);
  const mixedOrigins = isGroupedStop && groupedDeliveries.some(item => deliveryChannel(item) !== visualOrigin);
  const visualChannels = {
    ifood: { label: 'IFOOD', icon: UtensilsCrossed, rail: 'bg-red-500', shell: 'border-red-500/30 bg-red-500/10 text-red-400', badge: 'border-red-500/30 bg-red-500/[.10] text-red-300' },
    food99: { label: '99FOOD', icon: Bike, rail: 'bg-amber-400', shell: 'border-amber-400/30 bg-amber-400/10 text-amber-300', badge: 'border-amber-400/30 bg-amber-400/[.10] text-amber-200' },
    keeta: { label: 'KEETA', icon: Bike, rail: 'bg-keeta', shell: 'border-keeta/30 bg-keeta/10 text-keeta-soft', badge: 'border-keeta/30 bg-keeta/[.10] text-keeta-soft' },
    site: { label: 'SITE', icon: Globe2, rail: 'bg-sky-400', shell: 'border-sky-400/30 bg-sky-400/10 text-sky-300', badge: 'border-sky-400/30 bg-sky-400/[.10] text-sky-200' },
    store: { label: 'LOJA', icon: Store, rail: 'bg-emerald-400', shell: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300', badge: 'border-emerald-400/30 bg-emerald-400/[.10] text-emerald-200' },
    whatsapp: { label:'WHATSAPP',icon:Store,rail:'bg-green-500',shell:'border-green-500/30 bg-green-500/10 text-green-300',badge:'border-green-500/30 bg-green-500/10 text-green-200' },
    unknown: { label: 'SEM ORIGEM', icon: Layers3, rail: 'bg-zinc-500', shell: 'border-zinc-700 bg-zinc-800 text-zinc-300', badge: 'border-zinc-700 bg-zinc-800 text-zinc-300' },
    mixed: { label: 'MISTO', icon: Layers3, rail: 'bg-zinc-400', shell: 'border-zinc-700 bg-zinc-800 text-zinc-300', badge: 'border-zinc-700 bg-zinc-800 text-zinc-300' },
  } as const;
  const channelStyle = mixedOrigins ? visualChannels.mixed : visualChannels[visualOrigin];
  const ChannelIcon = channelStyle.icon;
  const operationalContextLabel = ownerContextLabel(delivery) || (verifiedInternalCustomer(customer)?'DEV · Interno':null);
  const isDeveloperTest = delivery.developer_test === true || delivery.owner_order_context === 'owner_provisional';
  const isSiteAwaitingConfirmation = isSiteOrder && (delivery.site_order_status || '').trim().toLocaleLowerCase('pt-BR') === 'pendente';
  const isUrgent = groupedDeliveries.some((item) => item.is_urgent);
  const shortAddress = compactAddressForCard(delivery.address_string, customer?.address, customer?.neighborhood);
  const destination = resolveDestination(delivery, customer);
  // Não encontrado não abre pesquisa como se fosse o destino.
  const mapTarget = destination.state === 'not_found' ? '' : destination.url || (!delivery.address_string?.trim() ? customer?.maps_link : '') || (shortAddress && shortAddress !== 'Endereço pendente' ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shortAddress)}` : '');
  const hasCoordinatesOrLink = !!(destinationLink || (!delivery.address_string?.trim() && customer?.maps_link));
  const hasStreetNumber = hasHouseNumber(shortAddress);
  const addressQuality = auditOperationalAddress(
    delivery.address_string || customer?.address,
    { fallbackNeighborhood: customer?.neighborhood },
  );
  const activePhone = delivery.phone || customer?.phone;
  // Links wa.me aceitam DDI, mas não devem duplicar o 55 já cadastrado.
  const whatsappDigits = (activePhone || '').replace(/\D/g, '');
  const normalizedWhatsappPhone = whatsappDigits.startsWith('55') && whatsappDigits.length >= 12
    ? whatsappDigits
    : whatsappDigits.length >= 10 && whatsappDigits.length <= 11
      ? `55${whatsappDigits}`
      : '';

  const cardIssue = useMemo(
    () => firstActionableCardIssue(groupedDeliveries, route.id, (id) => getCustomerById(id)?.address),
    [stopDeliveries, delivery, route.id, getCustomerById],
  );
  const isRecoveryRoute = route.id === 'rota-resgate-recuperada';
  const isAwaitingRoute = route.id === 'rota-aguardando-vinculo';
  const canDismissFromOperation =
    isAwaitingRoute &&
    !delivery.route_id &&
    !delivery.completed &&
    !delivery.operational_dismissed_at;
  const operationalDate = deliveryDate(delivery);
  const operationalDateKey = operationalDate ? dateKey(operationalDate) : '';
  const operationalDateQuery = operationalDateKey
    ? `&date=${encodeURIComponent(operationalDateKey)}`
    : '';
  const confirmationReturn = operationalDateKey
    ? `/confirmacoes?date=${encodeURIComponent(operationalDateKey)}`
    : '/confirmacoes';

  const triggerCopyAndRedirect = async (
    textToCopy: string,
    options: { offerIfoodPortal?: boolean } = {},
  ) => {
    if (!textToCopy) return;

    impact(ImpactStyle.Heavy);

    try {
      await writeClipboardText(textToCopy);
      toast.success('Copiado para a área de transferência!', { duration: 1400 });
    } catch {
      toast.error('Não foi possível copiar automaticamente.', {
        description: 'Toque novamente ou copie o valor manualmente.',
      });
      return;
    }

    const normalizedId = (delivery.ifood_id || '').replace(/\D/g, '').slice(0, 8);
    const copiedDigits = textToCopy.replace(/\D/g, '');

    void options; void normalizedId; void copiedDigits;
  };

  const handleTouchStartLongPress = (text: string, openPortal = false) => {
    longPressTimer.current = setTimeout(() => {
      if (!openPortal || !delivery.completed) return;
      const code = orderConfirmationCode(delivery.confirmation_code);
      const rawId = (delivery.ifood_id || '').replace(/\D/g, '');
      const orderId = rawId.length === 8 ? rawId : '';
      if (code.length !== 4 || orderId.length !== 8) return;
      void writeClipboardText(code).catch(() => undefined);
      router.replace(`/confirmar?orderId=${encodeURIComponent(orderId)}&code=${encodeURIComponent(code)}&returnTo=${encodeURIComponent(confirmationReturn)}`);
    }, 5000);
  };

  const handleTouchEndLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const pendingGroupedDeliveries = pendingOperationalStopDeliveries(groupedDeliveries);
  const requiresConfirmationCode = (item: Delivery) => {
    const itemIsIfood = item.origin === 'ifood' || !item.origin;
    const skipsCode = item.payment_method === 'dinheiro' || item.payment_method?.includes('cartao');
    return itemIsIfood && !skipsCode;
  };
  const storedConfirmationCode = (item: Delivery) => orderConfirmationCode(item.confirmation_code);
  // Todo pedido iFood de uma parada física pode ter código próprio,
  // independentemente de Pix/cartão/dinheiro. Não herdar código do vizinho.
  const groupedCodeDeliveries = pendingGroupedDeliveries.filter((item) =>
    (item.origin === 'ifood' || !item.origin) && ifoodConfirmationMode !== 'motoboy');
  const groupedCodeMode = pendingGroupedDeliveries.length > 1;
  // DV18: o próximo passo só aparece quando traz informação operacional; o genérico (entregar e dar baixa,
  // aguardar início, conclusão já indicada pelo estado) não ocupa altura do cartão.
  const nextStepLabel: string | null = stopCompleted ? null :
    cardIssue ? cardIssue.label :
    groupedCodeDeliveries.some(item => !orderConfirmationCode(item.confirmation_code)) ? 'Solicitar código iFood do pedido pendente' :
    null; // cobrança e Pix já aparecem no bloco de pagamento; repetir aqui só ocupa altura
  const lastAttempt = groupedDeliveries
    .flatMap(item => item.delivery_attempts || [])
    .sort((left, right) => left.at.localeCompare(right.at)).at(-1);
  const retryNote = groupedDeliveries.map(item => redeliveryCardNote(item, Boolean(route && routeStartedAt(route)))).find(Boolean) || null;

  const [skippedCodeIds, setSkippedCodeIds] = useState<string[]>([]);

  const [activeCodeId, setActiveCodeId] = useState('');

  const closeConfirmationModal = () => {
    setIsIfoodModalOpen(false);
    setInputCode('');
    setGroupedCodeDrafts({});
    setSkippedCodeIds([]);
  };

  const copyStop = async () => {
    if (copyBusyRef.current) return;
    copyBusyRef.current = true;
    setCopyBusy(true);
    try {
      const copied = await copyDeliveryToClipboard(delivery, customer?.name, isIfood ? delivery.confirmation_code : customer?.last_confirmation_code, groupedDeliveries, typeof delivery.order_index === 'number' ? delivery.order_index + 1 : undefined, ifoodConfirmationMode, messageDetailMode, customer);
      if (copied) confirmClipboardFeedback('Entrega copiada');
      else toast.error('Não foi possível copiar a entrega.', { description: 'Tente novamente. Nenhum pedido foi alterado.' });
    } finally {
      copyBusyRef.current = false;
      setCopyBusy(false);
    }
  };

  const copyIndividualOrder = async (item: Delivery, name?: string) => {
    if (copyBusyRef.current) return;
    copyBusyRef.current = true;
    setCopyBusy(true);
    try {
      const copied = await copyDeliveryToClipboard(
        item, name, item.origin === 'ifood' ? item.confirmation_code : undefined,
        [item], typeof item.order_index === 'number' ? item.order_index + 1 : undefined,
        ifoodConfirmationMode, messageDetailMode,
        item.customer_id === delivery.customer_id ? customer : undefined,
      );
      if (copied) confirmClipboardFeedback('Pedido copiado');
      else toast.error('Não foi possível copiar este pedido.');
    } catch {
      toast.error('Não foi possível copiar este pedido.');
    } finally {
      copyBusyRef.current = false;
      setCopyBusy(false);
    }
  };

  // R181: quitação é ação financeira explícita, distinta da baixa operacional.
  const confirmReceivedPayment = async () => {
    if (paymentReceiptLock.current) return;
    const current = useAppStore.getState().deliveries.find(item => item.id === delivery.id);
    if (!current?.completed || !hasDirectPaymentPending(current)) {
      toast.info('Confira o pedido: o pagamento já foi registrado ou a entrega ainda está pendente.');
      return;
    }
    if (!await confirmOperationalAction({title:'Confirmar recebimento',description:`Você recebeu o pagamento de ${current.customer_name || 'este pedido'}?\nA entrega já foi concluída. Esta ação registra a quitação financeira.`,confirmLabel:'Confirmar pagamento'})) return;
    const latest=useAppStore.getState().deliveries.find(item=>item.id===current.id);
    if(paymentReceiptLock.current||!latest?.completed||latest.updated_at!==current.updated_at||!hasDirectPaymentPending(latest)){toast.warning('O pedido mudou. Confira os dados antes de confirmar.');return;}
    paymentReceiptLock.current = true;
    setPaymentReceiptBusy(true);
    const feedbackId = `dfl-confirmar-pagamento:${delivery.id}`;
    toast.loading('Registrando pagamento recebido…', { id: feedbackId, duration: Infinity });
    try {
      await updateDelivery(delivery.id, { is_paid: true, payment_state: 'paid' });
      toast.success('Pagamento recebido e registrado.', {id:feedbackId,description: 'A quitação foi salva no pedido.', duration: 3500 });
    } catch (error) {
      toast.error('Pagamento sem confirmação.', {id:feedbackId,description:operationalErrorExplanation(error)});
    } finally {
      paymentReceiptLock.current = false;
      setPaymentReceiptBusy(false);
    }
  };

  const executeCompletion = async (codeInput?: string | Record<string, string>) => {
    const targets = pendingOperationalStopDeliveries(groupedDeliveries);
    if (targets.length === 0 || completionBusyRef.current) return;
    completionBusyRef.current = true;
    setCompletionBusy(true);
    const completionOwner=useAppStore.getState().user?.uid;
    const completionStartedMs = Date.now();
    const completionWriteMs: number[] = [];
    // Feedback tardio evita poluir operações rápidas e explica as baixas lentas.
    const completionToastId = `dfl-stop-completion:${route.id}:${delivery.id}`;
    const completionNotice = window.setTimeout(() => {
      toast.loading('Registrando baixa dos pedidos…', {
        id: completionToastId,
        description: `${targets.length} pedido${targets.length === 1 ? '' : 's'} nesta parada. Não toque novamente.`,
        duration: Infinity,
      });
    }, 650);

    try {
      const failed: Delivery[] = [];
      const failureReasons=new Map<string,string>();
      const completedIds = new Set<string>();

      for (const item of targets) {
        const suppliedCode = typeof codeInput === 'string'
          ? (item.id === delivery.id ? codeInput : '')
          : codeInput?.[item.id];
        const codeToSave = orderConfirmationCode(suppliedCode || storedConfirmationCode(item));
        const updatePayload: Partial<Delivery> = { completed: true, ...(item.id === delivery.id ? receiveLaterPatch(item, receiveChoice) : {}) };
        if (codeToSave) updatePayload.confirmation_code = codeToSave;

        try {
          const writeStartedMs = Date.now();
          try { await updateDelivery(item.id, updatePayload); }
          finally { completionWriteMs.push(Date.now() - writeStartedMs); }
          completedIds.add(item.id);
        } catch (error) {
          console.error(`Erro ao concluir entrega ${item.id}:`, error);
          failed.push(item);
          failureReasons.set(item.id,error instanceof Error&&error.message===SITE_PIX_HOLD_MESSAGE?SITE_PIX_HOLD_MESSAGE:operationalErrorExplanation(error));
        }
      }

      if (failed.length > 0) {
        recordActionLatency('stop_completion', Date.now() - completionStartedMs, completedIds.size ? 'partial' : 'failed', targets.length);
        const pendingLabels = failed.map((item) => {
          const itemCustomer = getCustomerById(item.customer_id);
          return itemCustomer?.name || item.customer_name || (item.order_id ? `#${item.order_id}` : 'pedido sem nome');
        });
        const result=batchCompletionFeedback(targets.length,completedIds.size);
        window.clearTimeout(completionNotice);
        // One terminal feedback for the complete batch; keep the individual records recoverable.
        if(useAppStore.getState().user?.uid===completionOwner){
          if(completionOwner)feedbackWithDetails('error',result.title,{
            owner:completionOwner,title:result.title,
            summary:result.confirmed+' '+(result.confirmed===1?'baixa confirmada':'baixas confirmadas')+'. '+result.unconfirmed+' sem confirmação. Confira os registros antes de repetir.',
            rows:pendingLabels.map((label,index)=>({label:useAppStore.getState().isPrivacyMode?'Registro '+(index+1):label,detail:failureReasons.get(failed[index].id)||'Não confirmado.'})),
          },{id:completionToastId,duration:9000});
          else toast.error(result.title,{id:completionToastId});
        }
        return;
      }

      closeConfirmationModal();
      const completionTotalMs = Date.now() - completionStartedMs;
      recordActionLatency('stop_completion', completionTotalMs, 'confirmed', targets.length);
      if (completionTotalMs >= 2000) {
        console.info('[DFL R220-R4] Tempo de baixa confirmada', {
          totalMs: completionTotalMs,
          pedidos: targets.length,
          writesMs: completionWriteMs,
        });
      }
      const completionLatencyNote = completionTotalMs >= 4000
        ? `Confirmação remota em ${(completionTotalMs / 1000).toFixed(1).replace('.', ',')} s.`
        : '';

      const financialReviewCount = targets.filter((item) =>
        hasDirectPaymentPending(item) && deliveryCustomerCharge(item) > 0,
      ).length;
      const routeDeliveries = getDeliveriesByRoute(route.id);
      const remainingPending = routeDeliveries.filter((item) => !isCancelledSiteDelivery(item) && !completedIds.has(item.id) && !item.completed).length;
      const result=batchCompletionFeedback(targets.length,completedIds.size);
      window.clearTimeout(completionNotice);
      const notes=[financialReviewCount>0?financialReviewCount+' '+(financialReviewCount===1?'pagamento':'pagamentos')+' ainda sem confirmação de recebimento. Confira no financeiro.':'',completionLatencyNote,remainingPending===0?'Última entrega salva. Fechamento da rota depende de confirmação própria.':''].filter(Boolean);
      if(useAppStore.getState().user?.uid===completionOwner){
       if(notes.length&&completionOwner)feedbackWithDetails('success',result.title,{owner:completionOwner,title:result.title,summary:notes.join(' '),rows:[]},{id:completionToastId,duration:5200});
       else toast.success(result.title,{id:completionToastId,duration:2200});
      }
    } catch (error) {
      recordActionLatency('stop_completion', Date.now() - completionStartedMs, 'failed', targets.length);
      console.error('Erro inesperado ao concluir parada:', error);
      window.clearTimeout(completionNotice);
      if(useAppStore.getState().user?.uid===completionOwner)toast.error('Baixa sem confirmação integral.', {id:completionToastId,description:'Confira os pedidos antes de tentar novamente.'});
    } finally {
      window.clearTimeout(completionNotice);
      if(useAppStore.getState().user?.uid!==completionOwner)toast.dismiss(completionToastId);
      completionBusyRef.current = false;
      setCompletionBusy(false);
    }
  };

  const confirmDeleteDelivery = async () => {
    if (deleteBusy || delivery.completed) return;
    setDeleteBusy(true);
    try {
      await deleteDelivery(delivery.id);
      setDeleteOpen(false);
      impact(ImpactStyle.Medium);
      toast.success('Entrega excluída.', { description: 'A rota foi reconciliada e o cadastro do cliente foi preservado.' });
    } catch (error) {
      console.error('Erro ao excluir entrega:', error);
      toast.error('Não foi possível excluir a entrega.', { description: error instanceof Error ? error.message : 'A entrega foi preservada.' });
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDismissFromOperation = async () => {
    if (!canDismissFromOperation) return;

    const reason = await requestOperationalConfirmation({title:'Remover da operação',description:'O histórico comercial será preservado. Este pedido NÃO será marcado como entregue.',confirmLabel:'Remover da fila',danger:true,reason:{label:'Motivo',initial:'Pedido encerrado fora da operação'}});
    if (!reason) return;
    const latest=useAppStore.getState().deliveries.find(item=>item.id===delivery.id);
    if(!latest||latest.completed||latest.route_id||latest.operational_dismissed_at||latest.updated_at!==delivery.updated_at){toast.warning('O pedido mudou. Confira a fila atual.');return;}

    try {
      await updateDelivery(delivery.id, {
        operational_dismissed_at: new Date().toISOString(),
        operational_dismissal_reason: reason,
        operational_dismissal_source: 'manual',
        operational_completion_pending_route: false,
      });
      toast.success('Pedido removido da operação.', {
        description: 'Histórico preservado; nenhuma entrega foi registrada.',
      });
    } catch (error) {
      console.error('Erro ao remover pedido da operação:', error);
      toast.error('Não foi possível remover o pedido da operação.');
    }
  };

  async function handleTriggerAction(actionType: 'complete' | 'expand') {
    // Clique repetido nao deve abrir outro fluxo antes do termino do commit.
    if (actionType === 'complete' && completionBusyRef.current) return;
    impact(ImpactStyle.Light);

    if (actionType === 'complete') {
      if (
        !delivery.completed &&
        addressQuality.needsReview
      ) {
        toast.warning(addressQuality.label || 'Confira o endereço', {
          description:
            addressQuality.description ||
            'Há dados de endereço que merecem revisão antes da baixa.',
          duration: 4200,
        });
      }

      if (isRecoveryRoute) {
        toast.error('Corrija a rota desta entrega antes de dar baixa.', {
          description:
            'Pedidos em recuperação precisam ser reassociados a uma rota real.',
        });
        return;
      }

      if (route.status === 'fechada') {
        toast.error(
          delivery.completed
            ? 'Reabra a rota antes de desfazer esta baixa.'
            : 'A rota está fechada. Reabra-a antes de dar baixa.',
        );
        return;
      }
      if (!routeStartedAt(route)) {
        toast.error('Inicie a rota antes de dar baixa!');
        return;
      }

      const newStatus = pendingGroupedDeliveries.length > 0 || !delivery.completed;
      if (!newStatus) {
        // R290: feedback enquanto confirma o Firestore, sem duplicar transições.
        completionBusyRef.current = true;
        setCompletionBusy(true);
        const reopenToastId = `dfl-reopen:${delivery.id}`;
        const reopenNotice = window.setTimeout(() => {
          toast.loading('Reabrindo entrega…', {
            id: reopenToastId,
            description: 'Confirmando alteração no servidor. Não toque novamente.',
            duration: Infinity,
          });
        }, 650);
        try {
          await updateDelivery(delivery.id, { completed: false });
          toast.success('Baixa desfeita e confirmada.', { duration: 2000 });
        } catch (error) {
          console.error('Erro ao desfazer baixa:', error);
          toast.error('Não foi possível desfazer a baixa.', {
            description: 'A confirmação do servidor falhou. Confira a conexão e tente novamente.',
          });
        } finally {
          window.clearTimeout(reopenNotice);
          toast.dismiss(reopenToastId);
          completionBusyRef.current = false;
          setCompletionBusy(false);
        }
        return;
      }

      const codeDeliveries = groupedCodeDeliveries;
      const needsGroupedCodeModal = pendingGroupedDeliveries.length > 1 && codeDeliveries.length > 0;
      const needsSingleCodeModal = codeDeliveries.length === 1 && !storedConfirmationCode(codeDeliveries[0]);
      if (needsGroupedCodeModal || needsSingleCodeModal) {
        const initialDrafts = Object.fromEntries(
          codeDeliveries.map((item) => [item.id, storedConfirmationCode(item)]),
        );
        setGroupedCodeDrafts(initialDrafts);
        setSkippedCodeIds([]);
        setInputCode(codeDeliveries.length === 1 ? initialDrafts[codeDeliveries[0].id] || '' : '');
        setIsIfoodModalOpen(true);
        return;
      }

      await executeCompletion(
        Object.fromEntries(codeDeliveries.map((item) => [item.id, storedConfirmationCode(item)])),
      );
    } else {
      // Abrir um cartão não recolhe outros. Somente o próprio operador
      // escolhe minimizar; pedidos de uma mesma parada continuam agrupados.
      toggleDeliveryExpansion(delivery.id, !isExpanded);
    }
  }

  const orderLocked = groupedDeliveries.some((item) => item.order_locked === true);
  const manualLocked = groupedDeliveries.some(
    (item) => item.order_locked === true && item.order_source !== 'smart',
  );
  const smartLocked = orderLocked && !manualLocked;
  const canManageStop =
    !isRecoveryRoute &&
    !isAwaitingRoute &&
    route.id !== 'rota-site-aguardando-confirmacao' &&
    route.status === 'aberta' && !delivery.completed;
  const canReorder = canManageStop && position !== undefined && pendingCount > 1 && !completionBusy;
  // Quando o card exibe setas ou WhatsApp, nao estreitar o texto da baixa.
  // A acao e a mesma: o icone conserva aria-label e title especificos.
  const completionIconOnly = canManageStop && Boolean(routeStartedAt(route));

  const toggleStopLock = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (reorderBusyRef.current) return;
    reorderBusyRef.current = true;
    setReorderBusy(true);
    const next = !orderLocked;
    try {
      await setStopPinned(route.id, delivery.id, next);
      confirmRouteStopFeedback(route.id, delivery.id, next ? 'pin' : 'unpin');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível confirmar a fixação.', { id: `dfl-stop-error:${route.id}` });
    } finally {
      reorderBusyRef.current = false;
      setReorderBusy(false);
    }
  };

  const moveStop = async (targetIndex: number) => {
    if (!canReorder || reorderBusyRef.current) return;
    // Decisao manual explicita: permite reordenar urgentes e pins legados.
    const currentIndex = Math.max(0, (position || 1) - 1);
    const boundedTarget = Math.max(0, Math.min(targetIndex, pendingCount - 1));
    if (boundedTarget === currentIndex) {
      toast.info(targetIndex < currentIndex ? 'Esta parada já é a primeira.' : 'Esta parada já é a última.');
      return;
    }
    reorderBusyRef.current = true;
    setReorderBusy(true);
    try {
      await moveDeliveryToIndex(route.id, delivery.id, boundedTarget);
      confirmRouteStopFeedback(route.id, delivery.id, 'move');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a nova posição.', { id: `dfl-stop-error:${route.id}` });
    } finally {
      reorderBusyRef.current = false;
      setReorderBusy(false);
    }
  };


  const confirmPhysicalReturn = async () => {
    if (attemptBusyRef.current) return;
    const target = useAppStore.getState().deliveries.find(item => item.id === attemptTargetId);
    if (!target || target.completed || route.status !== 'aberta' || !routeStartedAt(route) || !canManageStop || !pendingGroupedDeliveries.some(item => item.id === target.id)) {
      toast.error('Retorno somente para pedido pendente, em rota iniciada.'); return;
    }
    const prior = [...(target.delivery_attempts || [])].sort((a,b)=>b.at.localeCompare(a.at))[0];
    if (!prior) { toast.error('Registre uma tentativa anterior primeiro.'); return; }
    if (target.redelivery_visits?.some(item => item.attempt_id === prior.id)) { toast.info('Este retorno já foi confirmado.'); return; }
    if (!await confirmOperationalAction({title:'Confirmar retorno físico',description:'Houve uma NOVA visita física a este destino após a tentativa? Este registro não gera pagamento automático.',confirmLabel:'Registrar retorno'})) return;
    const latest=useAppStore.getState().deliveries.find(item=>item.id===target.id);
    const latestRoute=useAppStore.getState().routes.find(item=>item.id===route.id);
    if(attemptBusyRef.current||!latest||latest.completed||latest.updated_at!==target.updated_at||latest.route_id!==route.id||!latestRoute||latestRoute.status!=='aberta'||!routeStartedAt(latestRoute)||latest.redelivery_visits?.some(item=>item.attempt_id===prior.id)){toast.warning('A operação mudou. Confira o pedido antes de registrar o retorno.');return;}
    attemptBusyRef.current = true;
    setAttemptBusy(true);
    try {
      await updateDelivery(target.id, {redelivery_visits:appendConfirmedReturnVisit(target.redelivery_visits, {
        id:`return-${Date.now()}-${Math.random().toString(36).slice(2,9)}`,attempt_id:prior.id,
        occurred_at:new Date().toISOString(),
      })});
      toast.success('Retorno físico registrado. Nenhuma cobrança ou diária foi alterada.');
    } catch (error) {toast.error(error instanceof Error?error.message:'Não foi possível registrar o retorno.');}
    finally {attemptBusyRef.current = false;setAttemptBusy(false);}
  };

  const saveAttempt = async () => {
    if (attemptBusyRef.current) return;
    attemptBusyRef.current = true;
    setAttemptBusy(true);
    try {
      // Always use the current snapshot; never overwrite a newer local attempt.
      const current = useAppStore.getState().deliveries.find(item => item.id === attemptTargetId);
      if (!current || current.completed || route.status !== 'aberta' || !routeStartedAt(route) || !canManageStop || !pendingGroupedDeliveries.some(item => item.id === current.id)) {
        throw new Error('A tentativa só pode ser registrada para pedido pendente em rota iniciada.');
      }
      const attempt = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        reason: attemptReason,
        at: new Date().toISOString(),
        note: attemptNote.trim(),
        route_id:route.id,
        motoboy_id:route.motoboy_id,
        motoboy_name:route.motoboy_name,
        operational_date:route.operational_date || (routeDate(route) ? dateKey(routeDate(route)!) : undefined),
        physical_visit_confirmed:true,
        returned_to_store:attemptReturnToStore,
      };
      await updateDelivery(current.id, {
        delivery_attempts: appendDeliveryAttempt(current.delivery_attempts, attempt),
        ...(attemptReturnToStore ? {return_to_store:{attempt_id:attempt.id,route_id:route.id,at:attempt.at,reason:attempt.reason,motoboy_id:route.motoboy_id,motoboy_name:route.motoboy_name}} : {}),
      });
      setAttemptOpen(false);
      setAttemptNote('');
      toast.success(attemptReturnToStore ? 'Retorno registrado; pedido aguarda reentrega.' : 'Tentativa registrada; entrega continua pendente.', { description: deliveryAttemptLabel(attemptReason) });
      if (!attemptReturnToStore && attemptMoveLast && canReorder && !orderLocked) {
        try { await moveStop(pendingCount - 1); }
        catch { toast.warning('Tentativa salva; não foi possível mover a parada.'); }
      }
      setAttemptMoveLast(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar a tentativa.');
    } finally {
      attemptBusyRef.current = false;
      setAttemptBusy(false);
    }
  };

  const resetCardSwipe = () => {
    if (swipeFrameRef.current !== null) {
      window.cancelAnimationFrame(swipeFrameRef.current);
      swipeFrameRef.current = null;
    }
    const element = swipeSurfaceRef.current;
    if (element) {
      element.style.transition = 'transform 180ms ease-out';
      element.style.transform = 'translate3d(0px,0,0)';
      element.style.willChange = 'auto';
    }
    swipeOffsetRef.current = 0;
    setSwipeDirection(null);
    setIsSwiping(false);
    touchStartX.current = 0;
    touchStartY.current = 0;
    touchCurrentX.current = 0;
    touchCurrentY.current = 0;
    swipeAxis.current = null;
  };

  /** Toque em qualquer área do pedido abre a ficha dele; expandir é o arraste para a direita. */
  const openOrderDetails = (orderId: string) => {
    if (isSwiping || suppressCardClick.current) return;
    impact(ImpactStyle.Light);
    router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(orderId)}${operationalDateQuery}`, true));
  };
  const isCardBackground = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    // Folhas e diálogos em portal propagam eventos pelo React; só conta o que está dentro do cartão.
    return event.currentTarget.contains(target) && !target.closest('button, a, input, textarea, select, label, summary, details, [data-no-card-swipe="true"]');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || completionBusy || reorderBusyRef.current) return;
    const target = e.target as HTMLElement;
    // O nome do cliente abre a ficha no toque, mas também aceita o arraste como o restante do cartão.
    if (!target.closest('[data-card-open]') && target.closest('button, a, input, textarea, select, [data-no-card-swipe="true"]')) return;
    const touch = e.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    touchCurrentX.current = touch.clientX;
    touchCurrentY.current = touch.clientY;
    swipeAxis.current = 'pending';
    if (swipeSurfaceRef.current) swipeSurfaceRef.current.style.transition = 'none';
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || swipeAxis.current === null || swipeAxis.current === 'vertical') return;
    const touch = e.touches[0];
    touchCurrentX.current = touch.clientX;
    touchCurrentY.current = touch.clientY;
    const dx = touchCurrentX.current - touchStartX.current;
    const dy = touchCurrentY.current - touchStartY.current;
    if (swipeAxis.current === 'pending') {
      if (Math.hypot(dx, dy) < 14) return;
      // Rolagem diagonal não pode acionar baixa nem expansão.
      if (Math.abs(dy) * 1.25 >= Math.abs(dx)) {
        swipeAxis.current = 'vertical';
        return;
      }
      swipeAxis.current = 'horizontal';
      if (swipeSurfaceRef.current) swipeSurfaceRef.current.style.willChange = 'transform';
      setIsSwiping(true);
    }
    if (swipeAxis.current !== 'horizontal') return;
    const offset = Math.max(-112, Math.min(112, dx * 0.82));
    swipeOffsetRef.current = offset;
    // Não escrever transform centenas de vezes num só frame em aparelhos Android.
    if (swipeFrameRef.current === null) {
      swipeFrameRef.current = window.requestAnimationFrame(() => {
        swipeFrameRef.current = null;
        if (swipeAxis.current === 'horizontal' && swipeSurfaceRef.current) {
          swipeSurfaceRef.current.style.transform = `translate3d(${swipeOffsetRef.current}px,0,0)`;
        }
      });
    }
    const direction = offset > 55 ? 'right' : offset < -55 ? 'left' : null;
    // Só dois possíveis re-renders durante o gesto: armar/desarmar a ação.
    setSwipeDirection((previous) => previous === direction ? previous : direction);
  };

  // DV23: a baixa só é oferecida quando a rota permite; antes da saída não há gesto nem botão ativo.
  const routeNotStarted = !isRecoveryRoute && route.status !== 'fechada' && !routeStartedAt(route);

  const handleTouchEnd = () => {
    if (swipeAxis.current !== 'horizontal') { resetCardSwipe(); return; }
    const dx = touchCurrentX.current - touchStartX.current;
    const dy = touchCurrentY.current - touchStartY.current;
    const swipeCanCompleteOrUndo = !routeNotStarted && canSwipeCompleteOrUndo(groupedPending, groupedDeliveries.filter(item => item.completed).length);
    resetCardSwipe();
    suppressCardClick.current = true;
    window.setTimeout(() => { suppressCardClick.current = false; }, 300);
    if (Math.abs(dx) < 88 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;
    if (dx < 0 && swipeCanCompleteOrUndo) void handleTriggerAction('complete');
    if (dx > 0) void handleTriggerAction('expand');
  };

  const handleTouchCancel = () => resetCardSwipe();

  const isDraggingRight = swipeDirection === 'right';
  const isDraggingLeft = swipeDirection === 'left' && !routeNotStarted;

  const attemptSheet = <>
      {attemptOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[330] flex items-end justify-center overflow-hidden bg-black/80 px-3 pt-6 backdrop-blur-sm sm:items-center" onClick={() => { if (!attemptBusy) setAttemptOpen(false); }} role="presentation">
          <section ref={attemptDialogRef} role="dialog" aria-modal="true" aria-label="Registrar tentativa de entrega" className="max-h-[calc(100dvh-20px)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-[24px] border border-amber-500/25 bg-zinc-950 p-4 pb-[max(34px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[24px]" onClick={event => event.stopPropagation()}>
            <h3 className="text-base font-black text-zinc-100">Registrar tentativa</h3>
            {(() => {
              const selected = pendingGroupedDeliveries.find(item => item.id === attemptTargetId);
              const history = deliveryAttemptSummary(selected?.delivery_attempts);
              return history.count > 0 ? (
                <div className="mt-3 rounded-xl border border-sky-500/20 bg-sky-500/[.06] px-3 py-2 text-xs text-sky-200">
                  <p className="font-bold">{history.count} tentativa{history.count === 1 ? '' : 's'} anterior{history.count === 1 ? '' : 'es'} neste pedido</p>
                  <p className="mt-1 text-sky-100/80">Última: {deliveryAttemptLabel(history.latest!.reason)}{history.latest?.note ? ` · ${history.latest.note}` : ''}</p>
                  <p className="mt-1 text-[11px] text-zinc-400">Uma nova tentativa não cria pedido, baixa financeira nem remuneração adicional.</p>
                </div>
              ) : null;
            })()}
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">A entrega permanece pendente. Não registra confirmação, pagamento ou conclusão.</p>
            {(() => {
              const target = pendingGroupedDeliveries.find(item => item.id === attemptTargetId);
              const summary = deliveryAttemptSummary(target?.delivery_attempts);
              return summary.count > 0 ? (
                <details className="mt-3 rounded-xl border border-amber-500/20 bg-amber-500/[.055] px-3 py-2.5" open={summary.count <= 2}>
                  <summary className="cursor-pointer text-[11px] font-bold text-amber-200">
                    Histórico deste pedido · {summary.count} tentativa{summary.count === 1 ? '' : 's'}
                  </summary>
                  <p className="mt-1 text-[11px] text-zinc-400">Última: {summary.latest ? deliveryAttemptLabel(summary.latest.reason) : 'Não informada'}. Próxima visita deve ser combinada; nenhuma tarifa ou nova venda é gerada aqui.</p>
                  <ol className="mt-2 max-h-36 space-y-2 overflow-y-auto" aria-label="Histórico de tentativas deste pedido">
                    {summary.history.slice(0, 8).map(item => (
                      <li key={item.id} className="border-l-2 border-amber-500/30 pl-2 text-[11px] leading-relaxed text-zinc-300">
                        <span className="font-semibold">{deliveryAttemptLabel(item.reason)}</span>
                        <span className="ml-1 text-zinc-500">· {new Date(item.at).toLocaleString('pt-BR')}</span>
                        {item.note && <p className="break-words text-zinc-400">{item.note}</p>}
                      </li>
                    ))}
                  </ol>
                  {summary.count > 8 && <p className="mt-1 text-[11px] text-zinc-500">Exibindo as 8 tentativas mais recentes.</p>}
                </details>
              ) : <p className="mt-3 text-[11px] text-zinc-500">Primeira tentativa deste pedido. O histórico ficará disponível aqui.</p>;
            })()}
            {pendingGroupedDeliveries.length > 1 && <div className="mt-4 space-y-2">
              <p className="text-[11px] font-bold text-zinc-300">Pedido desta parada</p>
              <PremiumChoicePicker label="Pedido desta parada" value={attemptTargetId} onChange={setAttemptTargetId}
                options={pendingGroupedDeliveries.map(item => ({value:item.id,label:`${item.customer_name || getCustomerById(item.customer_id)?.name || item.order_id || item.id}${item.order_id ? ` · #${item.order_id}` : ''}`}))} />
            </div>}
            {(() => {
              const target = pendingGroupedDeliveries.find(item => item.id === attemptTargetId);
              const history = target?.delivery_attempts || [];
              const last = [...history].sort((a,b)=>b.at.localeCompare(a.at))[0];
              const confirmed = Boolean(last && target?.redelivery_visits?.some(visit => visit.attempt_id === last.id));
              return last ? <div className="mt-3 rounded-xl border border-violet-500/25 bg-violet-500/[.05] p-3">
                <p className="text-xs font-black text-violet-200">Retorno físico · registro separado</p>
                <p className="mt-1 text-[11px] text-zinc-400">Somente confirme se houve uma nova visita presencial ao destino após a tentativa anterior. Não cria venda, não cobra cliente e não lança pagamento ao motoboy.</p>
                <button type="button" disabled={attemptBusy || confirmed} onClick={() => void confirmPhysicalReturn()} className="mt-3 min-h-11 w-full rounded-xl border border-violet-500/35 bg-violet-500/10 text-xs font-bold text-violet-200 disabled:opacity-45">{confirmed?'Retorno já confirmado para esta tentativa':'Confirmar visita física de retorno'}</button>
                {!!target?.redelivery_visits?.length && <p className="mt-2 text-[11px] text-zinc-400">{target.redelivery_visits.length} {target.redelivery_visits.length===1?'retorno físico confirmado':'retornos físicos confirmados'} neste pedido</p>}
              </div> : null;
            })()}
            <div className="mt-4 space-y-2">
              <p className="text-[11px] font-bold text-zinc-300">Motivo da tentativa</p>
              <PremiumChoicePicker label="Motivo da tentativa" value={attemptReason}
                onChange={value => setAttemptReason(value as DeliveryAttemptReason)}
                options={DELIVERY_ATTEMPT_REASONS.map(item => ({value:item.value,label:item.label}))} />
            </div>
            <label className="mt-3 block text-[11px] font-bold text-zinc-300">Observação (opcional)
              <textarea rows={3} maxLength={240} value={attemptNote} onChange={event => setAttemptNote(event.target.value)} placeholder="Ex.: interfone sem resposta; combinar nova tentativa" className="mt-1 w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-xs text-zinc-100 outline-none focus:border-amber-500" />
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Sugestões de observação">
              {DELIVERY_ATTEMPT_NOTE_SUGGESTIONS.map(suggestion => (
                <button key={suggestion} type="button" disabled={attemptBusy}
                  onClick={() => setAttemptNote(previous => previous.trim() ? `${previous.trim()} · ${suggestion}`.slice(0, 240) : suggestion)}
                  className="min-h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 active:bg-zinc-800 disabled:opacity-50">
                  {suggestion}
                </button>
              ))}
            </div>
            <dl data-dfl-attempt-preview aria-label="Efeito de registrar a tentativa" className="mt-3 space-y-1 text-[11px] text-zinc-300">
              <div className="flex justify-between gap-3"><dt className="text-zinc-500">Cliente</dt><dd className="text-right">Sem nova cobrança e sem venda</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-zinc-500">Motoboy</dt><dd className="text-right">A visita conta na diária do dia</dd></div>
            </dl>
            <label className="mt-3 flex min-h-12 items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[.06] px-3 py-2 text-[11px] font-bold text-amber-100"><input type="checkbox" checked={attemptReturnToStore} onChange={e=>setAttemptReturnToStore(e.target.checked)} className="h-5 w-5 accent-amber-400"/>Motoboy retornou à loja · retirar das pendências desta rota e guardar para nova tentativa</label>
             {canReorder && !orderLocked && !attemptReturnToStore && <label className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 text-[11px] text-zinc-300">
              <input type="checkbox" checked={attemptMoveLast} onChange={event => setAttemptMoveLast(event.target.checked)} className="h-4 w-4 accent-amber-400" /> Deixar esta parada por último
            </label>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={attemptBusy} onClick={() => setAttemptOpen(false)} className="h-11 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-300 disabled:opacity-50">Cancelar</button>
              <button type="button" disabled={attemptBusy} aria-busy={attemptBusy} onClick={() => void saveAttempt()} className="h-11 rounded-xl bg-amber-400 text-xs font-black text-zinc-950 disabled:opacity-50">{attemptBusy ? 'Salvando tentativa…' : 'Registrar tentativa'}</button>
            </div>
          </section>
        </div>
      , document.body)}
  </>;
  // Outras telas reutilizam o mesmo registro de tentativa, com as mesmas travas.
  if (attemptOnly) return attemptSheet;

  return (
    <>
      <div data-dfl-op-card="true" data-dfl-op-card-expanded={isExpanded ? "true" : "false"} data-dfl-op-card-pinned={orderLocked ? "true" : "false"} data-dfl-op-card-state={stopCompleted ? "concluida" : isUrgent ? "urgente" : "pendente"} data-dfl-route-id={route.id} data-dfl-stop-id={delivery.id} data-dfl-stop-index={canReorder ? position : undefined} className={clsx(
          "relative overflow-hidden transition-colors duration-150",
          stopCompleted && "opacity-80",
          isUrgent && !stopCompleted && "shadow-[0_0_15px_rgba(239,68,68,0.15)] border border-red-500/40",
          orderLocked && !stopCompleted && "ring-1 ring-amber-400/50",
          isNeighbor && !stopCompleted && "border-amber-500/30",
          // DE10: paradas formam uma lista contínua; só a parada aberta ganha moldura.
          isExpanded ? "rounded-2xl border border-amber-500/35" : "border-b border-zinc-800"
        )}
      >

        <div className={clsx(
          "absolute inset-0 flex items-center justify-between px-6 transition-colors duration-150",
          isDraggingRight ? "bg-sky-500/40" : isDraggingLeft ? "bg-emerald-500/50" : "bg-zinc-950"
        )}>
          <div className={clsx("flex items-center gap-2 font-bold transition-[opacity,color,transform] duration-150", isDraggingRight ? "opacity-100 text-sky-200 scale-110" : "opacity-40 text-zinc-400")}>
            {isExpanded ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
            <span className="text-xs">{isExpanded ? 'Minimizar' : 'Expandir'}</span>
          </div>
          <div className={clsx("flex items-center gap-2 font-bold transition-[opacity,color,transform] duration-150", isDraggingLeft ? "opacity-100 text-emerald-200 scale-110" : "opacity-40 text-zinc-400")}>
            <span className="text-xs">{isRecoveryRoute ? 'Corrigir rota' : stopCompleted ? 'Desfazer Baixa' : 'Dar Baixa'}</span>
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div
          ref={swipeSurfaceRef}
          data-dfl-op-surface="true"
          onClick={(event) => {
            if (!isCardBackground(event)) return;
            event.stopPropagation();
            openOrderDetails(delivery.id);
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          style={{ touchAction: 'pan-y' }}
          className={clsx("relative z-10 flex w-full flex-col bg-zinc-900", !isSwiping && "transition-transform duration-200")}
        >
          <span data-dfl-origin-rail={mixedOrigins ? 'mixed' : visualOrigin} aria-hidden="true" className={clsx("pointer-events-none absolute inset-y-0 left-0 z-20 w-[3px]", channelStyle.rail)}/>
          {isExpanded
            ? <button type="button" data-no-card-swipe="true" aria-expanded="true" aria-label="Minimizar esta parada" onClick={event=>{event.stopPropagation();toggleDeliveryExpansion(delivery.id,false);}} className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:right-2 focus-visible:top-2 focus-visible:z-30 focus-visible:rounded-lg focus-visible:border focus-visible:border-sky-400 focus-visible:bg-zinc-950 focus-visible:px-2 focus-visible:py-1 focus-visible:text-[11px] focus-visible:font-bold focus-visible:text-sky-200">Minimizar</button>
            : <button type="button" data-no-card-swipe="true" aria-expanded="false" aria-label="Expandir detalhes da parada" onClick={event=>{event.stopPropagation();toggleDeliveryExpansion(delivery.id,true);}} className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:right-2 focus-visible:top-2 focus-visible:z-30 focus-visible:rounded-lg focus-visible:border focus-visible:border-sky-400 focus-visible:bg-zinc-950 focus-visible:px-2 focus-visible:py-1 focus-visible:text-[11px] focus-visible:font-bold focus-visible:text-sky-200">Expandir</button>}
          <div className={clsx("flex flex-col", isExpanded ? "p-3 sm:p-3.5" : "px-2.5 py-2")}>
            <div className="flex items-start gap-2">
              <div className="relative mt-0.5 flex w-10 shrink-0 self-stretch flex-col items-center">
                {mixedOrigins ? <span aria-label="Parada com origens distintas" className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-zinc-800 text-[11px] font-black text-zinc-200">MISTO</span> : <DeliveryOriginBadge channel={visualOrigin} square/>}
                {position !== undefined && (
                  <span className="absolute -left-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950 px-1 text-[11px] font-black text-zinc-200 shadow-lg">
                    {position}
                  </span>
                )}
                {orderLocked && !stopCompleted && <span role="img" aria-label="Parada fixada nesta posição" title="Parada fixada nesta posição" className="absolute -bottom-1 -left-1.5 grid h-5 w-5 place-items-center rounded-full border border-amber-400/50 bg-zinc-950 text-amber-300 shadow-lg"><Pin size={11} aria-hidden="true"/></span>}

              </div>

              <div className="flex min-w-0 flex-1 flex-col">
                {orderLocked && <span className="mb-1 inline-flex w-fit items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] font-bold text-amber-200" aria-label="Parada fixada na ordem"><Pin size={12} aria-hidden="true"/> Posição fixada</span>}
                <div className="flex justify-between items-start">
                  <div className="flex min-w-0 max-w-[60%] flex-col items-start gap-0.5">
                    <button type="button" data-card-open="true" onClick={event=>{event.stopPropagation();openOrderDetails(delivery.id);}} aria-label="Abrir ficha do pedido" className="relative max-w-full line-clamp-2 break-words text-left font-heading text-[15px] font-semibold leading-snug text-zinc-50 [overflow-wrap:anywhere] after:absolute after:inset-x-0 after:-top-3 after:-bottom-1 after:content-[''] focus-visible:outline focus-visible:outline-sky-400">
                      {stopCompleted && <CheckCircle2 size={14} role="img" aria-label="Concluída" className="mr-1 inline align-[-2px] text-emerald-400"/>}
                      {isGroupedStop
                        ? groupedDeliveries.every(item => item.customer_id === delivery.customer_id)
                          ? `${deliveryCustomerDisplayName(delivery,customer?.name)} (${groupedDeliveries.length})`
                          : `${groupedDeliveries.length} ${groupedDeliveries.length===1?'pedido':'pedidos'} nesta parada`
                        : deliveryCustomerDisplayName(delivery,customer?.name)}
                    </button>
                  {/* Linha dos Identificadores com Press & Hold */}
                  {(isGroupedStop || Boolean(commercialNumber) || isSiteAwaitingConfirmation || Boolean(operationalContextLabel) || (isIfood && Boolean(delivery.ifood_id || orderConfirmationCode(delivery.confirmation_code)))) && (
                  <div className="flex max-w-full flex-wrap items-center gap-1.5">
                    {commercialNumber && <span aria-label={`Pedido ${commercialNumber}`} className="shrink-0 break-all text-[11px] font-semibold tabular-nums text-zinc-400">Pedido #{commercialNumber}</span>}
                    {isSiteAwaitingConfirmation && <span aria-label="Pedido aguardando aceite comercial no Site" className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-black uppercase text-amber-300">Aguardando aceite no Site</span>}
                    {!isGroupedStop && operationalContextLabel && <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[11px] font-black text-sky-300">{operationalContextLabel}</span>}
                    {isGroupedStop && (
                      <span className="bg-violet-500/15 border border-violet-500/30 text-violet-300 px-2 py-0.5 rounded-md text-[11px] font-black shrink-0">
                        {groupedPending === 0 ? 'Todos concluídos' : `${groupedPending} pendente${groupedPending === 1 ? '' : 's'}`}
                      </span>
                    )}
                    {!isGroupedStop && isIfood && delivery.ifood_id && (
                      <button
                        onClick={() => triggerCopyAndRedirect(delivery.ifood_id!, { offerIfoodPortal: true })}
                        onTouchStart={() => handleTouchStartLongPress(delivery.ifood_id!, true)}
                        onTouchEnd={handleTouchEndLongPress}
                        className="bg-zinc-950 border border-zinc-800 hover:border-zinc-700 active:scale-95 text-zinc-300 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold shrink-0 flex items-center gap-1 transition-all"
                      >
                        ID: {delivery.ifood_id} <Copy size={9} className="text-sky-400"/>
                      </button>
                    )}
                    {!isGroupedStop && isIfood && orderConfirmationCode(delivery.confirmation_code) && (
                      <button
                        onClick={() => triggerCopyAndRedirect(orderConfirmationCode(delivery.confirmation_code))}
                        onTouchStart={() => handleTouchStartLongPress(delivery.confirmation_code || '')}
                        onTouchEnd={handleTouchEndLongPress}
                        className="relative after:absolute after:-inset-2.5 after:content-[''] bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 active:scale-95 text-amber-400 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold shrink-0 flex items-center gap-1 transition-all"
                      >
                        Cód: {orderConfirmationCode(delivery.confirmation_code)} <Copy size={9} />
                      </button>
                    )}
                  </div>
                  )}
                  </div>
                  <div className="min-w-0 max-w-[43%] shrink-0 flex flex-col items-end">
                    <span className={isGroupedStop ? 'block text-right text-[11px] font-medium text-zinc-500' : 'sr-only'}>{isGroupedStop ? 'Valor dos pedidos' : 'Valor do pedido'}</span>
                    <p className="max-w-full break-words text-right text-[15px] font-semibold leading-snug tabular-nums text-zinc-100 tracking-tight">
                      {isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(isGroupedStop ? groupedTotal : deliveryEconomicValue(delivery))}`}
                    </p>
                    {(isGroupedStop ? groupedFinance.hasDifferentCustomerCharge : Math.abs(deliveryEconomicValue(delivery) - deliveryCustomerCharge(delivery)) >= 0.005) && (
                      <span className="mt-0.5 block text-right text-[11px] font-semibold text-amber-300">Cliente paga: {isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(isGroupedStop ? groupedFinance.customerTotal : deliveryCustomerCharge(delivery))}`}</span>
                    )}
                  </div>
                </div>

                {retryNote && (
                  <div data-redelivery-note className="mt-1 space-y-0.5 text-[11px] font-semibold">
                    <p className="text-amber-300"><RotateCcw size={11} className="mr-1 inline" aria-hidden="true"/>{retryNote.title}</p>
                    {retryNote.location && <p className="text-emerald-300"><MapPin size={11} className="mr-1 inline" aria-hidden="true"/>Localização atualizada pelo cliente</p>}
                    {retryNote.reference && <p className="break-words font-normal text-zinc-400">{retryNote.reference}</p>}
                    <p className="text-zinc-400">{retryNote.feeLabel === 'none' ? 'Sem nova taxa' : `Taxa de ${isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(retryNote.feeCents / 100)}`} ${retryNote.feeLabel === 'due' ? 'a receber' : 'recebida'}`}</p>
                  </div>
                )}

                {!retryNote && lastAttempt && (
                  <p className="mt-1 max-w-full break-words text-[11px] font-semibold text-amber-300" title="Tentativa não equivale a entrega concluída">
                    <AlertTriangle size={11} className="mr-1 inline" />Tentativa: {deliveryAttemptLabel(lastAttempt.reason)}
                  </p>
                )}


                {isGroupedStop && isExpanded && (
                  <div className="mt-2 rounded-xl border border-violet-500/20 bg-violet-500/[.04] p-2">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-violet-200">Pedidos desta parada</span>
                      {commonConfirmationCode && (
                        <button type="button" data-no-card-swipe="true" onClick={(event) => { event.stopPropagation(); void triggerCopyAndRedirect(commonConfirmationCode); }} className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1 font-mono text-[11px] font-black text-amber-300">
                          Cód. {commonConfirmationCode} <Copy size={8} className="inline" />
                        </button>
                      )}
                    </div>
                    <div className="mb-2"><StopFinanceLine deliveries={groupedDeliveries} privacy={isPrivacyMode}/></div>
                    <div className="space-y-1.5">
                      {groupedDeliveries.map((item, index) => {
                        const itemCustomer = getCustomerById(item.customer_id);
                        const charge = deliveryCustomerCharge(item);
                        const itemCode = orderConfirmationCode(item.confirmation_code);
                        const itemPayment = deriveDeliveryPaymentState(item);
                        const paymentLabel = itemPayment === 'platform_managed' ? platformPaymentLabel(item) : itemPayment === 'paid' ? 'Pago' : itemPayment === 'pending' ? deliveryPaymentStateLabel(item) : item.payment_method === 'dinheiro' ? (item.change_for ? `Cobrar dinheiro · troco p/ ${isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(item.change_for)}`}` : 'Cobrar dinheiro') : item.payment_method === 'pix' ? 'Cobrar Pix' : item.payment_method?.includes('cartao') ? 'Cobrar cartão' : 'Cobrar · forma a confirmar';
                        return (
                          <div key={item.id} data-card-order-row="true" onClick={event=>{if(!isCardBackground(event))return;event.stopPropagation();openOrderDetails(item.id);}} className="flex flex-wrap items-start gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/55 p-3">
                            <span className={clsx("flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-black", item.completed ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-300")}>{item.completed ? '✓' : index + 1}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                              <p className="min-w-0 break-words text-xs font-black text-zinc-100">
                                {deliveryCustomerDisplayName(item,itemCustomer?.name)}
                              </p>
                                <span className="shrink-0 text-xs font-black tabular-nums text-zinc-100">{isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(charge)}`}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-black text-zinc-200">#{deliveryCommercialNumber(item) || '—'}</span>
                                {item.ifood_id && <span className="truncate font-mono text-[11px] text-zinc-500">ID {item.ifood_id}</span>}
                                {itemCode && <span className="font-mono text-[11px] text-amber-400">Cód {itemCode}</span>}
                              </div>
                              <p className="mt-1 text-[11px] font-bold text-zinc-300">
                                {paymentLabel}
                                {item.drinks?.trim() ? ` · ${item.drinks.trim()}` : ''}
                              </p>
                              {(item.site_pix_informed_at||item.site_pix_key_copied_at)&&itemPayment==='pending'&&<p className="mt-1 text-[11px] font-bold text-amber-200">{item.site_pix_informed_at?'Cliente avisou que pagou':'Chave Pix copiada'} · conferir</p>}
                              <div className="mt-2 flex items-center gap-2">
                              <Link href={`/entregas/details?id=${encodeURIComponent(item.id)}${operationalDateQuery}`} onClick={event=>event.stopPropagation()} className="mr-auto inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-sky-500/25 px-2 text-[11px] font-bold text-sky-200">Ver pedido</Link>
                            <button type="button" data-no-card-swipe="true" disabled={copyBusy} aria-label={`Copiar pedido individual de ${itemCustomer?.name || item.customer_name || 'cliente'}`} title="Copiar somente este pedido" onClick={(event)=>{event.stopPropagation();void copyIndividualOrder(item,itemCustomer?.name || item.customer_name);}} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-emerald-500/25 bg-emerald-500/[.07] text-emerald-300 disabled:opacity-35"><Copy size={13}/></button>
                            <Link href={withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(item.id)}${operationalDateQuery}`)} onClick={(event) => {event.stopPropagation();event.preventDefault();router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(item.id)}${operationalDateQuery}`,true));}} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400" title="Editar este pedido">
                              <Pencil size={11} />
                            </Link>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <Link href={`/entregas/nova?sameStop=${encodeURIComponent(delivery.id)}${operationalDateQuery}`} onClick={(event) => event.stopPropagation()} className="mt-2 flex h-9 w-full items-center justify-center rounded-lg border border-dashed border-violet-500/30 bg-violet-500/[.04] text-[11px] font-black text-violet-300">
                      + Adicionar pedido nesta parada
                    </Link>
                  </div>
                )}

                <div className="flex w-full items-start gap-1.5 text-[11px] leading-snug text-zinc-400">
                  <MapPin size={12} className="mt-0.5 shrink-0 text-zinc-500" />
                  <span className="min-w-0 break-words">
                    <span className="line-clamp-2">{shortAddress}</span>
                    {/* O que leva até a porta nunca é cortado junto com a rua. */}
                    {addressWithComplement(shortAddress, delivery.address_string) !== shortAddress && <span data-address-complement className="block font-bold text-zinc-200">{addressWithComplement(shortAddress, delivery.address_string).slice(shortAddress.length + 2)}</span>}
                    {addressDetailsLine(delivery) && <span data-address-details className="block break-words font-bold text-zinc-200">{addressDetailsLine(delivery)}</span>}
                  </span>
                  {isUrgent && <span className="ml-1 rounded bg-red-500/20 text-red-400 text-[11px] px-1 font-bold uppercase">Urgente</span>}
                </div>

                {cardIssue && (
                  <div role="alert" aria-label="Pendência da parada" className="mt-2 flex min-w-0 items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/[.07] px-2.5 py-2.5">
                    <AlertTriangle size={15} className="shrink-0 text-red-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black text-red-200">{cardIssue.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">{cardIssue.detail}</p>
                    </div>
                    <Link
                      data-no-card-swipe="true"
                      href={withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(cardIssue.deliveryId)}${operationalDateQuery}`)}
                      onClick={(event) => { event.stopPropagation();event.preventDefault();impact(ImpactStyle.Light);router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(cardIssue.deliveryId)}${operationalDateQuery}`,true)); }}
                      aria-label={`Corrigir ${cardIssue.label.toLowerCase()} do pedido`}
                      className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 text-[11px] font-black text-red-100 active:scale-[.98]"
                    >
                      <Pencil size={12} /> Corrigir
                    </Link>
                  </div>
                )}

                {!delivery.completed && !cardIssue && addressQuality.needsReview && (
                  <button
                    type="button"
                    data-no-card-swipe="true"
                    onClick={(event) => {
                      event.stopPropagation();
                      router.push(
                        withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`,true),
                      );
                    }}
                    className="mt-1 flex w-fit max-w-full items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/[0.08] px-2 py-1 text-left text-[11px] font-black text-amber-300 active:scale-[0.98]"
                    title={addressQuality.description}
                  >
                    <AlertTriangle size={10} className="shrink-0" />
                    <span className="truncate">
                      {addressQuality.label || 'Revisar endereço'}
                    </span>
                  </button>
                )}

                {/* VISUALIZAÇÃO COMPACTA — operação em duas linhas, sem iframe/mapa */}
                {!isExpanded && (
                  <div className="mt-1 flex flex-col gap-1 border-t border-zinc-800/50 pt-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {isGroupedStop ? (
                        <StopFinanceLine deliveries={groupedDeliveries} privacy={isPrivacyMode}/>
                      ) : paymentState === 'platform_managed' ? (
                        <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-bold text-sky-300"><ShoppingBag size={11} className="shrink-0"/>{platformPaymentLabel(delivery)} · não cobrar</span>
                      ) : paymentState === 'paid' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300"><CheckCircle2 size={11}/> Pago · não cobrar</span>
                      ) : delivery.payment_method === 'pix' && paymentState === 'pending' ? (
                        <span className={clsx('min-w-0 text-[11px] font-bold leading-snug', isSitePixAwaitingAdvance(delivery) ? 'text-amber-300' : 'text-emerald-300')}><QrCode size={11} className="mr-1 inline shrink-0"/>{paymentStateLabel}{delivery.site_pix_informed_at ? ' · cliente avisou' : delivery.site_pix_key_copied_at ? ' · chave copiada' : deliveryCustomerCharge(delivery) > 0 && !delivery.completed && !delivery.deferred_payment ? ` · Cobrar ${isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(deliveryCustomerCharge(delivery))}`}` : ''}{delivery.completed ? '' : delivery.site_pix_informed_at ? ' · conferência pendente' : delivery.site_pix_key_copied_at ? ' · cobrar se não confirmado' : ''}</span>
                      ) : (
                        <span className={clsx('inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-bold', payment.className.split(' ')[0])}><PaymentIcon size={11} className="shrink-0"/>{paymentState === 'pending' ? 'Pagamento pendente' : payment.label === 'Dinheiro' ? 'Cobrar dinheiro' : delivery.payment_method === 'pix' ? 'Cobrar Pix' : 'Cobrar cartão'}{paymentState !== 'pending' && !(cashChange > 0) && !delivery.completed && !delivery.deferred_payment && deliveryCustomerCharge(delivery) > 0 ? ` · ${isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(deliveryCustomerCharge(delivery))}`}` : ''}</span>
                      )}
                      {!!groupedFinance.redeliveryFeeTotal && <span className="shrink-0 text-[11px] font-bold text-amber-200">Taxa de nova entrega {isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(groupedFinance.redeliveryFeeTotal)}`}</span>}
                      {!isGroupedStop && cashChange > 0 && !isPrivacyMode && <span className="shrink-0 text-[11px] font-semibold tabular-nums text-zinc-300">Troco R$ {amountBR(cashChange)} · recebe R$ {amountBR(cashTendered)}</span>}
                      {!isGroupedStop && delivery.drinks && <span className="truncate text-[11px] text-sky-300"><CupSoda size={11} className="mr-1 inline"/>{delivery.drinks}</span>}
                      {isNeighbor && <span className="shrink-0 text-[11px] font-bold text-sky-400">Próxima {neighborPosition || 1}/{neighborTotal || 2}</span>}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-stretch gap-1.5" aria-label="Ações rápidas da parada">
                      {canManageStop && Boolean(routeStartedAt(route)) ? (
                        <button
                            type="button"
                            data-no-card-swipe="true"
                            onClick={event=>{event.stopPropagation();void handleTriggerAction('complete');}}
                            disabled={completionBusy}
                            aria-busy={completionBusy}
                            aria-label="Dar baixa nesta parada"
                            title="Dar baixa nesta parada"
                            className={clsx(
                              'flex h-10 items-center justify-center whitespace-nowrap rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-[11px] font-black text-emerald-300 active:bg-emerald-500/15 disabled:opacity-60',
                              completionIconOnly ? 'min-w-[40px] flex-1 flex-col gap-0.5 px-0 h-12' : 'min-w-[40px] flex-1 gap-1 px-1.5',
                            )}
                          >
                            {completionBusy ? <LoaderCircle size={16} className="shrink-0 animate-spin" /> : <CheckCircle2 size={16} className="shrink-0" />}
                            {completionIconOnly ? <span className="text-[11px] font-black">Baixa</span> : <span>Dar baixa</span>}
                          </button>
                      ) : (
                        <button
                          type="button"
                          data-no-card-swipe="true"
                          onClick={event => { event.stopPropagation(); void copyStop(); }}
                          disabled={copyBusy}
                          aria-busy={copyBusy}
                          aria-label={copyBusy ? 'Copiando mensagem' : isGroupedStop ? 'Copiar mensagem da parada' : 'Copiar mensagem do pedido'}
                          title={isGroupedStop ? "Copiar todos os pedidos da parada" : "Copiar mensagem do pedido"}
                          className="flex h-12 min-w-[40px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-emerald-300 disabled:opacity-40 active:bg-emerald-500/15"
                        >
                          {copyBusy ? <LoaderCircle size={15} className="shrink-0 animate-spin" /> : <Copy size={15} className="shrink-0" />}
                          <span className="text-[11px] font-bold">{copyBusy ? 'Copiando...' : 'Copiar'}</span>
                        </button>
                      )}
                      {canManageStop && Boolean(routeStartedAt(route)) && (
                        <button
                          type="button"
                          data-no-card-swipe="true"
                          onClick={event => { event.stopPropagation(); void copyStop(); }}
                          disabled={copyBusy}
                          aria-busy={copyBusy}
                          aria-label={copyBusy ? 'Copiando mensagem' : isGroupedStop ? 'Copiar mensagem da parada' : 'Copiar mensagem do pedido'}
                          title={isGroupedStop ? 'Copiar todos os pedidos desta parada' : 'Copiar mensagem deste pedido'}
                          className="flex h-12 min-w-[40px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-emerald-300 disabled:opacity-40 active:bg-emerald-500/15"
                        >
                          {copyBusy ? <LoaderCircle size={15} className="animate-spin" /> : <Copy size={15} />}<span className="text-[11px] font-bold">{copyBusy ? 'Copiando' : 'Copiar'}</span>
                        </button>
                      )}
                      {!isGroupedStop&&navigationLinks?.maps&&<a href={navigationLinks.maps} target="_blank" rel="noopener noreferrer" data-no-card-swipe="true" aria-label="Abrir destino no mapa" onClick={event=>event.stopPropagation()} className="flex h-12 min-w-[40px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-sky-300"><Navigation size={15}/><span className="text-[11px] font-bold">Mapa</span></a>}
                      {normalizedWhatsappPhone && <a href={`https://wa.me/${normalizedWhatsappPhone}?text=${encodeURIComponent('Olá! Sou o entregador da Da Família Lanches e já cheguei com seu pedido. Estou no portão.')}`} target="_blank" rel="noreferrer" aria-label="Chamar cliente no WhatsApp" onClick={event=>event.stopPropagation()} className="flex h-12 min-w-[40px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-emerald-300"><MessageCircle size={15}/><span className="text-[11px] font-bold">Mensagem</span></a>}
                      <Link
                         href={withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`)}
                         data-no-card-swipe="true"
                         onClick={(event) => { event.stopPropagation();event.preventDefault();impact(ImpactStyle.Light);router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`,true)); }}
                         aria-label="Editar pedido sem expandir o card"
                         title="Editar pedido"
                         className="flex h-12 min-w-[40px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-zinc-300 active:bg-zinc-800"
                       ><Pencil size={15} /><span className="text-[11px] font-bold">Editar</span></Link>

                    </div>
                  </div>
                )}
              {reorderBusy && <span role="status" aria-live="polite" className="mt-1 block text-[11px] font-semibold text-sky-300">Posição atualizada localmente · confirmando no servidor…</span>}
              </div>
            </div>
          </div>

                           {/* R124-R5-COMPACT: cosmetic-only; JSX hierarchy and handlers preserved */}
{/* VISUALIZAÇÃO EXPANDIDA */}
          {isExpanded && (
            <div data-dfl-r78-expand="true" className="animate-in slide-in-from-top-2 fade-in duration-200">
              <div className="flex flex-col gap-2 px-3 pb-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2" aria-label="Resumo da parada"><span className="sr-only">Detalhes da parada</span><span className={`rounded-lg px-2 py-1 text-[11px] font-black ${stopCompleted ? 'bg-emerald-500/10 text-emerald-300' : 'bg-sky-500/10 text-sky-300'}`}>{stopCompleted ? 'Concluída' : isGroupedStop ? `${groupedPending} ${groupedPending===1?'pedido pendente':'pedidos pendentes'}` : 'Pendente'}</span>{!delivery.completed && groupedCodeDeliveries.length > 0 && <span className="rounded-lg bg-amber-500/10 px-2 py-1 font-bold text-amber-300">{groupedCodeDeliveries.length} código{groupedCodeDeliveries.length===1?'':'s'} para conferir</span>}</div>
                {(stopCompleted || route.status === 'fechada') && (
                  <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.04] px-3 py-2 text-[11px] font-semibold text-emerald-300">
                    {stopCompleted ? 'Parada concluída · reordenação indisponível' : 'Rota fechada · ordem preservada'}
                  </div>
                )}
                {nextStepLabel && (<section data-dfl-r79-next-step="true" className="rounded-xl bg-sky-500/[.06] px-3 py-2" aria-label="Próxima ação operacional">
                  <div className="flex items-start gap-2.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-300"><CheckSquare size={16}/></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black text-sky-300">Próximo passo</p>
                      <p className="mt-0.5 text-[12px] font-black leading-snug text-zinc-100">{nextStepLabel}</p>
                      {isGroupedStop && <p className="mt-1 text-[11px] text-zinc-400">{groupedPending} pendente{groupedPending === 1 ? '' : 's'} · {groupedDeliveries.length} {groupedDeliveries.length===1?'pedido':'pedidos'} no mesmo endereço</p>}
                    </div>
                  </div>
                </section>)}
              {agreementLine(delivery) && <p data-dfl-agreement className="px-1 text-xs text-sky-200"><b className="text-sky-300">Pedido pelo cliente: </b>{agreementLine(delivery)}</p>}
              {delivery.observation && (
                <div className="rounded-xl bg-amber-500/5 border border-amber-500/15 px-3 py-2">
                  <p className="text-xs text-zinc-300">
                    <span className="font-bold text-amber-500">OBS: </span>
                    {delivery.observation}
                  </p>
                </div>
              )}
                <div className="flex items-center gap-2 pl-1 flex-wrap">
                  {hasCoordinatesOrLink ? (
                    <span className="flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-400 border border-emerald-500/30">
                      <Navigation size={10} /> {locationEvidence(delivery.address_string, destinationLink).title}
                    </span>
                  ) : !hasStreetNumber ? (
                    <span className="flex items-center gap-1 rounded bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-400 border border-amber-500/30">
                      Sem número residencial
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5" role="group" aria-label="Pagamento e finalização">
                  {paymentState === 'platform_managed' ? (
                    <div data-platform-payment className="flex items-center gap-2 rounded-xl bg-sky-500/[.07] px-3 py-2.5 text-sky-200">
                      <ShoppingBag size={16} className="shrink-0" />
                      <span className="min-w-0 leading-tight"><span className="block text-[13px] font-black">{platformPaymentLabel(delivery)}</span><span className="block text-[11px] font-semibold text-sky-300/80">Não cobrar do cliente</span></span>
                    </div>
                  ) : paymentState === 'paid' ? (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-500/[.07] px-3 py-2.5 text-emerald-300">
                      <CheckCircle2 size={16} className="shrink-0" />
                      <span className="text-[13px] font-black">Pago</span>
                    </div>
                  ) : (
                    <div className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${payment.className}`}>
                      <span className="flex min-w-0 items-center gap-2 text-[13px] font-black">
                        <PaymentIcon size={16} className="shrink-0" />
                        <span className="min-w-0 leading-tight">
                          {payment.label === 'Dinheiro' && delivery.change_for
                            ? isPrivacyMode ? 'Troco R$ •••' : `Troco R$ ${amountBR(Math.max(0,delivery.change_for-deliveryCustomerCharge(delivery)))} · recebe R$ ${amountBR(delivery.change_for)}`
                            : paymentStateLabel}
                        </span>
                      </span>
                      {!(payment.label === 'Dinheiro' && delivery.change_for) && deliveryCustomerCharge(delivery) > 0 && <span className="shrink-0 text-[15px] font-black tabular-nums">{isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(deliveryCustomerCharge(delivery))}`}</span>}
                    </div>
                  )}
                  {delivery.drinks && (
                    <span className="flex w-fit items-center gap-1 rounded-full bg-zinc-800/70 px-2.5 py-1 text-xs font-bold text-zinc-300">
                      <CupSoda size={14} className="text-sky-400"/> {delivery.drinks}
                    </span>
                  )}
                </div>
                <PixReceiptCheck delivery={delivery} privacy={isPrivacyMode}/>
                <CardRedeliveryDecision delivery={delivery}/>
                {delivery.completed && delivery.payment_method!=='pix' && hasDirectPaymentPending(delivery) && deliveryCustomerCharge(delivery) > 0 && (
                  <button
                    type="button"
                    data-no-card-swipe="true"
                    onClick={(event) => { event.stopPropagation(); void confirmReceivedPayment(); }}
                    disabled={paymentReceiptBusy}
                    aria-busy={paymentReceiptBusy}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[.09] px-3 text-xs font-bold text-amber-200 disabled:opacity-50"
                  >
                    {paymentReceiptBusy ? <LoaderCircle size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                    {paymentReceiptBusy ? 'Registrando recebimento…' : 'Confirmar pagamento recebido'}
                  </button>
                )}

                  {navigationLinks && <div className="mb-1.5 grid min-w-0 grid-cols-2 gap-1.5" aria-label="Navegação sem abrir o mapa">
                    <a href={navigationLinks.maps} target="_blank" rel="noopener noreferrer" aria-label="Navegar com Maps" className="flex min-h-9 items-center justify-center rounded-lg bg-sky-500/[.08] px-2 text-[11px] font-bold text-sky-200"><Navigation size={13} className="mr-1"/> Maps</a>
                    <a href={navigationLinks.waze} target="_blank" rel="noopener noreferrer" aria-label="Navegar com Waze" className="flex min-h-9 items-center justify-center rounded-lg bg-violet-500/[.08] px-2 text-[11px] font-bold text-violet-200"><Navigation size={13} className="mr-1"/> Waze</a>
                  </div>}
                <div className="flex gap-1.5" aria-label="Ferramentas da parada">
                  <button type="button" data-no-card-swipe="true" onClick={(event)=>{event.stopPropagation();impact(ImpactStyle.Light);router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`,true));}} aria-label="Abrir ficha individual do pedido" className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-bold active:scale-95 bg-sky-500/[.07] text-sky-200"><ReceiptText size={18}/><span>Pedido</span></button>
                  {normalizedWhatsappPhone && (
                    <a
                      href={`https://wa.me/${normalizedWhatsappPhone}?text=${encodeURIComponent('Olá! Sou o entregador da Da Família Lanches e já cheguei com seu pedido. Estou no portão.')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-bold active:scale-95 bg-emerald-500/[.08] text-emerald-300"
                      title="Chamar cliente no WhatsApp"
                      aria-label="Chamar cliente no WhatsApp"
                    >
                      <MessageCircle size={18} /><span>Contato</span>
                    </a>
                  )}
                  <Link
                    href={withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`)}
                    onClick={(event) => {event.stopPropagation();event.preventDefault();impact(ImpactStyle.Light);router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(delivery.id)}${operationalDateQuery}`,true));}}
                    aria-label="Editar entrega"
                    className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-bold active:scale-95 bg-zinc-900/70 text-zinc-300"
                  >
                    <Pencil size={18} /><span>Editar</span>
                  </Link>
                  <button
                    type="button"
                    data-no-card-swipe="true"
                    onClick={(event) => { event.stopPropagation(); void copyStop(); }}
                    disabled={copyBusy}
                    aria-busy={copyBusy}
                    aria-label={copyBusy ? "Copiando mensagem da entrega" : "Copiar mensagem da entrega"}
                    className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-bold active:scale-95 bg-zinc-900/70 text-zinc-300"
                  >
                    {copyBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Copy size={16} strokeWidth={2.5} />}
                  <span>Copiar</span></button>
                </div>
                <details className="group rounded-xl bg-zinc-900/40 px-3 py-1.5" data-dfl-more-tools="true">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-[11px] font-black text-zinc-300"><MoreHorizontal size={16} className="text-zinc-400"/><span className="flex-1">Mais ferramentas</span><ChevronDown size={15} className="transition-transform group-open:rotate-180"/></summary>
                  <div className="mt-2 space-y-2 pb-1">
                  {canManageStop && <details className="rounded-xl border border-zinc-800/70 bg-zinc-950/25 px-3 py-1.5">
                    <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-2 text-[11px] font-black text-sky-300"><span>Ferramentas · ajustar ordem {position ? `· parada ${position}` : ''}</span><ChevronDown size={15}/></summary>
                    <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Organizar parada expandida">
                      {canManageStop && <button type="button" data-no-card-swipe="true" aria-pressed={orderLocked} aria-busy={reorderBusy} aria-label={orderLocked ? 'Desfixar parada' : 'Fixar parada nesta posição'} onClick={(event)=>void toggleStopLock(event)} disabled={reorderBusy} className={`min-h-9 rounded-lg border px-2.5 py-1 text-[11px] font-black ${orderLocked ? 'border-amber-500/35 bg-amber-500/10 text-amber-300' : 'border-zinc-700 bg-zinc-900 text-zinc-300'}`}>{orderLocked ? 'Desfixar' : 'Fixar'}</button>}
                    <span className="mr-auto text-[11px] font-semibold text-zinc-400">{orderLocked ? 'Parada fixada · destrave para mover' : canReorder ? `Parada ${position} de ${pendingCount}` : 'Sequência de parada'}</span>
                    {canReorder && <div title="Mover parada expandida" role="group" aria-label="Subir ou descer parada" className="flex items-center overflow-hidden rounded-xl border border-sky-500/25 bg-sky-500/[.05]">
                      <button type="button" data-no-card-swipe="true" aria-label="Mover uma posição para cima" title="Subir parada expandida" disabled={reorderBusy || (position || 1) <= 1} onClick={(event)=>{event.stopPropagation();void moveStop(Math.max(0,(position||1)-2));}} className="grid h-10 w-10 place-items-center text-sky-200 disabled:opacity-35"><ArrowUp size={15}/></button>
                      <span className="h-4 w-px bg-sky-500/20"/>
                      <button type="button" data-no-card-swipe="true" aria-label="Mover uma posição para baixo" title="Descer parada expandida" disabled={reorderBusy || (position || 1) >= pendingCount} onClick={(event)=>{event.stopPropagation();void moveStop(position||1);}} className="grid h-10 w-10 place-items-center text-sky-200 disabled:opacity-35"><ArrowDown size={15}/></button>
                    </div>}
                    {canReorder && <button type="button" data-no-card-swipe="true" onClick={(event)=>{event.stopPropagation();setMoveSheetOpen(true);}} className="min-h-10 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200">Mover para…</button>}
                    {canReorder && <button type="button" data-no-card-swipe="true" disabled={reorderBusy || (position || 1) <= 1} onClick={(event)=>{event.stopPropagation();void moveStop(0);}} className="min-h-10 rounded-xl border border-emerald-500/25 bg-emerald-500/[.07] px-3 text-[11px] font-black text-emerald-300 disabled:opacity-35">Ir primeiro</button>}
                    {canReorder && <button type="button" data-no-card-swipe="true" disabled={reorderBusy || (position || 1) >= pendingCount} onClick={(event)=>{event.stopPropagation();void moveStop(pendingCount-1);}} className="min-h-10 rounded-xl border border-amber-500/25 bg-amber-500/[.06] px-3 text-[11px] font-black text-amber-300 disabled:opacity-35">Deixar por último</button>}
                  </div></details>}
              <details className="rounded-xl border border-zinc-800/70 bg-zinc-950/25 px-3 py-1.5">
                <summary className="cursor-pointer text-[11px] font-semibold text-zinc-300">Histórico e localização</summary>
                <div className="mt-3 space-y-2">
      <SiteOrderSnapshot delivery={delivery} privacy={isPrivacyMode} />
              <details className="mx-3 mb-2 rounded-xl border border-sky-500/15 bg-sky-500/[.035] p-2.5 text-[11px] text-zinc-300">
                <summary className="cursor-pointer font-semibold text-sky-300">Mais sobre a localização</summary>
                <div className="mt-2"><LocationEvidencePreview address={delivery.address_string} mapsLink={destinationLink} compact /></div>
              </details>
                </div>
              </details>
              {!isGroupedStop && <div className="mb-1"><RecurrenceDetails delivery={delivery}/></div>}
                  <button
                    type="button"
                    data-no-card-swipe="true"
                    onClick={(event) => {
                      event.stopPropagation();
                      setMapOpen((value) => !value);
                    }}
                    className="flex h-9 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/45 px-3 text-[11px] font-black text-zinc-400 active:bg-zinc-800"
                  >
                    <MapIcon size={13} className="text-sky-400" />
                    {mapOpen ? 'Ocultar mapa' : 'Mapa da parada'}
                  </button>

                  {mapOpen && (
                    <div className="mt-2">
                      <MiniMap
                        address={delivery.address_string}
                        mapsLink={destinationLink}
                      />

                    </div>
                  )}
                {canManageStop && !routeStartedAt(route) && !stopCompleted && (
                  <p className="px-1 text-[11px] text-zinc-500">Não conseguiu entregar? O registro de tentativa aparece depois da saída da rota.</p>
                )}
                {canManageStop && Boolean(routeStartedAt(route)) && (
                  <>
                  <button type="button" data-no-card-swipe="true" onClick={(event) => {
                    event.stopPropagation();
                    setAttemptTargetId(pendingGroupedDeliveries[0]?.id || delivery.id);
                    setAttemptReason('customer_absent');
                    setAttemptMoveLast(false);
                    setAttemptReturnToStore(false);
                    setAttemptNote('');
                    setAttemptOpen(true);
                  }} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[.07] px-3 text-[11px] font-black text-amber-200 active:bg-amber-500/15">
                    <AlertTriangle size={14} /> Registrar tentativa (sem dar baixa)
                  </button>
                  {Boolean(delivery.delivery_attempts?.length) && (
                    <p className="px-1 text-[11px] leading-relaxed text-amber-200/80" role="status">
                      {delivery.delivery_attempts?.length} tentativa{delivery.delivery_attempts?.length === 1 ? '' : 's'} registrada{delivery.delivery_attempts?.length === 1 ? '' : 's'} · a entrega continua pendente e nenhuma cobrança extra foi criada.
                    </p>
                  )}
                  </>
                )}
              {canDismissFromOperation && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void handleDismissFromOperation();
          }}
          className="w-full rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition active:scale-[0.99]"
        >
          Remover da operação
        </button>
      )}
                  {!delivery.completed && !isRecoveryRoute && (
                    <button type="button" data-no-card-swipe="true" onClick={(event) => { event.stopPropagation(); impact(ImpactStyle.Light); setDeleteOpen(true); }} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/[.06] px-3 text-xs font-bold text-red-300 active:scale-95" aria-label="Excluir entrega" title="Excluir entrega">
                      <Trash2 size={16} /> Excluir entrega
                    </button>
                  )}
                  </div>
                </details>
                {isGroupedStop && <CompletionReceiptNote deliveries={groupedDeliveries} />}
                {!isGroupedStop && <div className="empty:hidden"><ReceiveLaterChoice delivery={delivery} value={receiveChoice} onChange={setReceiveChoice} disabled={completionBusy}
                  onAdjustLimit={() => router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(delivery.customer_id)}&condicoes=1`, true))} /></div>}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTriggerAction('complete')}
                    disabled={isRecoveryRoute || completionBusy || routeNotStarted}
                    title={routeNotStarted ? 'Inicie a rota para dar baixa nesta parada' : undefined}
                    aria-busy={completionBusy}
                    className={clsx(
                      "flex-1 flex h-11 items-center justify-center gap-2 rounded-xl text-[13px] font-black transition-all active:scale-95 shadow-lg disabled:active:scale-100",
                      routeNotStarted
                        ? "cursor-not-allowed whitespace-nowrap border border-zinc-800 bg-zinc-900 text-zinc-500 shadow-none"
                        : isRecoveryRoute
                        ? "cursor-not-allowed border border-amber-500/20 bg-amber-500/[.06] text-amber-300 shadow-none"
                        : delivery.completed
                          ? "bg-zinc-800 text-zinc-400 border border-zinc-700 shadow-none"
                          : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shadow-emerald-500/5"
                    )}
                  >
                    {completionBusy ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    {completionBusy ? 'Confirmando no servidor…' : routeNotStarted
                      ? 'Inicie a rota'
                      : isRecoveryRoute
                      ? 'Corrigir rota primeiro'
                      : delivery.completed
                        ? 'Desfazer Baixa'
                        : isGroupedStop
                          ? `Dar baixa no próximo (${groupedPending})`
                          : 'Dar Baixa'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {attemptSheet}

      {deleteOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[330] flex items-end justify-center overflow-hidden bg-black/80 px-3 pt-3 backdrop-blur-sm sm:items-center" onClick={() => { if (!deleteBusy) setDeleteOpen(false); }} role="presentation">
          <section className="max-h-[calc(100dvh-20px)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-[28px] border border-red-500/20 bg-zinc-950 p-5 pb-[max(34px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px]" onClick={(event) => event.stopPropagation()}>
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400"><Trash2 size={19} /></div>
            <p className="mt-4 text-[11px] font-black text-red-400">Excluir entrega</p>
            <h3 className="mt-1 font-heading text-lg font-black text-zinc-100">Remover {customer?.name || delivery.customer_name || 'esta entrega'}?</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">A entrega será removida da operação. O cadastro do cliente não será apagado. Entregas concluídas continuam protegidas e exigem desfazer a baixa primeiro.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" disabled={deleteBusy} onClick={() => setDeleteOpen(false)} className="h-12 rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-bold text-zinc-400 disabled:opacity-50">Cancelar</button>
              <button type="button" disabled={deleteBusy} onClick={() => void confirmDeleteDelivery()} className="h-12 rounded-xl bg-red-500 text-sm font-black text-white disabled:opacity-50">{deleteBusy ? 'Excluindo...' : 'Excluir'}</button>
            </div>
          </section>
        </div>
      , document.body)}

      {moveSheetOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[330] flex items-end justify-center overflow-hidden bg-black/80 px-3 pt-[max(16px,env(safe-area-inset-top))] sm:items-center" role="presentation" onClick={() => setMoveSheetOpen(false)}>
          <div ref={moveSheetRef} role="dialog" aria-modal="true" aria-label="Mover ou fixar parada" className="w-full max-w-lg max-h-[calc(100dvh-20px)] overflow-y-auto overscroll-contain rounded-t-[24px] border border-zinc-700 bg-[#171717] p-4 pb-[max(34px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[24px]" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-black text-zinc-100">Mover / Fixar parada</p><p className="text-[11px] text-zinc-400">{position || 1}ª posição · {groupedDeliveries.length} {groupedDeliveries.length===1?'pedido':'pedidos'}</p></div><button type="button" className="rounded-xl border border-zinc-700 p-2 text-zinc-300" onClick={() => setMoveSheetOpen(false)}><X size={18}/></button></div>
            <button type="button" className="mb-3 w-full rounded-xl border border-amber-500/25 bg-amber-500/[.06] p-3 text-left text-xs font-bold text-amber-200" disabled={reorderBusy} onClick={(event) => {void toggleStopLock(event);}}>{orderLocked ? 'Destravar esta posição' : 'Fixar esta posição'}</button>
            <div className="grid grid-cols-3 gap-2">
              {([['Primeira',0],['Subir',Math.max(0,(position || 1)-2)],['Descer',position || 1]] as const).map(([label,target]) => <button key={label} type="button" disabled={!canReorder || reorderBusy || orderLocked} onClick={() => {void moveStop(target).then(() => setMoveSheetOpen(false));}} className="min-h-12 rounded-xl border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-bold text-zinc-100 disabled:opacity-30">{label}</button>)}
            </div>
            <p className="mt-3 text-[11px] text-zinc-500">Paradas fixadas permanecem na posição. Destrave para movê-las.</p>
          </div>
        </div>
      , document.body)}
      {/* Código iFood — captura operacional compacta */}
      {isIfoodModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[330] flex items-end justify-center overflow-hidden bg-black/70 px-3 pt-6 backdrop-blur-sm animate-in fade-in duration-150 sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !completionBusy) {
              closeConfirmationModal();
            }
          }}
        >
          <div
            className="mx-auto max-h-[calc(100dvh-20px)] w-full max-w-[340px] overflow-y-auto overscroll-contain rounded-t-[20px] border border-zinc-800 bg-zinc-950 p-3.5 pb-[max(34px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[20px]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <DeliveryOriginBadge channel="ifood" />

              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black text-zinc-100">
                  {groupedCodeMode ? 'Códigos desta parada' : 'Código de confirmação'}
                </h3>
                <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                  {groupedCodeMode
                    ? `${pendingGroupedDeliveries.length} ${pendingGroupedDeliveries.length===1?'entrega':'entregas'} · 1 parada física`
                    : `${customer?.name || delivery.customer_name || 'Cliente iFood'}${delivery.order_id ? ` · #${delivery.order_id}` : ''}`}
                </p>
              </div>

              <button
                type="button"
                disabled={completionBusy}
                onClick={closeConfirmationModal}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-zinc-900 text-zinc-500 disabled:opacity-35"
                aria-label="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 max-h-[52vh] space-y-2 overflow-y-auto pr-0.5">
              {groupedCodeDeliveries.map((item, index) => {
                const itemCustomer = getCustomerById(item.customer_id);
                const itemName = itemCustomer?.name || item.customer_name || 'Cliente iFood';
                const value = groupedCodeMode ? (groupedCodeDrafts[item.id] || '') : inputCode;
                return (
                  <label key={item.id} className="block rounded-xl border border-zinc-800 bg-zinc-900/45 p-2.5">
                    <span className="mb-2 flex min-w-0 items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-black text-zinc-200">{index + 1}. {itemName}</span>
                      {item.order_id && <span className="shrink-0 text-[11px] font-bold text-zinc-600">#{item.order_id}</span>}
                    </span>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-500">Código individual (opcional)</span>
                      <button type="button" disabled={completionBusy} className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${skippedCodeIds.includes(item.id) ? 'border-amber-500/35 text-amber-200' : 'border-zinc-700 text-zinc-300'}`} onClick={() => {
                        setSkippedCodeIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]);
                        setGroupedCodeDrafts((current) => ({...current, [item.id]: ''}));
                        if (!groupedCodeMode) setInputCode('');
                      }}>{skippedCodeIds.includes(item.id) ? 'Pulado ✓' : 'Pular este'}</button>
                    </div>
                    <CodeBoxes
                      autoFocus={index === 0}
                      onFocus={() => setActiveCodeId(item.id)}
                      disabled={completionBusy || skippedCodeIds.includes(item.id)}
                      aria-label={`Código de confirmação de ${itemName}`}
                      value={value}
                      onChange={(event) => {
                        const nextCode = event.target.value.replace(/\D/g, '').slice(0, 4);
                        setSkippedCodeIds((current) => current.filter((id) => id !== item.id));
                        if (groupedCodeMode) {
                          setGroupedCodeDrafts((current) => ({ ...current, [item.id]: nextCode }));
                        } else {
                          setInputCode(nextCode);
                          setGroupedCodeDrafts({ [item.id]: nextCode });
                        }
                      }}
                      onKeyDown={(event) => {
                        const drafts = groupedCodeMode ? groupedCodeDrafts : { [item.id]: inputCode };
                        const allValid = groupedCodeDeliveries.every((codeItem) => skippedCodeIds.includes(codeItem.id) || (drafts[codeItem.id] || '').length === 4);
                        if (event.key === 'Enter' && allValid) void executeCompletion(drafts);
                      }}
                    />
                  </label>
                );
              })}
              <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-600">
                Digitar o código não confirma a entrega no iFood. Cada código fica salvo na entrega e no cliente correspondente.
                A confirmação externa do iFood continua separada.
              </p>
            </div>

            {(() => {
              const target = groupedCodeDeliveries.find(item => item.id === activeCodeId && !skippedCodeIds.includes(item.id))
                || groupedCodeDeliveries.find(item => !skippedCodeIds.includes(item.id));
              if (!target) return null;
              const current = groupedCodeMode ? (groupedCodeDrafts[target.id] || '') : inputCode;
              return <CodeKeypad value={current} disabled={completionBusy} onChange={next => {
                if (groupedCodeMode) setGroupedCodeDrafts(drafts => ({ ...drafts, [target.id]: next }));
                else { setInputCode(next); setGroupedCodeDrafts({ [target.id]: next }); }
              }}/>;
            })()}

            <button
              type="button"
              disabled={groupedCodeDeliveries.some((item) => !skippedCodeIds.includes(item.id) && (groupedCodeMode ? groupedCodeDrafts[item.id] : inputCode).length !== 4) || completionBusy}
              onClick={async () => {
                const drafts = groupedCodeMode
                  ? groupedCodeDrafts
                  : { [groupedCodeDeliveries[0]?.id || delivery.id]: inputCode };
                if (groupedCodeDeliveries.some((item) => !skippedCodeIds.includes(item.id) && (drafts[item.id] || '').length !== 4)) return;
                await executeCompletion(drafts);
              }}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-35"
            >
              {completionBusy ? <LoaderCircle size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
              {completionBusy
                ? 'Finalizando...'
                : groupedCodeMode
                  ? `Salvar e finalizar ${pendingGroupedDeliveries.length} ${pendingGroupedDeliveries.length===1?'entrega':'entregas'}`
                  : 'Salvar e finalizar'}
            </button>

            <button
              type="button"
              disabled={completionBusy}
              onClick={async () => {
                impact(ImpactStyle.Light);
                await executeCompletion();
              }}
              className="mt-1 flex h-9 w-full items-center justify-center text-[11px] font-bold text-zinc-500 disabled:opacity-35"
            >
              {groupedCodeMode
                ? `Finalizar ${pendingGroupedDeliveries.length} ${pendingGroupedDeliveries.length===1?'entrega':'entregas'} sem código`
                : 'Finalizar sem código'}
            </button>
          </div>
        </div>
      , document.body)}
    </>
  );
}

// Isolated subscription: compact stops must not all recalculate customer history
// when unrelated deliveries change in Zustand.
function RecurrenceDetails({ delivery }: { delivery: Delivery }) {
  const recurrenceDeliveries = useAppStore((state) => state.deliveries);
  const recurrence = useMemo(() => customerRecurrence(recurrenceDeliveries, delivery.customer_id, delivery),
    [recurrenceDeliveries, delivery.customer_id, delivery.id, delivery.completed]);
  const isTest = delivery.developer_test === true || delivery.owner_order_context === 'owner_provisional';
  if (isTest || (!recurrence.tier && !recurrence.milestoneLabel)) return null;
  return <div className="flex flex-wrap items-center gap-1.5 text-[11px]" aria-label="Histórico do cliente">
    {recurrence.tier && <span className="rounded-lg bg-amber-500/10 px-2 py-1 font-bold text-amber-300"><Crown size={12} className="mr-1 inline"/>{recurrence.tier === 'super' ? 'Supercliente' : 'Frequente'} · {recurrence.completedOrders} {recurrence.completedOrders===1?'concluído':'concluídos'}</span>}
    {recurrence.milestoneLabel && <button type="button" onClick={() => toast.info('Marco de cliente direto', { description: recurrence.milestoneLabel || undefined })} className="rounded-lg bg-violet-500/10 px-2 py-1 font-bold text-violet-300">{recurrence.milestoneLabel}</button>}
  </div>;
}
