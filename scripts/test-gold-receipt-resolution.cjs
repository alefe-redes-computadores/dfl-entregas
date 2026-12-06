const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p){const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);return m.exports;}
const {receiptCounts,receiptRouteHeading,RECEIPT_PAGE_ROWS}=load('lib/settlement-receipt-presentation.ts');
assert.equal(receiptCounts(23,23,4),'23 pedidos · 4 rotas');assert.equal(receiptCounts(3,4),'3 pedidos · 4 visitas remuneráveis');assert.equal(receiptRouteHeading('R1',1,1),'R1 · 1 PEDIDO');
const pages=load('lib/motoboy-settlement-pages.ts');const rows=Array.from({length:130},(_,i)=>i);assert.deepEqual(pages.paginateSettlementRows(rows,RECEIPT_PAGE_ROWS).flat(),rows);
const acerto=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');assert.ok(!acerto.includes('summaryCompact'));assert.ok(acerto.includes('files:[savedUris[0]]')&&acerto.includes('files:[preparedShare.uris[preparedShare.index]]')&&acerto.includes('text:caption'));
const resolver=fs.readFileSync('lib/integration/server/terminalSyncResolution.ts','utf8');assert.ok(resolver.includes('exactTerminalAck')&&resolver.includes('terminalOnly:true')&&resolver.includes('respectBackoff:true')&&resolver.includes('expectedCompletedAt'));
const route=fs.readFileSync('app/api/integration/terminal-sync/route.ts','utf8');assert.ok(route.includes('verifyIdToken')&&route.includes('isSuperadminUid(decoded.uid)'));
console.log('GOLD receipt resolution: counts, all rows preserved, one-file sharing, canonical caption, directed authenticated terminal reconciliation.');
