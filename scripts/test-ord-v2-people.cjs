#!/usr/bin/env node
'use strict';
// Ordem v2 (GR07): uma pessoa, duas funções, por vínculo explícito; nada é fundido.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const module_ = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/people.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(module_, module_.exports);
const member = (id, name, extra = {}) => ({ id, name, role: 'outro', active: true, created_at: id, updated_at: id, ...extra });
const courier = (id, name, active = true) => ({ id, name, active });
const linked = module_.exports.buildPeople([member('a', 'João Silva', { motoboy_id: 'm1' }), member('b', 'Outra', { motoboy_id: 'm1' }), member('c', 'Ana Lima')], [courier('m1', 'João S.'), courier('m2', 'ana  lima')]);
assert.equal(linked.motoboyByMember.get('a').id, 'm1');
assert.equal(linked.motoboyByMember.has('b'), false, 'um motoboy pertence a uma só pessoa');
assert.deepEqual(linked.counts, { internal: 3, couriers: 2, people: 4 }, 'pessoa nas duas funções conta uma vez');
assert.deepEqual(linked.suggestions.map(s => [s.member.id, s.motoboy.id]), [['c', 'm2']], 'nome igual só sugere');
assert.equal(linked.counts.people, 4, 'sugestão não altera a contagem');
const twins = module_.exports.buildPeople([member('a', 'Léo'), member('b', 'Leo')], [courier('m1', 'Leo')]);
assert.equal(twins.suggestions.length, 0, 'nome ambíguo não é sugerido');
assert.ok(fs.readFileSync('app/equipe/page.tsx', 'utf8').includes('linkPerson(member,motoboy.id)'));
console.log('ORDEM V2 pessoas com vínculo explícito OK');
