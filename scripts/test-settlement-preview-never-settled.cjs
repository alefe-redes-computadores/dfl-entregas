// Regra ONE: prévia jamais declara quitado; só o acerto registrado usa "Acerto quitado".
const assert=require('node:assert/strict');const fs=require('node:fs');
const src=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');
const line=src.split('\n').find(l=>l.includes("const direction=data.settlementDirection==='store_credit'"));
assert.ok(line,'linha do cabeçalho da imagem');
assert.match(line,/settled'\?\(existing\?'Acerto quitado':'Prévia/,'saldo zero em prévia não é quitação');
assert.match(line,/existing\?'Valor líquido da diária':'Valor líquido previsto'/,'prévia usa valor previsto');
{const page=require('node:fs').readFileSync('app/motoboys/acerto/page.tsx','utf8');const a=require('node:assert/strict');
a.ok(!page.includes("'ACERTO ZERADO'")&&!page.includes('Nenhum valor ficou pendente'),'tela e texto compartilhado da prévia não declaram quitação');
a.ok(page.includes('PRÉVIA SEM DIFERENÇA')&&page.includes('Nada foi registrado nem quitado'),'prévia zerada é nomeada como prévia');}
{const page=require('node:fs').readFileSync('app/motoboys/acerto/page.tsx','utf8');const a=require('node:assert/strict');
a.ok(page.includes('A devolver à loja (previsto)')&&page.includes("physicalConfirmed?'Voltou para a loja':'Deve voltar à loja'"),'prévia não afirma devolução que não aconteceu');
a.ok(!page.includes("label:'Devolvido à loja',value:data."),'imagem da prévia sem passado consumado');
a.ok(page.includes('O troco é por conta da loja')&&page.includes('Fundo de troco levado')&&page.includes('Não está neste acerto'),'troco e fundo explicados sem mudar a regra financeira');}
console.log('ok settlement-preview-never-settled');
