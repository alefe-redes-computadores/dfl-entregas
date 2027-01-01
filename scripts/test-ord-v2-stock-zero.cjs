'use strict';
// Ordem v2 A: salvar com 0 é conferência sem alteração, nunca erro nem movimentação.
const assert=require('node:assert/strict'),fs=require('node:fs');
const page=fs.readFileSync('app/estoque/movimentar/page.tsx','utf8');
const zero=page.indexOf('const nothingMoved'),invalid=page.indexOf('if (quantityInvalid)',zero);
assert.ok(zero>0&&invalid>zero,'zero é tratado antes da validação de erro');
const branch=page.slice(zero,invalid);
assert.match(branch,/Saldo conferido sem alteração\. Nenhuma movimentação criada\./);
assert.doesNotMatch(branch,/addStockMovement|toast\.error/);
console.log('ORD v2 estoque zero OK');
