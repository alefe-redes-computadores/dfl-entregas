'use client';

/** Ficha do cliente: saldo a receber, pedidos por mês da venda, recebimento e preferências privadas.
 * Composição dos desenhos GOLD aprovados (docs/prototipos/gold-recebimento-posterior), claro e escuro. */
import { writeClipboardText } from '@/lib/native/clipboard';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, CalendarClock, Check, CheckCircle2, ChevronRight, History, Settings, Share2, ShieldCheck, UserRound, Wallet, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { toast, operationalErrorExplanation } from '@/lib/operational-toast';
import type { Customer, Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { TemporalSelectionSheet } from '@/components/ui/TemporalSelectionSheet';
import { SwitchTrack } from '@/components/ui/SwitchTrack';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { allocateReceipt, brl, customerStatement, orderLabel, statementShareText, type ReceivableOrder } from '@/lib/operation/receivables';

const dayMonth = (date: string) => new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
const civil = (date: string) => date.split('-').reverse().join('/');
const card = 'rounded-3xl border border-zinc-200 bg-white p-5 dark:border-transparent dark:bg-zinc-900';
const line = 'border-zinc-200 dark:border-white/10';
const strong = 'text-zinc-900 dark:text-zinc-50';
const muted = 'text-zinc-500 dark:text-zinc-400';
const amber = 'text-amber-700 dark:text-amber-400';
type Conditions = Omit<NonNullable<Customer['receivable_authority']>, 'updated_at' | 'actor_uid' | 'revision'>;

export function CustomerReceivables({ customer, deliveries, onOpenOrder, openPreferences = false }: { customer: Customer; deliveries: Delivery[]; onOpenOrder: (delivery: Delivery) => void; openPreferences?: boolean }) {
  const uid = useAppStore(state => state.user?.uid);
  const hidden = useAppStore(state => state.isPrivacyMode);
  const updateCustomer = useAppStore(state => state.updateCustomer);
  const setDueDate = useAppStore(state => state.setReceivableDueDate);
  const statement = useMemo(() => customerStatement(customer.id, deliveries), [customer.id, deliveries]);
  const [paying, setPaying] = useState(false);
  const [history, setHistory] = useState(false);
  const [preferences, setPreferences] = useState(openPreferences);
  const [dating, setDating] = useState<ReceivableOrder | null>(null);
  if (!isSuperadminUid(uid)) return null;
  const money = (value: number) => hidden ? 'R$ •••' : brl(value);

  const share = async () => {
    const text = statementShareText(customer.name, statement);
    try {
      if (Capacitor.isNativePlatform()) await Share.share({ text });
      else if (navigator.share) await navigator.share({ text });
      else { await writeClipboardText(text); toast.success('Resumo copiado.'); }
    } catch (error) {
      if (!/cancel|abort/i.test(error instanceof Error ? error.message + error.name : '')) toast.error('Não foi possível compartilhar o resumo.');
    }
  };
  const saveDate = async (delivery: Delivery, date: string | null) => {
    try { await setDueDate(delivery.id, date); toast.success(date ? 'Previsão atualizada.' : 'Previsão removida.'); }
    catch (error) { toast.error(operationalErrorExplanation(error)); }
  };
  const row = (icon: typeof History, label: string, onClick: () => void, expanded?: boolean) => {
    const Icon = icon;
    return <button type="button" onClick={onClick} aria-expanded={expanded} className={`flex min-h-14 w-full items-center gap-3 border-b px-1 text-left ${line}`}>
      <Icon size={19} aria-hidden="true" className={muted} /><span className={`flex-1 text-sm font-medium ${strong}`}>{label}</span>
      <ChevronRight size={18} aria-hidden="true" className={`${muted} ${expanded ? 'rotate-90' : ''}`} />
    </button>;
  };

  return <section aria-label="Recebimentos do cliente" data-receivables>
    {statement.totalCents > 0 && <div className={card}>
      <div className="flex items-start justify-between gap-3"><h2 className={`text-sm font-medium ${muted}`}>Total a receber</h2><Wallet size={20} aria-hidden="true" className={amber} /></div>
      <p data-receivable-total className={`mt-2 text-3xl font-semibold tabular-nums ${amber}`}>{money(statement.totalCents)}</p>
      <p className={`mt-2 text-xs ${muted}`}>{statement.openCount} {statement.openCount === 1 ? 'pedido aguardando' : 'pedidos aguardando'} pagamento</p>
      {statement.nextDue && <div data-next-due className="mt-4 rounded-2xl bg-amber-50 p-4 dark:bg-amber-400/[.08]">
        <p className={`flex items-center gap-2 text-sm font-medium ${amber}`}><CalendarClock size={18} aria-hidden="true" />Próximo recebimento</p>
        <p className="mt-2 flex items-baseline justify-between gap-3"><span className={`text-sm font-semibold ${strong}`}>{dayMonth(statement.nextDue.date)}</span><span className={`text-lg font-semibold tabular-nums ${amber}`}>{money(statement.nextDue.cents)}</span></p>
      </div>}
      {statement.months.map(month => <div key={month.key} data-receivable-month={month.key} className={`mt-4 border-t pt-4 ${line}`}>
        <p className={`flex justify-between gap-3 text-xs ${muted}`}><span>{month.label}</span><span className="tabular-nums">{money(month.totalCents)}</span></p>
        <ul>{month.orders.map(order => <li key={order.delivery.id} className="pt-2">
          <button type="button" onClick={() => onOpenOrder(order.delivery)} className="flex min-h-12 w-full items-center gap-3 text-left">
            <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${strong}`}>{orderLabel(order.delivery)}</span>
              <span className={`block text-xs ${muted}`}>{order.day} · {order.delivery.completed ? 'Concluído' : 'Pendente'}{order.receivedCents ? ` · recebido ${money(order.receivedCents)}` : ''}</span></span>
            <span className={`shrink-0 text-sm font-semibold tabular-nums ${strong}`}>{money(order.balanceCents)}</span>
            <ChevronRight size={16} aria-hidden="true" className={muted} />
          </button>
          <button type="button" data-due-date onClick={() => setDating(order)} className={`flex min-h-11 items-center text-xs font-medium ${order.dueDate ? amber : muted}`}>
            {order.dueDate ? `Receber em ${civil(order.dueDate)}` : 'Data a combinar'}
          </button>
          {order.dueDate && <button type="button" onClick={() => void saveDate(order.delivery, null)} className={`ml-4 min-h-11 text-xs underline ${muted}`}>Tirar data</button>}
        </li>)}</ul>
      </div>)}
      <button type="button" onClick={() => setPaying(true)} className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-100 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
        <CheckCircle2 size={18} aria-hidden="true" />Registrar recebimento
      </button>
      <button type="button" onClick={() => void share()} className={`mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-sm ${muted}`}><Share2 size={16} aria-hidden="true" />Compartilhar resumo</button>
    </div>}
    {statement.receipts.length > 0 && <>
      {row(History, 'Histórico de recebimentos', () => setHistory(open => !open), history)}
      {history && <ul data-receipt-history className={`divide-y border-b ${line} divide-zinc-200 dark:divide-white/[.06]`}>{statement.receipts.map(receipt => <li key={receipt.delivery.id + receipt.id}>
        <button type="button" onClick={() => onOpenOrder(receipt.delivery)} className="flex min-h-14 w-full items-center gap-3 px-1 text-left">
          <span className="min-w-0 flex-1"><span className={`block truncate text-sm ${strong}`}>{orderLabel(receipt.delivery)}</span><span className={`block text-xs ${muted}`}>Recebido em {new Date(receipt.at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span></span>
          <span className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{money(receipt.cents)}</span>
        </button>
      </li>)}</ul>}
    </>}
    {row(Settings, 'Preferências do cliente', () => setPreferences(true))}
    {dating && <TemporalSelectionSheet title="Previsão de recebimento" mode="date" date={dating.dueDate || ''} onClose={() => setDating(null)}
      onApply={({ date }) => { const delivery = dating.delivery; setDating(null); void saveDate(delivery, date); }} />}
    {paying && <RegisterReceiptSheet statement={statement} money={money} onClose={() => setPaying(false)} />}
    {preferences && <PreferencesSheet customer={customer} usedCents={statement.totalCents} money={money} onClose={() => setPreferences(false)}
      onSave={async next => {
        try { await updateCustomer(customer.id, { receivable_authority: { ...next, revision: customer.receivable_authority?.revision ?? 0, updated_at: new Date().toISOString(), actor_uid: uid! } }, customer.updated_at ?? null); return true; }
        catch (error) { toast.error(operationalErrorExplanation(error)); return false; }
      }} />}
  </section>;
}

function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  useOperationalDialog(panel, onClose, { priority: 190 });
  if (typeof document === 'undefined') return null;
  return createPortal(<div className="fixed inset-0 z-[190] flex items-end justify-center bg-black/70" onClick={onClose}>
    <section ref={panel} role="dialog" aria-modal="true" aria-label={label} onClick={event => event.stopPropagation()}
      className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] dark:bg-zinc-950">
      {children}
    </section>
  </div>, document.body);
}

function RegisterReceiptSheet({ statement, money, onClose }: { statement: ReturnType<typeof customerStatement>; money: (value: number) => string; onClose: () => void }) {
  const register = useAppStore(state => state.registerReceivablePayment);
  const orders = statement.months.flatMap(month => month.orders);
  const [selected, setSelected] = useState<string[]>(orders.length === 1 ? [orders[0].delivery.id] : []);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Uma identidade por abertura: repetir o toque ou a tentativa não soma duas vezes.
  const [batchId] = useState(() => 'rcv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  const chosen = orders.filter(order => selected.includes(order.delivery.id));
  const due = chosen.reduce((sum, order) => sum + order.balanceCents, 0);
  const amount = typed === null ? due : Number(typed.replace(/\D/g, ''));
  const valid = amount > 0 && amount <= due;
  const toggle = (id: string) => { setTyped(null); setSelected(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id]); };
  const confirm = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await register(batchId, allocateReceipt(chosen.map(order => order.delivery), amount));
      toast.success('Recebimento registrado.');
      onClose();
    } catch (error) { toast.error(operationalErrorExplanation(error)); setBusy(false); }
  };
  return <Sheet label="Registrar recebimento" onClose={onClose}>
    <div className="flex items-center justify-between gap-3"><h2 className={`text-lg font-semibold ${strong}`}>Registrar recebimento</h2>
      <button type="button" aria-label="Fechar" onClick={onClose} className={`grid h-11 w-11 place-items-center ${strong}`}><X size={20} /></button></div>
    <p className={`mt-1 text-sm ${muted}`}>Selecione os pedidos que foram pagos.</p>
    <ul className="mt-3 space-y-3">{orders.map(order => {
      const on = selected.includes(order.delivery.id);
      return <li key={order.delivery.id}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(order.delivery.id)}
        className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border p-4 text-left ${on ? 'border-emerald-600/50 bg-emerald-50 dark:bg-emerald-500/10' : 'border-zinc-200 dark:border-white/10 dark:bg-zinc-900'}`}>
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${on ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-400'}`}>{on && <Check size={14} aria-hidden="true" />}</span>
        <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-semibold ${strong}`}>{orderLabel(order.delivery)}</span><span className={`block text-xs ${muted}`}>{order.monthLabel}</span></span>
        <span className={`shrink-0 text-sm font-semibold tabular-nums ${strong}`}>{money(order.balanceCents)}</span>
      </button></li>;
    })}</ul>
    <div className={`mt-4 border-t pt-4 ${line}`}>
      <label className={`block text-xs ${muted}`} htmlFor="receipt-amount">Valor recebido</label>
      <input id="receipt-amount" inputMode="numeric" disabled={!chosen.length} value={brl(amount)} onChange={event => setTyped(event.target.value)}
        className="mt-1 min-h-12 w-full bg-transparent text-3xl font-semibold tabular-nums text-emerald-700 outline-none disabled:opacity-40 dark:text-emerald-300" />
      {amount > due && <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">O valor passa do saldo dos pedidos escolhidos.</p>}
      <p className={`mt-2 flex justify-between gap-3 text-sm ${muted}`}><span>Saldo restante</span><span data-receipt-remaining className={`tabular-nums ${amber}`}>{money(Math.max(0, statement.totalCents - (valid ? amount : 0)))}</span></p>
    </div>
    <button type="button" disabled={!valid || busy} onClick={() => void confirm()} className="mt-4 min-h-14 w-full rounded-2xl bg-emerald-500 text-sm font-semibold text-zinc-950 disabled:opacity-40">{busy ? 'Registrando…' : 'Confirmar recebimento'}</button>
  </Sheet>;
}

const reminderOptions = [[0, 'Somente no vencimento'], [2, 'A cada 2 dias'], [3, 'A cada 3 dias'], [7, 'A cada 7 dias']] as const;

/** Condições comerciais privadas: liberação, limite e lembretes (guardados para a integração futura). */
function PreferencesSheet({ customer, usedCents, money, onSave, onClose }: { customer: Customer; usedCents: number; money: (value: number) => string; onSave: (next: Conditions) => Promise<boolean>; onClose: () => void }) {
  const current = customer.receivable_authority;
  const [allowed, setAllowed] = useState(current?.allowed === true);
  const [limited, setLimited] = useState(current?.limit_cents !== undefined && current?.limit_cents !== null);
  const [limit, setLimit] = useState(current?.limit_cents ?? 0);
  const [reminders, setReminders] = useState(current?.reminders === true);
  const [every, setEvery] = useState<0 | 2 | 3 | 7>(current?.reminder_interval_days ?? 0);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    if (allowed && limited && limit <= 0) { toast.error('Informe o valor do limite ou escolha "Sem limite".'); return; }
    setBusy(true);
    const ok = await onSave({ allowed, limit_cents: limited ? limit : null, reminders: allowed && reminders, reminder_interval_days: every });
    setBusy(false);
    if (ok) onClose();
  };
  const toggle = (title: string, note: string, on: boolean, change: (value: boolean) => void) =>
    <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => change(!on)} className="flex w-full items-center gap-4 py-4 text-left">
      <span className="min-w-0 flex-1"><span className={`block text-sm font-semibold ${strong}`}>{title}</span><span className={`mt-1 block text-xs ${muted}`}>{note}</span></span>
      <SwitchTrack on={on} />
    </button>;
  const available = limit - usedCents;
  return <Sheet label="Condições comerciais" onClose={onClose}>
    <div className="flex items-center gap-2"><button type="button" aria-label="Voltar" onClick={onClose} className={`grid h-11 w-11 place-items-center ${strong}`}><ArrowLeft size={20} /></button><h2 className={`text-lg font-semibold ${strong}`}>Condições comerciais</h2></div>
    <div className={`mt-2 flex items-center gap-3 border-b pb-4 ${line}`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><UserRound size={20} aria-hidden="true" /></span>
      <span className="min-w-0"><span className={`block truncate text-sm font-semibold ${strong}`}>{customer.name}</span><span className={`block text-xs ${muted}`}>Preferências individuais</span></span>
    </div>
    <div className={`border-b ${line}`}>{toggle('Permitir receber depois', 'Autorização exclusiva deste cliente.', allowed, setAllowed)}</div>
    {allowed && <div className={`border-b py-4 ${line}`}>
      <h3 className={`text-sm font-semibold ${strong}`}>Limite de compras a prazo</h3>
      <div role="radiogroup" aria-label="Limite de compras a prazo" className="mt-3 flex gap-2">{([[true, 'Definir limite'], [false, 'Sem limite']] as const).map(([value, label]) =>
        <button key={label} type="button" role="radio" aria-checked={limited === value} onClick={() => setLimited(value)} className={`min-h-11 rounded-2xl px-5 text-sm ${limited === value ? `bg-zinc-100 font-semibold dark:bg-zinc-800 ${strong}` : muted}`}>{label}</button>)}</div>
      {limited && <>
        <label htmlFor="credit-limit" className={`mt-4 block text-xs ${muted}`}>Limite autorizado</label>
        <input id="credit-limit" inputMode="numeric" value={brl(limit)} onChange={event => setLimit(Math.min(99_999_999, Number(event.target.value.replace(/\D/g, ''))))}
          className={`mt-2 min-h-12 w-full rounded-2xl border bg-transparent px-4 text-base tabular-nums outline-none focus:border-emerald-500 ${line} ${strong}`} />
        <div data-limit-usage className="mt-3 rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-900">
          <p className={`flex justify-between gap-3 text-xs ${muted}`}><span>Limite utilizado</span><span className={`text-sm font-semibold tabular-nums ${strong}`}>{money(usedCents)}</span></p>
          <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-300 dark:bg-zinc-800"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${limit ? Math.min(100, Math.round(usedCents / limit * 100)) : 0}%` }} /></div>
          <p className={`mt-3 flex justify-between gap-3 text-xs ${muted}`}><span>{available < 0 ? 'Acima do limite' : 'Disponível'}</span><span className={`text-sm font-semibold tabular-nums ${available < 0 ? amber : 'text-emerald-700 dark:text-emerald-300'}`}>{money(Math.abs(available))}</span></p>
        </div>
        <p className={`mt-3 flex items-center gap-2 text-xs ${muted}`}><ShieldCheck size={16} aria-hidden="true" className={amber} />Ultrapassar o limite exige sua autorização.</p>
      </>}
    </div>}
    {allowed && <div className={`border-b ${line}`}>
      {toggle('Lembretes de pagamento', 'Automação futura, mediante autorização. Nada é enviado hoje.', reminders, setReminders)}
      {reminders && <div className="pb-4">
        <label className={`sr-only`} htmlFor="reminder-every">Frequência dos lembretes</label>
        <PremiumChoicePicker label="Frequência dos lembretes" value={String(every)} options={reminderOptions.map(([value, label]) => ({ value: String(value), label }))} onChange={value => setEvery(Number(value) as 0 | 2 | 3 | 7)} />
        <p className={`mt-3 text-xs ${muted}`}>Interrompe após pagamento, renegociação, pedido do cliente ou 3 tentativas.</p>
      </div>}
    </div>}
    <p className={`mt-4 flex items-center gap-2 text-xs ${muted}`}><ShieldCheck size={16} aria-hidden="true" className="text-emerald-600 dark:text-emerald-300" />Condição privada. Não aparece no Site nem no Bão.</p>
    <button type="button" disabled={busy} onClick={() => void save()} className="mt-4 min-h-14 w-full rounded-2xl bg-emerald-100 text-sm font-semibold text-emerald-800 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300">{busy ? 'Salvando…' : 'Salvar preferências'}</button>
  </Sheet>;
}
