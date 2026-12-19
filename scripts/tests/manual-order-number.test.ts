import assert from 'node:assert/strict';
import { needsManualOrderNumber, nextManualOrderNumber, withManualOrderNumber } from '../../lib/manual-order-number';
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
console.log('manual-order-number: OK');
