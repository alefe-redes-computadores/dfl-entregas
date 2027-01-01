const assert = require('assert'); const path = require('path'); const fs = require('fs'); const ts = require('typescript');
const root = path.join(__dirname, '..');
// Regra real de origem do link (ponto salvo × pesquisa pelo texto), carregada sem simulação.
const origin = (() => { const source = fs.readFileSync(path.join(__dirname, '..', 'lib/operation/resolved-location.ts'), 'utf8'); const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(source, { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, () => ({})); return m.exports.locationOrigin; })();
function load(file) {
  const out = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out)(mod, mod.exports, () => ({ locationOrigin: origin, isCancelledSiteDelivery: item => item.cancelled === true, isAwaitingRedelivery: item => item.returned === true }));
  return mod.exports;
}
const m = load('lib/operation/route-updates.ts');
const route = { id: 'r1', name: 'Rota 3', motoboy_id: 'm1', motoboy_name: 'Bruno Silva' };
const item = (id, extra) => ({ id, route_id: 'r1', address_string: 'Rua A, 1', ...extra });
const describe = d => ({ name: d.id, collection: d.paid ? 'Pago ✅' : 'Cobrar R$ 10,00' });
const snap = m.routeShareSnapshot(route, [item('joao'), item('maria'), item('ana'), item('feita', { completed: true })], describe, 'x');
assert.deepStrictEqual(snap.stops.map(s => s.id), ['joao', 'maria', 'ana']);
assert.deepStrictEqual(m.routeUpdates(snap, route, [item('joao'), item('maria'), item('ana', { completed: true })], describe), [], 'concluir não é alteração');
const updates = m.routeUpdates(snap, route, [item('joao', { maps_link: 'https://maps.google.com/novo', observation: 'portão azul' }), item('maria', { delivery_attempts: [{}], paid: true }), item('pedro'), item('ana', { route_id: 'r2' })], describe);
assert.deepStrictEqual(updates.map(u => [u.stop.id, u.kind]), [['joao', 'destination'], ['maria', 'retry'], ['maria', 'collection'], ['pedro', 'added'], ['ana', 'removed']]);
const message = m.routeUpdatesMessage(route, updates);
assert.match(message, /Bruno, sua rota mudou/); assert.match(message, /joao – Novo destino\*\nportão azul\nRua A, 1\nhttps/);
assert.match(message, /ana – Retirada da sua rota\*\nNão é necessário/); assert.match(message, /As demais entregas permanecem iguais/);
assert.deepStrictEqual(m.routeUpdates(snap, { ...route, motoboy_id: 'm2' }, [item('pedro')], describe), [], 'outro motoboy recebe a rota completa');
assert.deepStrictEqual(m.routeUpdates(snap, route, [item('joao'), item('maria', { returned: true }), item('ana')], describe), [], 'retorno à loja não vira retirada');
assert.deepStrictEqual(m.routeUpdates(null, route, [item('pedro')], describe), []);
console.log('OI09-OI11 atualizações de rota: OK');
