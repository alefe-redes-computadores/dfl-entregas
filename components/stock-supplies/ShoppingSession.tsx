'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Save, Search, ShoppingCart, TrendingDown, TrendingUp, HardDrive, X, Pencil } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { StockBarcodeFinder } from '@/components/stock/StockBarcodeFinder';
import { toast } from '@/lib/operational-toast';
import type { StockSupply, StockSupplyItem } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { purchaseDraftAccountKey } from '@/lib/operation/purchase-draft-authority';
import { indexShoppingPriceHistory, shoppingPriceSignal } from '@/lib/stock-shopping';
import { formatBRLCents, moneyToNumber, numberToBRLInput } from '@/lib/money-input';
import { downloadShoppingListPdf } from '@/lib/shopping-list-pdf';
import { formatStockQuantity } from '@/lib/stock-quantity';
import { stockProductCategory,stockCategoryOrder } from '@/lib/stock-categories';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';
import { buildStockCheckoutPreview } from '@/lib/stock-checkout-preview';
import { reconcileShoppingDraft, shoppingSupplySignature, receiptShoppingInput,projectReceiptShoppingItem,shoppingPriceKnown,type ShoppingSessionDraft } from '@/lib/stock-shopping-session-state';
import { PremiumEmptyState } from '@/components/ui/premium';

type Draft = ShoppingSessionDraft;
const storageKey = (id: string,uid:string) => purchaseDraftAccountKey(`dfl-shopping-session:${id}`,uid);
const currency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

// total_price representa o item inteiro. O campo de compra pede preço por apresentação.
function defaultUnitPrice(item: StockSupplyItem): number {
  const explicit = Number(item.purchase_unit_price);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const quantity = Number(item.purchase_quantity ?? 1);
  const total = Number(item.total_price);
  return Number.isFinite(quantity) && quantity > 0 && Number.isFinite(total) && total > 0
    ? Number((total / quantity).toFixed(2))
    : 0;
}

function emptyDraft(items: StockSupplyItem[]): Draft {
  return reconcileShoppingDraft(items, null,
    Object.fromEntries(items.map(item => [item.id, item.receipt_evidence?receiptShoppingInput(item):numberToBRLInput(defaultUnitPrice(item))])));
}

function readDraft(id: string, items: StockSupplyItem[],uid:string): Draft {
  const base = emptyDraft(items);
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey(id,uid)) || 'null') as unknown;
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return base;
    const raw = stored as { checked?: unknown; prices?: unknown; signatures?: unknown; reviewRequired?:unknown };
    const safeRecord = (value: unknown): Record<string, unknown> =>
      value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const checked = safeRecord(raw.checked);
    const prices = safeRecord(raw.prices);
    const signatures = safeRecord(raw.signatures);
    const reviewRequired=safeRecord(raw.reviewRequired);
    const safe: Draft = { checked: {}, prices: {}, signatures: {},reviewRequired:{} };
    for (const item of items) {
      safe.checked[item.id] = checked[item.id] === true;
      safe.reviewRequired![item.id]=reviewRequired[item.id]===true;
      if (typeof prices[item.id] === 'string') safe.prices[item.id] = prices[item.id] as string;
      if (typeof signatures[item.id] === 'string') safe.signatures[item.id] = signatures[item.id] as string;
    }
    return reconcileShoppingDraft(items, safe, base.prices);
  } catch { return base; }
}

