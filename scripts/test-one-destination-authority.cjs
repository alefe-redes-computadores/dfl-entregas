// Autoridade de destino e município configurável: comportamento real das funções, com dados fictícios.
const assert = require('assert'), fs = require('fs'), path = require('path'), Module = require('module'), ts = require('typescript');
const root = path.join(__dirname, '..'), cache = new Map();
function lib(file) {
  const full = path.join(root, file);
  if (cache.has(full)) return cache.get(full);
  const m = new Module(full); m.filename = full; m.paths = Module._nodeModulePaths(path.dirname(full)); cache.set(full, m.exports);
  m.require = id => id.startsWith('@/') || id.startsWith('./') ? lib(path.relative(root, id.startsWith('@/') ? path.join(root, id.slice(2)) : path.join(path.dirname(full), id)) + '.ts') : require(id);
  m._compile(ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, full);
  cache.set(full, m.exports); return m.exports;
}
const D = lib('lib/operation/destination-authority.ts'), R = lib('lib/operation-region.ts'), M = lib('lib/maps.ts');
const home = 'Rua das Flores, 10 - Centro', other = 'Avenida Brasil, 900 - Jardim Quebec';
const point = 'https://www.google.com/maps/search/?api=1&query=-18.58,-46.51', short = 'https://maps.app.goo.gl/abc123';
const customer = { address: home, maps_link: point };

// Mapa do cadastro vale só no mesmo endereço (inclusive escrito de outro jeito).
assert.equal(D.resolveDestination({ address_string: home, maps_link: '' }, customer).state, 'customer');
assert.equal(D.resolveDestination({ address_string: 'rua das flores 10, centro', maps_link: '' }, customer).savedLink, point);
const elsewhere = D.resolveDestination({ address_string: other, maps_link: '' }, customer);
assert.equal(elsewhere.state, 'search');
assert.equal(elsewhere.savedLink, '');
assert.match(elsewhere.url, /maps\/search\/.*query=Avenida\+Brasil/);
assert.doesNotMatch(elsewhere.stop, /-18\.58/);
// O mapa do próprio pedido prevalece.
const own = D.resolveDestination({ address_string: home, maps_link: short }, customer);
assert.deepEqual([own.state, own.url], ['order', short]);
assert.match(own.stop, /Rua das Flores/, 'link sem coordenadas não vira ponto inventado');
// Dois mapas diferentes para o mesmo endereço: nenhum é escolhido.
assert.equal(D.resolveDestination({ address_string: home }, { ...customer, addresses: [{ id: 'a', address: home, maps_link: short }] }).state, 'search');
assert.equal(D.resolveDestination({ address_string: '' }).state, 'missing');

// Município configurável, com Patos de Minas como padrão.
assert.match(M.cleanAddressForMaps(home), /Patos de Minas - MG$/);
R.setOperationRegion('Uberlândia', 'mg');
assert.match(M.cleanAddressForMaps(home), /Uberlândia - MG$/);
assert.equal(M.cleanAddressForMaps('Rua A, 1 - Centro, uberlandia'), 'Rua A, 1 - Centro, uberlandia');
assert.doesNotMatch(D.resolveDestination({ address_string: home }).url, /Patos/);
assert.equal('Rua A, 1, Uberlândia - MG'.replace(R.regionSuffixPattern(), ''), 'Rua A, 1');
R.setOperationRegion('', '');
assert.deepEqual(R.operationRegion(), R.DEFAULT_REGION);
console.log('OK autoridade de destino e município');
