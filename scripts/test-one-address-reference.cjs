const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const load = (file, mocks = {}) => {
  const m = { exports: {} };
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)((id) => mocks[id], m, m.exports);
  return m.exports;
};
const operational = load('lib/operational-address.ts');
const { splitAddressReference: split, joinObservation: join } = load('lib/operation/address-reference.ts', { '@/lib/operational-address': operational });

assert.deepEqual(split('Rua Zeca Mota, 123 - próximo à padaria - Alvorada'), { address: 'Rua Zeca Mota, 123 - Alvorada', reference: 'próximo à padaria' });
assert.deepEqual(split('Rua A, 10 (em frente à escola), Centro'), { address: 'Rua A, 10, Centro', reference: 'em frente à escola' });
assert.deepEqual(split('Rua A, 10, Ponto de referência: igreja azul'), { address: 'Rua A, 10', reference: 'igreja azul' });
// Preservados: o que distingue destino, o que é logradouro e o que ainda não tem número.
for (const keep of ['Rua A, 10, apto 2', 'Rua A, 10, fundos', 'Rua do Portão, 10 - Centro', 'Rua A, 10 - Perpétuo Socorro', 'Rua A - próximo ao mercado', 'Av. B, 50 - portão preto', 'Rua A, 10 - interfone 22', 'Rua A, 10 - ao lado do bloco B', ''])
  assert.equal(split(keep), null, keep);
assert.equal(join('', 'ao lado da igreja'), 'ao lado da igreja');
assert.equal(join('Ap. 2', 'ao lado da igreja'), 'Ap. 2 - ao lado da igreja');
assert.equal(join('Ao lado da igreja', 'ao lado da igreja'), 'Ao lado da igreja');
// O destino continua o mesmo depois de mover: mesma rua, número e bairro.
for (const raw of ['Rua Zeca Mota, 123 - próximo à padaria - Alvorada', 'Rua A, 10 (em frente à escola), Centro']) {
  const moved = split(raw), canonical = operational.canonicalizeOperationalAddress(moved.address);
  assert(operational.hasHouseNumber(canonical.address), raw);
  assert.equal(canonical.neighborhood, operational.canonicalizeOperationalAddress(raw.replace(/\s*\([^)]*\)/, '')).neighborhood, raw);
}
console.log('ONE address reference PASS');
