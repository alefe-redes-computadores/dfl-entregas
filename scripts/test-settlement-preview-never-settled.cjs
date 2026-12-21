// Regra ONE: prévia jamais declara quitado; só o acerto registrado usa "Acerto quitado".
const assert=require('node:assert/strict');const fs=require('node:fs');
const src=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');
const line=src.split('\n').find(l=>l.includes("const direction=data.settlementDirection==='store_credit'"));
assert.ok(line,'linha do cabeçalho da imagem');
assert.match(line,/settled'\?\(existing\?'Acerto quitado':'Prévia/,'saldo zero em prévia não é quitação');
assert.match(line,/existing\?'Valor líquido da diária':'Valor líquido previsto'/,'prévia usa valor previsto');
console.log('ok settlement-preview-never-settled');
