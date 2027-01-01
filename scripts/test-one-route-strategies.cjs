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
const sheet=fs.readFileSync('components/routes/RouteSequenceSheet.tsx','utf8')+fs.readFileSync('components/routes/RouteSequenceLine.tsx','utf8'),acc=[((f)=>fs.readFileSync(f,'utf8'))('components/home/RouteAccordion.tsx'),((f)=>fs.readFileSync(f,'utf8'))('hooks/useRouteOrganizer.tsx'),((f)=>fs.readFileSync(f,'utf8'))('components/routes/RouteToolsPanel.tsx')].join('\n');
for(const text of ['Organizar entregas','Com Ligeiro','Manual','Restaurar prévia','Manter ordem atual','em linha reta','do ponto anterior','Como o percurso é calculado','Retorno à loja'])assert.ok(sheet.includes(text),text);
for(const text of ['Organizar entregas','Analisar sequência','Ver detalhes da rota','Abrir trajeto'])assert.ok(acc.includes(text),text);
assert.ok(!fs.readFileSync('components/home/RouteSequenceAdvisor.tsx','utf8').includes('order_locked: true'));
// RT02: abrir o modo manual não consulta nada fora do aparelho.
const manual=acc.slice(acc.indexOf('const openManual'),acc.indexOf('const buildOptimizerPreview'));
assert.ok(manual.length>200&&!/geocode|fetchRoadMatrix|getCurrentOrigin|requestDeviceLocation|await/.test(manual),'manual sem consulta externa');
assert.ok(acc.includes("order_source: optimizerEdited || mode === 'manual' ? 'manual' : 'smart'"),'ordem manual fica registrada como manual');
assert.ok(sheet.includes('<RouteSequenceLine'),'sequência numerada compartilhada');
// RT03: com tempo viário, "mais cedo" compara tempo e não distância.
const timed={ids:['perto','longe'],distances:[[0,1000,1200],[1000,0,500],[1200,500,0]],times:[[0,900,60],[900,0,60],[60,60,0]]};
assert.equal(plan(timed,[{id:'perto',fixed:false,orders:1},{id:'longe',fixed:false,orders:1}]).earliest[0],'longe','menor espera em minutos vence a distância');
assert.ok(fs.readFileSync('app/rotas/details/page.tsx','utf8').includes('<RouteOrganizeEntry'),'Detalhes usa a mesma organização');
// RT06: cenários geográficos sintéticos em torno de Patos de Minas (pontos inventados, nenhum endereço real).
const scenarios={
 'bairros em lados opostos':[[1800,0],[-1800,0],[1900,200],[-1900,-200]],
 'mesmo prédio e um distante':[[400,400],[400,400],[5200,-900]],
 'leque em quatro direções':[[2500,0],[0,2500],[-2500,0],[0,-2500]],
 'corredor em linha':[[3000,0],[1000,0],[4000,0],[2000,0]],
 'distrito afastado':[[600,100],[14000,7000],[700,-200],[900,300]],
};
let seed=2026;const next=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
for(let n=0;n<40;n++)scenarios['sorteado '+n]=Array.from({length:3+n%5},()=>[Math.round(next()*8000-4000),Math.round(next()*8000-4000)]);
for(const [name,points] of Object.entries(scenarios)){
 const list=points.map(([north,east],i)=>({delivery:{id:'p'+i},point:at(north,east)}));
 const order=list.map(s=>({id:s.delivery.id,fixed:false,orders:1})),m=geometricMatrix(origin,list),r=plan(m,order);
 for(const key of ['shortest','earliest'])assert.deepEqual([...r[key]].sort(),order.map(o=>o.id).sort(),name+': nenhuma parada some ou duplica');
 assert.ok(sequenceMetrics(m,r.shortest).total<=sequenceMetrics(m,order.map(o=>o.id)).total+1,name+': menor percurso não piora a ordem atual');
 assert.ok(sequenceMetrics(m,r.earliest).meanArrival<=sequenceMetrics(m,r.shortest).meanArrival+1,name+': próximas primeiro não aumenta a espera média');
 const locked=plan(m,order.map((o,i)=>i===order.length-1?{...o,fixed:true}:o));
 for(const key of ['shortest','earliest'])assert.equal(locked[key][order.length-1],order[order.length-1].id,name+': parada fixada não se move');
}
console.log('ONE route strategies PASS');

// UX-RES-03: the same preview footer reserves the larger native/CSS bottom inset (not both).
assert(fs.readFileSync('components/routes/RouteSequenceSheet.tsx','utf8').includes('max(var(--dfl-safe-bottom),var(--dfl-native-navigation-fallback))'));
assert(fs.readFileSync('app/globals.css','utf8').includes("html[data-dfl-platform='android'] { --dfl-native-navigation-fallback: 48px; }"));
