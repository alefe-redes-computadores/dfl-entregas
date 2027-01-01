'use client';

/** V01–V03 (aprovados) e A03.1: revisão guiada numa só superfície, da conferência ao próximo caso. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, ChevronDown, ChevronRight, History, Link2, MapPin, ShieldAlert, ShieldCheck, UserRound, Users, Zap } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { PremiumButton } from '@/components/ui/premium';
import { customerIdentityRequest } from '@/lib/integration/client/customerIdentity';
import { customerAddresses, customerContactPayload, customerPhones } from '@/lib/customer-contact-book';
import { identityDisplayName } from '@/lib/customer-identity-360';
import { normalizeCustomerName, sameCustomerIdentityAddress } from '@/lib/customer-identity';
import { explicitBrazilPhone } from '@/lib/phone';
import type { Customer } from '@/types';

export type GuideMember = { customer: Customer; orders: number; lastOrderAt?: string };
export type GuideCase = { key: string; members: GuideMember[] };

type Check_ = { state: 'loading' | 'error' } | { state: 'ready'; blocks: { code: string; message: string }[]; reversible: boolean; keeperLinked: boolean; sourceLinked: boolean; keeperSystems: string[]; sourceSystems: string[] };
type Step = 'review' | 'preview' | 'done';

const WHY: Record<string, string> = {
  external: 'Está ligado a uma integração externa.',
  places: 'Tem locais confirmados ou pedidos de um local.',
  orders: 'Tem pedido em aberto ou pedido vindo do Site.',
  protected: 'É um cadastro protegido ou já incorporado.',
  distinct: 'Os dados não bastam para afirmar que é a mesma pessoa.',
  history: 'Tem um histórico grande demais para unificar de uma vez.',
  debt: 'Tem valor a receber em aberto; a dívida não muda de dono sozinha.',
};
const phoneSet = (c: Customer) => new Set(customerPhones(c).map(p => explicitBrazilPhone(p.number)).filter(Boolean));
const maskedPhone = (c: Customer) => { const digits = (customerPhones(c)[0]?.number || '').replace(/\D/g, ''); return digits.length >= 4 ? `Final ${digits.slice(-4)}` : 'Não informado'; };
const mainAddress = (c: Customer) => customerAddresses(c).find(a => a.primary)?.address || customerAddresses(c)[0]?.address || 'Não informado';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Só afirma o que os dois cadastros comprovam. */
export function matchingEvidence(keeper: Customer, other: Customer) {
  const phones = phoneSet(keeper);
  return [
    { label: 'Nome correspondente', ok: normalizeCustomerName(keeper.name) === normalizeCustomerName(other.name) },
    { label: 'Telefone correspondente', ok: [...phoneSet(other)].some(p => phones.has(p)) },
    { label: 'Endereço correspondente', ok: customerAddresses(keeper).some(a => customerAddresses(other).some(b => sameCustomerIdentityAddress(a.address, b.address))) },
  ];
}

