'use client';
import { Banknote, CreditCard, QrCode } from 'lucide-react';
import { SwitchTrack } from '@/components/ui/SwitchTrack';

type Method = 'pix' | 'cartao' | 'dinheiro';
const chip = 'min-h-11 rounded-full px-3.5 text-sm font-semibold min-[360px]:px-5 disabled:opacity-40';

type ChoiceProps = {
  method: string | null | undefined;
  /** Falso quando o texto importado não identificou a forma (Keeta). */
  methodKnown?: boolean;
  isPaid: boolean;
  /** Keeta permite registrar a forma real de um pedido já pago. */
  keepFormsWhenPaid?: boolean;
  externalCourier: boolean;
  splitEnabled: boolean;
  canSplit: boolean;
  splitLocked?: boolean;
  onMethod: (method: Method) => void;
  onToggleSplit: () => void;
};

export function PaymentChoice({ method, methodKnown = true, isPaid, keepFormsWhenPaid = false, externalCourier, splitEnabled, canSplit, splitLocked, onMethod, onToggleSplit }: ChoiceProps) {
  const selected = (value: Method) => methodKnown && method === value && !splitEnabled;
  const paidBlocks = isPaid && !keepFormsWhenPaid;
  return (
    <div data-delivery-section="payment" className="flex scroll-mt-24 flex-col gap-2">
      <h2 className="text-base font-bold text-zinc-50">Pagamento</h2>
      {!methodKnown && <p role="status" className="text-xs text-amber-200">{isPaid ? 'Pagamento informado como pago; forma não identificada.' : 'Forma não identificada.'} Escolha a forma real.</p>}
      <div role="group" aria-label="Forma de pagamento" className="flex flex-wrap gap-1">
        {(['pix', 'cartao', 'dinheiro'] as const).map(value => <button key={value} type="button" aria-pressed={selected(value)} disabled={splitEnabled || (value !== 'pix' && paidBlocks)} onClick={() => onMethod(value)} className={`${chip} ${selected(value) ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'}`}>{value === 'pix' ? 'Pix' : value === 'cartao' ? 'Cartão' : 'Dinheiro'}</button>)}
        {canSplit && <button type="button" aria-pressed={splitEnabled} aria-label={splitEnabled ? 'Desativar pagamento dividido' : 'Ativar pagamento dividido'} disabled={splitLocked} onClick={onToggleSplit} className={`${chip} ${splitEnabled ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'}`}>Dividido</button>}
      </div>
      {!splitEnabled && methodKnown && method && <p className="text-xs text-zinc-400">{isPaid ? 'Pagamento antecipado · já recebido' : externalCourier ? 'A receber pela loja' : method === 'pix' ? 'Pix na entrega · Antecipação disponível' : method === 'dinheiro' ? 'Dinheiro na entrega' : 'Cartão na entrega'}</p>}
    </div>
  );
}

type SplitProps = {
  cash: string;
  onCash: (raw: string) => void;
  other: string;
  onOther: (raw: string) => void;
  otherMethod: string;
  onOtherMethod: (method: 'cartao' | 'pix') => void;
  review: { valid: boolean; errors: string[] };
  total: number;
  note?: React.ReactNode;
};

const amountBox = 'mt-1 flex h-12 items-center rounded-xl border border-zinc-700/65 bg-zinc-950/60 px-3 transition-colors focus-within:ring-1';
const amountInput = 'w-full min-w-0 border-0 bg-transparent p-0 text-base font-black tabular-nums text-zinc-100 shadow-none outline-none focus:outline-none focus:ring-0';

