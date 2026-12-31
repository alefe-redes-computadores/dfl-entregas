// HF03/HF06: leitura única da composição de um pedido do Site.
// Componentes vêm só da composição estruturada; adicionais vêm só do que foi
// selecionado no pedido. Descrição comercial é anúncio: nunca vira componente,
// adicional, cobrança, tarefa de preparo ou movimento de estoque.
import type { SiteOrderItemSnapshot, SiteUnitComposition } from '@/types';
import { groupSiteAddons } from './site-addon-groups';

export type CompositionPart = { name: string; quantity: number; drink: boolean; note?: string };
export type CompositionExtra = { name: string; quantity: number; unitPrice: number };
export type CompositionLine = {
  name: string;
  quantity: number;
  lineTotal: number;
  components: CompositionPart[];
  extras: CompositionExtra[];
  /** Só existe quando o Site gravou a distribuição e ela confere com os adicionais cobrados. */
  distribution?: SiteUnitComposition;
  observation?: string;
  incomplete: boolean;
  /** Texto do cardápio na hora da compra, só para consulta. */
  announced: string[];
};

const text = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const count = (value: unknown) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 1);
const plain = (value: unknown) => text(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const whole = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const list = (value: unknown) => Array.isArray(value) ? value : [];

/** Aceita o `composition` do evento do Site (ou o já gravado). Qualquer parte ilegível descarta tudo:
 * meia distribuição levaria a cozinha ao lanche errado. */
export function readUnitComposition(value: unknown): SiteUnitComposition | undefined {
  const raw = record(value);
  if (raw.version !== 1) return undefined;
  let broken = false;
  const portions = (values: unknown) => list(values).map(entry => {
    const row = record(entry), name = text(row.name), quantity = whole(row.quantity);
    if (!name || !quantity) broken = true;
    return { id: text(row.id), name, quantity };
  });
  const units = list(raw.units).map(entry => {
    const row = record(entry), unit = whole(row.unit);
    const removed = list(row.removed).map(item => text(typeof item === 'string' ? item : record(item).label));
    if (!unit || removed.some(label => !label)) broken = true;
    return { unit, name: text(row.name), added: portions(row.added), removed };
  });
  const unassigned = portions(raw.unassigned);
  if (broken || (!units.length && !unassigned.length) || new Set(units.map(u => u.unit)).size !== units.length) return undefined;
  return { version: 1, sandwichesPerCombo: Math.max(whole(raw.sandwichesPerCombo), ...units.map(u => u.unit), 1), units: units.sort((a, b) => a.unit - b.unit), unassigned };
}

/** A distribuição só vale se somar exatamente o que foi cobrado em cada unidade da linha. */
function matchingComposition(item: SiteOrderItemSnapshot, extras: CompositionExtra[]): SiteUnitComposition | undefined {
  const composition = readUnitComposition(item.composition);
  if (!composition) return undefined;
  const totals = new Map<string, number>();
  for (const part of [...composition.units.flatMap(u => u.added), ...composition.unassigned]) totals.set(plain(part.name), (totals.get(plain(part.name)) ?? 0) + part.quantity);
  const charged = new Map<string, number>();
  for (const extra of extras) charged.set(plain(extra.name), (charged.get(plain(extra.name)) ?? 0) + extra.quantity);
  return totals.size === charged.size && [...charged].every(([name, quantity]) => totals.get(name) === quantity) ? composition : undefined;
}

const portionLabel = (part: { name: string; quantity: number }) => (part.quantity > 1 ? `${part.quantity}x ` : '') + part.name;

/** Todos os lanches iguais: uma frase basta. */
export function evenDistribution(composition: SiteUnitComposition): { added: { name: string; quantity: number }[]; removed: string[] } | null {
  const { units, unassigned, sandwichesPerCombo } = composition;
  if (unassigned.length || units.length !== sandwichesPerCombo || !units.length) return null;
  const key = (u: SiteUnitComposition['units'][number]) => JSON.stringify([u.added.map(a => [plain(a.name), a.quantity]).sort(), u.removed.map(plain).sort()]);
  return units.every(u => key(u) === key(units[0])) ? units[0] : null;
}

const removedLabel = (label: string) => {
  const clean = text(label);
  return /^sem\b/i.test(clean) ? clean : `Sem ${clean}`;
};

/** Linhas curtas de quem recebe o quê, iguais na tela, no preparo e na revisão. */
export function distributionLabels(composition: SiteUnitComposition): string[] {
  const even = evenDistribution(composition);
  if (even) return [
    ...even.added.map(part => `Em cada lanche: + ${portionLabel(part)}`),
    ...even.removed.map(label => `Em cada lanche: ${removedLabel(label)}`),
  ];
  return [
    ...composition.units.map(u => `Lanche ${u.unit}${u.name ? ' · ' + u.name : ''}: ${[...u.added.map(part => '+ ' + portionLabel(part)), ...u.removed.map(removedLabel)].join(' · ')}`),
    ...composition.unassigned.map(part => `Lanche não informado: + ${portionLabel(part)}`),
  ];
}

export function compositionLine(item: SiteOrderItemSnapshot): CompositionLine {
  const announced: string[] = [];
  for (const raw of [item.detailsTitle, ...(item.detailsItems ?? []), item.includedExtras]) {
    const label = text(raw);
    if (label && !announced.some(other => plain(other) === plain(label))) announced.push(label);
  }
  const extras = groupSiteAddons(item.selected_addons ?? item.selectedAddons ?? [])
    .filter(addon => text(addon.name))
    .map(addon => ({ name: text(addon.name), quantity: addon.quantity, unitPrice: Number(addon.price) || 0 }));
  const distribution = matchingComposition(item, extras);
  return {
    ...(distribution ? { distribution } : {}),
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
