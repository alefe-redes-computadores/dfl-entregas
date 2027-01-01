/** Texto do envio manual ao Site: diz quais pedidos o Site confirmou. Sem envio não há "atualizado". */
export type RelayOrder = { id: string; confirmed: boolean };

const names = (ids: string[], label: (id: string) => string) => {
  const list = ids.map(label);
  return list.length <= 3 ? list.join(', ') : `${list.slice(0, 3).join(', ')} e mais ${list.length - 3}`;
};

export function relayNote(body: { ok?: boolean; orders?: RelayOrder[] } | null, httpOk: boolean, label: (id: string) => string): string {
  if (!httpOk || !body) return 'O Site de homologação não respondeu. Tente de novo.';
  const orders = body.orders || [];
  const confirmed = orders.filter(o => o.confirmed).map(o => o.id);
  const missing = orders.filter(o => !o.confirmed).map(o => o.id);
  if (missing.length) return `O Site não confirmou: ${names(missing, label)}.` + (confirmed.length ? ` Confirmado: ${names(confirmed, label)}.` : '') + ' Tente de novo.';
  if (confirmed.length) return `Site confirmou: ${names(confirmed, label)}.`;
  return body.ok ? 'Nada novo para enviar ao Site agora.' : 'O Site de homologação não confirmou. Tente de novo.';
}
