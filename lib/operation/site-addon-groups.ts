import type { SiteOrderAddonSnapshot } from '@/types';

// CX02/CX17: selectedAddons já contém uma entrada por unidade do produto.
// Não somar addonSelections ou alterar o total comercial do Site.
export function groupSiteAddons(units: readonly SiteOrderAddonSnapshot[]) {
  const groups: (SiteOrderAddonSnapshot & { quantity: number })[] = [];
  const byIdentity = new Map<string, number>();
  for (const unit of units) {
    const key = unit.id?.trim() && !/^legacy-\d+$/.test(unit.id)
      ? JSON.stringify([unit.id, unit.name, unit.price]) : undefined;
    const index = key === undefined ? undefined : byIdentity.get(key);
    if (index !== undefined) {
      groups[index].quantity++;
    } else {
      if (key !== undefined) byIdentity.set(key, groups.length);
      groups.push({ ...unit, quantity: 1 });
    }
  }
  return groups;
}
