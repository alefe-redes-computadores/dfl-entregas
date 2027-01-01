/** Deterministic whole percentages over one exhaustive population.
 * All callers must supply the complete denominator, not just visible rows. */
export function allocateWholePercentages(rows: readonly { key: string; value: number }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = Number.isFinite(row.value) && row.value > 0 ? row.value : 0;
    counts.set(row.key, (counts.get(row.key) ?? 0) + value);
  }
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  if (!total || !Number.isFinite(total)) return new Map([...counts].map(([key]) => [key, 0]));
  const portions = [...counts].map(([key, value]) => {
    const exact = value / total * 100;
    const floor = Math.floor(exact);
    return { key, floor, remainder: exact - floor };
  });
  let missing = 100 - portions.reduce((sum, row) => sum + row.floor, 0);
  portions.sort((a, b) => b.remainder - a.remainder || a.key.localeCompare(b.key));
  for (const portion of portions) if (missing > 0 && portion.remainder > 0) { portion.floor++; missing--; }
  return new Map(portions.map(row => [row.key, row.floor]));
}
