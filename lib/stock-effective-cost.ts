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
