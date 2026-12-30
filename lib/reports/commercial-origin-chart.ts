import type { ReportBucket } from './types';

/** Every report origin contributes to participation, including unregistered ones. */
export function commercialOriginChartRows(buckets: readonly ReportBucket[]) {
  const keys: Record<string, string> = { iFood:'ifood', '99Food':'food99', Keeta:'keeta', Site:'site', Loja:'loja', WhatsApp:'whatsapp' };
  return buckets.map(bucket => ({ origin: keys[bucket.label] ?? 'unknown', count: bucket.count, total: bucket.revenue }));
}

export type CommercialOriginRow={origin:string;count:number;total:number};
/** Partition, never add parent and children to the same denominator. */
export function groupCommercialOriginRows(rows:readonly CommercialOriginRow[]){
 const direct=rows.filter(row=>row.origin==='loja'||row.origin==='whatsapp'||row.origin==='site');
 const others=rows.filter(row=>row.origin!=='loja'&&row.origin!=='whatsapp'&&row.origin!=='site');
 return {direct,others,directCount:direct.reduce((n,row)=>n+row.count,0),directTotal:direct.reduce((n,row)=>n+row.total,0),totalOrders:rows.reduce((n,row)=>n+Math.max(0,row.count||0),0)};
}

/** Largest remainder on the atomized channels. The parent is the sum of
 * its displayed children, never an independently rounded percentage. */
export function commercialOriginPercentages(rows: readonly CommercialOriginRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.origin, (counts.get(row.origin) ?? 0) + Math.max(0, row.count || 0));
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  if (!total) return new Map([...counts].map(([key]) => [key, 0]));
  const portions = [...counts].map(([key, count]) => ({
    key, floor: Math.floor(count * 100 / total), remainder: (count * 100) % total,
  }));
  let missing = 100 - portions.reduce((sum, row) => sum + row.floor, 0);
  portions.sort((a, b) => b.remainder - a.remainder || a.key.localeCompare(b.key));
  for (const portion of portions) if (missing > 0) { portion.floor++; missing--; }
  return new Map(portions.map(row => [row.key, row.floor]));
}
