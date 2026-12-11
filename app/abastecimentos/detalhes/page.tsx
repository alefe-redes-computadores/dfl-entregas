// app/abastecimentos/detalhes/page.tsx
'use client';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { dateKey } from '@/lib/operational-time';
import { NavigationLinkAssistance } from '@/components/deliveries/NavigationLinkAssistance';
import { StockCollectionShareActions } from '@/components/stock-supplies/StockCollectionShareActions';
import { structuredFreight,pickupRouteProjection,freightReceived,collectionReceiptReady } from '@/lib/operation/stock-freight';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, CheckCircle2, Download, Edit3, Store, Trash2, Undo2, UserRound, Wallet } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAppStore } from '@/store/useAppStore';
import { money, SUPPLY_STATUS_LABELS, supplyTotal } from '@/lib/stock-supply';
import { FilterSheet } from '@/components/ui/FilterSheet';
import {collectionCompensationContext} from '@/lib/operation/recorded-settlement';
import {reviewPurchaseIntegration} from '@/lib/operation/purchase-integration-review';
import { ShoppingSession } from '@/components/stock-supplies/ShoppingSession';
import { downloadShoppingListPdf } from '@/lib/shopping-list-pdf';

function Content() {
  const router = useRouter(); const params=useSearchParams();const id = params.get('id');const receiveRequested=params.get('receive')==='1';
  const supply = useAppStore((state) => state.stockSupplies.find((item) => item.id === id));
  const supplier=useAppStore(state=>state.stockSuppliers.find(s=>s.id===supply?.supplier_id));
  const driver=useAppStore(s=>s.motoboys.find(d=>d.id===supply?.freight_motoboy_id));
  const expenses=useAppStore(s=>s.operationalExpenses);
  const update = useAppStore((state) => state.updateStockSupply); const remove = useAppStore((state) => state.deleteStockSupply); const integrate = useAppStore((state) => state.integrateStockSupply); const reverse = useAppStore((state) => state.reverseStockSupply);
  const products=useAppStore(s=>s.stockProducts);
  const uid=useAppStore(s=>s.user?.uid);
  const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products]);
  const [integrationReview,setIntegrationReview]=useState(false);
  const [integrationAck,setIntegrationAck]=useState('');
  const [collectionReview,setCollectionReview]=useState(false);
  const [collectionAck,setCollectionAck]=useState('');
  const consumedReceive=useRef<string|null>(null);
  const [busy, setBusy] = useState(false); const [confirmAction,setConfirmAction]=useState<'delete'|'reverse'|null>(null);
  // Ref sincrono: bloqueia toque duplicado antes do React aplicar disabled.
  const stockActionLock = useRef(false);
  useEffect(()=>{
    if(!receiveRequested||!supply||supply.freight_kind!=='motoboy'||consumedReceive.current===supply.id)return;
    consumedReceive.current=supply.id;
    if(supply.stock_integrated_at||supply.stock_reversed_at)return;
    if(supply.status==='recebido'&&supply.items.length){setIntegrationAck('');setIntegrationReview(true);}
    else if(!freightReceived(supply)){setCollectionAck('');setCollectionReview(true);}
  },[receiveRequested,supply]);
  if (!supply) return <PageHeader title="Compra não encontrada" to="/abastecimentos"/>;
  const collection=pickupRouteProjection(supply);
  const compensation=collection?collectionCompensationContext(supply,driver,expenses):null;
  const review=reviewPurchaseIntegration(supply,productMap);
  const collectionPending=Boolean(collection&&!collection.received&&!supply.stock_integrated_at&&!supply.stock_reversed_at);
  const physicalReady=collectionReceiptReady(supply)&&!review.financialMismatch&&!review.receiptMismatch;
  const collectionSignature=JSON.stringify([uid,supply.id,supply.updated_at,supply.items,supply.total_amount,driver?.type,driver?.payment_rule,compensation?.mode]);
  const editCollection=()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/coleta?id='+encodeURIComponent(supply.id),true));
  const editItems=()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/editar?id='+encodeURIComponent(supply.id),true));
  const receiveCollection=async()=>{
    if(!uid||useAppStore.getState().user?.uid!==uid||!physicalReady||collectionAck!==collectionSignature||stockActionLock.current||busy)return;
    stockActionLock.current=true;setBusy(true);
    try{
      const now=new Date().toISOString();
      await update(supply.id,{status:'recebido',received_at:now,...(supply.status==='em_compra'?{shopping_completed_at:now}:{})},supply.updated_at??null);
      if(useAppStore.getState().user?.uid!==uid)return;
      setCollectionReview(false);setCollectionAck('');
      toast.success('Recebimento confirmado.',{description:supply.items.length?'Confira a entrada no estoque separadamente.':'Nenhuma entrada de estoque realizada.'});
    }catch(error){if(useAppStore.getState().user?.uid===uid)toast.error(error instanceof Error?error.message:'Não foi possível confirmar o recebimento.');}
    finally{stockActionLock.current=false;setBusy(false);}
  };
  const reviewSignature=JSON.stringify([uid,supply.id,supply.updated_at??null,review]);
  const advance = async () => {
    const next = supply.status === 'solicitado' ? 'em_compra' : supply.status === 'em_compra' ? 'recebido' : null;
    if (!next||stockActionLock.current) return; stockActionLock.current=true;setBusy(true);
    try { const now = new Date().toISOString(); await update(supply.id, { status: next, shopping_started_at:next==='em_compra'?now:supply.shopping_started_at, received_at: next === 'recebido' ? now : supply.received_at },supply.updated_at??null); toast.success(`Status: ${SUPPLY_STATUS_LABELS[next]}.`); } catch(error){toast.error(error instanceof Error?error.message:'Não foi possível atualizar a compra.');} finally {stockActionLock.current=false;setBusy(false); }
  };
  const deleteRecord = async () => { setBusy(true); try { await remove(supply.id); setConfirmAction(null); toast.success('Registro excluído.'); router.replace('/abastecimentos'); } catch { toast.error('Não foi possível excluir.'); setBusy(false); } };
  const checkIn = async () => {
    if (stockActionLock.current || busy || supply.stock_integrated_at || !uid || useAppStore.getState().user?.uid!==uid || !review.ready || integrationAck!==reviewSignature) return;
    stockActionLock.current = true;
    setBusy(true); // Estado visivel ja no primeiro toque, sem esperar haptics ou rede.
    try {
      await integrate(supply.id,supply.updated_at??null); // Confirma a revisão efetivamente conferida.
      if(useAppStore.getState().user?.uid!==uid)return;
      setIntegrationReview(false);setIntegrationAck('');
      toast.success('Compra conferida e estoque atualizado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível integrar ao estoque.');
    } finally {
      stockActionLock.current = false;
      setBusy(false);
    }
  };
  const reverseIntegration = async () => {
    if (stockActionLock.current || busy || !supply.stock_integrated_at || supply.stock_reversed_at || confirmAction !== 'reverse') return;
    stockActionLock.current = true;
    setBusy(true);
    try {
      await reverse(supply.id);
      setConfirmAction(null);
      toast.success('Integração estornada com histórico preservado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível estornar.');
    } finally {
      stockActionLock.current = false;
      setBusy(false);
    }
  };
  const finishShopping=async(items:typeof supply.items,expectedRevision:string|null)=>{if(stockActionLock.current)throw Error('Compra em atualização.');stockActionLock.current=true;setBusy(true);try{const now=new Date().toISOString(),products_amount=Number(items.reduce((sum,item)=>sum+(item.total_price||0),0).toFixed(2));await update(supply.id,{items,products_amount,total_amount:Number((products_amount+(supply.transport_amount||0)+(supply.other_costs||0)).toFixed(2)),status:'recebido',received_at:now,shopping_completed_at:now},expectedRevision);toast.success('Compra finalizada. Agora confira a entrada no estoque.')}finally{stockActionLock.current=false;setBusy(false)}};
  return <div className="dfl-page gap-3">
    <PageHeader title={collection?'Detalhes da coleta':supply.status==='em_compra'?'Modo mercado':'Detalhes da compra'} subtitle={collection?'Rota 0 · '+SUPPLY_STATUS_LABELS[supply.status]:SUPPLY_STATUS_LABELS[supply.status]} tone={collection?'sky':'emerald'} to="/abastecimentos"/>
    {collection&&<section className="space-y-3 rounded-2xl border border-sky-500/20 bg-sky-500/[.05] p-3">
      <div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-bold text-sky-300">ABASTECIMENTO · ROTA 0</p><p className="mt-1 text-lg font-black">{collection.supplier}</p><p className="text-xs text-zinc-400">{collection.motoboyName} · {collection.date.split('-').reverse().join('/')}</p></div><span className={'text-xs font-bold '+(collection.received?'text-emerald-300':'text-amber-300')}>{collection.received?'Recebida':'Pendente'}</span></div>
      <div className="grid grid-cols-2 gap-2 text-xs"><p className="rounded-xl bg-zinc-900 p-3 text-zinc-400" >{compensation?.label} <strong className="mt-1 block text-emerald-300">{compensation?.value}</strong></p><p className="rounded-xl bg-zinc-900 p-3 text-zinc-400">Acerto <strong className="mt-1 block text-zinc-200">{compensation?.closed?'Recibo registrado':collection.posted?'Coleta registrada':'A confirmar no recebimento'}</strong></p></div>
      <p className="text-xs text-zinc-300">Pagamento no fornecedor: {collection.paymentState==='paid'?'Já pago':collection.paymentState==='pay_on_pickup'?'Pagar no local · '+money(collection.paymentAmount):'A conferir'}. {compensation?.detail}</p>
      {collection.posted&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys/acerto?id='+encodeURIComponent(collection.motoboyId)+'&date='+encodeURIComponent(supply.freight_operational_date||collection.date),true))} className="min-h-11 w-full rounded-xl border border-sky-500/20 text-xs font-bold text-sky-300">Abrir acerto vinculado</button>}
      <StockCollectionShareActions row={collection} onEdit={editCollection}/>
      {collectionPending&&<button type="button" disabled={busy} onClick={()=>{setCollectionAck('');setCollectionReview(true);}} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">Conferir recebimento</button>}
      {collection.received&&<p className="text-xs text-zinc-300">{supply.received_at?'Recebimento registrado: '+new Date(supply.received_at).toLocaleString('pt-BR'):'Data de recebimento não informada'} · {collection.reversed?'Integração estornada':collection.integrated?'Estoque integrado':collection.feeOnly?'Sem produtos · nenhuma entrada de estoque':collection.hasItems?'Estoque não integrado':'Itens pendentes de conferência'}</p>}
    </section>}
    {supply.status==='em_compra'&&<ShoppingSession supply={supply} onFinish={finishShopping} busy={busy}/>}
    <section className="rounded-[28px] border border-amber-500/20 bg-amber-500/[.05] p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wider text-amber-400">Total registrado</p><p className="mt-2 font-heading text-3xl font-black text-zinc-100">{money(supplyTotal(supply))}</p></div><span className="rounded-full bg-amber-500/10 px-3 py-2 text-[10px] font-black text-amber-400">{SUPPLY_STATUS_LABELS[supply.status]}</span></div><div className="mt-5 grid grid-cols-2 items-center gap-3 text-xs text-zinc-400"><p className="flex gap-2"><UserRound size={15}/>{supply.purchaser_name || 'Comprador não informado'}</p>{supplier?<button type="button" className="flex min-h-10 items-center gap-2 text-left font-bold text-sky-300" onClick={()=>router.push(withCurrentOperationalReturnTo(`/estoque/fornecedores?id=${encodeURIComponent(supplier.id)}`,true))}><Store size={15}/>{supply.supplier||supplier.name}</button>:<p className="flex gap-2"><Store size={15}/>{supply.supplier || 'Fornecedor não informado'}</p>}<p className="flex gap-2"><CalendarDays size={15}/>{new Date(supply.occurred_at).toLocaleString('pt-BR')}</p><p className="flex gap-2"><Wallet size={15}/>{supply.payment_method==='pix'?'Pix':supply.payment_method==='dinheiro'?'Dinheiro':supply.payment_method==='cartao'?'Cartão':'Pagamento não informado'}</p></div></section>
    <details open={supply.status!=='em_compra'} className="mt-3 space-y-3"><summary className="min-h-11 cursor-pointer font-heading text-base font-black text-zinc-100">Itens ({supply.items.length})</summary>{supply.items.map((item) => <article key={item.id} className="rounded-[22px] border border-zinc-800 bg-zinc-900/50 p-4"><div className="flex justify-between gap-3"><div><p className="font-black text-zinc-100">{item.name}</p>{item.presentation_label&&<p className="mt-1 text-[10px] font-bold text-amber-400">{item.purchase_quantity?.toLocaleString('pt-BR')} × {item.presentation_label}</p>}<p className="mt-1 text-xs text-zinc-500">Entrada: {item.quantity.toLocaleString('pt-BR')} {item.unit}{item.unit_price?` · ${money(item.unit_price)} por ${item.unit}`:''}</p><p className={`mt-2 text-[10px] font-bold ${item.stock_product_id?'text-emerald-400':'text-amber-400'}`}>{item.stock_product_id?'Vinculado ao estoque':'Vínculo pendente'}</p></div><p className="font-black text-emerald-400">{typeof item.total_price==='number'&&Number.isFinite(item.total_price)?money(item.total_price):'Sem preço'}</p></div></article>)}</details>
    <section className="mt-5 grid grid-cols-3 gap-2"><div className="rounded-2xl bg-zinc-900/50 p-3"><p className="text-[9px] text-zinc-600">Produtos</p><p className="mt-1 text-xs font-black text-zinc-200">{money(supply.products_amount)}</p></div><div className="rounded-2xl bg-zinc-900/50 p-3"><p className="text-[9px] text-zinc-600">Uber / frete</p><p className="mt-1 text-xs font-black text-zinc-200">{money(supply.transport_amount || 0)}</p>{compensation?.quota&&<p className="mt-1 text-[9px] text-zinc-500">Valor nominal registrado; não é taxa adicional.</p>}</div><div className="rounded-2xl bg-zinc-900/50 p-3"><p className="text-[9px] text-zinc-600">Outros</p><p className="mt-1 text-xs font-black text-zinc-200">{money(supply.other_costs || 0)}</p></div></section>
    {supply.receipt_document&&<details className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3"><summary className="min-h-10 cursor-pointer text-sm font-black text-zinc-200">Conciliação fiscal</summary><div className="space-y-1.5 border-t border-zinc-800 pt-2 text-xs text-zinc-400"><p>Reconhecido: {money(supply.receipt_document.recognized_cents/100)}</p><p>Declarado a pagar: {supply.receipt_document.declared_total_cents===null?'Não confirmado':money(supply.receipt_document.declared_total_cents/100)}</p><p>Produtos registrados: {money(supply.products_amount)}</p><p>Desconto geral declarado: {money(supply.receipt_document.document_discount_cents/100)} · acréscimo geral: {money(supply.receipt_document.document_surcharge_cents/100)}</p>{supply.receipt_document.review_reason&&<p className="break-words text-amber-200">Revisão: {supply.receipt_document.review_reason}</p>}</div></details>}
    {supply.freight_kind==='uber'&&structuredFreight(supply)&&<section className="mt-4 rounded-2xl border border-sky-500/20 bg-zinc-900/50 p-4"><h2 className="text-sm font-black text-sky-300">{supply.freight_kind==='motoboy'?'Rota 0 · Coleta':'Uber · Despesa operacional'}</h2><p className="mt-2 text-sm text-zinc-200">{supply.freight_motoboy_name||supply.supplier} · {money(supply.transport_amount)}</p><p className="mt-1 text-[11px] text-zinc-400">{supply.freight_posted_at?(supply.freight_kind==='motoboy'?'Taxa registrada no acerto. Não indica pagamento.':'Despesa vinculada. Custo contabilizado uma única vez.'):'Lançamento financeiro após confirmação do recebimento.'}</p>{supply.freight_posted_at&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(supply.freight_kind==='motoboy'?`/motoboys/acerto?id=${encodeURIComponent(supply.freight_motoboy_id||'')}&date=${encodeURIComponent(supply.freight_operational_date||dateKey(supply.occurred_at))}`:`/despesas/editar?id=${encodeURIComponent(supply.freight_posting_id||'')}`,true))} className="mt-3 min-h-11 w-full rounded-xl bg-zinc-800 text-xs font-black text-sky-300">{supply.freight_kind==='motoboy'?'Abrir acerto vinculado':'Abrir despesa vinculada'}</button>}</section>}
    {supply.freight_kind==='motoboy'&&<section className="rounded-2xl border border-zinc-800 p-3"><h2 className="text-sm font-black text-zinc-200">Destino da coleta</h2><p className="my-2 text-xs text-zinc-400">{supplier?.address||'Endereço não informado'} · localização atual do cadastro</p>{supplier&&<NavigationLinkAssistance address={supplier.address||''} mapsLink={supplier.maps_link}/>} {supplier?.observation&&<p className="mt-2 whitespace-pre-wrap break-words text-xs text-zinc-400">Referências do fornecedor: {supplier.observation}</p>} {supplier&&!supplier.address&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/estoque/fornecedores?id='+encodeURIComponent(supplier.id),true))} className="mt-2 min-h-11 w-full rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200">Completar endereço</button>}</section>}
    {collection&&<details className="rounded-2xl border border-zinc-800 p-3"><summary className="min-h-10 cursor-pointer text-sm font-black">Histórico da coleta</summary><div className="space-y-2 text-xs text-zinc-400"><p>Compra vinculada · mesmo registro de abastecimento</p><p>Criada em {new Date(supply.created_at).toLocaleString('pt-BR')}</p>{supply.received_at&&<p>Recebida em {new Date(supply.received_at).toLocaleString('pt-BR')}</p>}{supply.freight_posted_at&&<p>Taxa registrada em {new Date(supply.freight_posted_at).toLocaleString('pt-BR')}</p>}{supply.stock_integrated_at&&<p>Integração em {new Date(supply.stock_integrated_at).toLocaleString('pt-BR')}</p>}{supply.stock_reversed_at&&<p>Estorno em {new Date(supply.stock_reversed_at).toLocaleString('pt-BR')}</p>}{supply.collection_corrections?.map((entry,i)=><div key={entry.at+':'+i} className="rounded-xl border border-zinc-800 p-2"><p>{new Date(entry.at).toLocaleString('pt-BR')} · {money(entry.previous_fee)} → {money(entry.next_fee)}</p><p className="break-words">{entry.reason}</p></div>)}</div></details>}
    {supply.observation && <section className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-4"><p className="text-[10px] font-black uppercase text-zinc-600">Observação</p><p className="mt-2 text-sm text-zinc-300">{supply.observation}</p></section>}
    {supply.status!=='em_compra'&&<button onClick={()=>downloadShoppingListPdf(supply)} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 text-sm font-bold text-zinc-300"><Download size={17}/>Baixar lista em PDF</button>}
    {!supply.stock_integrated_at&&<div className="mt-6 grid grid-cols-2 gap-2"><button onClick={() => router.push(withCurrentOperationalReturnTo(`/abastecimentos/editar?id=${encodeURIComponent(supply.id)}`,true))} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-zinc-800 text-sm font-bold text-zinc-200"><Edit3 size={16}/ >{collection?'Editar compra / itens':'Editar'}</button><button onClick={()=>setConfirmAction('delete')} disabled={busy||Boolean(supply.freight_posted_at)} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-red-500/20 text-sm font-bold text-red-400"><Trash2 size={16}/>Excluir</button></div>}
    {supply.stock_reversed_at?<div className="mt-6 rounded-2xl border border-amber-500/25 bg-amber-500/[.06] p-4 text-sm font-bold text-amber-400">Integração estornada. O histórico foi preservado.</div>:supply.stock_integrated_at?<><div className="mt-6 rounded-2xl border border-emerald-500/25 bg-emerald-500/[.06] p-4 text-sm font-bold text-emerald-400">Compra integrada ao estoque com proteção transacional.</div><details className="mt-3 rounded-xl border border-zinc-800/80 bg-zinc-950/45 p-2"><summary className="flex min-h-11 cursor-pointer items-center px-3 text-xs font-bold text-zinc-400">Ações avançadas do estoque</summary><div className="border-t border-zinc-800/70 pt-2"><button type="button" onClick={()=>{if(!stockActionLock.current && !busy) setConfirmAction('reverse');}} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/25 text-sm font-bold text-amber-400 disabled:opacity-40"><Undo2 size={17}/>Estornar integração</button></div></details></>:collection&&collection.received&&!collection.hasItems?<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300">{collection.feeOnly?'Coleta sem produtos registrados. Nenhum lançamento de estoque necessário.':'Revise os itens da compra antes de integrar ao estoque.'}</p>:(supply.status==='recebido'||supply.status==='conferido')?<button type="button" onClick={()=>{setIntegrationAck('');setIntegrationReview(true);}} disabled={busy} aria-busy={busy} className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950 disabled:cursor-wait disabled:opacity-65"><CheckCircle2 size={18}/>{busy ? 'Conferindo estoque…' : 'Conferir e lançar no estoque'}</button>:supply.status==='solicitado'?<button onClick={advance} disabled={busy} className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950"><CheckCircle2 size={18}/>Iniciar compra</button>:null}
  {collectionReview&&collection&&<FilterSheet title="Conferir recebimento da coleta" closeLabel="Voltar à coleta" onClose={()=>{if(!stockActionLock.current)setCollectionReview(false);}}>
    <p className="text-xs text-zinc-300">{collection.supplier} · {collection.motoboyName}. Compare o que chegou com os itens registrados.</p>
    {supply.items.map(item=><div key={item.id} className="flex items-start justify-between gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-200"><span className="min-w-0 break-words font-bold">{item.name}</span><span className="shrink-0">{item.quantity.toLocaleString('pt-BR')} {item.unit}</span></div>)}
    {!supply.items.length&&<p className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">Nenhum item cadastrado. O recebimento sem produtos não realiza entrada no estoque.</p>}
    <button type="button" disabled={busy} onClick={editItems} className="min-h-11 w-full rounded-xl border border-sky-500/25 text-xs font-bold text-sky-300">Corrigir itens, quantidades ou valores</button>
    <p className="rounded-xl bg-zinc-900 p-3 text-xs text-zinc-300">{compensation?.quota?'Confirma a coleta física para a franquia do motoboy, uma única vez.':'Confirma o recebimento e registra a coleta para o acerto, uma única vez.'} Não confirma pagamento nem movimenta estoque.</p>
    {!physicalReady&&<p role="alert" className="text-xs text-amber-200">Confira os itens, quantidades e valores antes de receber.</p>}
    <label className="flex items-start gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={collectionAck===collectionSignature} disabled={busy||!physicalReady} onChange={e=>setCollectionAck(e.target.checked?collectionSignature:'')} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi o recebimento físico desta coleta e os dados acima.</label>
    <button type="button" disabled={busy||!physicalReady||collectionAck!==collectionSignature} onClick={()=>void receiveCollection()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Aguardando confirmação…':'Confirmar recebimento da coleta'}</button>
  </FilterSheet>}
  {integrationReview&&<FilterSheet title="Fechamento da compra" closeLabel="Voltar à compra" onClose={()=>{if(!stockActionLock.current)setIntegrationReview(false);}}>
  <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3"><p className="text-xs text-zinc-400">Total registrado da aquisição</p><p className="mt-1 text-2xl font-black text-emerald-300">{money(supplyTotal(supply))}</p><div className="mt-3 space-y-2 border-t border-zinc-800 pt-3 text-xs text-zinc-300">{[['Produtos',supply.products_amount],['Transporte',supply.transport_amount||0],['Outros custos',supply.other_costs||0]].map(([label,value])=><div key={String(label)} className="flex justify-between"><span>{label}</span><strong>{money(Number(value))}</strong></div>)}</div></section>
  <section className="space-y-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><h3 className="font-black text-zinc-100">Conferência física</h3><p>{supply.items.length} item(ns) · {review.linked} vínculo(s) compatível(is)</p>{review.issues.map((row,i)=><p key={row.id+':'+i} className="text-amber-200">{row.name}: {row.issue}</p>)}{!review.issues.length&&<p className="text-emerald-300">Sem divergência de vínculo ou quantidade registrada.</p>}{review.unknownPrices>0&&<p className="text-amber-200">{review.unknownPrices} item(ns) sem preço registrado. Custo não confirmado.</p>}{review.freightPending&&<p className="text-amber-200">Frete aguarda confirmação.</p>}{supply.status==='conferido'&&<p className="text-amber-200">Registro legado conferido sem integração. Altere para Recebido antes de lançar.</p>}</section>
  <section className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><h3 className="font-black text-zinc-100">Registro financeiro</h3><p className="mt-1">Integração não efetua pagamento nem duplica a despesa vinculada.</p>{review.financialMismatch&&<p className="mt-2 text-amber-200">Há diferença entre valores registrados. Confira a compra; nenhum custo será corrigido automaticamente.</p>}{review.receiptMismatch&&<p role="alert" className="mt-2 text-red-300">Conciliação fiscal precisa ser revisada antes da integração.</p>}</section>
  <label className="flex items-start gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={integrationAck===reviewSignature} disabled={busy||!review.ready} onChange={e=>setIntegrationAck(e.target.checked?reviewSignature:'')} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi o recebimento físico e os vínculos de todos os itens desta revisão.</label>
  <button type="button" disabled={busy||!review.ready||integrationAck!==reviewSignature} onClick={()=>void checkIn()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy?'Aguardando confirmação…':'Confirmar e integrar estoque'}</button>
  </FilterSheet>}
  {confirmAction&&<div onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setConfirmAction(null)}} className="fixed inset-0 z-[130] flex items-end bg-black/80 p-3 backdrop-blur-sm"><div className="mx-auto w-full max-w-md rounded-[28px] border border-zinc-800 bg-zinc-950 p-5"><p className={`text-[10px] font-black uppercase tracking-[.18em] ${confirmAction==='delete'?'text-red-400':'text-amber-400'}`}>{confirmAction==='delete'?'Excluir compra':'Estornar estoque'}</p><h2 className="mt-2 font-heading text-lg font-black text-zinc-100">{confirmAction==='delete'?'Excluir esta compra permanentemente?':'Estornar todas as entradas desta compra?'}</h2><p className="mt-2 text-xs leading-relaxed text-zinc-500">{confirmAction==='delete'?'A compra e a coleta ainda não lançada serão removidas, incluindo o vínculo do frete. Compras integradas e acertos fechados continuam protegidos.':'O estoque será revertido de forma auditável e o histórico da operação será preservado.'}</p><div className="mt-5 grid grid-cols-2 gap-2"><button disabled={busy} onClick={()=>setConfirmAction(null)} className="h-12 rounded-xl bg-zinc-900 font-bold text-zinc-400 disabled:opacity-40">Cancelar</button><button disabled={busy} onClick={confirmAction==='delete'?deleteRecord:reverseIntegration} className={`h-12 rounded-xl font-black text-zinc-950 disabled:opacity-40 ${confirmAction==='delete'?'bg-red-500':'bg-amber-500'}`}>{busy?'Processando...':confirmAction==='delete'?'Excluir':'Estornar'}</button></div></div></div>}</div>;
}
export default function StockSupplyDetailsPage() { return <Suspense fallback={<p className="py-20 text-center text-zinc-500">Carregando...</p>}><Content/></Suspense>; }
