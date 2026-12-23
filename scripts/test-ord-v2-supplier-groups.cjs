#!/usr/bin/env node
'use strict';
// Ordem v2, bloco A: fornecedores repetidos agrupados na tela, sem fundir nem apagar.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const module_ = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/supplier-groups.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(module_, module_.exports);
const make = (id, name, extra = {}) => ({ id, name, type: 'outro', active: true, updated_at: id, created_at: id, ...extra });
const groups = module_.exports.groupSuppliers([make('1', 'Padaria São João'), make('2', 'padaria sao joao'), make('3', 'Padaria São João', { address: 'Rua A' }), make('4', 'Padaria São João', { address: 'Rua B' })], [{ supplier_id: '2' }]);
assert.equal(groups.reduce((n, g) => n + 1 + g.others.length, 0), 4, 'nenhum cadastro some');
assert.equal(groups.length, 2, 'endereços diferentes continuam separados');
assert.ok(groups.some(g => g.primary.id === '2' && g.others.length === 2), 'repetidos ficam no grupo do cadastro mais usado');
for (const file of ['app/estoque/fornecedores/page.tsx', 'components/stock-supplies/StockSupplierPicker.tsx'])
  assert.ok(fs.readFileSync(file, 'utf8').includes('groupSuppliers('), file);
console.log('ORDEM V2 fornecedores agrupados sem perda OK');
