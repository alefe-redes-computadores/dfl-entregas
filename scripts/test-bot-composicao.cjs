// Confirmação automática (função preparada para o robô): consolida sem perder nem inventar.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('docs/integration/bot-composicao/itemLines.ts.txt', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const itemLines = new Function('safeMd', 'record', 'money', 'itemEmoji', code + '; return itemLines;')(
  v => String(v ?? '').trim(), v => (v && typeof v === 'object' ? v : {}), n => 'R$ ' + n.toFixed(2), () => '');
const burger = { id: 'h', name: 'Hambúrguer tradicional 56g' };
const combo = { name: 'Combo Armaria + Kuat', quantity: 1, lineTotal: 91.91, selectedAddons: [burger, burger, burger, burger],
  components: [{ name: 'Armaria', quantity: 4, quantityScope: 'per_unit' }, { name: 'Kuat Guaraná 2L', quantity: 1, quantityScope: 'per_unit' }] };
const text = itemLines({ items: [combo] }).join('\n');
assert.match(text, /4x Armaria/);
assert.match(text, /1x Kuat Guaraná 2L/);
assert.match(text, /\+ 4x Hambúrguer tradicional 56g/);
assert.equal(text.match(/Hambúrguer/g).length, 1);
assert.doesNotMatch(text, /em cada/);
// Duas linhas iguais somam produtos, componentes e adicionais.
const two = itemLines({ items: [combo, combo] }).join('\n');
assert.match(two, /2x Combo/); assert.match(two, /8x Armaria/); assert.match(two, /\+ 8x /);
// Quantidade 2 na mesma linha: cada unidade leva a escolha.
assert.match(itemLines({ items: [{ name: 'Lanche', quantity: 2, selectedAddons: [burger] }] }).join('\n'), /\+ 2x /);
console.log('confirmação consolidada: OK');