export function DuplicateGuide({ item, position, total, remaining, canMerge, onMerged, onNext, onSeparate, onClose, onOpenCustomer }: {
  item: GuideCase; position: number; total: number; remaining: number;
  /** Sem prova direta com o mantido, o cadastro não entra na unificação (nunca por encadeamento). */
  canMerge: (keeperId: string, otherId: string) => boolean;
  onMerged: () => Promise<void>; onNext: () => void; onSeparate: () => void; onClose: () => void; onOpenCustomer: (id: string) => void;
}) {
  const mostOrders = useMemo(() => [...item.members].sort((a, b) => b.orders - a.orders)[0].customer.id, [item]);
  const [keeperId, setKeeperId] = useState(mostOrders);
  const [step, setStep] = useState<Step>('review');
  const [checks, setChecks] = useState<Record<string, Check_>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [preservedOpen, setPreservedOpen] = useState(false);
  const [detail, setDetail] = useState('');
  const [result, setResult] = useState<{ merged: number; moved: number; left: number } | null>(null);
  const running = useRef(false), touched = useRef(false), request = useRef(0);

  const keeper = item.members.find(row => row.customer.id === keeperId) || item.members[0];
  const others = item.members.filter(row => row.customer.id !== keeper.customer.id);
  const sources = others.filter(row => canMerge(keeper.customer.id, row.customer.id));
  const sourceKey = sources.map(row => row.customer.id).join('|');

  const verify = useCallback(async () => {
    const turn = ++request.current, ids = sourceKey ? sourceKey.split('|') : [];
    setChecks(Object.fromEntries(ids.map(id => [id, { state: 'loading' } as Check_])));
    const rows = await Promise.all(ids.map(async id => {
      try {
        const r = await customerIdentityRequest({ action: 'check', sourceId: id, targetId: keeperId });
        return [id, { state: 'ready', blocks: r.blocks || [], reversible: Boolean(r.reversible), keeperLinked: Boolean(r.targetLinked), sourceLinked: Boolean(r.sourceLinked), keeperSystems: r.targetSystems || [], sourceSystems: r.sourceSystems || [] } as Check_] as const;
      } catch { return [id, { state: 'error' } as Check_] as const; }
    }));
    if (turn === request.current) setChecks(Object.fromEntries(rows));
  }, [sourceKey, keeperId]);
  useEffect(() => { void verify(); }, [verify]);

  const loading = sources.some(row => !checks[row.customer.id] || checks[row.customer.id].state === 'loading');
  const failed = sources.some(row => checks[row.customer.id]?.state === 'error');
  const ready = sources.map(row => ({ row, check: checks[row.customer.id] })).filter((x): x is { row: GuideMember; check: Extract<Check_, { state: 'ready' }> } => x.check?.state === 'ready');
  const eligible = ready.filter(x => !x.check.blocks.length).map(x => x.row);
  const blocked = ready.filter(x => x.check.blocks.length);
  const swapTo = blocked.find(x => x.check.reversible)?.row.customer.id;
  // O integrado é o que deve ficar: troca sozinho uma única vez, enquanto a pessoa não escolheu.
  useEffect(() => { if (!touched.current && swapTo && !eligible.length) { touched.current = true; setKeeperId(swapTo); } }, [swapTo, eligible.length]);

  const linked = ready.some(x => x.check.keeperLinked || x.check.sourceLinked);
  const impeded = !loading && !failed && sources.length > 0 && eligible.length === 0;
  const evidence = sources[0] ? matchingEvidence(keeper.customer, sources[0].customer) : [];
  const after = useMemo(() => customerContactPayload(
    [...customerPhones(keeper.customer), ...eligible.flatMap(r => customerPhones(r.customer).map(p => ({ ...p, primary: false })))],
    [...customerAddresses(keeper.customer), ...eligible.flatMap(r => customerAddresses(r.customer).map(a => ({ ...a, primary: false })))],
  ), [keeper, eligible]);
  /** Vínculo comprovado pelo servidor; sem conferência, a tela não afirma nada. */
  const linkOf = (id: string) => {
    for (const x of ready) {
      if (id === keeper.customer.id && x.check.keeperLinked) return x.check.keeperSystems;
      if (id === x.row.customer.id && x.check.sourceLinked) return x.check.sourceSystems;
    }
    return undefined;
  };
  const why = linkOf(keeper.customer.id) ? 'é o que tem vínculo' : keeper.customer.id === mostOrders && others.every(row => row.orders < keeper.orders) ? 'tem mais pedidos' : '';
  const shortDate = (value?: string) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'short' }).replace('.', '') : '—';
  const movedOrders = eligible.reduce((sum, row) => sum + row.orders, 0);
  const name = identityDisplayName(keeper.customer);

  const confirm = async () => {
    if (running.current || !eligible.length) return;
    running.current = true; setBusy(true); setProblem('');
    let merged = 0, moved = 0;
    try {
      for (const row of eligible) {
        const r = await customerIdentityRequest({ action: 'merge', sourceId: row.customer.id, targetId: keeper.customer.id, automatic: false });
        merged++; moved += r.deliveriesMoved || 0;
      }
      setResult({ merged, moved, left: others.length - merged }); setStep('done');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      setProblem(`${merged ? `${plural(merged, 'cadastro foi unificado', 'cadastros foram unificados')}; o restante não. ` : 'Não recebemos a confirmação. '}${reason} Tentar de novo não duplica nada.`);
    } finally {
      running.current = false; setBusy(false);
      await onMerged().catch(() => {});
    }
  };

  const progress = <div role="progressbar" aria-label="Progresso da revisão" aria-valuemin={0} aria-valuemax={total} aria-valuenow={position} className="h-1 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-emerald-400 transition-[width]" style={{ width: `${Math.max(4, position / Math.max(1, total) * 100)}%` }} /></div>;
  const ligeiro = (text: string) => <div><p className="flex items-center gap-2 text-sm font-semibold text-sky-300"><Zap size={17} aria-hidden="true" />Ligeiro</p><p className="mt-1 pl-[25px] text-sm leading-relaxed text-zinc-200">{text}</p></div>;
  const checked = (text: string) => <li key={text} className="flex items-center gap-2.5 text-sm text-zinc-200"><CheckCircle2 size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />{text}</li>;

  const dialogRef = useRef<HTMLDivElement>(null);
  useOperationalDialog(dialogRef, () => { if (busy) return; if (step === 'preview') setStep('review'); else onClose(); }, { priority: 100 });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Unificar clientes" data-duplicate-guide={step} className="fixed inset-0 z-[100] overflow-y-auto bg-zinc-950">
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-5 px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+.75rem)]">
        <PageHeader title="Unificar clientes" to="/clientes/duplicados" onBack={() => (step === 'preview' ? setStep('review') : onClose())} globalSearch={false}
          action={<span className="text-xs tabular-nums text-zinc-400">{position} de {total}</span>} />
        {progress}

        {step === 'done' && result ? <>
          <div role="status" className="flex flex-col items-center gap-3 pt-6 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><CheckCircle2 size={36} aria-hidden="true" /></span>
            <h2 className="text-xl font-bold text-zinc-50">{result.merged === 1 ? 'Clientes unificados' : `${result.merged + 1} cadastros viraram um`}</h2>
            <p className="text-sm text-zinc-400">Ficou o cadastro de {name}. {plural(result.moved, 'pedido passou', 'pedidos passaram')} para ele.{result.left ? ` ${plural(result.left, 'cadastro continua', 'cadastros continuam')} à parte.` : ''}</p>
          </div>
          <ul className="space-y-3 border-y border-white/[.07] py-4">{['Histórico preservado', 'Endereços preservados', 'Dá para desfazer pelo histórico'].map(checked)}</ul>
          <p className="flex items-center justify-between text-sm font-semibold text-zinc-100">{remaining ? plural(remaining, 'caso restante', 'casos restantes') : 'Não há outros casos para revisar'}<Users size={20} className="text-sky-300" aria-hidden="true" /></p>
          <div className="mt-auto space-y-2">
            {remaining > 0 && <PremiumButton variant="success" size="lg" fullWidth onClick={onNext}>Revisar próximo cliente</PremiumButton>}
            <PremiumButton variant="ghost" fullWidth onClick={onClose}>{remaining ? 'Concluir por enquanto' : 'Concluir'}</PremiumButton>
          </div>
        </> : step === 'preview' ? <>
          {ligeiro('Confira como o cadastro vai ficar depois de unificar.')}
          <section aria-label="Cadastro que fica" className="rounded-3xl bg-zinc-900/70 p-4">
            <p className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sky-500/10 text-sky-300"><UserRound size={20} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-base font-bold text-zinc-50">{name}</span><span className="block text-xs text-zinc-400">Cadastro principal</span></span><ShieldCheck size={20} className="text-emerald-300" aria-hidden="true" /></p>
            <dl className="mt-3 space-y-3 border-t border-white/[.07] pt-3">
              <div><dt className="text-xs text-zinc-400">Telefone principal</dt><dd className="text-sm text-zinc-100">{maskedPhone(keeper.customer)}</dd></div>
              <div><dt className="text-xs text-zinc-400">Endereço principal</dt><dd className="break-words text-sm text-zinc-100">{mainAddress(keeper.customer)}</dd></div>
            </dl>
          </section>
          <section aria-label="Dados que serão preservados"><h2 className="text-sm font-bold text-zinc-100">Dados que serão preservados</h2>
            <ul className="mt-3 space-y-4">{([[History, 'Histórico de pedidos', `${plural(movedOrders, 'pedido passa', 'pedidos passam')} para este cadastro`], [MapPin, 'Endereços e telefones', `${plural(after.addresses?.length || 0, 'endereço', 'endereços')} e ${plural(after.phones?.length || 0, 'telefone', 'telefones')} no total`], [Link2, 'Vínculos externos', linked ? 'Continuam no cadastro que fica' : 'Nenhum vínculo nesses cadastros']] as const).map(([Icon, title, detail]) => <li key={title} className="flex items-center gap-3"><Icon size={19} className="shrink-0 text-sky-300" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-zinc-100">{title}</span><span className="block text-xs text-zinc-400">{detail}</span></span><Check size={17} className="text-emerald-300" aria-hidden="true" /></li>)}</ul>
          </section>
          {problem && <p role="alert" className="flex items-start gap-2 text-sm text-amber-300"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{problem}</p>}
          <div className="mt-auto space-y-2">
            <PremiumButton variant="success" size="lg" fullWidth disabled={busy || !eligible.length} onClick={() => void confirm()}>{busy ? 'Unificando…' : 'Confirmar unificação'}</PremiumButton>
            <PremiumButton variant="ghost" fullWidth disabled={busy} onClick={() => setStep('review')}>Voltar à revisão</PremiumButton>
          </div>
        </> : <>
          {ligeiro(evidence.filter(e => e.ok).length >= 3 ? 'Estes cadastros têm fortes indícios de serem da mesma pessoa.' : 'Estes cadastros são parecidos. Confira antes de decidir.')}
          {evidence.some(e => e.ok) && <ul aria-label="O que coincide" className="space-y-2.5 rounded-2xl bg-emerald-500/[.07] p-4">{evidence.filter(e => e.ok).map(e => checked(e.label))}</ul>}
          <fieldset className="space-y-3"><legend className="mb-2 text-sm font-bold text-zinc-100">Qual cadastro deseja manter?</legend>
            {item.members.map(row => {
              const selected = row.customer.id === keeper.customer.id, links = linkOf(row.customer.id), open = detail === row.customer.id;
              const addresses = customerAddresses(row.customer), phones = customerPhones(row.customer);
              return (
                <div key={row.customer.id} data-keeper-option={selected ? 'selected' : 'other'} className={`rounded-2xl border ${selected ? 'border-emerald-400/60 bg-zinc-900' : 'border-zinc-800 bg-zinc-900/50'}`}>
                  <label className="block cursor-pointer p-3">
                    <input type="radio" name="keeper" className="sr-only" checked={selected} onChange={() => { touched.current = true; setProblem(''); setKeeperId(row.customer.id); }} />
                    <span className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sky-500/10 text-sky-300"><UserRound size={20} aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-zinc-50">{row.customer.name}</span><span className="block text-xs text-zinc-400">{links ? links.includes('dfl_site') ? 'Ligado ao Site' : 'Ligado a uma integração' : 'Cadastro da loja'}</span></span>
                      {selected ? <CheckCircle2 size={20} className="shrink-0 text-emerald-300" aria-hidden="true" /> : <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border border-zinc-600" />}
                    </span>
                    {selected && why && <span className="mt-2 block text-xs font-semibold text-emerald-300">Recomendado: {why}</span>}
                    <span className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[.07] pt-3">
                      {([['Pedidos', String(row.orders)], ['Endereços', String(addresses.length)], ['Último pedido', shortDate(row.lastOrderAt)]] as const).map(([label, value]) => <span key={label}><span className="block text-xs text-zinc-500">{label}</span><span className="block text-base font-bold tabular-nums text-zinc-50">{value}</span></span>)}
                    </span>
                    <span className="mt-2 block break-words text-xs text-zinc-400">{maskedPhone(row.customer)} · {mainAddress(row.customer)}</span>
                  </label>
                  <button type="button" aria-expanded={open} onClick={() => setDetail(open ? '' : row.customer.id)} className="flex min-h-11 w-full items-center justify-between border-t border-white/[.07] px-3 text-xs font-semibold text-sky-300">Histórico e vínculos<ChevronDown size={16} className={open ? 'rotate-180' : ''} aria-hidden="true" /></button>
                  {open && <div className="space-y-1.5 px-3 pb-3 text-xs text-zinc-300">
                    {addresses.map(a => <p key={a.id} className="break-words">{a.address}</p>)}
                    <p>{phones.length ? phones.map(p => `Final ${p.number.replace(/\D/g, '').slice(-4)}`).join(' · ') : 'Telefone não informado'}</p>
                    <p>{row.customer.relationship_notes?.length ? plural(row.customer.relationship_notes.length, 'nota de relacionamento', 'notas de relacionamento') : 'Sem notas de relacionamento'}</p>
                    <button type="button" onClick={() => onOpenCustomer(row.customer.id)} className="min-h-11 font-semibold text-sky-300">Abrir cadastro</button>
                  </div>}
                </div>);
            })}
          </fieldset>

          {loading ? <p role="status" className="text-sm text-zinc-400">Conferindo se dá para unificar…</p>
            : failed ? <p role="alert" className="text-sm text-amber-300">Não foi possível conferir os vínculos agora. Nenhum cadastro foi alterado.</p>
            : impeded ? <section aria-label="Impedimento" className="space-y-4">
              <div role="alert" className="rounded-3xl bg-amber-500/[.09] p-4"><ShieldAlert size={26} className="text-amber-300" aria-hidden="true" /><h2 className="mt-3 text-base font-bold text-zinc-50">Precisamos preservar um vínculo</h2>
                {blocked.map(x => <p key={x.row.customer.id} className="mt-2 text-sm text-zinc-200">{x.row.customer.name}: {[...new Set(x.check.blocks.map(b => WHY[b.code] || b.message))].join(' ')}</p>)}
                <p className="mt-2 text-xs text-zinc-400">Nenhum cadastro foi alterado.</p></div>
              <div><h2 className="text-sm font-bold text-zinc-100">Como resolver</h2>
                <ul className="mt-1 divide-y divide-white/[.07]">
                  {swapTo && <li><button type="button" onClick={() => { touched.current = true; setKeeperId(swapTo); }} className="flex min-h-14 w-full items-center gap-3 text-left"><Link2 size={19} className="shrink-0 text-sky-300" aria-hidden="true" /><span className="flex-1 text-sm font-semibold text-zinc-100">Manter o cadastro que tem o vínculo</span><ChevronRight size={17} className="text-zinc-500" aria-hidden="true" /></button></li>}
                  {blocked.map(x => <li key={x.row.customer.id}><button type="button" onClick={() => onOpenCustomer(x.row.customer.id)} className="flex min-h-14 w-full items-center gap-3 text-left"><UserRound size={19} className="shrink-0 text-sky-300" aria-hidden="true" /><span className="min-w-0 flex-1 text-sm font-semibold text-zinc-100">Ver o cadastro de {x.row.customer.name}<span className="block text-xs font-normal text-zinc-400">Confira pedidos, locais e vínculos antes de voltar.</span></span><ChevronRight size={17} className="shrink-0 text-zinc-500" aria-hidden="true" /></button></li>)}
                </ul></div>
            </section>
            : !sources.length ? <p className="text-sm text-amber-300">Nenhum outro cadastro tem prova direta com este. Escolha outro para manter ou deixe separados.</p>
            : <>
              <div className="border-y border-white/[.07]"><button type="button" aria-expanded={preservedOpen} onClick={() => setPreservedOpen(v => !v)} className="flex min-h-12 w-full items-center gap-2.5 text-left text-sm font-semibold text-zinc-100"><ShieldCheck size={18} className="text-emerald-300" aria-hidden="true" /><span className="flex-1">O que será preservado</span><ChevronDown size={17} className={`text-zinc-400 transition-transform ${preservedOpen ? 'rotate-180' : ''}`} aria-hidden="true" /></button>
                {preservedOpen && <p className="pb-3 text-xs leading-relaxed text-zinc-400">Histórico, pedidos, endereços, telefones, notas e vínculos externos. A unificação fica registrada e pode ser desfeita.</p>}</div>
              {blocked.length > 0 && <p className="text-sm text-amber-300">{plural(blocked.length, 'cadastro fica de fora', 'cadastros ficam de fora')}: {blocked.map(x => x.row.customer.name).join(', ')}.</p>}
            </>}

          <div className="mt-auto space-y-2">
            {failed ? <PremiumButton variant="secondary" size="lg" fullWidth onClick={() => void verify()}>Tentar conferir de novo</PremiumButton>
              : !impeded && <PremiumButton variant="success" size="lg" fullWidth disabled={loading || !eligible.length} onClick={() => setStep('preview')}>Conferir e unificar</PremiumButton>}
            <PremiumButton variant={impeded ? 'secondary' : 'ghost'} size={impeded ? 'lg' : 'md'} fullWidth onClick={onSeparate}>Manter separados por enquanto</PremiumButton>
          </div>
        </>}
      </div>
    </div>
  );
}
