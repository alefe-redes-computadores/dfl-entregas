const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p){const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);return m.exports;}
const {receiptCounts,receiptRouteHeading,receiptImagePages,RECEIPT_DETAIL_BUDGET}=load('lib/settlement-receipt-presentation.ts');
assert.equal(receiptCounts(23,23,4),'23 pedidos · 4 rotas');assert.equal(receiptCounts(3,4),'3 pedidos · 4 visitas remuneráveis');assert.equal(receiptRouteHeading('R1',1,1),'R1 · 1 PEDIDO');
const rows=Array.from({length:130},(_,i)=>({type:'detail',meta:String(i)}));const pages=receiptImagePages(rows);assert.deepEqual(pages.flat(),rows);assert.ok(pages.length>1);for(const p of pages)assert.ok(p.length*52<=RECEIPT_DETAIL_BUDGET);
const acerto=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');assert.ok(!acerto.includes('summaryCompact'));assert.ok(acerto.includes('setPreparedShare({uris:savedUris,caption,index:0})')&&acerto.includes('files:[preparedShare.uris[preparedShare.index]]')&&!acerto.includes('files:savedUris')&&acerto.includes('const caption=summary()'));
const resolver=fs.readFileSync('lib/integration/server/terminalSyncResolution.ts','utf8');assert.ok(resolver.includes('exactTerminalAck')&&resolver.includes('terminalOnly:true')&&resolver.includes('respectBackoff:true')&&resolver.includes('expectedCompletedAt'));
const route=fs.readFileSync('app/api/integration/terminal-sync/route.ts','utf8');assert.ok(route.includes('verifyIdToken')&&route.includes('isSuperadminUid(decoded.uid)'));
console.log('GOLD receipt resolution: counts, all rows preserved, one-file sharing, canonical caption, directed authenticated terminal reconciliation.');
