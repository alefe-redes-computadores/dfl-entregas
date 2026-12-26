const fs=require('fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const {execFileSync}=require('node:child_process');
const checks=[
 ['app/estoque/page.tsx',['stockReturn','dfl-stock-collapsed','Compra do dia','naturalStockNameCompare','SlidersHorizontal','humanPurchasePlan']],
 ['components/stock/StockCriticalBanner.tsx',['Math.max(Number(p.minimum_quantity)','Reposição urgente']],
 ['components/stock/StockPresentationEditor.tsx',['Cada {singular(item.purchase_unit)} contém','Conteúdo da forma de compra','contentToBase(parsed,baseUnit,unit,looseUnitsPerPackage)','baseToContent(item.conversion_quantity,baseUnit,inputUnit,looseUnitsPerPackage)','O saldo continua nessa unidade']],
 ['lib/stock-commercial-display-v2.ts',['humanPurchasePlan','physicalStockDisplay','naturalStockNameCompare']],
 ['lib/stock-daily-plan.ts',['weekdaySamples',"timeZone: 'America/Sao_Paulo'",'stockWeekday(x.d)===weekday']],
 ['store/useAppStore.ts',['cleanupDuplicateStockProducts',"deleteDoc(doc(db,'stock_products'"]],
 ['app/estoque/catalogo/page.tsx',['Revisar e limpar duplicados']]
];
let bad=0;
for(const [f,needles] of checks){
 if(!fs.existsSync(f)){console.error('FALHOU arquivo ausente',f);bad++;continue}
 const s=fs.readFileSync(f,'utf8');
 for(const n of needles)if(!s.includes(n)){console.error('FALHOU',f,n);bad++}
}
if(bad)process.exit(1);
// These checks replace obsolete source literals with executable semantics.
// A conversion helper must stay wired to both input and display; local weekdays
// must be computed in the store timezone, not the process/device timezone.
const m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('lib/stock-presentation-content.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);
const c=m.exports;
assert.equal(c.contentToBase(750,'kg','g'),0.75);
assert.equal(c.baseToContent(0.75,'kg','g'),750);
assert.equal(c.contentToBase(2,'g','kg'),2000);
assert.equal(c.contentToBase(250,'l','ml'),0.25);
assert.equal(c.contentToBase(2,'ml','l'),2000);
assert.ok(Number.isNaN(c.contentToBase(1,'kg','l')));
assert.ok(Number.isNaN(c.contentToBase(1,'cx','un')));
assert.equal(c.contentToBase(12,'cx','un',6),2);
for(const TZ of ['UTC','America/Sao_Paulo','Asia/Tokyo']){
 const output=execFileSync(process.execPath,['scripts/verify-v67-stock-weekday.cjs'],{env:{...process.env,TZ},encoding:'utf8'});
 assert.match(output,/V67:.*OK/);
}
console.log('Conversão bidirecional de unidade, rejeição de unidade incompatível, equivalência explícita e semana São Paulo: PASS');
console.log('OK: contratos da supercirurgia V2 presentes');
