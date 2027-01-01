'use client';
import { PageHeader } from '@/components/layout/PageHeader';
import { CLIPBOARD_MANUAL_HINT, readClipboard } from '@/lib/native/clipboard';
import { SwitchTrack } from '@/components/ui/SwitchTrack';
import { MoneyKeypadSheet } from '@/components/ui/MoneyKeypadSheet';
import { MultiOrderStopCards } from '@/components/deliveries/MultiOrderStopCards';
import { OrderIdentifierSheet } from '@/components/deliveries/OrderIdentifierSheet';
import { RoutePickerSheet } from '@/components/deliveries/RoutePickerSheet';
import { routeChoice } from '@/lib/operation/routeChoice';
import { DuplicateOrderDialog } from '@/components/deliveries/DuplicateOrderDialog';
import { joinObservation, splitAddressReference } from '@/lib/operation/address-reference';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { openOrdersAtAddress } from '@/lib/operation/ligeiro-signals';
import { operationalRouteIndex, orderOperationalDate } from '@/lib/operation/contextual-orders';
import { DeliveryOriginChoices, DeliveryOriginChoice, DeliveryModalitySelector, ReceiptAuthorityChoice, type ReceiptChoice } from '@/components/deliveries/DeliveryOriginBadge';
import { operationalBackTarget } from '@/lib/native/navigation';
import { PremiumButton } from '@/components/ui/premium';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { useDeliveryFormDraft } from '@/hooks/useDeliveryFormDraft';
import { DeliveryFeeField } from '@/components/deliveries/form/DeliveryFeeField';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { effectiveFeeInput, feeField, feeInputFrom } from '@/lib/operation/delivery-fee';
import { restoreContact,type SelectionReceipt,validateDeliveryFormFields,type DeliveryPlaceSelection } from '@/lib/operation/delivery-form-draft';
import { DeliveryFormDraftPanel } from '@/components/deliveries/DeliveryFormDraftPanel';
import type {StoredDeliveryAttempt,DeliveryInboxLink} from '@/lib/operation/delivery-creation-recovery';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { readActiveOperationalRouteId, rememberActiveOperationalRouteId } from '@/lib/route-ui-storage';
import { prioritizeOpenRoutesForNewDelivery, recommendRouteForNewDelivery } from '@/lib/operation/intelligent-route-choice';
import { formatBrazilPhone, explicitBrazilPhone } from '@/lib/phone';
import { manualOrderNoticeEligible, manualOrderConsentAtSave } from '@/lib/integration/manualMessagingPolicy';

import {
  useEffect, useRef, useState, useMemo, useDeferredValue } from 'react'; import { useRouter, useSearchParams } from 'next/navigation'; import { Zap, Hash, Store, Smartphone, Banknote, QrCode, CreditCard, ChevronDown, AlertTriangle, Navigation, CheckCircle2, Link2, Info, Sparkles, ClipboardPaste, Bike, ShoppingBag, Plus, Trash2, UsersRound, TicketPercent, Timer, SlidersHorizontal, Split, FlaskConical, ClipboardList, ChevronRight, Check, Map as MapIcon } from 'lucide-react';
import { toast, operationalErrorExplanation } from '@/lib/operational-toast';
import { food99CommercialSuggestion } from '@/lib/operation/food99-commercial-suggestion';
import { firstRequiredDeliveryIssue, focusDeliveryIssue, type DeliveryFormIssue, type DeliveryFormField } from '@/lib/operation/delivery-form-feedback';
import { dateKey, routeOperationalDateKey, routeStartedAt } from '@/lib/operational-time';
import {currentOpenShift} from '@/lib/operation/shift-context';
import { paymentStateForInput, platformPaymentRecord, isPrepaidPlatformOrigin, platformPrepaidEvidence, importedPlatformPaid, platformEncoding } from '@/lib/delivery-finance';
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
import { CustomerRecognitionCard } from '@/components/customers/CustomerRecognitionCard';
import { recognizeCustomers, type CustomerRecognition } from '@/lib/customer-recognition';
import { customerPhones, customerAddresses } from '@/lib/customer-contact-book';
import type { CustomerPhone, CustomerAddress } from '@/types';
import { AddressAutocomplete } from '@/components/deliveries/AddressAutocomplete';
import { AddressParts } from '@/components/deliveries/AddressParts';
import { DestinationCard } from '@/components/deliveries/DestinationCard';
import { LocationEvidencePreview } from '@/components/deliveries/LocationEvidencePreview';
import { extractCoordinatesFromUrl, normalizeAddressText } from '@/lib/maps';
import { parseIfoodOrdersText } from '@/lib/ifood-order-parser';
import { INBOX_HANDOFF_KEY } from '@/lib/delivery-inbox';
import { parseMarketplaceOrders, parseUniversalOrders } from '@/lib/operation/marketplace-text-parser';
import { normalizeBeverageList,reconcileBeverageCatalogLinks,type BeverageCatalogLink } from '@/lib/operation/beverage-normalization';
import { OrderBeverageField } from '@/components/deliveries/OrderBeverageField';
import { isKeetaCommercialId } from '@/lib/keeta-order';
import { assessContextualParseQuality, buildIfoodParseGuide, buildIfoodRecognitionSummary } from '@/lib/ifood-parser-quality';
import { loadInboxDay } from '@/lib/delivery-inbox';
import { deliverySearchMapLink } from '@/lib/operation/delivery-create-fastlane';
import { deliveryRegistrationBusinessFeedback } from '@/lib/operation/delivery-registration-feedback';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { keepsResolvedLocation } from '@/lib/operation/resolved-location';
import { useRouteInsertions } from '@/hooks/useRouteInsertions';
import { useResolvedPin } from '@/hooks/useResolvedPin';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { customerIdentityEvidence, sameCustomerAddress, sameCustomerIdentityAddress, normalizeCustomerName, withNameAlias } from '@/lib/customer-identity';
import {
  auditOperationalAddress,
  knownOperationalNeighborhoods,
} from '@/lib/address-quality';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { platformName } from '@/components/deliveries/form/platform';
import { DeliveryDestination } from '@/components/deliveries/form/DeliveryDestination';
import { DeliveryExtras } from '@/components/deliveries/form/DeliveryExtras';
import { useOriginMemory, carryOver } from '@/components/deliveries/form/useOriginMemory';
import { DeliveryTotalBar } from '@/components/deliveries/form/DeliveryTotalBar';
import { ChangeForField, ManualItemsField, PaymentChoice, PlatformReceiptNotice, PrepaidSwitch, SplitPaymentFields, PlatformPaidNotice, PlatformPaidSwitch } from '@/components/deliveries/form/DeliveryPayment';
import { ImportOutcome, importActionLabel } from '@/components/deliveries/form/ImportOutcome';
import { consolidateImport, consolidatedPending, incomingFromOrder, isTextRevision, paymentState, IMPORT_LABELS, type ImportKey, type ImportState } from '@/lib/operation/contextualImport';
import { ImportPreview, PlatformImport } from '@/components/deliveries/form/PlatformImport';
import { DeliveryValueFields } from '@/components/deliveries/form/DeliveryValueFields';
import { OrderIdentification } from '@/components/deliveries/form/OrderIdentification';
import type { Delivery, OrderOrigin, Customer, FulfillmentMode } from '@/types';
import { defaultMarketplaceFulfillment } from '@/lib/operation/marketplace-modes';
import { hasOwnerIdentity, ownerContextFlags, type OwnerOrderContext } from '@/lib/owner-order-context';
import { addressNoteDefault } from '@/lib/customer-relationship-notes';
import { EarlierOpenRoutesNotice } from '@/components/routes/EarlierOpenRoutesNotice';
import { DeliverySectionHeader } from '@/components/deliveries/DeliverySectionHeader';
import { DeliverySectionMenu } from '@/components/deliveries/DeliverySectionMenu';

type ExtraIfoodOrderDraft = { platformPaid?:boolean|null; informedMethod?:Delivery['payment_method']; selectionReceipt?:SelectionReceipt; neighborhood?:string; id:string; selectedCustomerId?:string; orderId:string; ifoodId:string; confirmationCode:string; customerName:string; customerCharge:string; subsidy:string; paymentMethod:Delivery['payment_method']; isPaid:boolean; methodUnknown?:boolean; changeFor:string; deliveryFee?:string; address:string; phone:string; mapsLink:string; drinks:string; beverageLinks?:BeverageCatalogLink[]; observation:string; complement?:string; reference?:string; notifyWhatsapp:boolean; };

