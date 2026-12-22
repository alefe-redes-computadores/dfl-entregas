'use client';
import { joinObservation, splitAddressReference } from '@/lib/operation/address-reference';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { openOrdersAtAddress } from '@/lib/operation/ligeiro-signals';
import { operationalRouteIndex, orderOperationalDate } from '@/lib/operation/contextual-orders';
import { DeliveryOriginChoices, DeliveryOriginChoice, DeliveryModalitySelector } from '@/components/deliveries/DeliveryOriginBadge';
import { operationalBackTarget } from '@/lib/native/navigation';
import { PremiumButton } from '@/components/ui/premium';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { useDeliveryFormDraft } from '@/hooks/useDeliveryFormDraft';
import { restoreContact,type SelectionReceipt,validateDeliveryFormFields,type DeliveryPlaceSelection } from '@/lib/operation/delivery-form-draft';
import { DeliveryFormDraftPanel } from '@/components/deliveries/DeliveryFormDraftPanel';
import type {StoredDeliveryAttempt,DeliveryInboxLink} from '@/lib/operation/delivery-creation-recovery';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { readActiveOperationalRouteId, rememberActiveOperationalRouteId } from '@/lib/route-ui-storage';
import { prioritizeOpenRoutesForNewDelivery, recommendRouteForNewDelivery } from '@/lib/operation/intelligent-route-choice';
import { formatBrazilPhone, explicitBrazilPhone } from '@/lib/phone';
import { manualOrderNoticeEligible, manualOrderConsentAtSave } from '@/lib/integration/manualMessagingPolicy';

