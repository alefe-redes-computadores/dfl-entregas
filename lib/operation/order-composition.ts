// HF03/HF06: leitura única da composição de um pedido do Site.
// Componentes vêm só da composição estruturada; adicionais vêm só do que foi
// selecionado no pedido. Descrição comercial é anúncio: nunca vira componente,
// adicional, cobrança, tarefa de preparo ou movimento de estoque.
import type { SiteOrderItemSnapshot } from '@/types';
import { groupSiteAddons } from './site-addon-groups';

export type CompositionPart = { name: string; quantity: number; drink: boolean; note?: string };
export type CompositionExtra = { name: string; quantity: number; unitPrice: number };
export type CompositionLine = {
  name: string;
  quantity: number;
  lineTotal: number;
  components: CompositionPart[];
  extras: CompositionExtra[];
  /** Só quando o Site persistiu a distribuição e as quantidades conferem. */
  distribution?: string;
  observation?: string;
  incomplete: boolean;
  /** Texto do cardápio na hora da compra, só para consulta. */
  announced: string[];
};

const text = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const count = (value: unknown) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 1);
const plain = (value: unknown) => text(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function compositionLine(item: SiteOrderItemSnapshot): CompositionLine {
  const announced: string[] = [];
  for (const raw of [item.detailsTitle, ...(item.detailsItems ?? []), item.includedExtras]) {
    const label = text(raw);
    if (label && !announced.some(other => plain(other) === plain(label))) announced.push(label);
  }
  const extras = groupSiteAddons(item.selected_addons ?? item.selectedAddons ?? [])
    .filter(addon => text(addon.name))
    .map(addon => ({ name: text(addon.name), quantity: addon.quantity, unitPrice: Number(addon.price) || 0 }));
  const spread = item.addonDistribution;
  const evenly = spread?.mode === 'one_per_unit' && extras.length > 0 && extras.every(extra => extra.quantity === spread.units);
  return {
    ...(evenly ? { distribution: '1 em cada lanche' } : {}),
    name: text(item.name),
    quantity: count(item.quantity),
    lineTotal: Number(item.line_total ?? item.lineTotal) || 0,
    components: (item.components ?? []).flatMap(component => {
      const name = text(component.name);
      if (!name) return [];
      const note = text(component.note);
      return [{ name, quantity: count(component.quantity), drink: plain(component.category) === 'bebidas', ...(note ? { note } : {}) }];
    }),
    extras,
    ...(text(item.observation) ? { observation: text(item.observation) } : {}),
    incomplete: Number(item.compositionMissingCount) > 0,
    announced,
  };
}

// Observação técnica do produtor do evento; não é instrução de preparo.
const GENERATED_NOTE = /^composição legada reconhecida/i;

/** "4× Armaria" / "1× Kuat Guaraná 2L · incluída". */
export function componentLabel(part: CompositionPart) {
  const note = part.note && !GENERATED_NOTE.test(part.note) ? ' · ' + part.note : '';
  return `${part.quantity}x ${part.name}${part.drink ? ' · incluída' : ''}${note}`;
}

export function extraLabel(extra: CompositionExtra) {
  return extra.quantity > 1 ? `${extra.quantity}x ${extra.name}` : extra.name;
}
