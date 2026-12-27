'use strict';
/** Territorial Intelligence Gold: uma identidade por bairro, sem inventar e sem fundir o ambíguo. */
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const mod = { exports: {} };
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/operation/neighborhood-intelligence.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(id => require('./helpers/region.cjs')[id], mod, mod.exports);
const { resolveNeighborhood: resolve, neighborhoodKey: key, neighborhoodForReport: report, preferredNeighborhoodLabels, auditNeighborhoods } = mod.exports;

const same = list => assert.equal(new Set(list.map(value => key(value))).size, 1, list.join(' | '));
const distinct = list => assert.equal(new Set(list.map(value => key(value))).size, list.length, list.join(' | '));

same(['Quebec', 'Jardim Quebec', 'Jd. Quebec', 'jd quebec', 'JARDIM  QUEBEC', 'Bairro Jardim Quebec', 'Jardim Quebecc']);
same(['Jd. América', 'Jardim America', 'jardim américa']);
same(['Vl. Rosa', 'Vila Rosa']); same(['Pq. das Flores', 'Parque das Flores']); same(['Res. Gramado', 'Residencial Gramado']); same(['Cj. Alvorada', 'Conjunto Alvorada']);
same(['N. Sra. de Fátima', 'Nossa Senhora de Fatima']); same(['Ipanema', 'Ipanemma']);
// Mesmo nome com prefixo diferente, etapa numerada ou outro município continuam separados.
distinct(['Jardim América', 'Vila América', 'Parque América', 'Residencial América', 'América']);
distinct(['Ipanema', 'Ipanema 2', 'Ipanema 3']);
assert.notEqual(key('Jardim Quebec'), key('Jardim Quebec', 'Uberlândia'));
assert.equal(resolve('Quebec', 'Uberlândia').canonical, null, 'apelido local não vale em outro município');
// Incompleto nunca vira bairro; ambíguo pede revisão sem trocar o texto.
for (const value of ['Jardim', 'jd.', 'Vila', 'Parque', 'Residencial', 'Bairro', 'Conjunto']) {
  assert.equal(resolve(value).incomplete, true, value); assert.equal(report(value), null, value); assert.equal(key(value), '', value);
}
assert.equal(resolve('Fátima').canonical, null);
assert.equal(resolve('Jardim Quebex').canonical, null, 'erro não comprovado só é sugerido');
assert.deepEqual(resolve('Jardim Quebex').candidates, ['Jardim Quebec']);
// Nomes completos preservados e um rótulo por identidade, com acento.
assert.equal(report('residencial monjolo do sul'), 'Residencial Monjolo do Sul');
const label = preferredNeighborhoodLabels(['Jardim America', 'Jd. América', 'Jardim', null]);
assert.equal(label('jardim america'), 'Jardim América'); assert.equal(label('Jardim'), null);
const customers = [{ id: '1', neighborhood: 'Jardim' }, { id: '2', neighborhood: 'Quebec' }];
const before = JSON.stringify(customers), audit = auditNeighborhoods(customers);
assert.ok(audit.some(group => group.label === 'Bairro incompleto' && group.suggestedCanonical === null));
assert.equal(JSON.stringify(customers), before, 'registro original preservado');
console.log('ONE territory PASS');

// RI14: cobertura da saúde fecha com o total; nada some em silêncio.
{
  const health = { exports: {} };
  new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/operation/live-health.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(health, health.exports);
  const states = ['operational', 'disabled', 'observed', 'checking', 'recovering', 'attention', 'unavailable', 'unknown', 'stale'];
  const c = health.exports.healthCoverage(states.map(state => ({ state })));
  assert.deepEqual(c, { total: 9, verified: 2, partial: 3, attention: 2, unverified: 2 });
  console.log('ONE health coverage PASS');
}
