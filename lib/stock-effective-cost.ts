/** EI03/EI04 — custo efetivo e comparação. Precisão interna total; arredondamento só na exibição. */
export type EffectiveCostInput = { quantity: number; unitPrice: number; freight?: number; otherCosts?: number; discount?: number };
export const effectiveCost = (input: EffectiveCostInput) => {
  const { quantity, unitPrice } = input;
  if (!(quantity > 0) || !(unitPrice >= 0)) return null;
  const total = quantity * unitPrice + (input.freight ?? 0) + (input.otherCosts ?? 0) - (input.discount ?? 0);
  return { total, unit: total / quantity };
};
/** Diferença contra uma referência histórica (nunca oferta atual). `saving` só é potencial. */
export const compareToReference = (unit: number, referenceUnit: number, quantity: number) => {
  if (!(referenceUnit > 0) || !(quantity > 0) || !Number.isFinite(unit)) return null;
  const perUnit = unit - referenceUnit;
  return { absolute: perUnit * quantity, percent: (perUnit / referenceUnit) * 100, potentialSaving: Math.max(0, perUnit) * quantity };
};
/**
 * DS06 — rateio explícito de frete/outros custos entre itens, pelo valor de linha (quantidade × preço).
 * Exibição apenas: não altera totais registrados. Inteiro em centavos; resto distribuído pelas maiores frações
 * para que a soma dos rateios seja exatamente o custo a ratear. Itens sem valor de linha não recebem rateio.
 */
export const allocateByValueCents = (lines: { id: string; valueCents: number }[], costCents: number): Record<string, number> => {
  const out: Record<string, number> = {};
  const eligible = lines.filter((l) => l.valueCents > 0);
  const base = eligible.reduce((s, l) => s + l.valueCents, 0);
  for (const l of lines) out[l.id] = 0;
  if (!eligible.length || base <= 0 || !(costCents > 0)) return out;
  const exact = eligible.map((l) => ({ id: l.id, num: costCents * l.valueCents, floor: Math.floor((costCents * l.valueCents) / base) }));
  let remainder = costCents - exact.reduce((s, e) => s + e.floor, 0);
  for (const e of exact) out[e.id] = e.floor;
  [...exact].sort((a, b) => (b.num % base) - (a.num % base) || a.id.localeCompare(b.id)).slice(0, remainder).forEach((e) => { out[e.id] += 1; });
  return out;
};
