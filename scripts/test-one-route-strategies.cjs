/** RT04: caso do dono reconstruído com pontos sintéticos nas mesmas distâncias (sem dado de cliente). */
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const load=(file,deps)=>{const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(n=>{if(n in deps)return deps[n];throw new Error('dependência '+n)},mod,mod.exports);return mod.exports;};
const distanceMeters=(a,b)=>{const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2),y=Math.sin((b.lng-a.lng)*r/2);return 12742000*Math.asin(Math.sqrt(x*x+Math.cos(a.lat*r)*Math.cos(b.lat*r)*y*y));};
const {planRouteStrategies:plan,sequenceMetrics,geometricMatrix}=load('lib/operation/route-strategies.ts',{'@/lib/maps':{distanceMeters}});
const at=(metersNorth,metersEast=0)=>({lat:-18.6+metersNorth/111195,lng:-46.5+metersEast/(111195*Math.cos(18.6*Math.PI/180))});
const origin=at(0),stops=[['sorriso',at(-675)],['serra',at(8200,300)],['quebec',at(115)]].map(([id,point])=>({delivery:{id},point}));
const current=stops.map(s=>({id:s.delivery.id,fixed:false,orders:1}));
const matrix=geometricMatrix(origin,stops);
const result=plan(matrix,current);
assert.deepEqual(result.earliest,['quebec','sorriso','serra'],'próximas primeiro');
assert.equal(result.recommended,'earliest');
const a=sequenceMetrics(matrix,result.shortest),b=sequenceMetrics(matrix,result.earliest);
assert.ok(a.total<=b.total+1,'menor percurso nunca é maior');
assert.ok(b.meanArrival<sequenceMetrics(matrix,['sorriso','serra','quebec']).meanArrival/2,'espera média cai');
// Matriz viária direcional em que passar no Quebec na volta é um pouco mais curto: ainda assim compensa entregar antes.
const road={ids:['sorriso','serra','quebec'],distances:[[0,900,9800,700],[900,0,9600,1100],[9900,9700,0,9800],[150,600,9700,0]]};
const byRoad=plan(road,current);
assert.equal(byRoad.shortest[byRoad.shortest.length-1],'quebec','só distância deixa o mais próximo por último');
assert.equal(byRoad.earliest[0],'quebec');assert.equal(byRoad.recommended,'earliest');
// Fixadas e urgentes não saem do lugar.
const pinned=plan(matrix,current.map(s=>s.id==='serra'?{...s,fixed:true}:s));
assert.equal(pinned.shortest[1],'serra');assert.equal(pinned.earliest[1],'serra');
// Se adiantar alonga demais, recomenda o menor percurso.
const far={ids:['a','b'],distances:[[0,1000,5000],[20000,0,5000],[5000,5000,0]]};
assert.equal(plan(far,[{id:'a',fixed:false,orders:1},{id:'b',fixed:false,orders:1}]).recommended,'shortest');
assert.equal(geometricMatrix(origin,[{delivery:{id:'x'},point:null}]),null,'sem localização não há comparação');
assert.equal(plan(null,current),null);
// Tela: confirmação explícita, sem trava em massa e painel compacto.
const sheet=fs.readFileSync('components/home/RouteSequenceSheet.tsx','utf8'),acc=fs.readFileSync('components/home/RouteAccordion.tsx','utf8');
for(const text of ['Ligeiro · organização','Manter ordem atual','em linha reta','do ponto anterior','Como o percurso é calculado','Retorno à loja'])assert.ok(sheet.includes(text),text);
for(const text of ['Organizar paradas','Analisar sequência','Ver detalhes da rota','Abrir trajeto'])assert.ok(acc.includes(text),text);
assert.ok(!fs.readFileSync('components/home/RouteSequenceAdvisor.tsx','utf8').includes('order_locked: true'));
console.log('ONE route strategies PASS');
