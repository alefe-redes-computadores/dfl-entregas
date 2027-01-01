// Um pedido por linha, número repetido sem plataforma e troco: nada some nem é fabricado.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(f){if(cache[f])return cache[f].exports;const m={exports:{}};cache[f]=m;
 const o=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',o)(id=>{const b=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(f),id):null;
  if(!b)return require(id);return load(fs.existsSync(b+'.ts')?b+'.ts':path.join(b,'index.ts'));},m,m.exports);return m.exports;}
const P=load(path.join(root,'lib/operation/marketplace-text-parser.ts')),I=load(path.join(root,'lib/delivery-inbox.ts'));
const batch=['#9001 Ana Teste Rua das Flores, 10 Pix R$ 10,00','Pedido 9002 - Bruno Teste - Rua A, 20 - dinheiro R$ 30,00 troco para 50',
 'iFood 9003 Carla Teste Rua B, 30 R$ 25,00 pago','Keeta 9004 Davi Teste Rua C, 40 R$ 18,00','Loja 9005 Eva Teste Rua D, 50 cartão R$ 40,00'];
const all=P.parseUniversalOrders(batch.join('\n'));
assert.strictEqual(all.length,5,'nenhuma linha some');
assert.deepStrictEqual(all.map(o=>o.parsed.orderId),['9001','9002','9003','9004','9005']);
assert.deepStrictEqual(all.map(o=>o.source),['texto','texto','ifood','keeta','loja']);
assert.deepStrictEqual([all[1].parsed.customerCharge,all[1].parsed.changeFor,all[1].parsed.address],['30,00','50,00','Rua A, 20']);
assert.strictEqual(all[0].parsed.isPaid,false,'Pix citado não é pagamento confirmado');
// linha incompleta continua sendo um pedido; observação acompanha o anterior
const mixed=P.parseUniversalOrders([batch[0],'obs: sem cebola','Pedido 9006 Fabio Teste R$ 12,00'].join('\n'));
assert.strictEqual(mixed.length,2);
assert.deepStrictEqual(mixed[0].parsed.observations,['sem cebola']);
assert.strictEqual(mixed[1].parsed.address,'');assert(mixed[1].raw.includes('9006'));
// troco menor que a cobrança não é inventado
const low=P.parseUniversalOrders('#9007 Gil Teste Rua E, 1 dinheiro R$ 30,00 troco para 20')[0].parsed;
assert.deepStrictEqual([low.changeFor,low.cashChangeReview],['',true]);
// formato de várias linhas de um só pedido não vira lote
assert.strictEqual(P.parseUniversalOrders('Pedido 1234\nCliente: Ana\nEndereço: Rua A, 20\nValor: R$ 30,00').length,1);
// Novo pedido usa a mesma leitura
assert.strictEqual(P.parseMarketplaceText('keeta',batch[3]).customerName,'Davi Teste');
const existing=[{id:'d1',order_id:'9001',origin:'loja',customer_name:'Outra',address_string:'Outra',created_at:'2026-12-23T15:00:00Z'}];
const draft=I.createInboxDraft(all[0].parsed,all[0].raw,'2026-12-23',existing,0,'loja');
assert.deepStrictEqual([draft.duplicateDeliveryId,draft.duplicateWeak,draft.status],['d1',true,'review']);
assert.strictEqual(I.createInboxDraft(all[0].parsed,all[0].raw,'2026-12-24',existing,0,'loja').duplicateDeliveryId,undefined,'número de loja em outro dia não é duplicado');
const distinct=I.confirmDistinctInboxDraft(draft);
assert.strictEqual(distinct.duplicateDeliveryId,undefined);
assert.strictEqual(I.reconcileInboxDraftsWithDeliveries([distinct],existing)[0].duplicateDeliveryId,undefined,'decisão do operador permanece');
const strong=I.createInboxDraft({...all[2].parsed},all[2].raw,'2026-12-23',[{id:'d2',order_id:'9003',origin:'ifood',created_at:'2026-12-23T15:00:00Z'}],0,'ifood');
assert.strictEqual(I.confirmDistinctInboxDraft(strong).duplicateDeliveryId,'d2','identidade de plataforma não é dispensada');
assert.strictEqual(I.createInboxDraft({...all[2].parsed,ifoodId:'12345678'},all[2].raw,'2026-12-24',[{id:'global',ifood_id:'12345678',origin:'ifood',created_at:'2026-12-23T15:00:00Z'}],0,'ifood').duplicateDeliveryId,'global','ID longo não depende do dia');
console.log('Caixa: um pedido por linha, número repetido e troco: OK');
