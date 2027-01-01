// DV35: alteração relevante invalida somente os itens afetados da conferência de saída.
const assert=require('assert'),path=require('path'),Module=require('module'),fs=require('fs');
const root=path.join(__dirname,'..');
const orig=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/'))r=path.join(root,r.slice(2));return orig.call(this,r,...a)};
require(path.join(root,'node_modules/sucrase/register'));
const lib=require(path.join(root,'lib/operation/route-departure-readiness.ts'));
const route={id:'r1',name:'Rota 1',status:'aberta',motoboy_id:'m1',motoboy_name:'Carlos',change_money:50};
const d=(id,extra={})=>({id,route_id:'r1',customer_id:'c'+id,customer_name:'Cliente '+id,address_string:'Rua '+id,order_id:'10'+id,payment_method:'pix',value:40,is_paid:false,origin:'loja',...extra});
const keys=['packages','beverages','card','cash','instructions'];
const base=[d('1',{drinks:'Coca 2L'}),d('2')];
// Recibos por tarefa gravados na rota (engenharia GPT V18) substituem a lembrança local do aparelho.
const sig=(r,rows)=>lib.departureTaskFingerprints(r,rows);
const before=sig(route,base);
const same=(a,b,ks)=>ks.filter(k=>a[k]===b[k]);
// revisão apenas: nada muda
assert.deepStrictEqual(lib.matchingDepartureTasks(sig(route,base.map(x=>({...x,updated_at:'2026-01-01'}))),before,keys),keys);
// bebida alterada: só bebidas
let after=sig(route,[d('1',{drinks:'Coca 1L'}),d('2')]);
assert.deepStrictEqual(lib.matchingDepartureTasks(after,before,keys),keys.filter(k=>k!=='beverages'));
// endereço alterado: só destinos e instruções
after=sig(route,[d('1',{drinks:'Coca 2L',address_string:'Rua Nova'}),d('2')]);
assert.deepStrictEqual(lib.matchingDepartureTasks(after,before,keys),keys.filter(k=>k!=='instructions'));
// forma de pagamento invalida só o item daquele meio
after=sig(route,[d('1',{drinks:'Coca 2L',payment_method:'dinheiro',change_for:100}),d('2')]);
assert.deepStrictEqual(lib.matchingDepartureTasks(after,before,keys),keys.filter(k=>k!=='cash'));
after=sig(route,[d('1',{drinks:'Coca 2L',payment_method:'cartao'}),d('2')]);
assert.deepStrictEqual(lib.matchingDepartureTasks(after,before,keys),keys.filter(k=>k!=='card'));
// fundo de troco da rota: só dinheiro
after=sig({...route,change_money:80},base);
assert.deepStrictEqual(lib.matchingDepartureTasks(after,before,keys),keys.filter(k=>k!=='cash'));
// motoboy ou pedido incluído/removido: tudo invalida (campo fora dos itens)
assert.deepStrictEqual(lib.matchingDepartureTasks(sig({...route,motoboy_id:'m2'},base),before,keys),[]);
assert.deepStrictEqual(lib.matchingDepartureTasks(sig(route,[...base,d('3')]),before,keys),[]);
// sem recibo gravado nada é aproveitado
assert.deepStrictEqual(lib.matchingDepartureTasks(before,null,keys),[]);
// a autorização de saída continua exclusivamente na assinatura global
const src=fs.readFileSync(path.join(root,'store/useAppStore.ts'),'utf8');
assert(src.includes('expectedSignature!==signature')&&!/isRouteDepartureReady\([^)]*departureTaskFingerprints/.test(src),'recibos por item não autorizam a saída: vale a assinatura global');
assert(fs.readFileSync(path.join(root,'components/routes/RouteDepartureChecklist.tsx'),'utf8').includes('A rota mudou. Confira apenas: '));
console.log('DV35 departure task signatures PASS');
