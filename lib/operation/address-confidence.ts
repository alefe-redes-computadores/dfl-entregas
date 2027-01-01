// L22: confiança do destino com proveniência. Vale só o endereço exato do mesmo cliente
// (o complemento faz parte do texto: apartamentos diferentes não compartilham) e zera
// depois de uma tentativa frustrada no local.
import type { Delivery } from '@/types';

const normalize = (value?: string) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const DAY = 86_400_000;

export function addressConfidence(current: Pick<Delivery, 'id' | 'customer_id' | 'address_string'>, history: readonly Delivery[], nowMs = Date.now()) {
  const key = normalize(current.address_string);
  if (!key || !current.customer_id) return null;
  const same = history.filter(d => d.customer_id === current.customer_id && d.developer_test !== true && normalize(d.address_string) === key);
  const failedAt = Math.max(0, ...same.flatMap(d => (d.delivery_attempts || []).map(a => Date.parse(a.at) || 0)));
  const times = same.filter(d => d.completed === true && d.id !== current.id)
    .map(d => Date.parse(d.completed_at || d.created_at || '') || 0).filter(at => at > failedAt && at <= nowMs);
  if (times.length < 3) return null;
  return { count: times.length, days: Math.floor((nowMs - Math.max(...times)) / DAY) };
}

export function addressConfidenceText(value: { count: number; days: number }) {
  const when = value.days <= 0 ? 'hoje' : value.days === 1 ? 'ontem' : `há ${value.days} dias`;
  return `Endereço confirmado em ${value.count} ${value.count === 1 ? 'entrega' : 'entregas'} · última ${when}`;
}
