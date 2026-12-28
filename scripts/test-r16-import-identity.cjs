/** R16-E06: número e origem reconhecidos nas formas usuais de iFood, Keeta e 99Food, sem partir o pedido. Sem rede. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a)};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {parseUniversalOrders:u}=require(root+'/lib/operation/marketplace-text-parser.ts');
const assert=require('node:assert/strict');
const body='\nMaria Souza\nRua das Flores, 100 - Centro\nTotal R$ 42,00\nPago online';
for(const [head,source,orderId] of [
 ['iFood\nPedido #4821','ifood','4821'],['Pedido #4821 - iFood','ifood','4821'],['#4821 12345678\niFood','ifood','4821'],
 ['Novo pedido iFood\nPedido nº 4821','ifood','4821'],['Localizador 1234 5678\nPedido iFood 4821','ifood','4821'],
 ['Keeta\nID do pedido: 1043','keeta','1043'],['Keeta\nNúmero do pedido\n1043','keeta','1043'],
 ['99 Food\nID: 654321','food99','654321'],['Pedido #654321 • 99Food','food99','654321'],['99Food\nNº do pedido: #654321','food99','654321'],
]){
 const list=u(head+body);
 assert.deepEqual(list.map(d=>[d.source,d.parsed.orderId,d.parsed.customerName,d.parsed.customerCharge]),[[source,orderId,'Maria Souza','42,00']],head);
}
// Identificador longo sem rótulo claro não é promovido a número do pedido; o texto original fica.
const [long]=u('99Food\nPedido 5764607523034'+body);
assert.equal(long.parsed.orderId,'');assert.ok(long.raw.includes('5764607523034'));
// Dois pedidos continuam dois.
assert.deepEqual(u('Keeta\nID do pedido: 1043'+body+'\n\n99Food\nID: 654321'+body).map(d=>[d.source,d.parsed.orderId]),[['keeta','1043'],['food99','654321']]);
// R17-E03: a linha do Site não é absorvida pelo rascunho 99Food e nunca vira nome de cliente.
const vizinho='\nJoão Lima\nRua do Sol, 20 - Centro\nTotal R$ 30,00\nDinheiro';
const inteiro=list=>list.map(d=>[d.source,d.parsed.customerName,d.parsed.customerCharge,d.parsed.address]);
const esperado=[['food99','Maria Souza','42,00','Rua das Flores, 100 - Centro'],['texto','João Lima','30,00','Rua do Sol, 20 - Centro']];
for(const head of ['Site','Pedido Site','Pedido do site','Pedido pelo Site #1043','Origem: Site','Pedido #1043 - Site'])
 for(const gap of ['\n','\n\n'])for(const escolhida of ['auto','food99']){
  const list=u('99Food'+body+gap+head+vizinho,escolhida);
  if(escolhida==='auto')assert.deepEqual(inteiro(list),esperado,head+JSON.stringify(gap));
  else assert.deepEqual([list.length,list[1].source],[2,'texto'],head);
 }
const linhas=u('99Food #654321 Maria Souza Rua das Flores 100 pago R$ 42,00\nSite #1043 João Lima Rua do Sol 20 dinheiro R$ 30,00');
assert.deepEqual(linhas.map(d=>[d.source,d.parsed.orderId,d.parsed.customerCharge]),[['food99','654321','42,00'],['texto','1043','30,00']]);
// "Site" no meio de uma observação não parte o pedido.
assert.equal(u('99Food'+body+'\nObs: viu no site que entrega rápido').length,1);
console.log('r16 número e origem na importação — OK');
