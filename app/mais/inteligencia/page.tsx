'use client';
import { openRouteSummary } from '@/lib/operation/open-routes';
import { useEffect, useMemo, useState } from 'react';
import { OperationalRadar } from '@/components/home/OperationalRadar';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { readAccordionFlag, writeAccordionFlag, readVisualChoice, writeVisualChoice, readVisualLimit, writeVisualLimit } from '@/lib/operation/visual-session';
import { PageHeader } from '@/components/layout/PageHeader';
import { RelationalEvidence } from '@/components/diagnostics/RelationalEvidence';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Boxes, CheckCircle2, ChevronRight, ClipboardList, MapPin, Route, Search, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { isOperationalCustomer,buildCustomerStatsIndex } from '@/lib/customer-analytics';
import { buildCustomerIntelligence } from '@/lib/customer-intelligence';
import { dateKey } from '@/lib/operational-time';
import { auditNeighborhoods } from '@/lib/operation/neighborhood-intelligence';
import { customerPaymentGuidance } from '@/lib/operation/customer-payment-guidance';
import type { Delivery } from '@/types';
import { r73IntelligencePulse } from '@/lib/operation/r73-intelligence-pulse';
import { PremiumEmptyState } from '@/components/ui/premium';
import { Segmented } from '@/components/ui/premium/Segmented';
import { IntelligencePeriodHighlight } from '@/components/assistant/IntelligencePeriodHighlight';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { ligeiroDomain } from '@/components/assistant/domain-identity';
import { ligeiroAttention } from '@/lib/operation/ligeiro-attention';
import { searchAssistantSnapshotPremium } from '@/lib/operation/assistant-search-premium';

type Area='resumo'|'clientes'|'dados'|'operacao';
const tabs:readonly {id:Area;label:string}[]=[{id:'resumo',label:'Panorama'},{id:'clientes',label:'Clientes'},{id:'dados',label:'Dados'},{id:'operacao',label:'Operação'}];

