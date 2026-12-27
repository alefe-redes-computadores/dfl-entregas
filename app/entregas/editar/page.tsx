// app/entregas/editar/page.tsx
'use client';
import { regionSuffixPattern } from '@/lib/operation-region';
import { CLIPBOARD_MANUAL_HINT, readClipboard } from '@/lib/native/clipboard';
import { MoneyKeypadSheet } from '@/components/ui/MoneyKeypadSheet';
import { SwitchTrack } from '@/components/ui/SwitchTrack';
import { joinObservation, splitAddressReference } from '@/lib/operation/address-reference';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { addressNoteDefault } from '@/lib/customer-relationship-notes';
import { DeliveryOriginChoices, DeliveryOriginChoice, DeliveryModalitySelector, ReceiptAuthorityChoice, type ReceiptChoice } from '@/components/deliveries/DeliveryOriginBadge';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { useDeliveryFormDraft } from '@/hooks/useDeliveryFormDraft';
import { DeliveryFeeField } from '@/components/deliveries/form/DeliveryFeeField';
import { feeFromInput, feeInputFrom } from '@/lib/operation/delivery-fee';
import { restoreContact,type SelectionReceipt,validateDeliveryFormFields,type DeliveryPlaceSelection } from '@/lib/operation/delivery-form-draft';
import { DeliveryFormDraftPanel } from '@/components/deliveries/DeliveryFormDraftPanel';
import { requestOperationalLeave, operationalBackTarget } from '@/lib/native/navigation';
import { contactE164,contactChanged,contactDigits } from '@/lib/integration/contactCorrectionPolicy';
import { botRecoveryStages } from '@/lib/integration/botRecoveryPolicy';
import { kickSiteContactCorrection } from '@/lib/integration/client/r76KitchenKick';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { formatBrazilPhone, explicitBrazilPhone } from '@/lib/phone';
import { manualOrderNoticeEligible } from '@/lib/integration/manualMessagingPolicy';
import { revisionForManualContact } from '@/lib/integration/manualContactRevision';

