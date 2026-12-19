import type { Delivery } from '@/types';

export type PreparationItem = { key: string; label: string };

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Itens reais do pedido: Site (snapshot comercial), itens manuais e bebidas. Nada é inventado. */
export function preparationItems(delivery: Pick<Delivery, 'site_order_commercial' | 'manual_order_items' | 'drinks'>): PreparationItem[] {
  const labels: string[] = [];
  const siteItems = delivery.site_order_commercial?.items;
  if (Array.isArray(siteItems) && siteItems.length) {
    for (const item of siteItems) {
      const name = clean(String(item?.name ?? ''));
      if (!name) continue;
      const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
      labels.push(`${qty}x ${name}`);
    }
  } else {
    for (const line of String(delivery.manual_order_items ?? '').split(/\n|;/)) {
      const text = clean(line);
      if (text) labels.push(text);
    }
  }
  const drinks = clean(String(delivery.drinks ?? ''));
  if (drinks && !labels.some(label => label.toLowerCase() === drinks.toLowerCase())) labels.push(drinks);
  const seen = new Map<string, number>();
  return labels.slice(0, 20).map(label => {
    const base = label.toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: n > 1 ? `${base}#${n}` : base, label };
  });
}

/** Mantém só marcações que ainda existem no pedido (itens editados não deixam marcas órfãs). */
export function preparationProgress(items: PreparationItem[], checked: readonly string[] | undefined) {
  const valid = new Set(items.map(item => item.key));
  const done = new Set((checked ?? []).filter(key => valid.has(key)));
  return { done: done.size, total: items.length, checked: done };
}

export function togglePreparationKey(checked: readonly string[] | undefined, key: string): string[] {
  const set = new Set(checked ?? []);
  if (set.has(key)) set.delete(key); else set.add(key);
  return [...set];
}
