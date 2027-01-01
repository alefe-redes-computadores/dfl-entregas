'use client';

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, FileEdit } from 'lucide-react';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { DeliveryOriginBadge } from '@/components/deliveries/DeliveryOriginBadge';
import { parseInboxMoney, type DeliveryInboxDraft, type DeliveryInboxSource } from '@/lib/delivery-inbox';
import { orderReviewFields } from '@/lib/ifood-parser-quality';
import { defaultMarketplaceFulfillment, type MarketplaceDeliveryModes } from '@/lib/operation/marketplace-modes';
import { importedPlatformPaid } from '@/lib/delivery-finance';
import { draftOrigin } from '@/lib/operation/inboxBatch';
import { amountBR } from '@/lib/format-money';

type PaymentChoice = '' | 'paid' | 'pix' | 'cartao' | 'dinheiro';

const sourceChannel = {
  ifood: 'ifood',
  food99: 'food99',
  keeta: 'keeta',
  whatsapp: 'whatsapp',
  loja: 'store',
  texto: 'unknown',
} as const;

const sourceLabel: Record<DeliveryInboxSource, string> = {
  ifood: 'iFood',
  food99: '99Food',
  keeta: 'Keeta',
  whatsapp: 'WhatsApp',
  loja: 'Loja',
  texto: 'Origem a confirmar',
};

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function initialPaymentChoice(draft: DeliveryInboxDraft, mode: string): PaymentChoice {
  const origin = draftOrigin(draft);
  const parsed = draft.parsed;
  if (parsed.paymentReview) return '';
  if (importedPlatformPaid(origin, mode, parsed)) return 'paid';
  if (parsed.isPaid && parsed.paymentMethod) return 'paid';
  if (parsed.paymentMethod === 'pix') return 'pix';
  if (parsed.paymentMethod === 'cartao') return 'cartao';
  if (parsed.paymentMethod === 'dinheiro') return 'dinheiro';
  // Regra soberana: quando o pagamento é desconhecido, NENHUMA opção vem pré-selecionada.
  return '';
}

function normalizeMoneyInput(raw: string): string {
  const value = parseInboxMoney(raw);
  return value > 0 ? amountBR(value) : '';
}

export function InboxGuidedReview({
  drafts,
  startIndex = 0,
  modes,
  onSave,
  onOpenFull,
  onClose,
}: {
  drafts: readonly DeliveryInboxDraft[];
  startIndex?: number;
  modes?: Partial<MarketplaceDeliveryModes>;
  onSave: (updated: DeliveryInboxDraft) => void;
  onOpenFull: (draft: DeliveryInboxDraft) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, startIndex), Math.max(0, drafts.length - 1)));
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useOperationalDialog(panel, onClose, { priority: 330, initialFocus: closeRef });

  const current = drafts[index];
  if (!current || typeof document === 'undefined') return null;

  return createPortal(
    <InboxGuidedReviewStep
      key={current.id}
      panelRef={panel}
      closeRef={closeRef}
      draft={current}
      position={index}
      total={drafts.length}
      modes={modes}
      onBack={onClose}
      onSave={(updated) => {
        onSave(updated);
        if (index + 1 < drafts.length) setIndex(index + 1);
        else onClose();
      }}
      onSkip={() => {
        // Pular nunca descarta o pedido: apenas avança para o próximo ou fecha.
        if (index + 1 < drafts.length) setIndex(index + 1);
        else onClose();
      }}
      onOpenFull={() => onOpenFull(current)}
    />,
    document.body,
  );
}

