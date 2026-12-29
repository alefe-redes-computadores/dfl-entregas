/** L23 — contrato do que o BOT informa ao Entregas. Só o fato e o horário: o texto da
 * conversa não é pedido, aceito nem guardado. */
export type CustomerSignal = {
  event_id: string;
  type: 'customer.replied' | 'customer.opted_out' | 'customer.opted_in';
  phone_e164: string;
  occurred_at: string;
  order_id?: string;
};
export type CustomerPreference = {
  opted_out: boolean;
  opt_changed_at?: string;
  last_reply_at?: string;
  last_reply_order_id?: string;
};

const FIELDS = new Set(['event_id', 'type', 'phone_e164', 'occurred_at', 'order_id']);

export function parseCustomerSignal(value: unknown, now: number): CustomerSignal | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !FIELDS.has(key))) return null;
  if (typeof v.event_id !== 'string' || !/^[A-Za-z0-9_-]{8,160}$/.test(v.event_id)) return null;
  if (v.type !== 'customer.replied' && v.type !== 'customer.opted_out' && v.type !== 'customer.opted_in') return null;
  if (typeof v.phone_e164 !== 'string' || !/^\+55[1-9]\d{9,10}$/.test(v.phone_e164)) return null;
  const at = typeof v.occurred_at === 'string' ? Date.parse(v.occurred_at) : NaN;
  if (!Number.isFinite(at) || at > now + 5 * 60_000) return null;
  if (v.order_id !== undefined && (typeof v.order_id !== 'string' || !/^[A-Za-z0-9_-]{4,160}$/.test(v.order_id))) return null;
  return v as CustomerSignal;
}

/** Vale o fato mais recente: repetição ou chegada fora de ordem não desfaz a preferência.
 * Em empate, o silêncio prevalece. */
export function applyCustomerSignal(current: CustomerPreference | null, signal: CustomerSignal): CustomerPreference {
  const state: CustomerPreference = current ? { ...current } : { opted_out: false };
  const at = new Date(Date.parse(signal.occurred_at)).toISOString();
  if (signal.type === 'customer.replied') {
    if (!state.last_reply_at || at > state.last_reply_at) {
      state.last_reply_at = at;
      if (signal.order_id) state.last_reply_order_id = signal.order_id;
    }
    return state;
  }
  const out = signal.type === 'customer.opted_out';
  if (!state.opt_changed_at || at > state.opt_changed_at || (at === state.opt_changed_at && out)) {
    state.opted_out = out;
    state.opt_changed_at = at;
  }
  return state;
}
