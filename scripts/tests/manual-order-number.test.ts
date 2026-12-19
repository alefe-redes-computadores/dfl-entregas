import assert from 'node:assert/strict';
import { findDuplicateOrderNumbers, needsManualOrderNumber, nextManualOrderNumber, withManualOrderNumber } from '../../lib/manual-order-number';
import { cachedDeviceSlot, manualNumberTag, slotTag } from '../../lib/device-slot';
const at = new Date(2026, 11, 19, 20, 0);
const base = { id: 'd1', origin: 'loja' } as never;
assert.equal(needsManualOrderNumber(base), true);
assert.equal(needsManualOrderNumber({ origin: 'loja', order_id: '1042' } as never), false, 'número legítimo preservado');
assert.equal(needsManualOrderNumber({ origin: 'ifood' } as never), false, 'plataforma não recebe número local');
assert.equal(needsManualOrderNumber({ origin: 'loja', source_system: 'dfl_site' } as never), false, 'Site preservado');
assert.equal(needsManualOrderNumber({ origin: 'loja', external_order_id: 'abc' } as never), false);
assert.equal(nextManualOrderNumber([], at), '261219-001');
assert.equal(nextManualOrderNumber(['261219-001', '261219-007', '261218-050', '1042'], at), '261219-008', 'sequência do dia; outros formatos ignorados');
const first = withManualOrderNumber({ id: 'a', origin: 'loja' } as never, [], at);
assert.equal((first as { order_id?: string }).order_id, '261219-001');
const second = withManualOrderNumber({ id: 'b', origin: 'loja' } as never, [first as never], at);
assert.equal((second as { order_id?: string }).order_id, '261219-002', 'unicidade');
// idempotência: mesmo documento reprocessado mantém o número já gravado
const again = withManualOrderNumber({ id: 'a', origin: 'loja' } as never, [first as never, second as never], at);
assert.equal((again as { order_id?: string }).order_id, '261219-001', 'idempotente por id');
// estabilidade: pedido que já tem número nunca muda (edição/sync)
const edited = withManualOrderNumber({ id: 'a', origin: 'loja', order_id: '261219-001' } as never, [], at);
assert.equal((edited as { order_id?: string }).order_id, '261219-001');
// lote: reservas evitam duplicidade dentro do próprio lote
const batch = withManualOrderNumber({ id: 'c', origin: 'loja' } as never, [], at, ['261219-001']);
assert.equal((batch as { order_id?: string }).order_id, '261219-002');

// ── Unicidade distribuída: espaços disjuntos por aparelho ──
assert.deepEqual([1, 2, 3, 26, 27, 28, 53].map(slotTag), ['', 'A', 'B', 'Y', 'Z', 'AA', 'AZ']);
assert.equal(nextManualOrderNumber(['261219-001', '261219-A004'], at, 'A'), '261219-A005', 'sequência por espaço');
assert.equal(nextManualOrderNumber(['261219-001', '261219-A004'], at, ''), '261219-002', 'espaço 1 ignora o de outros aparelhos');
assert.equal(nextManualOrderNumber(['261219-001'], at, 'B'), '261219-B001');
// Dois aparelhos OFFLINE no mesmo dia, cada um só conhece os próprios pedidos
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const dev1 = mem(); const dev2 = mem();
dev1.setItem('dfl:device-id:v1', 'dev-1'); dev1.setItem('dfl:device-slot:v1', JSON.stringify({ id: 'dev-1', slot: 1 }));
dev2.setItem('dfl:device-id:v1', 'dev-2'); dev2.setItem('dfl:device-slot:v1', JSON.stringify({ id: 'dev-2', slot: 2 }));
assert.equal(cachedDeviceSlot(dev1), 1); assert.equal(cachedDeviceSlot(dev2), 2);
const makeOffline = (storage: ReturnType<typeof mem>, prefix: string) => {
  const local: never[] = [];
  for (let i = 0; i < 5; i += 1) {
    const d = withManualOrderNumber({ id: `${prefix}${i}`, origin: 'loja' } as never, local, at, [], manualNumberTag(storage));
    local.push(d as never);
  }
  return local as { id: string; order_id: string }[];
};
const a = makeOffline(dev1, 'a'), b = makeOffline(dev2, 'b');
assert.deepEqual(a.map(x => x.order_id), ['261219-001', '261219-002', '261219-003', '261219-004', '261219-005']);
assert.deepEqual(b.map(x => x.order_id), ['261219-A001', '261219-A002', '261219-A003', '261219-A004', '261219-A005']);
assert.equal(findDuplicateOrderNumbers([...a, ...b]).size, 0, 'após reconciliação nenhum número repetido');
// Reconciliação: cada aparelho recebe os pedidos do outro e continua sem colisão nem renumeração
const merged = [...a, ...b];
const next1 = withManualOrderNumber({ id: 'a-late', origin: 'loja' } as never, merged as never, at, [], manualNumberTag(dev1));
const next2 = withManualOrderNumber({ id: 'b-late', origin: 'loja' } as never, merged as never, at, [], manualNumberTag(dev2));
assert.equal((next1 as { order_id: string }).order_id, '261219-006');
assert.equal((next2 as { order_id: string }).order_id, '261219-A006');
assert.deepEqual(merged.map(x => x.order_id).slice(0, 5), a.map(x => x.order_id), 'números já emitidos nunca mudam');
// Sem espaço alocado: espaço provisório aleatório, estável no aparelho e disjunto dos espaços alocados
const fresh = mem(); const t1 = manualNumberTag(fresh); const t2 = manualNumberTag(fresh);
assert.match(t1, /^0[0-9A-Z]{4}-$/); assert.equal(t1, t2, 'provisório persistente');
const prov = withManualOrderNumber({ id: 'p', origin: 'loja' } as never, [], at, [], t1) as { order_id: string };
assert.match(prov.order_id, /^261219-0[0-9A-Z]{4}-001$/);
assert.equal(nextManualOrderNumber([prov.order_id], at, t1), prov.order_id.replace('-001', '-002'));
// duplicatas legadas são apenas diagnosticadas
assert.equal(findDuplicateOrderNumbers([{ id: 'x', order_id: '261219-001' }, { id: 'y', order_id: '261219-001' }, { id: 'z', order_id: '1042' }]).size, 1);
console.log('manual-order-number: OK');