const ORIGIN_SOURCE_LABEL:Record<string,string>={ifood:'Pedido recebido pelo iFood',food99:'Pedido recebido pela 99Food',keeta:'Pedido recebido pela Keeta'};
const parsedFeeInput=(fee?:string)=>fee?feeInputFrom(Number(fee.replace(/\./g,'').replace(',','.'))):'';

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
  /** Texto importado que não informou a forma: nada é gravado sem o operador escolher. */
  const [importedMethodUnknown,setImportedMethodUnknown] = useState(false);
  /** Pagamento escolhido pela pessoa vale mais que qualquer releitura; o que só a leitura pôs, a releitura pode desfazer. */
  const paymentByOperator = useRef(false);
  const importedExtras = useRef('[]');
  // O que a última leitura escreveu: só isso pode ser trocado ou retirado por uma releitura.
  // CI-R15-08: o que a última leitura gravou (para corrigir a própria leitura) e o texto lido.
  const importedFields = useRef<ImportState>({});
  const importedText = useRef('');
  const importedPayment = useRef({prepaid:false,assumed:false});
  const importedPaymentSource=useRef<{origin:OrderOrigin;parsed:ReturnType<typeof parseIfoodOrdersText>[number]}|null>(null);
  const [keptImport,setKeptImport] = useState<string[]>([]);
  const isFood99 = origin === 'food99';
  const isKeeta = origin === 'keeta';
  const [magicText, setMagicText] = useState('');
  const deferredMagicText = useDeferredValue(magicText);
  const [siteNoteOpen, setSiteNoteOpen] = useState(false);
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
  const externalCourier=fulfillmentMode==='external_delivery';
  const [receiptPick,setReceiptPick]=useState<{origin:OrderOrigin;value:ReceiptChoice}>({origin:'loja',value:''});
  // 99Food e Keeta mantêm o habitual; no iFood (entrega própria por padrão) a exceção é declarada.
  const receiptChoice:ReceiptChoice=(receiptPick.origin===origin?receiptPick.value:'')||(origin==='ifood'?'':'platform');
  const storeReceipt=externalCourier&&receiptChoice==='store';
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
  useEffect(()=>{
    const imported=importedPaymentSource.current;
    if(!imported||imported.origin!==origin||paymentByOperator.current||marketplaceModeTouched.current)return;
    if(preferredMarketplaceMode==='external_delivery'&&importedPlatformPaid(origin,preferredMarketplaceMode,imported.parsed)){
      setReceiptPick({origin,value:'platform'});setPlatformPrepaid(true);setInformedMethod(imported.parsed.paymentMethod??null);
      importedPayment.current={prepaid:true,assumed:!platformPrepaidEvidence(origin,imported.parsed)};
    }else if(importedPayment.current.assumed){
      setPlatformPrepaid(null);setInformedMethod(null);setIsPaid(false);setImportedMethodUnknown(!imported.parsed.paymentMethod);
      importedPayment.current={prepaid:false,assumed:false};
      if(importedFields.current.payment==='pago pela plataforma')delete importedFields.current.payment;
    }
  },[preferredMarketplaceMode,origin,hasHydrated]);
  const routeSelectionTouched = useRef(Boolean(requestedRouteId));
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
  // Entregador de fora não divide cobrança na porta.
  /** A entrega da plataforma não usa parcelas; a divisão digitada fica guardada para a volta. */
  const [splitCash, setSplitCash] = useState('');
  const [splitOther, setSplitOther] = useState('');
  const [splitOtherMethod, setSplitOtherMethod] = useState<'pix' | 'cartao'>('cartao');
  const [ifoodSubsidy, setIfoodSubsidy] = useState('');
  // HF11: null = ninguém escolheu; o padrão da loja vale só enquanto for pedido manual nosso.
  const [selectedFee, setDeliveryFee] = useState<string | null>(null);
  const storeFeeDefault = useAppStore(s => s.storeSettings.manualDeliveryFeeDefault);
  const deliveryFee = effectiveFeeInput(selectedFee, origin, storeFeeDefault);
  const [hasIfoodSubsidy, setHasIfoodSubsidy] = useState(false);
  const [, setFulfillmentOptionsOpen] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [drinks, setDrinks] = useState('');
  const [beverageLinks,setBeverageLinks]=useState<BeverageCatalogLink[]>([]);
  const [manualOrderItems, setManualOrderItems] = useState('');
  const [observation, setObservation] = useState('');
  const [addressComplement, setAddressComplement] = useState('');
  const [addressReference, setAddressReference] = useState('');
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
  // Quem recebe quando a entrega não é da plataforma: null = loja; true = pago na plataforma; false = plataforma recebe, sem comprovação.
  const [platformPrepaid,setPlatformPrepaid]=useState<boolean|null>(null);
  const [informedMethod,setInformedMethod]=useState<Delivery['payment_method']>(null);
  const activeExtraDraft=extraIfoodOrders.find(draft=>draft.id===activeDraftId);
  const activePrepaid=(activeExtraDraft?activeExtraDraft.platformPaid:platformPrepaid)??null;
  const activeInformedMethod=(activeExtraDraft?activeExtraDraft.informedMethod:informedMethod)??null;
  const platformManaged=externalCourier?receiptChoice!=='store':isPrepaidPlatformOrigin(origin)&&activePrepaid!==null;
  const splitActive = splitEnabled && !externalCourier && !platformManaged;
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
  const routeInsertionLines = useRouteInsertions(rankedOpenRoutes, activeAddress, activeMapsLink);
  const activeValue = activeExtra?.customerCharge ?? value;
  const activeSubsidy = activeExtra?.subsidy ?? ifoodSubsidy;
  const activeDeliveryFee = activeExtra ? activeExtra.deliveryFee || '' : deliveryFee;
  const setActiveDeliveryFee = (next: string) => activeExtra ? updateActiveExtra({deliveryFee:next}) : setDeliveryFee(next);
  const activeHasSubsidy = activeExtra ? Boolean(activeExtra.subsidy) : hasIfoodSubsidy;
  const activePaymentMethod = activeExtra?.paymentMethod ?? paymentMethod;
  const activeIsPaid = activeExtra?.isPaid ?? isPaid;
  const activeChangeFor = activeExtra?.changeFor ?? changeFor;
  const activeDrinks = activeExtra?.drinks ?? drinks;
  const activeBeverageLinks=activeExtra?(activeExtra.beverageLinks||[]):beverageLinks;
  const setActiveBeverageLinks=(next:BeverageCatalogLink[])=>activeExtra?updateActiveExtra({beverageLinks:next}):setBeverageLinks(next);
  const activeObservation = activeExtra?.observation ?? observation;
  const activeComplement = activeExtra ? activeExtra.complement || '' : addressComplement;
  const activeReference = activeExtra ? activeExtra.reference || '' : addressReference;
  useEffect(() => { if (formIssue?.field === 'address' && activeAddress.trim()) setFormIssue(null); }, [activeAddress, formIssue]);
  const setActiveOrderId = (next: string) => activeExtra ? updateActiveExtra({orderId:next}) : setOrderId(next);
  const setActiveIfoodId = (next: string) => activeExtra ? updateActiveExtra({ifoodId:next}) : setIfoodId(next);
  const setActiveConfirmationCode = (next: string) => activeExtra ? updateActiveExtra({confirmationCode:next}) : setConfirmationCode(next);
  const setActiveCustomerName = (next: string) => activeExtra ? updateActiveExtra({customerName:next}) : setCustomerName(next);
  const setActivePhone = (next: string) => activeExtra ? updateActiveExtra({phone:next}) : setPhone(next);
  const locationPin=useResolvedPin(activeAddress,activeMapsLink,activeExtra?.id||'primary');
  const setActiveAddress = (next: string) => {
    if(!activeExtra)setSelectedPlace(null);
    if(!activeExtra)setSelectedAddressNeighborhood('');
    // R52: endereco manual novo nunca herda a localizacao antiga do contato.
    // Ponto obtido segue o endereço em que foi resolvido: bairro e complemento o conservam.
    if (activeExtra) return updateActiveExtra({address:next,mapsLink:locationPin.linkFor(next),...(keepsResolvedLocation(activeAddress,next)?{}:{neighborhood:''})});
    setMapsLink(locationPin.linkFor(next));
    return setStreetAddress(next);
  };
  const setActiveMapsLink = (next: string) => { if (!next) locationPin.forget(); return activeExtra ? updateActiveExtra({mapsLink:next}) : setMapsLink(next); };
  const setActiveValue = (next: string) => activeExtra ? updateActiveExtra({customerCharge:next}) : setValue(next);
  const setActiveSubsidy = (next: string) => activeExtra ? updateActiveExtra({subsidy:next}) : setIfoodSubsidy(next);
  const setActivePaymentMethod = (next: Delivery['payment_method']) => {if(origin==='keeta')setKeetaMethodKnown(true);if(activeExtra)return updateActiveExtra({paymentMethod:next,methodUnknown:false});setImportedMethodUnknown(false);return setPaymentMethod(next);};
  const activeMethodUnknown = activeExtra ? Boolean(activeExtra.methodUnknown) : importedMethodUnknown;
  const setActiveIsPaid = (next: boolean) => activeExtra ? updateActiveExtra({isPaid:next}) : setIsPaid(next);
  const setActivePrepaid = (next: boolean|null) => activeExtra ? updateActiveExtra({platformPaid:next}) : setPlatformPrepaid(next);
  const togglePlatform = () => { paymentByOperator.current=true; setActivePrepaid(true); setActiveChangeFor(''); setSplitEnabled(false); };
  const undoPlatform = () => { paymentByOperator.current=true; setActivePrepaid(null); if(externalCourier)setReceiptPick({origin,value:'store'}); setActiveIsPaid(false); };
  const setActiveChangeFor = (next: string) => activeExtra ? updateActiveExtra({changeFor:next}) : setChangeFor(next);
  const setActiveDrinks = (next: string) => activeExtra ? updateActiveExtra({drinks:next}) : setDrinks(next);
  const setActiveObservation = (next: string) => activeExtra ? updateActiveExtra({observation:next}) : setObservation(next);
  const setActiveComplement = (next: string) => activeExtra ? updateActiveExtra({complement:next}) : setAddressComplement(next);
  const setActiveReference = (next: string) => activeExtra ? updateActiveExtra({reference:next}) : setAddressReference(next);
  const ownerIdentityDetected = useMemo(() => hasOwnerIdentity({name: activeCustomerName, phone: activePhone}), [activeCustomerName, activePhone]);
  const ownerIdentityAmongDrafts = useMemo(() => ownerIdentityDetected || hasOwnerIdentity({name: customerName, phone}) || extraIfoodOrders.some((draft) => hasOwnerIdentity({name: draft.customerName, phone: draft.phone})), [ownerIdentityDetected, customerName, phone, extraIfoodOrders]);

  // Grupo recolhido abre sozinho quando há algo que o operador precisa ver.
  const extrasNeeded = isUrgent || excludeFromReports || excludeCustomerMetrics || ownerIdentityAmongDrafts;
  useEffect(() => { if (extrasNeeded) setExtrasOpen(true); }, [extrasNeeded, activeDraftId]);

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

  // Antes de criar outro cadastro: quem já tem este telefone ou endereço?
  const [otherPerson,setOtherPerson]=useState<string[]>([]);
  const [recognizing,setRecognizing]=useState(false);
  const recognitionKey=(id:string)=>`${activeDraftId}|${normalizeCustomerName(activeCustomerName)}|${id}`;
  const recognitions=useMemo(()=>identifiedId||customerIdentity?.kind==='existing'?[]:recognizeCustomers(customers,{name:activeCustomerName,phone:activePhone||undefined,address:fulfillmentMode==='delivery'?activeAddress||undefined:undefined}),
    [identifiedId,customerIdentity?.kind,customers,activeCustomerName,activePhone,activeAddress,fulfillmentMode]);
  const recognized=recognitions.find(row=>!otherPerson.includes(recognitionKey(row.customer.id)));
  const continueWithKnown=async(match:CustomerRecognition)=>{
    if(recognizing)return;setRecognizing(true);
    try{
      const aliases=withNameAlias(match.customer,activeCustomerName);
      if(aliases)await updateCustomer(match.customer.id,{name_aliases:aliases});
      // O destino e o telefone do pedido ficam como estão; no iFood o nome importado também.
      if(!activeExtra){setSelectedCustomerId(match.customer.id);setSelectedCustomerLabel(match.customer.name);}else updateActiveExtra({selectedCustomerId:match.customer.id});
      if(origin!=='ifood')setActiveCustomerName(match.customer.name);
    }catch(error){toast.error('Não foi possível vincular agora.',{description:operationalErrorExplanation(error)});}
    finally{setRecognizing(false);}
  };

  useEffect(() => {
    if (!hasHydrated || !inboxDraftId || !inboxDay || inboxSeeded.current) return;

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
    setImportedMethodUnknown(!parsed.paymentMethod||Boolean(parsed.paymentReview));
    const defaultMode = defaultMarketplaceFulfillment(marketplaceModes, draftOrigin);
    importedPaymentSource.current={origin:draftOrigin,parsed};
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
    setDeliveryFee(parsedFeeInput(parsed.deliveryFee));
    if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
    setIsPaid(Boolean(parsed.isPaid));
    if(parsed.paymentReview)setIsPaid(false);
    if(importedPlatformPaid(draftOrigin,defaultMode,parsed)){
      setPlatformPrepaid(true);setInformedMethod(parsed.paymentMethod??null);
      importedPayment.current={prepaid:true,assumed:!platformPrepaidEvidence(draftOrigin,parsed)};
      if(defaultMode==='external_delivery')setReceiptPick({origin:draftOrigin,value:'platform'});
    }
    setChangeFor(!parsed.financialReview&&!parsed.cashChangeReview&&parsed.changeFor ? formatCurrencyInput(parsed.changeFor.replace(/\D/g, '')) : '');
    setDrinks(normalizeBeverageList(parsed.drinks || []).join(', '));setBeverageLinks([]);
    setObservation((parsed.observations || []).join(' - '));

    toast.info('Rascunho carregado da Caixa de Entrada', {
      description:
        'Campos reconhecidos já preenchidos. Revise os dados, escolha a rota se necessária e salve.',
    });
  }, [hasHydrated, inboxDay, inboxDraftId]);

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

  const formSnapshot=useMemo(()=>({platformPrepaid,informedMethod,selectionReceipt:selectionReceipt?.id===selectedCustomerId?selectionReceipt:null,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,streetAddress,mapsLink,locationPins:locationPin.pins,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,deliveryFee,isUrgent,excludeFromReports,drinks,beverageLinks,manualOrderItems,observation,addressComplement,addressReference,keetaMethodKnown,importedMethodUnknown,isParserOpen,selectedCustomerId,selectedCustomerLabel,sameStopIdentityMode,whatsappNoticeRequested,excludeCustomerMetrics,ownerOrderContext,extraIfoodOrders,activeDraftId}),[platformPrepaid,informedMethod,selectionReceipt,magicText,origin,manualCommercialChannel,fulfillmentMode,routeId,orderId,ifoodId,confirmationCode,customerName,phone,temporaryCustomerId,selectedPlace,streetAddress,mapsLink,selectedAddressNeighborhood,value,paymentMethod,isPaid,changeFor,splitEnabled,splitCash,splitOther,splitOtherMethod,ifoodSubsidy,hasIfoodSubsidy,deliveryFee,isUrgent,excludeFromReports,drinks,beverageLinks,manualOrderItems,observation,keetaMethodKnown,importedMethodUnknown,isParserOpen,selectedCustomerId,selectedCustomerLabel,sameStopIdentityMode,whatsappNoticeRequested,excludeCustomerMetrics,ownerOrderContext,extraIfoodOrders,activeDraftId,locationPin.pins,importedMethodUnknown]);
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
      locationPin.restore((saved as {locationPins?:unknown}).locationPins);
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
      setDeliveryFee(saved.deliveryFee??null);
      setHasIfoodSubsidy(saved.hasIfoodSubsidy);
      setIsUrgent(saved.isUrgent);
      setExcludeFromReports(saved.excludeFromReports);
      setDrinks(saved.drinks);
      setBeverageLinks(saved.beverageLinks);
      setManualOrderItems(saved.manualOrderItems);
      setObservation(saved.observation);
      setAddressComplement((saved as {addressComplement?:string}).addressComplement||'');setAddressReference((saved as {addressReference?:string}).addressReference||'');
      setKeetaMethodKnown(saved.keetaMethodKnown);setImportedMethodUnknown(Boolean(saved.importedMethodUnknown));setPlatformPrepaid(saved.platformPrepaid??null);setInformedMethod(saved.informedMethod??null);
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

  const formImportState = ():ImportState => ({
    orderId, ifoodId: origin==='ifood'?ifoodId:'', confirmationCode: origin==='ifood'?confirmationCode:'',
    customerName, phone, address: streetAddress, mapsLink, value, changeFor,
    deliveryFee: selectedFee ?? '', subsidy: hasIfoodSubsidy?ifoodSubsidy:'',
    // A forma inicial do formulário não é uma escolha; só conta o que alguém informou.
    payment: paymentByOperator.current||isPaid||platformPrepaid===true||importedFields.current.payment ? paymentState(paymentMethod,isPaid,platformPrepaid===true) : '',
  });

  const applyImportValue = (key:ImportKey,next:string,parsed:ReturnType<typeof parseIfoodOrdersText>[number],written:ImportState) => {
    if(key==='orderId')setOrderId(next);
    else if(key==='ifoodId')setIfoodId(next);
    else if(key==='confirmationCode')setConfirmationCode(next);
    else if(key==='phone')setPhone(next);
    else if(key==='address')setStreetAddress(next);
    else if(key==='mapsLink')setMapsLink(next);
    else if(key==='value')setValue(next);
    else if(key==='changeFor')setChangeFor(next);
    else if(key==='deliveryFee')setDeliveryFee(next||null);
    else if(key==='subsidy'){setHasIfoodSubsidy(Boolean(next));setIfoodSubsidy(next);}
    else if(key==='payment'){
      const prepaid=next==='pago pela plataforma';
      if(prepaid){setPlatformPrepaid(true);setInformedMethod(parsed.paymentMethod??null);if(externalCourier&&receiptChoice!=='store')setReceiptPick({origin,value:'platform'});}
      else{if(importedPayment.current.prepaid)setPlatformPrepaid(null);setInformedMethod(null);}
      importedPayment.current={prepaid,assumed:prepaid&&!platformPrepaidEvidence(origin,parsed)};
      const method=(['pix','cartao','dinheiro'] as const).find(item=>next.startsWith(item));
      if(method){setPaymentMethod(method);if(isKeeta)setKeetaMethodKnown(true);if(method!=='dinheiro')setChangeFor('');}
      setIsPaid(!prepaid&&next.includes('pago'));
      setImportedMethodUnknown(!method);
    }
    else if(key==='customerName'){
      setCustomerName(next);
      if(!next){setSelectedCustomerId('');setSelectedCustomerLabel('');return;}
      const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim();
      const matches=customers.filter(customer=>fold(customer.name)===fold(next));
      const proven=matches.length===1&&customerIdentityEvidence(matches[0],next,{address:parsed.address||streetAddress,phone:parsed.phone||phone}).reusable?matches[0]:undefined;
      setSelectedCustomerId(proven?.id||'');setSelectedCustomerLabel(proven?.name||'');
      // O cadastro do cliente só completa o que o formulário e o texto não trouxeram.
      if(proven){
        if(!phone&&!written.phone&&proven.phone)setPhone(formatPhoneInput(proven.phone));
        if(!mapsLink&&!written.mapsLink&&proven.maps_link)setMapsLink(proven.maps_link);
        if(!streetAddress&&!written.address&&proven.address)setStreetAddress(proven.address);
      }
    }
  };

  // Leitura ao vivo confrontada com o formulário: prévia do que entra, do que fica e do que diverge.
  const liveImport = (()=>{
    const parsed=liveParsedOrders[0];
    if(!parsed)return null;
    const current=formImportState();
    const plan=consolidateImport({current,incoming:incomingFromOrder(origin,parsed,parsedFeeInput,receiptChoice==='store'?undefined:fulfillmentMode),previous:importedFields.current,revision:isTextRevision(importedText.current,magicText)});
    plan.conflicts=plan.conflicts.filter(item=>!keptImport.includes(`${item.key}|${item.incoming}`));
    return {plan,filled:Object.values(current).some(Boolean),pending:consolidatedPending(parsed,{...current,...plan.write},origin,fulfillmentMode)};
  })();

  const handleExecuteMagicParse = async () => {
    setActiveDraftId('primary');
    if (!magicText.trim()) { toast.error('Cole o texto do pedido antes de processar.'); return; }
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    const parsedOrders = inboxParsedRef.current
      ? [inboxParsedRef.current]
      : parseMarketplaceOrders(origin,magicText,{knownNeighborhoods});
    inboxParsedRef.current = null; const parsed=parsedOrders[0]; const identified:string[]=[];
    if (!parsed) {
      // Lote ou canais misturados: nada é lido pela metade; cada pedido vai para a revisão.
      const batch = parseUniversalOrders(magicText,'auto',{knownNeighborhoods});
      if (batch.length > 1) {
        toast.warning(`${batch.length} ${batch.length === 1 ? 'pedido identificado' : 'pedidos identificados'} neste texto.`, { description: 'Revise um por um na Caixa de Entrada. O texto foi preservado.', duration: 12000,
          action: { label: 'Revisar', onClick: () => { try { sessionStorage.setItem(INBOX_HANDOFF_KEY, magicText); } catch { toast.error('Não foi possível levar o texto. Copie e cole na Caixa de Entrada.'); return; } router.push(withCurrentOperationalReturnTo('/loja/caixa-de-entrada', true)); } } });
        return;
      }
    }
    if (!parsed) {toast.error('Não foi possível separar o texto com segurança.',{description:'Confira a plataforma, o tamanho e os números dos pedidos. O texto foi preservado.'});return}
    if((orderId.trim()&&parsed.orderId&&orderId.trim()!==parsed.orderId)||(origin==='ifood'&&ifoodId.trim()&&parsed.ifoodId&&ifoodId.trim()!==parsed.ifoodId)){
      toast.warning('Este texto pertence a outro pedido.',{description:'Abra um novo cadastro ou limpe os números do pedido atual antes de substituir os dados.'});return;
    }
    if(parsed.identityReview){toast.warning('Mais de uma identidade no texto. Os dados existentes foram preservados.');return;}
    const revision=isTextRevision(importedText.current,magicText);
    const plan=consolidateImport({current:formImportState(),incoming:incomingFromOrder(origin,parsed,parsedFeeInput,receiptChoice==='store'?undefined:fulfillmentMode),previous:importedFields.current,revision});
    for(const [key,next] of Object.entries(plan.write) as [ImportKey,string][]){applyImportValue(key,next,parsed,plan.write);identified.push(IMPORT_LABELS[key]);}
    for(const key of plan.clear)applyImportValue(key,'',parsed,plan.write);
    importedFields.current={...(revision?importedFields.current:{}),...plan.write};
    for(const key of plan.clear)delete importedFields.current[key];
    importedText.current=magicText;
    importedPaymentSource.current={origin,parsed};
    if(!parsed.paymentMethod&&!parsed.isPaid&&!externalCourier&&!paymentByOperator.current&&!formImportState().payment)setImportedMethodUnknown(true);
    if(parsed.paymentReview){if(isKeeta)setKeetaMethodKnown(false);toast.warning('Pagamento contraditório. Confira o estado antes de salvar.');}
    if(parsed.financialReview){toast.warning('Confira a composição financeira.',{description:'Valores ambíguos; a cobrança já preenchida foi preservada.'});}
    if(parsed.cashChangeReview){toast.warning('Confira o troco: valor entregue menor que a cobrança.');}
    if(parsed.drinks.length){const incoming=normalizeBeverageList(parsed.drinks);setDrinks(current=>revision||!current.trim()?incoming.join(', '):normalizeBeverageList([...current.split(',').map(item=>item.trim()).filter(Boolean),...incoming.filter(item=>!current.includes(item))]).join(', '));setBeverageLinks([]);identified.push('Bebidas')}
    if(parsed.observations.length){setObservation(current=>{const incoming=parsed.observations.join(' - ');return current&&!current.includes(incoming)?`${current} - ${incoming}`:current||incoming});identified.push('Obs')}
    const routeResolution=resolveParsedRoute(parsed.routeNumber,parsed.motoboyHint);if(routeResolution.routeId&&!routeSelectionTouched.current){setRouteId(routeResolution.routeId);identified.push(`Rota ${routeResolution.candidates[0].name}`)}
    {const nextExtras:ExtraIfoodOrderDraft[]=parsedOrders.slice(1).map((item,index)=>({id:`extra-${Date.now()}-${index}-${Math.random().toString(36).slice(2,6)}`,orderId:item.orderId,ifoodId:item.ifoodId,confirmationCode:item.confirmationCode,customerName:item.customerName,platformPaid:importedPlatformPaid('ifood',receiptChoice==='store'?undefined:fulfillmentMode,item)?true:null,informedMethod:importedPlatformPaid('ifood',receiptChoice==='store'?undefined:fulfillmentMode,item)?item.paymentMethod:null,customerCharge:item.financialReview?'':item.customerCharge||item.value||'',subsidy:item.subsidy,deliveryFee:parsedFeeInput(item.deliveryFee),paymentMethod:item.paymentMethod||'dinheiro',methodUnknown:!item.paymentMethod||Boolean(item.paymentReview),isPaid:item.isPaid,changeFor:item.changeFor?formatCurrencyInput(item.changeFor.replace(/\D/g,'')):'',address:item.address,phone:item.phone||'',mapsLink:item.mapsLink||'',drinks:normalizeBeverageList(item.drinks).join(', '),observation:item.observations.join(' - '),notifyWhatsapp:false}));
    // Adicionais intocados acompanham a releitura; se o operador mexeu, nada dele se perde.
    if(!nextExtras.length&&!revision){/* leitura complementar não apaga pedidos adicionais */}
    else if(JSON.stringify(extraIfoodOrders)===importedExtras.current){importedExtras.current=JSON.stringify(nextExtras);setExtraIfoodOrders(nextExtras);}
    else{const key=(o:ExtraIfoodOrderDraft)=>o.orderId||o.ifoodId||`${o.customerName}|${o.customerCharge}`;const kept=new Set(extraIfoodOrders.map(key));setExtraIfoodOrders([...extraIfoodOrders,...nextExtras.filter(o=>!kept.has(key(o)))]);toast.info('Os pedidos adicionais que você ajustou foram mantidos.');}}
    if(parsedOrders.length>1)identified.push(`${parsedOrders.length} pedidos reconhecidos`);
    if(!identified.length&&!plan.preserved.length&&!plan.conflicts.length){toast.error('Nenhum dado reconhecido no texto.');return}
    if(plan.conflicts.length){setIsParserOpen(true);toast.warning('O texto diverge do pedido.',{description:'Nada preenchido foi trocado. Escolha o que manter.'});return}
    if(Capacitor.isNativePlatform())void Haptics.impact({style:ImpactStyle.Heavy}).catch(()=>undefined);
    // Pendências do pedido consolidado: o que já estava preenchido conta.
    const after={...formImportState(),...plan.write};
    const firstPending=consolidatedPending(parsed,after,origin,fulfillmentMode);
    const restQuality=assessContextualParseQuality(parsedOrders.slice(1),origin,fulfillmentMode);
    const review=restQuality.review+(firstPending.length?1:0);
    const parseQuality={review,complete:parsedOrders.length-review};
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

  // Ler ao colar vale só para caixa vazia; o que já foi corrigido à mão é conferido pela própria leitura.
  const readAfterPaste = useRef(false);
  useEffect(() => {
    if (!readAfterPaste.current || !magicText.trim()) return;
    readAfterPaste.current = false;
    void handleExecuteMagicParse();
    // A leitura usa o estado deste mesmo ciclo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [magicText]);

  const handlePasteFromClipboard = async () => {
    const read = await readClipboard();
    if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
    if (read.state === 'unavailable') { toast.error('Não consegui ler a área de transferência.', { description: CLIPBOARD_MANUAL_HINT }); return; }
    const previous = magicText;
    if (previous.trim() === read.text.trim()) { toast.info('Este texto já está na caixa.'); return; }
    if (!previous.trim() && !Object.values(formImportState()).some(Boolean)) readAfterPaste.current = true;
    setMagicText(read.text);
    if (previous.trim()) toast.info('Texto anterior substituído.', { action: { label: 'Desfazer', onClick: () => setMagicText(previous) } });
  };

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
    const destination=fulfillmentMode==='delivery'?(chosenAddress??customerAddresses(c).find(item=>item.address===address)):undefined;
    // A referência guardada neste endereço também é do destino: acompanha o pedido quando não há nota própria.
    const destinationNote=addressNoteDefault(c,destination?.id);
    // V31: complemento e referência são do destino. Trocar de endereço não leva os do anterior.
    const changesAddress=Boolean(address&&activeAddress.trim()&&!sameCustomerIdentityAddress(address,activeAddress));
    if(changesAddress)setActiveComplement('');
    if(fulfillmentMode==='delivery'&&(changesAddress||!activeReference.trim()))setActiveReference(destination?.reference?.trim()||'');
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

  const [duplicateOrder, setDuplicateOrder] = useState<{ existing: Delivery; identifier: string } | null>(null);
  const showFormIssue = (field: DeliveryFormField, message: string) => {
    setFormIssue({ field, message });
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
  const swapOrigin = useOriginMemory<{orderId:string;ifoodId:string;confirmationCode:string;magicText:string;extraIfoodOrders:ExtraIfoodOrderDraft[];activeDraftId:string;hasIfoodSubsidy:boolean;ifoodSubsidy:string;deliveryFee?:string;keetaMethodKnown:boolean;importedMethodUnknown:boolean;platformPrepaid:boolean|null;informedMethod:Delivery['payment_method'];fulfillmentMode:FulfillmentMode;routeId:string}>();
  const leaveOrigin = (next: OrderOrigin) => swapOrigin(origin, next, {orderId,ifoodId,confirmationCode,magicText,extraIfoodOrders,activeDraftId,hasIfoodSubsidy,ifoodSubsidy,deliveryFee,keetaMethodKnown,importedMethodUnknown,platformPrepaid,informedMethod,fulfillmentMode,routeId});
  const returnToOrigin = (kept: ReturnType<typeof leaveOrigin>) => {
    // Primeira visita: número e texto colado não pertencem à plataforma e permanecem.
    if (!kept) {
      setOrderId(orderId); setMagicText(magicText);
      // "Pago pela plataforma" lido do texto pertence à origem anterior: em outra, a situação é reavaliada.
      if (importedPayment.current.prepaid && !paymentByOperator.current) { setPlatformPrepaid(null); setInformedMethod(null); setIsPaid(false); }
      return;
    }
    setOrderId(carryOver(orderId,kept.orderId));setMagicText(carryOver(magicText,kept.magicText));setIfoodId(kept.ifoodId);setConfirmationCode(kept.confirmationCode);
    setExtraIfoodOrders(kept.extraIfoodOrders);setActiveDraftId(kept.activeDraftId);setHasIfoodSubsidy(kept.hasIfoodSubsidy);setIfoodSubsidy(kept.ifoodSubsidy);setDeliveryFee(kept.deliveryFee??null);
    setKeetaMethodKnown(kept.keetaMethodKnown);setImportedMethodUnknown(kept.importedMethodUnknown);setPlatformPrepaid(kept.platformPrepaid);setInformedMethod(kept.informedMethod);setFulfillmentMode(kept.fulfillmentMode);setRouteId(kept.routeId);
  };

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
    if(externalCourier&&!receiptChoice){toast.warning('Informe quem recebe o pagamento deste pedido.');document.querySelector('[data-receipt-authority]')?.scrollIntoView({block:'center'});return}
    if (splitActive) {
      if (!splitAllowed) { toast.error('Pagamento dividido exige um pedido por vez. Separe os pedidos iFood para cadastrar.'); return; }
      const review = splitReview();
      if (!review.valid) { showFormIssue('value', review.errors[0] || 'Revise a divisao do pagamento.'); return; }
    }
    if(origin==='food99'&&!/^(?:\d{4}|\d{6})$/.test(orderId)){showFormIssue('order', 'Informe o número de 4 ou 6 dígitos do pedido 99Food.');return}
    if(origin==='keeta'&&!isKeetaCommercialId(orderId)){showFormIssue('order','Informe o número comercial do pedido Keeta (3 a 40 caracteres).');return}
    // Keeta pode usar rota DFL quando escolhida; os mesmos guards de rota/endereço valem para todos os canais.
    if(origin==='keeta'&&!keetaMethodKnown&&!splitActive&&!platformManaged&&platformPrepaid===null){toast.warning('Escolha a forma de pagamento identificada no pedido.');return}
    if(!(externalCourier&&platformManaged)&&!splitActive){
      const pending=importedMethodUnknown&&platformPrepaid===null?'primary':extraIfoodOrders.find(draft=>draft.methodUnknown&&draft.platformPaid==null)?.id;
      if(pending){setActiveDraftId(pending);toast.warning('Escolha a forma de pagamento: o texto não informou.');return}
    }
    if(fulfillmentMode==='delivery'&&!openRoutes.some(route=>route.id===routeId)){showFormIssue('route','Escolha uma das rotas disponíveis para esta entrega.');return}
    if(fulfillmentMode==='delivery'&&!useAppStore.getState().routes.some(route=>route.id===routeId&&route.status==='aberta'&&routeOperationalDateKey(route)===todayDateKey&&(!routeStartedAt(route)||routeSelectionTouched.current))){showFormIssue('route','A situação da rota mudou. Confira a rota e selecione novamente.');return}
    const drafts=origin==='ifood'?[{id:'primary',neighborhood:selectedAddressNeighborhood,selectedCustomerId,orderId,ifoodId,confirmationCode,customerName,customerCharge:value,subsidy:hasIfoodSubsidy?ifoodSubsidy:'',deliveryFee,paymentMethod,isPaid,platformPaid:platformPrepaid,informedMethod,changeFor,address:streetAddress,phone,mapsLink,drinks,beverageLinks,observation,notifyWhatsapp},...extraIfoodOrders]:[];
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
        const identifier = String(existingIfood.ifoodId || '').replace(/\D/g, '');
        const existing = deliveries.find(item => item.origin === 'ifood' && String(item.ifood_id || '').replace(/\D/g, '') === identifier);
        if (existing) setDuplicateOrder({ existing, identifier });
        else showFormIssue('order', 'Este ID iFood já foi cadastrado. Confira a lista de pedidos e abra o existente.');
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
      if(externalCourier&&platformManaged){
        try{await assertNewFinancialEncodingAuthorized();}
        catch(error){
          const reason=error instanceof Error?error.message:'';
          toast.warning('Cadastro pela plataforma temporariamente indisponível.',{description:(reason?reason+' ':'')+(submittedDraftLink?'Seu rascunho foi preservado. ':'')+'Marque "A loja" somente se a loja recebeu de fato.',duration:10000});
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
          if(fulfillmentMode==='delivery'&&addressKey&&drafts.length>1){const sameAddressCount=batchAddresses.filter(item=>item.key===addressKey).length;if(sameAddressCount>1){draftStopGroupId=stopGroups.get(addressKey)||draftStopGroupId||`stop-${Date.now()}-${stopGroups.size}-${Math.random().toString(36).slice(2,7)}`;stopGroups.set(addressKey,draftStopGroupId)}}let customerId='';if(draftName){const r228r3CustomerAt = Date.now(); try {customerId=await findOrCreateCustomer(draftName,{address:fulfillmentMode==='delivery'?draftAddress:undefined,phone:draftPhone||undefined,mapsLink:fulfillmentMode==='delivery'?draftMaps:undefined,confirmationCode:draft.confirmationCode||undefined,observation:(index===0?cleanObservation:draft.observation.trim())||undefined,
            ...(fulfillmentMode==='delivery'?{address_complement:(index===0?addressComplement:draft.complement||'').trim()||undefined,address_reference:(index===0?addressReference:draft.reference||'').trim()||undefined}:{}),origin,preferredCustomerId:index===0?selectedCustomerId||undefined:draft.selectedCustomerId||undefined,temporaryCustomerId:index===0&&temporaryCustomerId&&temporaryCustomerId===selectedCustomerId?temporaryCustomerId:undefined}); recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'confirmed'); } catch(customerError) {recordActionLatency('delivery_form_customer',Date.now()-r228r3CustomerAt,'failed');throw customerError;}}
          // Use the same R201 identity that the store confirms; messaging must address that document.
          deliveriesToCreate.push({id:deliveryImportDocumentId({origin,order_id:draft.orderId||undefined,ifood_id:draft.ifoodId||undefined,created_at:now},index===0?originalInboxLink.current?.dayKey:undefined) ?? createManualDeliveryId(),route_id:fulfillmentMode==='delivery'?routeId:'',fulfillment_mode:fulfillmentMode,logistics_provider:fulfillmentMode==='external_delivery'?'ifood':'dfl',...(fulfillmentMode==='pickup'?{logistics_provider:'customer' as const}:{}),stop_group_id:draftStopGroupId,origin,order_id:draft.orderId||undefined,ifood_id:draft.ifoodId||undefined,confirmation_code:draft.confirmationCode||undefined,customer_id:customerId,...(index===0&&placeSelection?{selected_place:placeSelection}:{}),customer_name:draftName||undefined,exclude_from_reports:excludeFromReports,exclude_customer_metrics:excludeCustomerMetrics||fulfillmentMode==='counter'||(fulfillmentMode==='pickup'&&!draftName),value:charge+subsidy,customer_charge:charge,ifood_subsidy:subsidy>0?subsidy:undefined,...feeField(fulfillmentMode,draft.deliveryFee),is_urgent:fulfillmentMode==='delivery'&&isUrgent,...(storeReceipt?{receipt_authority:'store' as const}:{}),...(!externalCourier&&isPrepaidPlatformOrigin(origin)&&draft.platformPaid!=null?{...platformEncoding(fulfillmentMode,draft.platformPaid),...(draft.informedMethod?{platform_informed_method:draft.informedMethod}:{})}:externalCourier&&platformManaged?{...platformPaymentRecord(),...(draft.platformPaid?{receipt_authority:'platform' as const,...(draft.informedMethod?{platform_informed_method:draft.informedMethod}:{})}:{})}:{is_paid:draft.isPaid,payment_method:splitEnabled?'dinheiro' as const:draft.paymentMethod,payment_splits:splitEnabled?splitParts():undefined,payment_state:splitEnabled?'collect_on_delivery' as const:paymentStateForInput(draft.paymentMethod,draft.isPaid,externalCourier),change_for:splitEnabled?undefined:!externalCourier&&draft.paymentMethod==='dinheiro'&&!draft.isPaid&&draft.changeFor?parseMoney(draft.changeFor):undefined}),address_string:fulfillmentMode==='delivery'?draftAddress:'',maps_link:fulfillmentMode==='delivery'?draftMaps:'',phone:draftPhone||undefined,notify_whatsapp:drafts.length===1&&draft.notifyWhatsapp,manual_contact_revision:'bot-v1-'+crypto.randomUUID(),manual_messaging_opt_in_v1:drafts.length===1&&draft.notifyWhatsapp&&(fulfillmentMode==='delivery'||fulfillmentMode==='pickup'||fulfillmentMode==='external_delivery'),observation:(index===0?cleanObservation:draft.observation.trim())||undefined,drinks:draft.drinks,drinks_catalog_links:reconcileBeverageCatalogLinks(draft.drinks,draft.beverageLinks),createdAt:now,created_at:now,updated_at:now});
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
        const cleanValue=parseMoney(value);const subsidy=(origin==='food99'||origin==='keeta')&&hasIfoodSubsidy?Math.max(0,parseMoney(ifoodSubsidy)):0;const r228r3ConfirmAt = Date.now();const manualDeliveryId = deliveryImportDocumentId({origin,order_id:(origin==='food99'||origin==='keeta')?orderId:undefined,created_at:now},originalInboxLink.current?.dayKey) ?? createManualDeliveryId();registrationStage='pedido';try {const deliveryToCreate:Delivery={id:manualDeliveryId,route_id:fulfillmentMode==='delivery'?routeId:'',fulfillment_mode:fulfillmentMode,logistics_provider:fulfillmentMode==='delivery'?'dfl':origin==='keeta'?'keeta':origin==='food99'?'food99':'customer',...(fulfillmentMode==='pickup'?{logistics_provider:'customer' as const}:{}),stop_group_id:stopGroupId,origin,...(origin==='loja'&&manualCommercialChannel==='whatsapp'?{manual_commercial_channel:'whatsapp' as const}:{}),order_id:(origin==='food99'||origin==='keeta')?orderId:undefined,customer_id:customerId,...(placeSelection?{selected_place:placeSelection}:{}),customer_name:customerName.trim()||undefined,exclude_from_reports:excludeFromReports,exclude_customer_metrics:excludeCustomerMetrics||fulfillmentMode==='counter'||(fulfillmentMode==='pickup'&&!customerName.trim()),...(ownerOrderContext?ownerContextFlags(ownerOrderContext):{}),value:cleanValue+subsidy,customer_charge:cleanValue,ifood_subsidy:subsidy||undefined,...feeField(fulfillmentMode,deliveryFee),is_urgent:fulfillmentMode==='delivery'?isUrgent:false,...(storeReceipt?{receipt_authority:'store' as const}:{}),...(!externalCourier&&platformManaged?{...platformEncoding(fulfillmentMode,platformPrepaid===true),...(informedMethod?{platform_informed_method:informedMethod}:{})}:platformManaged?{...platformPaymentRecord(),...(platformPrepaid?{receipt_authority:'platform' as const,...(informedMethod?{platform_informed_method:informedMethod}:{})}:{})}:{is_paid:isPaid,payment_method:splitEnabled?'dinheiro' as const:paymentMethod,payment_splits:splitEnabled?splitParts():undefined,payment_state:splitEnabled?'collect_on_delivery' as const:paymentStateForInput(paymentMethod,isPaid,externalCourier),change_for:splitEnabled?undefined:!externalCourier&&paymentMethod==='dinheiro'&&!isPaid&&changeFor?parseMoney(changeFor):undefined}),address_string:customerAddress,maps_link:fulfillmentMode==='pickup'?'':mapsLink.trim()||resolvedMapsLink,phone:rawPhone||undefined,notify_whatsapp:notifyWhatsapp,manual_order_items:origin==='loja'?(manualOrderItems.trim().slice(0,180)||undefined):undefined,manual_contact_revision:'bot-v1-'+crypto.randomUUID(),manual_messaging_opt_in_v1: notifyWhatsapp && origin === 'loja' && fulfillmentMode === 'delivery' || (notifyWhatsapp && origin === 'loja' && fulfillmentMode === 'pickup') || (notifyWhatsapp && origin !== 'loja' && (fulfillmentMode === 'delivery' || fulfillmentMode === 'pickup'||fulfillmentMode==='external_delivery')),observation:cleanObservation||undefined,...(fulfillmentMode==='delivery'?{address_complement:addressComplement.trim()||undefined,address_reference:addressReference.trim()||undefined}:{}),drinks,drinks_catalog_links:reconcileBeverageCatalogLinks(drinks,beverageLinks),createdAt:now,created_at:now,updated_at:now};pendingAttempt=recovery.reserve([deliveryToCreate],submittedDraftLink,originalInboxLink.current);await addDelivery(deliveryToCreate);if(!recovery.accountCurrent())return;recordActionLatency('delivery_form_confirm',Date.now()-r228r3ConfirmAt,'confirmed');}catch(confirmError){recordActionLatency('delivery_form_confirm',Date.now()-r228r3ConfirmAt,'failed');throw confirmError;}registrationStage='finalizacao';toast.success(origin==='keeta'?`Pedido Keeta cadastrado ${fulfillmentMode==='delivery'?'na rota DFL.':'com entrega parceira.'}`:origin==='food99'?`Pedido 99Food cadastrado ${fulfillmentMode==='delivery'?'na rota DFL.':'com entrega parceira.'}`:stopGroupId?'Entrega adicionada à parada existente.':'Entrega cadastrada com sucesso!');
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
        ? 'Sua conta não tem permissão para gravar. Entre novamente e confira o acesso.'
        : code === 'unavailable' || code === 'firestore/unavailable'
        ? 'O sistema está sem resposta. Confira a conexão antes de tentar novamente.'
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
      const details = businessFeedback?.description ?? `${explanation} Etapa: ${registrationStage}${safeCode ? ` · Código: ${safeCode}` : ' · Sem código de erro'}.`;
      toast.error(businessFeedback?.title ?? 'Não foi possível cadastrar a entrega.',{description:details,duration:9000});
    }finally{if(deliveryConfirmationTimer.current)clearTimeout(deliveryConfirmationTimer.current);deliveryConfirmationTimer.current=null;setSlowDeliveryConfirmation(false);submitFlight.current=false;setIsSaving(false)}
  };

  if(!isSaving&&(recovery.completed||!recovery.ready))return <section className="space-y-3"><DeliveryCreationRecovery recovery={recovery} busy={false}/>{!recovery.ready&&!recovery.issue&&<p role="status" className="text-xs text-zinc-400">Conferindo tentativas locais…</p>}<button type="button" disabled={recovery.checking} onClick={()=>{localDraft.stop();router.replace(safeReturnTo||deliveriesReturn);}} className="min-h-12 w-full rounded-xl border border-zinc-700 text-sm font-bold disabled:opacity-40">Voltar aos pedidos</button></section>;
  if(localDraft.phase!=='ready'&&localDraft.phase!=='detached')return <DeliveryFormDraftPanel phase={localDraft.phase} savedAt={localDraft.savedAt} issue={localDraft.issue} canRestore={localDraft.canRestore} onRestore={localDraft.restore} onDiscard={localDraft.discardSaved} onDetach={localDraft.detach} onBack={()=>{localDraft.stop();router.replace(safeReturnTo||deliveriesReturn);}}/>;
  return (
    <div data-dfl-r78-form="new" data-dfl-unsaved-form={draftGuard.dirty?'true':undefined} onChangeCapture={draftGuard.markDirty} onClickCapture={event=>{const target=event.target as HTMLElement;if(target.closest('button')&&!target.closest('[data-dfl-leave],[data-dfl-section-jump],button[type="submit"]'))draftGuard.markDirty();}} className="relative flex flex-col gap-4 animate-in fade-in duration-300">
      {draftGuard.dialog}
      {duplicateOrder && <DuplicateOrderDialog existing={duplicateOrder.existing} identifier={duplicateOrder.identifier}
        onClose={() => setDuplicateOrder(null)}
        onCorrect={() => { setDuplicateOrder(null); window.setTimeout(() => showFormIssue('order', 'Confira o ID iFood informado.'), 80); }}
        onOpenExisting={() => { setDuplicateOrder(null); router.push('/entregas/details?id=' + encodeURIComponent(duplicateOrder.existing.id)); }} />}
      {localDraft.issue&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">{localDraft.issue}</p>}
      <DeliveryCreationRecovery recovery={recovery} busy={isSaving}/>
      {isSaving && slowDeliveryConfirmation && <p role="status" aria-live="polite" className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs font-semibold text-sky-200">Pedido preparado; aguardando confirmação do servidor. Não toque novamente em salvar. Os tempos de cliente e gravação podem ser vistos em Mais · Diagnóstico.</p>}
      <PageHeader title="Nova entrega" to="/entregas" backLabel="Voltar aos pedidos" backAttrs={{'data-dfl-leave':'true'}} onBack={() => draftGuard.requestLeave()} globalSearch={false}
        action={<div className="flex items-center gap-2">{localDraft.savedAt&&<span data-draft-saved="true" className="shrink-0 text-xs font-semibold text-emerald-300"><span className="hidden min-[360px]:inline">Rascunho </span>salvo</span>}<DeliverySectionMenu/></div>}/>


      {sameStopSource && (
        <section aria-label="Segundo pedido na mesma parada" className="rounded-[24px] border border-violet-500/35 bg-violet-500/[.07] p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-violet-500/20 text-violet-300"><UsersRound size={20}/></span>
            <div className="min-w-0"><p className="text-xs font-black text-violet-300">Mais um pedido · mesma parada</p>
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
          <p className="mt-2 text-[11px] text-zinc-500">Pedido novo: valor, forma de pagamento, código e bebidas são preenchidos individualmente.</p>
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
      <section data-delivery-section="origin" className="scroll-mt-24 space-y-2"><h2 className="text-[11px] font-semibold text-zinc-500">Origem do pedido</h2><DeliveryOriginChoices origin={origin} onSite={()=>setSiteNoteOpen(open=>!open)} manualChannel={manualCommercialChannel} onDirectChannel={channel=>{directChannelTouched.current=true;setManualCommercialChannel(channel==='whatsapp'?'whatsapp':null);}}>
        <DeliveryOriginChoice channel="dfl" selected={origin==='loja'} onClick={() => { const kept=leaveOrigin('loja');
            marketplaceModeTouched.current=true;setOrigin('loja');
            if(!directChannelTouched.current){setManualCommercialChannel(directChannelDefault==='whatsapp'?'whatsapp':null);directChannelTouched.current=true;}
            if (fulfillmentMode === 'external_delivery') setFulfillmentMode('delivery');
            setOrderId('');setIfoodId('');setConfirmationCode('');setMagicText(''); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="ifood" selected={origin==='ifood'} onClick={() => { const kept=leaveOrigin('ifood'); marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('ifood'); setIsParserOpen(true); const mode=marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'ifood'); setFulfillmentMode(mode); if (mode === 'external_delivery') setRouteId(''); setFulfillmentOptionsOpen(false); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="food99" selected={origin==='food99'} onClick={() => { const kept=leaveOrigin('food99');
            marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('food99'); setIsParserOpen(true);
            setFulfillmentOptionsOpen(false);
            const mode=marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'food99');
            setFulfillmentMode(mode);
            if (mode === 'external_delivery') setRouteId('');
            setIfoodId('');
            setConfirmationCode('');
            setExtraIfoodOrders([]); returnToOrigin(kept); }}/>
        <DeliveryOriginChoice channel="keeta" selected={origin==='keeta'} onClick={() => { const kept=leaveOrigin('keeta');
            marketplaceModeTouched.current = Boolean(requestedRouteId&&fulfillmentMode==='delivery'); setOrigin('keeta'); setKeetaMethodKnown(false); setFulfillmentMode(marketplaceModeTouched.current?'delivery':defaultMarketplaceFulfillment(marketplaceModes,'keeta')); setFulfillmentOptionsOpen(false);
            if(!marketplaceModeTouched.current)setRouteId(''); setOrderId(''); setIfoodId(''); setConfirmationCode('');
            setExtraIfoodOrders([]); setMagicText(''); setIsParserOpen(true); setHasIfoodSubsidy(false); setIfoodSubsidy(''); setDeliveryFee(null); returnToOrigin(kept); }}/>
      </DeliveryOriginChoices>
      {siteNoteOpen&&<div data-site-orders-note="true" className="space-y-2 rounded-2xl bg-sky-500/[.08] p-3"><p className="text-xs font-bold text-sky-200">Ligeiro · Não precisa cadastrar novamente.</p><p className="text-[11px] leading-relaxed text-zinc-300">Os pedidos feitos no Site chegam sozinhos pela Caixa de Entrada, com os dados e a identidade originais.</p><button type="button" onClick={()=>router.push('/loja/caixa-de-entrada')} className="min-h-11 w-full rounded-xl bg-sky-500/20 text-xs font-bold text-sky-200">Abrir pedidos do Site</button></div>}
      </section>

      <DeliveryModalitySelector key={origin} origin={origin} mode={fulfillmentMode} onChange={mode=>{marketplaceModeTouched.current=true;if(mode!=='external_delivery'&&importedPayment.current.assumed&&!paymentByOperator.current){setPlatformPrepaid(null);setInformedMethod(null);setIsPaid(false);setImportedMethodUnknown(true);importedPayment.current={prepaid:false,assumed:false};if(importedFields.current.payment==='pago pela plataforma')delete importedFields.current.payment;setExtraIfoodOrders(current=>current.map(extra=>extra.platformPaid&&!extra.isPaid?{...extra,platformPaid:null,methodUnknown:!extra.informedMethod,informedMethod:null}:extra));}setFormIssue(null);setFulfillmentOptionsOpen(false);setFulfillmentMode(mode);if(mode!=='delivery')setRouteId('');}}/>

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
        <PlatformImport origin={origin} hint={liveImport?.filled ? '' : undefined} text={magicText} onText={setMagicText} onPaste={handlePasteFromClipboard} onPasteIntoEmpty={()=>{if(!Object.values(formImportState()).some(Boolean))readAfterPaste.current=true;}} onRead={handleExecuteMagicParse} actionLabel={importActionLabel(liveImport?.filled?liveImport.plan:null)} inputRef={parserInputRef} note="Revise os dados encontrados antes de cadastrar. O que você preencheu permanece.">
          {liveImport?.filled && !parserUpdating && <ImportOutcome plan={liveImport.plan} pending={liveImport.pending} storeDelivery={fulfillmentMode==='delivery'}
            onKeep={conflict=>setKeptImport(list=>[...list,`${conflict.key}|${conflict.incoming}`])}
            onUse={(key,next)=>{const parsed=liveParsedOrders[0];if(!parsed)return;if(key==='payment')paymentByOperator.current=true;applyImportValue(key,next,parsed,{});importedFields.current={...importedFields.current,[key]:next};}} />}
          {!liveImport?.filled && (isFood99||isKeeta) && magicText.trim() && <ImportPreview origin={origin} updating={parserUpdating} parsed={liveParsedOrders[0]}
            paymentLabel={liveParsedOrders[0]&&!liveParsedOrders[0].paymentReview?(importedPlatformPaid(origin,receiptChoice==='store'?undefined:fulfillmentMode,liveParsedOrders[0])?'Pago pela plataforma':platformManaged?'Pela plataforma':liveParsedOrders[0].paymentMethod||''):''}
            drinks={liveParsedOrders[0]?.drinks.join(', ')||''}
            warning={liveParseQuality.issues.some(item=>item.fields.includes('endereço'))?'Informe o endereço da entrega.':undefined} />}
          {!liveImport?.filled && !isFood99 && !isKeeta && magicText.trim().length > 0 && (
            <div ref={parserGuideRef} aria-busy={parserUpdating} className="dfl-parser-guide sticky top-[calc(var(--dfl-safe-top)+8px)] z-20 rounded-2xl border border-zinc-700/80 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2"><p className="text-[11px] font-black text-zinc-400">Guia de preenchimento</p><span className="text-[11px] font-bold text-zinc-600">revisão dos dados</span></div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-zinc-400">Reconhecimento ao vivo</span>
                <span role="status" className="text-[11px] font-bold text-emerald-300">{parserUpdating ? 'Atualizando leitura…' : `${liveRecognition.items.length} dados identificados`}</span>
              </div>
              {liveRecognition.items.length > 0 && (
                <details className="mt-2 text-xs text-zinc-400"><summary className="cursor-pointer py-1">Ver dados reconhecidos</summary><div className="mt-2 flex flex-wrap gap-1.5">
                  {liveRecognition.items.map((item) => (
                    <span key={`${item.key}-${item.label}`} className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${item.tone==='financial'?'border-amber-500/25 bg-amber-500/[.08] text-amber-200':item.tone==='logistics'?'border-sky-500/25 bg-sky-500/[.08] text-sky-300':item.tone==='attention'?'border-violet-500/25 bg-violet-500/[.08] text-violet-300':'border-emerald-500/20 bg-emerald-500/[.08] text-emerald-300'}`}>
                      <CheckCircle2 size={11} /> {item.label}
                    </span>
                  ))}
                </div></details>
              )}
              {liveRecognition.financial.some((item)=>item.subsidy) && (
                <div className="mt-2 space-y-1.5 rounded-xl border border-amber-500/20 bg-amber-500/[.06] px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-amber-300"><TicketPercent size={12}/> Composição do pedido</p>
                  {liveRecognition.financial.filter((item)=>item.subsidy).map((item)=><p key={`financial-${item.index}`} className="text-[11px] leading-relaxed text-zinc-300"><b className="text-zinc-100">{item.title}:</b> cliente paga {item.customerCharge?`R$ ${item.customerCharge}`:'valor não identificado'} + cupom iFood R$ {item.subsidy}{item.total?` = total R$ ${item.total}`:''}</p>)}
                </div>
              )}
              {liveParseQuality.issues.length > 0 && liveRecognition.items.length > 0 && (
                <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.06] px-3 py-2 text-[11px] text-amber-200">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  <span>Falta conferir: {Array.from(new Set(liveParseQuality.issues.flatMap((item) => item.fields))).join(', ')}.</span>
                </div>
              )}
              <div className="mt-2 grid grid-cols-2 gap-1.5 min-[390px]:grid-cols-3">
                {liveGuide.map((item)=><div key={item.key} className={`min-w-0 rounded-xl border px-2.5 py-2 ${item.state==='complete'?'border-emerald-500/25 bg-emerald-500/[.08]':item.state==='partial'?'border-amber-500/25 bg-amber-500/[.07]':'border-zinc-800 bg-zinc-900/55'}`}><div className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.state==='complete'?'bg-emerald-400':item.state==='partial'?'bg-amber-400':'bg-zinc-700'}`}/><b className={`truncate text-[11px] ${item.state==='complete'?'text-emerald-300':item.state==='partial'?'text-amber-300':'text-zinc-500'}`}>{item.label}</b><span className="sr-only">{item.state==='complete'?'Identificado':item.state==='partial'?'Incompleto':'Não identificado'}</span></div><p title={item.value||item.hint} className="mt-1 truncate text-[11px] text-zinc-300">{item.value||item.hint}</p>{item.state==='partial'&&item.value&&<p className="mt-1 text-[11px] text-amber-200">{item.hint}</p>}</div>)}
              </div>
              {liveParsedOrders.length>1&&<p className="mt-2 text-[11px] font-bold text-violet-300">{liveParsedOrders.length} {liveParsedOrders.length===1?'pedido detectado':'pedidos detectados'} · revisão individual antes de salvar</p>}
            </div>
          )}
        </PlatformImport>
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

        {origin === 'ifood' && extraIfoodOrders.length > 0 && (
          <MultiOrderStopCards activeId={activeDraftId} separateStops={fulfillmentMode === 'delivery' && extraIfoodOrders.some(draft => draft.address.trim() && draft.address.trim().toLocaleLowerCase('pt-BR') !== streetAddress.trim().toLocaleLowerCase('pt-BR'))} onEdit={id => { setActiveDraftId(id); window.setTimeout(() => document.getElementById('dfl-delivery-order')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}
            orders={[{ id: 'primary', orderId, ifoodId }, ...extraIfoodOrders.map(draft => ({ id: draft.id, orderId: draft.orderId, ifoodId: draft.ifoodId }))]}
            onRemove={id => { setExtraIfoodOrders(current => current.filter(draft => draft.id !== id)); if (activeDraftId === id) setActiveDraftId('primary'); }} />
        )}
        {origin !== 'loja' && <OrderIdentification origin={origin} dflLogistics={fulfillmentMode === 'delivery'}
          orderId={origin === 'ifood' ? activeOrderId : orderId} onOrderId={origin === 'ifood' ? setActiveOrderId : setOrderId}
          ifoodId={activeIfoodId} onIfoodId={setActiveIfoodId} code={activeConfirmationCode} onCode={setActiveConfirmationCode}>
          {origin === 'ifood' && <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-violet-500/[.07] p-3">
            <div><p className="text-xs font-bold text-zinc-100">Mais pedidos neste endereço?</p><p className="mt-0.5 text-[11px] text-zinc-400">Uma parada física; clientes, IDs e códigos ficam separados.</p></div>
            <button type="button" onClick={() => {
              const id=`manual-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
              const copied=restoreContact({name:activeCustomerName,phone:activePhone,address:activeAddress,mapsLink:activeMapsLink,observation:activeObservation,neighborhood:activeExtra?activeExtra.neighborhood||'':selectedAddressNeighborhood},activeExtra?activeExtra.selectionReceipt:selectionReceipt,identifiedId||'');
              setExtraIfoodOrders(current => [...current, {id,orderId:'',ifoodId:'',confirmationCode:'',customerName:copied.name,customerCharge:'',subsidy:'',deliveryFee:'',paymentMethod:activePaymentMethod,isPaid:false,changeFor:'',address:activeAddress,phone:copied.phone,mapsLink:activeMapsLink,drinks:'',observation:copied.observation,notifyWhatsapp:false}]);
              setActiveDraftId(id);
            }} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 text-[11px] font-black text-violet-300"><Plus size={13}/> Adicionar</button>
          </div>
          {activeExtra && <button type="button" onClick={() => {setExtraIfoodOrders(current => current.filter(draft => draft.id !== activeDraftId));setActiveDraftId('primary');}} className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/[.06] px-3 text-[11px] font-bold text-red-300"><Trash2 size={14}/> Remover somente este pedido</button>}
          </>}
          {origin === 'food99' && suggestedFood99 && !orderId && <section aria-label="Sugestão de sequência 99Food" className="mt-2 space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/[.05] p-3"><p className="text-[11px] font-bold text-zinc-400">Último número observado no expediente <strong data-dfl-food99-anchor="true" className="ml-1 font-mono text-zinc-200">{suggestedFood99.anchor}</strong></p><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[11px] text-sky-300">Próximo número sugerido</p><strong data-dfl-food99-next="true" className="font-mono text-xl text-sky-200">{suggestedFood99.code}</strong></div><button type="button" onClick={()=>setOrderId(suggestedFood99.code)} className="min-h-11 rounded-lg border border-sky-500/40 px-3 text-[11px] font-bold text-sky-200">Usar sugestão</button></div><p className="text-[11px] text-zinc-400">Confira no pedido original. Não é código de confirmação nem reserva de número.</p><details className="rounded-lg border border-zinc-800 p-2"><summary className="cursor-pointer text-[11px] font-bold text-zinc-400">Últimos pedidos observados</summary><ul className="mt-1 space-y-1">{suggestedFood99.recent.map(item=><li key={item.id} className="flex items-center justify-between text-xs text-zinc-300"><span className="font-mono">{item.code}</span><span className="text-[11px] text-zinc-500">Registrado</span></li>)}</ul></details></section>}
        </OrderIdentification>}

        <section data-delivery-section="customer" className="flex scroll-mt-24 flex-col gap-3">
          <h2 className="sr-only">Cliente</h2>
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
            <IdentifiedCustomer id={identifiedId} name={activeCustomerName} deliveries={deliveries} addressCount={(found=>found?customerAddresses(found).length:0)(customers.find(item=>item.id===identifiedId))} onAlter={() => {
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
          {recognized&&<CustomerRecognitionCard typedName={activeCustomerName} sourceLabel={ORIGIN_SOURCE_LABEL[origin]||'Pedido informado agora'} match={recognized} others={recognitions.length-1} busy={recognizing}
            onContinue={()=>void continueWithKnown(recognized)} onReviewName={()=>router.push(`/clientes/editar?id=${encodeURIComponent(recognized.customer.id)}`)} onOtherPerson={()=>setOtherPerson(old=>[...old,recognitionKey(recognized.customer.id)])}/>}
          {customerIdentity && customerIdentity.kind!=='new' && !recognized && !identifiedId && (
            <div className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${customerIdentity.kind === 'existing' ? 'border-emerald-500/25 bg-emerald-500/[.07] text-emerald-300' : customerIdentity.kind === 'multiple' || customerIdentity.kind === 'same_address' ? 'border-amber-500/25 bg-amber-500/[.07] text-amber-300' : 'border-violet-500/25 bg-violet-500/[.07] text-violet-300'}`}>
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
                className="h-12 w-full rounded-2xl border border-zinc-800 bg-zinc-900/55 px-4 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

          </div>
          {noticeEligible && (
            <div data-dfl-whatsapp-compact="true">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-bold text-zinc-100">
                <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={whatsappNoticeRequested}
                  onChange={event=>setWhatsappNoticeRequested(event.target.checked)} />
                <span>Avisar pelo WhatsApp</span>
              </label>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                {whatsappNoticeRequested?'Ao salvar marcado, confirmo que o cliente autorizou os avisos neste telefone.':'Avisos desativados para este pedido.'}{fulfillmentMode==='external_delivery'&&' Somente preparo e pronto; sem avisos de rota DFL.'}
              </p>
            </div>
          )}
          {origin === 'ifood' && extraIfoodOrders.length > 0 && <p className="text-xs text-amber-300">Pedidos iFood em lote: mensagens individuais desativadas para não aproveitar a autorização de outro pedido. Para avisar, cadastre cada pedido separadamente.</p>}
        </section>

        {fulfillmentMode === 'delivery' && (
          <>
        <DeliveryDestination cardKey={activeDraftId+':'+(identifiedId||'')+':'+(selectedPlace?.placeId||'')} partsKey={activeExtra?.id || 'primary'}
          address={activeAddress} neighborhood={activeExtra?activeExtra.neighborhood||'':selectedAddressNeighborhood} mapsLink={activeMapsLink} origin={origin}
          pinOrigin={locationPin.origin} completed={locationPin.completed} issue={formIssue?.field === 'address' ? formIssue.message : null} audit={addressAudit}
          onAddress={setActiveAddress} onParts={setActiveAddress}
          onNeighborhood={next=>activeExtra?updateActiveExtra({neighborhood:next}):setSelectedAddressNeighborhood(next)}
          onMapsLinkDetected={setActiveMapsLink} onManualLink={setActiveMapsLink}
          customerId={identifiedId||undefined} onUseKnown={entry=>{setActiveAddress(entry.address);if(activeExtra)updateActiveExtra({neighborhood:entry.neighborhood||''});else setSelectedAddressNeighborhood(entry.neighborhood||'');setActiveMapsLink(activeMapsLink.trim()||entry.maps_link||'');}}
          complement={activeComplement} reference={activeReference} onComplement={setActiveComplement} onReference={setActiveReference}
          onMoveReference={(address,reference)=>{setActiveAddress(address);setActiveReference(joinObservation(activeReference,reference));}}>
          {openAtAddress&&<LigeiroNote domain="rotas" text={openAtAddress}/>}
        </DeliveryDestination>

          </>
        )}
        <section data-delivery-section="drinks" className="flex scroll-mt-24 flex-col gap-3 border-t border-zinc-800 pt-5">
          <OrderBeverageField value={activeDrinks} key={activeDraftId} onChange={setActiveDrinks} links={activeBeverageLinks} onLinksChange={setActiveBeverageLinks} />
          <DeliveryValueFields origin={origin} value={activeValue} invalid={formIssue?.field === 'value'}
            onValue={raw => { setActiveValue(formatCurrencyInput(raw)); if (formIssue?.field === 'value') setFormIssue(null); }}
            subsidyActive={activeHasSubsidy} subsidy={activeSubsidy} onSubsidy={raw => setActiveSubsidy(formatCurrencyInput(raw))}
            onSubsidyToggle={() => { if (activeExtra) updateActiveExtra({subsidy:activeHasSubsidy?'':'0,00'}); else { setHasIfoodSubsidy(current => !current); if (activeHasSubsidy) setIfoodSubsidy(''); } }} />

          {fulfillmentMode === 'delivery' && <DeliveryFeeField value={activeDeliveryFee} orderValue={parseMoney(activeValue||'0')+(activeHasSubsidy?parseMoney(activeSubsidy||'0'):0)} isStoreDefault={!activeExtra && selectedFee===null && deliveryFee!==''} onEditDefault={!activeExtra && !['ifood','food99','keeta'].includes(origin) ? () => router.push(withCurrentOperationalReturnTo('/mais/preferencias',true)) : undefined} onChange={setActiveDeliveryFee} mask={formatCurrencyInput} />}

          {origin === 'loja' && <ManualItemsField value={manualOrderItems} onValue={setManualOrderItems} />}
        </section>

        <section className="flex flex-col gap-3 border-t border-zinc-800 pt-5">
          {externalCourier&&<ReceiptAuthorityChoice platformName={origin==='food99'?'99Food':origin==='keeta'?'Keeta':'iFood'} value={receiptChoice} onChange={value=>{paymentByOperator.current=true;setActivePrepaid(value==='platform'?activePrepaid??false:null);setReceiptPick({origin,value});}}/>}
          {externalCourier&&!receiptChoice?null:platformManaged?(activePrepaid===true?<PlatformPaidNotice method={activeInformedMethod} onUndo={undoPlatform}/>:<><PlatformReceiptNotice/>{!externalCourier&&<PlatformPaidSwitch checked={false} onToggle={togglePlatform}/>}</>):<>
          {!externalCourier&&isPrepaidPlatformOrigin(origin)&&<PlatformPaidSwitch checked={false} onToggle={togglePlatform}/>}
          <PaymentChoice method={activePaymentMethod} methodKnown={(!isKeeta||keetaMethodKnown)&&!activeMethodUnknown} isPaid={activeIsPaid} keepFormsWhenPaid={isKeeta||activeMethodUnknown} externalCourier={externalCourier}
            splitEnabled={splitActive} canSplit={!externalCourier && !activeExtra && extraIfoodOrders.length === 0 && !activeIsPaid} onToggleSplit={() => setSplitEnabled(current => !current)}
            onMethod={method => { paymentByOperator.current=true; setActivePaymentMethod(method); if (method !== 'pix' && !isKeeta) setActiveIsPaid(false); }} />
          {!activeExtra && extraIfoodOrders.length === 0 && !activeIsPaid && splitActive && <SplitPaymentFields cash={splitCash} onCash={raw => setSplitCash(formatCurrencyInput(raw))}
            other={splitOther} onOther={raw => setSplitOther(formatCurrencyInput(raw))} otherMethod={splitOtherMethod} onOtherMethod={setSplitOtherMethod} review={splitReview()} total={parseMoney(value)} />}
          {activePaymentMethod === 'pix' && !splitActive && <PrepaidSwitch checked={activeIsPaid} onToggle={() => { paymentByOperator.current=true; setActiveIsPaid(!activeIsPaid); }} />}
          {!externalCourier && activePaymentMethod === 'dinheiro' && !activeIsPaid && !splitActive && <ChangeForField value={activeChangeFor} onValue={raw => setActiveChangeFor(formatCurrencyInput(raw))} />}
          </>}
        </section>

        <div className="flex flex-col gap-3 border-t border-zinc-800 pt-5">
        {fulfillmentMode === 'delivery' && (
          <>
            {openRoutes.length === 0 && <div className="mb-3 empty:hidden"><EarlierOpenRoutesNotice/></div>}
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
                <span><strong className="block text-sm text-amber-300">Nenhuma rota aberta de hoje</strong><span className="mt-1 block text-xs text-zinc-300">Toque aqui para abrir a criação de rota.</span></span>
                <span className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-zinc-950">+ Criar rota agora</span>
              </button>
            )}
        {/* ROTA */}
        <section id="dfl-delivery-route" data-delivery-section="route" className={`scroll-mt-24 transition-colors ${formIssue?.field === 'route' ? 'rounded-2xl ring-1 ring-red-500/40' : ''}`}>
          <h2 className="sr-only">Rota de entrega</h2>
        <div className="relative flex flex-col gap-2">
          <RoutePickerSheet selectedId={routeId}
            order={{ title: origin === 'loja' ? `Pedido da loja${customerName.trim() ? ' · ' + customerName.trim() : ''}` : `Pedido ${platformName(origin)}`,
              detail: [selectedAddressNeighborhood, orderId.trim() ? '#' + orderId.trim().replace(/^#/, '') : ''].filter(Boolean).join(' · ') || undefined,
              value: Number(value.replace(/\./g, '').replace(',', '.')) || undefined }} auto={!routeSelectionTouched.current} invalid={formIssue?.field === 'route'} describedBy={formIssue?.field === 'route' ? 'dfl-delivery-route-error' : undefined}
            routes={rankedOpenRoutes.map(r => ({ ...routeChoice(r, deliveries), insertion: routeInsertionLines.get(r.id) }))}
            onSelect={id => { routeSelectionTouched.current = true; setRouteId(id); rememberActiveOperationalRouteId(id); setFormIssue(null); }}
            onCreate={() => router.push(`/rotas/nova?date=${encodeURIComponent(historicalContext ? todayDateKey : returnDate || todayDateKey)}`)} />
          {!routeId && openRoutes.length > 0 && !openRoutes.some(r => !routeStartedAt(r)) && <p role="status" className="text-[11px] font-semibold text-amber-300">Todas as rotas abertas já saíram. Se desejar inserir uma entrega em uma delas, escolha manualmente.</p>}
          {Boolean(routeId && routeStartedAt(openRoutes.find(r=>r.id===routeId) || {id:routeId})) && <p role="status" className="text-[11px] font-semibold text-amber-300">Rota na rua: confira se o motoboy pode receber mais uma entrega.</p>}
          {formIssue?.field === 'route' && <p id="dfl-delivery-route-error" className="text-xs font-semibold text-red-300">{formIssue.message}</p>}
        </div>
        </section>

          </>
        )}
         <DeliveryExtras open={extrasOpen} onOpen={setExtrasOpen} observation={activeObservation} onObservation={setActiveObservation}
           urgent={isUrgent} onUrgent={setIsUrgent} testRecord={excludeFromReports} onTestRecord={setExcludeFromReports}
           operationalRecord={excludeCustomerMetrics} onOperationalRecord={setExcludeCustomerMetrics}>
         {ownerIdentityAmongDrafts && <section className="rounded-[24px] border border-sky-500/25 bg-sky-500/[.055] p-4"><p className="text-[11px] font-black text-sky-400">Identidade da loja detectada</p><p className="mt-1 text-sm font-black text-zinc-100">Como este lançamento deve contar?</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Isso separa testes de vendas reais sem apagar faturamento legítimo.</p><div className="mt-3 grid gap-2">{([['owner_test','DEV / teste','Sai dos relatórios, ranking e fidelidade.'],['owner_provisional','Pedido real provisório','Conta na venda e operação; não vira pedido do Álefe.'],['store_pickup','Retirada real na loja','Conta normalmente; vincule ao cliente verdadeiro.']] as const).map(([context,label,description])=><button key={context} type="button" onClick={()=>setOwnerOrderContext(context)} className={`rounded-2xl border p-3 text-left ${ownerOrderContext===context?'border-sky-400/50 bg-sky-500/10':'border-zinc-800 bg-zinc-950/40'}`}><b className="block text-xs text-zinc-100">{label}</b><span className="mt-1 block text-[11px] text-zinc-500">{description}</span></button>)}</div></section>}
         </DeliveryExtras>
        </div>

         <DeliveryTotalBar total={parseMoney(value)+extraIfoodOrders.reduce((sum,draft)=>sum+parseMoney(draft.customerCharge||''),0)}
          coverage={origin === 'loja' ? undefined : { name: platformName(origin), amount: (hasIfoodSubsidy ? parseMoney(ifoodSubsidy) : 0) + (origin === 'ifood' ? extraIfoodOrders.reduce((sum,draft)=>sum+parseMoney(draft.subsidy||''),0) : 0) }}
          disabled={isSaving||!recovery.ready||recovery.checking||recovery.completed}
          label={isSaving ? 'Salvando...' : extraIfoodOrders.length ? `Salvar ${extraIfoodOrders.length + 1} ${(extraIfoodOrders.length + 1)===1?'pedido':'pedidos'}` : noticeSelected ? 'Salvar e autorizar avisos' : 'Salvar entrega'} />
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
