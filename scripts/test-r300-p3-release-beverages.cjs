'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
let checks=0; const ok=(condition,message)=>{assert.ok(condition,`R300 P3 BEBIDAS: ${message}`);checks++};
const load=(file,mocks={})=>{
 const module={exports:{}};
 const code=ts.transpileModule(read(file),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:dep=>{if(dep in mocks)return mocks[dep];throw Error('Import inesperado: '+dep)},Map,Number,String,Array,Set,Intl}, {filename:file,timeout:1800});
 return module.exports;
};
const parser=load('lib/operation/beverage-normalization.ts');
const agg=load('lib/operation/route-beverage-checklist.ts',{'@/lib/operation/beverage-normalization':parser});
const source=[{id:'a',name:'Cliente A',drinks:'COCA 1L'},{id:'b',name:'Cliente B',drinks:'1x COCA 1L'},{id:'c',name:'Cliente C',drinks:'COCA ZERO 2L'},{id:'d',name:'Cliente D',drinks:''}];
const result=agg.aggregateRouteBeverages(source);
ok(result.items.length===2,'COCA 1L e COCA ZERO 2L continuam diferentes');
const coca=result.items.find(x=>x.name==='COCA 1L');
ok(coca&&coca.qty===2&&coca.orders.length===2,'COCA 1L + 1x COCA 1L agregam como duas unidades');
ok(coca.orders[0].id==='a'&&coca.orders[1].id==='b','cada pedido conserva seu rastro');
ok(result.totalUnits===3&&result.orderCount===3,'quantidade e pedidos são contagens diferentes');
ok(result.unknown.length===0,'não inventa bebida desconhecida');
const review=agg.aggregateRouteBeverages([{id:'u1',name:'Cliente U',drinks:'TEXTO NAO RECONHECIDO'}]);
ok(review.items.length===0&&review.unknown.length===1&&review.totalUnits===0,'ambiguidade exige conferência, sem quantidade inventada');
const stock=load('lib/stock-beverage-reconciliation.ts',{
 '@/lib/operational-time':{dateKey:d=>new Date(d).toISOString().slice(0,10),deliveryDate:d=>d.created_at},
 '@/lib/operation/beverage-normalization':parser,
 '@/lib/integration/site-order':{isCancelledSiteDelivery:d=>d.site_order_status==='cancelado'}
});
const prod=(id,name,unit='un')=>({id,name,unit,active:true});
const products=[prod('guarana','Guaraná 1500 ml'),prod('coca','Coca-Cola 2L'),prod('zero','Coca-Cola Zero 2L'),prod('box','Fanta 1L','cx')];
const order=(id,drinks,more={})=>({id,drinks,completed:true,created_at:'2026-12-09T20:00:00Z',origin:'loja',...more});
const stockOrders=[order('s1','2 Guaraná 1,5 L; Coca 2L; Bebida artesanal'),order('s2','Coca Zero 2L; Fanta 1L'),order('test','99 Coca 2L',{developer_test:true}),order('cancel','99 Coca 2L',{site_order_status:'cancelado'}),order('s1','2 Guaraná 1,5 L; Coca 2L; Bebida artesanal')];
const stockReport=stock.buildBeverageStockReview(stockOrders,products,[],[],new Date('2026-12-10T12:00:00Z'));
ok(stockReport.suggestions.find(x=>x.product.id==='guarana')?.quantity===2,'decimal preservado e equivalente a 1500ml');
ok(stockReport.suggestions.find(x=>x.product.id==='coca')?.quantity===1,'sem dupla contagem, teste ou cancelamento');
ok(stockReport.suggestions.find(x=>x.product.id==='zero')?.quantity===1,'zero não é coca normal');
ok(stockReport.unresolved.length===2,'desconhecida e embalagem incompatível aguardam revisão');
ok(stockReport.suggestions.every(x=>x.evidence.every(e=>e.source==='order')),'pedido manual não recebe proveniência Site fictícia');
const collision=stock.buildBeverageStockReview(stockOrders,[...products,prod('duplicate','Guaraná 1.5 L')],[],[],new Date('2026-12-10T12:00:00Z'));
ok(!collision.suggestions.some(x=>x.product.id==='guarana'||x.product.id==='duplicate'),'catálogo ambíguo não cria baixa sugerida');
ok(!stock.buildBeverageStockReview(stockOrders,products,[{id:'beverage-review:2026-12-09:guarana'}],[],new Date('2026-12-10T12:00:00Z')).suggestions.some(x=>x.product.id==='guarana'),'movimento existente não é sugerido novamente');
const empty=agg.aggregateRouteBeverages([]);
ok(empty.totalUnits===0&&empty.orderCount===0,'rota vazia é segura');
const route=read('components/routes/RouteDepartureChecklist.tsx');
ok(route.includes('aggregateRouteBeverages(')&&route.includes('data-dfl-beverage-totals')&&route.includes('data-dfl-beverage-customer-review'),'checklist une resumo e detalhe por cliente');
ok(route.includes('Bebidas para pegar')&&route.includes('routeCashFlow(')&&route.includes('departureStopSummary('),'troco e paradas existentes preservados');
const whatsapp=read('lib/whatsapp.ts');
ok(whatsapp.includes('aggregateRouteBeverages(')&&whatsapp.includes('beverageReview.items')&&whatsapp.includes('beverageReview.unknown')&&!whatsapp.includes('canonicalizeRouteDrinkName('),'WhatsApp e checklist usam a mesma autoridade; revisão não vira quantidade inventada');
ok(whatsapp.includes('deliveryStopKey')&&whatsapp.includes('ifoodPortalLines'),'identidade de parada e código iFood preservados');
const pre=read('scripts/pre-apk.cjs');
ok(pre.includes("'scripts/test-r300-p3-release-beverages.cjs'"),'regressão P3 registrada no PRE-APK');
console.log(`R300 P3 BEBIDAS: ${checks} contratos e cenários reais aprovados; sem rede, WhatsApp ou Firestore`);
