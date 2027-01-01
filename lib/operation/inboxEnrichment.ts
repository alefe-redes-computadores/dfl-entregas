/** CI-R15-08: complemento e divergências dos rascunhos da Caixa de Entrada. */
import { strongDraftKey, type DeliveryInboxDraft } from '@/lib/delivery-inbox';
import { orderReviewFields } from '@/lib/ifood-parser-quality';
import type { ParsedIfoodOrder } from '@/lib/ifood-order-parser';
import { consolidateImport, incomingFromOrder, type ImportConflict, type ImportKey } from '@/lib/operation/contextualImport';

/** Grava no rascunho um campo lido (preenchimento de vazio ou divergência resolvida). */
function writeDraftField(parsed: ParsedIfoodOrder, key: ImportKey, incoming: ParsedIfoodOrder): ParsedIfoodOrder {
  if (key === 'value') return { ...parsed, value: incoming.value, customerCharge: incoming.customerCharge || incoming.value, financialReview: false };
  if (key === 'payment') return { ...parsed, paymentMethod: incoming.paymentMethod, isPaid: incoming.isPaid, paymentReview: false };
  if (key === 'customerName') return { ...parsed, customerName: incoming.customerName, identityReview: false };
  return { ...parsed, [key]: incoming[key] };
}

const withReview = (draft: DeliveryInboxDraft): DeliveryInboxDraft => {
  const missingFields = orderReviewFields(draft.parsed, draft.source);
  return { ...draft, missingFields, confidence: missingFields.length ? 0 : 100, updatedAt: new Date().toISOString(),
    status: draft.duplicateDeliveryId || missingFields.length || draft.importConflicts?.length ? 'review' : 'ready' };
};

/** CI-R15-08: texto complementar de um pedido que já está na Caixa completa o rascunho em vez de ser ignorado. */
export function enrichInboxDrafts(incoming: readonly DeliveryInboxDraft[], existing: readonly DeliveryInboxDraft[]) {
  const drafts = [...existing];
  const rest: DeliveryInboxDraft[] = [];
  let enriched = 0, diverged = 0;
  for (const next of incoming) {
    const key = strongDraftKey(next);
    const at = key ? drafts.findIndex(draft => (draft.status === 'review' || draft.status === 'ready') && strongDraftKey(draft) === key) : -1;
    if (at < 0) { rest.push(next); continue; }
    const draft = drafts[at];
    const plan = consolidateImport({ current: incomingFromOrder(draft.source, draft.parsed), incoming: incomingFromOrder(draft.source, next.parsed) });
    const writes = Object.keys(plan.write) as ImportKey[];
    const drinks = next.parsed.drinks.filter(item => !draft.parsed.drinks.includes(item));
    const observations = next.parsed.observations.filter(item => !draft.parsed.observations.includes(item));
    const known = new Set((draft.importConflicts || []).map(item => `${item.key}|${item.incoming}`));
    const conflicts = plan.conflicts.filter(item => !known.has(`${item.key}|${item.incoming}`));
    if (!writes.length && !drinks.length && !observations.length && !conflicts.length) { rest.push(next); continue; }
    let parsed = writes.reduce((order, field) => writeDraftField(order, field, next.parsed), draft.parsed);
    parsed = { ...parsed, drinks: [...parsed.drinks, ...drinks], observations: [...parsed.observations, ...observations] };
    const rawText = draft.rawText.includes(next.rawText) ? draft.rawText : `${draft.rawText}\n\n${next.rawText}`;
    drafts[at] = withReview({ ...draft, parsed, rawText, importConflicts: [...(draft.importConflicts || []), ...conflicts] });
    if (conflicts.length) diverged += 1; else enriched += 1;
  }
  return { drafts, rest, enriched, diverged };
}

export function resolveInboxConflict(draft: DeliveryInboxDraft, conflict: ImportConflict, use: boolean): DeliveryInboxDraft {
  let parsed = draft.parsed;
  if (use) {
    const read = conflict.key === 'payment'
      ? { paymentMethod: (['pix', 'cartao', 'dinheiro'] as const).find(item => conflict.incoming.startsWith(item)) || null, isPaid: conflict.incoming.includes('pago') }
      : conflict.key === 'value' ? { value: conflict.incoming, customerCharge: conflict.incoming } : { [conflict.key]: conflict.incoming };
    parsed = writeDraftField(parsed, conflict.key, { ...parsed, ...read });
  }
  return withReview({ ...draft, parsed, importConflicts: (draft.importConflicts || []).filter(item => item.key !== conflict.key || item.incoming !== conflict.incoming) });
}
