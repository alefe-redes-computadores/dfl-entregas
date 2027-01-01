"use client";

import { PageHeader } from '@/components/layout/PageHeader';
import { CLIPBOARD_MANUAL_HINT, appendPasted, readClipboard } from '@/lib/native/clipboard';
import { PlatformImport } from '@/components/deliveries/form/PlatformImport';
import { amountBR } from '@/lib/format-money';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteInboxPanel } from "@/components/store/SiteInboxPanel";
import { siteInboxProjection } from "@/lib/operation/siteInboxPolicy";
import { ReservationAuditPanel } from "@/components/store/ReservationAuditPanel";
import { FutureRoutePlanPanel } from "@/components/store/FutureRoutePlanPanel";
import { SitePlanningPreview } from "@/components/store/SitePlanningPreview";
import { OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';
import { classifyInboxDrafts, inboxViewDrafts, openingInboxChannel, type InboxChannel, type InboxView } from '@/lib/operation/inboxPresentation';
import { searchInboxDrafts, inboxAttentionCounts, orderInboxByRisk } from '@/lib/operation/inbox-command-search';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { inboxContextSignals } from '@/lib/operation/contextual-signals';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import { enrichInboxDrafts, resolveInboxConflict } from '@/lib/operation/inboxEnrichment';
import { ImportOutcome } from '@/components/deliveries/form/ImportOutcome';
import type { ImportConflict } from '@/lib/operation/contextualImport';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {

  ClipboardPaste,
  Globe,
  Inbox,
  AlertTriangle,
  ChevronRight,
  RotateCcw,
  MessageCircle,
  ShoppingBag,
  FileText,
  ShieldCheck,
  Check,
  History,
  } from "lucide-react";
import { DeliveryOriginBadge, originAccent } from '@/components/deliveries/DeliveryOriginBadge';
import { DeliveryCreationRecovery } from '@/components/deliveries/DeliveryCreationRecovery';
import { InboxBatchSheet } from '@/components/deliveries/inbox/InboxBatchSheet';
import { InboxAnalyzedSheet } from '@/components/deliveries/inbox/InboxAnalyzedSheet';
import { InboxGuidedReview } from '@/components/deliveries/inbox/InboxGuidedReview';
import { useInboxBatchLaunch, draftLabel } from '@/hooks/useInboxBatchLaunch';
import { draftValue, inboxBatchSummary, inboxDraftForMode, planInboxLaunch, type InboxBatchResult, type InboxLaunchPlan } from '@/lib/operation/inboxBatch';
import { routeChoice } from '@/lib/operation/routeChoice';
import { dateKey, routeOperationalDateKey } from '@/lib/operational-time';
import { currentOpenShift } from '@/lib/operation/shift-context';
import { toast } from '@/lib/operational-toast';
import {withCurrentOperationalReturnTo,operationalBackTarget} from '@/lib/native/navigation';
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

import { useAppStore } from "@/store/useAppStore";
import { parseUniversalOrders } from '@/lib/operation/marketplace-text-parser';
import { knownOperationalNeighborhoods } from "@/lib/address-quality";
import {
  createInboxDraft,
  parseInboxMoney,
  confirmDistinctInboxDraft,
  dedupeInboxImport,
  describeInboxImport,
  reinterpretInboxDraft,
  flagRepeatedInboxDrafts,
  findInboxDuplicate,
  reconcileInboxDraftsWithDeliveries,
  loadAllInboxDrafts,
  recoverInterruptedInboxDrafts,
  persistInboxDraftChanges,
  type DeliveryInboxDraft,
  INBOX_HANDOFF_KEY,
} from "@/lib/delivery-inbox";
import { PremiumEmptyState } from '@/components/ui/premium/PremiumEmptyState';

const sourceMeta = {
  ifood: { label: "iFood", icon: ShoppingBag },
  food99: { label: "99Food", icon: ShoppingBag },
  keeta: { label: "Keeta", icon: ShoppingBag },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  loja: {label:'Loja',icon:Inbox},
  texto: { label: "Origem a confirmar", icon: FileText },
};

const sourceChannel = { ifood: 'ifood', food99: 'food99', keeta: 'keeta', whatsapp: 'whatsapp', loja: 'store', texto: 'unknown' } as const;
const modeLabel = { delivery: 'Entrega DFL', pickup: 'Retirada', counter: 'Balcão', external_delivery: 'Entrega da plataforma' } as const;
/** CI-R15-06: o que volta igual depois de um lançamento. Só a sessão do aparelho. */
const RESUME_KEY = 'dfl-inbox-resume';
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Cor semântica da origem escolhida (C11): reconhecer a plataforma sem ler. */
const importTone = {
  auto: 'bg-violet-500/20 text-violet-100',
  ifood: 'bg-red-500/20 text-red-200',
  food99: 'bg-amber-400/20 text-amber-200',
  keeta: 'bg-yellow-300/20 text-yellow-100',
} as const;

export default function DeliveryInboxPage() {
  const router = useRouter();
  const params = useSearchParams();
  // Escolha do operador ou do link vale; sem ela, a aba abre onde há trabalho (E11).
  const [channel,setChannel]=useState<InboxChannel|null>(()=>params.get('aba')==='manual'||params.get('q')?'manual':params.get('aba')==='site'||params.get('pedido')||params.get('historico')?'site':null);
  const focusedSiteOrder=params.get('pedido');
  useEffect(()=>{if(params.get('aba')==='site')setChannel('site');},[params]);
  const hasHydrated=useAppStore(state=>state.hasHydrated);
  const syncSettled=useAppStore(state=>state.syncSettled);
  const isSyncing=useAppStore(state=>state.isSyncing);
  const [waitedOut,setWaitedOut]=useState(false);
  // Sem sincronização em andamento nem concluída (sem rede, por exemplo), não esperar para sempre.
  useEffect(()=>{if(channel||isSyncing||!hasHydrated)return;const timer=window.setTimeout(()=>setWaitedOut(true),4000);return()=>window.clearTimeout(timer);},[channel,isSyncing,hasHydrated]);

  // CI-R15-06: voltar de um lançamento não é uma nova entrada; a escolha automática não se repete.
  const resume = useRef<{limit:number;scroll:number}>({limit:0,scroll:0});
  const [unselected,setUnselected] = useState<string[]>([]);
  useEffect(()=>{
    try{
      const raw=sessionStorage.getItem(RESUME_KEY); if(!raw)return;
      sessionStorage.removeItem(RESUME_KEY);
      const saved=JSON.parse(raw);
      if(saved.day!==dateKey(new Date())||Date.now()-saved.at>2*60*60*1000||params.get('aba')||params.get('q'))return;
      resume.current={limit:Number(saved.limit)||0,scroll:Number(saved.scroll)||0};
      if(saved.channel==='manual'||saved.channel==='site')setChannel(saved.channel);
      if(saved.view==='revisar'||saved.view==='prontos')setView(saved.view);
      setInboxSearch(String(saved.search||''));
      if(Array.isArray(saved.unselected))setUnselected(saved.unselected);
    }catch{ /* sem contexto salvo: abre como entrada nova */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  const customers = useAppStore((state) => state.customers);
  const deliveries = useAppStore((state) => state.deliveries);
  const siteBacklog = useMemo(()=>siteInboxProjection(deliveries),[deliveries]);
  useEffect(()=>{
    if(channel||!hasHydrated)return;
    const opening=openingInboxChannel({sitePending:siteBacklog.total,syncSettled,waitedOut});
    if(opening)setChannel(current=>current??opening);
  },[channel,hasHydrated,siteBacklog.total,syncSettled,waitedOut]);

  const today = dateKey(new Date());

  const [text, setText] = useState("");
  const [importSource,setImportSource] = useState<'auto'|'ifood'|'food99'|'keeta'>('auto');
  const [drafts, setDrafts] = useState<DeliveryInboxDraft[]>([]);
  const [processing, setProcessing] = useState(false);
  const importLock = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<InboxView>('todos');
  const [period,setPeriod]=useState<'all'|'today'|'yesterday'>('all');
  const filterDraft=useFilterDraft({view});
  const [storageFailed,setStorageFailed]=useState(false);
  const [inboxSearch,setInboxSearch] = useState(() => params.get('q')?.slice(0,110) || '');
  const [visibleLimit, setVisibleLimit] = useState(OPERATION_FIRST_BATCH);
  useEffect(() => setVisibleLimit(Math.max(OPERATION_FIRST_BATCH, resume.current.limit)), [view, today]);

  const neighborhoods = useMemo(
    () =>
      knownOperationalNeighborhoods(
        customers.flatMap((customer) => [
          customer.neighborhood,
          customer.address,
        ]),
      ),
    [customers],
  );

  const readDrafts = () => {
    try {
      const original = loadAllInboxDrafts();
      const recovered = recoverInterruptedInboxDrafts({version:1,dayKey:today,drafts:original}).drafts;
      persistInboxDraftChanges(original,recovered);
      setDrafts(recovered);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
      toast.error('Não foi possível conferir a Caixa.', {description:'Os dados originais foram preservados. Não recadastre pedidos até conferir.'});
    }
  };
  useEffect(() => {
    readDrafts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const persist = (list: DeliveryInboxDraft[]) => {
    if(storageFailed) throw Error('Caixa não conferida.');
    const next = flagRepeatedInboxDrafts(list);
    try {
      persistInboxDraftChanges(drafts,next);
      setDrafts(loadAllInboxDrafts());
    } catch(error) {
      readDrafts();
      throw error;
    }
  };

  // R199: reconciliar sem substituir um recibo de lançamento mais recente.
  useEffect(() => {
    if (!deliveries.length || !drafts.length || storageFailed) return;
    try {
      const current = loadAllInboxDrafts();
      const next = reconcileInboxDraftsWithDeliveries(current, deliveries);
      if (next === current) return;
      persistInboxDraftChanges(current,next);
      setDrafts(loadAllInboxDrafts());
    } catch { setStorageFailed(true); }
  }, [deliveries, drafts, storageFailed]);

  const yesterday=(()=>{const day=new Date();day.setDate(day.getDate()-1);return dateKey(day);})();
  const storeSettings = useAppStore((state) => state.storeSettings);
  const effectiveDrafts=useMemo(()=>drafts.map(draft=>inboxDraftForMode(draft,storeSettings.marketplaceDeliveryModes)),[drafts,storeSettings.marketplaceDeliveryModes]);
  const periodDrafts=useMemo(()=>effectiveDrafts.filter(draft=>period==='all'||draft.dayKey===(period==='today'?today:yesterday)),[effectiveDrafts,period,today,yesterday]);
  const pendingCount=useMemo(()=>classifyInboxDrafts(drafts).active.length,[drafts]);
  const { active, ready, review, launched, discarded } = useMemo(
    () => classifyInboxDrafts(periodDrafts), [periodDrafts],
  );
  const viewFilteredDrafts = useMemo(
    () => inboxViewDrafts({ active, ready, review, launched, discarded }, view),
    [active, ready, review, launched, discarded, view],
  );
  const deferredInboxSearch=useDeferredValue(inboxSearch);
  const filteredDrafts = useMemo(() => orderInboxByRisk(searchInboxDrafts(viewFilteredDrafts,deferredInboxSearch)), [viewFilteredDrafts,deferredInboxSearch]);
  const attentionCounts = useMemo(() => inboxAttentionCounts(active), [active]);
  const [blockedRepeats,setBlockedRepeats] = useState(0);
  useEffect(()=>setVisibleLimit(Math.max(OPERATION_FIRST_BATCH,resume.current.limit)),[inboxSearch]);
  const renderedDrafts = useMemo(
    () => filteredDrafts.slice(0, progressiveCount(filteredDrafts.length, visibleLimit)),
    [filteredDrafts, visibleLimit],
  );
  const knownCustomerNames = useMemo(() => customers.map((customer) => customer.name), [customers]);

  // Texto em lote trazido da tela de cadastro: entra no campo; a análise continua sendo um toque do operador.
  useEffect(() => {
    try { const handed = sessionStorage.getItem(INBOX_HANDOFF_KEY); if (handed) { setChannel('manual'); setText(current => current.trim() ? current : handed); sessionStorage.removeItem(INBOX_HANDOFF_KEY); } } catch { /* sem armazenamento: o operador cola de novo */ }
  }, []);

  // Com rascunhos salvos a lista vem primeiro; a importação aberta não se fecha sozinha.
  const [importOpen,setImportOpen]=useState(false);
  const [analyzedIds,setAnalyzedIds]=useState<string[]|null>(null);
  const [guidedReviewState,setGuidedReviewState]=useState<{ids:string[];startIndex:number}|null>(null);
  const [singleBatchIds,setSingleBatchIds]=useState<string[]|null>(null);
  const [historyOpen,setHistoryOpen]=useState(false);
  const processText = async () => {
    setImportOpen(true);
    // Lock synchronously: the native haptic awaits before React can disable the button.
    if (importLock.current) return;
    if (storageFailed) return;
    const raw = text.trim();

    if (!raw) {
      toast.error("Cole um ou mais pedidos primeiro.");
      return;
    }

    importLock.current = true;
    setProcessing(true);

    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      }

      const parsed = parseUniversalOrders(raw,importSource,{knownNeighborhoods:neighborhoods,knownCustomerNames});

      if (!parsed.length) {
        toast.error("Não consegui separar nenhum pedido.", {
          description:
            "O texto continua aqui para você ajustar sem perder nada.",
        });
        return;
      }

      const incoming = parsed.map((order, index) =>
        createInboxDraft(
          order.parsed,
          order.raw,
          today,
          deliveries,
          index,
          order.source,
        ),
      );

      // CI-R15-08: complemento de um pedido que já está na Caixa completa o rascunho.
      const merged = enrichInboxDrafts(incoming, drafts);
      const { unique, skipped } = dedupeInboxImport(merged.rest, merged.drafts);
      setBlockedRepeats(current=>current+skipped);

      if (merged.enriched || merged.diverged) {
        if (merged.enriched) toast.success(`${merged.enriched} ${merged.enriched === 1 ? 'pedido completado' : 'pedidos completados'} sem trocar o que já estava.`);
        if (merged.diverged) toast.warning(`${merged.diverged} ${merged.diverged === 1 ? 'pedido tem informação diferente' : 'pedidos têm informação diferente'}. Toque em Revisar.`);
        if (!unique.length) { persist(merged.drafts); setText(""); return; }
      }

      if (!unique.length) {
        toast.warning(
          "Esses itens já estão na Caixa de Entrada.",
        );
        return;
      }

      persist([...unique, ...merged.drafts]);
      setText("");
      setAnalyzedIds(unique.map((item) => item.id));

      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
      }

      toast.success(
        `${unique.length} ${
          unique.length === 1
            ? "rascunho criado"
            : "rascunhos criados"
        }.`,
        {
          description: describeInboxImport(unique, skipped),
          duration: 7000,
        },
      );
    } catch {
      toast.error('Não foi possível guardar os rascunhos.', {description:'O texto permanece disponível. Tente novamente antes de sair.'});
    } finally {
      importLock.current = false;
      setProcessing(false);
    }
  };

  const paste = async () => {
    const read = await readClipboard();
    if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
    if (read.state === 'unavailable') {
      toast.error('Não consegui ler a área de transferência.', { description: CLIPBOARD_MANUAL_HINT });
      textRef.current?.focus();
      return;
    }
    // Vários pedidos podem ser colados um após o outro sem perder os anteriores.
    const merged = appendPasted(text, read.text);
    if (merged.repeated) { toast.info('Este texto já está na caixa.'); return; }
    setText(merged.value);
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    toast.success(text.trim() ? 'Texto acrescentado abaixo. Agora toque em Analisar.' : 'Texto colado. Agora toque em Analisar.');
  };

  const reload = readDrafts;
  const batch = useInboxBatchLaunch(reload);
  const routes = useAppStore((state) => state.routes);
  const [reviewing,setReviewing] = useState(false);
  const [failures,setFailures] = useState<InboxBatchResult[]>([]);
  // Conferir uma tentativa antiga encerra o rascunho no armazenamento: reler.
  useEffect(()=>{if(!batch.progress)reload();},[batch.recovery.entries.length,batch.progress,today]);
  const plans = useMemo(()=>new Map(active.map(draft=>[draft.id,planInboxLaunch(draft,storeSettings.marketplaceDeliveryModes)])),[active,storeSettings.marketplaceDeliveryModes]);
  const eligible = active.filter(draft=>plans.get(draft.id)?.kind==='batch'&&!batch.uncertain.has(draft.id));
  const visibleEligible = filteredDrafts.filter(draft=>eligible.includes(draft));
  // INBOX-RES-15: seleção coletiva nunca inclui pedidos ocultos pelo filtro ou busca.
  const selected = storageFailed?[]:visibleEligible.filter(draft=>!unselected.includes(draft.id));
  const selectedValue = selected.reduce((sum,draft)=>sum+draftValue(draft),0);
  const allVisibleSelected = visibleEligible.length>0&&visibleEligible.every(draft=>!unselected.includes(draft.id));
  const toggle = (id:string) => setUnselected(current=>current.includes(id)?current.filter(item=>item!==id):[...current,id]);
  const toggleAll = () => setUnselected(current=>{const ids=visibleEligible.map(draft=>draft.id);return allVisibleSelected?[...new Set([...current,...ids])]:current.filter(id=>!ids.includes(id));});
  const batchDrafts = singleBatchIds
    ? active.filter(draft=>singleBatchIds.includes(draft.id)&&eligible.includes(draft))
    : selected;
  const shiftDay = currentOpenShift(storeSettings,new Date())?.date||today;
  const openRoutes = useMemo(()=>routes.filter(route=>route.status==='aberta'&&routeOperationalDateKey(route)===shiftDay).map(route=>routeChoice(route,deliveries)),[routes,deliveries,shiftDay]);
  const keepContext = () => {
    try{sessionStorage.setItem(RESUME_KEY,JSON.stringify({day:today,at:Date.now(),channel,view,search:inboxSearch,unselected,limit:visibleLimit,scroll:window.scrollY}));}
    catch{ /* sem armazenamento: volta como entrada nova */ }
  };
  useEffect(()=>{
    const target=resume.current.scroll;
    if(!target||channel!=='manual'||!drafts.length)return;
    resume.current.scroll=0;
    window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>window.scrollTo({top:target})));
  },[channel,drafts.length]);

  const launchSelected = async (orders:{id:string;routeId:string}[]) => {
    setFailures([]);
    const results = await batch.launch(today,orders.map(order=>({...order,dayKey:drafts.find(draft=>draft.id===order.id)?.dayKey||today})));
    if(!results.length)return;
    reload();
    setReviewing(false);
    setSingleBatchIds(null);
    const failed=results.filter(item=>!item.ok);
    setFailures(failed);
    const summary=inboxBatchSummary(results);
    toast[summary.tone](summary.title,failed.length?{description:'Os que falharam continuam na Caixa.'}:undefined);
  };

  const launch = (draft: DeliveryInboxDraft) => {
    if (storageFailed || draft.source==='texto'||draft.status === 'launching' || draft.status === 'launched' || draft.status === 'discarded') return;
    if (batch.uncertain.has(draft.id)) { toast.warning('Há uma tentativa sem confirmação.', {description:'Confira o quadro no topo antes de repetir.'}); return; }
    // Ultima verificacao local: o efeito de reconciliacao pode nao ter
    // renderizado ainda quando a entrega chegou da nuvem.
    const freshDuplicate = findInboxDuplicate(draft.parsed, useAppStore.getState().deliveries, draft.source, draft.distinctFrom, draft.dayKey);
    if (freshDuplicate && !draft.duplicateDeliveryId) {
      persist(drafts.map((item) => item.id === draft.id ? {
        ...item, status: 'review' as const,
        duplicateDeliveryId: freshDuplicate.id,
        duplicateReason: freshDuplicate.reason,
        duplicateWeak: freshDuplicate.weak,
        updatedAt: new Date().toISOString(),
      } : item));
      toast.warning('Pedido ja lancado. Revise antes de continuar.', { description: freshDuplicate.reason });
      return;
    }
    if (draft.duplicateDeliveryId) {
      toast.warning("Possível duplicado bloqueado.", {
        description: draft.duplicateReason,
      });
      return;
    }

    persist(
      drafts.map((item) =>
        item.id === draft.id
          ? { ...item, status: "launching" as const }
          : item,
      ),
    );

    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({
        style: ImpactStyle.Medium,
      }).catch(() => undefined);
    }

    keepContext();
    router.push(
      withCurrentOperationalReturnTo(`/entregas/nova?inboxDraft=${encodeURIComponent(draft.id)}&inboxDay=${encodeURIComponent(draft.dayKey)}`,true),
    );
  };

  const discard = (id: string) => {
    const before = drafts;

    persist(
      drafts.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "discarded" as const,
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
    );

    toast.info("Rascunho descartado.", {
      action: {
        label: "Desfazer",
        onClick: () => { try { const fresh=loadAllInboxDrafts(); const original=before.find(item=>item.id===id); const discarded=fresh.find(item=>item.id===id); if(original&&discarded?.status==='discarded'){persistInboxDraftChanges(fresh,fresh.map(item=>item.id===id?{...original,updatedAt:new Date().toISOString()}:item));reload();} } catch {toast.error('Não foi possível desfazer. Confira a Caixa.');} },
      },
    });
  };

  const restore = (id: string) => {
    persist(
      drafts.map((item) =>
        item.id === id
          ? {
              ...item,
              status:
                item.missingFields.length > 0 ||
                Boolean(item.importConflicts?.length) ||
                item.duplicateDeliveryId
                  ? ("review" as const)
                  : ("ready" as const),
            }
          : item,
      ),
    );
  };

  return (
    <main className="min-h-dvh bg-zinc-950 pb-28 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-zinc-950/92 px-0.5 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="mx-auto max-w-2xl">
          <PageHeader bare title="Caixa de Entrada" subtitle="Organize, confira e lance seus pedidos." to="/loja" onBack={() => router.replace(operationalBackTarget(window.location.pathname,window.location.search)||"/loja")} globalSearch={false}/>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-3 pt-3">
        <nav aria-label="Fontes da Caixa de Entrada" className="grid grid-cols-2 gap-2">
          {([['site','Site',Globe,siteBacklog.total,'bg-blue-600'],['manual','Importar',ClipboardPaste,pendingCount,'bg-teal-700']] as const).map(([key,label,Icon,count,tone])=><button key={key} type="button" onClick={()=>setChannel(key)} aria-pressed={channel===key} aria-label={count?`${label}, ${count} ${count===1?'pendente':'pendentes'}`:label}
            className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl text-sm font-bold ${channel===key?tone+' text-white':'bg-white/[.05] text-zinc-400'}`}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true"/>{label}<span className="tabular-nums text-xs">{count}</span></button>)}
        </nav>
        {!channel&&<p role="status" className="px-1 text-xs text-zinc-400">Conferindo pedidos do Site…</p>}

        <ContextualAssistantCard scope="caixa de entrada" signals={inboxContextSignals({siteReady:siteBacklog.ready,siteReview:siteBacklog.review,siteCommercial:siteBacklog.commercial,manualReview:channel!=='site'?0:attentionCounts.review,manualDuplicates:channel!=='site'?0:attentionCounts.duplicates,manualReady:channel!=='site'?0:attentionCounts.ready})}
          onAction={target=>{if(target==='site'){setChannel('site');}else if(target==='manual-review'){setChannel('manual');setView('revisar');}else if(target==='manual-ready'){setChannel('manual');setView('prontos');}}} />

        {!channel?null:channel==='site'?<>
          {/* O pedido que pede ação vem primeiro; prévia e reservas são consulta. */}
          <div className="space-y-3"><SiteInboxPanel focusedId={focusedSiteOrder} openHistoryOnLoad={params.get('historico')==='1'}/><SitePlanningPreview /><FutureRoutePlanPanel/><ReservationAuditPanel/></div></>:<div className="space-y-4">
        {(importOpen||active.length===0||text.trim())?<PlatformImport origin={importSource==='auto'?'loja':importSource} text={text} onText={setText} onPaste={paste} onRead={processText} inputRef={textRef} rows={4}
          label="Texto dos pedidos" pasteLabel="Colar" placeholder="Cole um ou vários pedidos..."
          actionTone="bg-teal-600 text-white" actionLabel={processing ? 'Analisando...' : 'Analisar pedidos'} actionDisabled={processing || storageFailed || !text.trim()}
          hint={importSource==='keeta'?'Keeta: confirme número, cliente, valor e bebidas. O modo de entrega será escolhido no cadastro.':importSource==='auto'?'iFood, 99Food, Keeta ou WhatsApp. A origem é reconhecida pelo texto.':'O texto é lido como o canal escolhido.'}
          note="Revise antes de lançar. Nenhum pedido será efetivado automaticamente."
          selector={<div role="group" aria-label="Plataforma de origem do texto" className="grid grid-cols-4 gap-1 rounded-2xl bg-zinc-950/60 p-1">
            {([['auto','Auto'],['ifood','iFood'],['food99','99Food'],['keeta','Keeta']] as const).map(([key,name])=><button key={key} type="button" aria-pressed={importSource===key} onClick={()=>setImportSource(key)} className={`min-h-11 rounded-xl text-[11px] font-bold ${importSource===key?importTone[key]:'text-zinc-400'}`}>{name}</button>)}
          </div>} />:<div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-base font-bold text-zinc-50">Pedidos salvos</h2>
            <div className="flex items-center gap-2">
              <span className="text-xs tabular-nums text-zinc-400">{active.length} {active.length===1?'pendente':'pendentes'}</span>
              <button type="button" onClick={()=>setImportOpen(true)} className="min-h-11 rounded-xl px-2.5 text-xs font-bold text-teal-300">Importar</button>
            </div>
          </div>}
        {storageFailed&&<section role="alert" className="rounded-2xl border border-amber-500/30 p-3 text-xs text-amber-200">Não foi possível conferir os dados salvos. Não recadastre pedidos. <button type="button" onClick={reload} className="min-h-11 font-bold underline">Conferir novamente</button></section>}
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Período dos rascunhos" className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-xl bg-zinc-950/60 p-1">
            {([['all','Todas as datas'],['today','Hoje'],['yesterday','Ontem']] as const).map(([key,label])=><button key={key} type="button" aria-pressed={period===key} onClick={()=>setPeriod(key)} className={`min-h-11 rounded-lg px-1 text-xs font-semibold ${period===key?'bg-violet-500/20 text-violet-200':'text-zinc-400'}`}>{label}</button>)}
          </div>
          <button
            type="button"
            aria-label="Ver histórico de descartados e lançados"
            aria-expanded={historyOpen}
            onClick={()=>{setHistoryOpen(current=>!current);}}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${historyOpen?'border-teal-500/40 bg-teal-500/15 text-teal-200':'border-zinc-800 bg-zinc-900/60 text-zinc-400'}`}
          >
            <History size={18} aria-hidden="true"/>
          </button>
        </div>
        {period!=='all'&&pendingCount>active.length&&<p className="px-1 text-xs text-zinc-400">{pendingCount-active.length} {pendingCount-active.length===1?'pendente':'pendentes'} fora do período</p>}
        {!batch.progress&&<DeliveryCreationRecovery recovery={batch.recovery} busy={false}/>}
        {failures.length>0&&<section role="alert" aria-label="Pedidos não lançados" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.06] p-3 text-xs">
          <p className="font-bold text-amber-200">Não lançados · continuam na Caixa</p>
          <ul className="mt-1 space-y-1 text-zinc-300">{failures.map(item=><li key={item.id} className="break-words"><b>{item.label}</b>: {item.reason}</li>)}</ul>
        </section>}
        {/* D03: Pedidos salvos — resumo 2 colunas + ações diretas */}
        {(active.length>0||blockedRepeats>0)&&<section aria-label="Triagem de pedidos importados" className="space-y-2.5 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={()=>setView(view==='prontos'?'todos':'prontos')} className={`rounded-xl border px-3 py-2.5 text-left ${view==='prontos'?'border-emerald-400/50 bg-emerald-500/15':'border-emerald-500/20 bg-emerald-500/[.06]'}`}>
              <p className="text-lg font-bold tabular-nums text-emerald-300">{ready.length}</p>
              <p className="text-[11px] font-medium text-emerald-200/90">Prontos para confirmar</p>
            </button>
            <button type="button" onClick={()=>setView(view==='revisar'?'todos':'revisar')} className={`rounded-xl border px-3 py-2.5 text-left ${view==='revisar'?'border-amber-400/50 bg-amber-500/15':'border-amber-500/20 bg-amber-500/[.06]'}`}>
              <p className="text-lg font-bold tabular-nums text-amber-300">{review.length}</p>
              <p className="text-[11px] font-medium text-amber-200/90">Precisam de revisão</p>
            </button>
          </div>
          <dl className="flex items-baseline justify-between gap-3 px-0.5 text-xs text-zinc-400">
            <div className="flex items-baseline gap-1.5"><dt>Selecionados</dt><dd className="text-sm font-bold tabular-nums text-zinc-50">{selected.length}</dd></div>
            <div className="flex items-baseline gap-1.5"><dt>Valor selecionado</dt><dd className="text-sm font-bold tabular-nums text-zinc-50">{money(selectedValue)}</dd></div>
          </dl>
          <div className="flex flex-col gap-2">
            {selected.length>0&&<button type="button" onClick={()=>{setSingleBatchIds(null);setReviewing(true);}} className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-teal-600 text-sm font-bold text-white active:scale-[.98]">
              Conferir e confirmar {selected.length} {selected.length===1?'pedido':'pedidos'}
            </button>}
            {review.length>0&&<button type="button" onClick={()=>setGuidedReviewState({ids:review.map(item=>item.id),startIndex:0})} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/[.08] text-xs font-bold text-amber-200">
              Revisar {review.length} {review.length===1?'pendência':'pendências'} <ChevronRight size={14} aria-hidden="true"/>
            </button>}
          </div>
          {attentionCounts.duplicates+blockedRepeats>0&&<p className="text-[11px] font-bold text-red-300">{attentionCounts.duplicates+blockedRepeats} {attentionCounts.duplicates+blockedRepeats===1?'repetido':'repetidos'}{blockedRepeats>0?` · ${blockedRepeats} barrado${blockedRepeats===1?'':'s'} na análise`:''}</p>}
        </section>}

        {active.length>0&&<div className="flex gap-2">
          <input type="search" aria-label="Buscar rascunhos por cliente pedido ou endereco" value={inboxSearch}
            onChange={event=>setInboxSearch(event.target.value)}
            placeholder="Buscar cliente ou pedido"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 text-sm text-zinc-100 outline-none focus:border-teal-500/50"/>
          <FilterTrigger count={Number(view!=='todos')} onClick={filterDraft.begin}/>
        </div>}

        {launched.length > 0 && (
          <p role="status" className="px-1 text-[11px] font-semibold text-zinc-400">
            {launched.length} {launched.length === 1 ? 'pedido lançado' : 'pedidos lançados'} no período
          </p>
        )}

        {(visibleEligible.length>1||view!=='todos')&&<div className="flex min-h-11 items-center justify-between gap-2 px-1">
          {visibleEligible.length>1?<button type="button" role="checkbox" aria-checked={allVisibleSelected} onClick={toggleAll} className="flex min-h-11 items-center gap-2 text-xs font-bold text-teal-300">
            <SelectionMark checked={allVisibleSelected}/>Selecionar todos ({visibleEligible.length})</button>:<span/>}
          {view!=='todos'&&<button type="button" onClick={()=>setView('todos')} className="min-h-11 text-xs font-bold text-sky-300">{view==='revisar'?'A revisar':'Prontos'} · ver todos</button>}
        </div>}
        {filterDraft.open&&<FilterSheet title="Filtrar rascunhos da Caixa de Entrada" onClose={filterDraft.cancel}>        <nav aria-label="Filtrar rascunhos da Caixa de Entrada" className="grid grid-cols-3 gap-2">
          {([
            ['todos', 'Todos', active.length],
            ['revisar', 'Revisar', review.length],
            ['prontos', 'Prontos', ready.length],
          ] as const).map(([key, label, count]) => (
            <button key={key} type="button" aria-pressed={filterDraft.value.view === key}
              onClick={() => filterDraft.patch({view:key})}
              className={`min-h-11 rounded-xl border px-1.5 text-[11px] font-black tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${filterDraft.value.view === key ? 'border-sky-500/40 bg-sky-500/10 text-sky-200' : 'border-zinc-800 bg-zinc-900/40 text-zinc-400'}`}>
              {label} <span className="opacity-70">{count}</span>
            </button>
          ))}
        </nav>

<div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({view:'todos'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>setView(next.view))} className="min-h-11 rounded-xl bg-violet-500 text-xs font-black text-white">Aplicar</button></div></FilterSheet>}
        {filteredDrafts.length === 0 ? (
          <PremiumEmptyState
            icon={<Inbox size={20} />}
            title={storageFailed ? 'Conferência pendente' : active.length === 0 && !pendingCount ? (launched.length ? 'Importação concluída' : 'Tudo em dia') : 'Nada nesta seleção'}
            description={active.length === 0
              ? 'Nenhum pedido aguardando revisão.'
              : 'Use Todas as datas ou limpe os filtros para consultar os demais pedidos.'}
          />
        ) : (
          <section className="space-y-2">
            {filteredDrafts.length>renderedDrafts.length&&<p role="status" className="px-1 text-[11px] text-zinc-500">
              Exibindo {renderedDrafts.length} de {filteredDrafts.length} rascunhos nesta seleção
            </p>}
            {renderedDrafts.map((draft) => (
              <DraftCard
                key={draft.id}
                draft={draft}
                plan={plans.get(draft.id)}
                uncertain={batch.uncertain.has(draft.id)}
                selected={!unselected.includes(draft.id)}
                onToggle={() => toggle(draft.id)}
                onLaunch={() => launch(draft)}
                onDirectConfirm={() => {
                  setSingleBatchIds([draft.id]);
                  setReviewing(true);
                }}
                onGuidedReview={() => {
                  const list = review.some(item => item.id === draft.id) ? review : [draft];
                  const idx = Math.max(0, list.findIndex(item => item.id === draft.id));
                  setGuidedReviewState({ ids: list.map(item => item.id), startIndex: idx });
                }}
                onSource={(source)=>{
                   const interpreted=parseUniversalOrders(draft.rawText,source,{knownNeighborhoods:neighborhoods,knownCustomerNames});
                   if(interpreted.length!==1||interpreted[0].source!==source){toast.warning('Confira a origem e o texto original antes de continuar.');return;}
                   const revised=createInboxDraft(interpreted[0].parsed,draft.rawText,draft.dayKey,deliveries,0,source);
                   try{persist(drafts.map(item=>item.id===draft.id?reinterpretInboxDraft(item,revised):item));}
                   catch{toast.error('Não foi possível guardar a revisão. O rascunho anterior foi preservado.');}
                 }}
                onDiscard={() => discard(draft.id)}
                onResolve={(conflict,use)=>{
                  try{persist(drafts.map(item=>item.id===draft.id?resolveInboxConflict(item,conflict,use):item));}
                  catch{toast.error('Não foi possível guardar a escolha. O rascunho anterior foi preservado.');}
                }}
                onDistinct={() => {
                  try{persist(drafts.map(item=>item.id===draft.id?confirmDistinctInboxDraft(item):item));}
                  catch{toast.error('Não foi possível guardar a revisão. O rascunho anterior foi preservado.');}
                }}
              />
            ))}
            {filteredDrafts.length > renderedDrafts.length && (
              <button type="button" className="flex min-h-11 w-full items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/[.06] px-4 text-xs font-bold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
                onClick={() => setVisibleLimit((current) => nextProgressiveCount(filteredDrafts.length, current))}>
                Mostrar mais {Math.min(OPERATION_FIRST_BATCH, filteredDrafts.length - renderedDrafts.length)} de {filteredDrafts.length}
              </button>
            )}
          </section>
        )}

        {(discarded.length > 0 || historyOpen) && (
          <details open={historyOpen} onToggle={(event)=>setHistoryOpen(event.currentTarget.open)} className="rounded-2xl border border-zinc-800/80 bg-zinc-900/35 p-3">
            <summary className="cursor-pointer text-xs font-bold text-zinc-400">
              Descartados no período ({discarded.length})
            </summary>

            {discarded.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">Nenhum rascunho descartado neste período.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {discarded.map((draft) => {
                  const val = draftValue(draft);
                  const orderTag = draft.parsed.orderId ? `#${draft.parsed.orderId}` : '';
                  const identity = [sourceMeta[draft.source].label, orderTag, draft.dayKey].filter(Boolean).join(' · ');
                  return (
                    <div
                      key={draft.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-white/[.06] bg-zinc-950/90 p-3 text-left"
                    >
                      <DeliveryOriginBadge channel={sourceChannel[draft.source]} size="compact" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-zinc-200">
                          {draft.parsed.customerName || draft.parsed.address || 'Rascunho'}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {identity}{val > 0 ? ` · ${money(val)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => restore(draft.id)}
                        className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-zinc-700 px-2.5 text-[11px] font-bold text-teal-300"
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        Restaurar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </details>
        )}
        {selected.length>0&&<div data-batch-bar className="sticky bottom-[82px] z-30 space-y-1 bg-zinc-950/95 pt-2 backdrop-blur">
          <button type="button" onClick={()=>{setSingleBatchIds(null);setReviewing(true);}} className="min-h-12 w-full rounded-2xl bg-teal-600 text-sm font-bold text-white active:scale-[.98]">Lançar selecionados ({selected.length})</button>
          <p className="pb-1 text-center text-[11px] text-zinc-500">Confirmação individual continua disponível</p>
        </div>}
        {analyzedIds&&<InboxAnalyzedSheet
          drafts={effectiveDrafts.filter(draft=>analyzedIds.includes(draft.id)&&draft.status!=='launched'&&draft.status!=='discarded')}
          modes={storeSettings.marketplaceDeliveryModes}
          uncertainIds={batch.uncertain}
          onClose={()=>setAnalyzedIds(null)}
          onGuidedReview={(reviewDrafts)=>{
            setAnalyzedIds(null);
            setGuidedReviewState({ids:reviewDrafts.map(item=>item.id),startIndex:0});
          }}
          onConfirmSelected={(selectedIds)=>{
            setAnalyzedIds(null);
            setSingleBatchIds(selectedIds);
            setReviewing(true);
          }}
        />}
        {guidedReviewState&&<InboxGuidedReview
          drafts={guidedReviewState.ids.map(id=>effectiveDrafts.find(item=>item.id===id)).filter((item):item is DeliveryInboxDraft=>Boolean(item))}
          startIndex={guidedReviewState.startIndex}
          modes={storeSettings.marketplaceDeliveryModes}
          onClose={()=>setGuidedReviewState(null)}
          onOpenFull={(draft)=>{
            setGuidedReviewState(null);
            launch(draft);
          }}
          onSave={(updated)=>{
            try{
              persist(drafts.map(item=>item.id===updated.id?updated:item));
              toast.success('Revisão salva no rascunho.');
            }catch{
              toast.error('Não foi possível salvar a revisão. O rascunho anterior foi preservado.');
            }
          }}
        />}
        {reviewing&&<InboxBatchSheet today={today} progress={batch.progress} routes={openRoutes} onClose={()=>{setReviewing(false);setSingleBatchIds(null);}} onConfirm={orders=>void launchSelected(orders)}
          onCreateRoute={()=>{keepContext();router.push(withCurrentOperationalReturnTo('/rotas/nova',true));}}
          items={batchDrafts.map(draft=>({id:draft.id,label:draftLabel(draft),channel:sourceChannel[draft.source],mode:plans.get(draft.id)!.mode,value:draftValue(draft),destination:draft.parsed.address||'',dayKey:draft.dayKey}))}/>}
        </div>}
      </div>
    </main>
  );
}

function SelectionMark({checked}:{checked:boolean}){
  return <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${checked?'border-emerald-400 bg-emerald-500 text-zinc-950':'border-zinc-600'}`}>{checked&&<Check size={14} strokeWidth={3}/>}</span>;
}

/** CI-R15-04 / D03: cartão compacto; confirmação direta para prontos e revisão guiada para pendentes. */
function DraftCard({
  draft,plan,uncertain,selected,onToggle,
  onLaunch,onDirectConfirm,onGuidedReview,
  onDiscard,onSource,onDistinct,onResolve,
}: {
  draft: DeliveryInboxDraft;
  plan?: InboxLaunchPlan;
  uncertain: boolean;
  selected: boolean;
  onToggle: () => void;
  onLaunch: () => void;
  onDirectConfirm: () => void;
  onGuidedReview: () => void;
  onDiscard: () => void;
  onSource:(source:DeliveryInboxDraft['source'])=>void;
  onDistinct:()=>void;
  onResolve:(conflict:ImportConflict,use:boolean)=>void;
}) {
  const [open,setOpen]=useState(false);
  const meta = sourceMeta[draft.source];
  const channel = sourceChannel[draft.source];
  const duplicate = Boolean(
    draft.duplicateDeliveryId,
  );
  const conflicts = draft.importConflicts || [];
  const needsReview =
    draft.missingFields.length > 0 || conflicts.length > 0;
  const launching = draft.status === 'launching';
  const batchable = plan?.kind === 'batch' && !uncertain;
  const name = draft.parsed.customerName || "Cliente não identificado";
  const price = draft.parsed.customerCharge || draft.parsed.value;
  const number = draft.parsed.orderId ? `#${draft.parsed.orderId}` : meta.label;
  const change = parseInboxMoney(draft.parsed.changeFor) - parseInboxMoney(draft.parsed.customerCharge);
  const state = launching ? 'Aguardando retorno' : uncertain ? 'Sem confirmação' : duplicate ? 'Possível duplicado'
    : draft.source === 'texto' ? 'Origem a confirmar' : needsReview ? 'Revisar pedido' : 'Conferido';
  const good = state === 'Conferido';
  const paymentUncertain = !!draft.parsed.paymentReview || (plan?.mode==='external_delivery' && !!draft.parsed.changeFor);
  const paymentSummary = plan&&!draft.parsed.financialReview&&price
    ? paymentUncertain?'Pagamento a confirmar':plan.mode==='external_delivery'?'Pago pela plataforma · a cobrar R$ 0,00':draft.parsed.isPaid?'Pago · a cobrar R$ 0,00':'A cobrar R$ '+price
    : null;
  const compactMode = plan?.mode==='external_delivery'&&!paymentUncertain&&paymentSummary?'Plataforma · pago':plan?modeLabel[plan.mode]:null;

  return (
    <article data-inbox-card={draft.id} className={`rounded-2xl border border-l-[3px] py-2 pl-3 pr-2 ${duplicate?'border-red-500/25 bg-red-500/[.06]':good?'border-zinc-800/80 bg-white/[.04]':'border-amber-500/30 bg-amber-500/[.06]'}`} style={{borderLeftColor:originAccent(channel)}}>
      <div className="flex items-start gap-2.5">
        <DeliveryOriginBadge channel={channel} size="compact"/>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold text-zinc-50">{name}</h3>
          <p className="truncate text-xs text-zinc-400">{number} · {draft.parsed.address || (plan&&plan.mode!=='delivery'?modeLabel[plan.mode]:'Destino não informado')}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
            {good&&<Check size={12} strokeWidth={3} className="shrink-0 text-emerald-400" aria-hidden="true"/>}
            <span className={good?'text-emerald-300':duplicate?'text-red-300':'text-amber-300'}>{state}</span>
            {compactMode&&<span className="whitespace-nowrap text-zinc-500">{compactMode}</span>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {price && !draft.parsed.financialReview
            ? <p className="text-sm font-bold tabular-nums text-zinc-50"><span className="sr-only">{'Valor identificado'}: </span>R$ {price}</p>
            : <p className="text-[11px] font-semibold text-amber-300">{draft.parsed.financialReview ? 'Valor a confirmar' : 'Valor não identificado'}</p>}
          {batchable&&<button type="button" role="checkbox" aria-checked={selected} aria-label={`Selecionar ${name}`} onClick={onToggle} className="-mr-1 ml-auto grid h-11 w-11 place-items-center"><SelectionMark checked={selected}/></button>}
        </div>
      </div>

      {(duplicate || needsReview) && (
        <p className={`mt-1 flex gap-1.5 text-[11px] ${duplicate?'text-red-300':'text-amber-300'}`}>
          {duplicate ? <ShieldCheck size={13} className="mt-px shrink-0"/> : <AlertTriangle size={13} className="mt-px shrink-0"/>}
          <span>{duplicate ? draft.duplicateReason : draft.missingFields.length ? `Falta revisar: ${draft.missingFields.join(", ")}.` : 'Um texto complementar trouxe informação diferente.'}</span>
        </p>
      )}
      {conflicts.length>0&&<div className="mt-1"><ImportOutcome plan={{write:{},clear:[],added:[],preserved:[],conflicts}} pending={[]} summary={false}
        onKeep={conflict=>onResolve(conflict,false)} onUse={(key,value)=>{const conflict=conflicts.find(item=>item.key===key&&item.incoming===value);if(conflict)onResolve(conflict,true);}}/></div>}
      {good&&plan?.kind==='individual'&&<p className="mt-1 text-[11px] text-zinc-400">{plan.reason}: lance individualmente.</p>}

      {draft.source==='texto'&&<div className="mt-2 space-y-2"><p className="text-xs text-zinc-400">Confirme a origem comercial antes de lançar.</p><div className="grid grid-cols-3 gap-2">{(['ifood','food99','keeta','whatsapp','loja'] as const).map(source=><button key={source} type="button" onClick={()=>onSource(source)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">{sourceMeta[source].label}</button>)}</div></div>}
      {duplicate && draft.duplicateWeak && (
        <button type="button" onClick={onDistinct} className="mt-2 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200">
          É outro pedido
        </button>
      )}

      {open&&<div data-draft-detail className="mt-2 space-y-1 border-t border-white/[.07] pt-2 text-xs text-zinc-300">
        {draft.parsed.address&&<p className="break-words">{draft.parsed.address}</p>}
        {draft.source==='ifood'&&draft.parsed.ifoodId&&<p>ID {draft.parsed.ifoodId}</p>}
        {paymentSummary&&<p className="font-semibold">{paymentSummary}</p>}
        {draft.parsed.changeFor&&<p className="text-amber-200">Troco para R$ {draft.parsed.changeFor}{change>0&&parseInboxMoney(draft.parsed.customerCharge)>0?` · devolver R$ ${amountBR(change)}`:''}</p>}
        <p className="whitespace-pre-wrap break-words text-zinc-400"><span className="block font-bold text-zinc-300">Texto original</span>{draft.rawText}</p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" onClick={onLaunch} disabled={duplicate || launching || uncertain || draft.source==='texto'} className="min-h-11 text-xs font-bold text-teal-300 disabled:text-zinc-600">Abrir cadastro completo</button>
          <button type="button" onClick={onDiscard} className="min-h-11 text-xs font-bold text-red-300">Descartar rascunho</button>
        </div>
      </div>}

      <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/[.07] pt-1">
        <button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="min-h-11 px-1 text-xs font-semibold text-zinc-400">{open?'Fechar':'Editar dados'}</button>
        {batchable ? (
          <button
            type="button"
            onClick={onDirectConfirm}
            disabled={duplicate || launching || uncertain || draft.source==='texto'}
            className="flex min-h-11 items-center gap-1 px-1 text-xs font-bold text-teal-300 disabled:text-zinc-600"
          >
            Confirmar pedido
            <ChevronRight size={14} aria-hidden="true"/>
          </button>
        ) : needsReview ? (
          <button
            type="button"
            onClick={onGuidedReview}
            disabled={duplicate || launching || uncertain}
            className="flex min-h-11 items-center gap-1 px-1 text-xs font-bold text-amber-300 disabled:text-zinc-600"
          >
            Revisar pendência
            <ChevronRight size={14} aria-hidden="true"/>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLaunch}
            disabled={duplicate || launching || uncertain || draft.source==='texto'}
            className="flex min-h-11 items-center gap-1 px-1 text-xs font-bold text-emerald-300 disabled:text-zinc-600"
          >
            {launching ? 'Aguardando retorno' : 'Confirmar pedido'}
            <ChevronRight size={14} aria-hidden="true"/>
          </button>
        )}
      </div>
    </article>
  );
}
