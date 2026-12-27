/** P0-01..03 (parecer do Muse sobre a B762): lote misto sem perda nem contaminação; Keeta e 99Food por campo. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseUniversalOrders:universal,parseMarketplaceOrders:channel}=require(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const facts=p=>[p.orderId,p.customerName,p.customerCharge];

// Lote misto: cada forma de anunciar o canal, com e sem linha em branco.
const ifood=['#1042 12345678','Ana Souza','Rua das Flores, 100 - Centro','Total R$ 50,00','Pago pelo app'];
const heads={keeta:['Keeta','Pedido Keeta #1043','Keeta - Pedido 1043','Novo pedido Keeta','Keeta: #1043'],food99:['99Food','Pedido 99Food 654321','Novo pedido 99Food','99 Food - #654321','99Food • 654321']};
for(let i=0;i<5;i+=1)for(const gap of ['\n','\n\n']){
  const k=heads.keeta[i],f=heads.food99[i];
  const keeta=[k,...(/\d/.test(k)?[]:['Pedido nº 1043']),'Cliente: Bruno Lima','Av. Brasil, 20 - Aparecida','Taxa de entrega R$ 5,00','Total R$ 60,00','Dinheiro'];
  const food=[f,...(/\d{6}/.test(f)?[]:['Nº 654321']),'Carla Dias','(34) 99999-1234','Subtotal: R$ 30,00','Taxa de entrega: R$ 5,00','Total: R$ 35,00'];
  const text=[ifood,keeta,food].map(x=>x.join('\n')).join(gap),list=universal(text),label=`${k} | ${f} | ${gap.length}`;
  assert.deepEqual(list.map(d=>d.source),['ifood','keeta','food99'],label);
  assert.deepEqual(list.map(d=>facts(d.parsed)),[['1042','Ana Souza','50,00'],['1043','Bruno Lima','60,00'],['654321','Carla Dias','35,00']],label);
  assert.equal(list[1].parsed.address,'Av. Brasil, 20 - Aparecida',label);
  assert.equal(list[1].parsed.deliveryFee,'5,00',label);
  assert.equal(list[2].parsed.phone,'34999991234',label);
  assert.ok(!/Keeta|Bruno|99\s?Food|Carla/i.test(list[0].parsed.observations.join(' ')),'observações do iFood sem contaminação: '+label);
  assert.ok(list.every(d=>d.raw.trim()),'texto original preservado: '+label);
}

// Rótulo numa linha e valor na de baixo; valor com situação na mesma linha; canal no rodapé.
for(const text of ['Keeta\nPedido nº 1043\nNome do cliente\nBruno Lima\nTotal do pedido\nR$ 60,00','#1043\nBruno Lima\nR$ 60,00 • Pago online','Pedido #1043\nCliente Bruno Lima\nValor a cobrar: R$ 60,00','Cliente: Bruno Lima\nPedido: 1043\nA receber R$ 60,00\nKeeta'])
  assert.deepEqual(facts(channel('keeta',text)[0]),['1043','Bruno Lima','60,00'],text);
const footer=universal('#1043\nBruno Lima\nR$ 60,00\nKeeta\n\n654321\nCarla Dias\nR$ 35,00\n99Food');
assert.deepEqual(footer.map(d=>[d.source,...facts(d.parsed)]),[['keeta','1043','Bruno Lima','60,00'],['food99','654321','Carla Dias','35,00']]);

// Identificador, telefone e endereço nunca viram dinheiro; ambíguo fica para revisão.
for(const text of ['Pedido 654321\nCarla Dias\n(34) 99999-1234\nRua B, 500','654321\nCarla Dias\nRua B, 5\nCEP 38700-000','Pedido: 654321\nTotal: 654321\nCarla Dias']){
  const [got]=channel('food99',text);
  assert.equal(got.orderId,'654321',text);assert.equal(got.customerCharge,'',text);assert.equal(got.value,'',text);
}
const two=channel('food99','Pedido 654321\nTotal R$ 35,00\nTotal R$ 40,00')[0];
assert.ok(two.financialReview&&!two.customerCharge,'dois totais diferentes pedem revisão');
assert.equal(channel('food99','Pedido 654321\nSubtotal R$ 30,00\nTaxa de entrega R$ 5,00')[0].customerCharge,'','sem total não se soma nem se inventa');
assert.equal(universal('Keeta\n???')[0].parsed.orderId,'','trecho ilegível permanece como entrada para revisão');
// B763: endereço colado da Keeta em qualquer das formas usuais nunca se perde.
for(const [lines,expected] of [
 [['Major Gote, 500 - Centro'],'Major Gote, 500 - Centro'],[['R: Major Gote 500'],'R: Major Gote 500'],[['Beco São João, 12'],'Beco São João, 12'],
 [['Endereço do cliente:','Alameda das Acácias 45'],'Alameda das Acácias 45'],[['📍 Rua A, 10 - Jardim Paulistano'],'Rua A, 10 - Jardim Paulistano'],
 [['Endereço para entrega: Dona Luiza, nº 33'],'Dona Luiza, nº 33'],
]){
 const [got]=channel('keeta',['Keeta','Pedido nº 1043','Cliente: Bruno Lima',...lines,'Total R$ 60,00','Pago online'].join('\n'));
 assert.deepEqual([got.address,got.customerName,got.customerCharge],[expected,'Bruno Lima','60,00'],lines.join('|'));
}
assert.equal(channel('keeta','Pedido nº 1043\nTotal, 50\nBruno Lima')[0].address,'','total nunca vira endereço');
console.log('P0 Muse: lote misto, Keeta e 99Food sem perda, contaminação ou valor inventado.');
// B763: tela de cadastro leva o lote à revisão com o texto inteiro, em vez de só recusar.
const source=f=>fs.readFileSync(path.join(root,f),'utf8');
assert.ok(source('app/entregas/nova/page.tsx').includes('sessionStorage.setItem(INBOX_HANDOFF_KEY, magicText)'));
assert.ok(source('app/loja/caixa-de-entrada/page.tsx').includes('sessionStorage.getItem(INBOX_HANDOFF_KEY)'));

// Contaminação antiga: só aponta observação com trecho de outro pedido; nada é alterado.
{
  const ts = require('typescript'), fs = require('node:fs'), assert = require('node:assert/strict');
  const src = fs.readFileSync('lib/operation/legacy-import-audit.ts', 'utf8');
  const part = src.slice(src.indexOf('const PLATFORM_MARKS'));
  const find = new Function('const clean = v => String(v || "").trim();' + ts.transpileModule(part.replace('export function', 'function'), {}).outputText + '; return foreignOrderNotes;')();
  const rows = [
    { id: 'a', origin: 'ifood', observation: 'Keeta Pedido #5521 Cliente: Ana Total: R$ 40,00' },
    { id: 'b', origin: 'ifood', observation: 'Deixar na portaria' },
    { id: 'c', origin: 'loja', observation: 'Cliente pediu pelo iFood ontem, sem cebola' },
    { id: 'd', origin: 'keeta', observation: 'Keeta: cliente: Bia' },
  ];
  const before = JSON.stringify(rows);
  assert.deepEqual(find(rows), ['a']);
  assert.equal(JSON.stringify(rows), before);
  console.log('contaminação antiga apontada sem alterar: OK');
}