import {
  useState, useEffect, useMemo, useRef, Suspense, useDeferredValue } from 'react'; import { useRouter, useSearchParams } from 'next/navigation'; import {    ChevronLeft, Store,
  Smartphone, Trash2, Banknote, QrCode, CreditCard, ChevronDown,
  AlertTriangle, Navigation, CheckCircle2, Link2, Info,
  Sparkles, ClipboardPaste, Bike, ShoppingBag, Plus, UsersRound,
  Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import {captureEditDraft,editDraftStillCurrent,canRebaseSiteContact,type EditDraftRevision} from '@/lib/operation/edit-draft-revision';
import { DeliveryFormPremiumGuide } from '@/components/deliveries/DeliveryFormPremiumGuide';
import { kickBotRecovery, recoveryReviewExplanation, reviewBotRecovery } from '@/lib/integration/client/manualMessagingKick';
import { firstRequiredDeliveryIssue, focusDeliveryIssue, type DeliveryFormIssue, type DeliveryFormField } from '@/lib/operation/delivery-form-feedback';
import { useAppStore } from '@/store/useAppStore';
import { CustomerAutocomplete,IdentifiedCustomer,type CustomerDestinationChoice } from '@/components/deliveries/CustomerAutocomplete';
import { normalizeCustomerName, sameCustomerIdentityAddress } from '@/lib/customer-identity';
import { CustomerDestinationSheet } from '@/components/customers/CustomerDestinationSheet';
import { customerPhones, customerAddresses, customerContactPayload } from '@/lib/customer-contact-book';
import { settlementSourceId } from '@/lib/motoboy-settlement-authority';
import { assertClassificationPatch, canCorrectClassification, classificationPatch } from '@/lib/operation/classification-correction';
import { DeliveryDestination } from '@/components/deliveries/form/DeliveryDestination';
import { DeliveryExtras } from '@/components/deliveries/form/DeliveryExtras';
import { platformName } from '@/components/deliveries/form/platform';
import { useOriginMemory, carryOver } from '@/components/deliveries/form/useOriginMemory';
import { DeliveryTotalBar } from '@/components/deliveries/form/DeliveryTotalBar';
import { ChangeForField, ManualItemsField, PaymentChoice, PlatformReceiptNotice, PrepaidSwitch, SplitPaymentFields, PlatformPaidNotice, PlatformPaidSwitch } from '@/components/deliveries/form/DeliveryPayment';
import { ImportPreview, PlatformImport } from '@/components/deliveries/form/PlatformImport';
import { DeliveryValueFields } from '@/components/deliveries/form/DeliveryValueFields';
import { OrderIdentification } from '@/components/deliveries/form/OrderIdentification';
import type { CustomerPhone, CustomerAddress } from '@/types';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { AddressScopeChoice } from '@/components/deliveries/AddressScopeChoice';
import { addressKey, applyAddressCorrection, needsAddressScope, type AddressScope } from '@/lib/operation/address-correction';
import { AddressParts } from '@/components/deliveries/AddressParts';
import { RoutePickerSheet } from '@/components/deliveries/RoutePickerSheet';
import { routeChoice } from '@/lib/operation/routeChoice';
import { DestinationCard } from '@/components/deliveries/DestinationCard';
import { LocationEvidencePreview } from '@/components/deliveries/LocationEvidencePreview';
import { extractCoordinatesFromUrl } from '@/lib/maps';
import { normalizeAddressText } from '@/lib/maps';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { useRouteInsertions } from '@/hooks/useRouteInsertions';
import { useResolvedPin } from '@/hooks/useResolvedPin';
import { parseMarketplaceText } from '@/lib/operation/marketplace-text-parser';
import { normalizeBeverageList,reconcileBeverageCatalogLinks,type BeverageCatalogLink } from '@/lib/operation/beverage-normalization';
import { OrderBeverageField } from '@/components/deliveries/OrderBeverageField';
import { isKeetaCommercialId } from '@/lib/keeta-order';
import { getFulfillmentMode } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { dateKey, deliveryDate, routeDate, routeStartedAt } from '@/lib/operational-time';
import { canMoveReceiptToPlatform, isPlatformManagedPayment, paymentStateForInput, platformPaymentRecord, sitePixCommerciallyCompatible, siteCashPixConversionEligible, requestEditedPixNotice, isPrepaidPlatformOrigin, platformPrepaidEvidence, platformEncoding, platformPaid } from '@/lib/delivery-finance';
import { reviewDeliveryPaymentSplit, toPaymentCents, type DeliveryPaymentPart } from '@/lib/delivery-payment-split';
import { deliveryStopKey } from '@/lib/route-stops';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { Delivery, OrderOrigin, Customer, FulfillmentMode } from '@/types';
import { defaultMarketplaceFulfillment } from '@/lib/operation/marketplace-modes';

function DeliveryDetailsForm(){
  const owner=useAppStore(s=>s.user?.uid);const params=useSearchParams();
  if(!owner)return null;
  return <AccountDeliveryDetailsForm key={JSON.stringify([owner,params.get('id')])}/>;
}
function AccountDeliveryDetailsForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deliveryId = searchParams.get('id');
  const returnDate = searchParams.get('date') || '';
  const detailsReturn = operationalBackTarget('/entregas/editar',searchParams.toString()) || (deliveryId
    ? `/entregas/details?id=${deliveryId}${returnDate ? `&date=${encodeURIComponent(returnDate)}` : ''}`
    : '/entregas');
  const deliveriesReturn = returnDate
    ? `/entregas?date=${encodeURIComponent(returnDate)}`
    : '/entregas';

  const routes = useAppStore((state) => state.routes);
  const deliveries = useAppStore((state) => state.deliveries);
  const customers = useAppStore((state) => state.customers);
  const marketplaceModes = useAppStore((state) => state.storeSettings.marketplaceDeliveryModes);
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const moveRouteStop = useAppStore((state) => state.moveRouteStop);
  const deleteDelivery = useAppStore((state) => state.deleteDelivery);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const findOrCreateCustomer = useAppStore((state) => state.findOrCreateCustomer);
  const updateCustomer = useAppStore((state) => state.updateCustomer);

  // Parser Mágico de Texto para Edição
  const [magicText, setMagicText] = useState('');
  const deferredMarketplaceText = useDeferredValue(magicText);

  // Bloco 1: Origem e Rota
  const [origin, setOrigin] = useState<OrderOrigin>('ifood');
  const [manualCommercialChannel,setManualCommercialChannel]=useState<'whatsapp'|null>(null);
  const marketplacePreview = useMemo(() => parseMarketplaceText(origin, deferredMarketplaceText), [origin, deferredMarketplaceText]);
    const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>('delivery');
const [routeId, setRouteId] = useState('');
  const externalCourier=fulfillmentMode==='external_delivery';
  const [recordedReceiver,setRecordedReceiver]=useState<ReceiptChoice>('');
  const [receiptPick,setReceiptPick]=useState<ReceiptChoice>('');
  const [receiptMistake,setReceiptMistake]=useState(false);
  const [settlementNotice,setSettlementNotice]=useState(false);
  const [settlementAcknowledged,setSettlementAcknowledged]=useState(false);
  // Quem recebe quando a entrega não é da plataforma: null = loja; true = pago na plataforma; false = plataforma recebe, sem comprovação.
  const [platformPrepaid,setPlatformPrepaid]=useState<boolean|null>(null);
  const [informedMethod,setInformedMethod]=useState<Delivery['payment_method']>(null);
  // Trocar quem entrega não troca quem recebe: o que está registrado no pedido vale como ponto de partida.
  const receiptChoice:ReceiptChoice=receiptPick||(platformPrepaid!==null?'platform':recordedReceiver||(origin==='ifood'?'':'platform'));
  const platformManaged=externalCourier?receiptChoice!=='store':isPrepaidPlatformOrigin(origin)&&platformPrepaid!==null;
  const storeReceipt=externalCourier&&receiptChoice==='store';
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [ifoodId, setIfoodId] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');

  // Bloco 2: Cliente e Contato
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [siteContactConsent,setSiteContactConsent]=useState(false);
  const [recoverNoticeKey,setRecoverNoticeKey]=useState('');
  const [reviewedStages,setReviewedStages]=useState<{key:string;items:Array<{eventType:string;label:string}>}|null>(null);
  const [recoveryReviewBusy,setRecoveryReviewBusy]=useState(false);
  const siteContactBaseline=useRef<{phone:string;revision:string}|null>(null);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(false);
  const [r74ConsentKey,setR74ConsentKey] = useState('');
  const currentR74ConsentKey = `${deliveryId||''}|${origin}|${orderId.trim()}|${explicitBrazilPhone(phone)}|${customerName.trim().toLocaleLowerCase('pt-BR')}`;
  const r74ConsentConfirmed = r74ConsentKey.length>0 && r74ConsentKey === currentR74ConsentKey;
  const [pendingContactCustomer,setPendingContactCustomer]=useState<Customer|null>(null);
  const [pendingPlaceDestination,setPendingPlaceDestination]=useState<CustomerDestinationChoice>();
  const [selectedPlace,setSelectedPlace]=useState<DeliveryPlaceSelection|null>(null);
  const [temporaryCustomerId,setTemporaryCustomerId]=useState<string|null>(null);
  const [selectionReceipt,setSelectionReceipt]=useState<SelectionReceipt|null>(null);
  const [selectedCustomerId,setSelectedCustomerId]=useState('');
  const [addressScope,setAddressScope]=useState<AddressScope>('order');

  // Bloco 3: Endereço e Satélite
  const [streetAddress, setStreetAddress] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const locationPin=useResolvedPin(streetAddress,mapsLink);
  const [selectedAddressNeighborhood, setSelectedAddressNeighborhood] = useState('');

  // Bloco 4: Financeiro e Carga
  const [value, setValue] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Delivery['payment_method']>('dinheiro');
  const [isPaid, setIsPaid] = useState(false);
  const [pixExplicit,setPixExplicit]=useState(false);
  const [pixConversionNotify,setPixConversionNotify]=useState(false);
  const [changeFor, setChangeFor] = useState('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  /** A entrega da plataforma não usa parcelas; a divisão digitada fica guardada para a volta. */
  const splitActive = splitEnabled && !externalCourier && !platformManaged;
  const [splitCash, setSplitCash] = useState('');
  const [splitOther, setSplitOther] = useState('');
  const [splitOtherMethod, setSplitOtherMethod] = useState<'pix'|'cartao'|'cartao_credito'|'cartao_debito'>('cartao');
  const splitMoney = (raw: string) => Number(raw.replace(/\./g,'').replace(',','.'));
  const splitParts = (): DeliveryPaymentPart[] => [
    {method:'dinheiro',amountCents:toPaymentCents(splitMoney(splitCash)) ?? -1},
    {method:splitOtherMethod,amountCents:toPaymentCents(splitMoney(splitOther)) ?? -1},
  ];
  const togglePlatform = () => { setPlatformPrepaid(true); setChangeFor(''); setSplitEnabled(false); };
  const undoPlatform = () => { setPlatformPrepaid(null); setInformedMethod(null); if(externalCourier)setReceiptPick('store'); setIsPaid(false); };
  const splitReview = () => reviewDeliveryPaymentSplit(splitMoney(value),splitParts());
  const swapOrigin = useOriginMemory<{orderId:string;ifoodId:string;confirmationCode:string;platformPrepaid:boolean|null;informedMethod:Delivery['payment_method'];fulfillmentMode:FulfillmentMode;routeId:string}>();
  const leaveOrigin = (next: OrderOrigin) => swapOrigin(origin, next, {orderId,ifoodId,confirmationCode,platformPrepaid,informedMethod,fulfillmentMode,routeId});
  const returnToOrigin = (kept: ReturnType<typeof leaveOrigin>) => {
    if (!kept) { setOrderId(orderId); return; }
    setOrderId(carryOver(orderId,kept.orderId));setIfoodId(kept.ifoodId);setConfirmationCode(kept.confirmationCode);setPlatformPrepaid(kept.platformPrepaid);setInformedMethod(kept.informedMethod);setFulfillmentMode(kept.fulfillmentMode);setRouteId(kept.routeId);
  };
  const [ifoodSubsidy, setIfoodSubsidy] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [hasIfoodSubsidy, setHasIfoodSubsidy] = useState(false);
  const [excludeCustomerMetrics, setExcludeCustomerMetrics] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [excludeFromReports, setExcludeFromReports] = useState(false);
  const [drinks, setDrinks] = useState('');
  const [beverageLinks,setBeverageLinks]=useState<BeverageCatalogLink[]>([]);
  const [manualOrderItems, setManualOrderItems] = useState('');
  const [observation, setObservation] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const formDraftActions=useRef<{discard:()=>boolean;save:()=>boolean;stop:()=>void}|null>(null);
  const draftGuard=useOperationalDraftGuard(detailsReturn,isSaving,{onDiscard:()=>formDraftActions.current?.discard()??true,onSaveDraft:()=>formDraftActions.current?.save()??false});
  const [formIssue, setFormIssue] = useState<DeliveryFormIssue | null>(null);
  useEffect(() => { setFormIssue(null); }, [fulfillmentMode, origin]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [moveWholeStop, setMoveWholeStop] = useState(true);
  const [confirmMoveStopOpen,setConfirmMoveStopOpen]=useState(false);
  const moveStopApproved=useRef(false);
  const editFormRef=useRef<HTMLFormElement>(null);
  const hydratedDeliveryId = useRef<string | null>(null);
  const editOwner=useAppStore(s=>s.user?.uid);
  const editBaseline=useRef<EditDraftRevision|null>(null);
  const mutationFlight=useRef(false);
  const openedDelivery=useRef<Delivery|null>(null);
  const contactReceipt=useRef<{owner:string;id:string;phone:string;consent:boolean}|null>(null);

  const currentDelivery = useMemo(
    () => deliveries.find((delivery) => delivery.id === deliveryId),
    [deliveries, deliveryId],
  );

  const manualNoticeEligible=currentDelivery?.source_system!=='dfl_site' && manualOrderNoticeEligible({phone,origin,fulfillmentMode,allowExternalKitchen:true});
  const manualNoticeSelected=manualNoticeEligible && notifyWhatsapp && r74ConsentConfirmed;
  const cashToPix=Boolean(currentDelivery?.payment_method==='dinheiro'&&currentDelivery.is_paid!==true&&currentDelivery.payment_state!=='paid'&&paymentMethod==='pix'&&isPaid&&!splitActive);
  const siteCashPix=Boolean(currentDelivery&&cashToPix&&process.env.NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED==='true'&&siteCashPixConversionEligible(currentDelivery));
  const sitePixBlocked=Boolean(currentDelivery?.source_system==='dfl_site'&&paymentMethod==='pix'&&isPaid&&currentDelivery.is_paid!==true&&!sitePixCommerciallyCompatible(currentDelivery)&&!siteCashPix);
  const sitePhoneChanged=currentDelivery?.source_system==='dfl_site'&&Boolean(siteContactBaseline.current)&&contactChanged(siteContactBaseline.current?.phone,phone);
  const localRecoveryStages=currentDelivery&&origin===currentDelivery.origin&&fulfillmentMode===getFulfillmentMode(currentDelivery)&&
    routeId===(currentDelivery.route_id||'') ? botRecoveryStages({...currentDelivery,phone},routes.find(r=>r.id===currentDelivery.route_id),deliveries,Date.now(),true):[];
  const recoveryStages=reviewedStages?.key===currentR74ConsentKey?reviewedStages.items.filter(s=>s.eventType==='tracking.initial'||localRecoveryStages.some(x=>x.eventType===s.eventType)):[];
  async function reviewCurrentRecovery(){
    if(!deliveryId)return;
    setRecoveryReviewBusy(true);setRecoverNoticeKey('');setReviewedStages(null);
    try{const review=await reviewBotRecovery(deliveryId);if(review.state!=='reviewed'){const why=recoveryReviewExplanation(review);toast.warning(why.title,{description:why.detail});return;}const items=review.stages;
      setReviewedStages({key:currentR74ConsentKey,items});if(!items.length)toast.info('Nenhuma etapa disponível para solicitação.');}
    finally{setRecoveryReviewBusy(false);}
  }
  const recoveryKeys=recoverNoticeKey.split('\n').filter(Boolean);
  const selectedRecoveryStages=recoveryStages.filter(stage=>recoveryKeys.includes(currentR74ConsentKey+'|'+stage.eventType)).map(stage=>stage.eventType);
  const sameStopDeliveries = useMemo(() => {
    if (!currentDelivery) return [];
    const key = deliveryStopKey(currentDelivery);
    return deliveries.filter((delivery) => deliveryStopKey(delivery) === key);
  }, [currentDelivery, deliveries]);

  const deliveryOperationalDateKey = useMemo(() => {
    if (!currentDelivery) return '';
    const value = deliveryDate(currentDelivery);
    return value ? dateKey(value) : '';
  }, [currentDelivery]);

  // Correção de quem entregou um pedido concluído: a rota do mesmo dia vale mesmo já fechada.
  const correctionRoutes=Boolean(currentDelivery?.completed&&isPrepaidPlatformOrigin(currentDelivery.origin)&&getFulfillmentMode(currentDelivery)!=='delivery');
  const selectableRoutes = useMemo(
    () =>
      routes.filter((route) => {
        if (route.status !== 'aberta' && !correctionRoutes) return false;
        const value = routeDate(route);
        return Boolean(
          deliveryOperationalDateKey &&
            value &&
            dateKey(value) === deliveryOperationalDateKey,
        );
      }),
    [correctionRoutes, deliveryOperationalDateKey, routes],
  );

  const currentRoute = routes.find((route) => route.id === routeId);
  const routeInsertionLines = useRouteInsertions(selectableRoutes, streetAddress, mapsLink, deliveryId || undefined);
  useEffect(() => { if (isUrgent || excludeFromReports) setExtrasOpen(true); }, [isUrgent, excludeFromReports]);
  const originalFulfillmentMode = currentDelivery
    ? getFulfillmentMode(currentDelivery)
    : 'delivery';
  const routeChanged = Boolean(
    currentDelivery && routeId !== currentDelivery.route_id,
  );
  const fulfillmentChanged = Boolean(
    currentDelivery && fulfillmentMode !== originalFulfillmentMode,
  );
  const operationalAssignmentChanged = routeChanged || fulfillmentChanged || Boolean(currentDelivery && origin !== (currentDelivery.origin || 'ifood'));

  const formatCurrencyInput = (inputValue: string) => {
    const onlyDigits = inputValue.replace(/\D/g, '');
    if (!onlyDigits) return '';
    const numberValue = parseInt(onlyDigits, 10) / 100;
    return numberValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatPhoneInput = (val: string) => formatBrazilPhone(val);

  // PARSER MÁGICO DE ALTA PRECISÃO NA EDIÇÃO
  const handleExecuteMagicParse = async () => {
    if (!magicText.trim()) {
      toast.error('Cole o texto do pedido antes de processar.');
      return;
    }

    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);

    let foundOrderId = '';
    let foundIfoodId = '';
    let foundConfirmationCode = '';
    let foundCustomerName = '';
    let foundPhone = '';
    let foundAddress = '';
    let foundMapsLink = '';
    let foundPaid = false;
    let foundMethod: Delivery['payment_method'] | null = null;
    let foundValue = '';
    let foundChangeFor = '';
    let foundDrinks: string[] = [];
    let foundObs: string[] = [];

    const rawLines = magicText.split('\n').map(l => l.trim()).filter(Boolean);
    let idLineIndex = -1;

    // 1ª PASSADA: IDENTIFICADORES, MAPS E LINKS
    rawLines.forEach((line, idx) => {
      const lower = line.toLowerCase();

      // Maps
      const urlMatch = line.match(/https?:\/\/[^\s]+/i);
      if (urlMatch && (urlMatch[0].includes('maps') || urlMatch[0].includes('goo.gl'))) {
        foundMapsLink = urlMatch[0];
        return;
      }

      // Linha de Números/IDs
      const tokens = line.replace(/\D+/g, ' ').trim().split(' ').filter(Boolean);
      const isHeaderLine = tokens.length > 0 && !lower.includes('r.') && !lower.includes('rua') && !lower.includes('av') && !lower.includes('pago') && !lower.includes('total');

      if (isHeaderLine && tokens.some(t => t.length === 8)) {
        idLineIndex = idx;
        tokens.forEach(tok => {
          if ((tok.length === 4 || tok.length === 5) && !foundOrderId) {
            foundOrderId = tok;
          } else if (tok.length === 8 && !foundIfoodId) {
            foundIfoodId = tok;
          } else if (tok.length === 4 && foundIfoodId && !foundConfirmationCode) {
            foundConfirmationCode = tok;
          }
        });
      }
    });

    // 2ª PASSADA: ANÁLISE LINHA A LINHA
    rawLines.forEach((line, idx) => {
      const lower = line.toLowerCase();

      // Pula a linha que já foi processada como IDs ou Link
      if (idx === idLineIndex || line.startsWith('http')) return;

      // Nome do Cliente explícito
      if (lower.startsWith('cliente:') || lower.startsWith('nome:')) {
        foundCustomerName = line.replace(/^(cliente|nome):\s*/i, '').trim();
        return;
      }

      // Nome posicional (linha de texto logo após a linha de ID)
      if (!foundCustomerName && idLineIndex !== -1 && idx > idLineIndex && idx <= idLineIndex + 2) {
        const isNotAddress = !lower.includes('r.') && !lower.includes('rua') && !lower.includes('av') && !lower.includes('cep');
        const isNotMoney = !lower.includes('pago') && !lower.includes('cart') && !lower.includes('dinheiro') && !/\d+[.,]\d{2}/.test(line);
        if (isNotAddress && isNotMoney && line.length > 2) {
          foundCustomerName = line.replace(/[-•*]/g, '').trim();
          return;
        }
      }

      // Telefone
      const phoneMatch = line.match(/(?:\(?\d{2}\)?\s*)?(?:9\s*)?\d{4,5}[-\s]?\d{4}/);
      if (phoneMatch && !foundPhone && !lower.includes('cep')) {
        const digits = phoneMatch[0].replace(/\D/g, '');
        if (digits.length >= 10 && digits.length <= 11) foundPhone = digits;
      }

      // Bebidas com volumes
      const isDrink = /(coca|guaraná|guarana|fanta|sprite|suco|refrigerante|cerveja|heineken|água|agua|schweppes|del valle)/i.test(lower);
      const hasVolume = /(\d+\s*(?:l|ml|litro|litros)|lata|garrafa|600ml|2l|1\.5l|350ml)/i.test(lower);
      if (isDrink || (hasVolume && !lower.includes('r.') && !lower.includes('ap'))) {
        foundDrinks.push(line.replace(/^[-•*x\d\s]+\s*/i, '').trim());
        return;
      }

      // Financeiro e Formas de Pagamento
      if (lower.includes('pago') || lower.includes('pago no app') || lower.includes('pago online')) {
        foundPaid = true;
        foundMethod = 'pix';
      }

      if (lower.includes('cartão') || lower.includes('cartao') || lower.includes('crédito') || lower.includes('debito')) {
        foundMethod = 'cartao';
        foundPaid = false;
      }

      if (lower.includes('dinheiro') || lower.includes('troco') || lower.includes('voltar')) {
        foundMethod = 'dinheiro';
        foundPaid = false;
      }

      // Valores
      const valMatch = line.match(/(?:r\$\s*)?(\d+[.,]\d{2})/i);
      if (valMatch && !foundValue && !lower.includes('troco') && !lower.includes('voltar')) {
        foundValue = valMatch[1].replace('.', ',');
      }

      const trocoMatch = line.match(/troco\s*(?:para|p\/)?\s*(?:r\$\s*)?(\d+[.,]?\d*)/i);
      const voltarMatch = line.match(/voltar\s*(?:r\$\s*)?(\d+[.,]?\d*)/i);
      if (trocoMatch) {
        foundChangeFor = trocoMatch[1].replace('.', ',');
      } else if (voltarMatch && valMatch) {
        const vBase = parseFloat(valMatch[1].replace(',', '.'));
        const vVolta = parseFloat(voltarMatch[1].replace(',', '.'));
        if (!isNaN(vBase) && !isNaN(vVolta)) {
          foundChangeFor = (vBase + vVolta).toFixed(2).replace('.', ',');
        }
      }

      // Endereço e Observações
      if (lower.includes('r.') || lower.includes('rua') || lower.includes('av.') || lower.includes('avenida') || lower.includes('alameda') || lower.includes('travessa') || lower.includes('cep')) {
        let clean = line
          .replace(regionSuffixPattern(), '')
          .replace(/-\s*CEP\s*[\d-]+/gi, '')
          .replace(/CEP\s*[\d-]+/gi, '')
          .trim();

        // Une número e bloco/letra (ex: 41 - C vira 41C)
        clean = clean.replace(/(\b\d+)\s*-\s*([a-zA-Z]\b)/g, '$1$2');

        // Extrai dados de apartamento ou bloco para a observação
        const aptoMatch = clean.match(/(?:ap|apto|apartamento|bloco)\s*[\w\d]+/i);
        if (aptoMatch) {
          foundObs.push(aptoMatch[0].trim());
          clean = clean.replace(aptoMatch[0], '').trim();
        }

        // Extrai observações adicionais no final da linha (ex: - Casa Azul, - Rua Do Posto)
        const parts = clean.split(/\s*-\s*/);
        if (parts.length > 2) {
          const possibleObs = parts[parts.length - 1].trim();
          const lowerObs = possibleObs.toLowerCase();

          if (!lowerObs.includes('bairro') && !lowerObs.includes('vila') && !lowerObs.includes('jardim')) {
            if (lowerObs === 'casa') {
              parts.pop();
            } else {
              foundObs.push(possibleObs);
              parts.pop();
            }
            clean = parts.join(' - ');
          }
        }

        // Limpeza de 'Casa' no meio da linha
        clean = clean.replace(/\s*-\s*casa\s*-\s*/gi, ' - ').replace(/,\s*casa\s*,/gi, ', ');

        foundAddress = clean.replace(/\s*-\s*$/, '').replace(/,\s*,/g, ',').trim();
        return;
      }

      // Observações explícitas
      if (lower.includes('obs:') || lower.includes('observação:') || lower.includes('observacao:')) {
        foundObs.push(line.replace(/^(?:obs|observação|observacao):\s*/i, '').trim());
      }
    });

    const identified: string[] = [];
    if (foundOrderId) { setOrderId(foundOrderId); identified.push(`Nº #${foundOrderId}`); }
    if (foundIfoodId) { setIfoodId(foundIfoodId); identified.push(`ID ${foundIfoodId}`); }
    if (foundConfirmationCode) { setConfirmationCode(foundConfirmationCode); identified.push(`Cód. ${foundConfirmationCode}`); }
    if (foundCustomerName) { setCustomerName(foundCustomerName); identified.push('Cliente'); }
    if (foundPhone) { setPhone(formatPhoneInput(foundPhone)); identified.push('Zap'); }
    if (foundAddress) { setStreetAddress(foundAddress); identified.push('Endereço'); }
    if (foundMapsLink) { setMapsLink(foundMapsLink); identified.push('Link Maps'); }
    if (foundPaid) { setIsPaid(true); identified.push('Pago (Pix)'); }
    if (foundMethod) { setPaymentMethod(foundMethod); }
    if (foundValue) { setValue(formatCurrencyInput(foundValue.replace(/\D/g, ''))); identified.push(`Valor R$ ${foundValue}`); }
    if (foundChangeFor) { setChangeFor(formatCurrencyInput(foundChangeFor.replace(/\D/g, ''))); identified.push(`Troco p/ ${foundChangeFor}`); }
    if (foundDrinks.length > 0) { setDrinks(foundDrinks.join(', '));setBeverageLinks([]); identified.push('Bebidas'); }
    if (foundObs.length > 0) {
      setObservation(prev => prev ? `${prev}, ${foundObs.join(' - ')}` : foundObs.join(' - '));
      identified.push('Obs');
    }

    if (identified.length > 0) {
      if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
      toast.success('Campos atualizados pelo parser.', {
        description: `Detectados: ${identified.join(' • ')}`,
        duration: 4000
      });
      setMagicText('');
    } else {
      toast.error('Nenhum dado reconhecido no texto.');
    }
  };

  const handlePasteFromClipboard = async () => {
    const read = await readClipboard();
    if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
    if (read.state === 'unavailable') { toast.error('Não consegui ler a área de transferência.', { description: CLIPBOARD_MANUAL_HINT }); return; }
    const previous = magicText;
    setMagicText(read.text);
    if (previous.trim() && previous.trim() !== read.text.trim()) toast.info('Texto anterior substituído.', { action: { label: 'Desfazer', onClick: () => setMagicText(previous) } });
    else toast.info('Texto colado! Clique em "Auto-Preencher" para atualizar.');
  };

  const handleExecuteSmartParse = async () => {
    if (!magicText.trim()) {
      toast.error('Cole o texto do pedido antes de processar.');
      return;
    }
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    const parsed = parseMarketplaceText(origin, magicText);
    if (!parsed) {toast.warning('Não foi possível identificar este texto com segurança. Confira a origem e cole um pedido por vez.');return;}
    const identified: string[] = [];
    if((orderId.trim()&&parsed.orderId&&orderId.trim()!==parsed.orderId)||(origin==='ifood'&&ifoodId.trim()&&parsed.ifoodId&&ifoodId.trim()!==parsed.ifoodId)){toast.warning('O texto pertence a outro pedido. Confira os números antes de editar.');return;}
    if(parsed.identityReview){toast.warning('Mais de um cliente no texto. Os dados existentes foram preservados.');return;}
    if([[customerName,parsed.customerName],[phone,parsed.phone],[streetAddress,parsed.address],[mapsLink,parsed.mapsLink]].some(([a,b])=>a?.trim()&&b?.trim()&&a.trim().toLocaleLowerCase('pt-BR')!==b.trim().toLocaleLowerCase('pt-BR'))){toast.warning('O texto diverge de dados existentes. Revise os campos manualmente.');return;}
    if(parsed.paymentReview){toast.warning('Pagamento contraditório. Revise o estado manualmente.');}
    if (parsed.orderId) { setOrderId(parsed.orderId); identified.push(`Nº #${parsed.orderId}`); }
    if (origin === 'ifood' && parsed.ifoodId) { setIfoodId(parsed.ifoodId); identified.push(`ID ${parsed.ifoodId}`); }
    if (origin === 'ifood' && parsed.confirmationCode) { setConfirmationCode(parsed.confirmationCode); identified.push(`Cód. ${parsed.confirmationCode}`); }
    if (parsed.customerName) { setCustomerName(parsed.customerName); identified.push('Cliente'); }
    if (parsed.phone) { setPhone(formatPhoneInput(parsed.phone)); identified.push('Zap'); }
    if (parsed.address) { setStreetAddress(parsed.address); identified.push('Endereço'); }
    if (parsed.mapsLink) { setMapsLink(parsed.mapsLink); identified.push('Link Maps'); }
    if (platformPrepaidEvidence(origin,parsed)) {
      // Pagamento da loja já registrado não é reclassificado por uma releitura.
      if(platformManaged||!(isPaid||currentDelivery?.is_paid)){setPlatformPrepaid(true);setInformedMethod(parsed.paymentMethod??null);setChangeFor('');identified.push('Pago pela plataforma');}
      else toast.info('O pagamento registrado na loja foi mantido. Para mudar quem recebeu, use a opção de pagamento.');
    } else if (parsed.paymentMethod&&!parsed.paymentReview) {
      // Forma presumida não troca a que já estava registrada como paga.
      setPaymentMethod(parsed.paymentMethod);
      if(parsed.isPaid)setIsPaid(true);
      if (parsed.paymentMethod !== 'dinheiro') setChangeFor('');
      identified.push(parsed.isPaid&&parsed.paymentMethod==='pix' ? 'Pago no app' : 'Pagamento');
    }
    if(parsed.deliveryFee)setDeliveryFee(feeInputFrom(Number(parsed.deliveryFee.replace(/\./g,'').replace(',','.'))));
    if(parsed.subsidy&&!parsed.financialReview&&origin!=='loja'){setHasIfoodSubsidy(true);setIfoodSubsidy(formatCurrencyInput(parsed.subsidy.replace(/\D/g,'')));identified.push('Cupom');}
    if (!parsed.financialReview&&(parsed.customerCharge || parsed.value)) { const charge=parsed.customerCharge||parsed.value;setValue(formatCurrencyInput(charge.replace(/\D/g, ''))); identified.push(`Valor R$ ${charge}`); }
    if(parsed.financialReview)toast.warning('Valores contraditórios. A cobrança existente foi preservada para revisão.');
    if (parsed.cashChangeReview) { toast.warning('Confira o troco: valor entregue menor que a cobrança.'); }
    else if (parsed.changeFor) { setChangeFor(formatCurrencyInput(parsed.changeFor.replace(/\D/g, ''))); identified.push(`Troco para ${parsed.changeFor}`); }
    if (parsed.drinks.length) { setDrinks(normalizeBeverageList(parsed.drinks).join(', '));setBeverageLinks([]); identified.push('Bebidas'); }
    if (parsed.observations.length) {
      setObservation(current => Array.from(new Set([...current.split(' - '),...parsed.observations].map(x=>x.trim()).filter(Boolean))).join(' - '));
      identified.push('Observações');
    }
    if (!identified.length) {
      toast.error('Nenhum dado reconhecido no texto.');
      return;
    }
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
    if(parsed.financialReview||parsed.paymentReview||parsed.cashChangeReview)toast.warning('Dados preenchidos parcialmente. Confira as pendências.',{description:`Detectados: ${identified.join(' • ')}`});
    else toast.success('Campos atualizados pelo parser.', { description: `Detectados: ${identified.join(' • ')}`, duration: 4000 });
    if(!parsed.financialReview&&!parsed.paymentReview&&!parsed.cashChangeReview)setMagicText('');
  };

  const addressAudit = useMemo(() => {
    const coords = extractCoordinatesFromUrl(mapsLink);
    if (coords || (mapsLink && mapsLink.includes('http'))) {
      return {
        status: 'precise' as const,
        title: 'Localização 100% Precisa',
        desc: 'Link do Maps identificado com sucesso.'
      };
    }
    const hasNumber = /\d+/.test(streetAddress);
    if (streetAddress.trim().length > 3 && hasNumber) {
      return {
        status: 'good' as const,
        title: 'Endereço com Número',
        desc: 'Rua e número prontos para entrega.'
      };
    }
    if (streetAddress.trim().length > 0 && !hasNumber) {
      return {
        status: 'warning' as const,
        title: 'Atenção: Sem Número!',
        desc: 'Cole o link do Maps para evitar erros de rota.'
      };
    }
    return null;
  }, [streetAddress, mapsLink]);

  const handleCustomerSelect = (c: Customer,_typedQuery?:string,destination?:CustomerDestinationChoice) => {
    setPendingPlaceDestination(destination);
    if (destination||customerPhones(c).length>0 || (fulfillmentMode==='delivery'&&(origin==='loja'||customerAddresses(c).length>0))){setPendingContactCustomer(c);return;}
    applyCustomerSelection(c);
  };
  const applyCustomerSelection = (c:Customer,chosenPhone?:CustomerPhone,chosenAddress?:CustomerAddress) => {
    if(currentDelivery?.customer_id&&currentDelivery.customer_id!==c.id){toast.warning('O pedido já possui cliente vinculado. Corrija a identidade pelo fluxo dedicado.');return false;}
    if (origin === 'ifood' && (
      normalizeCustomerName(c.name) !== normalizeCustomerName(customerName) ||
      !sameCustomerIdentityAddress(chosenAddress?.address || c.address, streetAddress)
    )) {
      toast.warning('Cliente diferente do pedido iFood. Nome e endereço devem coincidir.');
      return false;
    }
    const before={name:customerName,phone:phone,address:streetAddress,mapsLink:mapsLink,neighborhood:selectedAddressNeighborhood,observation};
    setCustomerName(c.name);
    if(!currentDelivery?.customer_id)setSelectedCustomerId(c.id);
    const address=chosenAddress?.address||c.address;
    if (address&&fulfillmentMode==='delivery') setStreetAddress(address);
    if(fulfillmentMode==='delivery')setSelectedAddressNeighborhood(chosenAddress?.neighborhood||'');
    const contactPhone=chosenPhone?.number||c.phone;
    if (contactPhone) setPhone(formatPhoneInput(contactPhone));
    // EN02: só a nota do destino escolhido (ou, em cadastros sem notas estruturadas, a observação legada).
    const destinationNote=addressNoteDefault(c,fulfillmentMode==='delivery'?(chosenAddress??customerAddresses(c).find(item=>item.address===address))?.id:undefined);
    // Trocar de destino substitui a nota que o sistema pôs para o destino anterior; texto digitado é preservado.
    const autoFilledObservation=!!selectionReceipt&&selectionReceipt.applied.observation!==selectionReceipt.before.observation&&observation===selectionReceipt.applied.observation;
    const nextObservation=!observation.trim()?(destinationNote||observation):autoFilledObservation?(destinationNote||selectionReceipt!.before.observation):observation;
    if (nextObservation!==observation) setObservation(nextObservation);
    // A escolha de outro destino nunca herda coordenadas do endereco padrao.
    const contactMap=chosenAddress ? (chosenAddress.maps_link || '') : (c.maps_link || '');
    if(fulfillmentMode==='delivery')setMapsLink(contactMap);
    if(!currentDelivery?.customer_id)setSelectionReceipt({id:c.id,before,applied:{name:c.name,
      phone:contactPhone?formatPhoneInput(contactPhone):before.phone,
      address:fulfillmentMode==='delivery'&&address?address:before.address,
      mapsLink:fulfillmentMode==='delivery'?contactMap:before.mapsLink,
      neighborhood:fulfillmentMode==='delivery'?chosenAddress?.neighborhood||'':before.neighborhood,
      observation:nextObservation}});
    // Histórico do cliente não é código do pedido que está sendo editado.
    // O código persistido no pedido continua disponível no carregamento da entrega.
    setSelectedPlace(null);
    if(currentDelivery?.customer_id)toast.success('Dados de contato atualizados no formulário.');
    return true;
  };

  const handleMapsLinkChange = (link: string) => {
    if (!link) locationPin.forget();
    setMapsLink(link);
    const coords = extractCoordinatesFromUrl(link);
    if (coords) {
      toast.success('Ponto exato capturado com precisão.', {
        description: `Coordenadas: ${coords}`,
        duration: 2000
      });
    }
  };

  useEffect(() => {
    if (!deliveryId || !editOwner || hydratedDeliveryId.current === editOwner+':'+deliveryId) return;

    const delivery = deliveries.find(d => d.id === deliveryId);
    if (delivery) {
      hydratedDeliveryId.current = editOwner+':'+deliveryId;
      editBaseline.current=captureEditDraft(editOwner,delivery);
      openedDelivery.current=delivery;contactReceipt.current=null;
      setOrigin(delivery.origin || 'ifood');setManualCommercialChannel(delivery.manual_commercial_channel||null);
      setFulfillmentMode(getFulfillmentMode(delivery));
      const linkedRoute = routes.find((route) => route.id === delivery.route_id);
      setRouteId(linkedRoute ? delivery.route_id : '');
      setOrderId(delivery.order_id || '');
      setIfoodId(delivery.ifood_id || '');
      const charge = delivery.customer_charge ?? delivery.value;
      setValue(charge ? charge.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
      setIfoodSubsidy(delivery.ifood_subsidy ? delivery.ifood_subsidy.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
      setHasIfoodSubsidy(Boolean(delivery.ifood_subsidy));
      setDeliveryFee(feeInputFrom(delivery.charged_delivery_fee ?? delivery.site_order_delivery_fee));
      setExcludeCustomerMetrics(Boolean(delivery.exclude_customer_metrics));
      setStreetAddress(delivery.address_string || '');
      setMapsLink(delivery.maps_link || '');

      let method = delivery.payment_method as string;
      if (method && method.includes('cartao')) method = 'cartao';
      setReceiptPick(getFulfillmentMode(delivery)==='external_delivery'?(delivery.receipt_authority==='store'?'store':'platform'):'');
      setReceiptMistake(false);
      setRecordedReceiver(isPlatformManagedPayment(delivery)?'platform':getFulfillmentMode(delivery)!=='external_delivery'||delivery.receipt_authority==='store'?'store':'');
      setPlatformPrepaid(isPlatformManagedPayment(delivery)&&getFulfillmentMode(delivery)!=='external_delivery'||delivery.receipt_authority==='platform'?platformPaid(delivery):null);setInformedMethod(delivery.platform_informed_method??null);
      const external=getFulfillmentMode(delivery)==='external_delivery'&&delivery.receipt_authority!=='store';
      setPaymentMethod(external?null:method as Delivery['payment_method']);

      setIsPaid(external?false:delivery.is_paid);
      const savedParts = external?[]:delivery.payment_splits || [];
      const cashPart = savedParts.find(part => part.method === 'dinheiro');
      const otherPart = savedParts.find(part => part.method !== 'dinheiro');
      // A UI suporta duas parcelas com dinheiro; outras combinacoes sao preservadas
      // e protegidas contra edicao acidental.
      setSplitEnabled(savedParts.length === 2 && Boolean(cashPart && otherPart));
      if (savedParts.length === 2 && cashPart && otherPart) setPaymentMethod('dinheiro');
      setSplitCash(cashPart ? (cashPart.amountCents/100).toFixed(2).replace('.',',') : '');
      setSplitOther(otherPart ? (otherPart.amountCents/100).toFixed(2).replace('.',',') : '');
      setSplitOtherMethod(otherPart && otherPart.method !== 'dinheiro' ? otherPart.method as 'pix'|'cartao'|'cartao_credito'|'cartao_debito' : 'cartao');
      setIsUrgent(delivery.is_urgent || false);
      setExcludeFromReports(delivery.exclude_from_reports === true);
      setChangeFor(delivery.change_for ? delivery.change_for.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
      setDrinks(delivery.drinks || '');
      setBeverageLinks(delivery.source_system==='dfl_site'?[]:reconcileBeverageCatalogLinks(delivery.drinks||'',delivery.drinks_catalog_links));
      setObservation(delivery.observation || '');
      setManualOrderItems(delivery.manual_order_items || '');
      setConfirmationCode(delivery.confirmation_code || '');
      setNotifyWhatsapp(delivery.notify_whatsapp || false);

      const existingCustomer = getCustomerById(delivery.customer_id);
      setCustomerName(existingCustomer?.name || (delivery as any).customer_name || '');

      const rawP = delivery.phone||'';
      siteContactBaseline.current=delivery.source_system==='dfl_site'?{phone:rawP,revision:delivery.site_contact_revision||''}:null;
      setPhone(delivery.source_system==='dfl_site' ? rawP : formatPhoneInput(rawP));
      setSiteContactConsent(false);
      setRecoverNoticeKey('');
      const verifiedRecipient = existingCustomer?.name || (delivery as any).customer_name || '';
      setR74ConsentKey(Boolean(contactE164(rawP)) && delivery.manual_messaging_opt_in_v1 === true && delivery.notify_whatsapp===true && delivery.source_system!=='dfl_site'
        ? `${deliveryId||''}|${delivery.origin}|${String(delivery.order_id||'').trim()}|${explicitBrazilPhone(rawP)}|${verifiedRecipient.trim().toLocaleLowerCase('pt-BR')}` : '');
    } else {
      // Ao recarregar a tela os pedidos chegam depois: só desiste se continuar ausente.
      const giveUp=window.setTimeout(()=>{toast.error('Entrega não encontrada');router.replace(detailsReturn);},8000);
      return ()=>window.clearTimeout(giveUp);
    }
  }, [deliveryId, deliveries, router, getCustomerById, routes, editOwner]);

  const formSnapshot=useMemo(()=>({selectionReceipt:selectionReceipt?.id===selectedCustomerId?selectionReceipt:null,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,selectedCustomerId,streetAddress,mapsLink,locationPins:locationPin.pins,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,deliveryFee,isUrgent,excludeFromReports,excludeCustomerMetrics,drinks,beverageLinks,manualOrderItems,observation,notifyWhatsapp,moveWholeStop,platformPrepaid,informedMethod}),[platformPrepaid,informedMethod,selectionReceipt,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,selectedCustomerId,streetAddress,mapsLink,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,deliveryFee,isUrgent,excludeFromReports,excludeCustomerMetrics,drinks,beverageLinks,manualOrderItems,observation,notifyWhatsapp,moveWholeStop,locationPin.pins]);
  const localDraft=useDeliveryFormDraft({owner:editOwner,scope:JSON.stringify(['edit',deliveryId]),enabled:Boolean(editOwner&&currentDelivery),value:formSnapshot,revision:()=>editBaseline.current?.revision??null,dirty:draftGuard.dirty,suspended:isSaving||isDeleting,validate:(v):v is typeof formSnapshot=>validateDeliveryFormFields('edit',v),restore:saved=>{
      setMagicText(saved.magicText);
      setOrigin(saved.origin);
      setManualCommercialChannel(saved.manualCommercialChannel);
      setFulfillmentMode(saved.fulfillmentMode);
      setRouteId(saved.routeId);
      setOrderId(saved.orderId);
      setIfoodId(saved.ifoodId);
      setConfirmationCode(saved.confirmationCode);
      setCustomerName(saved.customerName);
      setPhone(saved.phone);
      setTemporaryCustomerId(saved.temporaryCustomerId);
      setSelectedPlace(saved.selectedPlace||null);
      setSelectionReceipt(saved.selectionReceipt||null);
      setSelectedCustomerId(saved.selectedCustomerId||'');
      setStreetAddress(saved.streetAddress);
      setMapsLink(saved.mapsLink);
      locationPin.restore((saved as {locationPins?:unknown}).locationPins);
      setSelectedAddressNeighborhood(saved.selectedAddressNeighborhood);
      setValue(saved.value);
      setPaymentMethod(saved.paymentMethod);
      setIsPaid(saved.isPaid);
      if(saved.platformPrepaid!==undefined){setPlatformPrepaid(saved.platformPrepaid);setInformedMethod(saved.informedMethod??null);}
      setChangeFor(saved.changeFor);
      setSplitEnabled(saved.splitEnabled);
      setSplitCash(saved.splitCash);
      setSplitOther(saved.splitOther);
      setSplitOtherMethod(saved.splitOtherMethod);
      setIfoodSubsidy(saved.ifoodSubsidy);
      if(saved.deliveryFee!==undefined)setDeliveryFee(saved.deliveryFee);
      setHasIfoodSubsidy(saved.hasIfoodSubsidy);
      setIsUrgent(saved.isUrgent);
      setExcludeFromReports(saved.excludeFromReports);
      // Rascunhos anteriores a este campo não o trazem: mantém o valor da ficha.
      if(typeof saved.excludeCustomerMetrics==='boolean')setExcludeCustomerMetrics(saved.excludeCustomerMetrics);
      setDrinks(saved.drinks);
      setBeverageLinks(saved.beverageLinks);
      setManualOrderItems(saved.manualOrderItems);
      setObservation(saved.observation);
      setMoveWholeStop(saved.moveWholeStop);
      // A chave de consentimento existente foi hidratada da ficha; não restaurar autorização nova.
      setNotifyWhatsapp(saved.notifyWhatsapp&&currentDelivery?.notify_whatsapp===true&&currentDelivery.manual_messaging_opt_in_v1===true);
      setSiteContactConsent(false);setPixExplicit(false);setPixConversionNotify(false);setRecoverNoticeKey('');setReviewedStages(null);moveStopApproved.current=false;
      draftGuard.markDirty();
  }});
  formDraftActions.current={discard:localDraft.discardOnLeave,save:localDraft.saveAndLeave,stop:localDraft.stop};

  const showFormIssue = (field: DeliveryFormField, message: string) => {
    setFormIssue({ field, message });
    // O toast operacional já faz a vibração de erro no Android: não duplicar.
    toast.error(message, { description: 'Campo destacado. Seus dados não foram apagados.' });
    window.requestAnimationFrame(() => focusDeliveryIssue(field));
  };

  const rebaseConfirmedContact=()=>{
    const receipt=contactReceipt.current,before=openedDelivery.current,state=useAppStore.getState();
    if(!receipt||!before||receipt.owner!==state.user?.uid||receipt.id!==deliveryId)return false;
    const next=state.deliveries.find(d=>d.id===receipt.id);
    if(!next||!canRebaseSiteContact(before,next,Boolean(contactE164(next.phone)&&contactE164(next.phone)===contactE164(receipt.phone)),receipt.consent))return false;
    editBaseline.current=captureEditDraft(receipt.owner,next);openedDelivery.current=next;
    siteContactBaseline.current={phone:next.phone||'',revision:next.site_contact_revision||''};contactReceipt.current=null;
    return true;
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(mutationFlight.current)return;
    rebaseConfirmedContact();
    const baseline=editBaseline.current;
    const assertDraftCurrent=()=>{const state=useAppStore.getState();if(!editDraftStillCurrent(baseline,state.user?.uid,state.deliveries.find(d=>d.id===deliveryId)))throw Error('Revisão do pedido mudou.');};
    try{assertDraftCurrent();}catch{toast.warning('Pedido alterado desde a abertura da ficha.',{description:'Rascunho preservado. Confira o registro atual antes de salvar.'});return;}
    // A autorização é de USO ÚNICO, mesmo se validação/salvamento falhar.
    const moveApprovedForSubmission=moveStopApproved.current;
    moveStopApproved.current=false;
    if (currentDelivery && isCancelledSiteDelivery(currentDelivery)) {
      toast.error('Pedido cancelado: edição bloqueada.');
      return;
    }
    if (!deliveryId) { toast.error('Entrega não encontrada para edição.'); return; }
    const requiredIssue = firstRequiredDeliveryIssue({ fulfillmentMode, routeId, address: streetAddress, value });
    if (requiredIssue) { showFormIssue(requiredIssue.field, requiredIssue.message); return; }
    setFormIssue(null);
    const originalPlatform=Boolean(currentDelivery&&isPlatformManagedPayment(currentDelivery));
    const platformRecord=()=>{
      // Sem mudança de modalidade nem de situação, o registro histórico fica intacto.
      if(originalPlatform&&currentDelivery&&fulfillmentMode===getFulfillmentMode(currentDelivery)&&(platformPrepaid===true)===platformPaid(currentDelivery))return {};
      const informed=informedMethod??currentDelivery?.platform_informed_method??currentDelivery?.payment_method??null;
      const encoded=externalCourier?{...platformPaymentRecord(),receipt_authority:platformPrepaid?'platform' as const:null}:platformEncoding(fulfillmentMode,platformPrepaid===true);
      return {...encoded,...(informed&&platformPrepaid?{platform_informed_method:informed}:{}),...(originalPlatform?{payment_splits:undefined,change_for:undefined}:{})};
    };
    if(externalCourier&&!receiptChoice){toast.warning('Informe quem recebe o pagamento deste pedido.');document.querySelector('[data-receipt-authority]')?.scrollIntoView({block:'center'});return;}
    const receiptCorrection=currentDelivery&&platformManaged&&!originalPlatform&&receiptMistake?{at:new Date().toISOString(),actor_uid:useAppStore.getState().user?.uid||'',previous_payment_method:currentDelivery.payment_method??null,previous_payment_state:currentDelivery.payment_state??null,previous_is_paid:currentDelivery.is_paid===true}:undefined;
    if(currentDelivery&&platformManaged&&!originalPlatform&&!canMoveReceiptToPlatform(currentDelivery,receiptCorrection)){toast.error('Há recebimento da loja registrado neste pedido.',{description:'Se foi engano, marque a correção abaixo de "Quem recebe". Confirmação bancária, pedido do Site e pagamento dividido precisam de conciliação.'});return;}
    if(!platformManaged&&!paymentMethod&&!splitActive){toast.error('Escolha a forma de pagamento sob responsabilidade DFL.');return;}
    if(!platformManaged&&sitePixBlocked){toast.error('A mudança para Pix precisa ser conciliada no Site antes da confirmação.');return;}
    if(!platformManaged&&cashToPix&&!pixExplicit){toast.warning('Confirme o crédito Pix explicitamente antes de salvar.');return;}
    if (currentDelivery?.payment_splits?.length && !splitActive) {
      toast.error(externalCourier?'Este pedido tem pagamento dividido, que a entrega da plataforma não aceita. Volte para Entregar para salvar sem perder as parcelas.':'Pagamento dividido registrado: mantenha as parcelas habilitadas para editar.'); return;
    }
    if (splitActive) {
      if (isPaid || currentDelivery?.is_paid || currentDelivery?.completed) {
        toast.error('Pagamento dividido quitado ou entrega concluida: edicao financeira bloqueada.'); return;
      }
      const review = splitReview();
      if (!review.valid) { showFormIssue('value',review.errors[0] || 'Revise as parcelas.'); return; }
    }

    const reclassify=Boolean(currentDelivery&&fulfillmentChanged&&canCorrectClassification(currentDelivery,{fulfillment_mode:fulfillmentMode,origin,route_id:fulfillmentMode==='delivery'?routeId:''}));
    const settlementRecorded=Boolean(reclassify&&currentDelivery&&[currentDelivery.route_id,fulfillmentMode==='delivery'?routeId:''].some(id=>{
      const driver=routes.find(route=>route.id===id)?.motoboy_id;
      return Boolean(driver)&&useAppStore.getState().operationalExpenses.some(expense=>expense.source_kind==='motoboy_settlement'&&expense.source_id===settlementSourceId(driver!,deliveryOperationalDateKey));
    }));
    if(settlementRecorded&&!settlementAcknowledged){setSettlementNotice(true);toast.warning('O acerto deste dia já foi registrado.',{description:'Confira o aviso antes de salvar a correção.'});return;}
    if (currentDelivery?.completed && operationalAssignmentChanged && !reclassify) {
      toast.error('Desfaça a baixa antes de alterar a logística deste pedido.', {
        description:
          'Uma entrega concluída preserva a rota e a modalidade usadas no histórico operacional.',
      });
      return;
    }

    if (fulfillmentMode === 'delivery') {
      const keepsExistingValidRoute =
        Boolean(
          currentDelivery?.route_id &&
            routeId === currentDelivery.route_id &&
            routes.some((route) => route.id === currentDelivery.route_id),
        );

      if (!keepsExistingValidRoute) {
        const selectedRoute = selectableRoutes.find((route) => route.id === routeId);
        if (!selectedRoute) {
          showFormIssue('route', 'Escolha uma rota aberta do mesmo dia deste pedido.');
          return;
        }
      }
    }

    if (origin === 'ifood') {
      if (!orderId) {
        showFormIssue('order','Pedidos do iFood exigem o Número do Pedido.');
        return;
      }
      if (confirmationCode && confirmationCode.length !== 4) {
        showFormIssue('order','Código iFood inválido: use exatamente 4 dígitos.');
        return;
      }
      if (ifoodId && ifoodId.length !== 8) {
        showFormIssue('order','ID iFood inválido: use exatamente 8 dígitos.');
        return;
      }
    }
    if (origin === 'food99' && !/^(?:\d{4}|\d{6})$/.test(orderId)) {
      showFormIssue('order', 'O pedido 99Food precisa ter quatro ou seis dígitos.');
      return;
    }
    if (origin === 'keeta' && !isKeetaCommercialId(orderId)) {
      showFormIssue('order', 'Confira o número comercial do pedido Keeta.');
      return;
    }

    // R84: confirmação premium explícita, nunca window.confirm branco do navegador.
    if(routeChanged && moveWholeStop && sameStopDeliveries.length > 1 && !moveApprovedForSubmission){
      setConfirmMoveStopOpen(true);return;
    }
    if(currentDelivery?.source_system!=='dfl_site'&&phone.trim()&&!explicitBrazilPhone(phone)&&phone!==formatPhoneInput(currentDelivery?.phone||'')){toast.error('Confira o telefone antes de salvar. O número não será alterado por inferência.');return;}
    try{localDraft.persist(true);}catch{toast.warning('Não foi possível guardar a edição neste aparelho. Os campos continuam na tela.');return;}
    mutationFlight.current=true;
    setIsSaving(true);
    try {
      const customerCharge = parseFloat(value.replace(/\./g, '').replace(',', '.'));
      const subsidy = origin !== 'loja' && hasIfoodSubsidy && ifoodSubsidy ? parseFloat(ifoodSubsidy.replace(/\./g, '').replace(',', '.')) : 0;
      const cleanValue = Math.max(0, customerCharge) + Math.max(0, subsidy);
      const cleanChangeFor = changeFor ? parseFloat(changeFor.replace(/\./g, '').replace(',', '.')) : undefined;
      const cleanStreet = fulfillmentMode === 'delivery' ? normalizeAddressText(streetAddress) : '';
      const placeSelection=fulfillmentMode==='delivery'&&origin!=='ifood'?selectedPlace:null;
      if(placeSelection&&placeSelection.addressSnapshot!==streetAddress)throw Error('Confira o destino selecionado novamente antes de salvar.');
      const customerAddress = fulfillmentMode === 'pickup' ? '' : fulfillmentMode === 'delivery' ? (placeSelection?.addressSnapshot||canonicalizeOperationalAddress(cleanStreet,selectedAddressNeighborhood).address) : streetAddress.trim();
      const rawPhone = explicitBrazilPhone(phone) || (phone.trim()&&phone===formatPhoneInput(currentDelivery?.phone||'') ? currentDelivery?.phone||'' : '');

      // HF12: salvar não espera o mapa nem grava estimativa como se fosse destino confirmado.
      const resolvedMapsLink = mapsLink.trim();

      assertDraftCurrent();
      // V23.1 — editar a logística de uma Delivery existente não pode trocar
      // sua identidade de cliente. O store já possui preferredCustomerId:
      // usamos o vínculo atual como autoridade e apenas enriquecemos esse cadastro.
      const linkedCustomerId =
        currentDelivery?.customer_id &&
        getCustomerById(currentDelivery.customer_id)
          ? currentDelivery.customer_id
          : undefined;

      const siteOwned=currentDelivery?.source_system==='dfl_site';
      if(siteOwned&&placeSelection)throw Error('O destino comercial do Site deve ser conciliado na origem.');
      if(siteOwned&&Boolean(siteContactBaseline.current)&&contactChanged(siteContactBaseline.current?.phone,phone)){
        if(!contactE164(phone)){toast.error('Informe um telefone brasileiro completo e válido.');return;}
        const correction=await kickSiteContactCorrection({deliveryId,expectedPhone:contactDigits(siteContactBaseline.current?.phone),
          previousRevision:siteContactBaseline.current?.revision||'',phone,consent:siteContactConsent});
        if(!correction.ok||!['confirmed','unchanged'].includes(correction.status||'')){
          toast.warning(correction.status==='mirror_pending'?'Contato aceito pelo Site; sincronização pendente.':'Correção de contato não confirmada.',
            {description:'Dados do formulário preservados. Confira o pedido e tente salvar novamente; nenhum aviso antigo será reenviado.'});
          return;
        }
        // O espelho altera updated_at por autoridade do Site. Não usar uma revisão
        // antiga para sobrescrever outros campos no mesmo gesto. O readback
        // explícito preserva a confirmação de contato e o restante do rascunho.
        if(!baseline||useAppStore.getState().user?.uid!==baseline.owner)return;
        contactReceipt.current={owner:baseline.owner,id:deliveryId,phone,consent:siteContactConsent};
        try{await useAppStore.getState().initData();}catch{/* A confirmação do contato permanece independente do readback local. */}
        if(useAppStore.getState().user?.uid!==baseline.owner)return;
        if(rebaseConfirmedContact())toast.info('Contato reconciliado com o Site.',{description:'Rascunho preservado. Salve as demais alterações quando estiver pronto. Nenhum aviso antigo reenviado.'});
        else toast.warning('Contato confirmado; revisão local ainda não conciliada.',{description:'O restante do rascunho foi preservado. Confira os dados atuais antes de salvar novamente.'});
        return;
      }
      // Nunca criar, fundir ou reassociar o Customer externo em edição logística.
      const linkedContactPatch=undefined;
      let customerId: string | undefined = siteOwned ? currentDelivery?.customer_id : linkedCustomerId;
      if(!siteOwned&&currentDelivery?.customer_id&&!temporaryCustomerId){
        // Existing order identity is authoritative. A changed phone/address is
        // not a reason to run customer creation or name-based reassociation.
        customerId=currentDelivery.customer_id;
        if(!linkedCustomerId)throw Error('Cadastro vinculado não carregado. Sincronize antes de corrigir o contato.');
        // A edição geral modifica o pedido. Para corrigir também o cadastro,
        // use a ação dedicada Corrigir telefone, com escolha explícita e CAS.

      } else if (!siteOwned && placeSelection) {
        customerId=placeSelection.customerId;
      } else if (!siteOwned && customerName.trim()) {
        customerId = await findOrCreateCustomer(customerName, {
          address: customerAddress || undefined,
          phone: rawPhone || undefined,
          mapsLink: fulfillmentMode === 'pickup' ? undefined : (mapsLink.trim() || resolvedMapsLink || undefined),
          confirmationCode: origin === 'ifood' ? confirmationCode : undefined,
          observation,
          origin,
          preferredCustomerId: temporaryCustomerId || linkedCustomerId || selectedCustomerId || undefined,
          temporaryCustomerId: temporaryCustomerId || undefined,
        });
      }

      if(placeSelection&&placeSelection.customerId!==customerId)throw Error('O cliente do destino diverge do pedido vinculado.');
      // Apagar na edição precisa gravar vazio; `undefined` deixaria o valor antigo no banco.
      const cleared=(next:string,previous?:string)=>next||(previous?'':undefined);
      let selectedData: Partial<Delivery> = {
        route_id: fulfillmentMode === 'delivery' ? routeId : '',
        fulfillment_mode: fulfillmentMode,
        logistics_provider: fulfillmentMode === 'delivery' ? 'dfl' : fulfillmentMode === 'external_delivery' ? (origin === 'keeta' ? 'keeta' : origin === 'food99' ? 'food99' : origin === 'ifood' ? 'ifood' : 'dfl') : 'customer',
        origin:siteOwned?(currentDelivery?.origin||origin):origin,
        ...(!siteOwned&&origin==='loja'&&manualCommercialChannel==='whatsapp'?{manual_commercial_channel:'whatsapp' as const}:!siteOwned&&currentDelivery?.manual_commercial_channel?{manual_commercial_channel:null}:{}),
        order_id: siteOwned ? currentDelivery?.order_id : origin === 'ifood' || origin === 'food99' || origin === 'keeta' ? cleared(orderId, currentDelivery?.order_id) : origin === 'loja' && currentDelivery?.origin === 'loja' ? currentDelivery?.order_id : undefined,
        ifood_id: cleared(origin === 'ifood' ? ifoodId : '', currentDelivery?.ifood_id),
        confirmation_code: cleared(origin === 'ifood' ? confirmationCode : '', currentDelivery?.confirmation_code),
        // Nunca apaga um vínculo existente só porque o nome não foi resolvido.
        customer_id: customerId || currentDelivery?.customer_id || '',
        ...(placeSelection?{selected_place:placeSelection}:{}),
        customer_name: cleared(customerName.trim(), currentDelivery?.customer_name),
        value: cleanValue,
        customer_charge: Math.max(0, customerCharge),
        ifood_subsidy: subsidy > 0 ? subsidy : undefined,
        // Só grava quando a taxa mudou; apagar volta a "não informada".
        ...(fulfillmentMode==='delivery'&&deliveryFee!==feeInputFrom(currentDelivery?.charged_delivery_fee ?? currentDelivery?.site_order_delivery_fee)?{charged_delivery_fee:feeFromInput(deliveryFee)}:{}),
        is_urgent: fulfillmentMode==='delivery'&&isUrgent,
        exclude_from_reports: excludeFromReports,
        // Só grava quando a marcação mudou, para não reescrever registros antigos.
        ...(excludeCustomerMetrics!==Boolean(currentDelivery?.exclude_customer_metrics)?{exclude_customer_metrics:excludeCustomerMetrics}:{}),
        // Editing a legacy external order must not rewrite its historical payment evidence.
        ...(receiptCorrection?{receipt_correction:receiptCorrection}:{}),
        ...(storeReceipt?{receipt_authority:'store' as const}:!platformManaged&&currentDelivery?.receipt_authority?{receipt_authority:null}:{}),
        ...(!platformManaged&&currentDelivery?.platform_informed_method?{platform_informed_method:null}:{}),
        ...(platformManaged?platformRecord():{
          is_paid:isPaid,
          ...(!externalCourier&&currentDelivery&&currentDelivery.is_paid!==true&&paymentMethod==='pix'&&isPaid&&!splitActive&&(currentDelivery.payment_method==='pix'||cashToPix)?{pix_confirmation_notify_requested:requestEditedPixNotice({explicit:pixExplicit,siteOwned,manualConsent:manualNoticeSelected,cashConversion:cashToPix,conversionNotice:pixConversionNotify})}:{}),
          payment_method:splitActive?'dinheiro' as const:paymentMethod,
          payment_state:splitActive?'collect_on_delivery' as const:paymentStateForInput(paymentMethod,isPaid,externalCourier),
          ...(splitActive?{payment_splits:splitParts()}:{payment_splits:undefined}),
          change_for:externalCourier||splitActive?undefined:paymentMethod==='dinheiro'&&!isPaid?cleanChangeFor:undefined,
        }),
        address_string: customerAddress,
        maps_link: fulfillmentMode === 'pickup' ? '' : (mapsLink.trim() || resolvedMapsLink),
        ...(siteOwned?{}:{phone:rawPhone||''}),
         notify_whatsapp: currentDelivery?.source_system==='dfl_site' ? currentDelivery.notify_whatsapp===true :
           manualNoticeSelected,
         // Um unico consentimento POR pedido, Loja inclusive. Nunca herdar do Site.
         manual_messaging_opt_in_v1: currentDelivery?.source_system==='dfl_site'
           ? currentDelivery.manual_messaging_opt_in_v1===true
           : manualNoticeSelected,
         manual_order_items: origin === 'loja' ? cleared(manualOrderItems.trim().slice(0,180), currentDelivery?.manual_order_items) : currentDelivery?.manual_order_items,
         observation,
        drinks: drinks.trim(),
        ...(siteOwned?{}:{drinks_catalog_links:reconcileBeverageCatalogLinks(drinks,beverageLinks)}),
        ...(drinks.trim() !== (currentDelivery?.drinks || '').trim()
          ? {
              drinks_manual_override: true,
              drinks_manual_override_at: new Date().toISOString(),
            }
          : {}),
      } as any;

      // Correção de modalidade em pedido concluído: o dinheiro já registrado não é reescrito.
      if(reclassify&&currentDelivery){
        selectedData=classificationPatch(currentDelivery,selectedData,useAppStore.getState().user?.uid||'',new Date().toISOString(),settlementRecorded);
        try{assertClassificationPatch(currentDelivery,selectedData);}catch(refused){toast.error((refused as Error).message);return;}
      }
      if(!siteOwned&&currentDelivery){
        selectedData.manual_contact_revision=selectedRecoveryStages.length?'bot-v1-'+crypto.randomUUID():revisionForManualContact(currentDelivery,{...currentDelivery,...selectedData},crypto.randomUUID());
      }
      // Troca de opt-in nao pode criar entrega nova nem repetir mensagens antigas.
      const previousOptIn = currentDelivery?.notify_whatsapp===true && currentDelivery?.manual_messaging_opt_in_v1===true;
      const newlyAuthorized = (!previousOptIn || selectedData.manual_contact_revision!==currentDelivery?.manual_contact_revision) && selectedData.notify_whatsapp===true && selectedData.manual_messaging_opt_in_v1===true &&
        currentDelivery?.source_system!=='dfl_site' && currentDelivery?.completed!==true &&
        (fulfillmentMode==='delivery'||fulfillmentMode==='pickup') && !currentDelivery?.operational_dismissed_at;
      assertDraftCurrent();
      if (routeChanged && !reclassify && moveWholeStop && sameStopDeliveries.length > 1) {
        if(placeSelection||linkedContactPatch||selectedData.manual_contact_revision!==currentDelivery?.manual_contact_revision||isPaid!==currentDelivery?.is_paid||cashToPix)throw Error('Salve primeiro o contato ou pagamento; depois mova a parada inteira.');
        await moveRouteStop(deliveryId, routeId, sameStopDeliveries.map(item=>item.id), selectedData,baseline!.revision);
      } else {
        await updateDelivery(deliveryId, selectedData,linkedContactPatch,baseline!.revision);
      }
      if(!siteOwned&&manualNoticeSelected&&selectedRecoveryStages.length&&selectedData.manual_contact_revision){
        const response=await kickBotRecovery(deliveryId,selectedData.manual_contact_revision,selectedRecoveryStages);
        if(response.ok&&response.status==='processed'){
          const queued=(response.results||[]).filter(item=>item.status==='queued'||item.status==='provider_accepted').length;
          const duplicate=(response.results||[]).filter(item=>item.status==='duplicate').length;
          toast.info(queued?`${queued} ${queued===1?'aviso reservado':'avisos reservados'}; recebimento ainda não confirmado.`:duplicate?'Aviso já reservado. Nenhum reenvio.':'Autorização salva; nenhum aviso novo confirmado.');
        }else toast.info('Autorização salva; envio não confirmado.',{description:'Consulte a Central antes de solicitar novamente.'});
      } else if(newlyAuthorized) {
        toast.info('Autorização salva para próximos avisos.',{description:'Nenhuma etapa anterior foi solicitada.'});
      }

      // O pedido já está salvo; o cadastro só muda se o proprietário escolheu, sobre a versão atual do cliente.
      if(!siteOwned&&!placeSelection&&fulfillmentMode==='delivery'&&addressScope!=='order'&&currentDelivery?.customer_id===selectedData.customer_id){
        const owner=getCustomerById(String(selectedData.customer_id||''));
        const correction=owner&&applyAddressCorrection(customerAddresses(owner),{scope:addressScope,previous:currentDelivery?.address_string||'',next:customerAddress,neighborhood:selectedAddressNeighborhood,mapsLink:mapsLink.trim(),newId:`addr-${crypto.randomUUID()}`});
        if(owner&&correction){
          const {changed}=correction;
          try{await updateCustomer(owner.id,{addresses:correction.addresses,...(changed.primary?{address:changed.address,neighborhood:changed.neighborhood,maps_link:changed.maps_link}:{})});}
          catch{toast.warning('Pedido salvo. O cadastro do cliente não foi atualizado.');}
        }
      }
      localDraft.finish();
      toast.success(
        routeChanged && moveWholeStop && sameStopDeliveries.length > 1
          ? `${sameStopDeliveries.length} ${sameStopDeliveries.length===1?'pedido movido':'pedidos movidos'} com esta parada.`
          : 'Entrega atualizada com sucesso!',
      );
      router.replace(detailsReturn);
    } catch (error) {
      console.error('Erro ao atualizar entrega:', error);
      toast.error('Não foi possível atualizar a entrega.', {
        description: 'A gravação não teve confirmação integral. Confira o pedido antes de repetir.',
      });
    } finally {
      mutationFlight.current=false;
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deliveryId || !currentDelivery || isDeleting || isSaving || mutationFlight.current) return;
    if(!editDraftStillCurrent(editBaseline.current,useAppStore.getState().user?.uid,useAppStore.getState().deliveries.find(d=>d.id===deliveryId))){toast.warning('Pedido alterado desde a abertura. Confira o registro antes de excluir.');return;}
    if(currentDelivery.source_system==='dfl_site'){toast.error('Pedidos do Site devem ser gerenciados pelo histórico comercial.');return;}
    if (isCancelledSiteDelivery(currentDelivery)) {
      toast.error('Pedido cancelado: exclusão bloqueada.');
      return;
    }

    if (currentDelivery.completed === true) {
      toast.error('Desfaça a baixa antes de excluir este pedido.', {
        description:
          'Isso mantém o histórico do cliente e o estado da operação consistentes.',
      });
      return;
    }

    mutationFlight.current=true;
    setIsDeleting(true);
    try {
      await deleteDelivery(deliveryId);
      localDraft.finish();
      toast.success('Entrega excluída com sucesso!');
      router.replace(deliveriesReturn);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erro ao excluir entrega.';
      toast.error('Não foi possível excluir a entrega.', {
        description: message,
      });
      setIsDeleting(false);
    } finally { mutationFlight.current=false; }
  };

  const routeOptions = selectableRoutes;

  if (currentDelivery && isCancelledSiteDelivery(currentDelivery)) {
    return (
      <section className="rounded-2xl border border-red-500/30 bg-red-500/[.06] p-5">
        <h1 className="font-black text-red-400">Pedido cancelado</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Registro protegido. Edição e exclusão indisponíveis.
        </p>
        <button
          onClick={() => router.replace(detailsReturn)}
          className="mt-4 rounded-xl bg-zinc-800 px-4 py-3 text-sm font-bold"
        >
          Voltar à ficha
        </button>
      </section>
    );
  }

  if(currentDelivery&&localDraft.phase!=='ready'&&localDraft.phase!=='detached')return <DeliveryFormDraftPanel phase={localDraft.phase} savedAt={localDraft.savedAt} issue={localDraft.issue} canRestore={localDraft.canRestore} onRestore={localDraft.restore} onDiscard={localDraft.discardSaved} onDetach={localDraft.detach} onBack={()=>{localDraft.stop();router.replace(detailsReturn);}}/>;
  return (
    <div data-dfl-r78-form="edit" data-dfl-unsaved-form={draftGuard.dirty?'true':undefined} onChangeCapture={draftGuard.markDirty} onClickCapture={event=>{const target=event.target as HTMLElement;if(target.closest('button')&&!target.closest('[data-dfl-leave],[data-dfl-section-jump],button[type="submit"]'))draftGuard.markDirty();}} className="relative flex flex-col gap-4 animate-in fade-in duration-300">
      {draftGuard.dialog}
      {localDraft.issue&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">{localDraft.issue}</p>}
      <header className="flex items-center gap-3">
        <button
          data-dfl-leave="true" onClick={() => draftGuard.requestLeave()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95"
          aria-label="Voltar ao pedido"
        >
          <ChevronLeft size={21} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-xl font-black text-zinc-50">Editar pedido</h1>
        </div>
        <DeliveryFormPremiumGuide mode="edit" origin={origin} fulfillmentMode={fulfillmentMode} notifyWhatsapp={manualNoticeSelected || (currentDelivery?.source_system==='dfl_site' && (sitePhoneChanged ? siteContactConsent : currentDelivery.site_contact_consent===true))}>
          <nav aria-label="Ir para uma etapa do formulário" data-dfl-r79-form-nav="true" className="grid grid-cols-2 gap-1.5">
            {([['Rota','dfl-delivery-route',fulfillmentMode==='delivery'],['Pedido','dfl-delivery-order',origin!=='loja'],['Endereço','dfl-delivery-address',fulfillmentMode==='delivery'],['Pagamento','dfl-delivery-value',true]] as const).filter(([, , visible])=>visible).map(([label,id])=><button key={id} type="button" data-dfl-section-jump="true" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});}} className="min-h-10 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 text-[11px] font-bold text-zinc-300 active:bg-zinc-800">{label}</button>)}
          </nav>
        </DeliveryFormPremiumGuide>
        {currentDelivery&&<button type="button" data-dfl-section-jump="true" aria-label="Excluir pedido" title="Excluir pedido" disabled={isSaving||isDeleting||currentDelivery.completed||currentDelivery.source_system==='dfl_site'} onClick={()=>setDeleteConfirmOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/[.06] text-rose-300 disabled:opacity-40"><Trash2 size={17}/></button>}
      </header>
      {currentDelivery&&(currentDelivery.completed||currentDelivery.source_system==='dfl_site')&&<p className="rounded-xl border border-zinc-800 px-3 py-2 text-xs text-zinc-400">{currentDelivery.source_system==='dfl_site'?'Pedidos do Site preservam o histórico comercial.':'Desfaça a baixa antes de excluir este pedido.'}</p>}


      {/* SELETOR DE ORIGEM */}
      <section><h2 className="mb-2 text-[11px] font-semibold text-zinc-500">Origem do pedido</h2><DeliveryOriginChoices origin={origin} siteOwned={currentDelivery?.source_system==='dfl_site'} manualChannel={manualCommercialChannel} onDirectChannel={channel=>setManualCommercialChannel(channel==='whatsapp'?'whatsapp':null)}>
        <DeliveryOriginChoice channel="dfl" disabled={currentDelivery?.source_system==='dfl_site'} selected={origin==='loja'||currentDelivery?.source_system==='dfl_site'} onClick={() => { const kept=leaveOrigin('loja');
            setOrigin('loja');

            if (fulfillmentMode === 'external_delivery') setFulfillmentMode('delivery');
            setOrderId('');setIfoodId('');setConfirmationCode('');setMagicText(''); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="ifood" disabled={currentDelivery?.source_system==='dfl_site'} selected={currentDelivery?.source_system!=='dfl_site'&&origin==='ifood'} onClick={() => { if(origin==='ifood')return; const kept=leaveOrigin('ifood'); setOrigin('ifood'); setFulfillmentMode(defaultMarketplaceFulfillment(marketplaceModes,'ifood'));setRouteId('');setOrderId('');setIfoodId('');setConfirmationCode(''); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="food99" disabled={currentDelivery?.source_system==='dfl_site'} selected={currentDelivery?.source_system!=='dfl_site'&&origin==='food99'} onClick={()=>{if(origin==='food99')return; const kept=leaveOrigin('food99');setOrigin('food99');setFulfillmentMode(defaultMarketplaceFulfillment(marketplaceModes,'food99'));setRouteId('');setOrderId('');setIfoodId('');setConfirmationCode(''); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="keeta" disabled={currentDelivery?.source_system==='dfl_site'} selected={currentDelivery?.source_system!=='dfl_site'&&origin==='keeta'} onClick={()=>{if(origin==='keeta')return; const kept=leaveOrigin('keeta');setOrigin('keeta');setFulfillmentMode(defaultMarketplaceFulfillment(marketplaceModes,'keeta'));setRouteId('');setOrderId('');setIfoodId('');setConfirmationCode(''); returnToOrigin(kept); }}/>
      </DeliveryOriginChoices></section>

      <DeliveryModalitySelector key={origin} origin={origin} mode={fulfillmentMode} onChange={mode=>{setFulfillmentMode(mode);if(mode!=='delivery')setRouteId('');}}/>

      {origin === 'ifood' && currentDelivery && (
        <section className="rounded-[24px] border border-violet-500/20 bg-violet-500/[.045] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[10px] font-black text-violet-400"><UsersRound size={13}/> Mesma parada</p>
              <p className="mt-1 text-sm font-black text-zinc-100">{sameStopDeliveries.length} {sameStopDeliveries.length===1?'pedido':'pedidos'} neste endereço</p>
              <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">Cada pedido continua independente para valor, pagamento, ID e confirmação; a rota trata o conjunto como uma única parada física.</p>
            </div>
            <button type="button" data-dfl-leave="true" onClick={()=>requestOperationalLeave(()=>router.push(`/entregas/nova?sameStop=${encodeURIComponent(currentDelivery.id)}${returnDate?`&date=${encodeURIComponent(returnDate)}`:''}&returnTo=${encodeURIComponent(detailsReturn)}`))} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 text-[10px] font-black text-violet-300"><Plus size={13}/> Pedido</button>
          </div>
          {sameStopDeliveries.length>1&&<div className="mt-3 flex flex-wrap gap-1.5">{sameStopDeliveries.map((item,index)=><button key={item.id} type="button" data-dfl-leave="true" onClick={()=>item.id!==currentDelivery.id&&requestOperationalLeave(()=>router.replace(`/entregas/editar?id=${encodeURIComponent(item.id)}${returnDate?`&date=${encodeURIComponent(returnDate)}`:''}`))} className={`rounded-lg border px-2.5 py-1.5 text-[9px] font-black ${item.id===currentDelivery.id?'border-violet-500/35 bg-violet-500/10 text-violet-300':'border-zinc-800 bg-zinc-950 text-zinc-500'}`}>#{item.order_id||index+1}</button>)}</div>}
        </section>
      )}

      {/* R299: leitor unico por canal, tambem na edicao */}
      {origin !== 'loja' && (
        <PlatformImport origin={origin} text={magicText} onText={setMagicText} onPaste={handlePasteFromClipboard} onRead={handleExecuteSmartParse} note="Só preenche os campos; nada muda no pedido até você salvar.">
          {!!magicText.trim() && <ImportPreview origin={origin} updating={false} parsed={marketplacePreview}
            paymentLabel={marketplacePreview&&!marketplacePreview.paymentReview?(platformManaged?'Pela plataforma':marketplacePreview.paymentMethod||''):''}
            drinks={marketplacePreview?.drinks.length?normalizeBeverageList(marketplacePreview.drinks).join(', '):''} />}
        </PlatformImport>
      )}

      <form ref={editFormRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {formIssue && (
          <div role="alert" aria-live="assertive" className="flex items-start gap-3 rounded-2xl border border-red-500/55 bg-red-500/[.105] p-3.5 shadow-[0_8px_26px_rgba(127,29,29,0.14)]">
            <AlertTriangle size={19} className="mt-0.5 shrink-0 text-red-400" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-red-200">{formIssue.message}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">Corrija o campo destacado para continuar. Nenhuma informação foi descartada.</p>
            </div>
            <button type="button" onClick={() => focusDeliveryIssue(formIssue.field)} className="min-h-10 shrink-0 rounded-xl border border-red-400/35 bg-red-500/15 px-3 text-[11px] font-black text-red-100 active:scale-95">Corrigir</button>
          </div>
        )}

        {origin !== 'loja' && <OrderIdentification origin={origin} dflLogistics={fulfillmentMode === 'delivery'}
          orderId={orderId} onOrderId={setOrderId} ifoodId={ifoodId} onIfoodId={setIfoodId} code={confirmationCode} onCode={setConfirmationCode} />}

        {/* CLIENTE E WHATSAPP */}
        <section data-delivery-section="customer" className="flex scroll-mt-24 flex-col gap-3">
          <h2 className="sr-only">Cliente</h2>
          {selectedCustomerId?<IdentifiedCustomer id={selectedCustomerId} name={customerName} deliveries={deliveries} addressCount={(found=>found?customerAddresses(found).length:0)(customers.find(item=>item.id===selectedCustomerId))} onAlter={()=>{
            const before=restoreContact({name:customerName,phone,address:streetAddress,mapsLink,neighborhood:selectedAddressNeighborhood,observation},selectionReceipt,selectedCustomerId);
            setCustomerName(before.name);setPhone(before.phone);setStreetAddress(before.address);setMapsLink(before.mapsLink);
            setSelectedAddressNeighborhood(before.neighborhood);setObservation(before.observation);
            setSelectionReceipt(null);setSelectedCustomerId('');setTemporaryCustomerId(null);setSelectedPlace(null);
          }}/>:<CustomerAutocomplete value={customerName} onChange={name=>{setCustomerName(name);setSelectedCustomerId('');setTemporaryCustomerId(null);setSelectedPlace(null);}} onSelect={handleCustomerSelect} customers={customers} deliveries={deliveries} showAddress={fulfillmentMode==='delivery'} enablePlaces={fulfillmentMode==='delivery'&&currentDelivery?.source_system!=='dfl_site'} addressContext={fulfillmentMode==='delivery'?streetAddress:undefined} linkedCustomerId={currentDelivery?.customer_id||undefined} strictMatch={origin === 'ifood'} />}
          {selectedPlace&&fulfillmentMode==='delivery'&&origin!=='ifood'&&<div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[.05] p-3 text-xs text-sky-200"><span>Destino selecionado · {selectedPlace.unitLabel}</span><button type="button" className="min-h-11 font-bold" onClick={()=>setSelectedPlace(null)}>Remover seleção</button></div>}

          <div className="flex flex-col gap-2" data-dfl-whatsapp-compact="true">
            <div className="flex items-center gap-2">
              <input type="text" inputMode="tel" placeholder="WhatsApp: (34) 99999-9999"
                value={phone} onChange={event=>{
                  const next=currentDelivery?.source_system==='dfl_site'?event.target.value:formatPhoneInput(event.target.value);
                  setSiteContactConsent(false);
                  const previous=explicitBrazilPhone(phone), candidate=explicitBrazilPhone(next);
                  if(currentDelivery?.source_system!=='dfl_site' && candidate!==previous){
                    // A autorização anterior nunca acompanha um destinatário substituído.
                    setNotifyWhatsapp(false);
                    setR74ConsentKey('');
                    setRecoverNoticeKey('');
                  }
                  setPhone(next);
                }}
                aria-label="WhatsApp do cliente" className="h-12 min-w-0 flex-1 rounded-2xl border border-zinc-800 bg-zinc-900/55 px-4 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none" />
            </div>
            {currentDelivery?.source_system==='dfl_site' && <div className="space-y-2 rounded-xl border border-sky-500/20 bg-sky-500/[.05] p-3">
              <p className="text-[11px] text-sky-300">Contato do Site · vinculado ao pedido existente. A alteração só é confirmada após sincronizar os dois aplicativos.</p>
              {sitePhoneChanged&&<><label className="flex items-center gap-2 text-xs font-bold text-zinc-100"><input type="checkbox" checked={siteContactConsent} disabled={!contactE164(phone)} onChange={event=>setSiteContactConsent(event.target.checked)} className="h-5 w-5 accent-emerald-500"/>Cliente autorizou avisos neste novo número</label><p className="text-[10px] text-zinc-400">Sem autorização, o número é corrigido com avisos desativados. Nenhuma mensagem anterior será reenviada automaticamente.</p></>}
            </div>}
            {currentDelivery?.source_system!=='dfl_site'&&contactChanged(currentDelivery?.phone,phone)&&<p className="rounded-xl border border-sky-500/20 p-3 text-xs text-zinc-300">O telefone será alterado somente neste pedido. Para atualizar também o cadastro do cliente, use Corrigir telefone na ficha do pedido.</p>}
            {manualNoticeEligible && <div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-bold text-zinc-100">
                <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={manualNoticeSelected}
                  onChange={event=>{const checked=event.target.checked;setNotifyWhatsapp(checked);setR74ConsentKey(checked?currentR74ConsentKey:'');setRecoverNoticeKey('');}}/>
                Avisar pelo WhatsApp
              </label>
              <p className="text-[10px] text-zinc-400">{manualNoticeSelected?'Ao salvar marcado, confirmo que o cliente autorizou os avisos neste telefone.':'Avisos desativados para este pedido.'}{fulfillmentMode==='external_delivery'&&' Somente preparo e pronto; sem avisos de rota DFL.'}</p>
            </div>}
            {manualNoticeSelected&&localRecoveryStages.length>0&&<button type="button" disabled={recoveryReviewBusy} className="rounded-xl border border-sky-500/20 px-3 py-2 text-xs font-bold text-sky-200" onClick={()=>void reviewCurrentRecovery()}>{recoveryReviewBusy?'Conferindo…':'Conferir avisos disponíveis'}</button>}
            {recoveryStages.length>0&&manualNoticeSelected&&<fieldset className="space-y-2 rounded-xl border border-sky-500/20 bg-sky-500/[.05] p-3 text-xs text-zinc-200"><legend className="px-1 font-bold text-sky-200">Solicitar etapas aplicáveis</legend>{recoveryStages.map(stage=>{const key=currentR74ConsentKey+'|'+stage.eventType;return <label key={stage.eventType} className="flex min-h-9 items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-sky-500" checked={recoveryKeys.includes(key)} onChange={event=>setRecoverNoticeKey((event.target.checked?[...recoveryKeys,key]:recoveryKeys.filter(x=>x!==key)).join('\n'))}/><span>{stage.label}</span></label>;})}<p className="text-[10px] text-zinc-400">O servidor confere a etapa atual e a reserva. Avisos já aceitos ou incertos não serão reenviados.</p></fieldset>}
          </div>
        </section>

        {fulfillmentMode === 'delivery' && (
          <>
        <DeliveryDestination cardKey={(selectedCustomerId||'')+':'+(selectedPlace?.placeId||'')} address={streetAddress} neighborhood={selectedAddressNeighborhood}
          mapsLink={mapsLink} origin={origin} pinOrigin={locationPin.origin} completed={locationPin.completed}
          issue={formIssue?.field === 'address' ? formIssue.message : null} audit={addressAudit}
          onAddress={(next) => { setSelectedPlace(null);setMapsLink(locationPin.linkFor(next)); setStreetAddress(next); setSelectedAddressNeighborhood(''); if (formIssue?.field === 'address') setFormIssue(null); }}
          onParts={(next) => { setSelectedPlace(null);setMapsLink(locationPin.linkFor(next)); setStreetAddress(next); if (formIssue?.field === 'address') setFormIssue(null); }}
          onNeighborhood={setSelectedAddressNeighborhood} onMapsLinkDetected={setMapsLink} onManualLink={handleMapsLinkChange}
          customerId={temporaryCustomerId||currentDelivery?.customer_id||selectedCustomerId||undefined} onUseKnown={entry=>{setSelectedPlace(null);setStreetAddress(entry.address);setSelectedAddressNeighborhood(entry.neighborhood||'');setMapsLink(mapsLink.trim()||entry.maps_link||'');}}
          onMoveReference={(address,reference)=>{setStreetAddress(address);setObservation(joinObservation(observation,reference));}} />
          {fulfillmentMode==='delivery'&&!selectedPlace&&currentDelivery?.source_system!=='dfl_site'&&(()=>{
            const owner=currentDelivery?.customer_id&&!temporaryCustomerId?getCustomerById(currentDelivery.customer_id):undefined;
            return owner&&needsAddressScope(customerAddresses(owner),currentDelivery?.address_string||'',streetAddress)?<AddressScopeChoice dropsSavedLink={!mapsLink.trim()&&customerAddresses(owner).some(item=>Boolean(item.maps_link)&&addressKey(item.address)===addressKey(currentDelivery?.address_string))} customerName={owner.name} value={addressScope} onChange={setAddressScope}/>:null;
          })()}

          </>
        )}
        {/* FINANCEIRO, CARGA E OBS */}
        <section className="flex flex-col gap-4 border-t border-zinc-800 pt-5">
          <OrderBeverageField value={drinks} onChange={setDrinks} links={beverageLinks} onLinksChange={currentDelivery?.source_system==='dfl_site'?undefined:setBeverageLinks} />
          <DeliveryValueFields origin={origin} value={value} invalid={formIssue?.field === 'value'}
            onValue={raw => { setValue(formatCurrencyInput(raw)); if (formIssue?.field === 'value') setFormIssue(null); }}
            subsidyActive={hasIfoodSubsidy} subsidy={ifoodSubsidy} onSubsidy={raw => setIfoodSubsidy(formatCurrencyInput(raw))}
            onSubsidyToggle={() => { setHasIfoodSubsidy(current => !current); if (hasIfoodSubsidy) setIfoodSubsidy(''); }} />

          {fulfillmentMode === 'delivery' && <DeliveryFeeField value={deliveryFee} orderValue={(Number(value.replace(/\./g,'').replace(',','.'))||0)+(hasIfoodSubsidy?Number(ifoodSubsidy.replace(/\./g,'').replace(',','.'))||0:0)} onChange={setDeliveryFee} mask={formatCurrencyInput} />}

          {origin === 'loja' && <ManualItemsField value={manualOrderItems} onValue={setManualOrderItems} />}

          {externalCourier&&<ReceiptAuthorityChoice platformName={origin==='food99'?'99Food':origin==='keeta'?'Keeta':'iFood'} value={receiptChoice} onChange={value=>{setPlatformPrepaid(value==='platform'?platformPrepaid??false:null);setReceiptPick(value);if(value==='store'){setSplitEnabled(false);setReceiptMistake(false);}}}/>}
          {platformManaged&&currentDelivery&&!isPlatformManagedPayment(currentDelivery)&&(currentDelivery.is_paid||currentDelivery.payment_state==='paid')&&<label className="flex items-start gap-3 rounded-2xl bg-amber-500/[.08] p-3 text-xs leading-relaxed text-amber-100">
            <input type="checkbox" checked={receiptMistake} onChange={e=>setReceiptMistake(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0"/>
            <span>O recebimento pela loja foi registrado por engano: quem recebeu foi a plataforma. O registro anterior fica guardado no pedido.</span>
          </label>}
          {externalCourier&&!receiptChoice?null:platformManaged?(platformPrepaid===true?<PlatformPaidNotice method={informedMethod} onUndo={undoPlatform}/>:<><PlatformReceiptNotice/>{!externalCourier&&<PlatformPaidSwitch checked={false} onToggle={togglePlatform}/>}</>):<>
          {!externalCourier&&isPrepaidPlatformOrigin(origin)&&<PlatformPaidSwitch checked={false} onToggle={togglePlatform}/>}
          <PaymentChoice method={paymentMethod} isPaid={isPaid} externalCourier={externalCourier} splitEnabled={splitActive}
            canSplit={!externalCourier && (!currentDelivery?.payment_splits?.length || splitEnabled) && !isPaid && !currentDelivery?.completed}
            splitLocked={Boolean(currentDelivery?.payment_splits?.length)} onToggleSplit={() => setSplitEnabled(current => !current)}
            onMethod={method => { setPaymentMethod(method); if (method === 'pix') setChangeFor(''); else { setIsPaid(false);setPixExplicit(false);setPixConversionNotify(false); } }} />
          {splitActive && !isPaid && !currentDelivery?.completed && <SplitPaymentFields cash={splitCash} onCash={raw => setSplitCash(formatCurrencyInput(raw))}
            other={splitOther} onOther={raw => setSplitOther(formatCurrencyInput(raw))} otherMethod={splitOtherMethod} onOtherMethod={setSplitOtherMethod} review={splitReview()} total={splitMoney(value)}
            note={currentDelivery?.payment_splits?.length ? <p className="text-[10px] text-amber-300">Divisão já registrada: não pode ser removida nesta edição para evitar perda financeira.</p> : null} />}
          {Boolean(currentDelivery?.payment_splits?.length) && !splitActive && !externalCourier && <p className="rounded-xl border border-amber-500/30 p-3 text-xs text-amber-300">Este pagamento tem parcelas registradas em formato não suportado pelo editor. Nenhuma alteração financeira será permitida.</p>}

          {paymentMethod === 'pix' && !splitActive && <PrepaidSwitch checked={isPaid} onToggle={() => {setPixExplicit(!isPaid);setIsPaid(!isPaid);setPixConversionNotify(false);}} />}

          {paymentMethod==='pix'&&!splitActive&&currentDelivery?.site_pix_key_copied_at&&<div className="rounded-xl border border-sky-500/20 bg-sky-500/[.06] p-3 text-xs text-sky-200"><span className="font-black">Chave Pix copiada pelo cliente</span><p className="mt-1 text-[11px] text-zinc-400">{new Date(currentDelivery.site_pix_key_copied_at).toLocaleString('pt-BR')} · Não comprova pagamento.</p></div>}
          {paymentMethod==='pix'&&!splitActive&&currentDelivery?.payment_method==='pix'&&!currentDelivery.is_paid&&isPaid&&pixExplicit&&<p className="rounded-xl border border-emerald-500/20 bg-emerald-500/[.04] p-3 text-xs text-zinc-300">Confirme o crédito na conta antes de salvar. {currentDelivery.source_system==='dfl_site'?'O Site verificará a autorização de WhatsApp já registrada.':manualNoticeSelected?'O aviso seguirá a autorização deste pedido.':'O pagamento será registrado sem aviso ao cliente.'}</p>}
          {cashToPix&&!sitePixBlocked&&currentDelivery?.source_system!=='dfl_site'&&<section className="rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] p-3 space-y-2 text-xs"><p className="font-black text-emerald-200">Dinheiro → Pix recebido</p><p className="text-zinc-300">Confirme o crédito na conta. Ao salvar, a cobrança em dinheiro e o troco deixam de ser aplicáveis.</p>{manualNoticeSelected?<label className="flex items-center gap-2 text-zinc-200"><input type="checkbox" checked={pixConversionNotify} onChange={event=>setPixConversionNotify(event.target.checked)}/> Avisar o cliente pelo WhatsApp</label>:<p className="text-zinc-400">Para avisar, informe um telefone válido e autorize o WhatsApp neste pedido. Sem autorização, somente o pagamento será registrado.</p>}</section>}
          {siteCashPix&&!sitePixBlocked&&<p role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] p-3 text-xs text-zinc-300">Confirme o crédito recebido. O pagamento em dinheiro e o troco deixam de ser aplicáveis; a confirmação comercial será sincronizada com o Site, sem uma nova cobrança.</p>}
          {sitePixBlocked&&<p role="status" className="rounded-xl border border-amber-500/30 p-3 text-xs text-amber-200">O Site ainda registra outra forma de pagamento. A confirmação integrada exige conciliação na origem; não será enviado um aviso incompatível.</p>}
          {!externalCourier && paymentMethod === 'dinheiro' && !isPaid && !splitActive && <ChangeForField value={changeFor} onValue={raw => setChangeFor(formatCurrencyInput(raw))} />}

          </>}

        </section>

        {fulfillmentMode === 'delivery' && (
        <section id="dfl-delivery-route" data-delivery-section="route" className={`scroll-mt-24 border-t border-zinc-800 pt-4 transition-colors ${formIssue?.field === 'route' ? 'rounded-2xl ring-1 ring-red-500/40' : ''}`}>
          <h2 className="sr-only">Rota de entrega</h2>
        {/* SELEÇÃO DE ROTA */}
        {currentDelivery && !(currentDelivery.completed && isPrepaidPlatformOrigin(currentDelivery.origin) && !currentDelivery.route_id) &&
          (!currentDelivery.route_id ||
            !routes.some((route) => route.id === currentDelivery.route_id)) && (
            <div className="rounded-[24px] border border-amber-500/20 bg-amber-500/[.07] px-4 py-3">
              <p className="text-xs font-black text-amber-300">
                Pedido aguardando reassociação
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                O vínculo anterior não aponta para uma rota válida. Escolha abaixo
                uma rota aberta do mesmo dia para retirar este pedido da recuperação.
              </p>
            </div>
          )}

          <RoutePickerSheet selectedId={routeId}
            order={{ title: origin === 'loja' ? `Pedido da loja${customerName.trim() ? ' · ' + customerName.trim() : ''}` : `Pedido ${platformName(origin)}`,
              detail: [selectedAddressNeighborhood, orderId.trim() ? '#' + orderId.trim().replace(/^#/, '') : ''].filter(Boolean).join(' · ') || undefined,
              value: Number(value.replace(/\./g, '').replace(',', '.')) || undefined }} invalid={formIssue?.field === 'route'} describedBy={formIssue?.field === 'route' ? 'dfl-delivery-route-error' : undefined}
            routes={selectableRoutes.map(r => ({ ...routeChoice(r, deliveries), insertion: routeInsertionLines.get(r.id) }))}
            day={deliveryOperationalDateKey === dateKey(new Date()) ? 'Hoje' : 'Neste dia'}
            linked={currentRoute ? { name: currentRoute.name, motoboy: currentRoute.motoboy_name || 'Sem motoboy' } : undefined}
            emptyText="Nenhuma rota aberta deste dia. Crie ou reabra uma rota compatível antes de reassociar a entrega."
            onSelect={id => { setRouteId(id); setFormIssue(null); }}
            onCreate={deliveryOperationalDateKey === dateKey(new Date()) ? () => draftGuard.requestLeave(`/rotas/nova?date=${encodeURIComponent(deliveryOperationalDateKey)}`) : undefined} />
          {formIssue?.field === 'route' && <p id="dfl-delivery-route-error" className="text-xs font-semibold text-red-300">{formIssue.message}</p>}
          {currentRoute?.status === 'fechada' && !routeChanged && <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Esta rota está fechada e será preservada como vínculo histórico. Você ainda pode corrigir os demais dados do pedido.</p>}
          {currentDelivery?.completed && <p className="mt-1 text-[11px] leading-relaxed text-amber-300">{isPrepaidPlatformOrigin(currentDelivery.origin)
            ?'Pedido concluído: você pode corrigir quem entregou. Valor, pagamento e baixa não mudam, e a correção fica registrada.'
            :'Para trocar rota ou modalidade, primeiro reabra a rota quando necessário e desfaça a baixa da entrega.'}</p>}
          {routeChanged && currentRoute && currentRoute.status === 'aberta' && Boolean(routeStartedAt(currentRoute)) && <p role="status" className="mt-1 text-[11px] font-semibold text-amber-300">Rota na rua: confira se o motoboy pode receber mais uma entrega.</p>}
        {settlementNotice&&<label role="alert" className="mt-3 flex items-start gap-3 rounded-2xl bg-amber-500/[.08] p-3 text-xs leading-relaxed text-amber-100">
          <input type="checkbox" checked={settlementAcknowledged} onChange={event=>setSettlementAcknowledged(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0"/>
          <span>O acerto deste dia já foi registrado e continua como está. A correção muda o histórico do pedido; se houver diferença a pagar, lance um ajuste no motoboy.</span>
        </label>}
        {routeChanged && sameStopDeliveries.length > 1 && !currentDelivery?.completed && (
          <div className="mt-3 rounded-2xl border border-violet-500/20 bg-violet-500/[.06] p-3">
            <p className="text-[10px] font-black text-violet-300">
              Esta parada possui {sameStopDeliveries.length} {sameStopDeliveries.length===1?'pedido':'pedidos'} · transferência única no servidor
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setMoveWholeStop(false)} className={`min-h-11 rounded-xl border px-2 text-[10px] font-black ${!moveWholeStop ? 'border-sky-500/40 bg-sky-500/10 text-sky-300' : 'border-zinc-800 text-zinc-500'}`}>
                Só este pedido
              </button>
              <button type="button" onClick={() => setMoveWholeStop(true)} className={`min-h-11 rounded-xl border px-2 text-[10px] font-black ${moveWholeStop ? 'border-violet-500/40 bg-violet-500/10 text-violet-300' : 'border-zinc-800 text-zinc-500'}`}>
                Toda a parada
              </button>
            </div>
          </div>
        )}
        </section>
        )}
         <DeliveryExtras open={extrasOpen} onOpen={setExtrasOpen} observation={observation} onObservation={setObservation}
           urgent={isUrgent} onUrgent={setIsUrgent} testRecord={excludeFromReports} onTestRecord={setExcludeFromReports}
           operationalRecord={excludeCustomerMetrics} onOperationalRecord={setExcludeCustomerMetrics} />
         <div className="flex flex-col gap-3 mt-1">
          <DeliveryTotalBar coverage={origin !== 'loja' && hasIfoodSubsidy ? { name: platformName(origin), amount: Number(ifoodSubsidy.replace(/\./g,'').replace(',','.'))||0 } : undefined} total={(Number(value.replace(/\./g,'').replace(',','.'))||0)} disabled={isSaving || isDeleting} label={isSaving ? 'Salvando...' : 'Salvar alterações'} />

        </div>
      </form>

      {confirmMoveStopOpen && (
        <div className="fixed inset-0 z-[129] flex items-end bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:justify-center" onClick={()=>{moveStopApproved.current=false;setConfirmMoveStopOpen(false);}}>
          <section role="dialog" aria-modal="true" aria-labelledby="r84-confirm-route-stop" className="w-full max-w-sm rounded-[28px] border border-violet-500/30 bg-zinc-950 p-5 shadow-2xl" onClick={event=>event.stopPropagation()}>
            <p className="text-[10px] font-black text-violet-300">Conferência de transferência</p>
            <h2 id="r84-confirm-route-stop" className="mt-2 text-lg font-black leading-snug text-zinc-50">Mover {sameStopDeliveries.length} {sameStopDeliveries.length===1?'pedido':'pedidos'} da mesma parada?</h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">Todos serão movidos juntos para a rota escolhida. Nenhuma baixa, mensagem ou pagamento é alterado por esta confirmação.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="min-h-12 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200" onClick={()=>{moveStopApproved.current=false;setConfirmMoveStopOpen(false);}}>Cancelar</button>
              <button type="button" className="min-h-12 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950" onClick={()=>{moveStopApproved.current=true;setConfirmMoveStopOpen(false);editFormRef.current?.requestSubmit();}}>Confirmar transferência</button>
            </div>
          </section>
        </div>
      )}
      {deleteConfirmOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-end bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          onClick={() => !isDeleting && setDeleteConfirmOpen(false)}
        >
          <section
            className="w-full max-w-sm rounded-[28px] border border-zinc-800 bg-zinc-950 p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-[10px] font-black text-red-400">
              Excluir pedido
            </p>
            <h2 className="mt-2 text-lg font-black text-zinc-100">
              Remover esta entrega permanentemente?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              {currentDelivery?.route_id
                ? 'O pedido também será removido da rota vinculada.'
                : 'Este pedido não está vinculado a uma rota.'}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmOpen(false)}
                className="h-12 rounded-xl border border-zinc-800 text-sm font-bold text-zinc-400 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="h-12 rounded-xl bg-red-500 text-sm font-black text-white disabled:opacity-50"
              >
                {isDeleting ? 'Excluindo...' : 'Excluir pedido'}
              </button>
            </div>
          </section>
        </div>
      )}
      {pendingContactCustomer&&<CustomerDestinationSheet customer={customers.find(c=>c.id===pendingContactCustomer.id)||pendingContactCustomer} initialDestination={pendingPlaceDestination} addressRequired={fulfillmentMode==='delivery'} onUseTemporary={origin==='loja'?(chosenPhone,destination)=>{
        const selected=pendingContactCustomer;
        if(!selected)return;
        applyCustomerSelection(selected,chosenPhone,{id:'temporary-delivery',address:destination,maps_link:''});
        setMapsLink('');
        setTemporaryCustomerId(selected.id);
        setPendingContactCustomer(null);
        toast.info('Destino temporário selecionado, sem alterar o cadastro.');
      }:undefined} onClose={()=>{setPendingPlaceDestination(undefined);setPendingContactCustomer(null);}} onConfirm={(phone,address)=>{if(!applyCustomerSelection(pendingContactCustomer,phone,address))return;const choice=pendingPlaceDestination;if(choice&&address?.id===choice.address.id&&address.address===choice.address.address)setSelectedPlace({placeId:choice.placeId,bindingId:choice.bindingId,unitId:choice.unitId,customerId:pendingContactCustomer.id,addressId:address.id,addressSnapshot:address.address,unitLabel:choice.unitLabel});setTemporaryCustomerId(null);setPendingPlaceDestination(undefined);setPendingContactCustomer(null);}} onAddAddress={origin==='ifood'?undefined:async(address,makePrimary)=>{
        const customer=pendingContactCustomer;
        if(!customer)return undefined;
        const existing=customerAddresses(customer);
        const key=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]/g,'');
        if(existing.some(item=>key(item.address)===key(address))){toast.warning('Endereço já está cadastrado. Selecione-o na lista.');return undefined;}
        const entry:CustomerAddress={id:`addr-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,address,primary:makePrimary,label:'Outro endereço'};
        const next=makePrimary?[...existing.map(item=>({...item,primary:false})),entry]:[...existing,entry];
        try{
          await updateCustomer(customer.id,{addresses:next,...(makePrimary?{address:entry.address,neighborhood:'',maps_link:''}:{})});
          setPendingContactCustomer({...customer,addresses:next,...(makePrimary?{address:entry.address,neighborhood:'',maps_link:''}:{})});
          toast.success('Endereço vinculado ao cliente existente.');
          return entry;
        }catch{toast.error('Não foi possível salvar o endereço no cliente.');return undefined;}
      }}/>}
    </div>
  );
}

export default function DetailsPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-zinc-500">Carregando detalhes...</div>}>
      <DeliveryDetailsForm />
    </Suspense>
  );
}
