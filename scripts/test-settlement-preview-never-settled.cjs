// Regra ONE: prévia jamais declara quitado; só o acerto registrado usa "Acerto quitado".
const assert=require('node:assert/strict');const fs=require('node:fs');
const src=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');
const line=src.split('\n').find(l=>l.includes("const direction=data.settlementDirection==='store_credit'"));
assert.ok(line,'linha do cabeçalho da imagem');
assert.match(line,/settled'\?\(existing\?'Acerto quitado':'Prévia/,'saldo zero em prévia não é quitação');
assert.match(line,/existing\?'Valor líquido da diária':data\.settlementDirection==='motoboy_credit'\?'A receber da loja \(previsto\)':'Valor líquido previsto'/,'prévia usa valor previsto');
{const page=require('node:fs').readFileSync('app/motoboys/acerto/page.tsx','utf8');const a=require('node:assert/strict');
a.ok(!page.includes("'ACERTO ZERADO'")&&!page.includes('Nenhum valor ficou pendente'),'tela e texto compartilhado da prévia não declaram quitação');
a.ok(page.includes('PRÉVIA SEM DIFERENÇA')&&page.includes('Nada foi registrado nem quitado'),'prévia zerada é nomeada como prévia');}
{const page=require('node:fs').readFileSync('app/motoboys/acerto/page.tsx','utf8');const a=require('node:assert/strict');
a.ok(page.includes('CASH_TERMS.toReturn')&&require('node:fs').readFileSync('lib/document-language.ts','utf8').includes("toReturn: 'Devolução prevista à loja'")&&page.includes("physicalConfirmed?'Voltou para a loja':'Deve voltar à loja'"),'prévia não afirma devolução que não aconteceu');
a.ok(!page.includes("label:'Devolvido à loja',value:data."),'imagem da prévia sem passado consumado');
a.ok(page.includes('CHANGE_RULE_NOTE')&&page.includes('CASH_TERMS.fund')&&page.includes('changeFundConference(bagFund,data.cashChange,money,data.cashHandedOverAmount)')&&page.includes('fundScenario(data.cashHandedOverAmount,bagFund,data.cashChange)')&&!page.includes('pelas baixas'),'troco e fundo explicados sem mudar a regra financeira');}
{const a=require('node:assert/strict'),ts=require('typescript');const m={exports:{}};new Function('module','exports',ts.transpileModule(require('node:fs').readFileSync('lib/settlement-receipt-presentation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports);
const name='P1 · Maria Aparecida dos Santos Figueiredo Vasconcelos de Oliveira';const [one,two]=m.exports.receiptWrapTwo(name,v=>v.length<=42);
a.equal(one+' '+two,name,'nome longo conservado integralmente em duas linhas');a.ok(m.exports.receiptRowHeight({type:'detail',meta:'x',line:name})>m.exports.receiptRowHeight({type:'detail',meta:'x',line:'P2 · Ana'}));}
console.log('ok settlement-preview-never-settled');
{const a=require('node:assert/strict'),page=require('node:fs').readFileSync('app/motoboys/acerto/page.tsx','utf8');
// Troco acima do fundo fica sinalizado como não registrado, sem desconto nem quitação presumidos.
a.ok(page.includes('changeAboveFund>0')&&page.includes('Forma de cobertura ainda não registrada.')&&page.includes('Nada é descontado nem quitado automaticamente.'),'diferença de troco fica pendente e visível');
// A mensagem ao motoboy não leva instrução de tela destinada ao operador.
// Comunicação GOLD (27/12): a explicação de tela fica só na tela; o compositor do motoboy não a recebe.
const composed=page.slice(page.indexOf('return settlementMessageText({'),page.indexOf('const image='));
a.ok(composed.length>0&&!composed.slice(0,composed.indexOf('\n    });')).includes('settlementExplanation'),'texto compartilhado sem instrução ao operador');}
