// components/stock-supplies/StockSupplyForm.tsx
'use client';

import { compareToReference } from '@/lib/stock-effective-cost';
import { physicalPurchaseContent } from '@/lib/stock-presentation-content';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { nativeBackTarget, OPERATIONAL_LEAVE_REQUEST } from '@/lib/native/navigation';
import { Zap, AlertCircle, Bike, Car, Calculator, Clock3, PackagePlus, Plus, Save, Trash2, ScanLine, ChevronRight } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import type {
  PaymentMethod,
  StockSupply,
  StockSupplyItem,
  StockReceiptEvidence,
  StockReceiptDocument,
  StockSupplyStatus,
  StockSupplyUnit,
} from '@/types';
import {
  SUPPLY_STATUS_LABELS,
  SUPPLY_UNIT_LABELS,
  supplyTotal,
  purchaseWeightPreview,
} from '@/lib/stock-supply';
import {
  formatBRLCents,
  moneyToNumber,
  numberToBRLInput,
} from '@/lib/money-input';
import { feedbackError, feedbackSuccess } from '@/lib/ui-feedback';
import type { FreightKind } from '@/lib/operation/stock-freight';
import {collectionUsesFixedQuota} from '@/lib/motoboy-analytics';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { TeamMemberPicker } from '@/components/team/TeamMemberPicker';
import { PurchaseDateTimePicker } from './PurchaseDateTimePicker';
import { StockSupplierPicker } from './StockSupplierPicker';
import { StockProductPicker } from './StockProductPicker';
import { ReceiptImportSheet } from './ReceiptImportSheet';
import { receiptUnitFactor,receiptCatalogSuggestion,distinctReceiptLines,receiptDocumentMatches,receiptNeedsReason,reconciledReceipt,type ReceiptItem } from '@/lib/operation/purchase-receipt';
import { useAppStore } from '@/store/useAppStore';
import { PurchaseReviewSheet } from '@/components/stock-supplies/PurchaseReviewSheet';
import { purchaseDraftAccountKey,purchaseRevisionMatches } from '@/lib/operation/purchase-draft-authority';
import { buildStockRecommendations, buildStockRecommendation } from '@/lib/stock-intelligence';
import { productPurchaseComparison, supplierPriceKey, supplierPurchaseInsights } from '@/lib/stock-supplier-insights';
import { stockProductValue } from '@/lib/stock';
import { formatStockQuantity, parseStockQuantityInput } from '@/lib/stock-quantity';
import { formatCommercialPlan, isDiscretePurchaseUnit, normalizeTypedPurchaseQuantity } from '@/lib/stock-commercial';
import {
  committedStockQuantityMap,
  commercialPurchasePlan,
  netStockPurchaseQuantity,
} from '@/lib/stock-shopping';
import {
  readStockSupplyDraft,
  removeStockSupplyDraft,
  stockSupplyDraftKey,
  writeStockSupplyDraft,
} from '@/lib/stock-supply-draft';

export type StockSupplyFormValue = Omit<
  StockSupply,
  'id' | 'created_at' | 'updated_at'
>;

type Draft = StockSupplyItem & {
  purchaseQty: string;
  purchasePrice: string;
  conversion: string;
  bundle?: boolean;
  receiptSource?: StockReceiptEvidence;
  receiptNet?: string;
};

type ItemErrors = {
  product?: string;
  quantity?: string;
  conversion?: string;
  price?: string;
};

type PersistedFormDraft = {
  baseRevision?:string|null;
  occurredAt: string;
  status: StockSupplyStatus;
  supplierId: string;
  supplierText: string;
  purchaserName: string;
  purchaserId: string;
  transport: string;
  freightKind?: FreightKind;
  freightMotoboyId?: string;
  collectionPaymentState?: 'unknown'|'paid'|'pay_on_pickup';
  collectionPaymentAmount?: string;
  otherCosts: string;
  payment: PaymentMethod | '';
  observation: string;
  items: Draft[];
  receiptDocument?: StockReceiptDocument;
  receiptReason?:string;
};

const number = parseStockQuantityInput;

const text = (value?: number) =>
  value === undefined ? '' : String(value).replace('.', ',');

const fresh = (): Draft => ({
  id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: '',
  quantity: 1,
  unit: 'un',
  purchaseQty: '1',
  purchasePrice: 'R$ 0,00',
  conversion: '1',
  purchase_unit: 'un',
});

