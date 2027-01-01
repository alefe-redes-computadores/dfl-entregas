'use client';
import { PageHeader } from '@/components/layout/PageHeader';
import { DeliveryFeeField } from '@/components/deliveries/form/DeliveryFeeField';
import { feeFromInput, manualFeeDefault } from '@/lib/operation/delivery-fee';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { operationalBackTarget,withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import {
  ArrowLeft, BellRing, Bike, CheckCircle2, ChevronRight,
  Clock3, MapPin, Search, ShieldCheck, SlidersHorizontal, Store,
  CalendarDays, Settings2, type LucideIcon,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { DisplacementCostField } from '@/components/operation/DisplacementCostField';
import { configuredMarketplaceMode, mergeMarketplacePreference } from '@/lib/operation/marketplace-modes';

type Tone = 'yellow' | 'emerald' | 'amber' | 'sky' | 'violet' | 'red';
const tone: Record<Tone, string> = {
  emerald: 'border-emerald-500/25 bg-emerald-500/[.075] text-emerald-300',
  amber: 'border-amber-500/25 bg-amber-500/[.07] text-amber-200',
  sky: 'border-sky-500/25 bg-sky-500/[.07] text-sky-300',
  yellow: 'border-keeta/50 bg-keeta/10 text-keeta-soft', violet: 'border-violet-500/25 bg-violet-500/[.07] text-violet-300',
  red: 'border-red-500/25 bg-red-500/[.07] text-red-300',
};
function Heading({ icon: Icon, title, subtitle, tint = 'emerald' }: {
  icon: LucideIcon; title: string; subtitle: string; tint?: Tone;
}) {
  return <div className="flex items-start gap-3">
    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-[16px] ${tone[tint]}`}><Icon size={19}/></div>
    <div className="min-w-0"><h2 className="text-[15px] font-semibold text-zinc-100">{title}</h2><p className="mt-1 text-xs leading-relaxed text-zinc-400">{subtitle}</p></div>
  </div>;
}
function Choice({ selected, onClick, disabled, children, tint = 'emerald' }: {
  selected: boolean; onClick: () => void; disabled: boolean; children: ReactNode; tint?: Tone;
}) {
  return <button type="button" aria-pressed={selected} onClick={onClick} disabled={disabled || selected}
    className={`flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-[13px] border border-transparent px-2 text-xs font-semibold transition active:scale-[.985] disabled:cursor-default ${selected ? tone[tint] : 'bg-zinc-900 text-zinc-300 active:bg-zinc-800/60'} ${disabled && !selected ? 'opacity-45' : ''}`}>
    {selected && <CheckCircle2 size={13} className="shrink-0" />}{children}
  </button>;
}
function Destination({ title, subtitle, icon: Icon, onClick, value }: {
  title: string; subtitle: string; icon: LucideIcon; onClick: () => void; value?: string;
}) {
  return <button type="button" onClick={onClick} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left active:bg-white/[.035]">
    <Icon size={18} className="shrink-0 text-emerald-300"/>
    <span className="min-w-0 flex-1"><strong className="block text-[12px] font-semibold text-zinc-100">{title}</strong><small className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{subtitle}</small></span>
    {value && <span className="max-w-[35%] truncate text-[11px] font-bold text-amber-200">{value}</span>}
    <ChevronRight size={15} className="shrink-0 text-zinc-500"/>
  </button>;
}
export default function Preferencias360() {
  const router = useRouter();
  const settings = useAppStore(s => s.storeSettings);
  const updateSettings = useAppStore(s => s.updateStoreSettings);
  const [search, setSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState<'rotas' | 'site' | 'plataformas' | 'loja' | 'avisos' | null>(null);
  const [viewRestored,setViewRestored]=useState(false);
  useEffect(()=>{
    try{const raw=window.sessionStorage.getItem('dfl:r78:preferences');if(raw){const v=JSON.parse(raw) as {search?:unknown;group?:unknown};
      if(typeof v.search==='string')setSearch(v.search.slice(0,80));
      if(v.group===null||['rotas','site','plataformas','loja','avisos'].includes(String(v.group)))setActiveGroup(v.group as typeof activeGroup);
    }}catch{}
    setViewRestored(true);
  },[]);
  useEffect(()=>{if(!viewRestored)return;try{window.sessionStorage.setItem('dfl:r78:preferences',JSON.stringify({search,group:activeGroup}));}catch{}},[viewRestored,search,activeGroup]);
  const [busy, setBusy] = useState(false);
  const saveBusyRef = useRef(false);
  const routeLead=([5,10,15,30,60] as const).find(v=>v===settings.routeReminderLeadMinutes)??15;
  const routeDuration=([15,30,60,90,120] as const).find(v=>v===settings.routeDurationReminderMinutes)??60;
  const mode = settings.routeOrderingMode === 'smart' ? 'smart' : 'manual';
  const prep = ([15, 30, 60] as const).find(v => v === settings.sitePreparationLeadMinutes) ?? 30;
  const normalize = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = normalize(search.trim());
  const show = (labels: string, group: NonNullable<typeof activeGroup>) => q ? normalize(labels).includes(q) : activeGroup === group;

  const [feeDraft, setFeeDraft] = useState<string | null>(null);
  const maskFee = (raw: string) => { const digits = raw.replace(/\D/g, '').slice(0, 6); return digits ? (Number(digits) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''; };
  async function save(patch: Parameters<typeof updateSettings>[0]) {
    if (saveBusyRef.current) return;
    saveBusyRef.current = true;
    setBusy(true);
    try {
      await updateSettings(patch);
      toast.success('Preferência salva na operação.');
    } catch {
      toast.error('Não foi possível salvar. A configuração anterior foi preservada.');
    } finally {
      saveBusyRef.current = false;
      setBusy(false);
    }
  }
  const platforms = useMemo(() => ([
    { source: 'ifood' as const, label: 'iFood', tint: 'text-red-300', choice: 'red' as const },
    { source: 'food99' as const, label: '99Food', tint: 'text-amber-300', choice: 'amber' as const },
    { source: 'keeta' as const, label: 'Keeta', tint: 'text-keeta-soft', choice: 'yellow' as const },
  ]), []);

  return <main className="dfl-page mx-auto max-w-3xl gap-4 animate-in fade-in duration-300">
    <PageHeader title="Preferências" eyebrow="Seu jeito de operar" subtitle="Como a sua operação funciona." to="/mais" backLabel="Voltar para Mais" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/mais',{scroll:false})}/>

    <section aria-label="Regras em vigor" data-dfl-r79-rules="active" className="rounded-2xl bg-zinc-900/60 px-4 py-3">
      <h2 className="flex items-center gap-2 text-xs font-medium text-zinc-400"><ShieldCheck size={15} className="text-emerald-300"/>Regras em vigor</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {([['Rotas', mode === 'smart' ? 'Inteligente' : 'Manual'], ['Preparo do Site', `${prep} min antes`], ['Lembretes', settings.routeReminderEnabled === false ? 'Pausados' : 'Ativos']] as const).map(([label, value]) => <div key={label}><dt className="text-[11px] leading-tight text-zinc-500">{label}</dt><dd className="mt-0.5 text-[13px] font-semibold text-zinc-100">{value}</dd></div>)}
      </dl>
    </section>
    <label className="flex min-h-12 items-center gap-2.5 rounded-2xl bg-zinc-900/70 px-4 focus-within:ring-1 focus-within:ring-emerald-400/40">
      <Search size={17} className="shrink-0 text-zinc-500"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Encontrar configuração" aria-label="Buscar preferências" className="min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500"/>
      {search && <button type="button" onClick={() => setSearch('')} className="text-[11px] text-zinc-400">Limpar</button>}
    </label>

    {!q && activeGroup === null && <nav aria-label="Categorias de preferências" className="space-y-4">
      {([['Organização da operação', [['rotas', Bike, 'Rotas e entregas', 'Ordem, lembretes e fechamento', 'text-sky-300'], ['site', Clock3, 'Pedidos do Site', 'Aviso antes do preparo', 'text-emerald-300'], ['plataformas', Store, 'Plataformas e vendas', 'Quem entrega e canal direto', 'text-amber-300']]],
        ['Loja e avisos', [['loja', CalendarDays, 'Expediente e localização', 'Horários e origem das rotas', 'text-violet-300'], ['avisos', BellRing, 'Avisos e sistema', 'Notificações e atualizações', 'text-sky-300']]]] as const).map(([heading, items]) => <section key={heading}>
        <h2 className="px-1 pb-1 text-xs font-medium text-zinc-400">{heading}</h2>
        {items.map(([id, Icon, title, subtitle, color]) => <button type="button" key={id} onClick={() => setActiveGroup(id)} className="flex min-h-[60px] w-full items-center gap-3.5 px-1 text-left active:bg-white/[.04]">
          <Icon size={20} className={`shrink-0 ${color}`} aria-hidden="true"/>
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-zinc-100">{title}</span><span className="block text-xs text-zinc-400">{subtitle}</span></span>
          <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/>
        </button>)}
      </section>)}
    </nav>}
    {!q && activeGroup !== null && <button type="button" onClick={() => setActiveGroup(null)} className="-mb-1 flex min-h-11 items-center gap-2 self-start px-1 text-[13px] font-medium text-emerald-300"><ArrowLeft size={16} aria-hidden="true"/>Todas as preferências</button>}

    {show('rotas ordem entregas inteligente manual fechamento lembretes custo km deslocamento', 'rotas') && <section aria-label="Preferências de rotas" className="space-y-4 px-1">
      <Heading icon={Bike} title="Rotas e entregas" subtitle="Define novos pedidos; não reorganiza rotas nem decisões manuais existentes." />
      <div className="space-y-2">
        <p className="text-[11px] font-bold text-zinc-200">Ordem de novas entregas</p>
        <div className="flex gap-2" role="group" aria-label="Modo de ordenação das entregas">
          <Choice selected={mode === 'manual'} disabled={busy} onClick={() => void save({routeOrderingMode: 'manual'})}>Manual</Choice>
          <Choice selected={mode === 'smart'} disabled={busy} onClick={() => void save({routeOrderingMode: 'smart'})}>Inteligente</Choice>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-500">Inteligente sugere posição quando há localização suficiente. A sequência movimentada manualmente sempre tem prioridade.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 min-[370px]:grid-cols-2">
        <button type="button" role="switch" aria-checked={settings.routeReminderEnabled !== false} disabled={busy} onClick={() => void save({routeReminderEnabled: settings.routeReminderEnabled === false})}
          className="flex min-h-[60px] items-center justify-between gap-2 rounded-[16px] bg-zinc-900/70 px-3.5 text-left disabled:opacity-60"><span className="text-[11px] font-bold text-zinc-200">Lembretes de rota</span><span className={`text-[11px] font-semibold ${settings.routeReminderEnabled === false ? 'text-zinc-500' : 'text-emerald-300'}`}>{settings.routeReminderEnabled === false ? 'Pausados' : 'Ativos'}</span></button>
        <button type="button" role="switch" aria-checked={settings.autoCloseCompletedRoutes !== false} disabled={busy} onClick={() => void save({autoCloseCompletedRoutes: settings.autoCloseCompletedRoutes === false})}
          className="flex min-h-[60px] items-center justify-between gap-2 rounded-[16px] bg-zinc-900/70 px-3.5 text-left disabled:opacity-60"><span className="text-[11px] font-bold text-zinc-200">Fechar rotas concluídas</span><span className={`text-[11px] font-semibold ${settings.autoCloseCompletedRoutes === false ? 'text-zinc-500' : 'text-emerald-300'}`}>{settings.autoCloseCompletedRoutes === false ? 'Manual' : 'Auto'}</span></button>
      </div>
      <button type="button" role="switch" aria-checked={settings.weatherEnabled !== false} disabled={busy} onClick={() => void save({weatherEnabled: settings.weatherEnabled === false})}
        className="flex min-h-[60px] w-full items-center justify-between gap-2 rounded-[16px] bg-zinc-900/70 px-3.5 text-left disabled:opacity-60"><span className="min-w-0"><span className="block text-[11px] font-bold text-zinc-200">Previsão do tempo no Início</span><span className="block text-[11px] text-zinc-500">Só orienta. Não muda prazo, equipe nem rota.</span></span><span className={`text-[11px] font-semibold ${settings.weatherEnabled !== false ? 'text-emerald-300' : 'text-zinc-500'}`}>{settings.weatherEnabled !== false ? 'Ligada' : 'Desligada'}</span></button>
      <DisplacementCostField value={settings.displacementCostPerKm} disabled={busy} onSave={value => void save({displacementCostPerKm: value})}/>
      {settings.routeReminderEnabled !== false && <details open={q?true:undefined} className="space-y-3 rounded-2xl bg-zinc-900/45 px-3.5 py-2">
        <summary className="min-h-10 cursor-pointer text-xs font-bold text-zinc-200">Personalizar lembretes</summary>
        <p className="text-[11px] text-zinc-400">Antecedência ao fechamento</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lembrete antes do fechamento">
          {([5,10,15,30,60] as const).map(v=><Choice key={v} tint="sky" selected={routeLead===v} disabled={busy} onClick={()=>void save({routeReminderLeadMinutes:v})}>{v} min</Choice>)}
        </div>
        <p className="text-[11px] text-zinc-400">Tempo de rota aberta</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lembrete por duração da rota">
          {([15,30,60,90,120] as const).map(v=><Choice key={v} tint="sky" selected={routeDuration===v} disabled={busy} onClick={()=>void save({routeDurationReminderMinutes:v})}>{v} min</Choice>)}
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-400">Usa os avisos nativos existentes e respeita a permissão e os horários de silêncio. Não envia WhatsApp.</p>
      </details>}
    </section>}

    {show('taxa entrega grátis gratis cobrada padrão frete pedido manual', 'rotas') && <section aria-label="Taxa de entrega padrão" className="space-y-3 px-1">
      <Heading icon={Bike} title="Taxa de entrega dos pedidos novos" subtitle="Vale para pedido manual da loja. Não muda pedidos do Site, das plataformas, importados ou já salvos." tint="sky"/>
      <div onBlur={event => { if (feeDraft && feeFromInput(feeDraft) !== undefined && !event.currentTarget.contains(event.relatedTarget as Node | null)) { void save({manualDeliveryFeeDefault: feeDraft}); setFeeDraft(null); } }}>
        <DeliveryFeeField value={feeDraft ?? manualFeeDefault(settings.manualDeliveryFeeDefault)} orderValue={0} mask={maskFee} onChange={value => { if (value.startsWith('R:')) setFeeDraft(value); else { setFeeDraft(null); void save({manualDeliveryFeeDefault: value}); } }}/>
      </div>
    </section>}

    {show('site agendados preparo preparação antecedência caixa', 'site') && <section aria-label="Preparação agendada do Site" className="space-y-3 px-1">
      <Heading icon={Clock3} title="Pedidos agendados do Site" subtitle="Lembrete visual na Caixa antes do preparo. Não envia WhatsApp, não dispara push e não antecipa despacho." tint="sky"/>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Antecedência do lembrete de preparo">
        {([15, 30, 60] as const).map(v => <Choice key={v} tint="sky" selected={prep === v} disabled={busy} onClick={() => void save({sitePreparationLeadMinutes: v})}>{v} min</Choice>)}
      </div>
      <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo('/loja/caixa-de-entrada?aba=site',true))} className="flex min-h-11 w-full items-center justify-between rounded-xl border border-sky-500/15 px-3 text-[11px] font-bold text-sky-300">Abrir pedidos do Site <ChevronRight size={16}/></button>
    </section>}

    {show('vendas diretas dfl loja whatsapp canal padrão origem', 'plataformas') && <section aria-label="Canal direto padrão" className="space-y-3 px-1">
      <Heading icon={Store} title="Venda direta DFL" subtitle="Canal sugerido ao selecionar DFL em um novo pedido. Não altera históricos nem autoriza mensagens."/>
      <div role="group" aria-label="Canal direto padrão" className="grid grid-cols-2 gap-2">
        <Choice selected={settings.directCommercialChannelDefault!=='whatsapp'} disabled={busy} onClick={()=>void save({directCommercialChannelDefault:'store'})}>Loja</Choice>
        <Choice selected={settings.directCommercialChannelDefault==='whatsapp'} disabled={busy} onClick={()=>void save({directCommercialChannelDefault:'whatsapp'})}>WhatsApp</Choice>
      </div>
    </section>}
    {show('ifood 99food keeta marketplaces parceiros plataforma modalidade entrega', 'plataformas') && <section aria-label="Modalidades das plataformas" className="space-y-3 px-1">
      <Heading icon={Store} title="Plataformas parceiras" subtitle="Escolha quem entrega cada pedido novo. Histórico, pagamentos e acertos não mudam." tint="amber"/>
      {platforms.map(row => { const current = configuredMarketplaceMode(settings.marketplaceDeliveryModes, row.source); return <div key={row.source} className="space-y-2 pt-3">
        <div className="flex items-center justify-between gap-2"><strong className={`text-[12px] ${row.tint}`}>{row.label}</strong><span className="text-[11px] text-zinc-500">{current === 'platform' ? 'Sem rota DFL' : 'Com rota DFL'}</span></div>
        <div className="flex gap-2" role="group" aria-label={`Modo padrão ${row.label}`}>
          <Choice tint={row.choice} selected={current === 'dfl'} disabled={busy} onClick={() => void save({marketplaceDeliveryModes: mergeMarketplacePreference(settings.marketplaceDeliveryModes, row.source, 'dfl')})}>DFL entrega</Choice>
          <Choice tint={row.choice} selected={current === 'platform'} disabled={busy} onClick={() => void save({marketplaceDeliveryModes: mergeMarketplacePreference(settings.marketplaceDeliveryModes, row.source, 'platform')})}>Entrega da plataforma</Choice>
        </div>
        <p className="text-[11px] leading-snug text-zinc-500">{current === 'platform' ? 'A plataforma envia o próprio entregador. Não entra nas rotas da DFL.' : 'A equipe da DFL faz a entrega. O pedido pode entrar nas nossas rotas.'}</p>
      </div>; })}
    </section>}

    {show('expediente horarios abertura manual pausas feriados origem endereço navegação localização', 'loja') && <section aria-label="Horários, abertura e localização" className="space-y-2.5 px-1">
      <Heading icon={CalendarDays} title="Expediente e localização" subtitle="Abertura manual e horários permanecem sob controle da Loja." tint="violet"/>
      <div className="">
        <Destination icon={CalendarDays} title="Horários e expediente" subtitle="Dias, turnos, pausas e feriados" onClick={() => router.push(withCurrentOperationalReturnTo('/loja#dfl-loja-expediente',true))}/>
        <Destination icon={MapPin} title="Origem das rotas" subtitle="Endereço, ponto de partida e navegação" value={settings.storeAddress || 'Conferir origem'} onClick={() => router.push(withCurrentOperationalReturnTo('/loja#dfl-loja-configuracoes',true))}/>
        <Destination icon={Store} title="Abrir ou fechar a Loja" subtitle="Ação manual com confirmação e regras atuais" onClick={() => router.push(withCurrentOperationalReturnTo('/loja#dfl-loja-abertura',true))}/>
      </div>
    </section>}

    {show('notificações alertas categorias android horário sistema atualizações', 'avisos') && <section aria-label="Notificações e sistema" className="px-1">
      <div className="pb-2"><Heading icon={BellRing} title="Avisos e sistema" subtitle="Notificações do Android são separadas das mensagens para clientes." /></div>
      <Destination icon={BellRing} title="Central de Notificações" subtitle="Categorias, prioridade, frequência e privacidade" onClick={() => router.push(withCurrentOperationalReturnTo('/mais/notificacoes',true))}/>
      <Destination icon={Settings2} title="Central de Atualizações" subtitle="APK, versões e instalação segura" onClick={() => router.push(withCurrentOperationalReturnTo('/mais/atualizacoes',true))}/>
    </section>}
    {!(['rotas ordem entregas inteligente manual fechamento lembretes custo km deslocamento','site agendados preparo preparação antecedência caixa','vendas diretas dfl loja whatsapp canal padrão origem','ifood 99food keeta marketplaces parceiros plataforma modalidade entrega','expediente horarios abertura manual pausas feriados origem endereço navegação localização','notificações alertas categorias android horário sistema atualizações'] as const).some(label => q && normalize(label).includes(q)) && Boolean(q) && <p className="rounded-2xl border border-zinc-800 p-4 text-center text-[12px] text-zinc-400">Nenhuma configuração encontrada.</p>}
    {busy && <p role="status" className="text-center text-[11px] font-bold text-sky-300">Salvando configuração…</p>}
    <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-zinc-400"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-300"/>As escolhas rápidas são gravadas individualmente no mesmo registro da operação. Não alteram entregas passadas nem ativam mensagens externas.</p>
  </main>;
}
