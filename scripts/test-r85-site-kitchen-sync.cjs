/** R85: canonical Site identity, kitchen/pickup routing, tracking and no cross-source leak. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const source=read('lib/integration/site-order.ts');
const start=source.indexOf('const safeIdPart =');
const end=source.indexOf('\n}',source.indexOf('export function isSiteDeliveryId('))+2;
assert.ok(start>=0&&end>start);
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};new Function('module','exports',code)(m,m.exports);
const {siteDeliveryId,isSiteDeliveryId}=m.exports;
for(const id of ['test-site-order-001','site_'+'a'.repeat(40),'order with space','id/with/path','id%20literal']){
 const key=siteDeliveryId(id);assert.ok(isSiteDeliveryId(key),key);
}
for(const id of ['',null,'dfl-12345678-1234-1234','site-order-v1__','site-order-v1__%','site-order-v1__%20','site-order-v1__a/b','site-order-v1__'+'a'.repeat(1400)])assert.equal(isSiteDeliveryId(id),false,String(id).slice(0,50));
const client=read('lib/integration/client/r76KitchenKick.ts');
assert.equal((client.match(/if\(!isSiteDeliveryId\(deliveryId\)\)/g)||[]).length,2,'both Site kicks use imported identity');
assert.match(client,/kickR76KitchenStage[\s\S]+?\^dfl-/,'manual path retains native ID guard');
for(const p of ['app/api/integration/site-kitchen-sync/route.ts','app/api/integration/site-pickup-sync/route.ts']){
 const r=read(p);assert.match(r,/isSiteDeliveryId\(/);assert.match(r,/siteDeliveryId\(/);assert.match(r,/verifyIdToken/);assert.match(r,/isSuperadminUid/);
}
const detail=read('app/entregas/details/page.tsx');
assert.ok(!detail.includes("(delivery.source_system !== 'dfl_site' || mode === 'delivery') &&"),'Site pickup preparation available');
assert.match(detail,/kickSiteKitchenStage\(delivery.id,step\)/);
for(const path of ['app/entregas/page.tsx','app/entregas/details/page.tsx'])assert.match(read(path),/: fulfillmentOperationalLabel\(delivery\)/,'canonical mode '+path);
const auto=read('lib/tracking/manualTrackingAuto.ts'),pickup=read('app/api/integration/manual-pickup/route.ts');
assert.match(auto,/planManualPickup\(/);assert.match(auto,/manualPickupRecipientAccess\(process.env,plan.phone\)/);
assert.match(pickup,/body.action==='created' && output.status==='queued'/);assert.match(pickup,/sendManualTrackingInitial\(body.deliveryId,ownerUid\)/);
console.log('R85 Site kitchen/pickup identity and tracking contracts OK; no external services.');