const draftAmount=(item:Draft)=>item.receiptSource&&item.receiptNet!==undefined?moneyToNumber(item.receiptNet):Number((number(item.purchaseQty)*moneyToNumber(item.purchasePrice)).toFixed(2));
const draftUnitPrice=(item:Draft)=>item.receiptSource?(number(item.purchaseQty)>0?draftAmount(item)/number(item.purchaseQty):0):moneyToNumber(item.purchasePrice);
const local = (value?: string) => {
  const date = value ? new Date(value) : new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const PAYMENT_NAMES: Record<string,string> = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' };
const brl = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const field =
  'mt-2 h-14 w-full min-w-0 rounded-2xl border bg-zinc-900 px-4 text-base text-zinc-100 outline-none transition-colors';

const fieldClass = (invalid = false) =>
  `${field} ${
    invalid
      ? 'border-red-500/70 focus:border-red-500'
      : 'border-zinc-800 focus:border-amber-500'
  }`;

type StockSupplyFormProps={initial?:StockSupply;busy?:boolean;defaultFreightKind?:FreightKind;defaultFreightMotoboyId?:string;submitLabel:string;onSubmit:(value:StockSupplyFormValue,expectedRevision?:string|null)=>Promise<void>};
export function StockSupplyForm(props:StockSupplyFormProps){
  const uid=useAppStore(s=>s.user?.uid);
  if(!uid)return null;
  return <AccountStockSupplyForm key={purchaseDraftAccountKey(props.initial?.id||'new',uid)} {...props} uid={uid}/>;
}
function AccountStockSupplyForm({
  uid,
  initial,
  busy,
  defaultFreightKind,
  defaultFreightMotoboyId,
  submitLabel,
  onSubmit,
}: StockSupplyFormProps&{uid:string}) {
  const collectionMode=!initial&&defaultFreightKind==='motoboy';
  const stockProducts = useAppStore((state) => state.stockProducts);
  const motoboys=useAppStore(s=>s.motoboys);
  const freightDrivers=useMemo(()=>motoboys.filter(m=>m.active&&m.settlement_required!==false),[motoboys]);
  const [freightKind,setFreightKind]=useState<FreightKind>(initial?.freight_kind||defaultFreightKind||'legacy');
  const [freightMotoboyId,setFreightMotoboyId]=useState(initial?.freight_motoboy_id||freightDrivers.find(d=>d.id===defaultFreightMotoboyId)?.id||'');
  const freightPosted=Boolean(initial?.freight_posted_at);
  const [collectionPaymentState,setCollectionPaymentState]=useState<'unknown'|'paid'|'pay_on_pickup'>(initial?.collection_payment_state||'unknown');
  const [collectionPaymentAmount,setCollectionPaymentAmount]=useState(numberToBRLInput(initial?.collection_payment_amount));

  const products = useMemo(
    () =>
      stockProducts
        .filter((product) => product.active)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [stockProducts],
  );

  const movements = useAppStore((state) => state.stockMovements);
  const historicalSupplies = useAppStore((state) => state.stockSupplies);

  const committedIncoming = useMemo(
    () =>
      committedStockQuantityMap(historicalSupplies, {
        excludeSupplyId: initial?.id,
      }),
    [historicalSupplies, initial?.id],
  );

  const [occurredAt, setOccurredAt] = useState(local(initial?.occurred_at));
  const [status, setStatus] = useState<StockSupplyStatus>(
    initial?.status || 'solicitado',
  );
  const [supplierId, setSupplierId] = useState(initial?.supplier_id || '');
  const [supplierText, setSupplierText] = useState(initial?.supplier || '');

  // V111 R11: o histórico do fornecedor é indexado UMA vez, sem filtrar e
  // ordenar todas as compras para cada linha editada no celular.
  const supplierInsights = useMemo(
    () => supplierPurchaseInsights(historicalSupplies, supplierId, supplierText, initial?.id),
    [historicalSupplies, supplierId, supplierText, initial?.id],
  );
  const preferredProductIds = supplierInsights.preferredProductIds;
  const historicalPrice = (item: Draft) => {
    const factor = number(item.conversion);
    if (!(factor > 0)) return null;
    const key = supplierPriceKey({ ...item, conversion_quantity: factor });
    return key ? supplierInsights.latestPrices.get(key) ?? null : null;
  };
  // A inteligência já agrupa movimentos por produto; evita filtrá-los
  // novamente em cada seletor e card da compra.
  const recommendationsById = useMemo(
    () => new Map(buildStockRecommendations(products, movements).map(rec => [rec.productId, rec])),
    [products, movements],
  );
  const recommendationFor = (product: (typeof products)[number]) =>
    recommendationsById.get(product.id) ?? buildStockRecommendation(product, []);
  const [purchaserName, setPurchaserName] = useState(
    initial?.purchaser_name || '',
  );
  const [purchaserId, setPurchaserId] = useState(
    initial?.purchaser_id || '',
  );
  const [transport, setTransport] = useState(
    numberToBRLInput(initial?.transport_amount),
  );
  const [otherCosts, setOtherCosts] = useState(
    numberToBRLInput(initial?.other_costs),
  );
  const [payment, setPayment] = useState<PaymentMethod | ''>(
    initial?.payment_method || '',
  );
  const [observation, setObservation] = useState(initial?.observation || '');
  const [attempted, setAttempted] = useState(false);
  const [reviewOpen,setReviewOpen]=useState(false);
  const [costsOpen,setCostsOpen]=useState(false);
  const reviewedRef=useRef(false);
  const formRef=useRef<HTMLFormElement>(null);
  const [extraCostsExpanded,setExtraCostsExpanded]=useState(Boolean(initial?.observation?.trim()||initial?.other_costs));
  // Seção aberta por conteúdo fica aberta: apagar o texto não pode recolher o campo durante a digitação.
  useEffect(()=>{if(observation.trim()||moneyToNumber(otherCosts)!==0)setExtraCostsExpanded(true);},[observation,otherCosts]);
  const router=useRouter();
  const leaveAction=useRef<(()=>void)|null>(null);
  const [dirty, setDirty] = useState(false);
  const [receiptOpen,setReceiptOpen]=useState(false);
  const [removeReceiptReview,setRemoveReceiptReview]=useState(false);
  const [receiptDocument,setReceiptDocument]=useState<StockReceiptDocument|undefined>(initial?.receipt_document);
  const [receiptReason,setReceiptReason]=useState(initial?.receipt_document?.review_reason||'');
  const receiptApplyLock=useRef(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [draftRestoredAt, setDraftRestoredAt] = useState('');
  const [restartAsk, setRestartAsk] = useState(false);
  const [draftStorageFailed, setDraftStorageFailed] = useState(false);
  const allowLeaveRef = useRef(false);
  const submitInFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  // O service worker só poderá recarregar depois de salvar ou abandonar
  // conscientemente a edição; nenhuma escrita remota é antecipada.
  useEffect(() => {
    window.dispatchEvent(new Event('dfl:operation-form-state'));
    return () => {
      window.queueMicrotask(() => window.dispatchEvent(new Event('dfl:operation-form-state')));
    };
  }, [dirty, submitting]);
  const [slowPurchaseConfirmation, setSlowPurchaseConfirmation] = useState(false);
  const purchaseConfirmationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftKey = purchaseDraftAccountKey(stockSupplyDraftKey(initial?.id),uid);
  const [baseRevision,setBaseRevision]=useState<string|null>(()=>initial?.updated_at??null);
  const revisionConflict=Boolean(initial&&!purchaseRevisionMatches(baseRevision,initial.updated_at));

  const manualQuantityIds=useRef(new Set<string>(initial?.items?.map(item=>item.id)||[]));
  const [items, setItems] = useState<Draft[]>(
    initial?.items?.length
      ? initial.items.map((item) => {
          const purchaseQuantity =
            item.purchase_quantity ?? item.quantity;
          const price =
            item.purchase_unit_price ??
            (item.total_price && purchaseQuantity
              ? item.total_price / purchaseQuantity
              : item.unit_price);

          return {
            ...item,
            purchaseQty: text(purchaseQuantity),
            purchasePrice: numberToBRLInput(price),
            conversion: text(item.conversion_quantity ?? 1),
            ...(item.receipt_evidence?{receiptSource:item.receipt_evidence,receiptNet:numberToBRLInput(item.total_price??(purchaseQuantity*(price||0)))}:{}),
          };
        })
      : collectionMode ? [] : [fresh()],
  );

  // Indexar produtos já usados evita repetir items.some() para cada candidato
  // em cada linha do formulário de compra. A exceção mantém o item atual selecionável.
  const assignedProductIds = useMemo(() => new Set(items.map((item) => item.stock_product_id).filter(Boolean)), [items]);

  const formDraft = useMemo<PersistedFormDraft>(() => ({
    baseRevision,
    occurredAt,
    status,
    supplierId,
    supplierText,
    purchaserName,
    purchaserId,
    transport,
    freightKind,
    freightMotoboyId,
    collectionPaymentState,
    collectionPaymentAmount,
    otherCosts,
    payment,
    observation,
    items,
    receiptDocument,
    receiptReason,
  }), [baseRevision, occurredAt, status, supplierId, supplierText, purchaserName, purchaserId, transport, freightKind, freightMotoboyId, collectionPaymentState, collectionPaymentAmount, otherCosts, payment, observation, items,receiptDocument,receiptReason]);

  // EI02: ao escolher fornecedor + produto, o último preço válido da combinação
  // (mesma embalagem/conversão) é aplicado sem clique extra. Nunca sobrescreve
  // preço digitado: só preenche campo vazio ou o que o próprio automático havia posto.
  const autoPriceRef = useRef(new Map<string, { ref: string; value: string }>());
  // Linhas já gravadas numa compra existente nunca recebem preço automático: preço zero ali é dado salvo.
  const persistedItemIdsRef = useRef(new Set(initial?.id ? (initial.items ?? []).map((item) => item.id) : []));
  useEffect(() => {
    const patches: Record<string, string> = {};
    for (const item of items) {
      if (item.receiptSource || persistedItemIdsRef.current.has(item.id)) continue;
      const suggestion = historicalPrice(item);
      const prior = autoPriceRef.current.get(item.id);
      // Só o automático mexe no que o automático pôs; campo vazio ('') pode ser preenchido.
      // Zero digitado ('0,00', bonificação) e qualquer edição manual nunca são sobrescritos.
      const untouched = prior ? item.purchasePrice === prior.value : !item.purchasePrice.trim();
      if (!suggestion || !(suggestion.price > 0)) {
        // Fornecedor/produto/embalagem mudou e não há preço válido: retirar o preço automático antigo.
        if (prior && untouched) { autoPriceRef.current.delete(item.id); patches[item.id] = ''; }
        continue;
      }
      const ref = `${suggestion.price}|${suggestion.date}`;
      if (prior?.ref === ref) continue;
      if (!untouched) continue;
      const value = numberToBRLInput(suggestion.price);
      autoPriceRef.current.set(item.id, { ref, value });
      patches[item.id] = value;
    }
    if (Object.keys(patches).length) setItems((all) => all.map((item) => item.id in patches ? { ...item, purchasePrice: patches[item.id] } : item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, supplierInsights]);

  const currentFormDraftRef = useRef(formDraft);
  currentFormDraftRef.current = formDraft;
  const isDirtyRef = useRef(dirty);
  isDirtyRef.current = dirty;
  const remotePurchaseSavedRef = useRef(false);

  useEffect(() => {
    const flush = () => {
      if (!isDirtyRef.current || remotePurchaseSavedRef.current || useAppStore.getState().user?.uid!==uid) return;
      try { writeStockSupplyDraft(draftKey, currentFormDraftRef.current); }
      catch { /* a edicao em memoria nao deve ser interrompida */ }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [draftKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = readStockSupplyDraft<PersistedFormDraft>(draftKey);
    if (!saved) return;
    const value = saved.value;
    // Restore even a stale draft for review, never treat its savedAt as a server revision.
    if(initial)setBaseRevision(value?.baseRevision??null);
    if (!Array.isArray(value?.items)||(!value.items.length&&value.freightKind!=='motoboy')) return;
    setOccurredAt(value.occurredAt);
    setStatus(value.status === 'conferido' && initial?.status !== 'conferido' ? 'recebido' : value.status);
    setSupplierId(value.supplierId);
    setSupplierText(value.supplierText);
    setPurchaserName(value.purchaserName);
    setPurchaserId(value.purchaserId);
    setTransport(value.transport);
    setFreightKind(value.freightKind||initial?.freight_kind||'legacy');
    setFreightMotoboyId(value.freightMotoboyId||initial?.freight_motoboy_id||'');
    setCollectionPaymentState(value.collectionPaymentState??initial?.collection_payment_state??'unknown');
    setCollectionPaymentAmount(value.collectionPaymentAmount??numberToBRLInput(initial?.collection_payment_amount));
    setOtherCosts(value.otherCosts);
    setPayment(value.payment);
    setObservation(value.observation);
    setReceiptDocument(value.receiptDocument??initial?.receipt_document);
    setReceiptReason(value.receiptReason??initial?.receipt_document?.review_reason??'');
    value.items.forEach(item=>manualQuantityIds.current.add(item.id));
    setItems(value.items.map(item=>item.receiptSource&&item.receiptNet===undefined?{...item,receiptNet:numberToBRLInput(draftAmount(item))}:item));
    setDraftRestoredAt(saved.savedAt);
    setDirty(true);
    toast.info('Rascunho da compra recuperado.', { id: 'stock-supply-draft' });
    // A chave muda somente entre criar e editar; não reexecutar a restauração ao digitar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  useEffect(() => {
    if ((!dirty && !submitting && !busy) || typeof window === 'undefined' || remotePurchaseSavedRef.current) return;
    const timer = window.setTimeout(() => {
      if(remotePurchaseSavedRef.current||useAppStore.getState().user?.uid!==uid)return;
      try { writeStockSupplyDraft(draftKey, formDraft); setDraftStorageFailed(false); }
      catch { setDraftStorageFailed(true); /* edição continua em memória */ }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [dirty, draftKey, formDraft]);

  const draftIncoming = useMemo(
    () =>
      items.reduce<Record<string, number>>((all, item) => {
        if (!item.stock_product_id) return all;
        const qty = number(item.purchaseQty) * number(item.conversion);
        if (!Number.isFinite(qty) || qty <= 0) return all;
        all[item.stock_product_id] =
          (all[item.stock_product_id] || 0) + qty;
        return all;
      }, {}),
    [items],
  );

  useEffect(() => {
    if (!dirty || typeof window === 'undefined') return;

    if (!window.history.state?.dflPurchaseDraftGuard) window.history.pushState({ ...window.history.state, dflPurchaseDraftGuard: true }, '', window.location.href);

    const onPopState = () => {
      if (allowLeaveRef.current) return;
      window.history.pushState({ ...window.history.state, dflPurchaseDraftGuard: true }, '', window.location.href);
      leaveAction.current=null;
      setLeaveOpen(true);
    };

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    const nativeBack=(event:Event)=>{
      if(allowLeaveRef.current)return;
      event.preventDefault();
      leaveAction.current=()=>router.replace(nativeBackTarget(window.location.pathname,window.location.search)||'/abastecimentos');
      setLeaveOpen(true);
    };
    const onLeave=(event:Event)=>{
      if(allowLeaveRef.current)return;
      const proceed=(event as CustomEvent<{proceed?:()=>void}>).detail?.proceed;
      if(typeof proceed!=='function')return;
      event.preventDefault();leaveAction.current=proceed;setLeaveOpen(true);
    };
    window.addEventListener(OPERATIONAL_LEAVE_REQUEST,onLeave);
    window.addEventListener('dfl:native-back-request',nativeBack);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener(OPERATIONAL_LEAVE_REQUEST,onLeave);
      window.removeEventListener('dfl:native-back-request',nativeBack);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty, router, submitting, busy]);

  const leaveForm = (discard: boolean) => {
    if (busy || submitting) return;
    if (discard) remotePurchaseSavedRef.current = true;
    try {
      if (discard) removeStockSupplyDraft(draftKey);
      else writeStockSupplyDraft(draftKey, formDraft);
    } catch {
      if (!discard) {
        toast.error('Não foi possível guardar o rascunho neste aparelho.', { description: 'Copie as informações ou libere espaço antes de sair.' });
        return;
      }
    }
    allowLeaveRef.current = true;
    setDirty(false);
    setLeaveOpen(false);
    const proceed=leaveAction.current;leaveAction.current=null;
    if(proceed)proceed();else window.setTimeout(() => window.history.go(-2), 0);
  };

  const update = (id: string, data: Partial<Draft>) =>
    setItems((all) =>
      all.map((item) => (item.id === id ? { ...item, ...data } : item)),
    );

  const chooseProduct = (id: string, value: string) => {
    const existing=items.find(item=>item.id===id);
    if(existing?.receiptSource){
      if(useAppStore.getState().user?.uid!==uid)return false;
      const product=useAppStore.getState().stockProducts.find(item=>item.id===value&&item.active);
      if(!value){update(id,{stock_product_id:undefined,presentation_id:undefined,presentation_label:undefined,unit:existing.purchase_unit||existing.unit,conversion:'1'});return true;}
      if(!product){toast.error('Produto indisponível. Confira o catálogo.');return false;}
      if(items.some(other=>other.id!==id&&other.stock_product_id===value&&!distinctReceiptLines(existing.receiptSource,other.receiptSource))){toast.error('Este produto já está na compra. Ajuste o item existente.');return false;}
      const purchaseUnit=existing.purchase_unit||existing.unit;
      const factor=receiptUnitFactor(purchaseUnit,product.unit);
      if(factor===null&&!product.presentations?.some(p=>p.active&&p.purchase_unit===purchaseUnit&&p.conversion_quantity>0)){toast.error('A unidade do cupom não corresponde ao estoque. Revise a unidade ou embalagem antes de vincular.');return false;}
      manualQuantityIds.current.add(id);
      update(id,{stock_product_id:product.id,name:product.name,unit:product.unit,purchase_unit:purchaseUnit,presentation_id:undefined,presentation_label:undefined,conversion:factor===null?'':text(factor)});
      if(factor===null)toast.info('Selecione a apresentação comercial antes de registrar.');
      return true;
    }
    manualQuantityIds.current.delete(id);
    const product = products.find((item) => item.id === value);
    const presentation = product?.presentations?.find(
      (item) => item.active,
    );

    const recommendation = product
      ? recommendationFor(product)
      : null;
    const committed = product
      ? committedIncoming.get(product.id) || 0
      : 0;
    const plan = product && recommendation
      ? commercialPurchasePlan(
          product,
          recommendation.recommendedQuantity,
          committed,
          presentation?.id,
        )
      : null;

    update(id, {
      bundle: false,
      stock_product_id: product?.id,
      name: product?.name || '',
      unit: product?.unit || 'un',
      presentation_id: presentation?.id,
      presentation_label: presentation?.label,
      purchase_unit:
        presentation?.purchase_unit || product?.unit || 'un',
      conversion: text(presentation?.conversion_quantity ?? 1),
      purchaseQty: plan?.purchaseQuantity
        ? text(plan.purchaseQuantity)
        : '1',
    });

    if (product) {
      if (typeof feedbackSuccess === 'function') void feedbackSuccess();
      toast.success(`${product.name} adicionado à compra.`);
    }
  };

  const importReceipt = (rows:ReceiptItem[],document:StockReceiptDocument)=>{
    if(initial||busy||submitting||submitInFlight.current||receiptApplyLock.current||useAppStore.getState().user?.uid!==uid||receiptDocument||items.some(item=>item.receiptSource))return false;
    receiptApplyLock.current=true;
    const occupied=new Set(items.map(item=>item.stock_product_id).filter(Boolean));
    const liveProducts=useAppStore.getState().stockProducts;
    const incoming:Draft[]=rows.map(row=>{
      const suggestion=receiptCatalogSuggestion(row,liveProducts);
      const product=suggestion&&suggestion.id===row.catalogProductId&&!occupied.has(suggestion.id)?suggestion:null;
      const factor=product?receiptUnitFactor(row.unit,product.unit):1;
      return {...fresh(),name:product?.name||row.name,stock_product_id:product?.id,unit:product?.unit||row.unit,quantity:row.quantity,purchase_unit:row.unit,purchaseQty:text(row.quantity),purchasePrice:numberToBRLInput(row.unitCents/100),receiptNet:numberToBRLInput(row.totalCents/100),conversion:text(factor??1),receiptSource:{lines:row.lines,quantity:row.quantity,unit:row.unit,totalCents:row.totalCents,sources:row.sources}};
    });
    const nextItems=[...items.filter(item=>item.name.trim()||item.stock_product_id||moneyToNumber(item.purchasePrice)>0||item.purchaseQty!=='1'||item.conversion!=='1'||item.purchase_unit!=='un'||item.unit!=='un'||item.bundle||item.observation),...incoming];
    // Persist before acknowledging an import, even if Android closes the process immediately.
    const nextDraft={...currentFormDraftRef.current,items:nextItems,receiptDocument:document,receiptReason:''};
    try{writeStockSupplyDraft(draftKey,nextDraft);}
    catch{receiptApplyLock.current=false;setDraftStorageFailed(true);toast.error('Não foi possível preservar os itens neste aparelho. A revisão do cupom permanece aberta.');return false;}
    currentFormDraftRef.current=nextDraft;isDirtyRef.current=true;
    incoming.forEach(item=>manualQuantityIds.current.add(item.id));
    setItems(nextItems);
    setReceiptDocument(document);setReceiptReason('');setDraftStorageFailed(false);
    setDirty(true);toast.info('Itens do cupom adicionados. Confira a compra antes de registrar.');
    return true;
  };

  const removeDraftReceipt=()=>{
    if(initial||busy||submitting||submitInFlight.current||useAppStore.getState().user?.uid!==uid||!removeReceiptReview)return;
    const remaining=items.filter(item=>!item.receiptSource);
    const nextItems=remaining.length?remaining:[fresh()];
    const nextDraft={...currentFormDraftRef.current,items:nextItems,receiptDocument:undefined,receiptReason:''};
    try{writeStockSupplyDraft(draftKey,nextDraft);}catch{setDraftStorageFailed(true);toast.error('Não foi possível preservar o rascunho. Nenhum item foi removido.');return;}
    currentFormDraftRef.current=nextDraft;isDirtyRef.current=true;
    setItems(nextItems);setReceiptDocument(undefined);setReceiptReason('');setRemoveReceiptReview(false);setDirty(true);setDraftStorageFailed(false);
    receiptApplyLock.current=false;
  };
  const addItem = () => {
    const item = fresh();
    setItems((value) => [item, ...value]);
    if (typeof feedbackSuccess === 'function') void feedbackSuccess();
    toast.info('Novo item adicionado no topo.');

    requestAnimationFrame(() => {
      document.getElementById(`purchase-item-${item.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  };

  const choosePresentation = (
    id: string,
    productId: string,
    presentationId: string,
  ) => {
    const presentation = products
      .find((product) => product.id === productId)
      ?.presentations?.find((item) => item.id === presentationId);

    if (presentation) {
      const product = products.find((current) => current.id === productId);
      const recommendation = product
        ? recommendationFor(product)
        : null;
      const committed = product
        ? committedIncoming.get(product.id) || 0
        : 0;
      const plan = product && recommendation
        ? commercialPurchasePlan(
            product,
            recommendation.recommendedQuantity,
            committed,
            presentation.id,
          )
        : null;

      update(id, {
        presentation_id: presentation.id,
        presentation_label: presentation.label,
        purchase_unit: presentation.purchase_unit,
        conversion: text(presentation.conversion_quantity),
        purchaseQty: manualQuantityIds.current.has(id)?(items.find(item=>item.id===id)?.purchaseQty||'1'):plan?.purchaseQuantity
          ? text(plan.purchaseQuantity)
          : '1',
      });
    }
  };

  const chooseCustomMode = (
    id: string,
    mode: 'unit' | 'package',
  ) =>
    update(
      id,
      mode === 'unit'
        ? {
            unit: 'un',
            purchase_unit: 'un',
            presentation_id: undefined,
            presentation_label: 'Unidade',
            conversion: '1',
          }
        : {
            unit: 'un',
            purchase_unit: 'pct',
            presentation_id: undefined,
            presentation_label: 'Pacote personalizado',
            conversion: '1',
          },
    );

  const chooseWeightedPackage = (id: string) => {
    const item = items.find(current => current.id === id);
    if (!item) return;
    const product = products.find(current => current.id === item.stock_product_id);
    if (product && product.unit !== 'kg' && product.unit !== 'g') return;
    const unit = product?.unit === 'g' ? 'g' : 'kg';
    update(id, {unit,purchase_unit:'pct',presentation_id:undefined,presentation_label:'Pacote por peso',conversion:'',purchaseQty:'1'});
  };

  const normalizeDraftPurchaseQuantity = (id: string) => {
    const item = items.find((current) => current.id === id);
    if (!item) return;
    const parsed = number(item.purchaseQty);
    const normalized = normalizeTypedPurchaseQuantity(
      parsed,
      item.purchase_unit || item.unit,
    );
    update(id, { purchaseQty: text(normalized) });
  };

  const itemErrors = useMemo<Record<string, ItemErrors>>(() => {
    const errors: Record<string, ItemErrors> = {};
    const productCounts = items.reduce<Record<string, number>>((all, item) => {
      if (item.stock_product_id) {
        all[item.stock_product_id] = (all[item.stock_product_id] || 0) + 1;
      }
      return all;
    }, {});

    for (const item of items) {
      const current: ItemErrors = {};
      const bought = number(item.purchaseQty);
      const factor = number(item.conversion);

      if (!item.name.trim()) {
        current.product =
          'Selecione um produto ou informe o nome do item.';
      } else if (
        item.stock_product_id &&
        (productCounts[item.stock_product_id] || 0) > 1 &&
        items.some(other=>other.id!==item.id&&other.stock_product_id===item.stock_product_id&&!distinctReceiptLines(item.receiptSource,other.receiptSource))
      ) {
        current.product =
          'Este produto já foi adicionado nesta compra. Ajuste a quantidade no item existente.';
      }
      if (!(bought > 0)) {
        current.quantity = 'Informe uma quantidade maior que zero.';
      } else if (
        isDiscretePurchaseUnit(item.purchase_unit || item.unit) &&
        !Number.isInteger(bought)
      ) {
        current.quantity = 'Esta embalagem é comprada inteira. Use 1, 2, 3...';
      }
      if(item.receiptSource&&(!Number.isSafeInteger(Math.round(draftAmount(item)*100))||draftAmount(item)<0))current.price='Confira o valor total do item.';
      if (!(factor > 0) || Number((bought*factor).toFixed(4))<=0) {
        current.conversion =
          'Informe quantas unidades entram no estoque.';
      }

      if (Object.keys(current).length) errors[item.id] = current;
    }

    return errors;
  }, [items]);

  const normalized = useMemo<StockSupplyItem[]>(
    () =>
      items
        .flatMap<StockSupplyItem>(
          ({
            purchaseQty,
            purchasePrice,
            conversion,
            bundle,
            receiptSource,
            receiptNet,
            ...item
          }) => {
            const bought = number(purchaseQty);
            const enteredPrice = moneyToNumber(purchasePrice);
            const factor = Math.max(0, number(conversion));
            const total = receiptSource&&receiptNet!==undefined?moneyToNumber(receiptNet):Number((bought * enteredPrice).toFixed(2));
            const price=receiptSource&&bought>0?total/bought:enteredPrice;

            if (!bought || !factor) return [];

            const quantity = Number((bought * factor).toFixed(4));

            return [
              {
                ...item,
                name: item.name.trim(),
                quantity,
                unit_price: receiptSource||price
                  ? Number((total / quantity).toFixed(4))
                  : undefined,
                total_price: receiptSource||price ? total : undefined,
                purchase_quantity: bought,
                purchase_unit_price: receiptSource?Number(price.toFixed(4)):price||undefined,
                ...(receiptSource?{receipt_evidence:{...receiptSource,...(supplierId?{supplier_id:supplierId}:{})}}:{}),
                conversion_quantity: factor,
              },
            ];
          },
        )
        .filter((item) => item.name && item.quantity > 0),
    [items,supplierId],
  );

  const productsAmount = supplyTotal({
    items: normalized,
    total_amount: 0,
  });
  const receiptMatches=useMemo(()=>receiptDocumentMatches(receiptDocument,historicalSupplies,initial?.id),[receiptDocument,historicalSupplies,initial?.id]);
  const productsCents=Math.round(productsAmount*100);
  const reasonRequired=Boolean(receiptDocument&&receiptNeedsReason(receiptDocument,productsCents,receiptMatches.length>0));
  const selectedFreightDriver=freightDrivers.find(m=>m.id===freightMotoboyId);
  const freightQuota=freightKind==='motoboy'&&Boolean(selectedFreightDriver&&collectionUsesFixedQuota(selectedFreightDriver));
  const freight = moneyToNumber(transport);
  const extras = moneyToNumber(otherCosts);
  const total = Number(
    (productsAmount + freight + extras).toFixed(2),
  );

  const hasErrors =
    !occurredAt || Object.keys(itemErrors).length > 0 || Boolean(reasonRequired&&!receiptReason.trim());

  const scrollToError = (id: string) => {
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      for (let box = target?.closest('details'); box; box = box.parentElement?.closest('details')) box.open = true;
      target?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  };

  const hasCosts=freightKind!=='legacy'||extras!==0||observation.trim()!=='';
  useEffect(()=>{if(hasCosts)setCostsOpen(true);},[hasCosts]);
  const needsReview=!initial&&!collectionMode;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || submitInFlight.current) return;
    if(useAppStore.getState().user?.uid!==uid||revisionConflict){toast.error('A compra ou a conta mudou. Preserve o rascunho e reabra a ficha antes de salvar.');return;}
    setAttempted(true);

    if (!occurredAt) {
      void feedbackError();
      scrollToError('purchase-date');
      return;
    }

    if(!freightPosted&&freightKind!=='legacy'&&(!supplierId||!(freight>0||freightQuota&&freight===0)||(freightKind==='motoboy'&&!freightDrivers.some(m=>m.id===freightMotoboyId)))){toast.error('Selecione fornecedor, valor do frete e motoboy ativo quando aplicável.');scrollToError('purchase-freight');return;}
    if(!initial&&freightKind==='motoboy'&&collectionPaymentState==='pay_on_pickup'&&!(moneyToNumber(collectionPaymentAmount)>0)){toast.error('Informe o valor a pagar no fornecedor.');scrollToError('purchase-freight');return;}
    if(collectionMode&&freightKind!=='motoboy'){toast.warning('O rascunho atual não é uma coleta. Selecione Motoboy explicitamente ou retome a compra pelo menu Compras.');scrollToError('purchase-freight');return;}
    if(!items.length&&freightKind!=='motoboy'){toast.warning('Adicione ao menos um item à compra.');return;}
    const firstInvalidItem = items.find(
      (item) => itemErrors[item.id],
    );

    if (firstInvalidItem) {
      void feedbackError();
      scrollToError(`purchase-item-${firstInvalidItem.id}`);
      return;
    }

    if(receiptDocument){
      const currentMatches=receiptDocumentMatches(receiptDocument,useAppStore.getState().stockSupplies,initial?.id);
      if(receiptNeedsReason(receiptDocument,productsCents,currentMatches.length>0)&&!receiptReason.trim()){
        toast.error('Confira a conciliação do cupom e informe o motivo da diferença ou possível duplicidade.');scrollToError('receipt-reconciliation');return;
      }
    }
    if(needsReview&&!reviewedRef.current){setReviewOpen(true);return;}
    reviewedRef.current=false;
    const now = new Date().toISOString();

    submitInFlight.current = true;
    setSubmitting(true);
    setSlowPurchaseConfirmation(false);
    purchaseConfirmationTimer.current = setTimeout(() => setSlowPurchaseConfirmation(true), 1400);
    try {
      // Preserve the exact form, including item IDs, before requesting creation.
      if(!initial){try{writeStockSupplyDraft(draftKey,formDraft);}catch{setDraftStorageFailed(true);toast.error('Não foi possível preservar a tentativa neste aparelho. Libere espaço antes de registrar a compra.');return;}}
      await onSubmit({
      occurred_at: new Date(occurredAt).toISOString(),
      status,
      items: normalized,
      ...(receiptDocument?{receipt_document:reconciledReceipt(receiptDocument,productsCents,receiptReason)}:{}),
      products_amount: productsAmount,
      transport_amount: freight || 0,
      freight_kind: freightKind,
      freight_motoboy_id: freightKind==='motoboy'?freightMotoboyId:'',
      ...(!initial&&freightKind==='motoboy'?{collection_payment_state:collectionPaymentState,collection_payment_amount:collectionPaymentState==='pay_on_pickup'?moneyToNumber(collectionPaymentAmount):0}:{}),
      other_costs: extras || undefined,
      total_amount: total,
      supplier_id: supplierId || undefined,
      supplier: supplierText.trim() || undefined,
      payment_method: payment || undefined,
      purchaser_id: purchaserId || (initial ? '' : undefined),
      purchaser_name: purchaserName.trim() || (initial ? '' : undefined),
      observation: observation.trim() || undefined,
      received_at:
        status === 'recebido' || status === 'conferido'
          ? initial?.received_at || now
          : undefined,
      checked_at:
        status === 'conferido'
          ? initial?.checked_at || now
          : undefined,
    },initial?baseRevision:undefined);
      remotePurchaseSavedRef.current = true;
      try { removeStockSupplyDraft(draftKey); } catch { /* gravacao remota ja foi confirmada */ }
      allowLeaveRef.current = true;
      setDirty(false);
    } catch {
      // O chamador exibe o erro. Preservar rascunho e campos para nova tentativa.
      try { writeStockSupplyDraft(draftKey, formDraft); } catch { /* armazenamento local indisponível */ }
    } finally {
      submitInFlight.current = false;
      if (purchaseConfirmationTimer.current) clearTimeout(purchaseConfirmationTimer.current);
      purchaseConfirmationTimer.current = null;
      setSlowPurchaseConfirmation(false);
      setSubmitting(false);
    }
  };

  const freightSection=(
    <section id="purchase-freight" className="rounded-2xl border border-zinc-800 bg-zinc-900/35 p-3 space-y-3">
        <h2 className="text-sm font-black text-zinc-200">Frete e coleta</h2>
        {freightPosted&&initial?.freight_kind==='motoboy'?<button type="button" onClick={()=>router.push('/abastecimentos/coleta?id='+encodeURIComponent(initial.id))} className="min-h-12 w-full rounded-xl border border-sky-500/25 bg-sky-500/10 text-xs font-bold text-sky-200">Editar coleta vinculada</button>:freightPosted&&<p className="text-xs text-emerald-300">Frete vinculado à compra. Consulte a despesa para corrigir.</p>}
        <fieldset hidden={freightPosted&&initial?.freight_kind==='motoboy'} disabled={freightPosted||busy||submitting} className="space-y-3 disabled:opacity-70">
          <div hidden={collectionMode&&freightKind==='motoboy'} role="group" aria-label="Tipo de frete" className="grid grid-cols-3 gap-1.5">
            {([{id:'legacy',label:'Outro / sem vínculo',Icon:PackagePlus},{id:'motoboy',label:'Motoboy',Icon:Bike},{id:'uber',label:'Uber',Icon:Car}] as const).map(({id,label,Icon})=><button type="button" key={id} aria-pressed={freightKind===id} onClick={()=>{setFreightKind(id);if(id!=='motoboy')setFreightMotoboyId('');}} className={'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 text-[10px] font-bold '+(freightKind===id?'border-sky-400/40 bg-sky-500/10 text-sky-200':'border-zinc-800 text-zinc-400')}><span className={id==='uber'?'rounded-md bg-black p-1 text-zinc-100':''}><Icon size={17}/></span>{label}</button>)}
          </div>
          {freightKind==='motoboy'&&<PremiumChoicePicker label="Motoboy da Rota 0" value={freightMotoboyId} onChange={setFreightMotoboyId} options={[{value:'',label:'Selecionar motoboy'},...freightDrivers.map(m=>({value:m.id,label:m.name})),...(freightPosted&&!freightDrivers.some(m=>m.id===freightMotoboyId)?[{value:freightMotoboyId,label:initial?.freight_motoboy_name||'Motoboy registrado'}]:[])]}/>}
          <MoneyField label={freightQuota?"Valor nominal da coleta (opcional)":"Valor do frete"} value={transport} set={setTransport}/>
          {!initial&&freightKind==='motoboy'&&<div className="space-y-2 border-t border-zinc-800 pt-3"><p className="text-xs font-bold text-zinc-200">Pagamento no fornecedor</p><PremiumChoicePicker label="Situação do pagamento" value={collectionPaymentState} onChange={value=>{setCollectionPaymentState(value as typeof collectionPaymentState);setDirty(true);}} options={[{value:'unknown',label:'A conferir com a loja'},{value:'paid',label:'Já pago · apenas retirar'},{value:'pay_on_pickup',label:'Pagar no local'}]}/>{collectionPaymentState==='pay_on_pickup'&&<MoneyField label="Valor a pagar no fornecedor" value={collectionPaymentAmount} set={setCollectionPaymentAmount}/>}<p className="text-[11px] text-zinc-400">Esse dado orienta a mensagem da coleta. Não registra uma quitação financeira.</p></div>}
        </fieldset>
        <p className="text-[11px] leading-relaxed text-zinc-400">{freightKind==='motoboy'?(freightQuota?'A coleta confirmada conta como um serviço na franquia do motoboy fixo. Pode registrar R$ 0,00 quando não há taxa separada. O valor nominal registrado não gera taxa adicional; excedentes seguem a regra cadastrada.':'A compra cria uma Rota 0 de coleta. Após confirmar recebimento, a taxa entra no acerto do motoboy; não conta como venda ou entrega a cliente.'):freightKind==='uber'?'Após confirmar recebimento, o Uber será lançado em Despesas com vínculo único à compra, sem dupla contagem no total contábil.':'Frete sem vínculo externo permanece no custo da compra.'}</p>
      </section>
  );
  return (
    <form ref={formRef} data-dfl-unsaved-form={dirty || submitting ? 'true' : undefined} onChangeCapture={() => setDirty(true)} onClickCapture={(event) => { const target = event.target as HTMLElement; if (target.closest('button') && !target.closest('button[type="submit"]')) setDirty(true); }} onSubmit={submit} className="flex flex-col gap-3.5 pb-10" noValidate>
      {revisionConflict&&<p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">A compra mudou desde a abertura deste rascunho. Os campos foram preservados, mas o salvamento está bloqueado. Revise a ficha atual antes de descartar o rascunho.</p>}
      {draftStorageFailed && <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-semibold text-amber-200">Rascunho não salvo neste aparelho. Libere espaço antes de sair ou finalize a compra com internet.</p>}
      {!initial&&<button type="button" disabled={busy||submitting||Boolean(receiptDocument)||items.some(item=>Boolean(item.receiptSource))} onClick={()=>{receiptApplyLock.current=false;setReceiptOpen(true);}} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/[.07] p-3 text-left text-amber-300 disabled:opacity-50"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500/10"><ScanLine size={23}/></span><span className="min-w-0 flex-1"><b className="block font-heading text-sm text-zinc-100">{(receiptDocument||items.some(item=>item.receiptSource))?'Cupom adicionado':'Importar cupom fiscal'}</b><small className="block pt-1 text-xs font-normal text-zinc-400">{(receiptDocument||items.some(item=>item.receiptSource))?'Confira os itens no formulário':'Reconhecer produtos pela fotografia'}</small></span><ChevronRight size={19}/></button>}
      {!initial&&(receiptDocument||items.some(item=>item.receiptSource))&&<div className="rounded-xl border border-zinc-800 bg-zinc-900/30 px-3 py-2">
        {removeReceiptReview?<><p className="text-xs text-amber-200">Remover apenas os itens importados e a conciliação deste cupom? Os itens preenchidos manualmente serão mantidos.</p><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={()=>setRemoveReceiptReview(false)} className="min-h-11 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-200">Cancelar</button><button type="button" onClick={removeDraftReceipt} disabled={busy||submitting} className="min-h-11 rounded-xl bg-red-500/15 text-xs font-bold text-red-300">Remover cupom</button></div></>:<button type="button" onClick={()=>setRemoveReceiptReview(true)} disabled={busy||submitting} className="min-h-10 text-xs font-bold text-zinc-400">Trocar cupom importado</button>}
      </div>}
      {receiptOpen&&<ReceiptImportSheet products={stockProducts} onClose={()=>setReceiptOpen(false)} onApply={importReceipt}/>}
      {draftRestoredAt && <section aria-label="Compra recuperada" className="rounded-2xl bg-sky-500/[.07] p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-bold text-sky-300"><Zap size={15} aria-hidden="true"/>Ligeiro</p>
        <p className="mt-1 text-sm font-semibold text-zinc-100">{initial?'Recuperei suas alterações':'Recuperei sua compra'}</p>
        <p className="mt-0.5 text-[11px] text-zinc-400">Salva neste aparelho em {new Date(draftRestoredAt).toLocaleString('pt-BR')}.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={()=>{setDraftRestoredAt('');setRestartAsk(false);}} className="min-h-11 rounded-xl bg-sky-400 text-xs font-bold text-zinc-950">{initial?'Continuar edição':'Continuar compra'}</button>
          <button type="button" disabled={busy||submitting} onClick={()=>{if(!restartAsk){setRestartAsk(true);return;}try{removeStockSupplyDraft(draftKey);}catch{toast.error('Não foi possível apagar o rascunho neste aparelho.');return;}remotePurchaseSavedRef.current=true;allowLeaveRef.current=true;window.location.reload();}} className={`min-h-11 rounded-xl border text-xs font-bold ${restartAsk?'border-red-500/40 text-red-300':'border-zinc-700 text-zinc-200'}`}>{restartAsk?'Confirmar: apagar':initial?'Descartar':'Iniciar nova'}</button>
        </div>
      </section>}

      <label className="text-xs font-bold text-zinc-400">
        Fornecedor / local{' '}
        <span className="font-normal text-zinc-600">(opcional)</span>
        <StockSupplierPicker
          value={supplierId}
          text={supplierText}
          onChange={(id, name) => {
            setSupplierId(id);
            setSupplierText(name);
          }}
        />
      </label>

      {collectionMode&&freightSection}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-black text-zinc-200">
              {collectionMode?'Itens para retirada · opcional':'Produtos da compra*'}
            </p>
            <p className="text-[10px] text-zinc-600">
              {collectionMode?'Adicione produtos somente se precisar registrar a compra e integrar o estoque.':'Produto, quantidade e conversão precisam ser válidos.'}
            </p>
          </div>
          <button
            type="button"
            onClick={addItem}
            className="flex h-10 items-center gap-1 rounded-xl bg-amber-500/10 px-3 text-xs font-black text-amber-400"
          >
            <Plus size={14} />
            Adicionar
          </button>
        </div>

        {items.map((item, index) => {
          const product = products.find(
            (current) => current.id === item.stock_product_id,
          );
          const errors = attempted ? itemErrors[item.id] : undefined;
          const base =
            number(item.purchaseQty) * number(item.conversion);
          const line = draftAmount(item);
          const purchaseUnit =
            SUPPLY_UNIT_LABELS[item.purchase_unit || item.unit]
              .toLocaleLowerCase('pt-BR');
          const weightedPackage = item.purchase_unit === 'pct' && (item.unit === 'kg' || item.unit === 'g') && !item.presentation_id;
          const weight = purchaseWeightPreview(item.unit, number(item.purchaseQty), number(item.conversion), draftUnitPrice(item));

          return (
            <article
              id={`purchase-item-${item.id}`}
              key={item.id}
              className={`rounded-[18px] border bg-zinc-900/45 p-3 transition-colors ${
                errors
                  ? 'border-red-500/50'
                  : 'border-zinc-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p
                    className={`text-[10px] font-black uppercase ${
                      errors ? 'text-red-400' : 'text-zinc-600'
                    }`}
                  >
                    Item {index + 1}
                  </p>
                  {errors && (
                    <p className="mt-1 text-[11px] font-bold text-red-400">
                      Confira os campos destacados
                    </p>
                  )}
                </div>

                {(items.length > 1 || collectionMode) && (
                  <button
                    type="button"
                    onClick={() =>
                      setItems((value) =>
                        value.filter(
                          (current) => current.id !== item.id,
                        ),
                      )
                    }
                    className="grid h-9 w-9 place-items-center rounded-xl bg-red-500/10 text-red-400"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>

              {item.receiptSource&&<div className="mt-2 rounded-xl border border-sky-500/20 bg-sky-500/[.05] p-2.5 text-xs text-sky-200"><b>Importado do cupom</b>{Boolean(item.receiptSource.sources?.length)&&<details className="mt-1 text-zinc-400"><summary className="cursor-pointer">Valores e linhas originais</summary>{item.receiptSource.sources?.map(source=><p key={source.lines.join('-')} className="mt-1 break-words">{source.name} · {source.quantity.toLocaleString('pt-BR')} {source.unit} · {source.code||'sem código'} · {brl(source.total_cents/100)}</p>)}</details>}<p className="mt-1 text-zinc-400">{item.receiptSource.quantity.toLocaleString('pt-BR',{maximumFractionDigits:4})} {item.receiptSource.unit} · {brl(item.receiptSource.totalCents/100)} · linhas {item.receiptSource.lines.join(', ')}</p>{Math.round(line*100)!==item.receiptSource.totalCents&&<p className="mt-1 text-amber-300">Valor alterado em relação ao cupom. Confira antes de registrar.</p>}</div>}
              <label className="mt-2 block text-[10px] font-bold text-zinc-500">
                Produto*
                <StockProductPicker
                  products={products.filter(
                    (candidate) =>
                      candidate.id === item.stock_product_id ||
                      !assignedProductIds.has(candidate.id)||Boolean(item.receiptSource&&items.filter(other=>other.stock_product_id===candidate.id&&other.id!==item.id).every(other=>distinctReceiptLines(item.receiptSource,other.receiptSource))),
                  )}
                  draftIncoming={draftIncoming}
                  preferredProductIds={preferredProductIds}
                  supplierLabel={supplierText || undefined}
                  initialQuery={item.receiptSource&&!item.stock_product_id?item.name:undefined}
                  initialUnit={item.receiptSource?(item.purchase_unit||item.unit):undefined}
                  value={item.stock_product_id}
                  onChange={(value) =>
                    chooseProduct(item.id, value)
                  }
                  invalid={Boolean(errors?.product && item.stock_product_id)}
                />
              </label>

              {!item.stock_product_id && (
                <>
                  <input
                    value={item.name}
                    onChange={(event) =>
                      update(item.id, { name: event.target.value })
                    }
                    placeholder="Nome do produto personalizado"
                    aria-invalid={Boolean(errors?.product)}
                    className={fieldClass(Boolean(errors?.product))}
                  />
                  {errors?.product && (
                    <ErrorText>{errors.product}</ErrorText>
                  )}

                  {item.receiptSource?<div className="mt-3"><PremiumChoicePicker label="Unidade do item do cupom" value={item.purchase_unit||item.unit} options={Object.entries(SUPPLY_UNIT_LABELS).map(([value,label])=>({value,label}))} onChange={value=>update(item.id,{unit:value as StockSupplyUnit,purchase_unit:value as StockSupplyUnit,conversion:'1'})}/></div>:<div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        chooseCustomMode(item.id, 'unit')
                      }
                      className={`h-11 rounded-xl border text-xs font-bold ${
                        item.purchase_unit === 'un'
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                          : 'border-zinc-800 text-zinc-500'
                      }`}
                    >
                      Por unidade
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        chooseCustomMode(item.id, 'package')
                      }
                      className={`h-11 rounded-xl border text-xs font-bold ${
                        item.purchase_unit !== 'un'
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                          : 'border-zinc-800 text-zinc-500'
                      }`}
                    >
                      Pacote / caixa
                    </button>
                  </div>}
                </>
              )}

              {product && (
                <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-950/45 p-3">
                  {(() => {
                    const recommendation =
                      recommendationFor(product);
                    const committed =
                      committedIncoming.get(product.id) || 0;
                    const currentDraft =
                      draftIncoming[product.id] || 0;
                    const netRecommendation =
                      netStockPurchaseQuantity(
                        recommendation.recommendedQuantity,
                        committed,
                      );
                    const commercialPlan = commercialPurchasePlan(
                      product,
                      recommendation.recommendedQuantity,
                      committed,
                      item.presentation_id,
                    );

                    return (
                      <>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <span className="text-zinc-600">
                            Estoque atual
                            <b className="block text-zinc-300">
                              {formatStockQuantity(
                                product.current_quantity,
                                product.unit,
                              )}
                            </b>
                          </span>
                          <span className="text-zinc-600">
                            Já a caminho
                            <b className="block text-sky-400">
                              {formatStockQuantity(
                                committed,
                                product.unit,
                              )}
                            </b>
                          </span>
                          <span className="text-zinc-600">
                            Mínimo / meta
                            <b className="block text-zinc-300">
                              {formatStockQuantity(
                                product.minimum_quantity,
                                product.unit,
                              )}{' '}
                              /{' '}
                              {formatStockQuantity(
                                recommendation.targetQuantity,
                                product.unit,
                              )}
                            </b>
                          </span>
                          <span className="text-zinc-600">
                            Sugestão líquida
                            <b className="block text-amber-400">
                              {formatStockQuantity(
                                netRecommendation,
                                product.unit,
                              )}
                            </b>
                          </span>
                        </div>

                        {currentDraft > 0 && (
                          <p className="mt-2 text-[11px] font-bold text-emerald-400">
                            Nesta compra: +{formatStockQuantity(
                              currentDraft,
                              product.unit,
                            )} · cobertura planejada{' '}
                            {formatStockQuantity(
                              product.current_quantity +
                                committed +
                                currentDraft,
                              product.unit,
                            )}
                          </p>
                        )}

                        {commercialPlan.presentation && commercialPlan.netNeed > 0 && (
                          <p className="mt-2 rounded-xl border border-amber-500/15 bg-amber-500/[.04] p-2 text-[11px] font-bold leading-relaxed text-amber-300">
                            Compra comercial: {formatCommercialPlan({ purchaseQuantity: commercialPlan.purchaseQuantity, baseQuantity: commercialPlan.baseQuantity, baseUnit: product.unit, presentation: commercialPlan.presentation })}. Necessidade líquida: {formatStockQuantity(commercialPlan.netNeed, product.unit)}{commercialPlan.surplusQuantity > 0 ? ` · sobra planejada ${formatStockQuantity(commercialPlan.surplusQuantity, product.unit)}` : ''}.
                          </p>
                        )}

                        <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
                          {recommendation.explanation}
                          {committed > 0
                            ? ` A sugestão líquida desconta ${formatStockQuantity(
                                committed,
                                product.unit,
                              )} já comprometido em compras abertas.`
                            : ''}
                        </p>

                        <p className="mt-2 text-[11px] text-zinc-700">
                          Valor atual em estoque: {brl(
                            stockProductValue(product),
                          )}
                        </p>
                      </>
                    );
                  })()}
                </div>
              )}

              {(!product || product.unit==='kg' || product.unit==='g') && (
                <button type="button" aria-pressed={weightedPackage} onClick={()=>chooseWeightedPackage(item.id)} className={`mt-3 min-h-11 w-full rounded-xl border px-3 text-xs font-bold ${weightedPackage?'border-emerald-500/40 bg-emerald-500/10 text-emerald-200':'border-zinc-700 text-zinc-300'}`}>Pacote por peso (g)</button>
              )}

              {product && Boolean(product.presentations?.length) && (
                <div className="mt-3">
                  <p className="mb-2 text-[10px] font-bold text-zinc-500">
                    Como você comprou?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {product.presentations!
                      .filter((presentation) => presentation.active)
                      .map((presentation) => (
                        <button
                          type="button"
                          key={presentation.id}
                          onClick={() =>
                            choosePresentation(
                              item.id,
                              product.id,
                              presentation.id,
                            )
                          }
                          className={`min-h-11 rounded-xl border px-2 py-2 text-[10px] font-bold ${
                            item.presentation_id ===
                            presentation.id
                              ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                              : 'border-zinc-800 text-zinc-500'
                          }`}
                        >
                          {presentation.label}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="min-w-0 text-[10px] font-bold text-zinc-500">
                  Quantidade · {purchaseUnit}*
                  <input
                    inputMode="decimal"
                    value={item.purchaseQty}
                    onChange={(event) => {
                      manualQuantityIds.current.add(item.id);
                      update(item.id,{purchaseQty:event.target.value.replace(/[^0-9.,]/g,'')});
                    }}
                    aria-invalid={Boolean(errors?.quantity)}
                    className={`${fieldClass(
                      Boolean(errors?.quantity),
                    )} mt-1`}
                  />
                  {errors?.quantity && (
                    <ErrorText>{errors.quantity}</ErrorText>
                  )}
                </label>

                {item.receiptSource?<label className="min-w-0 text-[10px] font-bold text-zinc-500">Total líquido do item
                  <input inputMode="numeric" aria-label={'Total líquido de '+item.name} value={item.receiptNet??numberToBRLInput(draftAmount(item))} onChange={event=>update(item.id,{receiptNet:formatBRLCents(event.target.value)})} aria-invalid={Boolean(errors?.price)} className={`${fieldClass(Boolean(errors?.price))} mt-1`}/>
                  {errors?.price&&<ErrorText>{errors.price}</ErrorText>}
                  <small className="mt-1 block text-zinc-400">Preço médio: {draftUnitPrice(item).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:4})}</small>
                </label>:<label className="min-w-0 text-[10px] font-bold text-zinc-500">
                  Preço por {purchaseUnit}{' '}
                  <span className="font-normal text-zinc-600">
                    (opcional)
                  </span>
                  <input
                    inputMode="numeric"
                    value={item.purchasePrice}
                    onChange={(event) =>
                      update(item.id, {
                        purchasePrice: formatBRLCents(
                          event.target.value,
                        ),
                      })
                    }
                    className={`${fieldClass()} mt-1`}
                  />
                </label>}
              </div>

              {(() => {
                if(item.receiptSource)return null;
                const suggestion = historicalPrice(item);
                if (!suggestion) return null;
                const currentPrice = moneyToNumber(item.purchasePrice);
                const delta = currentPrice > 0 ? ((currentPrice - suggestion.price) / suggestion.price) * 100 : null;
                const samePrice = delta !== null && Math.abs(delta) < 0.1;
                return <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/15 bg-emerald-500/[.035] px-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="text-[10px] text-zinc-400">Último preço neste fornecedor <b className="text-emerald-300">{brl(suggestion.price)}</b></p><p className="mt-0.5 text-[11px] text-zinc-500">{new Date(suggestion.date).toLocaleDateString('pt-BR')} · mesma embalagem e conversão</p>{delta !== null && !samePrice && <p className={`mt-1 text-[10px] font-semibold ${delta >= 8 ? 'text-red-300' : delta <= -5 ? 'text-emerald-300' : 'text-zinc-400'}`}>{delta > 0 ? '+' : ''}{delta.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% em relação à última compra</p>}</div>
                  {delta!==null && delta>0.1 && (() => {
                    const qty=number(item.purchaseQty)||1;
                    const impact=compareToReference(currentPrice,suggestion.price,qty);
                    return impact ? <p role="status" className="w-full text-[11px] font-bold text-amber-300">Acima do último preço: +{brl(currentPrice-suggestion.price)}/un · {brl(impact.absolute)} nesta compra ({qty}). Referência histórica, não cotação garantida. Disponibilidade e frete precisam ser considerados.</p> : null;
                  })()}
                  {!samePrice && <button type="button" aria-label={`Usar último preço de ${item.name}`} onClick={() => update(item.id, { purchasePrice: numberToBRLInput(suggestion.price) })} className="min-h-10 shrink-0 rounded-lg border border-emerald-500/30 px-3 py-2 text-[10px] font-black text-emerald-300">Usar preço</button>}
                  {(() => {
                    // DS05: comparação por fornecedor para o mesmo produto e apresentação. Economia é potencial.
                    const cmp = currentPrice > 0 ? productPurchaseComparison({
                      supplies: historicalSupplies,
                      key: supplierPriceKey({ ...item, conversion_quantity: number(item.conversion) }),
                      excludeSupplyId: initial?.id,
                      currentUnit: currentPrice,
                      quantity: number(item.purchaseQty) || 1,
                      currentSupplierName: supplierText.trim() || 'Compra atual',
                    }) : null;
                    if (!cmp || cmp.rows.length < 2) return null;
                    const top = Math.max(...cmp.rows.map((row) => row.unit));
                    return <div className="w-full rounded-xl border border-emerald-500/20 bg-zinc-950/60 p-3">
                      <p className="text-[10px] font-black text-zinc-500">Economia potencial nesta compra</p>
                      <p className="font-heading text-xl font-black tabular-nums text-emerald-300">{cmp.potential > 0 ? brl(cmp.potential) : 'Sem economia pelo histórico'}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">Baseado no último preço recebido de cada fornecedor.</p>
                      <p className="mt-2 text-[10px] font-black text-zinc-500">Comparação por fornecedor</p>
                      <ul className="mt-1 space-y-1.5">
                        {cmp.rows.map((row, index) => <li key={`${row.name}-${index}`} className="text-[11px]">
                          <div className="flex items-center justify-between gap-2"><span className={`min-w-0 truncate ${row.current ? 'font-black text-zinc-100' : 'text-zinc-300'}`}>{row.current ? 'Compra atual' : row.name}{index === 0 && !row.current ? ' · menor' : ''}</span><span className="shrink-0 tabular-nums text-zinc-300">{brl(row.unit)}/un · {brl(row.total)}</span></div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className={`h-full rounded-full ${row.current ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${top > 0 ? Math.round((row.unit / top) * 100) : 0}%` }} /></div>
                        </li>)}
                      </ul>
                      <p className="mt-2 text-[10px] text-zinc-500">Preços históricos. Disponibilidade e frete precisam ser considerados.</p>
                    </div>;
                  })()}
                </div>;
              })()}

              {weightedPackage ? (
                <label className="mt-2 block text-[10px] font-bold text-zinc-400">
                  Peso de cada pacote (g)*
                  <input inputMode="numeric" value={item.conversion ? text(number(item.conversion)*(item.unit==='kg'?1000:1)) : ''} onChange={event=>{
                    const digits=event.target.value.replace(/\D/g,'');
                    update(item.id,{conversion:digits?text(Number(digits)/(item.unit==='kg'?1000:1)):''});
                  }} aria-invalid={Boolean(errors?.conversion)} className={`${fieldClass(Boolean(errors?.conversion))} mt-1`}/>
                  {errors?.conversion && <ErrorText>{errors.conversion}</ErrorText>}
                </label>
              ) : (!product || !product.presentations?.length) &&
                item.purchase_unit !== 'un' && (
                  <label className="mt-2 block text-[10px] font-bold text-zinc-500">
                    Unidades dentro de cada pacote*
                    <input
                      inputMode="decimal"
                      value={item.conversion}
                      onChange={(event) =>
                        update(item.id, {
                          conversion:
                            event.target.value.replace(
                              /[^0-9.,]/g,
                              '',
                            ),
                        })
                      }
                      aria-invalid={Boolean(errors?.conversion)}
                      className={`${fieldClass(
                        Boolean(errors?.conversion),
                      )} mt-1`}
                    />
                    {errors?.conversion && (
                      <ErrorText>{errors.conversion}</ErrorText>
                    )}
                  </label>
                )}

              <div className="mt-3 rounded-2xl border border-emerald-500/15 bg-emerald-500/[.04] p-3">
                <p className="flex items-center gap-2 text-[10px] font-black text-emerald-400">
                  <Calculator size={13} />
                  Entrada prevista no estoque
                </p>
                <p className="mt-1 text-xs font-bold text-zinc-200">
                  {item.purchaseQty || 0} {purchaseUnit}
                  {number(item.purchaseQty) === 1 ? '' : 's'} ={' '}
                  {physicalPurchaseContent(base,item.unit,product?.loose_units_per_package)}
                </p>
                {weight && <p className="mt-1 text-xs font-semibold text-emerald-200" role="status">Peso total: {weight.kilograms.toLocaleString('pt-BR',{maximumFractionDigits:4})} kg{weight.total>0?` · ${brl(weight.costPerKg)}/kg`:''}</p>}
                {line > 0 && base > 0 && (
                  <p className="mt-1 text-[10px] text-zinc-500">
                    Total {brl(line)} · custo real{' '}
                    {brl(line / base)} por{' '}
                    {SUPPLY_UNIT_LABELS[
                      item.unit
                    ].toLocaleLowerCase('pt-BR')}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {receiptDocument&&<section id="receipt-reconciliation" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.05] p-3 space-y-2">
        <h2 className="text-sm font-black text-amber-200">Conciliação do cupom</h2>
        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400"><span>Reconhecido originalmente <b className="block text-zinc-200">{brl(receiptDocument.recognized_cents/100)}</b></span><span>Selecionado na importação <b className="block text-zinc-200">{brl(receiptDocument.selected_cents/100)}</b></span><span>Total declarado a pagar <b className="block text-zinc-200">{receiptDocument.declared_total_cents===null?'Não confirmado':brl(receiptDocument.declared_total_cents/100)}</b></span><span>Produtos no formulário <b className="block text-emerald-300">{brl(productsAmount)}</b></span></div>
        {receiptDocument.document_discount_cents>0&&<p className="text-xs text-zinc-400">Desconto geral declarado: {brl(receiptDocument.document_discount_cents/100)}. Revise os totais líquidos dos itens; não foi alocado automaticamente.</p>}
        {receiptDocument.document_surcharge_cents>0&&<p className="text-xs text-zinc-400">Acréscimo geral declarado: {brl(receiptDocument.document_surcharge_cents/100)}. Revise sem duplicar frete ou custos.</p>}
        {receiptDocument.declared_total_cents!==null&&productsCents!==receiptDocument.declared_total_cents&&<p role="status" className="text-xs font-bold text-amber-300">Diferença dos produtos em relação ao cupom: {brl((productsCents-receiptDocument.declared_total_cents)/100)}</p>}
        {receiptMatches.length>0&&<div role="alert" className="rounded-xl border border-amber-500/30 p-2 text-xs text-amber-200"><b>Possível cupom já registrado</b><p>Identificador coincidente nas compras carregadas. Confira antes de continuar.</p>{receiptMatches.map(supply=><button key={supply.id} type="button" onClick={()=>router.push('/abastecimentos/detalhes?id='+encodeURIComponent(supply.id))} className="block min-h-10 text-left font-bold text-sky-300">{supply.supplier||'Compra'} · {new Date(supply.occurred_at).toLocaleDateString('pt-BR')} · {brl(supply.total_amount)}</button>)}</div>}
        {receiptDocument.fiscal_key_digest&&receiptMatches.length===0&&<p className="text-xs text-zinc-500">Nenhuma coincidência nas compras carregadas. Isso não garante unicidade entre aparelhos.</p>}
        {(reasonRequired||receiptReason)&&<label className="block text-xs font-bold text-zinc-300">Motivo da divergência ou revisão<textarea value={receiptReason} onChange={e=>setReceiptReason(e.target.value)} maxLength={500} rows={2} placeholder="Ex.: outro custo, item não adquirido, desconto corrigido" className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-2 text-sm text-zinc-100"/></label>}
      </section>}
      <details data-purchase-section="costs" className="group border-t border-zinc-800 pt-3" open={costsOpen} onToggle={event=>setCostsOpen(event.currentTarget.open)}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3"><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">Custos adicionais</span><span className="block truncate text-xs text-zinc-500">{[freight?'Frete '+brl(freight):'',extras?'Outros '+brl(extras):'',observation.trim()?'com observação':''].filter(Boolean).join(' · ')||'Frete, coleta e observações'}</span></span><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-zinc-400 transition-transform group-open:rotate-90"/></summary>
        <div className="mt-2 flex flex-col gap-4">
      {!collectionMode&&freightSection}
      <section aria-label="Custos adicionais da compra" className="rounded-2xl border border-zinc-800 bg-zinc-900/20 p-3">
        <button type="button" aria-expanded={extraCostsExpanded||extras!==0||observation.trim()!==''} disabled={extras!==0||observation.trim()!==''} onClick={()=>setExtraCostsExpanded(v=>!v)} className="flex min-h-10 w-full items-center gap-2 text-left text-xs font-bold text-zinc-300"><Plus size={15} className="shrink-0 text-zinc-400"/><span className="flex-1">Observações e custos adicionais <span className="font-normal text-zinc-500">· opcional</span></span>{extras!==0||observation.trim()!==''?<span className="text-right tabular-nums text-zinc-200">{[extras!==0?brl(extras):'',observation.trim()?'obs.':''].filter(Boolean).join(' · ')}</span>:<ChevronRight size={15} className={extraCostsExpanded?'rotate-90':''}/>}</button>
        {(extraCostsExpanded||extras!==0||observation.trim()!=='')&&<div className="mt-2 space-y-2 border-t border-zinc-800 pt-3"><p className="text-xs text-zinc-400">Somente despesas adicionais desta compra. Não repita o frete informado acima.</p><MoneyField label="Valor adicional (sem frete)" value={otherCosts} set={setOtherCosts}/><label className="block text-xs font-bold text-zinc-400">Observação <span className="font-normal text-zinc-600">(opcional)</span><textarea value={observation} onChange={(event) => setObservation(event.target.value)} rows={3} className="mt-2 w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-sm text-zinc-100 outline-none focus:border-amber-500" /></label></div>}
      </section>

        </div>
      </details>
      <details data-purchase-section="data" className="group border-t border-zinc-800 pt-3" open={initial?true:undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3"><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">Dados da compra</span><span className="block truncate text-xs text-zinc-500">{[occurredAt?new Date(occurredAt).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Sem data',SUPPLY_STATUS_LABELS[status],payment?PAYMENT_NAMES[payment]:'Pagamento não informado'].join(' · ')}</span></span><ChevronRight size={18} aria-hidden="true" className="shrink-0 text-zinc-400 transition-transform group-open:rotate-90"/></summary>
        <div className="mt-2 flex flex-col gap-4">
      <div id="purchase-date">
        <div className="space-y-1.5 text-xs font-bold text-zinc-400">
          <p>Data e hora*</p>
          <PurchaseDateTimePicker
            value={occurredAt}
            onChange={setOccurredAt}
          />
        </div>
        {attempted && !occurredAt && (
          <ErrorText>Informe a data e a hora da compra.</ErrorText>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-bold text-zinc-400">Situação</p>
        <div className="grid grid-cols-2 gap-2">
          {/* "Conferido" só nasce da conferência que lança no estoque; escolhê-lo aqui deixava a compra presa fora do saldo. */}
          {Object.entries(SUPPLY_STATUS_LABELS).filter(([key]) => key !== 'conferido' || initial?.status === 'conferido').map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => setStatus(key as StockSupplyStatus)}
              className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold ${
                status === key
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold text-zinc-400">
          Comprado por <span className="font-normal text-zinc-600">(opcional)</span>
        </p>
        <TeamMemberPicker
          value={purchaserId}
          explicitOnly
          historicalName={purchaserName}
          onClear={()=>{setPurchaserId('');setPurchaserName('');}}
          onChange={(member) => {
            setPurchaserId(member.id);
            setPurchaserName(member.name);
          }}
        />
      </div>

      <div>
        <p className="mb-2 text-xs font-bold text-zinc-400">
          Pagamento <span className="font-normal text-zinc-600">(opcional)</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['', 'Não informado'],
              ['dinheiro', 'Dinheiro'],
              ['pix', 'Pix'],
              ['cartao', 'Cartão'],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={label}
              aria-pressed={payment===key}
              onClick={() => setPayment(key)}
              className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
                payment === key
                  ? 'border-amber-500/60 bg-amber-500/12 text-amber-300'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

        </div>
      </details>
      <p className="sr-only">Resumo da compra</p>
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[.05] p-4">
        <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-zinc-300">Total da compra</span><span className="font-heading text-2xl font-black tabular-nums text-emerald-300">{brl(total)}</span></div>
        <div className="mt-3 space-y-1.5 border-t border-emerald-500/15 pt-3 text-xs text-zinc-400"><div className="flex justify-between gap-2"><span>Produtos</span><span className="tabular-nums text-zinc-200">{brl(productsAmount)}</span></div>{freight!==0&&<div className="flex justify-between gap-2"><span>Frete / coleta</span><span className="tabular-nums text-zinc-200">{brl(freight)}</span></div>}{extras!==0&&<div className="flex justify-between gap-2"><span>Outros custos</span><span className="tabular-nums text-zinc-200">{brl(extras)}</span></div>}</div>
        {(() => { const only = items.length === 1 ? items[0] : null; const qty = only ? number(only.purchaseQty) || 0 : 0; return only && qty > 0 && total > 0 ? <p className="mt-3 border-t border-emerald-500/15 pt-3 text-xs text-zinc-300">Custo efetivo: <b className="tabular-nums text-emerald-200">{brl(total / qty)}</b> por {only.purchase_unit || only.unit}</p> : null; })()}
      </div>


      {attempted && hasErrors && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/[.06] p-3">
          <AlertCircle
            size={16}
            className="mt-0.5 shrink-0 text-red-400"
          />
          <p className="text-[10px] font-bold leading-relaxed text-red-300">
            Existem campos obrigatórios pendentes. Corrija os destaques em vermelho e tente novamente.
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={busy || submitting || revisionConflict}
        aria-busy={busy || submitting}
        className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
      >
        <Save size={18} />
        {busy || submitting ? 'Aguardando confirmação…' : needsReview ? 'Revisar compra' : submitLabel}
      </button>

      {submitting && slowPurchaseConfirmation && <p role="status" aria-live="polite" className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs font-semibold text-sky-200">Compra preparada. A confirmação do servidor está demorando; mantenha esta tela aberta. O rascunho permanece protegido e ainda não é uma gravação confirmada.</p>}
      {reviewOpen&&<PurchaseReviewSheet
        supplier={supplierText.trim()} total={brl(total)} status={SUPPLY_STATUS_LABELS[status]} payment={payment?PAYMENT_NAMES[payment]:'Não informado'} confirmLabel={submitLabel}
        lines={[...items.map(item=>({label:(products.find(p=>p.id===item.stock_product_id)?.name||item.name||'Produto')+' · '+(item.purchaseQty||'0'),value:brl(draftAmount(item))})),...(freight?[{label:'Frete',value:brl(freight)}]:[]),...(extras?[{label:'Outros custos',value:brl(extras)}]:[])]}
        onClose={()=>setReviewOpen(false)} onConfirm={()=>{setReviewOpen(false);reviewedRef.current=true;formRef.current?.requestSubmit();}}/>}
      {leaveOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[180] flex max-h-[100dvh] items-end overflow-y-auto overscroll-contain bg-black/80 px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:justify-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {leaveAction.current=null;setLeaveOpen(false);}
          }}
        >
          <div className="mx-auto max-h-[calc(100dvh-28px)] w-full max-w-md overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-800 bg-zinc-950 p-4 shadow-2xl">
            <p className="text-[10px] font-black text-amber-400">
              Compra não salva
            </p>
            <h3 className="mt-2 font-heading text-lg font-black text-zinc-100">
              Deseja realmente sair?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Há alterações nesta compra que ainda não foram salvas.
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={() => {leaveAction.current=null;setLeaveOpen(false);}}
                className="h-12 rounded-xl bg-zinc-900 text-sm font-bold text-zinc-300"
              >
                Continuar editando
              </button>
              <button
                type="button"
                disabled={busy || submitting}
                onClick={() => leaveForm(false)}
                className="h-12 text-sm rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Salvar rascunho e sair
              </button>
              <button
                type="button"
                disabled={busy || submitting}
                onClick={() => leaveForm(true)}
                className="h-11 rounded-xl text-xs font-bold text-red-400"
              >
                Descartar alterações
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
</form>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <span className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-red-400">
      <AlertCircle size={11} />
      {children}
    </span>
  );
}

function MoneyField({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
}) {
  return (
    <label className="min-w-0 text-xs font-bold text-zinc-400">
      {label}
      <input
        inputMode="numeric"
        value={value}
        onChange={(event) =>
          set(formatBRLCents(event.target.value))
        }
        className={fieldClass()}
      />
    </label>
  );
}
