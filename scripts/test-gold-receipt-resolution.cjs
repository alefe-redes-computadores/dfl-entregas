const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p){const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);return m.exports;}
const {receiptCounts,receiptRouteHeading,receiptImagePages,RECEIPT_DETAIL_BUDGET}=load('lib/settlement-receipt-presentation.ts');
assert.equal(receiptCounts(23,23,4),'23 pedidos · 4 rotas');assert.equal(receiptCounts(3,4),'3 pedidos · 4 visitas remuneráveis');assert.equal(receiptRouteHeading('R1',1,1),'R1 · 1 PEDIDO');
const rows=Array.from({length:130},(_,i)=>({type:'detail',meta:String(i)}));const pages=receiptImagePages(rows);assert.deepEqual(pages.flat(),rows);assert.ok(pages.length>1);for(const p of pages)assert.ok(p.length*52<=RECEIPT_DETAIL_BUDGET);
const acerto=fs.readFileSync('app/motoboys/acerto/page.tsx','utf8');assert.ok(acerto.includes('Filesystem.stat')&&acerto.includes('shareDirectory'));assert.ok(!acerto.includes('summaryCompact'));assert.ok(acerto.includes('text:caption,files:savedUris')&&acerto.includes('savedUris.push(saved.uri)')&&acerto.includes('const caption=summary()')&&acerto.includes('navigator.clipboard.writeText(caption)'));
const resolver=fs.readFileSync('lib/integration/server/terminalSyncResolution.ts','utf8');assert.ok(resolver.includes('exactTerminalAck')&&resolver.includes('terminalOnly:true')&&resolver.includes('respectBackoff:true')&&resolver.includes('expectedCompletedAt'));
const route=fs.readFileSync('app/api/integration/terminal-sync/route.ts','utf8');assert.ok(route.includes('verifyIdToken')&&route.includes('isSuperadminUid(decoded.uid)'));
console.log('GOLD receipt resolution: counts, all rows preserved, one share action with all files, canonical caption, directed authenticated terminal reconciliation.');

const {suggestNextRouteName,sameRouteSequence,routeSequenceClaimKey,routeSequenceClaimNames,reserveRouteSequence}=load('lib/operation/next-route-name.ts');
assert.equal(suggestNextRouteName(['Rota 1']),'Rota 2');assert.equal(suggestNextRouteName(['R1','R2']),'R3');assert.equal(suggestNextRouteName(['1','2']),'3');assert.equal(suggestNextRouteName(['A','B']),'C');assert.equal(suggestNextRouteName(['Rota 0','Especial']),'Rota 1');assert(sameRouteSequence('R1','Rota 01'));assert(!sameRouteSequence('A','1'));
const {validatedReceiptPng,receiptPngByteLength}=load('lib/settlement-receipt-presentation.ts');
const valid='data:image/png;base64,'+'A'.repeat(240);const mock=(blank=false)=>({width:864,height:1800,getContext:()=>({getImageData:(_x,y)=>({data:[16,blank?10:y===1?185:15,15,255]})}),toDataURL:()=>valid});
const sample=mock();assert.equal(validatedReceiptPng(sample),valid);assert.equal(sample.width,0);assert.throws(()=>validatedReceiptPng(mock(true)),/conteúdo visual/);assert.equal(receiptPngByteLength('data:image/png;base64,YQ=='),1);
assert(acerto.includes("if(mode==='detailed')await Share.share({title:'Acerto DFL',files:savedUris"));assert(acerto.includes('stat.size!==receiptPngByteLength(item.dataUrl)'));
console.log('IV-R3: bounded canvas, blank image rejection, file-only detailed share and route sequence suggestions');

const rp=load('lib/settlement-receipt-presentation.ts');
assert.throws(()=>rp.receiptDetailHeight(Array.from({length:19},()=>({type:'detail',meta:'x'}))),/limite seguro/);
for(const page of pages)assert(Math.ceil((1340+rp.receiptDetailHeight(page)+84)*rp.RECEIPT_DETAIL_SCALE)<=2000);
assert(!acerto.includes('linhas omitidas na imagem'),'renderer rejects overflow rather than silently omitting records');

assert.notEqual(routeSequenceClaimKey('driver-a','2026-12-11'),routeSequenceClaimKey('driver-b','2026-12-11'));
assert.notEqual(routeSequenceClaimKey('driver-a','2026-12-11'),routeSequenceClaimKey('driver-a','2026-12-12'));
assert.deepEqual(routeSequenceClaimNames(undefined,'driver-a','2026-12-11'),[]);
assert.throws(()=>routeSequenceClaimNames({driverId:'other',day:'2026-12-11',names:['R1']},'driver-a','2026-12-11'),/revisão/);
assert.deepEqual(reserveRouteSequence({requested:'R2',automatic:true,knownNames:['R1'],reserved:[]}),['R2']);
assert.throws(()=>reserveRouteSequence({requested:'Rota 2',automatic:true,knownNames:['R1'],reserved:['R2']}),e=>e.name==='RouteSequenceConflict'&&sameRouteSequence(e.suggestedName,'R3'));
assert.deepEqual(reserveRouteSequence({requested:'Rota 2',automatic:false,knownNames:['R1'],reserved:['R2']}),['R2']);
assert.deepEqual(reserveRouteSequence({requested:'Especial',automatic:false,knownNames:[],reserved:['R2']}),['R2']);
console.log('Route sequence reservation policy: explicit names preserved; automatic races rejected; scope and invalid records verified.');
