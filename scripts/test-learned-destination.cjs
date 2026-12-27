const assert = require('assert'); const path = require('path'); const fs = require('fs'); const ts = require('typescript');
const out = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'lib/operation/learned-destination.ts'), 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText;
// Regra real de origem do link (ponto salvo × pesquisa pelo texto), carregada sem simulação.
const origin = (() => { const source = fs.readFileSync(path.join(__dirname, '..', 'lib/operation/resolved-location.ts'), 'utf8'); const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(source, { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, () => ({})); return m.exports.locationOrigin; })();
const mod = { exports: {} }; new Function('module', 'exports', 'require', out)(mod, mod.exports, () => ({ locationOrigin: origin }));
const { learnedDestination: find, learnedDestinationPatch: patch } = mod.exports;
const customer = { id: 'c1', addresses: [{ id: 'a1', address: 'Rua A, 1', primary: true }, { id: 'a2', address: 'Rua B, 2' }] };
const order = { completed: true, customer_id: 'c1', address_string: 'rua a, 1', maps_link: 'https://maps.google.com/novo', observation: 'Casa 2 · Referência do cliente: portão azul', destination_history: [{}] };
const learned = find(customer, order);
assert.deepStrictEqual(learned, { addressId: 'a1', mapsLink: order.maps_link, reference: 'portão azul' });
const next = patch(customer, learned);
assert.strictEqual(next.maps_link, order.maps_link); assert.strictEqual(next.addresses[0].reference, 'portão azul'); assert.strictEqual(next.addresses[1], customer.addresses[1]);
assert.strictEqual(find({ ...customer, ...next }, order), null, 'já salvo não pergunta de novo');
assert.strictEqual(find(customer, { ...order, completed: false }), null, 'só depois de concluído');
assert.strictEqual(find(customer, { ...order, destination_history: [] }), null, 'sem melhoria aprendida');
assert.strictEqual(find(customer, { ...order, address_string: 'Rua C, 3' }), null, 'destino não cadastrado');
assert.strictEqual(find({ ...customer, id: 'c2' }, order), null);
console.log('OI04 destino aprendido: OK');

// AD08: link de pesquisa pelo texto não é localização e nunca é aprendido no cadastro.
assert.strictEqual(find(customer, { ...order, observation: '', maps_link: 'https://www.google.com/maps/search/?api=1&query=Rua+A%2C+1' }), null);