export default function IntelligenceHub(){
  const router=useRouter();
  const user=useAppStore(s=>s.user);
  const privacy=useAppStore(s=>s.isPrivacyMode);
  const customers=useAppStore(s=>s.customers);
  const deliveries=useAppStore(s=>s.deliveries);
  const routes=useAppStore(s=>s.routes);
  const stock=useAppStore(s=>s.stockProducts);
  const motoboys=useAppStore(s=>s.motoboys);
  const movements=useAppStore(s=>s.stockMovements);
  // Mesmo motor da busca: cada item some sozinho quando o fato deixa de existir.
  const supplies=useAppStore(s=>s.stockSupplies);
  const attention=useMemo(()=>ligeiroAttention({deliveries,routes,products:stock,motoboys,movements,supplies,dateKey:dateKey(new Date())}),[deliveries,routes,stock,motoboys,movements,supplies]);
  const [active,setActive]=useState<Area>('resumo');
  const [search,setSearch]=useState('');
  const [view,setView]=useState<'atencao'|'oportunidades'|'historico'>('atencao');
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(20);
  const [legacyRadarOpen,setLegacyRadarOpen]=useState(false);
  const scope=user?.uid?'intelligence:'+user.uid:null;
  const areas=tabs.map(tab=>tab.id);
  useEffect(()=>{
    setActive(scope?readVisualChoice(scope+':area',areas,'resumo'):'resumo');
    setLimit(scope?readVisualLimit(scope+':limit',20):20);
    setSearch('');
    setLegacyRadarOpen(scope?(readAccordionFlag(scope+':radar')??false):false);
  },[scope]);
  // O termo digitado pertence à aba onde foi digitado: nunca segue para outra.
  const selectView=(next:typeof view)=>{setView(next);setQuery('');};
  const selectArea=(area:Area)=>{setActive(area);setQuery('');setSearch('');if(scope)writeVisualChoice(scope+':area',areas,area);};
  const changeLimit=(value:number)=>{setLimit(value);if(scope)writeVisualLimit(scope+':limit',value);};
  const insights=useMemo(()=>{
    const byCustomer=new Map([...buildCustomerStatsIndex(customers,deliveries)].map(([id,stats])=>[id,stats.deliveries]));
    const eligible=customers.filter(c=>!c.merged_into&&!isOperationalCustomer(c)&&c.exclude_from_analytics!==true);
    const now=new Date(),month=dateKey(now).slice(0,7);
    const relationship=eligible.map(customer=>({customer,insight:buildCustomerIntelligence(customer,byCustomer.get(customer.id)||[],now)}));
    const monthLeaders=relationship.map(({customer,insight})=>({customer,insight:buildCustomerIntelligence(customer,insight.verifiedOrders.filter(d=>{const raw=d.created_at||d.createdAt;return raw&&Number.isFinite(Date.parse(raw))&&Date.parse(raw)<=now.getTime()&&dateKey(raw).startsWith(month);}),now)})).filter(x=>x.insight.completed>0).sort((a,b)=>b.insight.completed-a.insight.completed||b.insight.averageTicket-a.insight.averageTicket).slice(0,5);
    const inactive=relationship.filter(x=>x.insight.lastCompletedAt&&now.getTime()-Date.parse(x.insight.lastCompletedAt)>=30*86400000).sort((a,b)=>String(a.insight.lastCompletedAt).localeCompare(String(b.insight.lastCompletedAt)));
    const neighborhoods=new Map<string,number>();for(const {customer,insight} of relationship){if(!customer.neighborhood?.trim()||!insight.completed)continue;const name=customer.neighborhood.trim();neighborhoods.set(name,(neighborhoods.get(name)||0)+insight.completed);}
    const neighborhoodPerformance=[...neighborhoods].sort((a,b)=>b[1]-a[1]).slice(0,5);
    const reviews=eligible.filter(c=>c.operational_review?.state==='observacao')
      .map(c=>({customer:c,guidance:customerPaymentGuidance(c,byCustomer.get(c.id)||[])}))
      .sort((a,b)=>Number(b.guidance.level==='prepaid_recommended')-Number(a.guidance.level==='prepaid_recommended'));
    const pulse=r73IntelligencePulse(deliveries,routes);
    return {reviews,monthLeaders,inactive,neighborhoodPerformance,neighborhoods:auditNeighborhoods(eligible),
      queued:pulse.queued,returns:pulse.returns,routesOnStreet:pulse.routesOnStreet,
      stockCount:stock.length};
  },[customers,deliveries,routes,stock]);
  const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const matches=(value:string)=>fold(value).includes(fold(query.trim()));
  const shownAttention=attention.filter(({signal})=>matches(signal.title+' '+signal.message));
  // A mesma busca local do app: produto, cliente, pedido e rota existentes aparecem aqui também.
  const term=query.trim();
  const records=useMemo(()=>term&&!privacy?searchAssistantSnapshotPremium(term,{deliveries,customers,routes,products:stock,motoboys},8):[],[term,privacy,deliveries,customers,routes,stock,motoboys]);
  if(!isSuperadminUid(user?.uid))return <main className="dfl-page p-5 text-zinc-300"><ShieldCheck className="mb-2 text-amber-300"/><p className="text-sm">O centro do Ligeiro é restrito à administração.</p></main>;
  const visible=insights.reviews.filter(row=>row.customer.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(search.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()));
  const prepaid=insights.reviews.filter(x=>x.guidance.level==='prepaid_recommended').length;
  return <main className="dfl-page mx-auto max-w-3xl gap-4">
    <PageHeader title="Ligeiro" eyebrow="Centro de decisões · assistido" subtitle="Recomendações explicáveis. Nenhuma ação automática." tone="violet" to="/mais" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/mais',{scroll:false})}/>
    <Segmented as="nav" label="Áreas de inteligência" value={active} onChange={selectArea} items={tabs.map(tab=>({value:tab.id,label:tab.label}))}/>
    {active==='resumo'&&<div className="space-y-3">
      <label className="dfl-searchbox"><Search size={15} aria-hidden="true"/><input aria-label="Buscar no Ligeiro" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar aviso, produto, cliente ou pedido" className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 outline-none"/></label>
      <Segmented label="Recorte do Ligeiro" value={view} onChange={selectView} items={[{value:'atencao',label:'Atenção'},{value:'oportunidades',label:'Oportunidades'},{value:'historico',label:'Histórico'}]}/>
      {records.length>0&&<section aria-label="Encontrado no app" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 px-3 py-1"><h2 className="pt-2 text-sm font-bold text-zinc-100">Encontrado no app</h2><ul className="divide-y divide-zinc-800/80">{records.map(item=><li key={item.id}><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(item.href,true))} className="flex min-h-12 w-full items-center gap-2 py-2 text-left"><span className="min-w-0 flex-1"><span className="block break-words text-[13px] font-semibold text-zinc-100">{item.title}</span><span className="block break-words text-xs text-zinc-400">{item.detail}</span></span><ChevronRight size={15} className="shrink-0 text-zinc-500" aria-hidden="true"/></button></li>)}</ul></section>}
      {view==='atencao'&&<>{shownAttention.length>0&&<section aria-label="Atenção agora" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3"><h2 className="text-sm font-bold text-zinc-100">Atenção agora</h2><div className="divide-y divide-zinc-800/80">{shownAttention.map(({signal,href})=><div key={signal.id} className="pb-1"><LigeiroNote domain={ligeiroDomain(signal.target==='rotas'?'rotas':href.slice(1))} text={`${signal.title}. ${signal.message}`} action={signal.action} onAction={()=>router.push(withCurrentOperationalReturnTo(href,true))}/></div>)}</div></section>}{(insights.reviews.length>0||insights.neighborhoods.length>0)&&<div className="grid grid-cols-2 gap-2"><div className="rounded-2xl border border-amber-500/20 bg-amber-500/[.04] p-3"><AlertTriangle size={16} className="text-amber-300"/><b className="mt-2 block text-xl text-zinc-100">{insights.reviews.length}</b><p className="text-[11px] text-zinc-400">Clientes em observação</p></div><div className="rounded-2xl border border-sky-500/20 bg-sky-500/[.04] p-3"><MapPin size={16} className="text-sky-300"/><b className="mt-2 block text-xl text-zinc-100">{insights.neighborhoods.length}</b><p className="text-[11px] text-zinc-400">Grupos de bairros para conferir</p></div></div>}
      {prepaid>0&&<button type="button" onClick={()=>selectArea('clientes')} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 text-left"><ShieldCheck size={18} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1 text-xs text-amber-100"><strong>{prepaid} {prepaid===1?'recomendação':'recomendações'} de pagamento antecipado</strong><small className="mt-1 block text-[11px] text-amber-100/70">Com ocorrência financeira documentada e registro ainda sem confirmação</small></span><ChevronRight size={16}/></button>}
      {!shownAttention.length&&!prepaid&&!records.length&&<PremiumEmptyState compact title={query.trim()?'Nada encontrado com esse termo neste aparelho.':'Nada pede atenção agora na operação carregada.'}/>}</>}
      {view==='oportunidades'&&<><section className="rounded-2xl border border-emerald-500/20 bg-zinc-900/40 p-3 space-y-2"><h2 className="text-sm font-black text-emerald-200">Destaques do mês</h2><p className="text-[11px] text-zinc-400">Pedidos concluídos do mês de criação, ordenados por quantidade e ticket médio. A amostra é o histórico carregado.</p>{insights.monthLeaders.filter(row=>matches(row.customer.name)).map(({customer,insight})=><button key={customer.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/details?id='+encodeURIComponent(customer.id),true))} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 p-2 text-left"><span className="min-w-0 flex-1 break-words text-xs font-bold">{customer.name}</span><span className="text-right text-[11px] text-emerald-300">{insight.completed} {insight.completed===1?'pedido':'pedidos'} · {insight.averageTicket.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</span><ChevronRight size={14} className="shrink-0"/></button>)}{!insights.monthLeaders.length&&<p className="text-xs text-zinc-400">Nenhum pedido concluído e vinculado neste mês.</p>}</section>
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2"><h2 className="text-sm font-black">Clientes sem pedido há 30 dias ou mais</h2>{insights.inactive.filter(row=>matches(row.customer.name)).slice(0,5).map(({customer,insight})=><button key={customer.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/details?id='+encodeURIComponent(customer.id),true))} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 p-2 text-left"><span className="min-w-0 flex-1 break-words text-xs font-bold">{customer.name}<small className="block text-zinc-400">Último pedido: {new Date(insight.lastCompletedAt!).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})}</small></span><ChevronRight size={15}/></button>)}{!insights.inactive.length&&<p className="text-xs text-zinc-400">Nenhum cliente com histórico elegível nesse recorte.</p>}<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/inteligencia',true))} className="min-h-11 text-xs font-bold text-sky-300">Consultar carteira e comunicação autorizada</button></section></>}
      {view==='historico'&&<><IntelligencePeriodHighlight/>
      <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/clientes/inteligencia',true))} className="flex min-h-14 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 text-left text-xs text-zinc-200"><span className="flex items-center gap-2"><UsersRound size={17} className="text-violet-300"/> Abrir inteligência de relacionamento</span><ChevronRight size={15}/></button>
      <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/relatorios',true))} className="flex min-h-14 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 text-left text-xs text-zinc-200"><span className="flex items-center gap-2"><ClipboardList size={17} className="text-sky-300"/> Relatórios históricos e indicadores</span><ChevronRight size={15}/></button>
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2"><h2 className="text-sm font-black">Bairros · histórico carregado</h2><p className="text-[11px] text-zinc-400">Pedidos de clientes com bairro cadastrado; não é contagem de entregas por destino.</p>{insights.neighborhoodPerformance.filter(([name])=>matches(name)).map(([name,count])=><div key={name} className="flex justify-between gap-2 border-t border-zinc-800 pt-2 text-xs"><span className="min-w-0 break-words">{name}</span><b className="shrink-0 text-sky-300">{count}</b></div>)}{!insights.neighborhoodPerformance.length&&<p className="text-xs text-zinc-400">Sem bairros cadastrados com histórico elegível.</p>}</section></>}
    </div>}
    {active==='clientes'&&<section className="space-y-2"><p className="text-xs leading-relaxed text-zinc-400">Uma ocorrência isolada nunca bloqueia venda. A recomendação financeira exige revisão humana ativa, ocorrência vinculada a pedido e recebimento ainda não confirmado.</p>
      <label className="dfl-searchbox"><Search size={15}/><input value={search} onChange={e=>{setSearch(e.target.value);changeLimit(20);}} placeholder="Buscar cliente observado" className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 outline-none"/></label>
      {visible.slice(0,limit).map(({customer,guidance})=><article key={customer.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3.5"><p className="text-xs font-black text-zinc-100">{customer.name}</p><p className={`mt-2 text-xs font-bold ${guidance.level==='prepaid_recommended'?'text-amber-300':'text-sky-300'}`}>{guidance.title}</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{guidance.explanation}</p><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/clientes/details?id=${encodeURIComponent(customer.id)}`,true))} className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl bg-zinc-800/60 px-3 text-xs font-bold text-sky-200">Conferir ficha, ocorrência e pagamento <ChevronRight size={15}/></button></article>)}
      {visible.length>limit&&<button type="button" onClick={()=>changeLimit(limit+20)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs text-zinc-300">Mostrar mais</button>}{!visible.length&&<PremiumEmptyState compact title="Nenhuma observação corresponde a esta busca."/>}</section>}
    {active==='dados'&&<section className="space-y-3"><p className="text-xs text-zinc-400">As grafias reconhecidas são consolidadas apenas nas métricas. Outras ficam pendentes de conferência. Nenhum endereço é alterado aqui.</p><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-zinc-800 p-3"><b className="text-lg text-zinc-100">{insights.neighborhoods.length}</b><p className="text-[11px] text-zinc-400">Grupos para conferir</p></div><div className="rounded-xl border border-zinc-800 p-3"><b className="text-lg text-zinc-100">{insights.neighborhoods.reduce((sum,x)=>sum+x.customers,0)}</b><p className="text-[11px] text-zinc-400">Cadastros envolvidos</p></div></div><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/relatorios',true))} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-sky-500/20 bg-sky-500/10 px-3 text-xs font-bold text-sky-200">Abrir Dados e auditoria de bairros <ChevronRight size={15}/></button><RelationalEvidence/></section>}
    {active==='operacao'&&<section className="space-y-3"><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"><Route size={17} className="text-sky-300"/><b className="mt-2 block text-xl text-zinc-100">{insights.routesOnStreet}</b><p className="text-[11px] text-zinc-400">Rotas na rua</p><p className="text-[11px] text-zinc-500">de {openRouteSummary(routes, new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })).total} abertas · todos os dias</p></div><div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"><Boxes size={17} className="text-emerald-300"/><b className="mt-2 block text-xl text-zinc-100">{insights.stockCount}</b><p className="text-[11px] text-zinc-400">Produtos cadastrados</p></div></div><p className="text-[11px] text-zinc-500">Entregas operacionais sem rota: {insights.queued}. Cancelados, pedidos excluídos, balcão e retirada não entram nesse total; não é prova de atraso.</p>
      <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/retornos',true))} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.06] px-3 text-xs font-bold text-amber-200"><span className="flex items-center gap-2"><Route size={16}/>{insights.returns} {insights.returns===1?'retorno':'retornos'} aguardando reentrega</span><ChevronRight size={16}/></button><button type="button" onClick={()=>router.push('/')} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 text-xs text-zinc-200">Abrir operação e rotas <ChevronRight size={15}/></button><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/relatorios',true))} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 text-xs text-zinc-200">Ver indicadores de operação <ChevronRight size={15}/></button>
      <div className="rounded-[18px] border border-zinc-800 bg-zinc-900/35 p-3">
        <button type="button" aria-expanded={legacyRadarOpen} onClick={()=>{const next=!legacyRadarOpen;setLegacyRadarOpen(next);if(scope)writeAccordionFlag(scope+':radar',next);}} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-bold text-zinc-200">Radar operacional · análises avançadas <ChevronRight size={16} className={legacyRadarOpen?'rotate-90':''}/></button>
        {legacyRadarOpen && <OperationalRadar />}
      </div></section>}
    <details className="rounded-xl border border-zinc-800 px-3 text-[11px] leading-relaxed text-zinc-500"><summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold text-zinc-400"><CheckCircle2 size={15} className="shrink-0 text-violet-300"/>Sobre esta análise</summary><p className="pb-3">Usa somente os dados já carregados. Não envia mensagens, não classifica pessoas como fraudulentas e não substitui Relatórios, Financeiro ou a confirmação real do pagamento.</p></details>
  </main>;
}
