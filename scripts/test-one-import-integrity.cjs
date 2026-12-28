/** R13 F01–F04: nenhum pedido some, Keeta é lido, trocar a origem não apaga e "pago" não inventa a forma. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseUniversalOrders}=require(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const inbox=require(path.join(root,'lib/delivery-inbox.ts'));
const read=(text,source='auto')=>parseUniversalOrders(text,source).map((o,i)=>inbox.createInboxDraft(o.parsed,o.raw,'2026-12-26',[],i,o.source));
const facts=d=>[d.source,d.parsed.orderId,d.parsed.customerName,d.parsed.customerCharge,d.parsed.isPaid,d.parsed.paymentMethod];

// F01 — quatro origens, quatro rascunhos; o cabeçalho nunca é nome de cliente.
const four=read('iFood\n#1234 12345678\nMaria Souza\nRua das Flores, 100 - Centro\nR$ 42,00\nPago\n\n99Food\nPedido 9901\nBia Teste\nRua D, 40\nR$ 18,00\nDinheiro\n\nKeeta\n1316\nJoão Teste\nRua C, 30\n30 reais pago\n\nWhatsApp\nAna Teste\nRua B, 20\nTotal R$ 25,00\nPix');
assert.deepEqual(four.map(facts),[['ifood','1234','Maria Souza','42,00',true,null],['food99','9901','Bia Teste','18,00',false,'dinheiro'],
  ['keeta','1316','João Teste','30,00',true,null],['whatsapp','','Ana Teste','25,00',false,'pix']]);
assert.equal(four[2].parsed.address,'Rua C, 30');

// F01 — sem cabeçalhos, blocos em sequência não se fundem nem trocam endereço entre si.
const bare=read('#1234 12345678\nMaria Souza\n42,00 pago\n\n#9901\nBia Teste\nR$ 18,00\n\n1316\nJoão Teste\n30 reais pago\n\nAna Teste\nRua B, 20\nR$ 25,00 Pix');
assert.deepEqual(bare.map(d=>[d.parsed.orderId,d.parsed.customerName,d.parsed.customerCharge]),
  [['1234','Maria Souza','42,00'],['9901','Bia Teste','18,00'],['1316','João Teste','30,00'],['','Ana Teste','25,00']]);
assert.equal(bare[0].parsed.address,'','endereço de outro pedido não migra');
assert.ok(bare.every(d=>d.rawText.trim()),'texto original preservado');

// Um pedido com blocos em branco (itens, totais) continua um só.
const single=read('#1234 12345678\nMaria Souza\n\nRua das Flores, 100 - Centro\n\n1x Combo Família\n\nSubtotal R$ 40,00\nTaxa R$ 5,00\n\nTotal R$ 45,00\nPago online');
assert.equal(single.length,1);assert.equal(single[0].parsed.address,'Rua das Flores, 100 - Centro');

// Trecho que não dá para entender vira rascunho explícito, com o texto guardado.
// Canal e número na mesma linha, cliente de um nome só: três pedidos continuam três, cada um com seus dados.
const numbered=read('Keeta 1316\nCliente: João\nValor: 30,00\nPagamento: pago\n\n99Food 9901\nCliente: Bia\nValor: 18\n\niFood #1234\nCliente: Maria\nTotal: 42');
assert.deepEqual(numbered.map(d=>[d.source,d.parsed.orderId,d.parsed.customerName]),[['keeta','1316','João'],['food99','9901','Bia'],['ifood','1234','Maria']]);
assert.equal(numbered[0].parsed.isPaid,true);
assert.equal(numbered[0].parsed.paymentMethod,null,'pago não diz a forma');
assert.equal(read('Keeta\n1316\nJoão\nRua C, 30\n30 reais pago')[0].parsed.customerName,'João');
assert.equal(read('Keeta\n1316\nCentro\n30 reais pago')[0].parsed.customerName,'','bairro solto não vira cliente');
const unread=read('iFood\n#1234 12345678\nMaria Souza\nR$ 42,00\n\nKeeta\n???');
assert.equal(unread.length,2);assert.ok(unread[1].missingFields.includes('texto não interpretado'));assert.match(unread[1].rawText,/\?\?\?/);
assert.match(inbox.describeInboxImport(unread,0),/2 pedidos lidos.*1 não interpretado \(texto guardado\)/);

// F02 — formatos do Keeta: número, cliente, valor, situação e bebida explícitos.
for(const text of ['Keeta\n1316\nJoão Teste\n30 reais pago\nCoca-Cola 2L','Keeta\nJoão Teste\n#1316\n30 reais pago','Keeta 1316 João Teste 30 reais pago','30 reais pago\n1316\nJoão Teste\nKeeta']){
  const list=read(text);assert.equal(list.length,1,text);assert.deepEqual(facts(list[0]),['keeta','1316','João Teste','30,00',true,null],text);
}
assert.deepEqual(read('Keeta\n1316\nJoão Teste\n30 reais pago\nCoca-Cola 2L')[0].parsed.drinks,['Coca-Cola 2L']);

// F03 — trocar a origem preserva número, cliente, valor e o texto colado.
const [first]=read('1316\nJoão Teste\nRua C, 30\n30 reais pago');
assert.equal(first.source,'texto');
const [again]=read(first.rawText,'keeta'),moved=inbox.reinterpretInboxDraft(first,again);
assert.deepEqual([moved.source,moved.id,moved.rawText,moved.parsed.orderId,moved.parsed.customerName,moved.parsed.address,moved.parsed.customerCharge],
  ['keeta',first.id,first.rawText,'1316','João Teste','Rua C, 30','30,00']);
assert.equal(inbox.reinterpretInboxDraft(first,{...again,parsed:{...again.parsed,orderId:'',customerName:''}}).parsed.orderId,'1316','leitura nova vazia não apaga');

// F04 — "pago" é situação, não forma (o padrão Pix do iFood é determinação anterior e não vale fora dele).
for(const source of ['keeta','food99','whatsapp']){const [d]=read('1316\nJoão Teste\nR$ 30,00 pago',source);assert.equal(d.parsed.isPaid,true,source);assert.equal(d.parsed.paymentMethod,null,source);assert.equal(d.parsed.changeFor,'',source);}

// Persistência e importação consecutiva: reimportar não duplica nem perde; o lote novo se soma.
const store={};global.window={localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},key:i=>Object.keys(store)[i]??null,get length(){return Object.keys(store).length}}};global.localStorage=global.window.localStorage;
inbox.saveInboxDay({version:1,dayKey:'2026-12-26',drafts:four});
const list=inbox.loadInboxDay('2026-12-26').drafts;
assert.deepEqual(list.map(facts),four.map(facts),'recarregar mantém os quatro');
const repeat=inbox.dedupeInboxImport(read('Keeta\n1316\nJoão Teste\nRua C, 30\n30 reais pago\n\nKeeta\n1317\nRita Teste\nR$ 12,00 pago'),list);
assert.deepEqual([repeat.unique.map(d=>d.parsed.orderId),repeat.skipped],[['1317'],1]);
assert.match(inbox.describeInboxImport(repeat.unique,repeat.skipped),/1 já estava na Caixa/);

// Trocar de origem nos formulários leva número e texto; escolha manual de pagamento vence a releitura.
const create=fs.readFileSync(path.join(root,'app/entregas/nova/page.tsx'),'utf8');
assert.ok(/if \(!kept\) \{\s*setOrderId\(orderId\); setMagicText\(magicText\);/.test(create));
assert.ok(create.includes("importedPayment.current.prepaid && !paymentByOperator.current"),'"Pago pela plataforma" não atravessa para outra origem');
// CI-R15-08: a escolha do operador entra como informação existente; o texto só pode divergir, nunca substituir.
assert.ok(create.includes("payment: paymentByOperator.current||isPaid||platformPrepaid===true||importedFields.current.payment"));
assert.ok(create.includes('consolidateImport({current:formImportState()'));
console.log('ONE import integrity PASS');