type ShoppingSessionProps={supply:StockSupply;onFinish:(items:StockSupplyItem[],expectedRevision:string|null)=>Promise<void>;busy:boolean};
export function ShoppingSession(props:ShoppingSessionProps){
  const uid=useAppStore(s=>s.user?.uid);
  if(!uid)return null;
  return <AccountShoppingSession key={purchaseDraftAccountKey(props.supply.id,uid)} {...props} uid={uid}/>;
}
function AccountShoppingSession({supply,onFinish,busy,uid}:ShoppingSessionProps&{uid:string}) {
  const products = useAppStore(state => state.stockProducts);
  const supplies = useAppStore(state => state.stockSupplies);
  // O primeiro render deve ser igual no servidor e no Android, antes de ler localStorage.
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(supply.items));
  // Eventos nativos de pausa podem chegar antes do proximo debounce.
  const draftSnapshotRef = useRef<Draft>(draft);
  draftSnapshotRef.current = draft;
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const activeSupplyIdRef = useRef<string | null>(null);
  const saveDraftRef = useRef<(() => void) | null>(null);
  const [query, setQuery] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(35);
  const [finishing, setFinishing] = useState(false);
  const [editingPrice,setEditingPrice]=useState<string|null>(null);
  const [finishReview,setFinishReview]=useState(false);
  const [finishAck,setFinishAck]=useState('');
  const [localDraftSaved, setLocalDraftSaved] = useState<boolean|null>(null);
  const finishInFlight = useRef(false);
  // Evita recriar o rascunho após uma finalização confirmada, antes do unmount.
  const completedSessionRef = useRef<string | null>(null);

  const supplySignature = useMemo(() => shoppingSupplySignature(supply.items), [supply.items]);
  const hydrationKey = JSON.stringify([supply.id,supply.updated_at??null,supplySignature]);

  useEffect(() => {
    const sameSupply = activeSupplyIdRef.current === supply.id;
    if (!sameSupply) completedSessionRef.current = null;
    activeSupplyIdRef.current = supply.id;
    // Uma atualização do pedido depois da finalização não deve ressuscitar
    // o rascunho já removido do armazenamento local.
    if (completedSessionRef.current === supply.id) return;
    // Mesmo pedido editado com nova quantidade: preserva preços, mas exige
    // conferir novamente apenas as linhas fisicamente modificadas.
    setDraft(previous => sameSupply
      ? reconcileShoppingDraft(supply.items, previous, emptyDraft(supply.items).prices)
      : readDraft(supply.id, supply.items,uid));
    setHydratedKey(hydrationKey);
    // A assinatura é o contrato das linhas, não a identidade do array React.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrationKey]);

  useEffect(() => {
    if (hydratedKey !== hydrationKey || finishing || completedSessionRef.current === supply.id) return;
    // Debounce de escrita síncrona no Android; o flush em pagehide assegura
    // o progresso quando a tela for fechada logo após uma alteração.
    const persist = () => {
      if (completedSessionRef.current === supply.id || useAppStore.getState().user?.uid!==uid) return;
      try { window.localStorage.setItem(storageKey(supply.id,uid), JSON.stringify(draftSnapshotRef.current)); setLocalDraftSaved(true); }
      catch { setLocalDraftSaved(false); }
    };
    saveDraftRef.current = persist;
    setLocalDraftSaved(null);
    const timer = window.setTimeout(persist, 250);
    return () => { window.clearTimeout(timer); if (saveDraftRef.current === persist) saveDraftRef.current = null; };
  }, [draft, supply.id, hydratedKey, hydrationKey, finishing]);

  useEffect(() => {
    const flush = () => { if (hydratedKey === hydrationKey && !finishing && completedSessionRef.current !== supply.id) saveDraftRef.current?.(); };
    const onVisibilityChange = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onVisibilityChange); };
  }, [hydratedKey, hydrationKey, finishing, supply.id]);

  const productById = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const priceHistoryByProduct = useMemo(() => indexShoppingPriceHistory(supplies), [supplies]);
  const items = useMemo(() => supply.items.map(item => {
    if(item.receipt_evidence)return projectReceiptShoppingItem(item,draft.prices[item.id]??receiptShoppingInput(item));
    const price = moneyToNumber(draft.prices[item.id] || '');
    const purchaseQty = Number(item.purchase_quantity ?? 1);
    const conversion = Number(item.conversion_quantity || 1);
    const valid = Number.isFinite(price) && price > 0 && Number.isFinite(purchaseQty) && purchaseQty > 0 && conversion > 0;
    return {
      ...item,
      purchase_unit_price: valid ? price : undefined,
      total_price: valid ? Number((price * purchaseQty).toFixed(2)) : undefined,
      unit_price: valid ? Number((price / conversion).toFixed(4)) : undefined,
    };
  }), [draft.prices, supply.items]);

  const previewByProduct = useMemo(() => buildStockCheckoutPreview(items, productById), [items, productById]);
  const count = items.filter(item => draft.checked[item.id]).length;
  const missingPrices = items.filter(item => draft.checked[item.id] && !shoppingPriceKnown(item)).length;
  const total = items.reduce((sum, item) => sum + Math.round((item.total_price || 0)*100), 0)/100;
  const confirmedTotal = items.reduce((sum, item) => sum + (draft.checked[item.id] ? item.total_price || 0 : 0), 0);
  const normalizedQuery = normalized(query);
  const itemCategory=(item:StockSupplyItem)=>stockProductCategory(item.name,productById.get(item.stock_product_id||'')?.category);
  const visibleItems = items.filter(item =>
    (!onlyPending || !draft.checked[item.id]) &&
    (!normalizedQuery || normalized(item.name).includes(normalizedQuery)),
  ).sort((a,b)=>stockCategoryOrder(itemCategory(a))-stockCategoryOrder(itemCategory(b))||itemCategory(a).localeCompare(itemCategory(b),'pt-BR')||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
  useEffect(() => { setVisibleLimit(35); }, [query, onlyPending, supply.id]);
  const renderedItems = visibleItems.slice(0, visibleLimit);
  const remainingItems = Math.max(0, visibleItems.length - renderedItems.length);
  const pending = items.length - count;
  const finishSignature=JSON.stringify([uid,hydrationKey,items.map(i=>[i.id,i.total_price,draft.checked[i.id]]),supply.transport_amount,supply.other_costs]);
  const locked = busy || finishing || hydratedKey !== hydrationKey;
  const sourceById=useMemo(()=>new Map(supply.items.map(item=>[item.id,item])),[supply.items]);

  const finish = async () => {
    if (locked || finishInFlight.current || useAppStore.getState().user?.uid!==uid || finishAck!==finishSignature) return;
    if (!items.length) return void toast.error('A compra está sem produtos.');
    if (count !== items.length) return void toast.error('Ainda existem itens pendentes.');
    if(supply.receipt_document&&supply.receipt_document.reviewed_products_cents!==Math.round(total*100)){
      return void toast.error('Os valores do cupom mudaram. Revise a conciliação na edição da compra antes de concluir.');
    }
    if (missingPrices) return void toast.error('Informe o preço dos itens marcados.', {
      description: 'O total e o custo médio dependem desses valores.',
    });
    finishInFlight.current = true;
    setFinishing(true);
    try {
      await onFinish(items,supply.updated_at??null);
      completedSessionRef.current = supply.id;
      setFinishReview(false);setFinishAck('');
      try { window.localStorage.removeItem(storageKey(supply.id,uid)); } catch { /* sucesso remoto preservado */ }
    } catch (error) {
      toast.error('Não foi possível finalizar. A conferência foi preservada.', {
        description: error instanceof Error ? error.message : 'Confira a conexão e tente novamente.',
      });
    } finally {
      finishInFlight.current = false;
      setFinishing(false);
    }
  };

  return (
    <section className="mt-5 rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-3.5 sm:p-4" aria-label="Conferência no supermercado">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400"><ShoppingCart size={19}/></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading font-black text-zinc-100">Compra em andamento</h2>
          <p className="mt-1 text-[11px] text-zinc-400">{count} de {items.length} {items.length===1?'item conferido':'itens conferidos'} · {pending} {pending===1?'pendente':'pendentes'}</p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-black text-emerald-300" data-testid="rascunho-local-chip">{localDraftSaved===true?'Rascunho local salvo neste aparelho':'Rascunho local aguardando confirmação'}</p>
          <details className="mt-2 text-[10px] text-zinc-500"><summary className="min-h-8 cursor-pointer text-zinc-400">Como o progresso é salvo</summary><p className="mt-1 leading-relaxed">{localDraftSaved===true?'Progresso salvo neste aparelho.':'Progresso local aguardando confirmação.'} Se quantidade, embalagem ou preço mudar, confira novamente. Finalizar registra o recebimento; a integração física é uma etapa separada.</p></details>
          {localDraftSaved===false && <p role="alert" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] font-semibold text-amber-200">Não foi possível salvar o progresso local. Evite fechar esta tela antes de finalizar.</p>}
        </div>
        <HardDrive size={16} className={localDraftSaved===true?"shrink-0 text-emerald-400/70":"shrink-0 text-zinc-500"} aria-label={localDraftSaved===true?"Rascunho armazenado neste aparelho":"Rascunho local ainda não confirmado"}/>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2"><div className="rounded-xl bg-zinc-950/60 p-3"><p className="text-[10px] text-zinc-400">Itens comprados</p><p className="mt-1 text-xl font-black text-zinc-100">{count}/{items.length}</p></div><div className="rounded-xl bg-zinc-950/60 p-3"><p className="text-[10px] text-zinc-400">Conferido</p><p className="mt-1 text-base font-black text-emerald-300">{currency(confirmedTotal)}</p></div><div className="rounded-xl bg-zinc-950/60 p-3"><p className="text-[10px] text-zinc-400">Total previsto</p><p className="mt-1 text-base font-black text-zinc-200">{currency(total)}</p></div></div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={items.length || 1} aria-valuenow={count} aria-label="Itens conferidos" className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-900">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{width:`${items.length ? count / items.length * 100 : 0}%`}} />
      </div>
      <div className="mt-3 flex gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 focus-within:border-amber-500/50">
          <Search size={15} className="shrink-0 text-zinc-500"/>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar item" aria-label="Buscar item da compra" className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none"/>
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="grid h-8 w-8 place-items-center"><X size={15}/></button>}
        </label>
        <StockBarcodeFinder compact products={products} onSelect={product => {
          const listed = items.find(item => item.stock_product_id === product.id);
          if (!listed) { toast.warning(`${product.name} não está nesta lista de compra.`); return; }
          setOnlyPending(false); setQuery(listed.name);
        }}/>
        <button type="button" aria-pressed={onlyPending} onClick={() => setOnlyPending(value => !value)} className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${onlyPending ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-zinc-800 text-zinc-400'}`}>Pendentes · {pending}</button>
      </div>
      <div className="mt-4 space-y-2">
        {renderedItems.map((item,index) => {
          const marked = draft.checked[item.id] === true;
          const product = productById.get(item.stock_product_id || '');
          const unitCost = item.unit_price || 0;
          const signal = product ? shoppingPriceSignal(product, supplies, unitCost, priceHistoryByProduct) : null;
          const preview = product ? previewByProduct.get(product.id) : undefined;
          const projected = preview?.balanceAfter ?? 0;
          const nextCost = preview?.averageCostAfter ?? null;
          return (
            <div key={item.id} className="space-y-1">{(index===0||itemCategory(renderedItems[index-1])!==itemCategory(item))&&<h3 className="px-1 pt-2 text-xs font-black text-emerald-300">{itemCategory(item)}</h3>}<article className={`rounded-2xl border p-3 ${marked ? 'border-emerald-500/30 bg-emerald-500/[.05]' : 'border-zinc-800 bg-zinc-950/50'}`}>
              <button type="button" disabled={locked} aria-pressed={marked} aria-label={`${marked ? 'Desmarcar' : 'Conferir'} ${item.name}`} onClick={() => {temporalTouch();setDraft(previous => ({...previous, checked: {...previous.checked, [item.id]: !previous.checked[item.id]},reviewRequired:{...previous.reviewRequired,[item.id]:false}}));}} className="flex min-h-11 w-full items-center gap-3 text-left disabled:opacity-60">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${marked ? 'border-emerald-500 bg-emerald-500 text-zinc-950' : 'border-zinc-700 text-zinc-600'}`}><Check size={16}/></span>
                <span className="min-w-0 flex-1"><strong className={'line-clamp-2 break-words text-sm text-zinc-100 '+(marked?'line-through decoration-zinc-500':'')}>{item.name}</strong><small className="text-zinc-500">{item.purchase_quantity && item.presentation_label ? `${item.purchase_quantity} × ${item.presentation_label}` : formatStockQuantity(item.quantity, item.unit)}</small></span>
              </button>
              {draft.reviewRequired?.[item.id]&&<p role="status" className="mt-2 rounded-lg bg-amber-500/10 p-2 text-[11px] text-amber-200">Item alterado desde a conferência. Seu preço digitado foi preservado. Valor registrado: {currency(item.receipt_evidence?(sourceById.get(item.id)?.total_price??0):defaultUnitPrice(sourceById.get(item.id)||item))}. Confira quantidade, embalagem e valor antes de marcar novamente.</p>}
              <button type="button" disabled={locked} aria-label={'Editar preço de '+item.name} onClick={()=>setEditingPrice(v=>v===item.id?null:item.id)} className="mt-1 flex min-h-10 w-full items-center justify-end gap-2 text-xs font-black text-zinc-200">{shoppingPriceKnown(item)?currency(item.total_price??0):'Informar preço'}<Pencil size={14} className="text-zinc-400"/></button>
              {(editingPrice===item.id||!shoppingPriceKnown(item)||draft.reviewRequired?.[item.id])&&<label className="mt-2 block text-[11px] font-bold text-zinc-400">{item.receipt_evidence?'Total líquido do item do cupom':'Preço por '+(item.presentation_label || item.purchase_unit || item.unit)}
                <input inputMode="numeric" disabled={locked} value={draft.prices[item.id] ?? 'R$ 0,00'} onChange={event => setDraft(previous => ({...previous, prices: {...previous.prices, [item.id]: formatBRLCents(event.target.value)},checked:{...previous.checked,[item.id]:false}}))} className={`mt-1 h-11 w-full rounded-xl border bg-zinc-900 px-3 text-base font-bold text-zinc-100 outline-none disabled:opacity-60 ${marked && !shoppingPriceKnown(item) ? 'border-red-500/50' : 'border-zinc-800 focus:border-amber-500'}`}/>
              </label>}
              {product && <details className="mt-2 rounded-xl border border-zinc-800/80 bg-zinc-900/45 px-3 py-2.5">
                <summary className="cursor-pointer text-[10px] font-bold text-zinc-400">Estoque estimado e comparação de custos</summary>
                <div className="flex items-center justify-between gap-2"><span className="text-[10px] text-zinc-500">Estoque após a compra {formatStockQuantity(product.current_quantity, product.unit)} → <b className="text-zinc-200">{formatStockQuantity(projected, product.unit)}</b>{preview && preview.lineCount > 1 ? <small className="block text-amber-300">Somando {preview.lineCount} {preview.lineCount===1?'item':'itens'} deste produto</small> : null}</span>
                  {unitCost > 0 && signal && <span className={`flex shrink-0 items-center gap-1 text-[10px] font-bold ${signal.tone === 'good' ? 'text-emerald-400' : signal.tone === 'bad' ? 'text-red-400' : 'text-zinc-400'}`}>{signal.tone === 'good' ? <TrendingDown size={12}/> : signal.tone === 'bad' ? <TrendingUp size={12}/> : null}{signal.label}</span>}
                </div>
                {nextCost !== null && <p className="mt-2 text-[10px] text-zinc-500">Custo médio projetado: <b className="text-emerald-400">{currency(nextCost)}</b></p>}
                {nextCost === null && <p className="mt-2 text-[10px] text-amber-300">Informe o preço de todos os itens deste produto para prever o custo médio.</p>}
              </details>}
            </article></div>
          );
        })}
      </div>
      {remainingItems > 0 && <button type="button" onClick={() => setVisibleLimit(limit => limit + 35)} className="mt-3 flex h-12 w-full items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/[.06] text-xs font-bold text-amber-300">Mostrar mais itens ({remainingItems} restantes)</button>}
      {!visibleItems.length && <PremiumEmptyState compact title={onlyPending && !pending ? 'Todos os itens já foram conferidos.' : 'Nenhum item neste filtro.'}/>}
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3">
        <div><p className="text-[10px] font-bold text-zinc-500">Pendentes</p><p className="mt-1 text-base font-black text-amber-300">{pending}</p></div>
        {Math.round(total*100)!==Math.round(confirmedTotal*100)&&<div className="text-right"><p className="text-[10px] font-bold text-zinc-500">Lista completa · estimativa</p><p className="mt-1 text-base font-black text-zinc-200">{currency(total)}</p></div>}
        <details className="col-span-2 border-t border-zinc-800 pt-2 text-[10px] text-zinc-500"><summary className="min-h-8 cursor-pointer text-zinc-400">Como ler os totais</summary><p className="mt-1 leading-relaxed">Valores informados para a compra; o total da lista inclui itens ainda não conferidos. A entrada física depende de conferir e lançar no estoque.</p></details>
      </div>
      {supply.receipt_document&&supply.receipt_document.reviewed_products_cents!==Math.round(total*100)&&<p role="alert" className="mt-2 rounded-xl border border-amber-500/25 bg-amber-500/[.05] p-3 text-xs text-amber-200">Os valores do cupom mudaram. Use Editar na ficha para revisar o total líquido e conciliar antes de concluir.</p>}
      {missingPrices > 0 && <p role="alert" className="mt-2 text-xs font-bold text-red-300">{missingPrices} {missingPrices===1?'item marcado':'itens marcados'} sem preço válido.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => downloadShoppingListPdf({...supply, items, total_amount: total}, draft.checked)} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300"><Download size={16}/>Lista PDF</button>
        <button type="button" disabled={locked || !items.length || count !== items.length || missingPrices > 0} aria-busy={finishing} onClick={() => {setFinishAck('');setFinishReview(true);}} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40"><Save size={16}/>{locked ? 'Salvando...' : 'Revisar fechamento'}</button>
      </div>
      {finishReview&&<FilterSheet title="Revisar fechamento da compra" onClose={()=>{if(!finishInFlight.current)setFinishReview(false);}} closeLabel="Voltar ao mercado"><section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3"><p className="text-xs text-zinc-400">Total da aquisição</p><p className="mt-1 text-2xl font-black text-emerald-300">{currency(total+(supply.transport_amount||0)+(supply.other_costs||0))}</p><div className="mt-3 space-y-2 border-t border-zinc-800 pt-3 text-xs text-zinc-300"><p>Produtos: {currency(total)}</p><p>Transporte: {currency(supply.transport_amount||0)}</p><p>Outros custos: {currency(supply.other_costs||0)}</p></div></section><p className="text-xs text-zinc-300">{count}/{items.length} {items.length===1?'item conferido':'itens conferidos'}. Confirmar registra o recebimento e os valores da compra. A entrada no estoque será conferida separadamente.</p><label className="flex gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={finishAck===finishSignature} disabled={locked||count!==items.length||missingPrices>0} onChange={e=>setFinishAck(e.target.checked?finishSignature:'')} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi os itens comprados e os custos informados.</label><button type="button" onClick={()=>void finish()} disabled={locked||count!==items.length||missingPrices>0||finishAck!==finishSignature} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{finishing?'Aguardando servidor…':'Confirmar recebimento'}</button></FilterSheet>}
    </section>
  );
}