function InboxGuidedReviewStep({
  panelRef,
  closeRef,
  draft,
  position,
  total,
  modes,
  onBack,
  onSave,
  onSkip,
  onOpenFull,
}: {
  panelRef: React.RefObject<HTMLElement>;
  closeRef: React.RefObject<HTMLButtonElement>;
  draft: DeliveryInboxDraft;
  position: number;
  total: number;
  modes?: Partial<MarketplaceDeliveryModes>;
  onBack: () => void;
  onSave: (updated: DeliveryInboxDraft) => void;
  onSkip: () => void;
  onOpenFull: () => void;
}) {
  const origin = draftOrigin(draft);
  const mode = defaultMarketplaceFulfillment(modes, origin);

  const [source, setSource] = useState<DeliveryInboxSource>(draft.source);
  const [customerName, setCustomerName] = useState(draft.parsed.customerName || '');
  const [orderId, setOrderId] = useState(draft.parsed.orderId || '');
  const [ifoodId, setIfoodId] = useState(draft.parsed.ifoodId || '');
  const [address, setAddress] = useState(draft.parsed.address || '');
  const [valueInput, setValueInput] = useState(draft.parsed.customerCharge || draft.parsed.value || '');
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice>(() => initialPaymentChoice(draft, mode));
  const [changeFor, setChangeFor] = useState(draft.parsed.changeFor || '');
  const [error, setError] = useState('');

  const pendingFields = useMemo(() => {
    const computed = orderReviewFields(draft.parsed, source, mode);
    return Array.from(new Set([...draft.missingFields, ...computed]));
  }, [draft.missingFields, draft.parsed, source, mode]);

  const needsSource = source === 'texto' || pendingFields.includes('origem a confirmar');
  const needsValue = pendingFields.includes('valor') || Boolean(draft.parsed.financialReview);
  const needsPayment = pendingFields.includes('forma de pagamento') || Boolean(draft.parsed.paymentReview);
  const needsAddress = mode === 'delivery' && (pendingFields.includes('endereço') || !draft.parsed.address?.trim());
  const needsCustomer = mode !== 'counter' && (pendingFields.includes('cliente') || !draft.parsed.customerName?.trim());
  const needsOrderId =
    pendingFields.includes('número Keeta') ||
    pendingFields.includes('pedido 99Food') ||
    pendingFields.includes('pedido');
  const needsIfoodId = source === 'ifood' && pendingFields.includes('ID iFood');
  const needsChange = pendingFields.includes('troco') || Boolean(draft.parsed.cashChangeReview);

  const numericValue = parseInboxMoney(valueInput);
  const platformPaid = importedPlatformPaid(draftOrigin({ source }), mode, {
    isPaid: paymentChoice === 'paid' ? true : draft.parsed.isPaid,
    paymentReview: false,
    changeFor: draft.parsed.changeFor,
  });
  const chargeAmount = paymentChoice === 'paid' || (mode === 'external_delivery' && platformPaid) ? 0 : Math.max(0, numericValue);
  const progressPct = total > 0 ? Math.round(((position + 1) / total) * 100) : 100;

  const channel = sourceChannel[source];
  const orderTag = orderId ? `#${orderId}` : sourceLabel[source];
  const otherChecksOk = !needsSource && !needsCustomer && !needsAddress && !needsOrderId && !needsIfoodId && !needsValue;

  const handleSave = () => {
    setError('');
    if (needsSource && source === 'texto') {
      setError('Escolha a origem do pedido para continuar.');
      return;
    }
    if (needsValue && numericValue <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (needsPayment && !paymentChoice) {
      setError('Escolha como será o pagamento para salvar.');
      return;
    }

    const formattedValue = numericValue > 0 ? amountBR(numericValue) : draft.parsed.customerCharge || draft.parsed.value;
    const isPaid = paymentChoice === 'paid';
    const paymentMethod =
      paymentChoice === 'pix' || paymentChoice === 'cartao' || paymentChoice === 'dinheiro'
        ? paymentChoice
        : paymentChoice === 'paid'
          ? draft.parsed.paymentMethod || 'pix'
          : draft.parsed.paymentMethod;

    const nextParsed = {
      ...draft.parsed,
      customerName: customerName.trim(),
      orderId: orderId.trim(),
      ifoodId: ifoodId.replace(/\D/g, '').trim(),
      address: address.trim(),
      customerCharge: formattedValue,
      value: draft.parsed.subsidy
        ? amountBR(parseInboxMoney(formattedValue) + parseInboxMoney(draft.parsed.subsidy))
        : formattedValue,
      paymentMethod,
      isPaid,
      paymentReview: paymentChoice ? false : draft.parsed.paymentReview,
      financialReview: numericValue > 0 ? false : draft.parsed.financialReview,
      changeFor: paymentChoice === 'dinheiro' ? normalizeMoneyInput(changeFor) : '',
      cashChangeReview: false,
    };

    const nextMissing = orderReviewFields(nextParsed, source, mode);
    const updated: DeliveryInboxDraft = {
      ...draft,
      source,
      sourceEvidence: true,
      parsed: nextParsed,
      missingFields: nextMissing,
      confidence: nextMissing.length ? 0 : 100,
      status:
        draft.duplicateDeliveryId || draft.importConflicts?.length || nextMissing.length > 0
          ? 'review'
          : 'ready',
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
  };

  const paymentOptions: { key: Exclude<PaymentChoice, ''>; label: string; hint?: string }[] = [
    { key: 'paid', label: 'Já pago · não cobrar', hint: 'Só marque se o pagamento estiver confirmado.' },
    { key: 'pix', label: 'Pix na entrega' },
    { key: 'cartao', label: 'Cartão na entrega' },
    { key: 'dinheiro', label: 'Dinheiro na entrega' },
  ];

  return (
    <div className="fixed inset-0 z-[330] flex flex-col bg-zinc-950 text-zinc-100">
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Revisar pedidos"
        className="mx-auto flex h-full w-full max-w-md flex-col"
      >
        <header className="sticky top-0 z-10 border-b border-zinc-900 bg-zinc-950/95 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <button
              ref={closeRef}
              type="button"
              onClick={onBack}
              className="flex min-h-11 items-center gap-1 -ml-2 px-2 text-sm font-semibold text-zinc-200"
            >
              <ChevronLeft size={20} aria-hidden="true" />
              Revisar pedidos
            </button>
            <span className="text-xs font-semibold tabular-nums text-zinc-400">
              {position + 1} de {total}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso da revisão guiada"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={position + 1}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800"
          >
            <div className="h-full rounded-full bg-teal-500 transition-[width] duration-200" style={{ width: `${progressPct}%` }} />
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
          <article className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <DeliveryOriginBadge channel={channel} size="compact" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-zinc-50">
                    {sourceLabel[source]} · {orderTag}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {customerName.trim() || 'Cliente não identificado'}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] text-zinc-400">Valor identificado</p>
                <p className={`text-sm font-bold tabular-nums ${numericValue > 0 ? 'text-zinc-50' : 'text-amber-300'}`}>
                  {numericValue > 0 ? money(numericValue) : 'A confirmar'}
                </p>
              </div>
            </div>
            {otherChecksOk && (
              <p className="mt-3 flex items-center gap-1.5 border-t border-white/[.06] pt-2.5 text-xs font-medium text-emerald-300">
                <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                Demais dados conferidos
              </p>
            )}
          </article>

          <section
            aria-label="Campos pendentes para revisão"
            className="space-y-4 rounded-2xl border border-amber-500/30 bg-amber-500/[.06] p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                {needsPayment && pendingFields.length === 1
                  ? 'Como será o pagamento?'
                  : 'Complete as informações pendentes'}
              </span>
            </div>

            {needsSource && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-200">Origem do pedido</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['ifood', 'food99', 'keeta', 'whatsapp', 'loja'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={source === item}
                      onClick={() => setSource(item)}
                      className={`min-h-11 rounded-xl border px-2 text-xs font-semibold ${
                        source === item
                          ? 'border-teal-400 bg-teal-500/20 text-teal-100'
                          : 'border-zinc-700 bg-zinc-900/60 text-zinc-300'
                      }`}
                    >
                      {sourceLabel[item]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {needsOrderId && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Número do pedido</span>
                <input
                  type="text"
                  value={orderId}
                  onChange={(event) => setOrderId(event.target.value)}
                  placeholder="Ex.: 1234"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {needsIfoodId && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">ID iFood (8 dígitos)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={ifoodId}
                  onChange={(event) => setIfoodId(event.target.value)}
                  placeholder="12345678"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {needsCustomer && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Nome do cliente</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Nome do cliente"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {needsAddress && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Endereço de entrega</span>
                <input
                  type="text"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Rua, número e bairro"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {needsValue && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Valor a cobrar (R$)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valueInput}
                  onChange={(event) => setValueInput(event.target.value)}
                  placeholder="0,00"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm tabular-nums text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {(needsPayment || paymentChoice === '') && (
              <div role="radiogroup" aria-label="Como será o pagamento?" className="space-y-2">
                {pendingFields.length > 1 && (
                  <p className="text-xs font-semibold text-zinc-200">Como será o pagamento?</p>
                )}
                {paymentOptions.map((option) => {
                  const selected = paymentChoice === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPaymentChoice(option.key)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                        selected
                          ? 'border-teal-400 bg-teal-500/15 text-zinc-50'
                          : 'border-zinc-700/80 bg-zinc-950/60 text-zinc-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                          selected ? 'border-teal-400' : 'border-zinc-500'
                        }`}
                      >
                        {selected && <span className="h-2.5 w-2.5 rounded-full bg-teal-400" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{option.label}</span>
                        {option.hint && (
                          <span className="block text-[11px] text-zinc-400">{option.hint}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {(paymentChoice === 'dinheiro' || needsChange) && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Troco para (opcional)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={changeFor}
                  onChange={(event) => setChangeFor(event.target.value)}
                  placeholder="Ex.: 50,00"
                  className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm tabular-nums text-zinc-100 outline-none focus:border-teal-400"
                />
              </label>
            )}

            {draft.parsed.subsidy && (
              <p className="text-[11px] text-zinc-300">
                Cupom da plataforma preservado: <strong className="tabular-nums">R$ {draft.parsed.subsidy}</strong>
              </p>
            )}

            <div className="flex items-center justify-between border-t border-amber-500/20 pt-3">
              <span className="text-xs font-medium text-zinc-300">Valor a cobrar</span>
              <span className="text-base font-bold tabular-nums text-zinc-50">
                {numericValue > 0 || paymentChoice === 'paid' ? money(chargeAmount) : 'A confirmar'}
              </span>
            </div>

            {error && (
              <p role="alert" className="text-xs font-semibold text-amber-200">
                {error}
              </p>
            )}
          </section>
        </div>

        <footer className="shrink-0 space-y-2 border-t border-zinc-900 bg-zinc-950 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={handleSave}
            className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-teal-600 text-sm font-bold text-white active:scale-[.98]"
          >
            Salvar e avançar
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-11 px-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200"
            >
              Pular pedido
            </button>
            <button
              type="button"
              onClick={onOpenFull}
              className="flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-teal-300 hover:text-teal-200"
            >
              <FileEdit size={14} aria-hidden="true" />
              Cadastro completo
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