export function SplitPaymentFields({ cash, onCash, other, onOther, otherMethod, onOtherMethod, review, total, note }: SplitProps) {
  return (
    <section aria-label="Pagamento dividido" className="rounded-2xl bg-violet-500/[.06] p-3.5">
      <p className="text-xs font-black text-zinc-100">Pagamento dividido</p>
      <p className="mt-1 text-[11px] text-zinc-400">Dinheiro + Pix ou cartão</p>
      <div className="mt-4 space-y-3 border-t border-zinc-800 pt-3">
        <label className="block text-[11px] font-bold text-zinc-300">Valor em dinheiro
          <span className={`${amountBox} focus-within:border-amber-400/80 focus-within:ring-amber-400/20`}><Banknote size={17} className="mr-2 shrink-0 text-amber-400" /><span className="mr-1 text-xs text-zinc-500">R$</span><input inputMode="numeric" type="text" value={cash} onChange={event => onCash(event.target.value)} placeholder="0,00" className={amountInput} /></span>
        </label>
        <div>
          <p className="mb-2 text-[11px] font-bold text-zinc-300">Segunda forma de pagamento</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Segunda forma de pagamento">
            <button type="button" aria-pressed={otherMethod === 'cartao'} onClick={() => onOtherMethod('cartao')} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-xs font-bold ${otherMethod === 'cartao' ? 'border-sky-400/60 bg-sky-500/15 text-sky-300' : 'border-zinc-800 bg-zinc-900 text-zinc-400'}`}><CreditCard size={17} /> Cartão</button>
            <button type="button" aria-pressed={otherMethod === 'pix'} onClick={() => onOtherMethod('pix')} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-xs font-bold ${otherMethod === 'pix' ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-zinc-900 text-zinc-400'}`}><QrCode size={17} /> Pix</button>
          </div>
        </div>
        <label className="block text-[11px] font-bold text-zinc-300">Valor no {otherMethod === 'pix' ? 'Pix' : 'cartão'}
          <span className={`${amountBox} focus-within:border-emerald-400/80 focus-within:ring-emerald-400/20`}><span className="mr-1 text-xs text-zinc-500">R$</span><input type="text" inputMode="numeric" value={other} onChange={event => onOther(event.target.value)} placeholder="0,00" className={amountInput} /></span>
        </label>
        <div role="status" className={`rounded-xl border p-3 text-[11px] font-bold ${review.valid ? 'border-emerald-500/25 bg-emerald-500/[.08] text-emerald-300' : 'border-amber-500/25 bg-amber-500/[.06] text-amber-200'}`}>
          <p>{review.valid ? 'Valores conferidos: divisão exata.' : review.errors[0] || 'Informe os valores de cada parte.'}</p>
          <p className="mt-1 text-[11px] font-medium text-zinc-400">Total: {total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
        </div>
        <p className="text-[11px] leading-relaxed text-zinc-500">O pagamento fica pendente até o recebimento e o acerto da entrega.</p>
        {note}
      </div>
    </section>
  );
}

export function PrepaidSwitch({ checked, onToggle, hint = 'Marque quando o Pix já foi recebido' }: { checked: boolean; onToggle: () => void; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col"><span className="text-xs font-bold text-zinc-200">Pago antecipado?</span><span className="text-[11px] text-zinc-500">{hint}</span></div>
      <button type="button" role="switch" aria-checked={checked} aria-label="Pago antecipado" onClick={onToggle} className="flex min-h-11 shrink-0 items-center"><SwitchTrack on={checked} /></button>
    </div>
  );
}

export function ChangeForField({ value, onValue }: { value: string; onValue: (raw: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-zinc-400">Troco para (R$)
      <input type="text" inputMode="numeric" placeholder="Ex: 50,00" value={value} onChange={event => onValue(event.target.value)} className="h-12 rounded-2xl border border-zinc-800 bg-zinc-900/55 px-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none" />
    </label>
  );
}

export function PlatformReceiptNotice() {
  return <div className="rounded-2xl bg-sky-500/[.05] p-3"><p className="text-xs font-black text-sky-200">Recebimento pela plataforma</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-400">O pagamento é administrado pela plataforma. Não há cobrança ou troco sob responsabilidade do motoboy DFL.</p></div>;
}

/** Composição do pedido já pago na plataforma: nada de forma, troco ou cobrança. */
export function PlatformPaidNotice({ method, onUndo }: { method?: string | null; onUndo: () => void }) {
  return (
    <div data-dfl-platform-paid className="rounded-2xl bg-sky-500/[.06] p-3.5">
      <p className="text-sm font-black text-sky-200">Pago pela plataforma</p>
      <p className="mt-1 text-xs leading-relaxed text-zinc-400">Nada a cobrar na entrega.{method ? ` Forma informada: ${method === 'pix' ? 'Pix' : method === 'dinheiro' ? 'dinheiro' : 'cartão'}.` : ''} O repasse à loja não é confirmado por este registro.</p>
      <button type="button" onClick={onUndo} className="mt-1 min-h-11 text-xs font-bold text-sky-300">Não foi pago pela plataforma</button>
    </div>
  );
}

export function PlatformPaidSwitch({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col"><span className="text-xs font-bold text-zinc-200">Pago pela plataforma?</span><span className="text-[11px] text-zinc-500">Marque quando o cliente já pagou lá</span></div>
      <button type="button" role="switch" aria-checked={checked} aria-label="Pago pela plataforma" onClick={onToggle} className="flex min-h-11 shrink-0 items-center"><SwitchTrack on={checked} /></button>
    </div>
  );
}

export function ManualItemsField({ value, onValue }: { value: string; onValue: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-zinc-400">O que é o pedido? (opcional)</span><input type="text" maxLength={180} value={value} onChange={event => onValue(event.target.value)} placeholder="Ex.: 2 Armaria e 1 Fanta 1 L" className="h-12 rounded-2xl border border-zinc-800 bg-zinc-900/55 px-4 text-sm text-zinc-100 outline-none focus:border-emerald-500" /><span className="text-[11px] text-zinc-500">Aparece na conferência e no aviso de recebimento no WhatsApp, se autorizado.</span></label>
  );
}
