'use client';
import { ClipboardPaste, Zap } from 'lucide-react';
import type { OrderOrigin } from '@/types';
import { platformName } from './platform';

type Props = {
  origin: OrderOrigin;
  text: string;
  onText: (value: string) => void;
  onPaste: () => void;
  /** Colagem do teclado em caixa vazia: o cadastro lê sem pedir outro toque. */
  onPasteIntoEmpty?: () => void;
  onRead: () => void;
  inputRef?: React.Ref<HTMLTextAreaElement>;
  /** Frase sob o campo: o que acontece com o que for lido. */
  note: string;
  /** Prévia ou guia de leitura, entre o texto e a ação. */
  children?: React.ReactNode;
  /** Escolha de origem acima do texto (Caixa de Entrada). */
  selector?: React.ReactNode;
  placeholder?: string;
  hint?: string;
  label?: string;
  pasteLabel?: string;
  actionLabel?: string;
  /** Cor da ação conforme a tela (E11: verde-petróleo na aba Importar). */
  actionTone?: string;
  actionDisabled?: boolean;
  rows?: number;
};

const examples: Record<string, string> = {
  keeta: 'Exemplo Keeta: Pedido: K-12345 · Cliente: Maria · Total: R$ 42,00 · Bebidas: Kuat',
  food99: 'Exemplo 99Food: 123456 · Cliente Maria · Pago no app · R$ 42,00',
  ifood: 'Modelo iFood: #1234 12345678 · Cliente · Rua, número, bairro · Pago/Pix/Dinheiro',
};

/** Importar com Ligeiro: uma só composição no cadastro, na edição e na Caixa de Entrada. */
export function PlatformImport({ origin, text, onText, onPaste, onPasteIntoEmpty, onRead, inputRef, note, children, selector, placeholder, hint, label, pasteLabel = 'Colar do Celular', actionTone = 'bg-sky-500/15 text-sky-200', actionLabel = 'Identificar informações do pedido', actionDisabled = false, rows = 3 }: Props) {
  const platform = platformName(origin);
  return (
    <div className={`flex animate-in flex-col gap-3 rounded-[24px] border bg-zinc-900/70 p-4 fade-in ${origin === 'keeta' ? 'border-keeta/25' : origin === 'food99' ? 'border-amber-400/25' : origin === 'loja' ? 'border-zinc-800' : 'border-red-500/20'}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-50"><Zap size={18} className="text-amber-300" aria-hidden="true" />Importar com Ligeiro</h2>
        <button type="button" onClick={onPaste} className="flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-bold text-sky-300 active:scale-95"><ClipboardPaste size={14} aria-hidden="true" />{pasteLabel}</button>
      </div>
      {selector}
      <textarea aria-label={label || `Texto do pedido ${platform}`} ref={inputRef} rows={rows} placeholder={placeholder || `Cole o pedido do ${platform}`} value={text} onChange={event => onText(event.target.value)} data-dfl-parser-input="true"
        onPaste={() => { if (!text.trim()) onPasteIntoEmpty?.(); }}
        className="w-full resize-none rounded-2xl border border-zinc-700 bg-transparent p-4 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-sky-400" />
      {children}
      {hint !== '' && <div className="px-1 text-[11px] leading-relaxed text-zinc-500">{hint ?? (examples[origin] || examples.ifood)}</div>}
      <p className="px-1 text-xs text-zinc-400">{note}</p>
      <button type="button" onClick={onRead} disabled={actionDisabled} className={`min-h-14 w-full rounded-2xl text-sm font-bold active:scale-[.98] disabled:bg-zinc-800/70 disabled:text-zinc-400 ${actionTone}`}>{actionLabel}</button>
    </div>
  );
}

type Preview = { orderId?: string; customerName?: string; customerCharge?: string; value?: string; financialReview?: boolean; paymentReview?: unknown; paymentMethod?: string | null; drinks: string[]; observations: string[] };

/** Leitura antes de preencher: o que foi reconhecido e o que pede conferência. */
export function ImportPreview({ origin, updating, parsed, paymentLabel, drinks, warning }: { origin: OrderOrigin; updating: boolean; parsed: Preview | null | undefined; paymentLabel: string; drinks: string; warning?: string }) {
  const amount = parsed?.customerCharge || parsed?.value;
  const fields: [string, string | undefined][] = parsed ? [['Pedido', parsed.orderId], ['Cliente', parsed.customerName], ['Valor', amount && !parsed.financialReview ? 'R$ ' + amount : ''], ['Pagamento', paymentLabel]] : [];
  if (parsed && drinks) fields.push(['Bebidas', drinks]);
  if (parsed?.observations.length) fields.push(['Observações', parsed.observations.join(' · ')]);
  return (
    <section data-marketplace-preview aria-label={`Prévia do pedido ${platformName(origin)}`} role="status" aria-busy={updating} className="mt-3 rounded-2xl bg-zinc-900/70 px-3 py-2 text-xs">
      {updating ? 'Atualizando leitura…' : !parsed ? 'Confira a origem e cole um pedido por vez.' : <>
        <p className="py-1 font-bold text-zinc-200">Informações identificadas · {fields.slice(0, 3).filter(([, value]) => value).length}/3</p>
        <dl className="divide-y divide-zinc-800">{fields.map(([label, value]) => <div key={label} className="flex items-center justify-between gap-3 py-2"><dt className="text-zinc-400">{label}</dt><dd className={value ? 'break-words text-right font-semibold text-zinc-100' : 'text-amber-300'}>{value || 'Revisar'}</dd></div>)}</dl>
        {warning && <p className="text-amber-300">{warning}</p>}
      </>}
    </section>
  );
}
