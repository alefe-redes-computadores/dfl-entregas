/** EI03/EI04 — custo efetivo e comparação. Precisão interna total; arredondamento só na exibição. */
export type EffectiveCostInput = { quantity: number; unitPrice: number; freight?: number; otherCosts?: number; discount?: number };
const nonnegativeFinite = (n: number) => Number.isFinite(n) && n >= 0;
const positiveFinite = (n: number) => Number.isFinite(n) && n > 0;
export const effectiveCost = (input: EffectiveCostInput) => {
  const { quantity, unitPrice } = input;
  const freight = input.freight ?? 0;
  const otherCosts = input.otherCosts ?? 0;
  const discount = input.discount ?? 0;
  if (!positiveFinite(quantity) || ![unitPrice, freight, otherCosts, discount].every(nonnegativeFinite)) return null;
  const total = quantity * unitPrice + freight + otherCosts - discount;
  const unit = total / quantity;
  // A purchase cannot be a negative or non-finite cost. Do not emit a
  // misleading historical reference when the current input is invalid.
  if (!nonnegativeFinite(total) || !nonnegativeFinite(unit)) return null;
  return { total, unit };
};
/** Diferença contra uma referência histórica (nunca oferta atual). `saving` só é potencial. */
export const compareToReference = (unit: number, referenceUnit: number, quantity: number) => {
  if (!positiveFinite(referenceUnit) || !positiveFinite(quantity) || !nonnegativeFinite(unit)) return null;
  const perUnit = unit - referenceUnit;
  const absolute = perUnit * quantity;
  const percent = (perUnit / referenceUnit) * 100;
  const potentialSaving = Math.max(0, perUnit) * quantity;
  if (![absolute, percent, potentialSaving].every(Number.isFinite)) return null;
  return { absolute, percent, potentialSaving };
};
