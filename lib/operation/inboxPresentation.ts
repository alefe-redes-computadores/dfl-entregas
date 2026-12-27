import type { DeliveryInboxDraft } from '@/lib/delivery-inbox';

export type InboxView = 'todos' | 'revisar' | 'prontos';

/** UI-only: never changes stored drafts or import/deduplication semantics. */
export function classifyInboxDrafts<T extends Pick<DeliveryInboxDraft, 'status'>>(drafts: readonly T[]) {
  const active: T[] = [];
  const ready: T[] = [];
  const review: T[] = [];
  const launched: T[] = [];
  const discarded: T[] = [];
  for (const draft of drafts) {
    if (draft.status === 'discarded') { discarded.push(draft); continue; }
    if (draft.status === 'launched') { launched.push(draft); continue; }
    active.push(draft);
    if (draft.status === 'review') review.push(draft);
    if (draft.status === 'ready') ready.push(draft);
  }
  return { active, ready, review, launched, discarded };
}

export function inboxViewDrafts<T extends Pick<DeliveryInboxDraft, 'status'>>(
  classified: ReturnType<typeof classifyInboxDrafts<T>>,
  view: InboxView,
): readonly T[] {
  if (view === 'revisar') return classified.review;
  if (view === 'prontos') return classified.ready;
  return classified.active;
}

/** Header only: total of active action fronts and unread notices, not a count of unique orders.
 * The two sources remain independent; reading a notice never completes an action. */
export function headerInboxSignal(actionCount:number,unread:number,critical:boolean,attention:boolean){
  const total=actionCount+unread;
  const tone=actionCount>0?(critical?'critical':attention?'attention':'neutral'):'notice';
  return {total,label:total>99?'99+':String(total),tone};
}

export type InboxChannel = 'site' | 'manual';
/** E11: aba de abertura. Pedido do Site pendente já é prova; a ausência só vale depois de sincronizar.
 * `null` = ainda conferindo (carregamento não é "não há pedidos"). */
export function openingInboxChannel(state: { sitePending: number; syncSettled: boolean; waitedOut: boolean }): InboxChannel | null {
  if (state.sitePending > 0) return 'site';
  return state.syncSettled || state.waitedOut ? 'manual' : null;
}
