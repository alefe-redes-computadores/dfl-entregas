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
assert.deepEqual(split('Av. B, 50 - portão preto'), { address: 'Av. B, 50', reference: 'portão preto' });
// Preservados: o que distingue destino, o que é logradouro e o que ainda não tem número.
for (const keep of ['Rua A, 10, apto 2', 'Rua A, 10, fundos', 'Rua do Portão, 10 - Centro', 'Rua A, 10 - Perpétuo Socorro', 'Rua A - próximo ao mercado', ''])
  assert.equal(split(keep), null, keep);
assert.equal(join('', 'portão preto'), 'portão preto');
assert.equal(join('Ap. 2', 'portão preto'), 'Ap. 2 - portão preto');
assert.equal(join('Portão preto', 'portão preto'), 'Portão preto');
console.log('ONE address reference PASS');