import {
  useEffect, useRef, useState, useMemo, useDeferredValue } from 'react'; import { useRouter, useSearchParams } from 'next/navigation'; import {    ChevronLeft, Store, Smartphone, Banknote, QrCode,
  CreditCard, ChevronDown, AlertTriangle, Navigation, CheckCircle2, Link2,
  Info, Sparkles, ClipboardPaste, Bike, ShoppingBag, Plus, Trash2, UsersRound, TicketPercent,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { DeliveryFormPremiumGuide } from '@/components/deliveries/DeliveryFormPremiumGuide';
import { food99CommercialSuggestion } from '@/lib/operation/food99-commercial-suggestion';
import { firstRequiredDeliveryIssue, focusDeliveryIssue, type DeliveryFormIssue, type DeliveryFormField } from '@/lib/operation/delivery-form-feedback';
import { dateKey, routeOperationalDateKey, routeStartedAt } from '@/lib/operational-time';
import {currentOpenShift} from '@/lib/operation/shift-context';
import { paymentStateForInput, platformPaymentRecord } from '@/lib/delivery-finance';
import {assertNewFinancialEncodingAuthorized} from '@/lib/operation/financial-epoch-client';
import { reviewDeliveryPaymentSplit, toPaymentCents, type DeliveryPaymentPart } from '@/lib/delivery-payment-split';
import { firstMultiOrderIssue } from '@/lib/operation/multiOrderDraft';
import { useAppStore } from '@/store/useAppStore';
import { recordActionLatency } from '@/lib/operation/action-latency';
import { createManualDeliveryId } from '@/lib/operation/manual-delivery-id';
import { deliveryImportDocumentId } from '@/lib/operation/delivery-import-identity';
import { useDeliveryCreationRecovery } from '@/hooks/useDeliveryCreationRecovery';
import { DeliveryCreationRecovery } from '@/components/deliveries/DeliveryCreationRecovery';
import { kickManualCreated, kickManualPickup, manualPickupResultDescription } from '@/lib/integration/client/manualMessagingKick';
import { CustomerAutocomplete,IdentifiedCustomer,type CustomerDestinationChoice } from '@/components/deliveries/CustomerAutocomplete';
import { CustomerDestinationSheet } from '@/components/customers/CustomerDestinationSheet';
import { customerPhones, customerAddresses } from '@/lib/customer-contact-book';
import type { CustomerPhone, CustomerAddress } from '@/types';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { LocationEvidencePreview } from '@/components/deliveries/LocationEvidencePreview';
import { extractCoordinatesFromUrl, normalizeAddressText } from '@/lib/maps';
import { parseIfoodOrdersText } from '@/lib/ifood-order-parser';
import { parseMarketplaceOrders } from '@/lib/operation/marketplace-text-parser';
import { normalizeBeverageList,reconcileBeverageCatalogLinks,type BeverageCatalogLink } from '@/lib/operation/beverage-normalization';
import { OrderBeverageField } from '@/components/deliveries/OrderBeverageField';
import { isKeetaCommercialId } from '@/lib/keeta-order';
import { assessContextualParseQuality, buildIfoodParseGuide, buildIfoodRecognitionSummary } from '@/lib/ifood-parser-quality';
import { loadInboxDay } from '@/lib/delivery-inbox';
import { deliverySearchMapLink } from '@/lib/operation/delivery-create-fastlane';
import { deliveryRegistrationBusinessFeedback } from '@/lib/operation/delivery-registration-feedback';
import { canonicalizeOperationalAddress, sameAddressPinAnchor } from '@/lib/operational-address';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { customerIdentityEvidence, sameCustomerAddress, sameCustomerIdentityAddress, normalizeCustomerName } from '@/lib/customer-identity';
import {
  auditOperationalAddress,
  knownOperationalNeighborhoods,
} from '@/lib/address-quality';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { Delivery, OrderOrigin, Customer, FulfillmentMode } from '@/types';
import { defaultMarketplaceFulfillment } from '@/lib/operation/marketplace-modes';
import { hasOwnerIdentity, ownerContextFlags, type OwnerOrderContext } from '@/lib/owner-order-context';
import { addressNoteDefault } from '@/lib/customer-relationship-notes';

type ExtraIfoodOrderDraft = { selectionReceipt?:SelectionReceipt; neighborhood?:string; id:string; selectedCustomerId?:string; orderId:string; ifoodId:string; confirmationCode:string; customerName:string; customerCharge:string; subsidy:string; paymentMethod:Delivery['payment_method']; isPaid:boolean; changeFor:string; address:string; phone:string; mapsLink:string; drinks:string; beverageLinks?:BeverageCatalogLink[]; observation:string; notifyWhatsapp:boolean; };

export default function NovaEntregaPage(){
  const owner=useAppStore(s=>s.user?.uid);
  const params=useSearchParams();
  if(!owner)return null;
  return <NovaEntregaForm key={JSON.stringify([owner,params.get('inboxDay'),params.get('inboxDraft'),params.get('sameStop'),params.get('route')])}/>;
}
function NovaEntregaForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnDate = searchParams.get('date') || '';
  const sameStopDeliveryId = searchParams.get('sameStop') || '';
  const requestedRouteId = searchParams.get('route') || '';
  const inboxDraftId = searchParams.get('inboxDraft') || '';
  const inboxDay = searchParams.get('inboxDay') || '';
  const safeReturnTo = operationalBackTarget('/entregas/nova',searchParams.toString()) || '';
  const shiftSettings=useAppStore(s=>s.storeSettings);
  const todayDateKey = currentOpenShift(shiftSettings,new Date())?.date||dateKey(new Date());
  const historicalContext = Boolean(returnDate && returnDate !== todayDateKey);
  const deliveriesReturn = historicalContext
    ? `/entregas?date=${encodeURIComponent(todayDateKey)}`
    : returnDate
      ? `/entregas?date=${encodeURIComponent(returnDate)}`
      : '/entregas';
  const routes = useAppStore((state) => state.routes);
  const customers = useAppStore((state) => state.customers);
  const isSyncing = useAppStore((state) => state.isSyncing);
  const hasHydrated = useAppStore((state) => state.hasHydrated);
  const marketplaceModes = useAppStore((state) => state.storeSettings.marketplaceDeliveryModes);
  const addDelivery = useAppStore((state) => state.addDelivery);
  const addDeliveries = useAppStore((state) => state.addDeliveries);
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const deliveries = useAppStore((state) => state.deliveries);
  const findOrCreateCustomer = useAppStore((state) => state.findOrCreateCustomer);
  const updateCustomer = useAppStore((state) => state.updateCustomer);

  const openRoutes = useMemo(
    () =>
      routes.filter((route) => {
        if (route.status !== 'aberta') return false;
        return routeOperationalDateKey(route) === todayDateKey;
      }),
    [routes, todayDateKey],
  );

  const rankedOpenRoutes = useMemo(() => prioritizeOpenRoutesForNewDelivery(openRoutes), [openRoutes]);

  const knownNeighborhoods = useMemo(
    () =>
      knownOperationalNeighborhoods(
        customers.flatMap((customer) => [
          customer.neighborhood,
          customer.address,
        ]),
      ),
    [customers],
  );

  const [origin, setOrigin] = useState<OrderOrigin>('ifood');
  const [manualCommercialChannel,setManualCommercialChannel]=useState<'whatsapp'|null>(null);
  const directChannelTouched=useRef(false);
  const directChannelDefault=shiftSettings.directCommercialChannelDefault;
  const [keetaMethodKnown,setKeetaMethodKnown] = useState(false);
  const isFood99 = origin === 'food99';
  const isKeeta = origin === 'keeta';
  const [magicText, setMagicText] = useState('');
  const deferredMagicText = useDeferredValue(magicText);
  const [isParserOpen, setIsParserOpen] = useState(true);  const inboxParsedRef = useRef<ReturnType<typeof parseIfoodOrdersText>[number] | null>(null);
  const liveParsedOrders = useMemo(() => {
    if (deferredMagicText.trim().length < 2) return [];
    return parseMarketplaceOrders(origin,deferredMagicText,{knownNeighborhoods});
  }, [knownNeighborhoods, deferredMagicText, origin]);
  const parserUpdating = magicText !== deferredMagicText;
  const parserGuideRef = useRef<HTMLDivElement | null>(null);
  const parserInputRef = useRef<HTMLTextAreaElement | null>(null);
  const liveRecognition = useMemo(() => buildIfoodRecognitionSummary(liveParsedOrders), [liveParsedOrders]);


    // R285: a origem inicial e iFood; aplicar a preferencia ja na primeira renderizacao.
    const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>(
      () => requestedRouteId?'delivery':defaultMarketplaceFulfillment(marketplaceModes, 'ifood'),
    );
const [routeId, setRouteId] = useState(requestedRouteId);
  const platformManaged=fulfillmentMode==='external_delivery';
  const liveParseQuality=useMemo(()=>assessContextualParseQuality(liveParsedOrders,origin,fulfillmentMode),[liveParsedOrders,origin,fulfillmentMode]);
  const liveGuide=useMemo(()=>origin==='ifood'?buildIfoodParseGuide(deferredMagicText,liveParsedOrders[0]).filter(item=>item.key!=='address'||fulfillmentMode==='delivery'):[],[origin,fulfillmentMode,deferredMagicText,liveParsedOrders]);
  // Local hydration is not the remote settings ACK. Keep following the
  // origin's default until the operator explicitly chooses a modality.
  // A restored draft or same-stop order owns its own historical modality.
  const marketplaceModeTouched = useRef(Boolean(requestedRouteId));
  const preferredMarketplaceMode = defaultMarketplaceFulfillment(marketplaceModes, origin);
  useEffect(() => {
    if (!hasHydrated || sameStopDeliveryId || marketplaceModeTouched.current || origin === 'loja') return;
    setFulfillmentMode(preferredMarketplaceMode);
    if (preferredMarketplaceMode === 'external_delivery') setRouteId('');
  }, [hasHydrated, preferredMarketplaceMode, sameStopDeliveryId, origin]);
  const routeSelectionTouched = useRef(Boolean(requestedRouteId));
  const [isRouteDropdownOpen, setIsRouteDropdownOpen] = useState(false);
  const [orderId, setOrderId] = useState('');
  const suggestedFood99 = useMemo(()=>origin==='food99' && hasHydrated ? food99CommercialSuggestion(deliveries,todayDateKey) : null,[origin,hasHydrated,deliveries,todayDateKey]);
  const [ifoodId, setIfoodId] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [selectionReceipt,setSelectionReceipt]=useState<SelectionReceipt|null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [pendingContactCustomer,setPendingContactCustomer]=useState<Customer|null>(null);
  const [pendingPlaceDestination,setPendingPlaceDestination]=useState<CustomerDestinationChoice>();
  const [selectedPlace,setSelectedPlace]=useState<DeliveryPlaceSelection|null>(null);
  const [temporaryCustomerId,setTemporaryCustomerId]=useState<string|null>(null);
  const typedCustomerBeforeSelection = useRef('');
  const [selectedCustomerLabel, setSelectedCustomerLabel] = useState('');
  const [sameStopIdentityMode, setSameStopIdentityMode] = useState<'new' | 'same'>('new');
  const [phone, setPhone] = useState('');
  // R85: uma opção, marcada por padrão. Salvar marcado é a declaração do operador
  // para o destinatário do pedido submetido; digitar o telefone não dispara avisos.
  const [whatsappNoticeRequested, setWhatsappNoticeRequested] = useState(true);
  const [excludeCustomerMetrics, setExcludeCustomerMetrics] = useState(false);
  const [excludeFromReports, setExcludeFromReports] = useState(false);
  const [ownerOrderContext, setOwnerOrderContext] = useState<OwnerOrderContext | ''>('');

  const [streetAddress, setStreetAddress] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [selectedAddressNeighborhood, setSelectedAddressNeighborhood] = useState('');

  const [value, setValue] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Delivery['payment_method']>('dinheiro');
  const [isPaid, setIsPaid] = useState(false);
  const [changeFor, setChangeFor] = useState('');
  // R110 P3: pedido individual, sem alterar a regra dos multiplos iFood.
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitCash, setSplitCash] = useState('');
  const [splitOther, setSplitOther] = useState('');
  const [splitOtherMethod, setSplitOtherMethod] = useState<'pix' | 'cartao'>('cartao');
  const [ifoodSubsidy, setIfoodSubsidy] = useState('');
  const [hasIfoodSubsidy, setHasIfoodSubsidy] = useState(false);
  const [, setFulfillmentOptionsOpen] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [drinks, setDrinks] = useState('');
  const [beverageLinks,setBeverageLinks]=useState<BeverageCatalogLink[]>([]);
  const [manualOrderItems, setManualOrderItems] = useState('');
  const [observation, setObservation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const creationOwner=useAppStore(s=>s.user?.uid);
  const formDraftActions=useRef<{discard:()=>boolean;save:()=>boolean;stop:()=>void}|null>(null);
  const recovery=useDeliveryCreationRecovery(creationOwner,()=>formDraftActions.current?.stop());
  const draftGuard=useOperationalDraftGuard(safeReturnTo||deliveriesReturn,isSaving||recovery.checking,{onDiscard:()=>formDraftActions.current?.discard()??true,onSaveDraft:()=>formDraftActions.current?.save()??false});
  const [slowDeliveryConfirmation, setSlowDeliveryConfirmation] = useState(false);
  const deliveryConfirmationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // R175: trava imediata, antes de renderização/haptics/rede.
  const submitFlight = useRef(false);
  const [formIssue, setFormIssue] = useState<DeliveryFormIssue | null>(null);
  useEffect(() => { setFormIssue(null); }, [fulfillmentMode, origin]);
  const [extraIfoodOrders, setExtraIfoodOrders] = useState<ExtraIfoodOrderDraft[]>([]);
  const noticeEligible = manualOrderNoticeEligible({phone, origin, fulfillmentMode, extraOrders: extraIfoodOrders.length,allowExternalKitchen:true});
  const noticeSelected = noticeEligible && whatsappNoticeRequested;
  const [activeDraftId, setActiveDraftId] = useState('primary');
  const activeExtra = origin === 'ifood' ? extraIfoodOrders.find((draft) => draft.id === activeDraftId) : undefined;
  const isMarketplace = origin === 'ifood' || origin === 'food99' || origin === 'keeta';
  const updateActiveExtra = (patch: Partial<ExtraIfoodOrderDraft>) =>
    setExtraIfoodOrders((current) => current.map((draft) => draft.id === activeDraftId ? {...draft, ...patch} : draft));
  const activeOrderId = activeExtra?.orderId ?? orderId;
  const activeIfoodId = activeExtra?.ifoodId ?? ifoodId;
  const activeConfirmationCode = activeExtra?.confirmationCode ?? confirmationCode;
  const activeCustomerName = activeExtra?.customerName ?? customerName;
  const identifiedId=activeExtra?activeExtra.selectedCustomerId:(selectedCustomerLabel?selectedCustomerId:'');
  const activePhone = activeExtra?.phone ?? phone;
  const activeAddress = activeExtra?.address ?? streetAddress;
  const openAtAddress=useMemo(()=>{if(fulfillmentMode!=='delivery'||!activeAddress.trim())return null;const index=operationalRouteIndex(routes);return openOrdersAtAddress({address:activeAddress,dayKey:returnDate||todayDateKey,routes,deliveries,dayOf:order=>orderOperationalDate(order,index)||null});},[fulfillmentMode,activeAddress,returnDate,todayDateKey,routes,deliveries]);
  const activeMapsLink = activeExtra?.mapsLink ?? mapsLink;
  const activeValue = activeExtra?.customerCharge ?? value;
  const activeSubsidy = activeExtra?.subsidy ?? ifoodSubsidy;
  const activeHasSubsidy = activeExtra ? Boolean(activeExtra.subsidy) : hasIfoodSubsidy;
  const activePaymentMethod = activeExtra?.paymentMethod ?? paymentMethod;
  const activeIsPaid = activeExtra?.isPaid ?? isPaid;
  const activeChangeFor = activeExtra?.changeFor ?? changeFor;
  const activeDrinks = activeExtra?.drinks ?? drinks;
  const activeBeverageLinks=activeExtra?(activeExtra.beverageLinks||[]):beverageLinks;
  const setActiveBeverageLinks=(next:BeverageCatalogLink[])=>activeExtra?updateActiveExtra({beverageLinks:next}):setBeverageLinks(next);
  const activeObservation = activeExtra?.observation ?? observation;
  useEffect(() => { if (formIssue?.field === 'address' && activeAddress.trim()) setFormIssue(null); }, [activeAddress, formIssue]);
  const setActiveOrderId = (next: string) => activeExtra ? updateActiveExtra({orderId:next}) : setOrderId(next);
  const setActiveIfoodId = (next: string) => activeExtra ? updateActiveExtra({ifoodId:next}) : setIfoodId(next);
  const setActiveConfirmationCode = (next: string) => activeExtra ? updateActiveExtra({confirmationCode:next}) : setConfirmationCode(next);
  const setActiveCustomerName = (next: string) => activeExtra ? updateActiveExtra({customerName:next}) : setCustomerName(next);
  const setActivePhone = (next: string) => activeExtra ? updateActiveExtra({phone:next}) : setPhone(next);
  const setActiveAddress = (next: string) => {
    if(!activeExtra)setSelectedPlace(null);
    if(!activeExtra)setSelectedAddressNeighborhood('');
    // R52: endereco manual novo nunca herda a localizacao antiga do contato.
    if (activeExtra) return updateActiveExtra(sameAddressPinAnchor(activeAddress,next) ? {address:next} : {address:next,mapsLink:'',neighborhood:''});
    if (!sameAddressPinAnchor(streetAddress,next)) setMapsLink('');
    return setStreetAddress(next);
  };
  const setActiveMapsLink = (next: string) => activeExtra ? updateActiveExtra({mapsLink:next}) : setMapsLink(next);
  const setActiveValue = (next: string) => activeExtra ? updateActiveExtra({customerCharge:next}) : setValue(next);
  const setActiveSubsidy = (next: string) => activeExtra ? updateActiveExtra({subsidy:next}) : setIfoodSubsidy(next);
  const setActivePaymentMethod = (next: Delivery['payment_method']) => {if(origin==='keeta')setKeetaMethodKnown(true);return activeExtra ? updateActiveExtra({paymentMethod:next}) : setPaymentMethod(next);};
  const setActiveIsPaid = (next: boolean) => activeExtra ? updateActiveExtra({isPaid:next}) : setIsPaid(next);
  const setActiveChangeFor = (next: string) => activeExtra ? updateActiveExtra({changeFor:next}) : setChangeFor(next);
  const setActiveDrinks = (next: string) => activeExtra ? updateActiveExtra({drinks:next}) : setDrinks(next);
  const setActiveObservation = (next: string) => activeExtra ? updateActiveExtra({observation:next}) : setObservation(next);
  const ownerIdentityDetected = useMemo(() => hasOwnerIdentity({name: activeCustomerName, phone: activePhone}), [activeCustomerName, activePhone]);
  const ownerIdentityAmongDrafts = useMemo(() => ownerIdentityDetected || hasOwnerIdentity({name: customerName, phone}) || extraIfoodOrders.some((draft) => hasOwnerIdentity({name: draft.customerName, phone: draft.phone})), [ownerIdentityDetected, customerName, phone, extraIfoodOrders]);

  const sameStopSeeded = useRef(false);
  const inboxSeeded = useRef(false);
  const originalInboxLink=useRef<DeliveryInboxLink|null>(null);
  const sameStopSource = useMemo(
    () => deliveries.find((delivery) => delivery.id === sameStopDeliveryId),
    [deliveries, sameStopDeliveryId],
  );
  const customerIdentity = useMemo(() => {
    const normalizeIdentity = (value?: string | null) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
    const query = normalizeIdentity(activeCustomerName);
    if (!query) return null;
    const identityDetails = { address: fulfillmentMode==="delivery"?activeAddress || undefined:undefined, phone: activePhone || undefined };
    // So avaliar evidencias custosas de nomes completos iguais, sem varrer contatos de homonimos em toda tecla.
    const reusable = customers.filter((customer) => normalizeCustomerName(customer.name) === query)
      .map((customer) => ({ customer, evidence: customerIdentityEvidence(customer, activeCustomerName, identityDetails) }))
      .filter((item) => item.evidence.reusable).sort((a,b) => b.evidence.score - a.evidence.score);
    if (reusable.length === 1) return { kind: 'existing' as const, customer: reusable[0].customer, count: 1 };
    if (reusable.length > 1) return { kind: 'multiple' as const, count: reusable.length };
    const sameAddressCandidates = customers.filter((customer) =>
      fulfillmentMode==="delivery" && Boolean(activeAddress) && customerAddresses(customer).some((entry) => sameCustomerIdentityAddress(entry.address, activeAddress)));
    if (sameAddressCandidates.length) return { kind: 'same_address' as const, count: sameAddressCandidates.length };
    return { kind: 'new' as const, count: 0 };
  }, [activeCustomerName, customers, activePhone, selectedCustomerId, activeAddress,fulfillmentMode]);

  useEffect(() => {
    if (!inboxDraftId || !inboxDay || inboxSeeded.current) return;

    const draft = loadInboxDay(inboxDay).drafts.find(
      (item) => item.id === inboxDraftId,
    );

    if (!draft) {
      toast.warning('Rascunho não encontrado na Caixa de Entrada.');
      return;
    }

    inboxSeeded.current = true;
    originalInboxLink.current={dayKey:draft.dayKey,id:draft.id,createdAt:draft.createdAt,source:draft.source};
    setMagicText(draft.rawText);
    // Caixa ja fez o parse; reler exige um segundo toque e pode alterar os dados.
    // O texto bruto continua no leitor recolhido para revisao opcional.
    setIsParserOpen(false);
    inboxParsedRef.current = null;
    const parsed = draft.parsed;
    const draftOrigin: OrderOrigin = draft.source === 'ifood' ? 'ifood' : draft.source === 'food99' ? 'food99' : draft.source === 'keeta' ? 'keeta' : 'loja';
    setOrigin(draftOrigin);setManualCommercialChannel(draft.source==='whatsapp'&&draft.sourceEvidence?'whatsapp':null);
    if(draftOrigin==='loja')directChannelTouched.current=true;
    setKeetaMethodKnown(Boolean(parsed.paymentMethod&&!parsed.paymentReview));
    const defaultMode = defaultMarketplaceFulfillment(marketplaceModes, draftOrigin);
    setFulfillmentMode(defaultMode);
    if (defaultMode === 'external_delivery') setRouteId('');
    // R284: preferência 99Food continua explícita e regressiva: marketplaceModes?.food99 === 'dfl'.
    setOrderId(parsed.orderId || '');
    setIfoodId(draftOrigin === 'ifood' ? (parsed.ifoodId || '') : '');
    setConfirmationCode(draftOrigin === 'ifood' ? (parsed.confirmationCode || '') : '');
    setCustomerName(parsed.customerName || '');
    setSelectedCustomerId('');
    setPhone(formatPhoneInput(parsed.phone || ''));
    setStreetAddress(parsed.address || '');
    setMapsLink(parsed.mapsLink || '');
    const price = parsed.financialReview ? '' : parsed.customerCharge || parsed.value || '';
    setValue(price ? formatCurrencyInput(price.replace(/\D/g, '')) : '');
    setHasIfoodSubsidy(Boolean(parsed.subsidy));
    setIfoodSubsidy(parsed.subsidy ? formatCurrencyInput(parsed.subsidy.replace(/\D/g, '')) : '');
    if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
    setIsPaid(Boolean(parsed.isPaid));
    if(parsed.paymentReview)setIsPaid(false);
    setChangeFor(!parsed.financialReview&&!parsed.cashChangeReview&&parsed.changeFor ? formatCurrencyInput(parsed.changeFor.replace(/\D/g, '')) : '');
    setDrinks(normalizeBeverageList(parsed.drinks || []).join(', '));setBeverageLinks([]);
    setObservation((parsed.observations || []).join(' - '));

    toast.info('Rascunho carregado da Caixa de Entrada', {
      description:
        'Campos reconhecidos já preenchidos. Revise os dados, escolha a rota se necessária e salve.',
    });
  }, [inboxDay, inboxDraftId]);

  useEffect(() => {
    if (!sameStopSource || sameStopSeeded.current) return;
    sameStopSeeded.current = true;
    setOrigin(sameStopSource.origin === 'loja' ? 'loja' : 'ifood');
    setFulfillmentMode(sameStopSource.fulfillment_mode || 'delivery');
    setRouteId(sameStopSource.route_id || '');
    routeSelectionTouched.current = true;
    setStreetAddress(sameStopSource.address_string || '');
    setMapsLink(sameStopSource.maps_link || '');
    // Endereço e rota podem ser reaproveitados; identidade não é inferida.
    setCustomerName('');
    setSelectedCustomerId('');
    setPhone('');
    setObservation('');
    setSameStopIdentityMode('new');
    setIsParserOpen(false);
    toast.info('Nova entrega na mesma parada', {
      description: 'Rota e endereço prontos. Escolha se é o mesmo cliente ou outra pessoa.',
    });
  }, [sameStopSource]);

  useEffect(() => {
    if (fulfillmentMode !== 'delivery' || routeSelectionTouched.current || !hasHydrated) return;
    const remembered = readActiveOperationalRouteId();
    const recommended = recommendRouteForNewDelivery(openRoutes, remembered);
    const selectedRoute = openRoutes.find((route) => route.id === routeId);
    // Um preenchimento automático anterior que saiu à rua não deve prevalecer
    // sobre a rota ainda montando. A escolha manual é preservada via ref.
    if (selectedRoute && !routeStartedAt(selectedRoute)) {
      if (recommended.routeId === routeId) return;
      // Se houver mais de uma opção montando, preservar a seleção válida do formulário.
      if (recommended.reason === 'multiple_assembling') return;
    }
    if (routeId !== recommended.routeId) setRouteId(recommended.routeId);
  }, [fulfillmentMode, openRoutes, routeId, hasHydrated]);

  const formSnapshot=useMemo(()=>({selectionReceipt:selectionReceipt?.id===selectedCustomerId?selectionReceipt:null,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,streetAddress,mapsLink,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,isUrgent,excludeFromReports,drinks,beverageLinks,manualOrderItems,observation,keetaMethodKnown,isParserOpen,selectedCustomerId,selectedCustomerLabel,sameStopIdentityMode,whatsappNoticeRequested,excludeCustomerMetrics,ownerOrderContext,extraIfoodOrders,activeDraftId}),[selectionReceipt,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,streetAddress,mapsLink,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,isUrgent,excludeFromReports,drinks,beverageLinks,manualOrderItems,observation,keetaMethodKnown,isParserOpen,selectedCustomerId,selectedCustomerLabel,sameStopIdentityMode,whatsappNoticeRequested,excludeCustomerMetrics,ownerOrderContext,extraIfoodOrders,activeDraftId]);
  const localDraft=useDeliveryFormDraft({owner:creationOwner,scope:JSON.stringify(['new',inboxDay,inboxDraftId,sameStopDeliveryId,...(requestedRouteId?['route',requestedRouteId]:[])]),enabled:Boolean(creationOwner),value:formSnapshot,revision:()=>null,dirty:draftGuard.dirty,suspended:isSaving||recovery.completed,validate:(v):v is typeof formSnapshot=>validateDeliveryFormFields('new',v),restore:saved=>{
      setMagicText(saved.magicText);
      setOrigin(saved.origin);
      setManualCommercialChannel(saved.manualCommercialChannel);directChannelTouched.current=true;
      setFulfillmentMode(saved.fulfillmentMode);
      setRouteId(saved.routeId);
      setOrderId(saved.orderId);
      setIfoodId(saved.ifoodId);
      setConfirmationCode(saved.confirmationCode);
      setCustomerName(saved.customerName);
      setPhone(saved.phone);
      setTemporaryCustomerId(saved.temporaryCustomerId);
      setSelectedPlace(saved.selectedPlace||null);
      setStreetAddress(saved.streetAddress);
      setMapsLink(saved.mapsLink);
      setSelectedAddressNeighborhood(saved.selectedAddressNeighborhood);
      setValue(saved.value);
      setPaymentMethod(saved.paymentMethod);
      setIsPaid(saved.isPaid);
      setChangeFor(saved.changeFor);
      setSplitEnabled(saved.splitEnabled);
      setSplitCash(saved.splitCash);
      setSplitOther(saved.splitOther);
      setSplitOtherMethod(saved.splitOtherMethod);
      setIfoodSubsidy(saved.ifoodSubsidy);
      setHasIfoodSubsidy(saved.hasIfoodSubsidy);
      setIsUrgent(saved.isUrgent);
      setExcludeFromReports(saved.excludeFromReports);
      setDrinks(saved.drinks);
      setBeverageLinks(saved.beverageLinks);
      setManualOrderItems(saved.manualOrderItems);
      setObservation(saved.observation);
      setKeetaMethodKnown(saved.keetaMethodKnown);
      setIsParserOpen(saved.isParserOpen);
      setSelectionReceipt(saved.selectionReceipt||null);
      setSelectedCustomerId(saved.selectedCustomerId);
      setSelectedCustomerLabel(saved.selectedCustomerLabel);
      setSameStopIdentityMode(saved.sameStopIdentityMode);
      setExcludeCustomerMetrics(saved.excludeCustomerMetrics);
      setOwnerOrderContext(saved.ownerOrderContext);
      setActiveDraftId(saved.activeDraftId);
      setWhatsappNoticeRequested(false);setExtraIfoodOrders(saved.extraIfoodOrders.map(item=>({...item,notifyWhatsapp:false})));
      marketplaceModeTouched.current=true;routeSelectionTouched.current=true;inboxSeeded.current=true;sameStopSeeded.current=true;
      draftGuard.markDirty();
  }});
  formDraftActions.current={discard:localDraft.discardOnLeave,save:localDraft.saveAndLeave,stop:localDraft.stop};

  const formatCurrencyInput = (inputValue: string) => {
    const onlyDigits = inputValue.replace(/\D/g, '');
    if (!onlyDigits) return '';
    const numberValue = parseInt(onlyDigits, 10) / 100;
    return numberValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatPhoneInput = (val: string) => formatBrazilPhone(val);

  const normalizeMatchText = (value?: string | null) =>
    (value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const resolveParsedRoute = (routeNumber: string, motoboyHint: string) => {
    const normalizedMotoboy = normalizeMatchText(motoboyHint);
    const hasRouteNumber = Boolean(routeNumber);
    const hasMotoboy = Boolean(normalizedMotoboy);

    if (!hasRouteNumber && !hasMotoboy) {
      return { routeId: '', candidates: [] as typeof openRoutes };
    }

    const candidates = openRoutes.filter((route) => {
      if(routeStartedAt(route))return false;
      const routeName = normalizeMatchText(route.name);
      const motoboyName = normalizeMatchText(route.motoboy_name);

      const numberMatches =
        !hasRouteNumber ||
        new RegExp(`(?:^|\\s)${routeNumber}(?:\\s|$)`).test(routeName);

      const motoboyMatches =
        !hasMotoboy ||
        motoboyName === normalizedMotoboy ||
        motoboyName.includes(normalizedMotoboy) ||
        normalizedMotoboy.includes(motoboyName);

      return numberMatches && motoboyMatches;
    });

    return {
      routeId: candidates.length === 1 ? candidates[0].id : '',
      candidates,
    };
  };

  const handleExecuteMagicParse = async () => {
    setActiveDraftId('primary');
    if (!magicText.trim()) { toast.error('Cole o texto do pedido antes de processar.'); return; }
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    const parsedOrders = inboxParsedRef.current
      ? [inboxParsedRef.current]
      : parseMarketplaceOrders(origin,magicText,{knownNeighborhoods});
    inboxParsedRef.current = null; const parsed=parsedOrders[0]; const identified:string[]=[];
    if (!parsed) {toast.error('Não foi possível separar o texto com segurança.',{description:'Confira a plataforma, o tamanho e os números dos pedidos. O texto foi preservado.'});return}
    if((orderId.trim()&&parsed.orderId&&orderId.trim()!==parsed.orderId)||(origin==='ifood'&&ifoodId.trim()&&parsed.ifoodId&&ifoodId.trim()!==parsed.ifoodId)){
      toast.warning('Este texto pertence a outro pedido.',{description:'Abra um novo cadastro ou limpe os números do pedido atual antes de substituir os dados.'});return;
    }
    if(parsed.identityReview){toast.warning('Mais de uma identidade no texto. Os dados existentes foram preservados.');return;}
    if([[customerName,parsed.customerName],[phone,parsed.phone],[streetAddress,parsed.address],[mapsLink,parsed.mapsLink]].some(([a,b])=>a?.trim()&&b?.trim()&&a.trim().toLocaleLowerCase('pt-BR')!==b.trim().toLocaleLowerCase('pt-BR'))){toast.warning('O texto diverge de dados preenchidos.',{description:'Revise os campos existentes antes de aplicar a leitura. Nenhum dado foi substituído.'});return;}
    if(parsed.orderId){setOrderId(parsed.orderId);identified.push(`Nº #${parsed.orderId}`)}
    if(!isFood99 && !isKeeta && parsed.ifoodId){setIfoodId(parsed.ifoodId);identified.push(`ID ${parsed.ifoodId}`)}
    if(!isFood99 && !isKeeta && parsed.confirmationCode){setConfirmationCode(parsed.confirmationCode);identified.push(`Cód. ${parsed.confirmationCode}`)}
    if(parsed.customerName){
      setCustomerName(parsed.customerName);
      const normalizedParsedName=parsed.customerName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim();
      const matchedCustomers=customers.filter(customer=>customer.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim()===normalizedParsedName);
      const matchedCustomer=matchedCustomers.length===1?matchedCustomers[0]:undefined;
      const provenCustomer = matchedCustomer && customerIdentityEvidence(matchedCustomer, parsed.customerName, { address: parsed.address, phone: parsed.phone }).reusable ? matchedCustomer : undefined;
      setSelectedCustomerId(provenCustomer?.id || '');setSelectedCustomerLabel(provenCustomer?.name||'');
      if(provenCustomer){
        if(!parsed.phone&&provenCustomer.phone)setPhone(formatPhoneInput(provenCustomer.phone));
        if(!parsed.mapsLink&&provenCustomer.maps_link)setMapsLink(provenCustomer.maps_link);
        if(!parsed.address&&provenCustomer.address)setStreetAddress(provenCustomer.address);
        identified.push('Cliente vinculado');
      }else{
        identified.push('Cliente');
      }
    }
    if(parsed.phone){setPhone(formatPhoneInput(parsed.phone));identified.push('Zap')}
    if(parsed.address){setStreetAddress(parsed.address);identified.push('Endereço')}
    if(parsed.mapsLink){setMapsLink(parsed.mapsLink);identified.push('Link Maps')}
    if(parsed.paymentReview){if(isKeeta)setKeetaMethodKnown(false);toast.warning('Pagamento contraditório. Confira o estado antes de salvar.');}
    if(parsed.paymentMethod&&!parsed.paymentReview){setPaymentMethod(parsed.paymentMethod);setIsPaid(parsed.isPaid&&!parsed.paymentReview);if(parsed.paymentMethod!=='dinheiro'||parsed.isPaid)setChangeFor('');identified.push(parsed.isPaid&&!parsed.paymentReview?'Pago no app':'Pagamento')}
    else if (isKeeta&&!parsed.paymentReview&&parsed.isPaid) setIsPaid(true);
    if (isKeeta&&parsed.paymentMethod&&!parsed.paymentReview) setKeetaMethodKnown(true);
    const charge=parsed.customerCharge||parsed.value;
    if(charge&&!parsed.financialReview){setValue(formatCurrencyInput(charge.replace(/\D/g,'')));identified.push(`Cobrança R$ ${charge}`)}
    if(parsed.financialReview){toast.warning('Confira a composição financeira.',{description:'Valores ambíguos; a cobrança já preenchida foi preservada.'});}
    if(parsed.subsidy){setHasIfoodSubsidy(true);setIfoodSubsidy(formatCurrencyInput(parsed.subsidy.replace(/\D/g,'')));identified.push(`Cupom R$ ${parsed.subsidy}`)}else{setHasIfoodSubsidy(false);setIfoodSubsidy('')}
    if ('cashChangeReview' in parsed && parsed.cashChangeReview) {toast.warning('Confira o troco: valor entregue menor que a cobrança.');}
    else if(parsed.changeFor){setChangeFor(formatCurrencyInput(parsed.changeFor.replace(/\D/g,'')));identified.push(`Troco p/ ${parsed.changeFor}`)}
    if(parsed.drinks.length){setDrinks(normalizeBeverageList(parsed.drinks).join(', '));setBeverageLinks([]);identified.push('Bebidas')}
    if(parsed.observations.length){setObservation(current=>{const incoming=parsed.observations.join(' - ');return current&&!current.includes(incoming)?`${current} - ${incoming}`:current||incoming});identified.push('Obs')}
    const routeResolution=resolveParsedRoute(parsed.routeNumber,parsed.motoboyHint);if(routeResolution.routeId&&!routeSelectionTouched.current){setRouteId(routeResolution.routeId);identified.push(`Rota ${routeResolution.candidates[0].name}`)}
    if(parsedOrders.length>1){setExtraIfoodOrders(parsedOrders.slice(1).map((item,index)=>({id:`extra-${Date.now()}-${index}-${Math.random().toString(36).slice(2,6)}`,orderId:item.orderId,ifoodId:item.ifoodId,confirmationCode:item.confirmationCode,customerName:item.customerName,customerCharge:item.financialReview?'':item.customerCharge||item.value||'',subsidy:item.subsidy,paymentMethod:item.paymentMethod||'dinheiro',isPaid:item.isPaid,changeFor:item.changeFor?formatCurrencyInput(item.changeFor.replace(/\D/g,'')):'',address:item.address,phone:item.phone||'',mapsLink:item.mapsLink||'',drinks:normalizeBeverageList(item.drinks).join(', '),observation:item.observations.join(' - '),notifyWhatsapp:false})));identified.push(`${parsedOrders.length} ${parsedOrders.length===1?'pedido reconhecido':'pedidos reconhecidos'}`)}else setExtraIfoodOrders([]);
    if(!identified.length){toast.error('Nenhum dado reconhecido no texto.');return}
    if(Capacitor.isNativePlatform())void Haptics.impact({style:ImpactStyle.Heavy}).catch(()=>undefined);
    const parseQuality=assessContextualParseQuality(parsedOrders,origin,fulfillmentMode);
    const qualitySummary=parseQuality.review>0
      ? `${parseQuality.complete} prontos · ${parseQuality.review} para revisar`
      : `${parseQuality.complete} ${parseQuality.complete===1?'pedido reconhecido':'pedidos reconhecidos'} · tudo certo`;

    if(parseQuality.review>0){
      toast.warning('Importação concluída com revisão necessária.',{
        description:qualitySummary,
        duration:6000
      });
    }else{
      toast.success(parsedOrders.length>1?'Pedidos reconhecidos.':'Pedido reconhecido.',{
        description:qualitySummary,
        duration:4500
      });
    }
    if(parseQuality.review===0 && !parsedOrders.some(item=>'cashChangeReview' in item && item.cashChangeReview)){setMagicText('');setIsParserOpen(false)}else{setIsParserOpen(true)}
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setMagicText(text);
        toast.info('Texto colado. Revise e toque em "Ler pedido e preencher campos".');
      }
    } catch {
      toast.error('Cole o texto manualmente na caixa.');
    }
  };

  const addressReference = splitAddressReference(activeAddress);
  const addressAudit = useMemo(() => {
    const coords = extractCoordinatesFromUrl(activeMapsLink);
    if (coords || (activeMapsLink && activeMapsLink.includes('http'))) {
      return {
        status: 'precise' as const,
        title: 'Link do Maps vinculado',
        desc: 'A entrega possui uma referência direta do Google Maps.'
      };
    }
    const liveAddressQuality = auditOperationalAddress(
      activeAddress,
      { knownNeighborhoods },
    );
    const hasNumber = !liveAddressQuality.issues.includes('missing-house-number');
    if (activeAddress.trim().length > 3 && hasNumber && !liveAddressQuality.needsReview) {
      return {
        status: 'good' as const,
        title: 'Rua e número informados',
        desc: 'Confira o bairro ou vincule um link do Maps quando houver dúvida.'
      };
    }
    if (activeAddress.trim().length > 0 && !hasNumber) {
      return {
        status: 'warning' as const,
        title: 'Atenção: Sem Número!',
        desc: 'Cole o link do Maps para evitar erros de rota.'
      };
    }
    return null;
  }, [activeAddress, activeMapsLink, knownNeighborhoods]);

  const handleCustomerSelect = (c: Customer, typedQuery?: string,destination?:CustomerDestinationChoice) => {
    setPendingPlaceDestination(destination);
    if (destination||customerPhones(c).length > 0 || (fulfillmentMode==="delivery"&&customerAddresses(c).length > 0)) { setPendingContactCustomer(c); return; }
    applyCustomerSelection(c,undefined,undefined,typedQuery);
  };
  const applyCustomerSelection = (c:Customer, chosenPhone?:CustomerPhone, chosenAddress?:CustomerAddress, typedQuery?:string) => {
    // Escolha no autocomplete nao autoriza sobrescrever rua, telefone ou nome copiados do iFood.
    if (origin === 'ifood' && (
      normalizeCustomerName(c.name) !== normalizeCustomerName(activeCustomerName) ||
      !sameCustomerIdentityAddress(chosenAddress?.address || c.address, activeAddress)
    )) {
      toast.warning('Cliente diferente do pedido iFood. Nome e endereço completos devem coincidir.');
      return false;
    }
    const before={neighborhood:activeExtra?activeExtra.neighborhood||"":selectedAddressNeighborhood,
      name: typedQuery || activeCustomerName,
      phone: activePhone, address: activeAddress, mapsLink: activeMapsLink,
      observation: activeObservation,
    };
    if(!activeExtra)setSelectedCustomerLabel(c.name);
    if (!activeExtra) setSelectedCustomerId(c.id);else updateActiveExtra({selectedCustomerId:c.id});
    setActiveCustomerName(c.name);
    const address=chosenAddress?.address||c.address;
    if (fulfillmentMode==="delivery"&&address) setActiveAddress(address);
    if(fulfillmentMode==="delivery"&&!activeExtra&&chosenAddress?.neighborhood)setSelectedAddressNeighborhood(chosenAddress.neighborhood);
    const phone=chosenPhone?.number||c.phone;
    if (phone) setActivePhone(formatPhoneInput(phone));
    // EN02: só a informação do DESTINO escolhido pré-preenche o pedido. A observação permanente
    // do cliente e as de outros endereços/pedidos nunca são copiadas para o pedido.
    const destinationNote=addressNoteDefault(c,fulfillmentMode==='delivery'?(chosenAddress??customerAddresses(c).find(item=>item.address===address))?.id:undefined);
    // Trocar de destino substitui a nota que o sistema pôs para o destino anterior; texto digitado é preservado.
    const previousReceipt=activeExtra?activeExtra.selectionReceipt:selectionReceipt;
    const autoFilledObservation=!!previousReceipt&&previousReceipt.applied.observation!==previousReceipt.before.observation&&activeObservation===previousReceipt.applied.observation;
    const nextObservation=!activeObservation.trim()?(destinationNote||activeObservation):autoFilledObservation?(destinationNote||previousReceipt!.before.observation):activeObservation;
    if (nextObservation!==activeObservation) setActiveObservation(nextObservation);
    // A escolha de outro destino nunca herda coordenadas do endereco padrao.
    const mapsLink=chosenAddress ? (chosenAddress.maps_link || '') : (c.maps_link || '');
    if(fulfillmentMode==='delivery')setActiveMapsLink(mapsLink || '');
    // Geolocalizacao anterior nao pode ser reutilizada em outro endereco.
    // A confirmação pertence ao pedido, nunca deve vir automaticamente de outro pedido.
    if(!activeExtra)setSelectedPlace(null);
    const neighborhood=fulfillmentMode==='delivery'?(chosenAddress?.neighborhood||''):before.neighborhood;
    const receipt:SelectionReceipt={id:c.id,before,applied:{
      name:c.name,neighborhood,phone:phone?formatPhoneInput(phone):activePhone,
      address:fulfillmentMode==='delivery'&&address?address:activeAddress,
      mapsLink:fulfillmentMode==='delivery'?mapsLink||'':activeMapsLink,
      observation:nextObservation
    }};
    if(activeExtra)updateActiveExtra({selectionReceipt:receipt,neighborhood});
    else {setSelectionReceipt(receipt);setSelectedAddressNeighborhood(neighborhood);}

    return true;
  };

  const parseMoney = (input:string) => { const parsed=Number(input.replace(/\./g,'').replace(',','.')); return Number.isFinite(parsed)?parsed:0; };

  const showFormIssue = (field: DeliveryFormField, message: string) => {
    setFormIssue({ field, message });
    if (field === 'route') setIsRouteDropdownOpen(true);
    // O toast operacional já faz a vibração de erro no Android: não duplicar.
    toast.error(message, { description: 'Campo destacado. Seus dados não foram apagados.' });
    window.requestAnimationFrame(() => focusDeliveryIssue(field));
  };

  const splitParts = (): DeliveryPaymentPart[] => [
    { method: 'dinheiro', amountCents: toPaymentCents(parseMoney(splitCash)) ?? -1 },
    { method: splitOtherMethod, amountCents: toPaymentCents(parseMoney(splitOther)) ?? -1 },
  ];
  const splitReview = () => reviewDeliveryPaymentSplit(parseMoney(value), splitParts());
  const splitAllowed = !activeExtra && extraIfoodOrders.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalidPhoneDraft=[{id:'primary',phone},...extraIfoodOrders].find(item=>item.phone.trim()&&!explicitBrazilPhone(item.phone));
    if(invalidPhoneDraft){setActiveDraftId(invalidPhoneDraft.id);toast.error('Confira o telefone: informe DDD e número completo, sem dígitos extras.');return;}
    if(isSyncing && !hasHydrated){toast.info('Aguarde a atualização dos clientes terminar.',{description:'Aguarde a hidratação inicial dos cadastros antes de salvar.'});return}
    // Com dados locais hidratados, sync em segundo plano nao deve bloquear o cadastro.
    // A identidade ainda e revalidada em findOrCreateCustomer antes do Firestore.
    const requiredIssue = firstRequiredDeliveryIssue({ fulfillmentMode, routeId, address: activeAddress, value: activeValue });
    if (requiredIssue) { showFormIssue(requiredIssue.field, requiredIssue.message); return; }
    // Somente a submissão explícita, com a opção visível marcada, autoriza o
    // destinatário deste snapshot. Nenhuma preferência isolada dispara mensagens.
    const consentRecipientKey = manualOrderConsentAtSave({phone, customerName, origin, orderId, fulfillmentMode, extraOrders: extraIfoodOrders.length, requested: whatsappNoticeRequested, submitted: true,allowExternalKitchen:true});
    const notifyWhatsapp = Boolean(consentRecipientKey);
    if (noticeSelected && !notifyWhatsapp) {
      toast.warning('Informe o nome do cliente autorizado ou desmarque o WhatsApp.');
      return;
    }
    setFormIssue(null);
    if (splitEnabled && !platformManaged) {
      if (!splitAllowed) { toast.error('Pagamento dividido exige um pedido por vez. Separe os pedidos iFood para cadastrar.'); return; }
      const review = splitReview();
      if (!review.valid) { showFormIssue('value', review.errors[0] || 'Revise a divisao do pagamento.'); return; }
    }
    if(origin==='food99'&&!/^(?:\d{4}|\d{6})$/.test(orderId)){showFormIssue('order', 'Informe o número de 4 ou 6 dígitos do pedido 99Food.');return}
    if(origin==='keeta'&&!isKeetaCommercialId(orderId)){showFormIssue('order','Informe o número comercial do pedido Keeta (3 a 40 caracteres).');return}
    // Keeta pode usar rota DFL quando escolhida; os mesmos guards de rota/endereço valem para todos os canais.
    if(origin==='keeta'&&!keetaMethodKnown&&!splitEnabled&&!platformManaged){toast.warning('Escolha a forma de pagamento identificada no pedido.');return}
    if(fulfillmentMode==='delivery'&&!openRoutes.some(route=>route.id===routeId)){showFormIssue('route','Escolha uma das rotas disponíveis para esta entrega.');return}
    if(fulfillmentMode==='delivery'&&!useAppStore.getState().routes.some(route=>route.id===routeId&&route.status==='aberta'&&routeOperationalDateKey(route)===todayDateKey&&(!routeStartedAt(route)||routeSelectionTouched.current))){showFormIssue('route','A situação da rota mudou. Confira a rota e selecione novamente.');return}
    const drafts=origin==='ifood'?[{id:'primary',neighborhood:selectedAddressNeighborhood,selectedCustomerId,orderId,ifoodId,confirmationCode,customerName,customerCharge:value,subsidy:hasIfoodSubsidy?ifoodSubsidy:'',paymentMethod,isPaid,changeFor,address:streetAddress,phone,mapsLink,drinks,beverageLinks,observation,notifyWhatsapp},...extraIfoodOrders]:[];
    if (origin === 'ifood') {
      if(drafts.length>1&&fulfillmentMode==='delivery'){
        const incomplete=drafts.find(d=>!d.address.trim());
        if(incomplete){setActiveDraftId(incomplete.id);showFormIssue('address','Confira o endereço deste pedido individualmente.');return;}
      }
      if(drafts.length>1){const incomplete=drafts.find(d=>!d.customerName.trim());if(incomplete){setActiveDraftId(incomplete.id);toast.error('Informe o cliente deste pedido individualmente.');return;}}
      const issue = firstMultiOrderIssue(drafts);
      if (issue) {
        setActiveDraftId(issue.id);
        const messages = {
          order_required: 'Informe o número deste pedido.',
          duplicate_order: 'Número repetido: cada pedido precisa de um número diferente.',
          duplicate_ifood_id: 'ID iFood repetido entre os pedidos.',
          invalid_ifood_id: 'O ID iFood deve ter exatamente oito dígitos.',
          invalid_confirmation: 'O código de confirmação precisa ter quatro dígitos.',
          charge_required: 'Informe o valor individual deste pedido.',
        } as const;
        showFormIssue(issue.kind === 'charge_required' ? 'value' : 'order', messages[issue.kind]);
        return;
      }
    }
    // R68 FIX1: aviso antecipado apenas para identidade forte iFood JA carregada.
    // Nao inferir duplicidade pelo numero curto, que pode se repetir em outros dias.
    if (origin === 'ifood') {
      const knownIfoodIds = new Set(deliveries.filter(item => item.origin === 'ifood')
        .map(item => String(item.ifood_id || '').replace(/\D/g, ''))
        .filter(Boolean));
      const existingIfood = drafts.find(item => {
        const normalizedId = String(item.ifoodId || '').replace(/\D/g, '');
        return normalizedId.length === 8 && knownIfoodIds.has(normalizedId);
      });
      if (existingIfood) {
        setActiveDraftId(existingIfood.id);
        showFormIssue('order', 'Este ID iFood já foi cadastrado. Confira a lista de pedidos e abra o existente.');
        return;
      }
    }
    if(ownerIdentityAmongDrafts&&!ownerOrderContext){toast.error('Classifique este pedido no seu nome.',{description:'Informe se é teste, pedido real provisório ou retirada real na loja.'});return}
    if (submitFlight.current) return;
    let submittedDraftLink: ReturnType<typeof localDraft.persist>;
    try { recovery.assertAvailable(); submittedDraftLink=localDraft.persist(true); } catch { toast.warning('Confira a tentativa anterior e o armazenamento deste aparelho antes de salvar.'); return; }
    submitFlight.current = true;
    setIsSaving(true);
    setSlowDeliveryConfirmation(false);
    deliveryConfirmationTimer.current = setTimeout(() => setSlowDeliveryConfirmation(true), 1400);
    const r227SubmitStartedAt = Date.now();
    // R305: a etapa precisa sobreviver ao catch sem incluir dados do cliente.
    let registrationStage: 'preparacao' | 'cliente' | 'pedido' | 'finalizacao' = 'preparacao';
    let pendingAttempt:StoredDeliveryAttempt|undefined;
    try{
      // A known financial admission failure must not reserve a creation or
      // write a customer first. Keep the original form; the store still
      // enforces the authoritative check at the actual write boundary.
      if(platformManaged){
        try{await assertNewFinancialEncodingAuthorized();}
        catch{
          toast.warning('Cadastro pela plataforma temporariamente indisponível.',{description:submittedDraftLink?'Seu rascunho foi preservado. A autorização financeira precisa ser concluída antes de registrar este pedido.':'Confira a autorização financeira antes de registrar este pedido.',duration:7000});
          return;
        }
        if(!recovery.accountCurrent())return;
      }
      const normalizedAddress=fulfillmentMode==='delivery'?(selectedAddressNeighborhood ? canonicalizeOperationalAddress(streetAddress,selectedAddressNeighborhood) : canonicalizeOperationalAddress(streetAddress)):{address:'',neighborhood:undefined,phone:undefined,observations:[] as string[]};
      const placeSelection=fulfillmentMode==='delivery'&&origin!=='ifood'?selectedPlace:null;
      if(placeSelection&&(placeSelection.customerId!==selectedCustomerId||placeSelection.addressSnapshot!==streetAddress))throw Error('Confira o destino selecionado novamente antes de salvar.');
      const cleanStreet=fulfillmentMode==='delivery'?(placeSelection?.addressSnapshot||normalizedAddress.address):'';
      const addressQuality=fulfillmentMode==='delivery'
        ? auditOperationalAddress(streetAddress,{
            fallbackNeighborhood: normalizedAddress.neighborhood,
            knownNeighborhoods,
          })
        : null;
      const rawPhone=explicitBrazilPhone(phone)||explicitBrazilPhone(normalizedAddress.phone)||'';
      const cleanObservation=Array.from(new Set([observation.trim(),...normalizedAddress.observations].filter(Boolean))).join(' - ');

      if(addressQuality?.needsReview){
        toast.warning(addressQuality.label||'Confira o endereço',{
          description:`${addressQuality.description||'Revise os dados antes da saída.'} O pedido será salvo e ficará sinalizado no card.`,
          duration:5200,
        });
      }
      // R227: endereço navegável imediatamente; geocodificação remota não segura o cadastro.
      const resolvedMapsLink=fulfillmentMode==='delivery' ? deliverySearchMapLink(cleanStreet, mapsLink) : mapsLink.trim();
      const now=new Date().toISOString();
      const sameAddressSource = fulfillmentMode === 'delivery'
        ? deliveries.find((candidate) =>
            candidate.route_id === routeId &&
            candidate.id !== sameStopSource?.id &&
            !candidate.operational_dismissed_at &&
            !isCancelledSiteDelivery(candidate) &&
            sameCustomerAddress(candidate.address_string, cleanStreet),
          )
        : undefined;
      // R52: reutilizar grupo fisico SOMENTE se o endereco permaneceu igual.
      const stopSource = sameStopSource && !isCancelledSiteDelivery(sameStopSource) && sameCustomerAddress(sameStopSource.address_string,cleanStreet)
        ? sameStopSource : sameAddressSource;
      const shouldGroupStop = Boolean(stopSource);
      const stopGroupId = stopSource?.stop_group_id ||
        (shouldGroupStop
          ? `stop-${stopSource?.id || Date.now()}-${stopSource ? 'linked' : Math.random().toString(36).slice(2, 7)}`
          : undefined);

      if(origin==='ifood'){
        const deliveriesToCreate:Delivery[]=[];
        const stopGroups=new Map<string,string>();
        const batchAddresses=drafts.map((draft,index)=>{
          const normalized=fulfillmentMode==='delivery'
            ? canonicalizeOperationalAddress(draft.address,draft.neighborhood)
            : {address:'',phone:undefined};
          const address=index===0?cleanStreet:normalized.address;
          return {address,phone:normalized.phone,key:address.trim().toLocaleLowerCase('pt-BR')};
        });
        const stopKey=stopSource?.address_string?.trim().toLocaleLowerCase('pt-BR');
        for(let index=0;index<drafts.length;index+=1){const draft=drafts[index];const draftName=draft.customerName.trim();const charge=Math.max(0,parseMoney(draft.customerCharge||'0'));const subsidy=Math.max(0,parseMoney(draft.subsidy||''));const draftNormalized=batchAddresses[index];const draftAddress=draftNormalized.address;const draftPhone=explicitBrazilPhone(draft.phone)||explicitBrazilPhone(draftNormalized.phone)||'';const draftMaps=(draft.mapsLink||'').trim()||(index===0?resolvedMapsLink:'');const addressKey=draftNormalized.key;
          let draftStopGroupId=stopSource&&(drafts.length===1||stopKey===addressKey)&&sameCustomerAddress(stopSource.address_string,draftAddress)?stopGroupId:undefined;
          if(fulfillmentMode==='delivery'&&addressKey&&drafts.length>1){const sameAddressCount=batchAddresses.filter(item=>item.key===addressKey).length;if(sameAddressCount>1){draftStopGroupId=stopGroups.get(addressKey)||draftStopGroupId||`stop-${Date.now()}-${stopGroups.size}-${Math.random().toString(36).slice(2,7)}`;stopGroups.set(addressKey,draftStopGroupId)}}let customerId='';if(draftName){const r228r3CustomerAt = Date.now(); try {customerId=await findOrCreateCustomer(draftName,{address:fulfillmentMode==='delivery'?draftAddress:undefined,phone:draftPhone||undefined,mapsLink:fulfillmentMode==='delivery'?draftMaps:undefined,confirmationCode:draft.confirmationCode||undefined,observation:(index===0?cleanObservation:draft.observation.trim())||undefined,origin,preferredCustomerId:index===0?selectedCustomerId||undefined:draft.selectedCustomerId||undefined,temporaryCustomerId:index===0&&temporaryCustomerId&&temporaryCustomerId===selectedCustomerId?temporaryCustomerId:undefined}); recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'confirmed'); } catch(customerError) {recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'failed');throw customerError;}}
          // Use the same R201 identity that the store confirms; messaging must address that document.
          deliveriesToCreate.push({id:deliveryImportDocumentId({origin,order_id:draft.orderId||undefined,ifood_id:draft.ifoodId||undefined,created_at:now}) ?? createManualDeliveryId(),route_id:fulfillmentMode==='delivery'?routeId:'',fulfillment_mode:fulfillmentMode,logistics_provider:fulfillmentMode==='external_delivery'?'ifood':'dfl',...(fulfillmentMode==='pickup'?{logistics_provider:'customer' as const}:{}),stop_group_id:draftStopGroupId,origin,order_id:draft.orderId||undefined,ifood_id:draft.ifoodId||undefined,confirmation_code:draft.confirmationCode||undefined,customer_id:customerId,...(index===0&&placeSelection?{selected_place:placeSelection}:{}),customer_name:draftName||undefined,exclude_from_reports:excludeFromReports,exclude_customer_metrics:excludeCustomerMetrics||fulfillmentMode==='counter'||(fulfillmentMode==='pickup'&&!draftName),value:charge+subsidy,customer_charge:charge,ifood_subsidy:subsidy>0?subsidy:undefined,is_urgent:fulfillmentMode==='delivery'&&isUrgent,...(platformManaged?platformPaymentRecord():{is_paid:draft.isPaid,payment_method:splitEnabled?'dinheiro' as const:draft.paymentMethod,payment_splits:splitEnabled?splitParts():undefined,payment_state:splitEnabled?'collect_on_delivery' as const:paymentStateForInput(draft.paymentMethod,draft.isPaid),change_for:splitEnabled?undefined:draft.paymentMethod==='dinheiro'&&!draft.isPaid&&draft.changeFor?parseMoney(draft.changeFor):undefined}),address_string:fulfillmentMode==='delivery'?draftAddress:'',maps_link:fulfillmentMode==='delivery'?draftMaps:'',phone:draftPhone||undefined,notify_whatsapp:drafts.length===1&&draft.notifyWhatsapp,manual_contact_revision:'bot-v1-'+crypto.randomUUID(),manual_messaging_opt_in_v1:drafts.length===1&&draft.notifyWhatsapp&&(fulfillmentMode==='delivery'||fulfillmentMode==='pickup'||fulfillmentMode==='external_delivery'),observation:(index===0?cleanObservation:draft.observation.trim())||undefined,drinks:draft.drinks,drinks_catalog_links:reconcileBeverageCatalogLinks(draft.drinks,draft.beverageLinks),createdAt:now,created_at:now,updated_at:now});
          if(ownerOrderContext && hasOwnerIdentity({name:draftName,phone:draftPhone})) Object.assign(deliveriesToCreate[deliveriesToCreate.length-1],ownerContextFlags(ownerOrderContext));
        }
        const r228r3ConfirmAt = Date.now();
        registrationStage='pedido';
        try {
          pendingAttempt=recovery.reserve(deliveriesToCreate,submittedDraftLink,originalInboxLink.current);
          await addDeliveries(deliveriesToCreate);
          if(!recovery.accountCurrent())return;
          recordActionLatency('delivery_form_confirm', Date.now() - r228r3ConfirmAt, 'confirmed', deliveriesToCreate.length);
        } catch (confirmError) {
          recordActionLatency('delivery_form_confirm', Date.now() - r228r3ConfirmAt, 'failed', deliveriesToCreate.length);
          throw confirmError;
        }
        registrationStage='finalizacao';
        if(drafts.length===1 && notifyWhatsapp && fulfillmentMode==='pickup') {
          void kickManualPickup(deliveriesToCreate[0].id,'created').then(result=>{
            if(result.status==='off')toast.info('Autorização salva; avisos de retirada da plataforma aguardam ativação.');
            else if(result.status==='failed')toast.warning('Pedido salvo; aviso sem confirmação.');
          }).catch(()=>toast.warning('Pedido salvo; aviso sem confirmação.'));
        }
        if(drafts.length===1 && notifyWhatsapp && fulfillmentMode==='delivery') {
          void kickManualCreated(deliveriesToCreate[0].id).catch(() => toast.warning('Pedido salvo; acompanhamento sem confirmação de envio.'));
        }
        toast.success(drafts.length>1?`${drafts.length} ${drafts.length===1?'pedido cadastrado':'pedidos cadastrados'} nos endereços conferidos.`:'Entrega cadastrada com sucesso!');
      }else{
        const customerAddress=fulfillmentMode==='pickup'?'':fulfillmentMode==='delivery'?cleanStreet:streetAddress.trim();
        let customerId=placeSelection?.customerId||'';if(!placeSelection&&customerName.trim()){registrationStage='cliente';const r228r3CustomerAt=Date.now();try {customerId=await findOrCreateCustomer(customerName,{address:customerAddress||undefined,phone:rawPhone||undefined,mapsLink:fulfillmentMode==='pickup'?undefined:mapsLink.trim()||undefined,observation:cleanObservation||undefined,origin,preferredCustomerId:selectedCustomerId||undefined,temporaryCustomerId:temporaryCustomerId===selectedCustomerId?temporaryCustomerId||undefined:undefined});recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'confirmed');}catch(customerError){recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'failed');throw customerError;}}
        const cleanValue=parseMoney(value);const subsidy=origin==='food99'&&hasIfoodSubsidy?Math.max(0,parseMoney(ifoodSubsidy)):0;const r228r3ConfirmAt = Date.now();const manualDeliveryId = deliveryImportDocumentId({origin,order_id:(origin==='food99'||origin==='keeta')?orderId:undefined,created_at:now}) ?? createManualDeliveryId();registrationStage='pedido';try {const deliveryToCreate:Delivery={id:manualDeliveryId,route_id:fulfillmentMode==='delivery'?routeId:'',fulfillment_mode:fulfillmentMode,logistics_provider:fulfillmentMode==='delivery'?'dfl':origin==='keeta'?'keeta':origin==='food99'?'food99':'customer',...(fulfillmentMode==='pickup'?{logistics_provider:'customer' as const}:{}),stop_group_id:stopGroupId,origin,...(origin==='loja'&&manualCommercialChannel==='whatsapp'?{manual_commercial_channel:'whatsapp' as const}:{}),order_id:(origin==='food99'||origin==='keeta')?orderId:undefined,customer_id:customerId,...(placeSelection?{selected_place:placeSelection}:{}),customer_name:customerName.trim()||undefined,exclude_from_reports:excludeFromReports,exclude_customer_metrics:excludeCustomerMetrics||fulfillmentMode==='counter'||(fulfillmentMode==='pickup'&&!customerName.trim()),...(ownerOrderContext?ownerContextFlags(ownerOrderContext):{}),value:cleanValue+subsidy,customer_charge:cleanValue,ifood_subsidy:subsidy||undefined,is_urgent:fulfillmentMode==='delivery'?isUrgent:false,...(platformManaged?platformPaymentRecord():{is_paid:isPaid,payment_method:splitEnabled?'dinheiro' as const:paymentMethod,payment_splits:splitEnabled?splitParts():undefined,payment_state:splitEnabled?'collect_on_delivery' as const:paymentStateForInput(paymentMethod,isPaid),change_for:splitEnabled?undefined:paymentMethod==='dinheiro'&&!isPaid&&changeFor?parseMoney(changeFor):undefined}),address_string:customerAddress,maps_link:fulfillmentMode==='pickup'?'':mapsLink.trim()||resolvedMapsLink,phone:rawPhone||undefined,notify_whatsapp:notifyWhatsapp,manual_order_items:origin==='loja'?(manualOrderItems.trim().slice(0,180)||undefined):undefined,manual_contact_revision:'bot-v1-'+crypto.randomUUID(),manual_messaging_opt_in_v1: notifyWhatsapp && origin === 'loja' && fulfillmentMode === 'delivery' || (notifyWhatsapp && origin === 'loja' && fulfillmentMode === 'pickup') || (notifyWhatsapp && origin !== 'loja' && (fulfillmentMode === 'delivery' || fulfillmentMode === 'pickup'||fulfillmentMode==='external_delivery')),observation:cleanObservation||undefined,drinks,drinks_catalog_links:reconcileBeverageCatalogLinks(drinks,beverageLinks),createdAt:now,created_at:now,updated_at:now};pendingAttempt=recovery.reserve([deliveryToCreate],submittedDraftLink,originalInboxLink.current);await addDelivery(deliveryToCreate);if(!recovery.accountCurrent())return;recordActionLatency('delivery_form_confirm',Date.now()-r228r3ConfirmAt,'confirmed');}catch(confirmError){recordActionLatency('delivery_form_confirm',Date.now()-r228r3ConfirmAt,'failed');throw confirmError;}registrationStage='finalizacao';toast.success(origin==='keeta'?`Pedido Keeta cadastrado ${fulfillmentMode==='delivery'?'na rota DFL.':'com entrega parceira.'}`:origin==='food99'?`Pedido 99Food cadastrado ${fulfillmentMode==='delivery'?'na rota DFL.':'com entrega parceira.'}`:stopGroupId?'Entrega adicionada à parada existente.':'Entrega cadastrada com sucesso!');
        // MSG-M1: o pedido foi confirmado antes de chamar a ponte. Nunca desfazer a venda por falha de WhatsApp.
        if (notifyWhatsapp && fulfillmentMode === 'pickup') {
          // R301: pedido já salvo. Aviso v2 da retirada possui gate canário independente.
          // Timeout = resultado incerto; nenhum reenvio automático.
          void kickManualPickup(manualDeliveryId, 'created').then(messaging => {
            if (messaging.status === 'queued') toast.info('Retirada salva; aviso na fila.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'off' || messaging.status === 'skipped') toast.info('Retirada salva; aviso suprimido.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'duplicate') toast.info('Retirada salva; aviso já reservado.', {description:manualPickupResultDescription(messaging)});
            else if (messaging.status === 'failed') toast.warning('Retirada salva; aviso não confirmado.', {description:manualPickupResultDescription(messaging)});
          }).catch(() => toast.warning('Retirada salva; estado do aviso indisponível.'));
        }
        if (origin === 'loja' && notifyWhatsapp && fulfillmentMode === 'delivery') {
          // Never delay the confirmed order while waiting on WhatsApp.
          void kickManualCreated(manualDeliveryId).then(messaging => {
            if (messaging.status === 'queued') toast.info('Aviso incluído na fila do WhatsApp.', {description:'O recebimento pelo cliente ainda não foi confirmado.'});
            else if (messaging.status === 'off') toast.info('Aviso automático ainda desativado.', {description:'O pedido foi salvo normalmente.'});
            else if (messaging.status === 'skipped') toast.info('Pedido salvo; aviso não enviado.', {
              description: messaging.reason === 'test_or_internal_order'
                ? 'Pedido DEV protegido. O envio exige o canário restrito do proprietário.'
                : messaging.reason === 'no_explicit_opt_in' ? 'O cliente não confirmou o recebimento de avisos.'
                : messaging.reason === 'not_pilot_phone' ? 'Destinatário diferente do telefone piloto autorizado.'
                : 'Mensagem suprimida pela política de elegibilidade.'
            });
            else if (messaging.status === 'failed') toast.warning('Pedido salvo; aviso não confirmado.', {description:'Confira o diagnóstico antes de reenviar.'});
          }).catch(() => toast.warning('Pedido salvo; status do aviso indisponível.'));
        }
        if (origin !== 'loja' && notifyWhatsapp && fulfillmentMode === 'delivery') {
          void kickManualCreated(manualDeliveryId).catch(() =>
            toast.warning('Entrega salva; mensageria ou link não confirmado. Consulte a Central de Comunicação.'));
        }
      }
      // R68 P0: nunca bloquear cadastro confirmado por sincronizacao auxiliar da parada anterior.
      // A identidade operacional por endereco ja agrupa pedidos na mesma rota (lib/route-stops.ts).
      if (stopSource && !stopSource.stop_group_id && stopGroupId) {
        void updateDelivery(stopSource.id, { stop_group_id: stopGroupId }).catch(() => {
          // Nenhum retry automatico de pedidos; a falha auxiliar nao desfaz a entrega salva.
          console.warn('R68: entrega confirmada; sincronizacao auxiliar de parada nao confirmada');
          toast.warning('Entrega salva. Confira o agrupamento da parada na rota.');
        });
      }
      // The recovery receipt closes its exact inbox source only after the ACK.
      localDraft.stop();
      if(pendingAttempt)recovery.confirm(pendingAttempt);
      recordActionLatency('delivery_form', Date.now() - r227SubmitStartedAt, 'confirmed', origin === 'ifood' ? drafts.length : 1);
      router.replace(safeReturnTo||deliveriesReturn);
    }catch(error){
      recordActionLatency('delivery_form', Date.now() - r227SubmitStartedAt, 'failed', origin === 'ifood' ? drafts.length : 1);
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as {code?: unknown}).code || '') : '';
      const rawMessage = error instanceof Error ? error.message : '';
      const safeCode = /^[a-zA-Z0-9/_-]{1,70}$/.test(code) ? code : '';
      console.error('R305 falha ao cadastrar', { etapa: registrationStage, codigo: safeCode || 'sem-codigo', erro: error });
      const explanation = code === 'permission-denied' || code === 'firestore/permission-denied'
        ? 'O Firestore recusou a gravação por permissão. Verifique a sessão e as regras de acesso.'
        : code === 'unavailable' || code === 'firestore/unavailable'
        ? 'O Firestore está indisponível. Confira a conexão antes de tentar novamente.'
        : code === 'deadline-exceeded' || code === 'firestore/deadline-exceeded'
        ? 'A confirmação demorou demais. Confira a lista antes de tentar novamente.'
        : code === 'unauthenticated' || code === 'firestore/unauthenticated'
        ? 'Sua sessão expirou. Entre novamente e confira a lista de pedidos.'
        : registrationStage === 'cliente'
        ? 'Não foi possível confirmar o cadastro ou atualização do cliente. Confira a lista de clientes antes de repetir.'
        : registrationStage === 'pedido'
        ? 'Cliente processado, mas o pedido não teve gravação confirmada. Confira a lista de pedidos antes de repetir.'
        : registrationStage === 'finalizacao'
        ? 'A gravação pode ter ocorrido; houve falha ao concluir a tela. Confira a lista antes de repetir.'
        : 'Falha na preparação do pedido. Não repita antes de conferir a lista.';
      const businessFeedback = deliveryRegistrationBusinessFeedback(rawMessage,origin);
      // P0: recusa comprovada antes da gravação (duplicidade/lote inválido) libera a tentativa.
      // A liberação refaz a leitura no servidor e só ocorre se nenhum recibo desta tentativa existir.
      if(pendingAttempt && (businessFeedback?.kind==='duplicate'||businessFeedback?.kind==='invalid_batch'))void recovery.run(pendingAttempt,'release');
      const details = businessFeedback?.description ?? `${explanation} Etapa: ${registrationStage}${safeCode ? ` · Código: ${safeCode}` : ' · Sem código Firebase'}.`;
      toast.error(businessFeedback?.title ?? 'Não foi possível cadastrar a entrega.',{description:details,duration:9000});
    }finally{if(deliveryConfirmationTimer.current)clearTimeout(deliveryConfirmationTimer.current);deliveryConfirmationTimer.current=null;setSlowDeliveryConfirmation(false);submitFlight.current=false;setIsSaving(false)}
  };

  if(!isSaving&&(recovery.completed||!recovery.ready))return <section className="space-y-3"><DeliveryCreationRecovery recovery={recovery} busy={false}/>{!recovery.ready&&!recovery.issue&&<p role="status" className="text-xs text-zinc-400">Conferindo tentativas locais…</p>}<button type="button" disabled={recovery.checking} onClick={()=>{localDraft.stop();router.replace(safeReturnTo||deliveriesReturn);}} className="min-h-12 w-full rounded-xl border border-zinc-700 text-sm font-bold disabled:opacity-40">Voltar aos pedidos</button></section>;
  if(localDraft.phase!=='ready'&&localDraft.phase!=='detached')return <DeliveryFormDraftPanel phase={localDraft.phase} savedAt={localDraft.savedAt} issue={localDraft.issue} canRestore={localDraft.canRestore} onRestore={localDraft.restore} onDiscard={localDraft.discardSaved} onDetach={localDraft.detach} onBack={()=>{localDraft.stop();router.replace(safeReturnTo||deliveriesReturn);}}/>;
  return (
    <div data-dfl-r78-form="new" data-dfl-unsaved-form={draftGuard.dirty?'true':undefined} onChangeCapture={draftGuard.markDirty} onClickCapture={event=>{const target=event.target as HTMLElement;if(target.closest('button')&&!target.closest('[data-dfl-leave],[data-dfl-section-jump],button[type="submit"]'))draftGuard.markDirty();}} className="relative flex flex-col gap-4 animate-in fade-in duration-300">
      {draftGuard.dialog}
      {localDraft.issue&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">{localDraft.issue}</p>}
      <DeliveryCreationRecovery recovery={recovery} busy={isSaving}/>
      {isSaving && slowDeliveryConfirmation && <p role="status" aria-live="polite" className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs font-semibold text-sky-200">Pedido preparado; aguardando confirmação do servidor. Não toque novamente em salvar. Os tempos de cliente e gravação podem ser vistos em Mais · Diagnóstico.</p>}
      <header className="flex items-center gap-3">
        <button
          data-dfl-leave="true" onClick={() => draftGuard.requestLeave()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95"
          aria-label="Voltar aos pedidos"
        >
          <ChevronLeft size={21} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-500">
            Novo pedido
          </p>
          <h1 className="font-heading text-xl font-black text-zinc-50">
            Cadastrar pedido
          </h1>
          <p className="mt-0.5 text-[11px] text-zinc-600">
            Origem, destino e dados da entrega
          </p>
        </div>
        <DeliveryFormPremiumGuide mode="new" origin={origin} fulfillmentMode={fulfillmentMode} notifyWhatsapp={noticeSelected}>
          <nav aria-label="Ir para uma etapa do formulário" data-dfl-r79-form-nav="true" className="grid grid-cols-2 gap-1.5">
            {([['Rota','dfl-delivery-route',fulfillmentMode==='delivery'],['Pedido','dfl-delivery-order',origin!=='loja'],['Endereço','dfl-delivery-address',fulfillmentMode==='delivery'],['Pagamento','dfl-delivery-value',true]] as const).filter(([, , visible])=>visible).map(([label,id])=><button key={id} type="button" data-dfl-section-jump="true" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});}} className="min-h-10 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 text-[11px] font-bold text-zinc-300 active:bg-zinc-800">{label}</button>)}
          </nav>
        </DeliveryFormPremiumGuide>
      </header>


      {sameStopSource && (
        <section aria-label="Segundo pedido na mesma parada" className="rounded-[24px] border border-violet-500/35 bg-violet-500/[.07] p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-violet-500/20 text-violet-300"><UsersRound size={20}/></span>
            <div className="min-w-0"><p className="text-xs font-black uppercase tracking-wide text-violet-300">Mais um pedido · mesma parada</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">Rota e endereço foram mantidos. O cliente não é copiado automaticamente, para evitar duplicação ou associação incorreta.</p></div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => {
              setSameStopIdentityMode('same');
              setCustomerName(sameStopSource.customer_name || '');
              setSelectedCustomerId(sameStopSource.customer_id || '');
              setPhone(formatPhoneInput(sameStopSource.phone || ''));
            }} className={`min-h-12 rounded-xl border px-2 text-[11px] font-black ${sameStopIdentityMode === 'same' ? 'border-violet-400/60 bg-violet-500/20 text-violet-200' : 'border-zinc-700 bg-zinc-950/50 text-zinc-300'}`}><UsersRound size={15} className="mx-auto mb-1"/>Mesmo cliente</button>
            <button type="button" onClick={() => {
              setSameStopIdentityMode('new');
              setCustomerName(''); setSelectedCustomerId(''); setPhone('');
            }} className={`min-h-12 rounded-xl border px-2 text-[11px] font-black ${sameStopIdentityMode === 'new' ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300' : 'border-zinc-700 bg-zinc-950/50 text-zinc-300'}`}><Plus size={15} className="mx-auto mb-1"/>Outro cliente</button>
          </div>
          <p className="mt-2 text-[10px] text-zinc-500">Pedido novo: valor, forma de pagamento, código e bebidas são preenchidos individualmente.</p>
        </section>
      )}
      {historicalContext && (
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[.07] px-4 py-3">
          <p className="text-xs font-black text-amber-300">Criação na operação de hoje</p>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
            Você veio de uma data histórica. Este novo pedido será registrado hoje e,
            ao salvar, a lista será aberta na data de hoje.
          </p>
        </div>
      )}


      {/* SELETOR DE ORIGEM COMERCIAL */}
      <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-3"><div className="mb-3 px-1"><p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-400">01 · Origem</p><p className="mt-1 text-sm font-black text-zinc-200">De onde veio o pedido?</p></div><DeliveryOriginChoices origin={origin} manualChannel={manualCommercialChannel} onDirectChannel={channel=>{directChannelTouched.current=true;setManualCommercialChannel(channel==='whatsapp'?'whatsapp':null);}}>
        <DeliveryOriginChoice channel="ifood" selected={origin==='ifood'} onClick={() => { marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('ifood'); setIsParserOpen(true); const mode=marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'ifood'); setFulfillmentMode(mode); if (mode === 'external_delivery') setRouteId(''); setFulfillmentOptionsOpen(false); }}/>
        <DeliveryOriginChoice channel="food99" selected={origin==='food99'} onClick={() => {
            marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('food99'); setIsParserOpen(true);
            setFulfillmentOptionsOpen(false);
            const mode=marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'food99');
            setFulfillmentMode(mode);
            if (mode === 'external_delivery') setRouteId('');
            setIfoodId('');
            setConfirmationCode('');
            setExtraIfoodOrders([]);
          }}/>
        <DeliveryOriginChoice channel="keeta" selected={origin==='keeta'} onClick={() => {
            marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('keeta'); setKeetaMethodKnown(false); setFulfillmentMode(marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'keeta')); setFulfillmentOptionsOpen(false);
            if(!marketplaceModeTouched.current)setRouteId(''); setOrderId(''); setIfoodId(''); setConfirmationCode('');
            setExtraIfoodOrders([]); setMagicText(''); setIsParserOpen(true); setHasIfoodSubsidy(false); setIfoodSubsidy('');
          }}/>
        <DeliveryOriginChoice channel="dfl" selected={origin==='loja'} onClick={() => {
            marketplaceModeTouched.current=true;setOrigin('loja');
            if(!directChannelTouched.current){setManualCommercialChannel(directChannelDefault==='whatsapp'?'whatsapp':null);directChannelTouched.current=true;}
            if (fulfillmentMode === 'external_delivery') setFulfillmentMode('delivery');
            setOrderId('');setIfoodId('');setConfirmationCode('');setMagicText('');
          }}/>
      </DeliveryOriginChoices></section>

      <DeliveryModalitySelector key={origin} origin={origin} mode={fulfillmentMode} onChange={mode=>{marketplaceModeTouched.current=true;setFormIssue(null);setFulfillmentOptionsOpen(false);setFulfillmentMode(mode);if(mode!=='delivery')setRouteId('');setIsRouteDropdownOpen(false);}}/>

      {/* CAIXA DE TEXTO DO PARSER (APENAS QUANDO FOR IFOOD) */}
      {isMarketplace && !isParserOpen && (
        <button
          type="button"
          onClick={() => setIsParserOpen(true)}
          className={`flex h-11 items-center justify-center gap-2 rounded-2xl border text-xs font-bold active:scale-[0.98] ${isKeeta?'border-keeta/30 bg-keeta/[.08] text-keeta-soft':isFood99?'border-amber-400/30 bg-amber-400/[.08] text-amber-300':'border-red-500/20 bg-red-500/5 text-red-400'}`}
        >
          <Sparkles size={15} /> Colar outro pedido do {isKeeta ? 'Keeta' : isFood99 ? '99Food' : 'iFood'}
        </button>
      )}

      {isMarketplace && isParserOpen && (
        <div className={`flex flex-col gap-3 rounded-[24px] border p-3.5 animate-in fade-in ${isKeeta ? 'border-keeta/25 bg-gradient-to-b from-keeta/[.08] to-zinc-900/40' : isFood99 ? 'border-amber-400/25 bg-gradient-to-b from-amber-400/[.08] to-zinc-900/40' : 'border-red-500/20 bg-gradient-to-b from-red-500/10 to-zinc-900/40'}`}>
          <div className="flex items-center justify-between">
            <span className={`flex items-center gap-1.5 text-xs font-bold ${isKeeta ? 'text-keeta-soft' : isFood99 ? 'text-amber-300' : 'text-red-400'}`}>
              <Sparkles size={14} className="text-amber-400" /> Leitor inteligente do {isKeeta ? 'Keeta' : isFood99 ? '99Food' : 'iFood'}
            </span>
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="flex items-center gap-1 text-[11px] font-bold text-zinc-300 bg-zinc-800/90 hover:bg-zinc-700 px-3 py-1 rounded-full active:scale-95 transition-all shadow-sm"
            >
              <ClipboardPaste size={12} className={isFood99 ? 'text-amber-300' : 'text-red-400'} /> Colar do Celular
            </button>
          </div>

          <textarea
            aria-label={isKeeta ? 'Texto do pedido Keeta' : isFood99 ? 'Texto do pedido 99Food' : 'Texto do pedido iFood'}
            ref={parserInputRef}
            rows={3}
            placeholder={isKeeta ? 'Cole o pedido Keeta para revisar os campos...' : isFood99 ? 'Cole aqui o pedido 99Food...' : 'Cole aqui o texto do iFood...'}
            value={magicText}
            onChange={(e) => setMagicText(e.target.value)}
            data-dfl-parser-input="true"
            className={`w-full rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none resize-none font-mono ${isKeeta ? 'focus:border-keeta/50' : isFood99 ? 'focus:border-amber-400/50' : 'focus:border-red-500/50'}`}
          />


          {(isFood99||isKeeta) && magicText.trim() && (
              <section data-marketplace-preview aria-label={isKeeta?'Prévia do pedido Keeta':'Prévia do pedido 99Food'} role="status" aria-busy={parserUpdating} className="mt-3 rounded-2xl bg-zinc-900/70 px-3 py-2 text-xs">
                {parserUpdating?'Atualizando leitura…':!liveParsedOrders.length?'Confira a origem e cole um pedido por vez.':(()=>{
                  const parsed=liveParsedOrders[0],amount=parsed.customerCharge||parsed.value;
                  const fields=[
                    ['Pedido',parsed.orderId],['Cliente',parsed.customerName],
                    ['Valor',amount&&!parsed.financialReview?'R$ '+amount:''],
                    ['Pagamento',parsed.paymentReview?'':platformManaged?'Pela plataforma':parsed.paymentMethod||''],
                  ];
                  if(parsed.drinks.length)fields.push(['Bebidas',parsed.drinks.join(', ')]);
                  if(parsed.observations.length)fields.push(['Observações',parsed.observations.join(' · ')]);
                  return <><p className="py-1 font-bold text-zinc-200">Informações identificadas · {fields.slice(0,3).filter(([,v])=>v).length}/3</p>
                  <dl className="divide-y divide-zinc-800">{fields.map(([label,v])=><div key={label} className="flex items-center justify-between gap-3 py-2"><dt className="text-zinc-400">{label}</dt><dd className={v?'break-words text-right font-semibold text-zinc-100':'text-amber-300'}>{v||'Revisar'}</dd></div>)}</dl>
                  {liveParseQuality.issues.some(item=>item.fields.includes('endereço'))&&<p className="text-amber-300">Informe o endereço da entrega.</p>}</>;
                })()}
              </section>
            )}
            {!isFood99 && !isKeeta && magicText.trim().length > 0 && (
            <div ref={parserGuideRef} aria-busy={parserUpdating} className="dfl-parser-guide sticky top-[calc(var(--dfl-safe-top)+8px)] z-20 rounded-2xl border border-zinc-700/80 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-black uppercase tracking-[.14em] text-zinc-400">Guia de preenchimento</p><span className="text-[9px] font-bold text-zinc-600">revisão dos dados</span></div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-zinc-400">Reconhecimento ao vivo</span>
                <span role="status" className="text-[10px] font-bold text-emerald-300">{parserUpdating ? 'Atualizando leitura…' : `${liveRecognition.items.length} dados identificados`}</span>
              </div>
              {liveRecognition.items.length > 0 && (
                <details className="mt-2 text-xs text-zinc-400"><summary className="cursor-pointer py-1">Ver dados reconhecidos</summary><div className="mt-2 flex flex-wrap gap-1.5">
                  {liveRecognition.items.map((item) => (
                    <span key={`${item.key}-${item.label}`} className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[9px] font-bold ${item.tone==='financial'?'border-amber-500/25 bg-amber-500/[.08] text-amber-200':item.tone==='logistics'?'border-sky-500/25 bg-sky-500/[.08] text-sky-300':item.tone==='attention'?'border-violet-500/25 bg-violet-500/[.08] text-violet-300':'border-emerald-500/20 bg-emerald-500/[.08] text-emerald-300'}`}>
                      <CheckCircle2 size={11} /> {item.label}
                    </span>
                  ))}
                </div></details>
              )}
              {liveRecognition.financial.some((item)=>item.subsidy) && (
                <div className="mt-2 space-y-1.5 rounded-xl border border-amber-500/20 bg-amber-500/[.06] px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[.12em] text-amber-300"><TicketPercent size={12}/> Composição do pedido</p>
                  {liveRecognition.financial.filter((item)=>item.subsidy).map((item)=><p key={`financial-${item.index}`} className="text-[10px] leading-relaxed text-zinc-300"><b className="text-zinc-100">{item.title}:</b> cliente paga {item.customerCharge?`R$ ${item.customerCharge}`:'valor não identificado'} + cupom iFood R$ {item.subsidy}{item.total?` = total R$ ${item.total}`:''}</p>)}
                </div>
              )}
              {liveParseQuality.issues.length > 0 && liveRecognition.items.length > 0 && (
                <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.06] px-3 py-2 text-[10px] text-amber-200">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  <span>Falta conferir: {Array.from(new Set(liveParseQuality.issues.flatMap((item) => item.fields))).join(', ')}.</span>
                </div>
              )}
              <div className="mt-2 grid grid-cols-2 gap-1.5 min-[390px]:grid-cols-3">
                {liveGuide.map((item)=><div key={item.key} className={`min-w-0 rounded-xl border px-2.5 py-2 ${item.state==='complete'?'border-emerald-500/25 bg-emerald-500/[.08]':item.state==='partial'?'border-amber-500/25 bg-amber-500/[.07]':'border-zinc-800 bg-zinc-900/55'}`}><div className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.state==='complete'?'bg-emerald-400':item.state==='partial'?'bg-amber-400':'bg-zinc-700'}`}/><b className={`truncate text-[11px] ${item.state==='complete'?'text-emerald-300':item.state==='partial'?'text-amber-300':'text-zinc-500'}`}>{item.label}</b><span className="sr-only">{item.state==='complete'?'Identificado':item.state==='partial'?'Incompleto':'Não identificado'}</span></div><p title={item.value||item.hint} className="mt-1 truncate text-[11px] text-zinc-300">{item.value||item.hint}</p>{item.state==='partial'&&item.value&&<p className="mt-1 text-[10px] text-amber-200">{item.hint}</p>}</div>)}
              </div>
              {liveParsedOrders.length>1&&<p className="mt-2 text-[9px] font-bold text-violet-300">{liveParsedOrders.length} {liveParsedOrders.length===1?'pedido detectado':'pedidos detectados'} · revisão individual antes de salvar</p>}
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/55 px-3 py-2 font-mono text-[10px] leading-relaxed text-zinc-500">{isKeeta ? 'Exemplo Keeta: Pedido: K-12345 · Cliente: Maria · Total: R$ 42,00 · Bebidas: Kuat' : isFood99 ? 'Exemplo 99Food: 123456 · Cliente Maria · Pago no app · R$ 42,00' : 'Modelo iFood: #1234 12345678 · Cliente · Rua, número, bairro · Pago/Pix/Dinheiro'}</div>


          <button
            type="button"
            onClick={handleExecuteMagicParse}
            className={`min-h-11 w-full rounded-xl font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all ${isKeeta ? 'bg-keeta text-zinc-950 shadow-lg shadow-keeta/15' : isFood99 ? 'bg-amber-400 text-zinc-950 shadow-lg shadow-amber-500/10' : 'bg-red-500 hover:bg-red-400 text-white shadow-lg shadow-red-500/20'}`}
          >
            <Sparkles size={15} />
            {isKeeta ? 'Preencher e revisar pedido Keeta' : isFood99 ? 'Preencher pedido 99Food' : liveParseQuality.review > 0 && liveRecognition.items.length > 0
              ? 'Preencher e revisar o que falta'
              : 'Revisar e preencher pedido'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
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

        {fulfillmentMode === 'delivery' && (
          <>
            {openRoutes.length === 0 && (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/rotas/nova?date=${encodeURIComponent(
                      historicalContext ? todayDateKey : returnDate || todayDateKey,
                    )}`,
                  )
                }
                aria-label="Criar rota agora. Abre o formulário de nova rota"
                className="mb-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-left active:scale-[.99]"
              >
                <span><strong className="block text-sm text-amber-300">Nenhuma rota aberta</strong><span className="mt-1 block text-xs text-zinc-300">Toque aqui para abrir a criação de rota.</span></span>
                <span className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-zinc-950">+ Criar rota agora</span>
              </button>
            )}
        {/* ROTA */}
        <section id="dfl-delivery-route" className={`rounded-[24px] border bg-zinc-900/35 p-4 transition-colors ${formIssue?.field === 'route' ? 'border-red-500/70 ring-1 ring-red-500/25' : 'border-zinc-800'}`}>
          <div className="mb-3">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-500">03 · Logística</p>
            <p className="mt-1 text-sm font-black text-zinc-200">Rota responsável</p>
            <p className="mt-1 text-[11px] text-zinc-600">
              Priorizamos rotas montando. Rotas na rua exigem seleção explícita.
            </p>
          </div>
        <div className="relative flex flex-col gap-2">
          <button
            type="button"
            aria-label="Selecionar rota"
            aria-invalid={formIssue?.field === 'route'}
            aria-describedby={formIssue?.field === 'route' ? 'dfl-delivery-route-error' : undefined}
            onClick={() => setIsRouteDropdownOpen(!isRouteDropdownOpen)}
            className={`flex h-14 w-full items-center justify-between rounded-2xl border bg-zinc-900/50 px-4 text-left transition-colors ${formIssue?.field === 'route' ? 'border-red-400 text-red-100' : isRouteDropdownOpen ? 'border-emerald-500' : 'border-zinc-800'}`}
          >
            <span className={routeId ? 'text-zinc-100' : 'text-zinc-500'}>
              {routeId ? (
                <span className="font-semibold">
                  {openRoutes.find(r => r.id === routeId)?.name} <span className="text-zinc-400 font-normal">({openRoutes.find(r => r.id === routeId)?.motoboy_name})</span>
                </span>
              ) : 'Selecione uma rota montando...'}
            </span>
            <ChevronDown size={20} className={`text-zinc-500 transition-transform ${isRouteDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isRouteDropdownOpen && <div className="fixed inset-0 z-20" onClick={() => setIsRouteDropdownOpen(false)} />}

          {isRouteDropdownOpen && (
            <div className="absolute top-[84px] z-30 flex max-h-56 w-full flex-col overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
              {rankedOpenRoutes.map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => { routeSelectionTouched.current = true; setRouteId(r.id); rememberActiveOperationalRouteId(r.id); setFormIssue(null); setIsRouteDropdownOpen(false); if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined); }}
                  className="flex items-center justify-between px-4 py-4 text-left text-sm active:bg-zinc-800 border-b border-zinc-800/50 last:border-0"
                >
                  <span className={`min-w-0 font-semibold ${routeId === r.id ? 'text-emerald-500' : 'text-zinc-200'}`}>
                    {r.name} <span className={routeId === r.id ? 'text-emerald-500/70' : 'text-zinc-500 font-normal'}>({r.motoboy_name})</span><span className={`ml-2 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${routeStartedAt(r) ? 'bg-amber-500/10 text-amber-300' : 'bg-emerald-500/10 text-emerald-300'}`}>{routeStartedAt(r) ? 'Na rua' : 'Montando'}</span>
                  </span>
                  {routeId === r.id ? (
                    <div className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                  ) : (
                    <div className="h-2 w-2 rounded-full border border-zinc-600" />
                  )}
                </button>
              ))}
            </div>
          )}
          {!routeId && openRoutes.length > 0 && !openRoutes.some(r => !routeStartedAt(r)) && <p role="status" className="text-[11px] font-semibold text-amber-300">Todas as rotas abertas já saíram. Se desejar inserir uma entrega em uma delas, escolha manualmente.</p>}
          {Boolean(routeId && routeStartedAt(openRoutes.find(r=>r.id===routeId) || {id:routeId})) && <p role="status" className="text-[11px] font-semibold text-amber-300">Rota na rua: confira se o motoboy pode receber mais uma entrega.</p>}
          {formIssue?.field === 'route' && <p id="dfl-delivery-route-error" className="text-xs font-semibold text-red-300">{formIssue.message}</p>}
        </div>
        </section>

          </>
        )}
        {origin === 'ifood' && extraIfoodOrders.length > 0 && (
          <section className="rounded-[24px] border border-violet-500/25 bg-violet-500/[.055] p-3" aria-label="Pedidos na mesma parada">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div><p className="text-[10px] font-black uppercase tracking-widest text-violet-300">Lote iFood · {extraIfoodOrders.length + 1} {(extraIfoodOrders.length + 1)===1?'pedido':'pedidos'}</p><p className="mt-1 text-[10px] text-zinc-400">Toque no número para editar cada pedido. Salve todos no final.</p></div>
              <UsersRound size={16} className="shrink-0 text-violet-300" />
            </div>
            <div role="tablist" aria-label="Alternar pedido da parada" className="flex gap-2 overflow-x-auto pb-1">
              {([{id:'primary',orderId}, ...extraIfoodOrders] as Array<{id:string;orderId:string}>).map((draft, index) => (
                <button type="button" key={draft.id} role="tab" aria-selected={activeDraftId === draft.id}
                  onClick={() => setActiveDraftId(draft.id)}
                  className={`min-h-10 shrink-0 rounded-xl border px-3 text-xs font-black transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 ${activeDraftId === draft.id ? 'border-violet-400/60 bg-violet-400/15 text-violet-200' : 'border-zinc-800 bg-zinc-950/60 text-zinc-400'}`}>
                  #{draft.orderId || `Pedido ${index + 1}`}
                </button>
              ))}
            </div>
          </section>
        )}
        {/* IDENTIFICADORES DO IFOOD */}
        {origin === 'ifood' && (
          <section id="dfl-delivery-order" className="rounded-[24px] border border-red-500/15 bg-red-500/[.035] p-4 animate-in fade-in"><div className="mb-3"><p className="text-[10px] font-black uppercase tracking-[0.16em] text-red-400">{String(3 + Number(fulfillmentMode === 'delivery')).padStart(2, '0')} · Identificadores iFood</p><p className="mt-1 text-[11px] text-zinc-600">Número do pedido, ID e código de confirmação.</p></div><div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-emerald-400">Nº Pedido*</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex: 5463"
                maxLength={5}
                value={activeOrderId}
                onChange={(e) => setActiveOrderId(e.target.value.replace(/\D/g, '').slice(0, 5))}
                className="h-12 rounded-xl border-2 border-emerald-500/50 bg-zinc-900/80 px-3 text-base font-bold text-zinc-50 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5 relative">
              <div className="flex items-center justify-between px-1">
                <label className="text-[11px] font-semibold text-zinc-400">ID Pedido</label>
                <button type="button" onClick={() => toast.info('ID do Pedido: 8 dígitos do iFood')} className="text-zinc-500 hover:text-sky-400"><Info size={12} /></button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex: 60873228"
                maxLength={8}
                value={activeIfoodId}
                onChange={(e) => setActiveIfoodId(e.target.value.replace(/\D/g, '').slice(0, 8))}
                className={`h-12 rounded-xl border bg-zinc-900/50 px-3 text-sm text-zinc-100 focus:outline-none ${activeIfoodId.length > 0 && activeIfoodId.length < 8 ? 'border-amber-500' : 'border-zinc-800 focus:border-emerald-500'}`}
              />
            </div>
            <div className="col-span-2 flex flex-col gap-1.5 relative">
              <div className="flex items-center justify-between px-1">
                <label className="text-[11px] font-semibold text-zinc-400">Código de confirmação</label>
                <button type="button" onClick={() => toast.info('Código: 4 dígitos informados pelo cliente')} className="text-zinc-500 hover:text-sky-400"><Info size={12} /></button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ex: 1234"
                maxLength={4}
                value={activeConfirmationCode}
                onChange={(e) => setActiveConfirmationCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className={`h-12 rounded-xl border bg-zinc-900/50 px-3 text-sm text-zinc-100 font-mono font-bold tracking-widest focus:outline-none ${activeConfirmationCode.length > 0 && activeConfirmationCode.length < 4 ? 'border-amber-500' : 'border-zinc-800 focus:border-emerald-500'}`}
              />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3">
            <div><p className="text-[11px] font-black text-zinc-200">Mais pedidos neste endereço?</p><p className="mt-0.5 text-[10px] text-zinc-600">Uma parada física; clientes, IDs e códigos ficam separados.</p></div>
            <button type="button" onClick={() => {
              const id=`manual-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
              const copied=restoreContact({name:activeCustomerName,phone:activePhone,address:activeAddress,mapsLink:activeMapsLink,observation:activeObservation,neighborhood:activeExtra?activeExtra.neighborhood||'':selectedAddressNeighborhood},activeExtra?activeExtra.selectionReceipt:selectionReceipt,identifiedId||'');
              setExtraIfoodOrders(current => [...current, {id,orderId:'',ifoodId:'',confirmationCode:'',customerName:copied.name,customerCharge:'',subsidy:'',paymentMethod:activePaymentMethod,isPaid:false,changeFor:'',address:activeAddress,phone:copied.phone,mapsLink:activeMapsLink,drinks:'',observation:copied.observation,notifyWhatsapp:false}]);
              setActiveDraftId(id);
            }} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 text-[10px] font-black text-violet-300"><Plus size={13}/> Adicionar</button>
          </div>
          {activeExtra && <button type="button" onClick={() => {setExtraIfoodOrders(current => current.filter(draft => draft.id !== activeDraftId));setActiveDraftId('primary');}} className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/[.06] px-3 text-[11px] font-bold text-red-300"><Trash2 size={14}/> Remover somente este pedido</button>}
          </section>
        )}

        {origin === 'keeta' && (
          <section id="dfl-delivery-order" className="rounded-[24px] border border-violet-400/25 bg-violet-500/[.06] p-4 animate-in fade-in">
            <p className="text-[10px] font-black uppercase tracking-widest text-keeta-soft">{String(3 + Number(fulfillmentMode === 'delivery')).padStart(2, '0')} · Identificador Keeta</p>
            <p className="mt-1 text-[11px] text-zinc-400">Número comercial da Keeta, sem ID nem código de confirmação iFood.</p>
            <label className="mt-3 flex flex-col gap-1.5 text-[11px] font-bold text-zinc-200">Número do pedido*
              <input type="text" inputMode="text" autoCapitalize="characters" maxLength={40} value={orderId} onChange={event=>setOrderId(event.target.value.replace(/[^a-zA-Z0-9-]/g,'').slice(0,40))} placeholder="Ex.: K-12345" className="h-12 w-full rounded-xl border border-violet-400/40 bg-zinc-950/60 px-3 font-mono text-sm font-black text-zinc-100 outline-none focus:border-violet-400" required />
            </label>
            <p className="mt-3 text-[10px] leading-relaxed text-violet-200">{fulfillmentMode==='delivery'?'Entrega DFL selecionada: confirme rota, endereço e valor.':'Entrega parceira selecionada: sem rota DFL.'} Confirme as bebidas no pedido original.</p>

          </section>
        )}
        {origin === 'food99' && (
          <section id="dfl-delivery-order" className="rounded-[24px] border border-amber-400/25 bg-amber-400/[.055] p-4 animate-in fade-in">
            <div className="mb-3"><p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">{String(3 + Number(fulfillmentMode === 'delivery')).padStart(2, '0')} · Identificador 99Food</p><p className="mt-1 text-[11px] text-zinc-500">Somente o número comercial de quatro ou seis dígitos. Não existe código iFood.</p></div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-amber-200">Nº do pedido*</span>
              <input type="text" inputMode="numeric" placeholder="Ex: 123456" maxLength={6} value={orderId} onChange={(event)=>setOrderId(event.target.value.replace(/\D/g,'').slice(0,6))} className={`h-12 rounded-xl border-2 bg-zinc-900/80 px-3 text-base font-black tracking-wider text-zinc-50 outline-none ${(orderId.length===4||orderId.length===6)?'border-emerald-500/50':'border-amber-400/45 focus:border-amber-300'}`} required />
            </label>
            {suggestedFood99 && !orderId && <section aria-label="Sugestão de sequência 99Food" className="mt-2 space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/[.05] p-3"><p className="text-[10px] font-bold text-zinc-400">Último número observado no expediente <strong data-dfl-food99-anchor="true" className="ml-1 font-mono text-zinc-200">{suggestedFood99.anchor}</strong></p><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] text-sky-300">Próximo número sugerido</p><strong data-dfl-food99-next="true" className="font-mono text-xl text-sky-200">{suggestedFood99.code}</strong></div><button type="button" onClick={()=>setOrderId(suggestedFood99.code)} className="min-h-11 rounded-lg border border-sky-500/40 px-3 text-[11px] font-bold text-sky-200">Usar sugestão</button></div><p className="text-[10px] text-zinc-400">Confira no pedido original. Não é código de confirmação nem reserva de número.</p><details className="rounded-lg border border-zinc-800 p-2"><summary className="cursor-pointer text-[10px] font-bold text-zinc-400">Últimos pedidos observados</summary><ul className="mt-1 space-y-1">{suggestedFood99.recent.map(item=><li key={item.id} className="flex items-center justify-between text-xs text-zinc-300"><span className="font-mono">{item.code}</span><span className="text-[10px] text-zinc-500">Registrado</span></li>)}</ul></details></section>}
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/15 bg-zinc-950/40 p-3 text-[10px] leading-relaxed text-zinc-400"><ShoppingBag size={15} className="mt-0.5 shrink-0 text-amber-300"/><span>Venda e cliente entram nos relatórios. {fulfillmentMode==='delivery'?'A logística e a produtividade ficam com a DFL.':'A logística é da 99Food, sem rota ou acerto DFL.'}</span></div>
          </section>
        )}

        {/* CLIENTE E WHATSAPP */}
        <section className="flex flex-col gap-3 rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-4">
          <div><p className="text-[10px] font-black uppercase tracking-[0.16em] text-violet-400">{String(3 + Number(fulfillmentMode === 'delivery') + Number(origin !== 'loja')).padStart(2, '0')} · Cliente</p><p className="mt-1 text-sm font-black text-zinc-200">Contato e identificação</p></div>
          {!identifiedId&&<CustomerAutocomplete key={activeDraftId}
            value={activeCustomerName}
            onChange={(nextName) => {
              typedCustomerBeforeSelection.current = nextName;
              if (!activeExtra && selectedCustomerId) {
                setSelectedPlace(null);
                setSelectedCustomerId('');
                setSelectedCustomerLabel('');
              }
              setActiveCustomerName(nextName);
            }}
            onSelect={handleCustomerSelect}
            customers={customers}
            deliveries={deliveries}
            enablePlaces={fulfillmentMode==='delivery'}
 showAddress={fulfillmentMode==='delivery'}
 addressContext={fulfillmentMode==='delivery'?activeAddress:undefined}
            strictMatch={origin === 'ifood'}
          />}
          {selectedPlace&&!activeExtra&&fulfillmentMode==='delivery'&&origin!=='ifood'&&<div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[.05] p-3 text-xs text-sky-200"><span>Destino selecionado · {selectedPlace.unitLabel}</span><button type="button" className="min-h-11 font-bold" onClick={()=>setSelectedPlace(null)}>Remover seleção</button></div>}
          {identifiedId && (
            <IdentifiedCustomer id={identifiedId} name={activeCustomerName} deliveries={deliveries} onAlter={() => {
                const before=restoreContact({name:activeCustomerName,phone:activePhone,address:activeAddress,mapsLink:activeMapsLink,
                  neighborhood:activeExtra?activeExtra.neighborhood||'':selectedAddressNeighborhood,observation:activeObservation},
                  activeExtra?activeExtra.selectionReceipt:selectionReceipt,identifiedId);
                if(activeExtra)updateActiveExtra({selectedCustomerId:undefined,selectionReceipt:undefined,customerName:before.name,phone:before.phone,
                  address:before.address,mapsLink:before.mapsLink,neighborhood:before.neighborhood,observation:before.observation});
                else {
                  setSelectedCustomerId('');setSelectedCustomerLabel('');setSelectedPlace(null);setTemporaryCustomerId(null);setSelectionReceipt(null);
                  setCustomerName(before.name);setPhone(before.phone);setStreetAddress(before.address);
                  setMapsLink(before.mapsLink);setSelectedAddressNeighborhood(before.neighborhood);setObservation(before.observation);
                }
                requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('[data-customer-search]')?.focus());
              }}/>
          )}
          {customerIdentity && customerIdentity.kind!=='new' && !identifiedId && (
            <div className={`rounded-xl border px-3 py-2 text-[10px] font-bold ${customerIdentity.kind === 'existing' ? 'border-emerald-500/25 bg-emerald-500/[.07] text-emerald-300' : customerIdentity.kind === 'multiple' || customerIdentity.kind === 'same_address' ? 'border-amber-500/25 bg-amber-500/[.07] text-amber-300' : 'border-violet-500/25 bg-violet-500/[.07] text-violet-300'}`}>
              {customerIdentity.kind === 'existing'
                ? `Cliente encontrado: ${customerIdentity.customer?.name}. Nome e identidade são compatíveis; o cadastro será reutilizado.`
                : customerIdentity.kind === 'multiple'
                  ? `${customerIdentity.count} ${customerIdentity.count===1?'cliente compatível encontrado':'clientes compatíveis encontrados'}. Escolha um para evitar associação errada.`
                  : customerIdentity.kind === 'same_address'
                    ? `${customerIdentity.count} ${customerIdentity.count===1?'cliente':'clientes'} já usam este endereço, mas o nome não confere. Será mantido como pessoa diferente até você selecionar alguém manualmente.`
                    : 'Cliente novo: será cadastrado com os dados deste pedido.'}
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <input
                type="text"
                inputMode="tel"
                placeholder="WhatsApp: (34) 99999-9999"
                aria-label="WhatsApp do cliente" value={activePhone}
                onChange={(e) => setActivePhone(formatPhoneInput(e.target.value))}
                className="h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

          </div>
          {noticeEligible && (
            <div data-dfl-whatsapp-compact="true" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[.05] px-3 py-2.5">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-bold text-zinc-100">
                <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={whatsappNoticeRequested}
                  onChange={event=>setWhatsappNoticeRequested(event.target.checked)} />
                <span>Avisar pelo WhatsApp</span>
              </label>
              <p className="mt-1 text-[10px] leading-relaxed text-zinc-400">
                {whatsappNoticeRequested?'Ao salvar marcado, confirmo que o cliente autorizou os avisos neste telefone.':'Avisos desativados para este pedido.'}{fulfillmentMode==='external_delivery'&&' Somente preparo e pronto; sem avisos de rota DFL.'}
              </p>
            </div>
          )}
          {origin === 'ifood' && extraIfoodOrders.length > 0 && <p className="text-xs text-amber-300">Pedidos iFood em lote: mensagens individuais desativadas para não aproveitar a autorização de outro pedido. Para avisar, cadastre cada pedido separadamente.</p>}
        </section>

        {fulfillmentMode === 'delivery' && (
          <>
        {/* ENDEREÇO E LINK MAPS */}
        <section id="dfl-delivery-address" className={`flex flex-col gap-3 rounded-[24px] border bg-zinc-900/35 p-4 transition-colors ${formIssue?.field === 'address' ? 'border-red-500/70 ring-1 ring-red-500/25' : 'border-zinc-800'}`}>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-400">{String(4 + Number(fulfillmentMode === 'delivery') + Number(origin !== 'loja')).padStart(2, '0')} · Destino</p>
            <p className="mt-1 text-sm font-black text-zinc-200">Endereço da entrega</p>
          </div>
          <AddressAutocomplete
            value={activeAddress}
            onChange={setActiveAddress}
            onNeighborhoodResolved={next=>activeExtra?updateActiveExtra({neighborhood:next}):setSelectedAddressNeighborhood(next)}
            onMapsLinkDetected={setActiveMapsLink}
            placeholder="Ex: Rua Zeca Mota, 123 — Alvorada"
            label="Endereço da Entrega*"
            localityHint="Patos de Minas · MG"
          />

          {openAtAddress&&<LigeiroNote domain="rotas" text={openAtAddress}/>}
          {addressReference&&<LigeiroNote domain="rotas" text={`“${addressReference.reference}” parece referência, não endereço.`} action="Mover para a observação" onAction={()=>{setActiveAddress(addressReference.address);setActiveObservation(joinObservation(activeObservation,addressReference.reference));}}/>}
          {formIssue?.field === 'address' && <p role="status" className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300">{formIssue.message}</p>}
          {addressAudit && (
            <div className={`p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
              addressAudit.status === 'precise'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : addressAudit.status === 'good'
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}>
              <div className="mt-0.5 shrink-0">
                {addressAudit.status === 'precise' ? (
                  <Navigation size={16} className="animate-pulse" />
                ) : addressAudit.status === 'good' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <AlertTriangle size={16} />
                )}
              </div>
              <div className="flex flex-col flex-1">
                <span className="text-xs font-bold">{addressAudit.title}</span>
                <span className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">{addressAudit.desc}</span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5 mt-1">
            <label className="text-xs font-semibold text-zinc-400 flex items-center gap-1">
              <Link2 size={13} className="text-sky-400" /> Link Manual / Coordenadas (Opcional)
            </label>
            <input
              type="text"
              placeholder="Link do Maps ou coordenadas"
              value={activeMapsLink}
              onChange={(e) => setActiveMapsLink(e.target.value)}
              className="h-12 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <details className="rounded-xl border border-zinc-800/70 bg-zinc-950/45 p-3"><summary className="cursor-pointer text-xs font-bold text-sky-300">Conferir ponto no mapa e navegação (opcional)</summary><div className="mt-3 space-y-3"><LocationEvidencePreview address={activeAddress} mapsLink={activeMapsLink} sourceLabel={origin==='ifood'?'iFood':origin==='food99'?'99Food':origin==='keeta'?'Keeta':'Loja'}/>
          <NavigationLinkAssistance address={activeAddress} mapsLink={activeMapsLink} /></div></details>
        </section>

          </>
        )}
        {/* FINANCEIRO E PRODUTOS */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-4">
          <div id="dfl-delivery-value">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-400">{String(4 + 2 * Number(fulfillmentMode === 'delivery') + Number(origin !== 'loja')).padStart(2, '0')} · Financeiro</p>
            <p className="mt-1 text-sm font-black text-zinc-200">Valor, pagamento e observações</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-zinc-300">{isMarketplace&&activeHasSubsidy?'Cliente paga (R$)*':'Valor (R$)*'}</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0,00"
                id="dfl-delivery-value-input"
                value={activeValue}
                aria-invalid={formIssue?.field === 'value'}
                onChange={(e) => { setActiveValue(formatCurrencyInput(e.target.value)); if (formIssue?.field === 'value') setFormIssue(null); }}
                className={`h-14 rounded-xl border bg-zinc-900/50 px-4 text-xl font-bold text-zinc-50 placeholder:text-zinc-600 focus:outline-none ${formIssue?.field === 'value' ? 'border-red-500/70 focus:border-red-400' : 'border-zinc-800 focus:border-emerald-500'}`}
              />
            </div>

            <OrderBeverageField value={activeDrinks} key={activeDraftId} onChange={setActiveDrinks} links={activeBeverageLinks} onLinksChange={setActiveBeverageLinks} />
          </div>

          {isMarketplace&&(<div className="rounded-2xl border border-zinc-800 bg-zinc-950/35 p-3"><button type="button" onClick={()=>{activeExtra ? updateActiveExtra({subsidy:activeHasSubsidy?'':'0,00'}) : (setHasIfoodSubsidy(v=>!v), activeHasSubsidy && setIfoodSubsidy(''))}} className="flex w-full items-center justify-between gap-3 text-left"><span className="flex items-center gap-2"><TicketPercent size={15} className={activeHasSubsidy?'text-emerald-400':'text-zinc-600'}/><span><strong className="block text-[11px] text-zinc-300">Cupom / subsídio do {isFood99?'99Food':'iFood'}</strong><span className="text-[9px] text-zinc-600">Registra o valor coberto pela plataforma sem alterar a cobrança do cliente.</span></span></span><span className={`rounded-full px-2 py-1 text-[9px] font-black ${activeHasSubsidy?'bg-emerald-500/10 text-emerald-400':'bg-zinc-800 text-zinc-500'}`}>{activeHasSubsidy?'Ativo':'Adicionar'}</span></button>{activeHasSubsidy&&(
            <div className="mt-3 grid grid-cols-2 items-stretch gap-2">
              <label className="flex min-w-0 flex-col rounded-xl border border-zinc-800 bg-zinc-900/45 p-2.5">
                <span className="text-[9px] font-black uppercase tracking-wide text-zinc-500">
                  {isFood99?'99Food':'iFood'} cobre
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="R$ 0,00"
                  value={activeSubsidy}
                  onChange={e=>setActiveSubsidy(formatCurrencyInput(e.target.value))}
                  className="mt-1 h-10 w-full min-w-0 rounded-lg border border-zinc-800 bg-zinc-950/55 px-3 text-base font-black text-zinc-100 outline-none focus:border-emerald-500"
                />
              </label>

              <div className="flex min-w-0 flex-col justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/[.055] p-2.5">
                <p className="text-[9px] font-black uppercase tracking-wide text-emerald-500">
                  Total do pedido
                </p>
                <p className="mt-1 truncate text-base font-black text-zinc-100">
                  R$ {(parseMoney(activeValue)+parseMoney(activeSubsidy)).toLocaleString('pt-BR',{minimumFractionDigits:2})}
                </p>
                <p className="mt-0.5 truncate text-[8px] font-bold text-zinc-600">
                  Cliente {parseMoney(activeValue).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
                </p>
              </div>
            </div>
          )}</div>)}

          {platformManaged?<div className="rounded-2xl border border-sky-500/20 bg-sky-500/[.05] p-3"><p className="text-xs font-black text-sky-200">Recebimento pela plataforma</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-400">O pagamento é administrado pela plataforma. Não há cobrança ou troco sob responsabilidade do motoboy DFL.</p></div>:<>
          <div className={`flex flex-col gap-2 transition-all duration-300 ${(activeIsPaid&&!(isKeeta&&!keetaMethodKnown)) || splitEnabled ? 'opacity-40 grayscale pointer-events-none' : ''}`}>
            <label className="text-xs font-semibold text-zinc-400">Forma de Pagamento</label>{isKeeta&&!keetaMethodKnown&&<p role="status" className="text-xs text-amber-200">{isPaid?'Pagamento informado como pago; forma não identificada.':'Forma não identificada.'} Escolha a forma real.</p>}
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => { setActivePaymentMethod('dinheiro'); if(!isKeeta)setActiveIsPaid(false); }} className={`flex flex-col items-center justify-center gap-1.5 h-16 rounded-xl border-2 transition-all ${(!isKeeta||keetaMethodKnown)&&activePaymentMethod === 'dinheiro' ? 'border-amber-500 bg-amber-500/10 text-amber-500' : 'border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>
                <Banknote size={20} />
                <span className="text-xs font-bold">Dinheiro</span>
              </button>
              <button type="button" onClick={() => setActivePaymentMethod('pix')} className={`flex flex-col items-center justify-center gap-1.5 h-16 rounded-xl border-2 transition-all ${(!isKeeta||keetaMethodKnown)&&activePaymentMethod === 'pix' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500' : 'border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>
                <QrCode size={20} />
                <span className="text-xs font-bold">Pix</span>
              </button>
              <button type="button" onClick={() => { setActivePaymentMethod('cartao'); if(!isKeeta)setActiveIsPaid(false); }} className={`flex flex-col items-center justify-center gap-1.5 h-16 rounded-xl border-2 transition-all ${(!isKeeta||keetaMethodKnown)&&(activePaymentMethod as string) === 'cartao' ? 'border-sky-500 bg-sky-500/10 text-sky-500' : 'border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>
                <CreditCard size={20} />
                <span className="text-xs font-bold">Cartão</span>
              </button>
            </div>
          </div>

          {!activeExtra && extraIfoodOrders.length === 0 && !activeIsPaid && (
            <section className={`rounded-2xl border p-3.5 transition-colors ${splitEnabled ? 'border-emerald-500/40 bg-emerald-500/[.06]' : 'border-zinc-800 bg-zinc-950/35'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-zinc-100">Pagamento dividido</p>
                  <p className="mt-1 text-[10px] text-zinc-400">Dinheiro + Pix ou cartão</p>
                </div>
                <button type="button" aria-pressed={splitEnabled} aria-label={splitEnabled ? 'Desativar pagamento dividido' : 'Ativar pagamento dividido'} disabled={false}
                  onClick={() => { setSplitEnabled(current => !current); }}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-black transition-colors ${splitEnabled ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-700 bg-zinc-900 text-zinc-300'} disabled:opacity-50`}>
                  <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${splitEnabled ? 'bg-emerald-500' : 'bg-zinc-700'}`}><span className={`h-3.5 w-3.5 rounded-full bg-white transition-transform ${splitEnabled ? 'translate-x-4' : 'translate-x-1'}`}/></span>
                  {splitEnabled ? 'Desativar' : 'Ativar'}
                </button>
              </div>
              {splitEnabled && (
                <div className="mt-4 space-y-3 border-t border-zinc-800 pt-3">
                  <label className="block text-[11px] font-bold text-zinc-300">Valor em dinheiro
                    <span className="mt-1 flex h-12 items-center rounded-xl border border-zinc-700/65 bg-zinc-950/60 px-3 transition-colors focus-within:border-amber-400/80 focus-within:ring-1 focus-within:ring-amber-400/20"><Banknote size={17} className="mr-2 shrink-0 text-amber-400"/><span className="mr-1 text-xs text-zinc-500">R$</span><input inputMode="numeric" type="text" value={splitCash} onChange={e => setSplitCash(formatCurrencyInput(e.target.value))} placeholder="0,00" className="w-full min-w-0 border-0 bg-transparent p-0 text-base font-black tabular-nums text-zinc-100 shadow-none outline-none focus:outline-none focus:ring-0"/></span>
                  </label>
                  <div>
                    <p className="mb-2 text-[11px] font-bold text-zinc-300">Segunda forma de pagamento</p>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Segunda forma de pagamento">
                      <button type="button" aria-pressed={splitOtherMethod === 'cartao'} onClick={() => setSplitOtherMethod('cartao')} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-xs font-bold ${splitOtherMethod === 'cartao' ? 'border-sky-400/60 bg-sky-500/15 text-sky-300' : 'border-zinc-800 bg-zinc-900 text-zinc-400'}`}><CreditCard size={17}/> Cartão</button>
                      <button type="button" aria-pressed={splitOtherMethod === 'pix'} onClick={() => setSplitOtherMethod('pix')} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-xs font-bold ${splitOtherMethod === 'pix' ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-zinc-900 text-zinc-400'}`}><QrCode size={17}/> Pix</button>
                    </div>
                  </div>
                  <label className="block text-[11px] font-bold text-zinc-300">Valor no {splitOtherMethod === 'pix' ? 'Pix' : 'cartão'}
                    <span className="mt-1 flex h-12 items-center rounded-xl border border-zinc-700/65 bg-zinc-950/60 px-3 transition-colors focus-within:border-emerald-400/80 focus-within:ring-1 focus-within:ring-emerald-400/20"><span className="mr-1 text-xs text-zinc-500">R$</span><input type="text" inputMode="numeric" value={splitOther} onChange={e => setSplitOther(formatCurrencyInput(e.target.value))} placeholder="0,00" className="w-full min-w-0 border-0 bg-transparent p-0 text-base font-black tabular-nums text-zinc-100 shadow-none outline-none focus:outline-none focus:ring-0"/></span>
                  </label>
                  <div role="status" className={`rounded-xl border p-3 text-[11px] font-bold ${splitReview().valid ? 'border-emerald-500/25 bg-emerald-500/[.08] text-emerald-300' : 'border-amber-500/25 bg-amber-500/[.06] text-amber-200'}`}>
                    <p>{splitReview().valid ? 'Valores conferidos: divisão exata.' : splitReview().errors[0] || 'Informe os valores de cada parte.'}</p>
                    <p className="mt-1 text-[10px] font-medium text-zinc-400">Total: {parseMoney(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p>
                  </div>
                  <p className="text-[10px] leading-relaxed text-zinc-500">O pagamento fica pendente até o recebimento e o acerto da entrega.</p>
                </div>
              )}
            </section>
          )}
          {activePaymentMethod === 'pix' && !splitEnabled && (
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800">
              <div className="flex flex-col">
                <span className="text-xs font-bold text-zinc-200">Pago antecipado?</span>
                <span className="text-[10px] text-zinc-500">Marque quando o Pix já foi recebido</span>
              </div>
              <button type="button" onClick={() => setActiveIsPaid(!activeIsPaid)} className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 ${activeIsPaid ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 ${activeIsPaid ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          )}

          {activePaymentMethod === 'dinheiro' && !activeIsPaid && !splitEnabled && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400">Troco para (R$)</label>
              <input type="text" inputMode="numeric" placeholder="Ex: 50,00" value={activeChangeFor} onChange={(e) => setActiveChangeFor(formatCurrencyInput(e.target.value))} className="h-12 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
            </div>
          )}

          </>}
          {origin === 'loja' && <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-zinc-400">O que é o pedido? (opcional)</span><input type="text" maxLength={180} value={manualOrderItems} onChange={e=>setManualOrderItems(e.target.value)} placeholder="Ex.: 2 Armaria e 1 Fanta 1 L" className="h-12 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-sm text-zinc-100 outline-none focus:border-emerald-500"/><span className="text-[10px] text-zinc-500">Aparece na conferência e no aviso de recebimento no WhatsApp, se autorizado.</span></label>}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-400">Observação / Portão / Complemento</label>
            <input type="text" placeholder="Ex: Ap. 11B, Portão preto..." value={activeObservation} onChange={(e) => setActiveObservation(e.target.value)} className="h-12 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
          </div>

          <details className="rounded-2xl border border-zinc-800 bg-zinc-950/35 p-3" open={isUrgent||undefined}>
          <summary className="cursor-pointer py-1 text-xs font-bold text-zinc-300">Opções adicionais{isUrgent ? ' · urgente' : ''}</summary>
          <div className={`mt-3 flex items-center justify-between p-3.5 rounded-xl transition-all border ${isUrgent ? 'bg-red-500/10 border-red-500/30' : 'bg-zinc-900/50 border-zinc-800'}`}>
            <div className="flex flex-col">
              <span className={`text-xs font-bold flex items-center gap-1.5 ${isUrgent ? 'text-red-400' : 'text-zinc-300'}`}>
                <AlertTriangle size={15} className={isUrgent ? "text-red-500" : "text-zinc-500"} /> Entrega Urgente?
              </span>
              <span className="text-[10px] text-zinc-500">Prioridade na rota</span>
            </div>
            <button type="button" onClick={() => setIsUrgent(!isUrgent)} className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 ${isUrgent ? 'bg-red-500' : 'bg-zinc-700'}`}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 ${isUrgent ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
          </details>
        </section>


         <details className="rounded-2xl border border-zinc-800 bg-zinc-950/35 p-3" open={excludeFromReports||excludeCustomerMetrics||undefined}>
           <summary className="cursor-pointer py-1 text-xs font-bold text-zinc-300">Configurações avançadas {(excludeFromReports||excludeCustomerMetrics)?'· ATIVO':''}</summary>
         <label className={`mt-3 flex items-start gap-3 rounded-2xl border p-3.5 text-xs ${excludeFromReports ? 'border-amber-500/40 bg-amber-500/[.08]' : 'border-zinc-800 bg-zinc-900/45'}`}>
          <input type="checkbox" checked={excludeFromReports} onChange={event=>setExcludeFromReports(event.target.checked)} className="mt-0.5 accent-amber-400"/>
          <span><b className="block text-zinc-200">Pedido de teste · fora dos indicadores</b><small className="mt-1 block text-[10px] leading-relaxed text-zinc-500">Não participa de rankings, horários, bairros ou volumes. Mantém o pedido no histórico; não apaga valores nem movimentos de estoque.</small></span>
         </label>
         {ownerIdentityAmongDrafts && <section className="rounded-[24px] border border-sky-500/25 bg-sky-500/[.055] p-4"><p className="text-[10px] font-black uppercase tracking-[.16em] text-sky-400">Identidade da loja detectada</p><p className="mt-1 text-sm font-black text-zinc-100">Como este lançamento deve contar?</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">Isso separa testes de vendas reais sem apagar faturamento legítimo.</p><div className="mt-3 grid gap-2">{([['owner_test','DEV / teste','Sai dos relatórios, ranking e fidelidade.'],['owner_provisional','Pedido real provisório','Conta na venda e operação; não vira pedido do Álefe.'],['store_pickup','Retirada real na loja','Conta normalmente; vincule ao cliente verdadeiro.']] as const).map(([context,label,description])=><button key={context} type="button" onClick={()=>setOwnerOrderContext(context)} className={`rounded-2xl border p-3 text-left ${ownerOrderContext===context?'border-sky-400/50 bg-sky-500/10':'border-zinc-800 bg-zinc-950/40'}`}><b className="block text-xs text-zinc-100">{label}</b><span className="mt-1 block text-[10px] text-zinc-500">{description}</span></button>)}</div></section>}

         <button type="button" onClick={() => setExcludeCustomerMetrics(v => !v)} className={`mt-3 flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left ${excludeCustomerMetrics ? 'border-violet-500/30 bg-violet-500/[.08]' : 'border-zinc-800 bg-zinc-900/45'}`}>
          <span className="mt-0.5">{excludeCustomerMetrics ? <CheckCircle2 size={16} className="text-violet-400"/> : <span className="block h-4 w-4 rounded border border-zinc-700"/>}</span>
          <span><b className="block text-xs text-zinc-200">Pedido operacional / não contar como cliente</b><small className="mt-1 block text-[10px] leading-relaxed text-zinc-500">Use para retirada de balcão ou lançamento interno. A venda continua no financeiro, mas não altera ranking, frequência ou benefícios do cliente.</small></span>
         </button>
         </details>

         <PremiumButton type="submit" size="lg" fullWidth className="mt-2" disabled={isSaving||!recovery.ready||recovery.checking||recovery.completed}>
          {isSaving ? 'Salvando...' : extraIfoodOrders.length ? `Salvar ${extraIfoodOrders.length + 1} ${(extraIfoodOrders.length + 1)===1?'pedido':'pedidos'}` : noticeSelected ? 'Salvar e autorizar avisos' : 'Salvar entrega'}
        </PremiumButton>
      </form>
      {pendingContactCustomer&&<CustomerDestinationSheet customer={customers.find(c=>c.id===pendingContactCustomer.id)||pendingContactCustomer} initialDestination={pendingPlaceDestination} addressRequired={fulfillmentMode==='delivery'} onUseTemporary={origin==='loja'?(chosenPhone,destination)=>{
        const selected=pendingContactCustomer;
        if(!selected)return;
        applyCustomerSelection(selected,chosenPhone,{id:'temporary-delivery',address:destination,maps_link:''});
        // Links antigos nunca devem apontar para outro endereço.
        setActiveMapsLink('');
        setTemporaryCustomerId(selected.id);
        setPendingContactCustomer(null);
        toast.info('Destino temporário selecionado. O cadastro do cliente não será alterado.');
      }:undefined} onClose={()=>{setPendingPlaceDestination(undefined);setPendingContactCustomer(null);}} onConfirm={(phone,address)=>{if(!applyCustomerSelection(pendingContactCustomer,phone,address))return;const choice=pendingPlaceDestination;if(choice&&address?.id===choice.address.id&&address.address===choice.address.address&&!activeExtra)setSelectedPlace({placeId:choice.placeId,bindingId:choice.bindingId,unitId:choice.unitId,customerId:pendingContactCustomer.id,addressId:address.id,addressSnapshot:address.address,unitLabel:choice.unitLabel});if(!activeExtra)setTemporaryCustomerId(null);setPendingPlaceDestination(undefined);setPendingContactCustomer(null);}} onAddAddress={origin==='ifood'?undefined:async(address,makePrimary)=>{
        const customer=pendingContactCustomer;
        if(!customer)return undefined;
        const existing=customerAddresses(customer);
        const key=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
        if(existing.some(item=>key(item.address)===key(address))){toast.warning('Endereço já está cadastrado neste cliente.');return undefined;}
        const entry:CustomerAddress={id:`addr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,address,primary:makePrimary,label:'Outro endereço'};
        const updatedAddresses=makePrimary?[...existing.map(item=>({...item,primary:false})),entry]:[...existing,entry];
        try{
          await updateCustomer(customer.id,{addresses:updatedAddresses,...(makePrimary?{address:entry.address,neighborhood:entry.neighborhood||'',maps_link:entry.maps_link||''}:{})});
          setPendingContactCustomer({...customer,addresses:updatedAddresses,...(makePrimary?{address:entry.address,neighborhood:entry.neighborhood||'',maps_link:entry.maps_link||''}:{})});
          toast.success('Novo endereço salvo no cliente existente.');
          return entry;
        }catch{toast.error('Não foi possível salvar o endereço.');return undefined;}
      }}/> }
    </div>
  );
}
