// Importação em lote: nada perdido, repetição alertada e dinheiro com o sentido certo.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {parseUniversalOrders}=load(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const inbox=load(path.join(root,'lib/delivery-inbox.ts'));
const drafts=text=>parseUniversalOrders(text).map((o,i)=>inbox.createInboxDraft(o.parsed,o.raw,'2026-12-23',[],i,o.source));

const lot=drafts(`#9001 - Ana Teste - Rua das Flores, 100 - R$ 10,00 - Pix
#9002 - Maria Teste - Rua B, 20 - R$ 30,00 - Dinheiro troco para 50
Keeta #K7F2 - João Teste - Rua C, 30 - R$ 25,00 - pago no app
99Food #9901 - Bia Teste - Rua D, 40 - R$ 18,00 - pago
#9001 - Ana Teste - Rua das Flores, 100 - R$ 10,00 - Pix`);
assert.strictEqual(lot.length,5,'nenhuma linha some');
assert.strictEqual(lot[1].parsed.customerCharge,'30,00');assert.strictEqual(lot[1].parsed.changeFor,'50,00','valor recebido, não o troco a devolver');
assert.deepStrictEqual([lot[2].source,lot[2].parsed.orderId,lot[2].parsed.customerName],['keeta','K7F2','João Teste']);

const flagged=inbox.flagRepeatedInboxDrafts(lot);
assert.deepStrictEqual(flagged.map(d=>Boolean(d.duplicateDeliveryId)),[false,false,false,false,true],'repetido no mesmo lote é alertado, sem fusão');
assert.strictEqual(flagged.length,5);
assert(flagged[4].duplicateWeak,'a pessoa pode declarar que é outro pedido');
const distinct=inbox.confirmDistinctInboxDraft(flagged[4]);
assert(!inbox.flagRepeatedInboxDrafts([...flagged.slice(0,4),distinct])[4].duplicateDeliveryId,'decisão da pessoa é respeitada');
assert(!inbox.flagRepeatedInboxDrafts(flagged.slice(1))[3].duplicateDeliveryId,'sem o primeiro, o segundo é liberado');

const [labelled]=drafts(`Pedido #9002
Cliente: Maria Teste
Endereço: Rua B, 20
Valor: R$ 30,00
Pagamento: Dinheiro
Troco para R$ 50,00`);
assert.deepStrictEqual([labelled.parsed.orderId,labelled.parsed.address,labelled.parsed.changeFor],['9002','Rua B, 20','50,00'],'cabeçalho com número não descarta endereço nem troco');
const {parseMarketplaceOrders}=load(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const [keeta]=parseMarketplaceOrders('keeta',`Pedido #9201
Cliente: Maria Teste
Endereço: Rua B, 20
Valor: R$ 30,00
Pagamento: Dinheiro
Troco para R$ 50,00`);
assert.deepStrictEqual([keeta.address,keeta.changeFor,keeta.customerCharge],['Rua B, 20','50,00','30,00'],'Novo pedido Keeta mantém endereço e troco');
console.log('importação em lote: íntegra');
