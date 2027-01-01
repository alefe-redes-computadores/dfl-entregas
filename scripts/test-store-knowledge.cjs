// Convergência institucional: o Site informa, o Entregas compara e nada é sobrescrito sozinho.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const out = ts.transpileModule(fs.readFileSync('lib/operation/store-knowledge.ts', 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', out)(mod, mod.exports);
const { parseSiteStoreFacts: parse, compareStoreKnowledge: compare, pendingDivergence: pending } = mod.exports;

const day = enabled => ({ enabled, open: '18:00', close: '23:00' });
const body = {
  ok: true, schemaVersion: 1,
  hours: { schedule: { sun: day(true), mon: day(false), tue: day(false), wed: day(false), thu: day(true), fri: day(true), sat: day(true) } },
  profile: { street: 'Rua Lázaro Martins Marciel (Rua 7), 164' },
  channels: [{ id: 'ifood', label: 'iFood', kind: 'platform', enabled: true }, { id: 'rappi', label: 'Rappi', kind: 'platform', enabled: true }],
};
const local = {
  schedule: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [i, { active: [0, 4, 5, 6].includes(i), shifts: [{ start: '18:00', end: '23:00' }] }])),
  storeAddress: 'R. Lázaro Martins Marciel, 164 - Jardim Quebec',
  recentOrigins: ['ifood', 'keeta', 'loja'],
};

for (const bad of [null, {}, { ok: false }, { ok: true, schemaVersion: 2 }]) assert.equal(parse(bad), null, 'resposta ilegível não vira fato');
const facts = parse(body);
let list = compare(facts, local);
assert.deepEqual(list.map(i => i.key), ['platform-keeta', 'platform-new-rappi'], 'horário e endereço iguais não geram aviso');
assert.equal(list[0].signature, 'unpublished', 'ausência não é afirmada como desativação');
list = compare(parse({ ...body, channelStates: [{ id: 'keeta', state: 'disabled' }] }), local);
assert.equal(list[0].signature, 'disabled');
assert.equal(pending(list, { 'platform-keeta': 'unpublished' }).signature, 'disabled', 'fato novo reapresenta');
assert.equal(pending(list, { 'platform-keeta': 'disabled' }).key, 'platform-new-rappi', 'decisão mantida não se repete');

assert.equal(compare(parse({ ...body, channels: [] }), local).length, 0, 'sem canais publicados não há comparação');
const changed = compare(parse({ ...body, profile: { street: 'Rua Nova, 10' } }), { ...local, schedule: { ...local.schedule, 1: { active: true, shifts: [{ start: '18:00', end: '23:00' }] } } });
assert.ok(changed.some(i => i.key === 'hours' && /Seg/.test(i.local)));
assert.ok(changed.some(i => i.key === 'address'));
assert.equal(compare(parse({ ...body, hours: null, profile: null }), local).some(i => i.domain !== 'platform'), false, 'fato ausente não diverge');

const route = fs.readFileSync('app/api/integration/site-store/route.ts', 'utf8');
assert.ok(route.includes('DFL_SITE_INTEGRATION_URL') && !/searchParams|request\./.test(route), 'destino nunca vem do aparelho');
const card = fs.readFileSync('components/store/SiteKnowledgeCard.tsx', 'utf8');
assert.ok(!/marketplaceDeliveryModes|storeAddress:\s*facts|schedule:\s*facts/.test(card), 'a leitura não altera regra operacional');
console.log('Store knowledge convergence PASS');
