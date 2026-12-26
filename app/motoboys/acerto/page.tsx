'use client';
import { isPaymentMethodSuggested } from '@/lib/payment-evidence';
import { writeClipboardText } from '@/lib/native/clipboard';
import { advanceAboveHabit } from '@/lib/operation/ligeiro-signals';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { CASH_TERMS, CHANGE_COVERAGE_PENDING, CHANGE_RULE_NOTE, changeExcessNote, changeFundConference, countLabel, fundScenario, stopLabel } from '@/lib/document-language';
import { Suspense,useEffect,useMemo,useRef,useState } from 'react';
import { useRouter,useSearchParams } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { ArrowDownLeft,ArrowUpRight,Banknote,CalendarDays,ChevronLeft,ChevronRight,CheckCircle2,Copy,Image as ImageIcon,Package,Plus,ReceiptText,Route as RouteIcon,Send,Trash2,Wallet,X,ShieldCheck,Clock3,ChevronDown,FileText,MessageCircle } from 'lucide-react';
import { OneShareOption, OneShareSheet } from '@/components/ui/premium/OneShare';
import { toast } from '@/lib/operational-toast';
import { settlementDivergenceCauses } from '@/lib/operation/settlement-divergence';
import { PageHeader } from '@/components/layout/PageHeader';
import { PremiumEmptyState } from '@/components/ui/premium/PremiumEmptyState';
import { useAppStore } from '@/store/useAppStore';
import { changeFundExcess,getMotoboyDayData,operationalDateKey,getMotoboyRoutes } from '@/lib/motoboy-analytics';
import { previewRedeliveryCompensation } from '@/lib/motoboy-redelivery-policy';
import { settlementRouteOrder, settlementOperationalStopsByRoute, settlementCollectionRows } from '@/lib/motoboy-route-order';
import { moneyValueToDraft,normalizeMoneyDraft,parseMoneyDraft } from '@/lib/route-cash-flow';
import type { MotoboySettlementAdjustment, OperationalExpense } from '@/types';
import { pendingAdjustmentsForSettlement, settlementAdjustmentSnapshot, settlementSourceId, settlementReceiptDate } from '@/lib/motoboy-settlement-authority';
import { redeliveryAdjustmentDocumentId } from '@/lib/motoboy-redelivery-authorization';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { paintDflBrand, paintFittedText, roundedCanvasPath } from '@/lib/share-card-brand';
import { activeRouteDeliveries } from '@/lib/route-closure-eligibility';
import { deliveryCustomerCharge } from '@/lib/delivery-finance';
import { settlementVisualLines, settlementAdjustmentText } from '@/lib/motoboy-settlement-visual';
import { settlementImagePolicy } from '@/lib/motoboy-settlement-export';
import { formatOperationalDriverMessage } from '@/lib/operation/driver-message-policy';
import { recordedSettlementRows, recordedSettlementText } from '@/lib/operation/recorded-settlement';
import { receiptCounts, receiptRouteHeading, receiptImagePages, receiptDetailHeight, RECEIPT_DETAIL_SCALE, validatedReceiptPng, receiptPngByteLength,receiptPaymentLabel,receiptNeedsWrap,receiptWrapTwo,receiptRowHeight} from '@/lib/settlement-receipt-presentation';

const fromKey=(key:string)=>new Date(`${key}T12:00:00-03:00`);
const shift=(key:string,days:number)=>{const date=fromKey(key);date.setDate(date.getDate()+days);return operationalDateKey(date);};
const money=(value:number)=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});

