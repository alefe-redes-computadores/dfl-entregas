'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),m={exports:{}};
new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(root,'lib/operation/weekday-movement.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,()=>({isCancelledSiteDelivery:item=>item.site_order_status==='cancelado'}));
const {weekdayMovement:read}=m.exports;
const now=Date.parse('2026-12-27T13:00:00Z'); // domingo, 10h em São Paulo
const at=(weeks,hour)=>new Date(Date.parse(`2026-12-27T${String(hour).padStart(2,'0')}:10:00-03:00`)-weeks*7*86400000).toISOString();
const orders=[];
for(let week=1;week<=4;week++)for(const hour of [19,20,21,21,21,22])orders.push({created_at:at(week,hour)});
const result=read(orders,now);
assert.equal(result.peakHour,21);assert.equal(result.days,4);assert.equal(result.orders,24);assert.equal(result.weekday,0);
assert.deepEqual(result.hours,[{hour:19,count:4},{hour:20,count:4},{hour:21,count:12},{hour:22,count:4}]);
assert.equal(read(orders.slice(0,18),now),null,'três domingos não bastam');
assert.equal(read(orders.map(o=>({...o,exclude_from_reports:true})),now),null);
assert.equal(read(orders.map(o=>({created_at:new Date(Date.parse(o.created_at)+86400000).toISOString()})),now),null,'outro dia da semana não conta');
console.log('ANTES DE ABRIR: PASS');
