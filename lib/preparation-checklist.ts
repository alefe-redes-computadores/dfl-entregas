import type { Delivery } from '@/types';

export type PreparationItem = { key: string; label: string; details?: string[] };

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const text = (value: unknown) => clean(String(value ?? ''));
const quantity = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 1;

/** Site snapshot is authoritative. The derived drinks summary must not duplicate its lines. */
export function preparationItems(delivery: Pick<Delivery, 'site_order_commercial' | 'manual_order_items' | 'drinks' | 'drinks_manual_override'>): PreparationItem[] {
  const rows: {label:string; details:string[]; identity?:string}[] = [];
  const snapshot = delivery.site_order_commercial;
  const siteItems = snapshot?.items;
  if (Array.isArray(siteItems) && siteItems.length) {
    for (const item of siteItems) {
      const name = text(item?.name);
      if (!name) continue;
      const details = (item.components ?? []).flatMap(component => {
        const name = text(component.name);
        if (!name) return [];
        const note = text(component.note);
        return [`${quantity(component.quantity)}x ${name}${note ? ' · '+note : ''}`];
      });
      for (const addon of item.selected_addons ?? item.selectedAddons ?? []) {
        const name = text(addon.name);
        if (name) details.push('Adicional: '+name);
      }
      if(Number(item.compositionMissingCount)>0)details.push('Composição incompleta no registro — conferir cadastro');
      const observation = text(item.observation);
      if (observation) details.push('Observação: '+observation);
      rows.push({label:`${quantity(item.quantity)}x ${name}`,details});
    }
    const note = text(snapshot?.order_note);
    if(note) rows.push({label:'Observação do pedido',details:[note],identity:'order-note'});
    const override = text(delivery.drinks);
    if(delivery.drinks_manual_override === true && override) rows.push({label:'Bebidas ajustadas na operação',details:[override],identity:'manual-drinks'});
  } else {
    for (const line of String(delivery.manual_order_items ?? '').split(/\n|;/)) {
      const label = clean(line);
      if (label) rows.push({label,details:[]});
    }
    const drinks = text(delivery.drinks);
    if (drinks && !rows.some(row => row.label.toLowerCase() === drinks.toLowerCase())) rows.push({label:drinks,details:[]});
  }
  const seen = new Map<string, number>();
  return rows.map(({label,details,identity}) => {
    // Same physical content -> same mark. A changed component/add-on/note
    // invalidates only that line, even when name and quantity stayed identical.
    // Price/payment edits and ordering of the detail list are irrelevant.
    const base = details.length || identity
      ? 'prep-v2:'+JSON.stringify([identity ?? label.toLowerCase(),details.map(x=>x.toLowerCase()).sort()])
      : label.toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: n > 1 ? `${base}#${n}` : base, label, ...(details.length ? {details} : {}) };
  });
}

/** Mantém só marcações que ainda existem no pedido (itens editados não deixam marcas órfãs). */
export function preparationProgress(items: PreparationItem[], checked: readonly string[] | undefined) {
  const valid = new Set(items.map(item => item.key));
  const done = new Set((checked ?? []).filter(key => valid.has(key)));
  return { done: done.size, total: items.length, checked: done, stale: new Set((checked ?? []).filter(key => !valid.has(key))).size };
}

export function togglePreparationKey(checked: readonly string[] | undefined, key: string): string[] {
  const set = new Set(checked ?? []);
  if (set.has(key)) set.delete(key); else set.add(key);
  return [...set];
}

/** Called only when a commercial event wins the persisted monotonic revision.
 * Retain the intersection of previous/current marks, never resurrect removed lines. */
export function preparationReviewForChange(delivery:Delivery, next:NonNullable<Delivery['site_order_commercial']>, eventId:string, occurredAt:string) {
  const oldKeys = new Set(preparationItems(delivery).map(item=>item.key));
  const newKeys = new Set(preparationItems({...delivery,site_order_commercial:next}).map(item=>item.key));
  const added=[...newKeys].filter(key=>!oldKeys.has(key)).length;
  const removed=[...oldKeys].filter(key=>!newKeys.has(key)).length;
  if(!added&&!removed)return null;
  const status=String(delivery.site_order_status??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const started=Boolean(delivery.preparation_started_at||delivery.preparation_ready_at||delivery.pickup_ready_at||delivery.preparation_checklist?.length||/producao|pronto|saiu/.test(status));
  if(!started)return null;
  return {
    preparation_checklist:(delivery.preparation_checklist??[]).filter(key=>oldKeys.has(key)&&newKeys.has(key)),
    preparation_review:{event_id:eventId,occurred_at:occurredAt,added,removed},
  };
}

/** Never acknowledge a different revision or overwrite the first acknowledgement. */
export function acknowledgePreparationReview(review:Delivery['preparation_review'],eventId:string,at:string) {
  if(!review||review.event_id!==eventId)throw Error('O pedido recebeu outra revisão. Confira o conteúdo atual.');
  return review.acknowledged_at?review:{...review,acknowledged_at:at};
}