function Content(){
  const router=useRouter();
  const params=useSearchParams();
  const id=params.get('id');
  const motoboy=useAppStore(state=>state.motoboys.find(item=>item.id===id));
  const routes=useAppStore(state=>state.routes);
  const deliveries=useAppStore(state=>state.deliveries);
  const closeMotoboySettlement=useAppStore(state=>state.closeMotoboySettlement);
  const addMotoboyAdjustment=useAppStore(state=>state.addMotoboyAdjustment);
  const cancelMotoboyAdjustment=useAppStore(state=>state.cancelMotoboyAdjustment);
  const motoboyAdjustments=useAppStore(state=>state.motoboyAdjustments);
  const user=useAppStore(state=>state.user);
  const operationalExpenses=useAppStore(state=>state.operationalExpenses);
  const stockSupplies=useAppStore(state=>state.stockSupplies);
  const settings=useAppStore(state=>state.storeSettings);

  const selectedDate=useAppStore(state=>state.selectedDate);
  const paramDate=params.get('date');
  const [date,setDate]=useState(()=>paramDate&&/^\d{4}-\d{2}-\d{2}$/.test(paramDate)?paramDate:operationalDateKey(selectedDate));
  const [month,setMonth]=useState(()=>fromKey(date));
  const [calendar,setCalendar]=useState(false);
  const migratedDrafts=useRef(new Set<string>());
  const draftKey=id?`dfl:settlement-draft:v86:${id}:${date}`:'';
  const sharedAdjustments=useMemo(()=>motoboy?pendingAdjustmentsForSettlement(motoboyAdjustments,motoboy.id,date):[],[date,motoboy,motoboyAdjustments]);
  const adjustments=useMemo(()=>settlementAdjustmentSnapshot(sharedAdjustments),[sharedAdjustments]);
  useEffect(()=>{
    if(!draftKey||!motoboy||migratedDrafts.current.has(draftKey))return;
    migratedDrafts.current.add(draftKey);
    const migrate=async()=>{
      const raw=window.localStorage.getItem(draftKey);if(!raw)return;
      const parsed:unknown=JSON.parse(raw);if(!Array.isArray(parsed))return;
      const valid=parsed.filter((item):item is MotoboySettlementAdjustment=>Boolean(item&&typeof item==='object'&&typeof item.id==='string'&&typeof item.description==='string'&&typeof item.amount==='number'&&Number.isFinite(item.amount)&&item.amount>0));
      for(const item of valid){
        if(motoboyAdjustments.some(current=>current.id===item.id))continue;
        const now=new Date().toISOString();
        await addMotoboyAdjustment({...item,motoboy_id:motoboy.id,motoboy_name:motoboy.name,operational_date:date,status:'pending',author_uid:user?.uid,author_name:user?.displayName||user?.email||undefined,created_at:now,updated_at:now});
      }
      window.localStorage.removeItem(draftKey);
      if(valid.length)toast.success('Rascunho antigo sincronizado.',{description:`${valid.length} ${valid.length===1?'ajuste':'ajustes'} agora ${valid.length===1?'está disponível':'estão disponíveis'} em todos os aparelhos.`});
    };
    void migrate().catch(()=>{migratedDrafts.current.delete(draftKey);toast.error('Rascunho local preservado.',{description:'A sincronização será tentada novamente depois.'});});
  },[addMotoboyAdjustment,date,draftKey,motoboy,motoboyAdjustments,user]);

  const [adjustmentDirection,setAdjustmentDirection]=useState<'deduction'|'addition'>('deduction');
  const [isAdvance,setIsAdvance]=useState(false);
  const [advanceConfirmed,setAdvanceConfirmed]=useState(false);
  const adjustmentAttempt=useRef<{signature:string;id:string}|null>(null);
  const [balanceDisposition,setBalanceDisposition]=useState<'settled'|'carry_forward'|null>(null);
  const [confirmedSnapshot,setConfirmedSnapshot]=useState('');
  const [adjustmentDescription,setAdjustmentDescription]=useState('');
  const [adjustmentValue,setAdjustmentValue]=useState('');
  const [showAdjustmentForm,setShowAdjustmentForm]=useState(false);
  const [pendingRemoval,setPendingRemoval]=useState<MotoboySettlementAdjustment | null>(null);
  const [removalBusy,setRemovalBusy]=useState(false);
  const [showCurrentRecalculation,setShowCurrentRecalculation]=useState(false);
  const [settlementStrategy,setSettlementStrategy]=useState<'separate'|'offset'|'manual'>('separate');
  const [cashMode,setCashMode]=useState<'all'|'none'|'partial'>('all');
  const [cashHandedDraft,setCashHandedDraft]=useState('');
  const [saving,setSaving]=useState(false);
  const settlementInFlight=useRef(false);
  const copyInFlight=useRef(false);
  const [copyBusy,setCopyBusy]=useState(false);
  const [imageBusy,setImageBusy]=useState(false);
  const [shareOpen,setShareOpen]=useState(false);
  const [strategyOpen,setStrategyOpen]=useState(false);
  useEffect(()=>{if(!shareOpen)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!imageBusy)setShareOpen(false);};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[shareOpen,imageBusy]);
  const imageInFlight=useRef(false);
  const [simulatePending,setSimulatePending]=useState(false);
  const adjustmentSubmitting=useRef(false);
  const [adjustmentBusy,setAdjustmentBusy]=useState(false);

  const manualCashInput=cashMode==='all'?true:cashMode==='none'?false:parseMoneyDraft(cashHandedDraft);

  const sourceId=motoboy?settlementSourceId(motoboy.id,date):'';
  const existing=operationalExpenses.find(item=>item.source_id===sourceId);
  const fixedShiftOpen=motoboy?.type==='fixo'&&settings.isOpen===true&&settings.settlementShift?.date===date&&settings.settlementShift?.closedAt===null;
  const linkedRoutes=useMemo(()=>routes.filter(r=>Boolean(id)&&r.motoboy_id===id),[routes,id]);
  const pendingCollections=useMemo(()=>stockSupplies.filter(s=>s.freight_kind==='motoboy'&&s.freight_motoboy_id===id&&!s.freight_posted_at&&operationalDateKey(s.occurred_at)===date),[stockSupplies,id,date]);
  const priorSettlement=useMemo(()=>motoboy?operationalExpenses
    .filter(item=>item.motoboy_id===motoboy.id&&item.source_kind==='motoboy_settlement'&&Boolean(settlementReceiptDate(item))&&settlementReceiptDate(item)<date)
    .sort((a,b)=>settlementReceiptDate(b).localeCompare(settlementReceiptDate(a))||b.created_at.localeCompare(a.created_at))[0]:undefined,[date,motoboy,operationalExpenses]);
  // Somente o último acerto pode carregar saldo, e apenas quando ele foi
  // explicitamente deixado aberto. Registros antigos sem a flag são quitados.
  const priorCarry=useMemo(()=>priorSettlement?.settlement_carry_forward===true?({
    storeCredit:Math.max(0,Number(priorSettlement.settlement_store_credit)||0),
    motoboyCredit:Math.max(0,Number(priorSettlement.settlement_motoboy_credit)||0),
  }):({storeCredit:0,motoboyCredit:0}),[priorSettlement]);
  const baseData=useMemo(()=>motoboy?getMotoboyDayData(motoboy,date,linkedRoutes,deliveries,existing?.settlement_adjustments||adjustments,true,priorCarry):null,[adjustments,date,deliveries,existing,motoboy,priorCarry,linkedRoutes]);
  const offsetReturn=baseData?Math.max(0,baseData.cashInHand-Math.min(baseData.cashCollected,Math.max(0,baseData.liquidFee+baseData.priorMotoboyCredit-baseData.priorStoreCredit-baseData.excessDeductions))):0;
  const cashSettlementInput=settlementStrategy==='separate'?true:settlementStrategy==='offset'?offsetReturn:manualCashInput;
  const data=useMemo(()=>motoboy?getMotoboyDayData(motoboy,date,linkedRoutes,deliveries,existing?.settlement_adjustments||adjustments,cashSettlementInput,priorCarry):null,[adjustments,cashSettlementInput,date,deliveries,existing,motoboy,priorCarry,linkedRoutes]);
  // Nunca alimentar a confirmação de acerto com forecastData.
  const forecastData=useMemo(()=>simulatePending&&motoboy?getMotoboyDayData(motoboy,date,linkedRoutes,deliveries,existing?.settlement_adjustments||adjustments,true,priorCarry,true):null,[adjustments,date,deliveries,existing,motoboy,priorCarry,routes,simulatePending]);
  // Usar exatamente o mesmo snapshot dos totais no texto e na imagem, mesmo após fechar o dia.
  const displayAdjustments=existing?.settlement_adjustments||adjustments;
  // L11: só registros do dia deste motoboy entram como hipótese.
  const divergence=useMemo(()=>motoboy&&data?settlementDivergenceCauses({divergenceCents:Math.round(data.retainedCash*100),routeIds:new Set(data.routes.map(route=>route.id)),deliveries,adjustments:displayAdjustments}):[],[motoboy,data,deliveries,displayAdjustments]);
  const collectionRows=settlementCollectionRows(displayAdjustments);
  const includedCollectionIds=new Set(data?.includedCollectionIds??[]);
  const payableAdjustments=displayAdjustments.filter(item=>!includedCollectionIds.has(item.id));
  const collectionLabel=(item:MotoboySettlementAdjustment)=>includedCollectionIds.has(item.id)?'1 serviço na diária':'R$ '+money(item.amount);
  // R192: visitas confirmadas são eventos físicos, não novos pedidos ou vendas.
  // A competência da prévia é a DATA da visita e a identidade vem do motoboy da rota.
  // Eventos do mesmo ID são contados uma vez, independentemente do número de pedidos da parada.
  const redeliveryCompensationPreview = useMemo(()=>{
    if(!motoboy)return {visits:[] as {id:string;returnId:string;attemptId:string;deliveryId:string;order:string;at:string}[],rate:0,amount:0,automaticSettlement:false as const};
    const linkedRouteIds=new Set(linkedRoutes.map(route=>route.id));
    const seen=new Set<string>();
    const visits:{id:string;returnId:string;attemptId:string;deliveryId:string;order:string;at:string}[]=[];
    for(const item of deliveries){
      if(!linkedRouteIds.has(item.route_id))continue;
      for(const visit of item.redelivery_visits||[]){
        if(!visit.id||!visit.attempt_id||!Number.isFinite(Date.parse(visit.occurred_at)))continue;
        if(operationalDateKey(visit.occurred_at)!==date)continue;
        const key=`${item.id}:${visit.attempt_id}`;
        if(seen.has(key))continue;
        seen.add(key);
        visits.push({id:key,returnId:visit.id,attemptId:visit.attempt_id,deliveryId:item.id,order:item.order_id||item.id,at:visit.occurred_at});
      }
    }
    visits.sort((a,b)=>a.at.localeCompare(b.at));
    const quoted=previewRedeliveryCompensation(motoboy.payment_rule,visits.length);
    return {...quoted,visits};
  },[motoboy,linkedRoutes,deliveries,date]);
  const days=useMemo(()=>{const first=new Date(month.getFullYear(),month.getMonth(),1);const start=new Date(first.getFullYear(),first.getMonth(),1-first.getDay());return Array.from({length:42},(_,index)=>{const day=new Date(start);day.setDate(start.getDate()+index);return day;});},[month]);

  useEffect(()=>{setBalanceDisposition(null);setConfirmedSnapshot('');setIsAdvance(false);setAdvanceConfirmed(false);setAdjustmentDescription('');setAdjustmentValue('');adjustmentAttempt.current=null;},[id,date,user?.uid]);
  if(!motoboy||!data)return <div className="dfl-page mx-auto max-w-3xl space-y-3"><PageHeader title="Acerto indisponível" to="/motoboys"/><PremiumEmptyState compact title="Não encontrei este motoboy" description="Abra o acerto pela ficha na lista de motoboys." action={<button type="button" onClick={()=>router.replace('/motoboys')} className="min-h-11 rounded-xl border border-zinc-700 px-4 text-xs font-bold text-zinc-200">Ver motoboys</button>}/></div>;
  const previewData=forecastData||data;

  const adjustmentKindLabel=(value:MotoboySettlementAdjustment|MotoboySettlementAdjustment['kind'])=>{
    const item=typeof value==='string'?undefined:value;
    const kind=typeof value==='string'?value:value.kind;
    if(item?.category_label)return item.category_label;
    return kind==='advance'?'Adiantamento':kind==='fuel'?'Combustível':kind==='consumption'||kind==='meal'?'Consumo / lanche':kind==='tip'?'Gorjeta':kind==='extra_fee'?'Taxa extra':kind==='gratification'?'Gratificação':kind==='extra_service'?'Serviço extra':kind==='bread_pickup'?'Busca de pães':kind==='addition'?'Outro acréscimo':'Outro ajuste';
  };

  // Informativo: o fundo de troco das rotas do dia não participa do cálculo do acerto.
  const {bagFund,excess:changeAboveFund}=changeFundExcess(data);
  // L11 — só lista os pedidos quando a soma deles é exatamente o troco do acerto; senão, nenhuma causa é sugerida.
  const changeRows=changeAboveFund>0?routeCashFlow(data.deliveries,0,'initial_fund_only').cashOrders.filter(item=>item.requestedChange>0).map(item=>({id:item.delivery.id,name:item.delivery.customer_name?.trim()||'Pedido sem nome',change:item.requestedChange})):[];
  const changeOrders=Math.round(changeRows.reduce((sum,row)=>sum+row.change,0)*100)===Math.round(data.cashChange*100)?changeRows:[];
  const changeRule=data.cashChange>0?CHANGE_RULE_NOTE:'';
  const fundConference=bagFund>0?changeFundConference(bagFund,data.cashChange,money,data.cashHandedOverAmount):'';
  const cashScenario=fundScenario(data.cashHandedOverAmount,bagFund,data.cashChange);
  const fundLine=bagFund>0?`${CASH_TERMS.fund}: R$ ${money(bagFund)}. ${fundConference}`:'';
  // Troco maior que o fundo: o acerto não guarda como a diferença foi paga; fica sinalizada, sem presumir.
  const cashNotes=[changeRule,fundLine,changeAboveFund>0?CHANGE_COVERAGE_PENDING:''].filter(Boolean);
  // Physical cash return does not prove payment of the remaining remuneration.
  const cashHandedOver=data.retainedCash<=0;
  const carryForward=data.balance>0&&balanceDisposition==='carry_forward';
  const disposition=data.balance===0?'zero':balanceDisposition;
  const settlementSnapshot=JSON.stringify([user?.uid,motoboy.id,date,settlementStrategy,cashMode,data.cashInHand,data.cashHandedOverAmount,data.retainedCash,data.fee.amount,data.liquidFee,data.excessDeductions,data.priorStoreCredit,data.priorMotoboyCredit,data.balance,data.settlementDirection,disposition,priorSettlement?.id,priorSettlement?.updated_at,data.routes.map(r=>[r.id,r.updated_at]),data.deliveries.map(d=>[d.id,d.updated_at]),sharedAdjustments.map(a=>[a.id,a.updated_at,a.amount,a.direction])]);
  const physicalConfirmed=confirmedSnapshot===settlementSnapshot;
  const canConfirmDisposition=Boolean(disposition)&&physicalConfirmed;

  const settlementEquation=(data.priorStoreCredit||data.priorMotoboyCredit||data.excessDeductions)
    ? `Retido R$ ${money(data.retainedCash)} + abatimentos excedentes R$ ${money(data.excessDeductions)} + saldo anterior da loja R$ ${money(data.priorStoreCredit)} − líquido R$ ${money(data.liquidFee)} − saldo anterior do motoboy R$ ${money(data.priorMotoboyCredit)} = ${data.settlementDirection==='store_credit'?'a devolver à loja':data.settlementDirection==='motoboy_credit'?'a pagar ao motoboy':'diferença zero'} R$ ${money(data.balance)}.`
    : data.settlementDirection==='motoboy_credit'
      ? `Diária líquida R$ ${money(data.liquidFee)} − dinheiro retido R$ ${money(data.retainedCash)} = loja paga R$ ${money(data.balance)}.`
      : data.settlementDirection==='store_credit'
        ? `Dinheiro retido R$ ${money(data.retainedCash)} − diária líquida R$ ${money(data.liquidFee)} = motoboy devolve R$ ${money(data.balance)}.`
        : data.liquidFee>0||data.retainedCash>0 ? 'O dinheiro retido e a diária líquida se compensam.' : 'Não há diferença a acertar nesta prévia.';

  const settlementTitle=data.settlementDirection==='store_credit'
    ? 'Dinheiro da loja com o motoboy'
    : data.settlementDirection==='settled'
      ? 'PRÉVIA SEM DIFERENÇA'
      : 'A pagar ao motoboy';

  const settlementExplanation=data.settlementDirection==='settled'
    ? data.orderCount===0&&collectionRows.length===0
      ? 'Nenhum pedido concluído nesta data. Nada foi registrado nem quitado.'
      : 'Na prévia, a diária e o dinheiro retido se compensam. Nada foi registrado nem quitado.'
    : !disposition?'Escolha se a diferença já foi quitada ou deve seguir em aberto.':carryForward
      ? data.settlementDirection==='store_credit'
        ? `${motoboy.name} permanece com R$ ${money(data.balance)} da loja. O saldo irá para o próximo acerto.`
        : `A loja permanece devendo R$ ${money(data.balance)} a ${motoboy.name}. O saldo irá para o próximo acerto.`
      : `Quitação selecionada de R$ ${money(data.balance)}. Confirme somente se o valor já foi efetivamente pago ou recebido.`;

  const addAdjustment=async()=>{
    if(adjustmentSubmitting.current||existing)return;
    const amount=parseMoneyDraft(adjustmentValue);
    if(existing)return void toast.error('Acerto já fechado. Não é possível alterar os ajustes.');
    const description=adjustmentDescription.trim();
    if(description.length<2)return void toast.error('Informe o motivo do ajuste.');
    if(!Number.isFinite(amount)||amount<=0)return void toast.error('Informe um valor válido.');
    if(isAdvance&&(!advanceConfirmed||adjustmentDirection!=='deduction'))return void toast.error('Confirme somente adiantamento já pago ao motoboy.');
    // R193: trava de duplicidade para ajustes por retorno. O identificador de evento
    // deve ser informado na descrição, no formato [retorno:<id>] para evitar duplicação
    // inclusive entre dispositivos após a sincronização.
    const returnToken=description.match(/\[retorno:([a-zA-Z0-9_-]{3,100})\]/i)?.[1];
    if(adjustmentDirection==='addition' && /reentrega|retorno f[ií]sico/i.test(description) && !returnToken){
      return void toast.error('Informe o identificador do retorno no formato [retorno:ID] antes de lançar remuneração.');
    }
    if(returnToken){
      if(adjustmentDirection!=='addition')return void toast.error('Retorno físico deve ser um acréscimo.');
      const duplicate=motoboyAdjustments.some(item=>item.motoboy_id===motoboy.id && item.operational_date===date && item.status!=='cancelled' && item.description.includes(`[retorno:${returnToken}]`));
      if(duplicate)return void toast.error('Este retorno já possui remuneração lançada.');
    }

    // R194: somente retornos existentes na prévia podem receber acréscimo vinculado.
    // O servidor revalida a visita, o motoboy e a tarifa dentro da transação.
    const linkedReturn = returnToken ? redeliveryCompensationPreview.visits.find(item=>item.returnId===returnToken) : undefined;
    if(returnToken && !linkedReturn)return void toast.error('Retorno não encontrado nesta data e motoboy. Atualize a conferência.');
    if(linkedReturn && (redeliveryCompensationPreview.rate<=0 || Math.round(amount*100)!==Math.round(redeliveryCompensationPreview.rate*100))){
      return void toast.error('Confira o valor: ele deve corresponder à tarifa configurada para o retorno.');
    }
    const signature=JSON.stringify([user?.uid,motoboy.id,date,description,amount,adjustmentDirection,isAdvance,returnToken]);
    if(!linkedReturn&&adjustmentAttempt.current&&adjustmentAttempt.current.signature!==signature)return void toast.error('Há um ajuste sem confirmação. Reenvie os mesmos dados ou confira o registro antes de alterar.');
    const financialId = linkedReturn ? redeliveryAdjustmentDocumentId(linkedReturn.deliveryId,linkedReturn.attemptId) : adjustmentAttempt.current?.id||`adj-${crypto.randomUUID()}`;
    if(!linkedReturn)adjustmentAttempt.current={signature,id:financialId};
    const now=new Date().toISOString();
    adjustmentSubmitting.current=true;setAdjustmentBusy(true);
    try{
      await addMotoboyAdjustment({id:financialId,...(linkedReturn?{return_delivery_id:linkedReturn.deliveryId,return_visit_id:linkedReturn.returnId,return_attempt_id:linkedReturn.attemptId}:{}),kind:isAdvance?'advance':adjustmentDirection==='addition'?'addition':'custom',direction:adjustmentDirection,category_label:isAdvance?'Adiantamento':description,description,amount,motoboy_id:motoboy.id,motoboy_name:motoboy.name,operational_date:date,status:'pending',author_uid:user?.uid,author_name:user?.displayName||user?.email||undefined,created_at:now,updated_at:now});
      adjustmentAttempt.current=null;setIsAdvance(false);setAdvanceConfirmed(false);setAdjustmentDescription('');setAdjustmentValue('');toast.success('Ajuste sincronizado.',{description:'Ele entrará automaticamente neste acerto.'});
    }catch(error){
      // Recusa definitiva do servidor: nada foi gravado, então a tentativa é liberada para a correção.
      // Falha ambígua (sem rede, tempo esgotado, indisponível) mantém a tentativa: o reenvio reaproveita o mesmo id e nunca duplica.
      const code=typeof (error as {code?:unknown})?.code==='string'?String((error as {code:string}).code):'';
      const message=error instanceof Error?error.message:'';
      const ambiguous=/unavailable|deadline|timeout|network|offline|fetch|aborted/i.test(code+' '+(error instanceof Error?error.name:'')+' '+message)||/rede|conex|tempo|indispon/i.test(message);
      if(!linkedReturn&&!ambiguous&&adjustmentAttempt.current?.id===financialId)adjustmentAttempt.current=null;
      toast.error(message||'Não foi possível salvar o ajuste.');
    }
    finally{adjustmentSubmitting.current=false;setAdjustmentBusy(false);}
  };

  const summary=()=>{
    if(existing)return recordedSettlementText(existing,motoboy.name,date);
    const [year,monthValue,day]=date.split('-');
    // Sem saldo anterior, ajuste nem excedente, a diária é um número só: uma linha basta.
    const plainFee=!data.priorStoreCredit&&!data.priorMotoboyCredit&&!data.totalVales&&!data.totalAdditions&&!data.excessDeductions&&!data.includedCollectionIds.length&&data.fee.amount===data.liquidFee;
    const lines=[
      `🧾 *ACERTO · DFL ENTREGAS*`,
      `*Motoboy:* ${motoboy.name}`,
      `📅 ${day}/${monthValue}/${year} · ${existing?'ACERTO REGISTRADO':'AGUARDANDO CONFERÊNCIA'}`,
      '',
      `*${settlementTitle}: R$ ${money(data.balance)}*`,
      '',
      `📦 ${receiptCounts(data.orderCount,data.physicalDeliveryCount,data.completedRoutes)}`,
      '',
      `*Rotas e serviços*`,
      // R88: ordem visual natural; o caixa e a diaria permanecem intactos.
      ...collectionRows.map(item=>`• *Rota 0 · Coleta* — ${item.description.replace(/^Coleta Rota 0 ·\s*/i,'')} · ${collectionLabel(item)}`),
      ...settlementRouteOrder(data.routeBreakdown).map((item,index)=>`• *${item.label}* — ${receiptCounts(item.orderCount,item.physicalDeliveryCount)}${item.groupedOrderCount>0?` · ${item.groupedOrderCount} ${item.groupedOrderCount===1?'agrupado':'agrupados'}`:''}`),
      '',
      ...(data.attemptVisitCount>0?[`🔁 *Tentativas de entrega remuneradas na diária: ${data.attemptVisitCount}* · sem baixa de venda`]:[]),
      ...(redeliveryCompensationPreview.visits.length ? [
        `↩️ *RETORNOS À LOJA · SUGESTÃO AINDA NÃO LANÇADA*`,
        `${redeliveryCompensationPreview.visits.length} ${redeliveryCompensationPreview.visits.length===1?'retorno confirmado':'retornos confirmados'} · tarifa R$ ${money(redeliveryCompensationPreview.rate)}`,
        `Valor sugerido: *R$ ${money(redeliveryCompensationPreview.amount)}* · fora do acerto até ajuste explícito`,
      ] : []),
      ...redeliveryCompensationPreview.visits.slice(0,12).map((visit,index)=>`↳ ${index+1}. Pedido #${visit.order} · ${new Date(visit.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`),
      ...(redeliveryCompensationPreview.visits.length>12?[`↳ Mais ${redeliveryCompensationPreview.visits.length-12} ${(redeliveryCompensationPreview.visits.length-12)===1?'retorno':'retornos'} no histórico`]:[]),
      '',
      ...(plainFee?[`🟢 *Diária: R$ ${money(data.liquidFee)}* · ${data.fee.description}`]:[`*Composição da diária*`,
      data.fee.description,
      ...(data.includedCollectionIds.length?[`Serviços na regra: ${data.remunerableCount} (${data.physicalDeliveryCount} ${data.physicalDeliveryCount===1?'visita':'visitas'} + ${data.includedCollectionIds.length} ${data.includedCollectionIds.length===1?'coleta':'coletas'}); sem taxa duplicada.`]:[]),
      `Diária bruta: *R$ ${money(data.fee.amount)}*`]),
    ];
    if(data.priorStoreCredit>0||data.priorMotoboyCredit>0){
      const priorDate=priorSettlement?.occurred_at?new Date(priorSettlement.occurred_at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'acerto anterior';
      lines.push(
        '',
        `🔄 *SALDO ANTERIOR · ${priorDate}*`,
        data.priorStoreCredit>0
          ? `↳ R$ ${money(data.priorStoreCredit)} da loja estava com ${motoboy.name}`
          : `↳ A loja devia R$ ${money(data.priorMotoboyCredit)} a ${motoboy.name}`
      );
    }
    if(data.totalVales>0){
      lines.push('',`🔴 *ABATIMENTOS: - R$ ${money(data.totalVales)}*`);
      const deductions=displayAdjustments.filter(item=>item.direction!=='addition');
      if (!deductions.length) lines.push('↳ Motivo indisponível no registro anterior.');
      else deductions.forEach(item=>lines.push(`↳ ${settlementAdjustmentText(adjustmentKindLabel(item),item.description)} · - R$ ${money(item.amount)}`));
    }
    if(data.totalAdditions>0){
      lines.push('',`🟢 *ACRÉSCIMOS: + R$ ${money(data.totalAdditions)}*`);
      const additions=payableAdjustments.filter(item=>item.direction==='addition');
      if (!additions.length) lines.push('↳ Motivo indisponível no registro anterior.');
      else additions.forEach(item=>lines.push(`↳ ${settlementAdjustmentText(adjustmentKindLabel(item),item.description)} · + R$ ${money(item.amount)}`));
    }
    lines.push(
      ...(plainFee?[]:['',`🟢 *Diária líquida: R$ ${money(data.liquidFee)}*`]),
      ...(data.excessDeductions>0?[`Abatimentos excedentes: R$ ${money(data.excessDeductions)}`]:[]),
      '',
      `*Conferência de dinheiro*`,
      `${CASH_TERMS.received}: *R$ ${money(data.cashInHand)}*`,
      ...(data.cashChange>0?[`${CASH_TERMS.change}: R$ ${money(data.cashChange)}`]:[]),
      `${CASH_TERMS.orders}: R$ ${money(data.cashCollected)}`,
      `${CASH_TERMS.toReturn}: *R$ ${money(data.cashHandedOverAmount)}*`,
      ...cashNotes,
      `*Forma de acerto:* ${settlementStrategy==='separate'?'caixa separado':settlementStrategy==='offset'?'compensado na diária':'ajuste manual'}`,
      ...(data.retainedCash>0?[`↳ ${CASH_TERMS.kept}: *R$ ${money(data.retainedCash)}*`]:[]),
      // A conta só aparece quando há o que somar; senão ela repete a diária e o valor do topo.
      ...(data.retainedCash>0||!plainFee?['','──────────────────',`🏪 *CONFERÊNCIA FINAL*`,settlementEquation]:[]),
      // Mensagem enviada ao motoboy: sem instrução de tela para o operador.
      ...(data.settlementDirection==='settled'||carryForward?[settlementExplanation]:[])
    );
    return formatOperationalDriverMessage(lines);
  };

  const confirm=async()=>{
    if(settlementInFlight.current)return;
    if(simulatePending)return void toast.info('Desative a simulação antes de confirmar o acerto.');
    if(existing)return void toast.info('Este dia já possui acerto registrado.');
    if(fixedShiftOpen)return void toast.info('O expediente do motoboy fixo ainda está aberto. Registre pagamentos antecipados como adiantamentos e conclua o acerto após o fechamento.');
    if(!canConfirmDisposition)return void toast.error('Confirme os valores físicos e a destinação da diferença antes de registrar.');
    if(pendingCollections.length)return void toast.error('Confirme ou cancele as coletas pendentes antes do acerto.');
    const freightOnly=sharedAdjustments.some(item=>Boolean(item.stock_supply_id))&&(data.fee.amount>0||data.liquidFee>0);
    if(data.fee.amount<=0&&!freightOnly)return void toast.error('Não há valor de acerto para registrar.');
    if(!data.routes.length&&!freightOnly)return void toast.error('Não existem rotas deste motoboy nesta data.');

    const openRoutes=data.routes.filter(route=>route.status!=='fechada');
    const routeIds=new Set(data.routes.map(route=>route.id));
    const pending=activeRouteDeliveries(deliveries).filter(delivery=>routeIds.has(delivery.route_id)&&!delivery.completed);
    if(openRoutes.length||pending.length)return void toast.error('Finalize a operação antes de confirmar o acerto.',{description:`${openRoutes.length} ${openRoutes.length===1?'rota aberta':'rotas abertas'} · ${pending.length} ${pending.length===1?'entrega pendente':'entregas pendentes'}.`});

    const now=new Date().toISOString();
    settlementInFlight.current=true;
    setSaving(true);
    try{
      await closeMotoboySettlement({
        id:`expense-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
        occurred_at:`${date}T12:00:00-03:00`,
        type:'motoboy',
        description:`Acerto de motoboy · ${motoboy.name}`,
        // Custo operacional não diminui porque o motoboy está com dinheiro
        // recebido de clientes. A compensação pertence ao acerto de caixa.
        amount:data.fee.amount,
        motoboy_id:motoboy.id,
        motoboy_name:motoboy.name,
        source_kind:'motoboy_settlement',
        source_id:sourceId,
        operational_date:date,
        schema_version:4,
        settlement_excess_deductions:data.excessDeductions,
        settlement_prior_store_credit:data.priorStoreCredit,
        settlement_prior_motoboy_credit:data.priorMotoboyCredit,
        settlement_balance_disposition:disposition!,
        settlement_cash_conference_confirmed:true,
        closed_by_uid:user?.uid,
        closed_by_name:user?.displayName||user?.email||undefined,
        settlement_gross_amount:data.fee.amount,
        settlement_net_payable:data.liquidFee,
        settlement_cash_balance:data.balance,
        settlement_adjustments:adjustments,
        settlement_delivery_count:data.physicalDeliveryCount,
        settlement_included_collection_ids:data.includedCollectionIds,
        settlement_remunerable_count:data.remunerableCount,
        settlement_driver_rule:{type:motoboy.type,payment_rule:motoboy.payment_rule},
        settlement_route_count:data.completedRoutes,
        settlement_cash_collected:data.cashCollected,
        settlement_cash_tendered:data.cashTendered,
        settlement_cash_in_hand:data.cashInHand,
        settlement_cash_change:data.cashChange,
        settlement_cash_handed_over_amount:data.cashHandedOverAmount,
        settlement_cash_retained:data.retainedCash,
        settlement_store_credit:data.storeCredit,
        settlement_motoboy_credit:data.motoboyCredit,
        settlement_carry_forward:carryForward,
        settlement_direction:data.settlementDirection,
        settlement_cash_handed_over:cashHandedOver,
        settlement_strategy:settlementStrategy,
        observation:`${data.physicalDeliveryCount} ${data.physicalDeliveryCount===1?'visita física':'visitas físicas'} · ${data.includedCollectionIds.length} ${data.includedCollectionIds.length===1?'coleta':'coletas'} na diária · ${data.remunerableCount} serviços na regra · ${data.orderCount} ${data.orderCount===1?'pedido':'pedidos'} · ${data.completedRoutes} ${data.completedRoutes===1?'rota':'rotas'} · custo bruto R$ ${money(data.fee.amount)} · abatimentos R$ ${money(data.totalVales)} · líquido do motoboy R$ ${money(data.liquidFee)} · caixa R$ ${money(data.balance)} · saldo futuro ${carryForward?'sim':'não'}`,
        created_at:now,
        updated_at:now,
      },sharedAdjustments.map(item=>item.id));
      try{window.localStorage.removeItem(draftKey);}catch{}
      toast.success('Acerto confirmado e lançado em despesas.');
    }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível confirmar o acerto.');}
    finally{settlementInFlight.current=false;setSaving(false);}
  };

  const copy=async()=>{
    if(copyInFlight.current)return;
    copyInFlight.current=true;setCopyBusy(true);
    try{
      await writeClipboardText(summary());
      toast.success('Resumo copiado.');
    }catch{toast.error('Não foi possível copiar o resumo.',{description:'Confira a permissão da área de transferência e tente novamente.'});}
    finally{copyInFlight.current=false;setCopyBusy(false);}
  };
  const image=async(mode:'summary'|'detailed')=>{
    if(imageInFlight.current)return;
    const exportPolicy=settlementImagePolicy(mode);
    imageInFlight.current=true;
    setImageBusy(true);
    try{
    const caption=summary();
    let captionCopied=false;
    try{await writeClipboardText(caption);captionCopied=true;}catch{/* O texto continua no payload. */}
    const preparedImages:Array<{dataUrl:string;filename:string}>=[];
    if(existing){
      // Acerto registrado: somente valores gravados; nada é recalculado com regras atuais.
      const num=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
      const gross=num(existing.settlement_gross_amount)??num(existing.amount)??0,net=num(existing.settlement_net_payable);
      const tilesRec=[...(num(existing.settlement_route_count)!==null?[{head:existing.settlement_route_count===1?'Rota':'Rotas',value:String(existing.settlement_route_count)}]:[]),...(num(existing.settlement_delivery_count)!==null?[{head:existing.settlement_delivery_count===1?'Parada':'Paradas',value:String(existing.settlement_delivery_count)}]:[]),...(Array.isArray(existing.settlement_included_collection_ids)&&existing.settlement_included_collection_ids.length?[{head:existing.settlement_included_collection_ids.length===1?'Coleta':'Coletas',value:String(existing.settlement_included_collection_ids.length)}]:[])];
      const comp=[{name:typeof existing.settlement_gross_amount==='number'?'Valor da diária':'Valor registrado',value:`R$ ${money(gross)}`,color:'#f8fafc'},...((num(existing.settlement_excess_deductions)||0)>0?[{name:'Abatimentos excedentes',value:`R$ ${money(existing.settlement_excess_deductions as number)}`,color:'#fbbf24'}]:[]),...((num(existing.settlement_prior_store_credit)||0)>0?[{name:'Saldo anterior da loja',value:`R$ ${money(existing.settlement_prior_store_credit as number)}`,color:'#fbbf24'}]:[]),...((num(existing.settlement_prior_motoboy_credit)||0)>0?[{name:'Saldo anterior do motoboy',value:`R$ ${money(existing.settlement_prior_motoboy_credit as number)}`,color:'#6ee7b7'}]:[])];
      const cash=[['Recebido dos clientes',existing.settlement_cash_in_hand,'#7dd3fc'],['Troco registrado',existing.settlement_cash_change,'#fbbf24'],['Total dos pedidos em dinheiro',existing.settlement_cash_collected,'#f8fafc'],['Devolvido à loja',existing.settlement_cash_handed_over_amount,'#6ee7b7'],['Retido pelo motoboy',existing.settlement_cash_retained,'#fbbf24']].filter(([name,value])=>(num(value)||0)>0&&(exportPolicy.detailed||name!=='Total dos pedidos em dinheiro')).map(([name,value,color])=>({name:name as string,value:`R$ ${money(value as number)}`,color:color as string}));
      const extra=exportPolicy.detailed?recordedSettlementRows(existing,true).filter(row=>/^(Acréscimo ·|Abatimento ·)/.test(row.label)||/1 serviço na diária/.test(row.value)):[];
      const heroTop=321,heroHeight=190,tilesTop=heroTop+heroHeight+22,tilesBlock=tilesRec.length?104+22:0,compTop=tilesTop+tilesBlock,compHeight=84+comp.length*54+(net!==null?66:12),cashTop=compTop+compHeight+22,cashHeight=cash.length?78+cash.length*46+14+(exportPolicy.detailed&&existing.settlement_cash_conference_confirmed===true?40:0):0,extraTop=cashTop+(cashHeight?cashHeight+22:0),extraHeight=extra.length?80+extra.length*50+10:0;
      const noteLines=exportPolicy.detailed&&existing.settlement_balance_disposition==='settled'?['Quitação declarada pelo operador.','Sem confirmação bancária automática.']:[];
      const noteHeight=noteLines.length?noteLines.length*34+30:0;
      const height=(extraHeight?extraTop+extraHeight:extraTop-22)+(noteHeight?noteHeight+22:0)+112;
      const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=height;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponível');
      const round=(x:number,y:number,w:number,h:number,r:number,fill:string)=>{ctx.beginPath();roundedCanvasPath(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();};
      const gradient=ctx.createLinearGradient(0,0,1080,height);gradient.addColorStop(0,'#09231f');gradient.addColorStop(.44,'#090e13');gradient.addColorStop(1,'#09090d');ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,height);
      ctx.fillStyle='#10b981';ctx.fillRect(0,0,1080,12);
      await paintDflBrand(ctx,64,65,102);
      const write=(value:string,x:number,y:number,font:string,color:string,width=940)=>{ctx.font=font;ctx.fillStyle=color;ctx.textAlign='left';ctx.fillText(paintFittedText(ctx,value,width),x,y);};
      const right=(value:string,y:number,font:string,color:string)=>{ctx.textAlign='right';ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,995,y);ctx.textAlign='left';};
      const middle=(value:string,x:number,y:number,font:string,color:string)=>{ctx.textAlign='center';ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,x,y);ctx.textAlign='left';};
      write('DA FAMÍLIA LANCHES',190,103,'650 28px Figtree, Arial','#34d399',790);
      write(exportPolicy.detailed?'Demonstrativo da diária':'Acerto da diária',190,148,'700 41px Figtree, Arial','#f8fafc',820);
      write(existing.motoboy_name||motoboy.name,64,238,'700 50px Figtree, Arial','#f8fafc',900);
      write(fromKey(date).toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}),65,283,'600 25px Figtree, Arial','#94a3b8',860);
      round(48,heroTop,984,heroHeight,30,existing.settlement_direction==='store_credit'?'#831843':'#065f46');
      write(net!==null?'Valor líquido registrado':'Acerto registrado',80,heroTop+52,'650 28px Figtree, Arial','#d1fae5',910);
      write(`R$ ${money(net??gross)}`,80,heroTop+128,'700 68px Figtree, Arial','#ffffff',850);
      write(existing.settlement_balance_disposition==='settled'?'Quitação registrada':'Acerto registrado',80,heroTop+168,'600 23px Figtree, Arial','#e2e8f0',910);
      if(tilesRec.length){const gap=14,w=(984-gap*(tilesRec.length-1))/tilesRec.length;tilesRec.forEach((tile,i)=>{const x=48+i*(w+gap);round(x,tilesTop,w,104,24,'#10282b');middle(tile.value,x+w/2,tilesTop+56,'700 40px Figtree, Arial','#f8fafc');middle(tile.head,x+w/2,tilesTop+88,'600 21px Figtree, Arial','#94a3b8');});}
      const rowOf=(name:string,value:string,y:number,color:string)=>{write(name,82,y,'600 25px Figtree, Arial','#c1c7ce',570);right(value,y,'700 28px Figtree, Arial',color);};
      round(48,compTop,984,compHeight,27,'#171b20');
      write('Composição da diária',80,compTop+50,'700 27px Figtree, Arial','#d4d4d8',900);
      comp.forEach((row,i)=>rowOf(row.name,row.value,compTop+104+i*54,row.color));
      if(net!==null){const y=compTop+104+comp.length*54;ctx.fillStyle='#343b42';ctx.fillRect(81,y-30,913,2);rowOf('Total líquido',`R$ ${money(net)}`,y+16,'#6ee7b7');}
      if(cash.length){round(48,cashTop,984,cashHeight,27,'#102229');write('Conferência de caixa',80,cashTop+50,'700 27px Figtree, Arial','#7dd3fc',900);cash.forEach((row,i)=>rowOf(row.name,row.value,cashTop+104+i*46,row.color));if(exportPolicy.detailed&&existing.settlement_cash_conference_confirmed===true)write('✓ Conferência confirmada pelo operador',82,cashTop+cashHeight-22,'600 21px Figtree, Arial','#6ee7b7',900);}
      if(extra.length){round(48,extraTop,984,extraHeight,27,'#171b20');write('Ajustes do dia',80,extraTop+50,'700 27px Figtree, Arial','#d4d4d8',900);extra.forEach((row,i)=>{const y=extraTop+104+i*50;write(row.label,82,y,'600 22px Figtree, Arial','#94a3b8',420);right(paintFittedText(ctx,row.value,470),y,'650 22px Figtree, Arial','#f8fafc');});}
      noteLines.forEach((line,i)=>write(line,66,height-112-noteLines.length*34+i*34+6,'600 22px Figtree, Arial','#94a3b8',950));
      middle('Obrigado pelo trabalho!',540,height-50,'650 30px Figtree, Arial','#a7f3d0');
      const dataUrl=validatedReceiptPng(canvas);
      preparedImages.push({dataUrl,filename:'acerto-registrado-'+date+'-'+exportPolicy.suffix+'.png'});
    }else{
    // R233: altura sob demanda. A imagem não pode esconder as rotas ou
    // declarar inexistentes ajustes registrados no histórico.
    const settlementRouteRows=settlementRouteOrder(data.routeBreakdown);
    const orderedStopRoutes=settlementOperationalStopsByRoute(settlementRouteRows,data.completedStops);
    const visualAdjustments=settlementVisualLines(payableAdjustments);
    // Os motivos vêm do snapshot autoritativo do acerto, não são recalculados.
    // Canvas Android: dividir em páginas para preservar TODAS as linhas sem uma imagem gigante.
    const settlementImageRows = [
      // Prioridade do canvas: primeiro os motivos financeiros; rotas ficam depois.
      ...(data.totalVales>0?[{type:'header' as const,line:'Abatimentos',color:'#fda4af',amount:`− R$ ${money(data.totalVales)}`},...visualAdjustments.deductions.map(item=>({type:'detail' as const,line:item.label,color:'#fda4af',amount:`− R$ ${money(item.amount)}`}))]:[]),
      ...(data.totalAdditions>0?[{type:'header' as const,line:'Acréscimos',color:'#6ee7b7',amount:`+ R$ ${money(data.totalAdditions)}`},...visualAdjustments.additions.map(item=>({type:'detail' as const,line:item.label,color:'#6ee7b7',amount:`+ R$ ${money(item.amount)}`}))]:[]),
      ...(collectionRows.length?[{type:'header' as const,line:'ROTA 0 · COLETAS',color:'#93c5fd',amount:''},...collectionRows.map(item=>({type:'detail' as const,line:item.description.replace(/^Coleta Rota 0 ·\s*/i,''),color:'#e2e8f0',amount:collectionLabel(item)}))]:[]),
      ...orderedStopRoutes.flatMap(({route,stops})=>[
        {type:'header' as const,line:receiptRouteHeading(route.label,route.orderCount,route.physicalDeliveryCount),color:'#93c5fd',amount:''},
        // Uma parada física aparece uma vez; cada pedido mantém cliente, número, forma e valor próprios.
        ...stops.flatMap((stop,stopIndex)=>{
          const grouped=stop.deliveries.length>1;
          const oneName=grouped&&new Set(stop.deliveries.map(delivery=>String(delivery.customer_name||'').trim())).size===1;
          return [
            ...(grouped?[{type:'route' as const,line:`${stopLabel(stopIndex+1)} · ${countLabel(stop.deliveries.length,'pedido','pedidos')}${oneName?` · ${stop.deliveries[0].customer_name||'Cliente'}`:' no mesmo endereço'}`,color:'#e2e8f0',amount:''}]:[]),
            ...stop.deliveries.map(delivery=>{
              const identity=`#${String(delivery.external_order_id||delivery.order_id||delivery.id).slice(-8)}${delivery.ifood_id?' · ID '+delivery.ifood_id:''} · ${delivery.payment_splits?.length?'Dividido: '+delivery.payment_splits.map(part=>receiptPaymentLabel(part.method)+' R$ '+(part.amountCents/100).toFixed(2).replace('.',',')).join(' + '):isPaymentMethodSuggested(delivery)?'Pago · forma não confirmada':receiptPaymentLabel(delivery.payment_method)}`;
              return {
                type:'detail' as const,
                line:oneName?identity:grouped?String(delivery.customer_name||'Cliente'):`${stopLabel(stopIndex+1)} · ${delivery.customer_name||'Cliente'}`,
                ...(oneName?{}:{meta:identity}),
                color:'#e2e8f0',amount:`R$ ${money(deliveryCustomerCharge(delivery))}`,
              };
            }),
          ];
        }),
        ...data.attemptVisits.filter(visit=>visit.routeId===route.routeId).map(visit=>({type:'detail' as const,line:`Tentativa · ${visit.customer} · ${visit.reason} · #${visit.order.slice(-8)}`,color:'#fbbf24',amount:''})),
      ]),
    ];
    const imagePages=exportPolicy.detailed ? receiptImagePages(settlementImageRows) : [[]];
    // Layout dinâmico: só entra o que informa o motoboy (sem campos zerados nem avisos de auditoria).
    const tiles=[{head:data.completedRoutes===1?'Rota':'Rotas',value:String(data.completedRoutes)},{head:data.orderCount===1?'Pedido':'Pedidos',value:String(data.orderCount)},...(data.physicalDeliveryCount!==data.orderCount?[{head:data.physicalDeliveryCount===1?'Parada':'Paradas',value:String(data.physicalDeliveryCount)}]:[]),...(collectionRows.length?[{head:collectionRows.length===1?'Coleta':'Coletas',value:String(collectionRows.length)}]:[])];
    const compositionRows=[{name:'Valor da diária',value:`R$ ${money(data.fee.amount)}`,color:'#f8fafc'},...(data.totalAdditions>0?[{name:'Acréscimos',value:`+ R$ ${money(data.totalAdditions)}`,color:'#34d399'}]:[]),...(data.totalVales>0?[{name:'Abatimentos',value:`− R$ ${money(data.totalVales)}`,color:'#fb7185'}]:[])];
    const cashRows=[...(data.cashInHand>0?[{label:CASH_TERMS.received,value:data.cashInHand,color:'#7dd3fc'}]:[]),...(data.cashChange>0?[{label:CASH_TERMS.change,value:data.cashChange,color:'#fbbf24'}]:[]),...(exportPolicy.detailed&&data.cashCollected>0?[{label:CASH_TERMS.orders,value:data.cashCollected,color:'#f8fafc'}]:[]),...(data.cashHandedOverAmount>0?[{label:CASH_TERMS.toReturn,value:data.cashHandedOverAmount,color:'#6ee7b7'}]:[]),...(data.retainedCash>0?[{label:CASH_TERMS.kept,value:data.retainedCash,color:'#fbbf24'}]:[])];
    const heroTop=321,heroHeight=190,tilesTop=heroTop+heroHeight+22,tilesHeight=104,compTop=tilesTop+tilesHeight+22,showTotal=compositionRows.length>1||data.excessDeductions>0||data.liquidFee!==data.fee.amount,compHeight=showTotal?84+compositionRows.length*54+66:0,fundNote=bagFund>0?(changeAboveFund>0?changeExcessNote(changeAboveFund,money):fundConference):'',fundHeight=cashScenario?302:fundNote.length>72?142:112,cashTop=compTop+(compHeight?compHeight+22:0),cashReturn=cashRows.find(row=>row.label===CASH_TERMS.toReturn),cashKept=cashRows.find(row=>row.label===CASH_TERMS.kept),cashPlain=cashRows.filter(row=>row!==cashReturn&&row!==cashKept),cashHeight=cashRows.length?78+cashPlain.length*46+(cashReturn?84:0)+(cashKept?46:0)+14+(changeRule?36:0)+(bagFund>0?fundHeight+18:0):0,detailTopBase=cashTop+(cashHeight?cashHeight+22:0);
    for(let pageIndex=0;pageIndex<imagePages.length;pageIndex++){
    const settlementImageRows=imagePages[pageIndex];
    const visibleImageRows=settlementImageRows;
    const settlementDetailHeight=exportPolicy.detailed?receiptDetailHeight(visibleImageRows):0;
    const bodyBottom=exportPolicy.detailed?detailTopBase+settlementDetailHeight:detailTopBase-22;
    const imageHeight=bodyBottom+112;
    const scale=exportPolicy.detailed?RECEIPT_DETAIL_SCALE:1;
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(1080*scale);canvas.height=Math.ceil(imageHeight*scale);
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponível para exportação');ctx.scale(scale,scale);
    const round=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string)=>{ctx.beginPath();roundedCanvasPath(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}};
    const gradient=ctx.createLinearGradient(0,0,1080,imageHeight);gradient.addColorStop(0,'#09231f');gradient.addColorStop(.44,'#090e13');gradient.addColorStop(1,'#09090d');ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,imageHeight);
    ctx.fillStyle='#10b981';ctx.fillRect(0,0,1080,12);
    await paintDflBrand(ctx,64,65,102);
    const label=(value:string,x:number,y:number,font:string,color:string,maxWidth:number)=>{ctx.textAlign='left';ctx.font=font;ctx.fillStyle=color;ctx.fillText(paintFittedText(ctx,value,maxWidth),x,y);};
    // Nomes encolhem antes de cortar: reticências só quando nem o tamanho mínimo comporta.
    const fitted=(value:string,x:number,y:number,weight:string,size:number,min:number,color:string,maxWidth:number)=>{let px=size;ctx.font=`${weight} ${px}px Figtree, Arial`;while(px>min&&ctx.measureText(value).width>maxWidth)ctx.font=`${weight} ${--px}px Figtree, Arial`;label(value,x,y,ctx.font,color,maxWidth);};
    const centered=(value:string,x:number,y:number,font:string,color:string)=>{ctx.textAlign='center';ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,x,y);ctx.textAlign='left';};
    label('DA FAMÍLIA LANCHES',190,103,'650 28px Figtree, Arial','#34d399',790);
    label(exportPolicy.detailed?'Demonstrativo da diária':'Acerto da diária',190,148,'700 41px Figtree, Arial','#f8fafc',820);
    fitted(motoboy.name,64,238,'700',50,32,'#f8fafc',950);
    label(fromKey(date).toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}),65,283,'600 25px Figtree, Arial','#94a3b8',860);
    // Resultado primeiro; quitação registrada não é comprovante de transferência.
    round(48,heroTop,984,heroHeight,30,data.settlementDirection==='store_credit'?'#831843':data.settlementDirection==='settled'?'#243641':'#065f46');
    const direction=data.settlementDirection==='store_credit'?'Você devolve à loja':data.settlementDirection==='settled'?(existing?'Acerto quitado':'Prévia · sem diferença a acertar'):(existing?'Valor líquido da diária':data.settlementDirection==='motoboy_credit'?'A receber da loja (previsto)':'Valor líquido previsto');
    label(direction,80,heroTop+52,'650 28px Figtree, Arial','#d1fae5',910);
    label(`R$ ${money(data.balance)}`,80,heroTop+128,'700 68px Figtree, Arial','#ffffff',850);
    label(existing?'Quitação registrada':'Prévia · aguardando conferência',80,heroTop+168,'600 23px Figtree, Arial','#e2e8f0',910);
    const tileGap=14,tileWidth=(984-tileGap*(tiles.length-1))/tiles.length;
    tiles.forEach((tile,index)=>{const x=48+index*(tileWidth+tileGap);round(x,tilesTop,tileWidth,tilesHeight,24,'#10282b');centered(tile.value,x+tileWidth/2,tilesTop+56,'700 40px Figtree, Arial','#f8fafc');centered(tile.head,x+tileWidth/2,tilesTop+88,'600 21px Figtree, Arial','#94a3b8');});
    // Sem acréscimo nem abatimento, a composição só repetiria o valor do destaque.
    if(showTotal){round(48,compTop,984,compHeight,27,'#171b20');
    label('Composição da diária',80,compTop+50,'700 27px Figtree, Arial','#d4d4d8',900);}
    const financeRow=(name:string,value:string,y:number,color='#f8fafc')=>{
      label(name,82,y,'600 25px Figtree, Arial','#c1c7ce',570);
      ctx.textAlign='right';ctx.font='700 28px Figtree, Arial';ctx.fillStyle=color;ctx.fillText(value,995,y);ctx.textAlign='left';
    };
    if(showTotal)compositionRows.forEach((row,index)=>financeRow(row.name,row.value,compTop+104+index*54,row.color));
    const totalY=compTop+104+compositionRows.length*54;
    if(showTotal){ctx.fillStyle='#343b42';ctx.fillRect(81,totalY-30,913,2);
    financeRow(data.excessDeductions>0?'Abatimentos excedentes':'Total líquido',`R$ ${money(data.excessDeductions>0?data.excessDeductions:data.liquidFee)}`,totalY+16,data.excessDeductions>0?'#fbbf24':'#6ee7b7');}
    if(cashRows.length){
      round(48,cashTop,984,cashHeight,27,'#102229');
      label('Conferência de caixa',80,cashTop+50,'700 27px Figtree, Arial','#7dd3fc',900);
      cashPlain.forEach((row,index)=>financeRow(row.label,`R$ ${money(row.value)}`,cashTop+104+index*46,row.color));
      let noteY=cashTop+104+cashPlain.length*46;
      // A devolução é o que o operador confere: separada das parcelas e em destaque.
      if(cashReturn){ctx.fillStyle='#2b4650';ctx.fillRect(81,noteY-26,913,2);label(cashReturn.label,82,noteY+30,'700 30px Figtree, Arial','#f8fafc',560);ctx.textAlign='right';ctx.font='700 44px Figtree, Arial';ctx.fillStyle=cashReturn.color;ctx.fillText(`R$ ${money(cashReturn.value)}`,995,noteY+34);ctx.textAlign='left';noteY+=84;}
      if(cashKept){financeRow(cashKept.label,`R$ ${money(cashKept.value)}`,noteY,cashKept.color);noteY+=46;}
      if(changeRule){label(changeRule,80,noteY,'600 22px Figtree, Arial','#a8b3c2',915);noteY+=36;}
      // Fundo de troco é um bloco próprio: não se soma nem se abate da devolução.
      if(bagFund>0){
        // Separado por linha, sem caixa dentro de caixa.
        ctx.fillStyle='#2b4650';ctx.fillRect(81,noteY-14,913,2);
        label(CASH_TERMS.fund,82,noteY+28,'650 26px Figtree, Arial','#bae6fd',560);
        ctx.textAlign='right';ctx.font='700 30px Figtree, Arial';ctx.fillStyle='#f8fafc';ctx.fillText(`R$ ${money(bagFund)}`,995,noteY+28);ctx.textAlign='left';
        if(cashScenario){
          const amountRow=(name:string,value:number,y:number)=>{label(name,82,y,'600 22px Figtree, Arial','#cbd5e1',600);ctx.textAlign='right';ctx.font='650 26px Figtree, Arial';ctx.fillStyle='#f8fafc';ctx.fillText(`R$ ${money(value)}`,995,y);ctx.textAlign='left';};
          amountRow('Saldo estimado do fundo',cashScenario.balance,noteY+70);
          ctx.fillStyle='#2b4650';ctx.fillRect(81,noteY+96,913,2);
          label('Se todo o troco saiu do fundo',82,noteY+130,'600 22px Figtree, Arial','#a8b3c2',856);
          label(`R$ ${money(cashScenario.total)}`,82,noteY+182,'700 38px Figtree, Arial','#7dd3fc',856);
          label('Total estimado em espécie',82,noteY+222,'650 23px Figtree, Arial','#e2e8f0',856);
          label('Estimativa: confirme a origem do troco no acerto.',82,noteY+256,'600 20px Figtree, Arial','#a8b3c2',856);
        }else{
        ctx.font='600 22px Figtree, Arial';
        receiptWrapTwo(fundNote,value=>ctx.measureText(value).width<=896).forEach((part,index)=>{if(part)label(part,82,noteY+68+index*30,'600 22px Figtree, Arial','#cbd5e1',896);});
        }
      }
    }

    // R286: a versão detalhada acrescenta ajustes, rotas e paradas; paginação só por limite de memória.
    if(exportPolicy.detailed){
    round(48,detailTopBase,984,settlementDetailHeight,26,'#171b20');
    label(imagePages.length>1?`Rotas e serviços · parte ${pageIndex+1} de ${imagePages.length}`:'Rotas e serviços',80,detailTopBase+50,'700 25px Figtree, Arial','#f8fafc',920);
    let detailY=detailTopBase+114;
    visibleImageRows.forEach(item=>{
      if(item.type==='header'){
        ctx.fillStyle='#334155';ctx.fillRect(80,detailY-35,916,1);
        round(74,detailY-31,932,46,9,'#202d39');
        label(item.line,88,detailY,'700 26px Figtree, Arial',item.color,item.amount?620:906);
        if(item.amount){ctx.font='700 28px Figtree, Arial';ctx.fillStyle=item.color;ctx.textAlign='right';ctx.fillText(item.amount,995,detailY);ctx.textAlign='left';}
        detailY+=52;
        return;
      }
      const wrap=receiptNeedsWrap(item);
      if(item.type==='detail')round(76,detailY-31,928,'meta' in item?(wrap?100:68):42,8,'#20242a');
      const lineWidth=item.amount?700:900;ctx.font='600 27px Figtree, Arial';
      const [first,rest]=wrap?receiptWrapTwo(item.line,value=>ctx.measureText(value).width<=lineWidth):[item.line,''];
      fitted(first,88,detailY,'600',27,22,item.color,lineWidth);if(rest)fitted(rest,88,detailY+32,'600',27,22,item.color,900);
      if(item.amount){ctx.font='650 28px Figtree, Arial';ctx.fillStyle=item.color;ctx.textAlign='right';ctx.fillText(item.amount,994,detailY);ctx.textAlign='left';}
      if('meta' in item && typeof item.meta==='string')label(item.meta,88,detailY+(rest?62:30),'600 23px Figtree, Arial','#a8b3c2',900);
      detailY+=receiptRowHeight(item);
    });
    if(detailY>detailTopBase+settlementDetailHeight+22)throw Error('Detalhamento excedeu a área de renderização');
    }

    centered('Obrigado pelo trabalho!',540,imageHeight-50,'650 30px Figtree, Arial','#a7f3d0');
    const dataUrl=validatedReceiptPng(canvas); // validar pixels e liberar buffer antes da próxima página
    const filePage=imagePages.length>1?`-parte-${String(pageIndex+1).padStart(2,'0')}-de-${String(imagePages.length).padStart(2,'0')}`:'';
    const filename=`acerto-${motoboy.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}-${date}-${exportPolicy.suffix}${filePage}.png`;
    preparedImages.push({dataUrl,filename});
    }
    }
    if(Capacitor.isNativePlatform()){
      const savedUris:string[]=[];
      const shareDirectory=`dfl-acertos/${Date.now()}-${Math.random().toString(36).slice(2,9)}`;
      for(const item of preparedImages){
        const saved=await Filesystem.writeFile({path:`${shareDirectory}/${item.filename}`,data:item.dataUrl.split(',')[1],directory:Directory.Cache,recursive:true});
        const stat=await Filesystem.stat({path:`${shareDirectory}/${item.filename}`,directory:Directory.Cache});
        if(!saved.uri||stat.size!==receiptPngByteLength(item.dataUrl))throw new Error('Arquivo do comprovante incompleto');
        savedUris.push(saved.uri);
      }
      // File-only detailed share: some Android receivers select the text stream instead of multiple attachments.
      if(mode==='detailed')await Share.share({title:'Acerto DFL',files:savedUris,dialogTitle:'Compartilhar imagens do acerto'});
      else await Share.share({title:'Acerto DFL',text:caption,files:savedUris,dialogTitle:'Compartilhar acerto'});
      setShareOpen(false);
      toast.info(mode==='detailed'?(captionCopied?'Imagens preparadas para envio. Texto copiado para colar.':'Imagens preparadas. Use Copiar resumo para enviar a legenda.'):(captionCopied?'Imagens e texto oferecidos ao Android. Texto também copiado.':'Imagens e texto oferecidos ao Android. Confira o envio.'));
      return;
    }
    const files:File[]=[];
    for(const item of preparedImages){
      const blob=await (await fetch(item.dataUrl)).blob();
      files.push(new File([blob],item.filename,{type:'image/png'}));
    }
    if(navigator.share&&navigator.canShare?.({files,text:caption})){
      await navigator.share({title:`Acerto · ${motoboy.name}`,text:caption,files});
      setShareOpen(false);
      return;
    }
    if(captionCopied&&navigator.share&&navigator.canShare?.({files})){
      await navigator.share({title:`Acerto · ${motoboy.name}`,files});
      setShareOpen(false);
      toast.info('Imagens compartilhadas. O texto completo está copiado para colar.');
      return;
    }
    for(const item of preparedImages){
      const link=document.createElement('a');link.download=item.filename;link.href=item.dataUrl;link.click();
    }
    setShareOpen(false);
    toast.info(`${preparedImages.length} ${preparedImages.length===1?'imagem oferecida':'imagens oferecidas'} para baixar. ${captionCopied?'Texto completo copiado.':'Use Copiar resumo se necessário.'}`);
    }catch(error){if(error instanceof Error&&(error.name==='AbortError'||/cancel/i.test(error.message)))return;console.error('[ACERTO] Falha ao gerar imagem:',error);toast.error('Não foi possível gerar ou compartilhar a imagem.');}finally{imageInFlight.current=false;setImageBusy(false);}
  };

  return <div className="flex flex-col gap-4">{shareOpen&&<OneShareSheet title="Compartilhar acerto" subtitle={imageBusy?'Preparando comprovante…':'Escolha o formato.'} note="Compartilhar não confirma pagamento nem recebimento pelo destinatário." busy={imageBusy} onClose={()=>setShareOpen(false)}>
      <OneShareOption icon={<ImageIcon size={20}/>} title="Resumo visual" description="Valor principal e situação do acerto" disabled={imageBusy||simulatePending} onClick={()=>void image('summary')}/>
      <OneShareOption icon={<FileText size={20}/>} title="Demonstrativo completo" description={existing?'Valores e ajustes registrados; rotas ficam no app':'Diária, caixa, rotas e pedidos'} disabled={imageBusy||simulatePending} onClick={()=>void image('detailed')}/>
      <OneShareOption icon={<MessageCircle size={20}/>} title="Mensagem de texto" description="Copia o resumo pronto para colar no WhatsApp" trailing={<Copy size={16}/>} disabled={imageBusy||copyBusy||simulatePending} onClick={()=>{setShareOpen(false);void copy();}}/>
    </OneShareSheet>}
    <PageHeader title="Acerto da diária" subtitle={motoboy.name} to={`/motoboys/details?id=${motoboy.id}`}/>
    <div className="flex items-center gap-2"><button aria-label="Dia anterior" onClick={()=>setDate(value=>shift(value,-1))} className="date-button"><ChevronLeft/></button><button onClick={()=>{setMonth(fromKey(date));setCalendar(true)}} className="flex h-12 flex-1 items-center justify-center gap-2 text-sm font-black"><CalendarDays size={17} className="text-emerald-400"/>{fromKey(date).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'long'}).replace(/^./,c=>c.toUpperCase()).replaceAll('.','')}</button><button aria-label="Próximo dia" onClick={()=>setDate(value=>shift(value,1))} className="date-button"><ChevronRight/></button></div>

    {existing&&<RecordedReceipt expense={existing} motoboyName={motoboy.name} date={date} rows={recordedSettlementRows(existing,true)} conferenceOpen={showCurrentRecalculation} onToggleConference={()=>setShowCurrentRecalculation(v=>!v)}/>}
    {(!existing||showCurrentRecalculation)&&<>
    <section className={`rounded-[24px] p-4 ${data.settlementDirection==='store_credit'?'bg-amber-500/[.09]':'bg-emerald-500/[.09]'}`}>
      <p className={`text-xs font-black ${data.settlementDirection==='store_credit'?'text-amber-300':'text-emerald-300'}`}>{data.settlementDirection==='settled'?settlementTitle:data.settlementDirection==='store_credit'?'Valor previsto a receber do motoboy':'Valor previsto a pagar'}</p>
      <p className="mt-1 break-words text-[clamp(2rem,10vw,2.6rem)] font-black leading-none tabular-nums text-zinc-50">R$ {money(data.balance)}</p>
      <p role="status" className="mt-2 text-xs font-bold text-zinc-300">{existing?'Conferência atual':!disposition?'Aguardando conferência':carryForward?'Em conferência · o saldo ficará em aberto':disposition==='zero'?'Aguardando conferência':'Em conferência · marcado como já pago'}</p>
      {data.settlementDirection==='settled'&&<p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{settlementExplanation}</p>}
      <dl className="mt-3 grid grid-cols-3 border-t border-white/10 pt-3 text-center" aria-label="Pedidos atendidos e paradas remuneradas">{([[data.completedRoutes,data.completedRoutes===1?'Rota':'Rotas'],[data.orderCount,data.orderCount===1?'Pedido':'Pedidos'],[data.physicalDeliveryCount,data.physicalDeliveryCount===1?'Parada':'Paradas']] as const).map(([value,label])=><div key={label} className="flex flex-col-reverse"><dt className="text-[11px] text-zinc-400">{label}</dt><dd className="text-lg font-black tabular-nums text-zinc-100">{value}</dd></div>)}</dl>
    </section>
    {existing&&<p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">Conferência com dados e regras atuais. Não altera nem substitui o acerto registrado.</p>}
    {(data.priorStoreCredit>0||data.priorMotoboyCredit>0)&&<section className="rounded-[24px] border border-amber-500/20 bg-amber-500/[.055] p-4"><p className="text-[9px] font-black text-amber-400">Saldo trazido do acerto anterior</p><p className="mt-2 text-lg font-black text-amber-200">R$ {money(data.priorStoreCredit||data.priorMotoboyCredit)}</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{data.priorStoreCredit>0?`${motoboy.name} estava com este valor da loja. Ele será compensado automaticamente hoje.`:`A loja devia este valor a ${motoboy.name}. Ele será somado automaticamente ao acerto de hoje.`}</p></section>}

    <section aria-label="Prévia operacional do acerto" className={`border-b border-zinc-800 pb-2 ${forecastData?'rounded-2xl bg-amber-500/[.06] px-3 pt-1':'px-1'}`}>
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-black text-zinc-100">Composição da diária</h2><button type="button" aria-pressed={simulatePending} onClick={()=>setSimulatePending(value=>!value)} className="min-h-11 shrink-0 pl-2 text-xs font-black text-sky-300">{simulatePending?'Ver realizado':'Simular pendentes'}</button></div>
      {forecastData&&<div className="mb-3 space-y-2 border-b border-amber-500/20 pb-3"><p className="text-[11px] font-black text-amber-300">SIMULAÇÃO · NÃO RECEBIDO · NÃO QUITADO</p><p className="text-[11px] text-zinc-300">{previewData.orderCount} {previewData.orderCount===1?'pedido previsto':'pedidos previstos'} · {previewData.physicalDeliveryCount} {previewData.physicalDeliveryCount===1?'parada prevista':'paradas previstas'}</p><Line label="Diária projetada" value={`R$ ${money(previewData.fee.amount)}`}/><Line label="Dinheiro bruto previsto" value={`R$ ${money(previewData.cashTendered)}`}/><p className="text-[11px] text-amber-200">O fechamento abaixo usa só a base realizada.</p></div>}
      <div className="space-y-2"><Line label={data.fee.description} value={`R$ ${money(data.fee.amount)}`}/>{adjustments.filter(item=>!includedCollectionIds.has(item.id)).map(item=><div key={item.id} className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-zinc-300">{item.description}</p><p className="text-[9px] text-zinc-600">{adjustmentKindLabel(item.kind)} · {item.direction==='addition'?'acréscimo':'abatimento'}</p></div><span className={`text-xs font-black ${item.direction==='addition'?'text-emerald-400':'text-red-400'}`}>{item.direction==='addition'?'+':'-'} R$ {money(item.amount)}</span>{item.stock_supply_id?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/abastecimentos/detalhes?id=${encodeURIComponent(item.stock_supply_id!)}`,true))} aria-label="Abrir compra da coleta" className="grid h-10 w-10 place-items-center rounded-xl text-sky-300"><ArrowUpRight size={15}/></button>:<button disabled={Boolean(existing)} onClick={()=>setPendingRemoval(item)} aria-label={`Excluir ajuste ${item.description}`} className="grid h-8 w-8 place-items-center rounded-xl text-red-500"><Trash2 size={13}/></button>}</div>)}<div className="space-y-2">{adjustments.length>0&&data.totalVales>0&&<Line label="Total dos abatimentos" value={`- R$ ${money(data.totalVales)}`}/>}{data.totalAdditions>0&&<Line label="Total dos acréscimos" value={`+ R$ ${money(data.totalAdditions)}`}/>}{data.liquidFee!==data.fee.amount&&<Line label="Líquido do motoboy" value={`R$ ${money(data.liquidFee)}`} strong/>}{data.excessDeductions>0&&<Line label="Abatimentos excedentes · saldo da loja" value={`R$ ${money(data.excessDeductions)}`}/>}</div></div>
      {data.groupedOrderCount>0&&<p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{data.groupedOrderCount} {data.groupedOrderCount===1?'pedido compartilha':'pedidos compartilham'} parada; vendas seguem individuais.</p>}
      <button type="button" aria-expanded={showAdjustmentForm} onClick={()=>setShowAdjustmentForm(value=>!value)} disabled={Boolean(existing)} className="mt-1 flex min-h-11 w-full items-center justify-between text-left text-xs font-black text-amber-300 disabled:opacity-50"><span className="flex items-center gap-2"><Plus size={16}/> {showAdjustmentForm ? 'Fechar ajuste' : 'Adicionar acréscimo ou abatimento'}</span><ChevronRight size={16} className={showAdjustmentForm?'rotate-90 transition-transform':'transition-transform'}/></button>
    </section>
    {showAdjustmentForm && <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-4"><p className="text-[10px] font-black text-zinc-400">Novo ajuste</p><p className="mt-1 text-[11px] text-zinc-400">Digite o motivo; ele fica sincronizado e entra uma única vez no fechamento.</p><div className="mt-3 grid grid-cols-2 gap-2"><button type="button" aria-pressed={adjustmentDirection==='deduction'} disabled={adjustmentBusy||Boolean(existing)} onClick={()=>{setIsAdvance(false);setAdvanceConfirmed(false);setAdjustmentDirection('deduction');}} className={`h-11 rounded-xl border text-xs font-black ${adjustmentDirection==='deduction'?'border-red-500/35 bg-red-500/10 text-red-300':'border-zinc-800 text-zinc-500'}`}>− Abatimento</button><button type="button" aria-pressed={adjustmentDirection==='addition'} disabled={adjustmentBusy||Boolean(existing)} onClick={()=>{setIsAdvance(false);setAdvanceConfirmed(false);setAdjustmentDirection('addition');}} className={`h-11 rounded-xl border text-xs font-black ${adjustmentDirection==='addition'?'border-emerald-500/35 bg-emerald-500/10 text-emerald-300':'border-zinc-800 text-zinc-500'}`}>+ Acréscimo</button></div><button type="button" aria-pressed={isAdvance} disabled={adjustmentBusy||Boolean(existing)} onClick={()=>{setIsAdvance(true);setAdjustmentDirection('deduction');setAdjustmentDescription('Adiantamento');setAdvanceConfirmed(false);}} className={'mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold '+(isAdvance?'border-sky-500/40 bg-sky-500/10 text-sky-200':'border-zinc-800 text-zinc-300')}><Banknote size={16}/>Registrar adiantamento já pago</button>{isAdvance&&advanceAboveHabit(motoboyAdjustments,motoboy.id,parseMoneyDraft(adjustmentValue))&&<div data-ligeiro-advance className="mt-2"><LigeiroNote domain="financeiro" text={advanceAboveHabit(motoboyAdjustments,motoboy.id,parseMoneyDraft(adjustmentValue))!}/></div>}{isAdvance&&<label className="mt-2 flex items-start gap-2 rounded-xl border border-sky-500/20 p-3 text-xs text-zinc-300"><input type="checkbox" checked={advanceConfirmed} onChange={e=>setAdvanceConfirmed(e.target.checked)} className="h-5 w-5 shrink-0 accent-sky-500"/>Confirmo que o valor foi efetivamente entregue ao motoboy. O registro apenas compensa o acerto; não realiza Pix ou transferência.</label>}<div className="mt-3 grid grid-cols-[minmax(0,1fr)_48px] gap-2"><input aria-label="Motivo do ajuste" disabled={adjustmentBusy||Boolean(existing)} value={adjustmentDescription} onChange={e=>setAdjustmentDescription(e.target.value)} maxLength={60} placeholder="Motivo: lanche, combustível..." className="input col-span-2"/><input aria-label="Valor do ajuste" disabled={adjustmentBusy||Boolean(existing)} value={adjustmentValue} onChange={e=>setAdjustmentValue(normalizeMoneyDraft(e.target.value))} inputMode="numeric" placeholder="0,00" className="input text-right font-black"/><button disabled={Boolean(existing)||adjustmentBusy||(isAdvance&&!advanceConfirmed)} onClick={addAdjustment} aria-label={adjustmentBusy?"Salvando ajuste":"Adicionar ajuste"} aria-busy={adjustmentBusy} className="flex h-12 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 disabled:opacity-40">{adjustmentBusy?<span className="text-[10px] font-black">...</span>:<Plus size={18}/>}</button></div><p role="status" className="mt-2 text-[10px] text-zinc-500">{adjustmentBusy?"Salvando ajuste no sistema…":"Informe o motivo e o valor antes de adicionar."}</p></section>}

    {collectionRows.length>0&&<section aria-label="Coletas no acerto" className="space-y-3 rounded-[24px] border border-sky-500/20 bg-sky-500/[.035] p-3.5"><div className="flex items-center gap-2"><Package size={19} className="shrink-0 text-sky-300"/><div className="min-w-0 flex-1"><h2 className="text-sm font-black text-zinc-100">Rota 0 · Coletas confirmadas</h2><p className="text-[10px] text-zinc-400">{collectionRows.length} {collectionRows.length===1?'serviço':'serviços'} · não são pedidos de clientes</p></div></div>{data.includedCollectionIds.length>0&&<div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[.06] p-3"><p className="text-xs font-bold text-emerald-200">{data.physicalDeliveryCount} {data.physicalDeliveryCount===1?'visita':'visitas'} + {data.includedCollectionIds.length} {data.includedCollectionIds.length===1?'coleta':'coletas'} = {data.remunerableCount} serviços na diária</p><p className="mt-1 text-[11px] text-zinc-400">A coleta usa a regra contratada; não recebe taxa em duplicidade.</p>{motoboy.payment_rule?.type==='fixed_plus_variable'&&<p className="mt-2 text-xs font-black text-emerald-300">{Math.max(0,data.remunerableCount-(motoboy.payment_rule.threshold||0))} {(Math.max(0,data.remunerableCount-(motoboy.payment_rule.threshold||0)))===1?'excedente':'excedentes'} · R$ {money(data.fee.amount)} de diária bruta</p>}</div>}{collectionRows.map(item=><button type="button" key={item.id} onClick={()=>router.push(withCurrentOperationalReturnTo('/abastecimentos/detalhes?id='+encodeURIComponent(item.stock_supply_id!)+'&collection=1',true))} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 text-left"><span className="min-w-0 flex-1"><strong className="block break-words text-xs text-zinc-100">{item.description.replace(/^Coleta Rota 0 ·\s*/i,'')}</strong><small className="mt-1 block text-[10px] text-sky-300">{collectionLabel(item)}</small></span><ChevronRight size={16} className="shrink-0 text-zinc-400"/></button>)}</section>}
    {redeliveryCompensationPreview.visits.length>0&&<section className="rounded-[24px] border border-violet-500/20 bg-violet-500/[.035] p-4">
      <p className="text-[11px] font-black text-violet-300">Retornos físicos · conferência</p>
      <p className="mt-2 text-sm font-black text-zinc-100">{redeliveryCompensationPreview.visits.length} {redeliveryCompensationPreview.visits.length===1?'visita confirmada':'visitas confirmadas'} · R$ {money(redeliveryCompensationPreview.amount)} sugeridos</p>
      <p className="mt-1 text-[11px] text-zinc-400">Tarifa configurada: R$ {money(redeliveryCompensationPreview.rate)} por retorno. Este valor não entra automaticamente na diária ou no caixa. Se devido, registre como acréscimo explícito, com motivo e conferência.</p>
      {redeliveryCompensationPreview.visits.length>0&&<div className="mt-3 max-h-48 space-y-1 overflow-y-auto border-t border-violet-500/15 pt-2">{redeliveryCompensationPreview.visits.map(visit=><div key={visit.id} className="flex items-center justify-between gap-2 py-1"><p className="min-w-0 text-[11px] text-zinc-400">Pedido #{visit.order} · {new Date(visit.at).toLocaleString('pt-BR')}</p><button type="button" disabled={Boolean(existing)||redeliveryCompensationPreview.rate<=0||motoboyAdjustments.some(item=>item.id===redeliveryAdjustmentDocumentId(visit.deliveryId,visit.attemptId))} onClick={()=>{setIsAdvance(false);setAdvanceConfirmed(false);setAdjustmentDirection('addition');setAdjustmentDescription(`Retorno [retorno:${visit.returnId}]`);setAdjustmentValue(moneyValueToDraft(redeliveryCompensationPreview.rate));setShowAdjustmentForm(true);toast.info('Confira o acréscimo e toque em adicionar para autorizar.');}} className="shrink-0 rounded-lg border border-violet-500/30 px-2.5 py-2 text-[10px] font-black text-violet-200 disabled:opacity-35">{motoboyAdjustments.some(item=>item.id===redeliveryAdjustmentDocumentId(visit.deliveryId,visit.attemptId))?'Registrado':'Preparar acréscimo'}</button></div>)}</div>}
    </section>}
    <section aria-label="Conferência de caixa" className="border-b border-zinc-800 px-1 pb-4"><div className="flex items-center gap-2"><Wallet size={18} className="text-emerald-400"/><h2 className="text-sm font-black text-zinc-100">Conferência de caixa</h2></div><div className="mt-3 space-y-1.5"><Line label={CASH_TERMS.received} value={`R$ ${money(data.cashInHand)}`}/>{data.cashChange>0&&!changeAboveFund&&<Line label={CASH_TERMS.change} value={`R$ ${money(data.cashChange)}`}/>}<Line label={CASH_TERMS.orders} value={`R$ ${money(data.cashCollected)}`}/>{bagFund>0&&!changeAboveFund&&<Line label={CASH_TERMS.fund} value={`R$ ${money(bagFund)}`}/>}</div>{changeRule&&<p className="mt-2 text-[11px] leading-relaxed text-zinc-400">{changeRule}</p>}{changeAboveFund>0?<div role="status" data-change-excess className="mt-3 rounded-2xl bg-white/[.03] p-3"><dl className="grid grid-cols-2 gap-2"><div><dt className="text-[11px] text-zinc-500">{CASH_TERMS.fund}</dt><dd className="text-base font-black tabular-nums text-zinc-100">R$ {money(bagFund)}</dd></div><div><dt className="text-[11px] text-zinc-500">{CASH_TERMS.change}</dt><dd className="text-base font-black tabular-nums text-zinc-100">R$ {money(data.cashChange)}</dd></div></dl><div className="mt-2 border-t border-zinc-800 pt-2"><p className="text-[11px] text-zinc-500">Excedente a conferir</p><p className="text-xl font-black tabular-nums text-amber-300">R$ {money(changeAboveFund)}</p></div><LigeiroNote domain="financeiro" text="O troco passou do fundo. Forma de cobertura ainda não registrada."/><details className="group mt-1"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl border border-amber-500/30 px-3 text-xs font-black text-amber-200">Conferir diferença<ChevronRight size={16} className="transition-transform group-open:rotate-90"/></summary>{changeOrders.length>0&&<div data-change-orders className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800"><p className="py-1.5 text-[11px] text-zinc-500">Pedidos que pediram troco</p>{changeOrders.map(row=><button type="button" key={row.id} onClick={()=>router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${encodeURIComponent(row.id)}`,true))} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs text-zinc-200"><span className="min-w-0 truncate">{row.name}</span><span className="shrink-0 font-black tabular-nums">R$ {money(row.change)}</span></button>)}</div>}<ul className="space-y-1.5 pt-2 text-[11px] leading-relaxed text-zinc-300"><li>Pix da loja ao cliente: a devolução confere.</li><li>Dinheiro recebido de outros clientes: voltam R$ {money(changeAboveFund)} a menos, sem ser retenção.</li><li>Dinheiro do próprio motoboy: a loja deve R$ {money(changeAboveFund)} a ele.</li><li>Nada é descontado nem quitado automaticamente.</li></ul></details></div>:fundConference&&<p className="mt-2 text-[11px] leading-relaxed text-zinc-400">{fundConference}</p>}<p className="mt-3 text-[11px] font-bold text-zinc-400">Forma de fechamento</p><div className="mt-1.5 grid gap-2">{(strategyOpen||settlementStrategy==='separate')&&<button type="button" aria-pressed={settlementStrategy==='separate'} disabled={saving||Boolean(existing)} aria-expanded={settlementStrategy==='separate'?strategyOpen:undefined} onClick={()=>{if(settlementStrategy==='separate'){setStrategyOpen(open=>!open);return;}setSettlementStrategy('separate');setStrategyOpen(false);}} className={`rounded-2xl border p-3 text-left ${settlementStrategy==='separate'?'border-emerald-500/40 bg-emerald-500/10':'border-zinc-800'}`}><span className="flex items-center justify-between gap-2 text-xs font-black">Caixa separado{settlementStrategy==='separate'&&<ChevronDown size={16} className={strategyOpen?'rotate-180':''}/>}</span>{settlementStrategy==='separate'&&<span className="mt-1 block text-[11px] leading-relaxed text-zinc-400">Diária paga separadamente.</span>}</button>}{(strategyOpen||settlementStrategy==='offset')&&<button type="button" aria-pressed={settlementStrategy==='offset'} disabled={saving||Boolean(existing)} aria-expanded={settlementStrategy==='offset'?strategyOpen:undefined} onClick={()=>{if(settlementStrategy==='offset'){setStrategyOpen(open=>!open);return;}setSettlementStrategy('offset');setStrategyOpen(false);}} className={`rounded-2xl border p-3 text-left ${settlementStrategy==='offset'?'border-sky-500/40 bg-sky-500/10':'border-zinc-800'}`}><span className="flex items-center justify-between gap-2 text-xs font-black">Compensar diária nas vendas{settlementStrategy==='offset'&&<ChevronDown size={16} className={strategyOpen?'rotate-180':''}/>}</span>{settlementStrategy==='offset'&&<span className="mt-1 block text-[11px] leading-relaxed text-zinc-400">Retém no máximo R$ {money(data.cashCollected)} das vendas; dinheiro do troco nunca entra na diária.</span>}</button>}{(strategyOpen||settlementStrategy==='manual')&&<button type="button" aria-pressed={settlementStrategy==='manual'} disabled={saving||Boolean(existing)} aria-expanded={settlementStrategy==='manual'?strategyOpen:undefined} onClick={()=>{if(settlementStrategy==='manual'){setStrategyOpen(open=>!open);return;}setSettlementStrategy('manual');setStrategyOpen(false);}} className={`rounded-2xl border p-3 text-left ${settlementStrategy==='manual'?'border-amber-500/40 bg-amber-500/10':'border-zinc-800'}`}><span className="flex items-center justify-between gap-2 text-xs font-black">Conferência manual{settlementStrategy==='manual'&&<ChevronDown size={16} className={strategyOpen?'rotate-180':''}/>}</span>{settlementStrategy==='manual'&&<span className="mt-1 block text-[11px] leading-relaxed text-zinc-400">Informe o que voltou. O que faltar conta como retido pelo motoboy.</span>}</button>}</div>{settlementStrategy==='manual'&&<><div className="mt-3 grid grid-cols-3 gap-2">{([['all','Tudo'],['partial','Informar'],['none','Nada']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={cashMode===value} disabled={saving||Boolean(existing)} onClick={()=>{setCashMode(value);if(value==='partial'&&!cashHandedDraft)setCashHandedDraft(moneyValueToDraft(data.cashInHand))}} className={`min-h-11 rounded-xl border px-2 text-[10px] font-black ${cashMode===value?'border-amber-500/35 bg-amber-500/10 text-amber-200':'border-zinc-800 text-zinc-600'}`}>{label}</button>)}</div>{cashMode==='partial'&&<label className="mt-3 block text-[10px] font-bold text-zinc-500">Quanto voltou fisicamente para a loja?<input value={cashHandedDraft} disabled={saving||Boolean(existing)} onChange={e=>setCashHandedDraft(normalizeMoneyDraft(e.target.value))} inputMode="numeric" className="input mt-2 w-full text-right text-sm font-black text-zinc-100" placeholder="0,00"/></label>}</>}<div className="mt-4 flex items-end justify-between gap-3"><span className="text-xs text-zinc-400">{physicalConfirmed?'Voltou para a loja':'Deve voltar à loja'}</span><span className="shrink-0 whitespace-nowrap text-xl font-black tabular-nums text-zinc-50">R$ {money(data.cashHandedOverAmount)}</span></div>{data.retainedCash>0&&<div className="mt-1.5"><Line label="Retido pelo motoboy" value={`R$ ${money(data.retainedCash)}`}/></div>}<p className="mt-2 text-[11px] leading-relaxed text-zinc-400">{settlementEquation}</p><p className="mt-2 text-[11px] leading-relaxed text-zinc-400">Pix enviado ao motoboy deve ser lançado como Adiantamento.</p>{!existing&&cashMode==='partial'&&cashHandedDraft.trim()!==''&&data.retainedCash>0&&<div data-dfl-divergence className="mt-3 text-xs"><p className="font-bold text-amber-300">{`Declarado R$ ${money(data.retainedCash)} a menos que o esperado`}</p>{divergence.length?<ul aria-label="Registros que podem explicar a diferença">{divergence.map(cause=><li key={cause.id}>{cause.href?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(cause.href!,true))} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-zinc-300"><span>{cause.label}</span><span className="shrink-0 tabular-nums">R$ {money(cause.cents/100)}</span></button>:<span className="flex min-h-9 items-center justify-between gap-3 text-zinc-300"><span>{cause.label}</span><span className="shrink-0 tabular-nums">R$ {money(cause.cents/100)}</span></span>}</li>)}</ul>:<p className="mt-1 text-zinc-500">Sem causa identificada nos registros.</p>}</div>}</section>



    </>}
    {!existing&&pendingCollections.length>0&&<section role="status" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.05] p-3"><p className="text-xs font-black text-amber-300">Coletas pendentes · {pendingCollections.length}</p><p className="mt-1 text-xs text-zinc-400">Confirme o recebimento ou altere a coleta antes de fechar o acerto.</p>{pendingCollections.map(s=><button type="button" key={s.id} onClick={()=>router.push(withCurrentOperationalReturnTo(`/abastecimentos/detalhes?id=${encodeURIComponent(s.id)}`,true))} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-zinc-900 px-3 text-left text-xs font-bold text-zinc-200">{s.supplier}<ChevronRight size={16}/></button>)}</section>}
    {!existing&&<section aria-label="Confirmação financeira" className="space-y-3 px-1">
      <h2 className="text-sm font-black text-zinc-100">{data.balance>0?'Situação do pagamento':'Concluir conferência'}</h2>
      {fixedShiftOpen&&<p role="status" className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">Expediente em andamento. Registre adiantamentos já pagos acima; o acerto definitivo será liberado após o fechamento real.</p>}
      {data.balance>0&&<div role="group" aria-label="Destinação da diferença" className="grid grid-cols-2 gap-2">{(['settled','carry_forward'] as const).map(mode=><button type="button" key={mode} disabled={saving} aria-pressed={balanceDisposition===mode} onClick={()=>{setBalanceDisposition(mode);setConfirmedSnapshot('');}} className={'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 text-xs font-bold '+(balanceDisposition===mode?(mode==='settled'?'border-emerald-500/50 bg-emerald-500/10 text-emerald-200':'border-amber-500/50 bg-amber-500/10 text-amber-200'):'border-zinc-800 text-zinc-300')}>{mode==='settled'?<CheckCircle2 size={20} className="text-emerald-300"/>:<Clock3 size={20} className="text-amber-300"/>}{mode==='settled'?'Já foi pago':'Saldo em aberto'}</button>)}</div>}
      <label className="flex gap-3 py-1 text-xs leading-relaxed text-zinc-300"><input type="checkbox" checked={physicalConfirmed} disabled={saving||!disposition||Boolean(fixedShiftOpen)} onChange={e=>setConfirmedSnapshot(e.target.checked?settlementSnapshot:'')} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi os valores físicos do caixa{disposition==='settled'?' e a diferença já foi paga ou recebida':disposition==='carry_forward'?' e a diferença permanece pendente':''}. Esta confirmação não realiza pagamento automático.</label>
    </section>}
    {!existing&&<button disabled={saving||Boolean(existing)||simulatePending||pendingCollections.length>0||!canConfirmDisposition||Boolean(fixedShiftOpen)} onClick={confirm} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-3 py-2 text-center text-sm font-black text-zinc-950 disabled:bg-emerald-500/15 disabled:text-emerald-200/60"><ReceiptText size={17}/>{existing?'Acerto já registrado':saving?'Confirmando...':simulatePending?'Desative a simulação para confirmar':'Confirmar acerto'}</button>}
    <section className="grid grid-cols-2 gap-2" aria-label="Compartilhamento do acerto">
      <button type="button" disabled={copyBusy||simulatePending} aria-busy={copyBusy} onClick={copy} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-xs font-black text-zinc-200 disabled:opacity-40"><Copy size={16}/>{copyBusy?'Copiando...':'Copiar resumo'}</button>
      <button type="button" aria-label="Compartilhar acerto" disabled={imageBusy||simulatePending} onClick={()=>setShareOpen(true)} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-xs font-black text-emerald-300 disabled:opacity-40"><Send size={16}/>Compartilhar</button>
    </section>


    {pendingRemoval && <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/80 px-3 pb-[calc(var(--dfl-safe-bottom)+12px)] backdrop-blur-sm" onClick={()=>{if(!removalBusy)setPendingRemoval(null);}}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="dfl-adjust-remove-title" aria-describedby="dfl-adjust-remove-description" className="w-full max-w-md rounded-[24px] border border-zinc-700 bg-zinc-950 p-5 shadow-2xl" onClick={event=>event.stopPropagation()}>
        <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400"><Trash2 size={20}/></span><div className="min-w-0 flex-1"><h2 id="dfl-adjust-remove-title" className="text-base font-black text-zinc-100">Excluir este ajuste?</h2><p id="dfl-adjust-remove-description" className="mt-1 text-xs leading-relaxed text-zinc-400">{pendingRemoval.description} · R$ {money(pendingRemoval.amount)}. O histórico financeiro será preservado; este ajuste deixará de compor o acerto.</p></div></div>
        <div className="mt-5 grid grid-cols-2 gap-3"><button type="button" disabled={removalBusy} onClick={()=>setPendingRemoval(null)} className="min-h-12 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold text-zinc-200 disabled:opacity-50">Manter ajuste</button><button type="button" disabled={removalBusy} onClick={async()=>{if(!pendingRemoval||removalBusy)return;setRemovalBusy(true);try{await cancelMotoboyAdjustment(pendingRemoval.id);setPendingRemoval(null);toast.success('Ajuste excluído da prévia.');}catch(error){toast.error(error instanceof Error?error.message:'Falha ao excluir ajuste.');}finally{setRemovalBusy(false);}}} className="min-h-12 rounded-xl bg-red-500 px-3 text-xs font-black text-white disabled:opacity-50">{removalBusy?'Excluindo…':'Excluir ajuste'}</button></div>
      </div>
    </div>}

    {calendar&&<div className="fixed inset-0 z-50 flex items-end bg-black/75 p-3 backdrop-blur-sm" onClick={()=>setCalendar(false)}><div role="dialog" aria-modal="true" aria-label="Selecionar dia do acerto" className="max-h-[85dvh] w-full overflow-y-auto rounded-[30px] border border-zinc-800 bg-zinc-950 p-5 pb-[calc(var(--dfl-safe-bottom)+20px)]" onClick={e=>e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><button onClick={()=>setMonth(value=>new Date(value.getFullYear(),value.getMonth()-1,1))} className="date-button"><ChevronLeft/></button><p className="font-black first-letter:uppercase">{month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</p><button onClick={()=>setMonth(value=>new Date(value.getFullYear(),value.getMonth()+1,1))} className="date-button"><ChevronRight/></button></div><div className="grid grid-cols-7 text-center text-[10px] text-zinc-600">{['D','S','T','Q','Q','S','S'].map((label,index)=><span key={`${label}-${index}`}>{label}</span>)}</div><div className="mt-2 grid grid-cols-7 gap-1">{days.map(day=>{const key=operationalDateKey(day);return <button key={key} onClick={()=>{setDate(key);setCalendar(false)}} className={`aspect-square rounded-xl text-xs font-bold ${key===date?'bg-emerald-500 text-zinc-950':day.getMonth()===month.getMonth()?'text-zinc-300':'text-zinc-700'}`}>{day.getDate()}</button>})}</div><button onClick={()=>setCalendar(false)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-xs font-bold text-zinc-400"><X size={15}/>Fechar</button></div></div>}

    <style jsx>{`.date-button{display:flex;height:2.75rem;width:2.75rem;align-items:center;justify-content:center;border-radius:1rem;color:rgb(113 113 122)}.input{height:3rem;min-width:0;border-radius:1rem;border:1px solid rgb(39 39 42);background:rgb(24 24 27/.6);padding:0 .75rem;font-size:.75rem;outline:none}`}</style>
  </div>
}

const RECEIPT_GROUPS:Array<{id:string;title:string;match:(label:string)=>boolean}>=[
  {id:'composition',title:'Composição da diária',match:label=>/^(Custo bruto|Valor original|Líquido registrado|Abatimentos excedentes|Saldo anterior|Acréscimo ·|Abatimento ·|Ajustes)/.test(label)||/1 serviço na diária/.test(label)},
  {id:'cash',title:'Conferência de caixa',match:label=>/^(Recebido dos clientes|Troco registrado|Total dos pedidos em dinheiro|Devolvido à loja|Retido pelo motoboy|Diferença (a |calculada)|Conferência de caixa)/.test(label)},
  {id:'routes',title:'Rotas e serviços',match:label=>/^(Rotas registradas|Visitas registradas|Coletas incluídas|Serviços na regra)/.test(label)},
];
/** Recibo interno do acerto registrado: resultado primeiro, detalhes em seções recolhíveis. */
function RecordedReceipt({expense,motoboyName,date,rows,conferenceOpen,onToggleConference}:{expense:OperationalExpense;motoboyName:string;date:string;rows:Array<{label:string;value:string}>;conferenceOpen:boolean;onToggleConference:()=>void}){
  const name=expense.motoboy_name?.trim()||motoboyName;
  const hasNet=typeof expense.settlement_net_payable==='number';
  const headline=hasNet?expense.settlement_net_payable!:(expense.settlement_gross_amount??expense.amount);
  const legacy=typeof expense.settlement_gross_amount!=='number';
  const grouped=RECEIPT_GROUPS.map(group=>({...group,items:rows.filter(row=>group.match(row.label))}));
  const claimed=new Set(grouped.flatMap(group=>group.items));
  const integrity=rows.filter(row=>!claimed.has(row));
  const deductionsTotal=Array.isArray(expense.settlement_adjustments)?expense.settlement_adjustments.filter(item=>item.direction!=='addition'&&!(expense.settlement_included_collection_ids||[]).includes(item.id)).reduce((total,item)=>total+(Number.isFinite(item.amount)?item.amount:0),0):null;
  const services=[typeof expense.settlement_route_count==='number'?expense.settlement_route_count+(expense.settlement_route_count===1?' rota':' rotas'):'',typeof expense.settlement_delivery_count==='number'?expense.settlement_delivery_count+(expense.settlement_delivery_count===1?' visita':' visitas'):''].filter(Boolean).join(' · ');
  const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map((part:string)=>part[0]?.toUpperCase()).join('')||'M';
  const preview:Record<string,string>={composition:hasNet?'R$ '+money(headline):'',cash:expense.settlement_cash_conference_confirmed===true?'Caixa conferido':'',routes:services,integrity:'Registro protegido'};
  const sections=[...grouped.filter(group=>group.items.length),{id:'integrity',title:'Integridade do registro',items:integrity}];
  return <section aria-label="Valores registrados" className="space-y-3">
    <div className="flex items-center gap-3 px-1">
      <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-500/15 text-sm font-black text-emerald-300">{initials}</span>
      <div className="min-w-0 flex-1"><p className="truncate text-base font-black text-zinc-100">{name}</p><p className="truncate text-[11px] text-zinc-400">{date.split('-').reverse().join('/')}{services?' · '+services:''}</p></div>
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-black text-emerald-300"><ShieldCheck size={13}/>Registro protegido</span>
    </div>
    <div className="rounded-[24px] bg-emerald-500/[.08] p-4">
      <p className="text-[11px] font-black text-emerald-200">{legacy?'Acerto registrado · legado':hasNet?'Total líquido da diária':'Acerto registrado'}</p>
      <p className="mt-1 break-words text-[clamp(1.9rem,9vw,2.6rem)] font-black tabular-nums text-zinc-50">R$ {money(headline)}</p>
      {expense.settlement_balance_disposition==='carry_forward'&&<p className="mt-1 flex items-center gap-1.5 text-[12px] font-bold text-amber-300"><Clock3 size={14}/>Saldo levado em aberto</p>}
      {expense.settlement_balance_disposition==='settled'&&<p className="mt-1 flex items-center gap-1.5 text-[12px] font-bold text-emerald-300"><CheckCircle2 size={14}/>Quitação registrada</p>}
      {legacy?<p className="mt-2 text-[11px] text-zinc-400">Valor originalmente registrado, anterior à separação entre custo bruto, abatimentos e caixa; o histórico não foi recalculado.</p>:<div className="mt-3 grid grid-cols-2 gap-3 border-t border-emerald-500/15 pt-3"><div><p className="text-[11px] text-zinc-400">Diária bruta</p><p className="text-sm font-black tabular-nums text-zinc-100">R$ {money(expense.settlement_gross_amount as number)}</p></div>{deductionsTotal!==null&&<div><p className="text-[11px] text-zinc-400">Abatimentos</p><p className="text-sm font-black tabular-nums text-zinc-100">R$ {money(deductionsTotal)}</p></div>}</div>}
    </div>
    <div className="divide-y divide-zinc-800/70 overflow-hidden rounded-[22px] bg-zinc-900/45">
      {sections.map(section=><details key={section.id} className="group px-4" open={false}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3">{(()=>{const Icon=section.id==='composition'?Wallet:section.id==='cash'?Banknote:section.id==='routes'?RouteIcon:ShieldCheck;return <Icon size={18} className="shrink-0 text-zinc-400"/>;})()}<span className="flex-1 text-sm font-black text-zinc-100">{section.title}</span>{preview[section.id]&&<span className="text-[11px] font-bold text-zinc-400">{preview[section.id]}</span>}<ChevronRight size={16} className="text-zinc-500 transition-transform group-open:rotate-90"/></summary>
        <div className="space-y-2 pb-4">{section.items.map((row,index)=>row.value.length>24?<div key={index} className="space-y-0.5"><p className="text-xs text-zinc-500">{row.label}</p><p className="text-[13px] font-bold leading-snug text-zinc-200">{row.value}</p></div>:<Line key={index} label={row.label} value={row.value}/>)}{section.id==='integrity'&&<p className="pt-1 text-[11px] leading-relaxed text-zinc-500">Valores persistidos no acerto; campos ausentes não foram reconstruídos. Quitação registrada não comprova transferência bancária, e saldo transportado não comprova pendência atual nem pagamento posterior.</p>}</div>
      </details>)}
    </div>
    <button type="button" aria-expanded={conferenceOpen} onClick={onToggleConference} className="min-h-12 w-full rounded-2xl bg-zinc-900/60 text-xs font-black text-zinc-200">{conferenceOpen?'Recolher informações de rotas':'Consultar rotas'}</button>
  </section>;
}
function Line({label,value,strong=false}:{label:string;value:string;strong?:boolean}){return <div className="flex items-center justify-between gap-3"><span className={`text-xs ${strong?'font-black text-zinc-200':'text-zinc-500'}`}>{label}</span><span className={`${strong?'text-lg text-emerald-300':'text-sm text-zinc-300'} shrink-0 whitespace-nowrap font-black tabular-nums`}>{value}</span></div>}
export default function MotoboySettlementPage(){return <Suspense fallback={<p className="py-20 text-center text-zinc-500">Carregando...</p>}><Content/></Suspense>}
