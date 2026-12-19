import assert from 'node:assert/strict';
import { messageState, userMessageLabel, userMessageSummary, type HistoryMessage } from '../../lib/operation/message-history';
const row = (state: string, extra: Record<string, unknown> = {}) => ({ eventType: 'order.created', state, fingerprint: 'f', createdAt: null, sentAt: null, providerAccepted: false, failureCode: null, ...extra }) as never;
// mapeamento contrato v1 -> estado interno -> rótulo
assert.equal(userMessageLabel({ state: messageState(row('pending')), failureCode: null }), 'Aguardando');
assert.equal(userMessageLabel({ state: messageState(row('sent', { providerAccepted: true })), failureCode: null }), 'Enviada');
// aceite do provedor jamais vira Entregue
assert.notEqual(userMessageLabel({ state: messageState(row('sent', { providerAccepted: true })), failureCode: null }), 'Entregue');
// processing/unknown/failed/dead_letter permanecem sem confirmação (sem falso verde nem falsa falha)
for (const s of ['processing', 'unknown', 'failed', 'dead_letter']) assert.equal(userMessageLabel({ state: messageState(row(s)), failureCode: null }), 'Sem confirmação', s);
// suprimida: Superada só com código de substituição
assert.equal(userMessageLabel({ state: 'suppressed', failureCode: 'SUPERSEDED_BY_NEWER_EVENT' }), 'Superada');
assert.equal(userMessageLabel({ state: 'suppressed', failureCode: null }), 'Suprimida');
// recibos de entrega, quando a fonte os trouxer
assert.equal(userMessageLabel({ state: 'delivered', failureCode: null }), 'Entregue');
assert.equal(userMessageLabel({ state: 'read', failureCode: null }), 'Entregue');
assert.equal(userMessageLabel({ state: 'failed', failureCode: 'X_FAIL' }), 'Falha');
const rows = [{ state: 'queued' }, { state: 'accepted' }, { state: 'accepted' }, { state: 'suppressed', failureCode: 'SUPERSEDED_X' }].map(r => ({ failureCode: null, ...r })) as unknown as HistoryMessage[];
const sum = userMessageSummary(rows);
assert.deepEqual([sum.Aguardando, sum.Enviada, sum.Entregue, sum.Superada], [1, 2, 0, 1]);
console.log('message-user-states: OK');
