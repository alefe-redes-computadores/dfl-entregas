import type { ReportBucket } from './types';

/** Every report origin contributes to participation, including unregistered ones. */
export function commercialOriginChartRows(buckets: readonly ReportBucket[]) {
  const keys: Record<string, string> = { iFood:'ifood', '99Food':'food99', Keeta:'keeta', Site:'site', Loja:'loja', WhatsApp:'whatsapp' };
  return buckets.map(bucket => ({ origin: keys[bucket.label] ?? 'unknown', count: bucket.count, total: bucket.revenue }));
}
