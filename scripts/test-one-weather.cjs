'use strict';
// LI02: contrato independente, plano gratuito, chave só no servidor e nada inventado.
const assert=require('assert'),fs=require('fs'),path=require('path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const load=(file,req={})=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>req[id]||{});return m.exports;};
const contract=load('lib/weather/contract.ts'),adapter=load('lib/weather/weatherapi.ts');
const now=Date.parse('2026-12-27T18:00:00-03:00'),sec=now/1000;
// Cenário sintético, só para teste.
const sample={location:{name:'Patos de Minas'},current:{temp_c:24,precip_mm:0,condition:{text:'Parcialmente nublado'}},forecast:{forecastday:[{day:{maxtemp_c:28,mintemp_c:19},hour:[{time_epoch:sec,chance_of_rain:30,temp_c:24},{time_epoch:sec+3600,chance_of_rain:80,temp_c:23},{time_epoch:sec-7200,chance_of_rain:99,temp_c:25}]}]}};
const report=adapter.parseWeatherApi(sample,now);
assert.equal(report.tempC,24);assert.equal(report.hours.length,3);
assert.deepEqual(contract.nextHours(report,now).map(h=>h.rainChance),[30,80],'hora passada não entra');
assert.equal(contract.rainOutlook(report,now).headline,'Prepare sua operação para a chuva');
assert.equal(contract.rainOutlook({...report,hours:[{at:now,rainChance:20,tempC:20}]},now),null,'sem chuva relevante, silêncio');
assert.equal(adapter.parseWeatherApi({location:{name:'X'},current:{}},now),null,'sem temperatura não vira zero');
assert.equal(adapter.parseWeatherApi({error:{code:2007}},now),null);
const adapterSource=read('lib/weather/weatherapi.ts'),route=read('app/api/weather/route.ts')+read('lib/weather/server.ts'),card=read('components/home/WeatherCard.tsx');
assert(adapterSource.includes("days: '3'")&&adapterSource.includes("alerts: 'no'")&&!/history\.json|future\.json|marine/.test(adapterSource),'só recursos do plano gratuito');
for(const client of [card,read('lib/weather/contract.ts')])assert(!/WEATHER_API_KEY|api\.weatherapi\.com/.test(client),'chave e fornecedor só no servidor');
assert(!/NEXT_PUBLIC_WEATHER/.test(route+adapterSource+card));
assert(route.includes('isSuperadminUid')&&route.includes('MONTHLY_CEILING')&&route.includes("status: 'not_configured'")&&route.includes("WEATHER_HISTORY_ENABLED === '1'"));
assert(card.includes('report.source')&&card.includes('Previsão sujeita a alterações'),'atribuição e ressalva visíveis');
assert(!/updateStoreSettings|updateRoute|updateDelivery/.test(card),'a previsão nunca altera a operação');
assert(card.includes("Capacitor.isNativePlatform() ? origin : ''"),'na web, o próprio servidor do ambiente responde (a HML nunca consulta a produção)');
// GP03: validade pelo tempo decorrido, mesmo sem resposta nova.
const fresh={...report,fetchedAt:now};
assert.equal(contract.weatherFreshness(fresh,false,now+10*60000),'current');
assert.equal(contract.weatherFreshness(fresh,true,now+60000),'outdated','falha marca a leitura');
assert.equal(contract.weatherFreshness(fresh,false,now+41*60000),'outdated','envelhece sozinha');
assert.equal(contract.weatherFreshness(fresh,false,now+3*3600000),'expired');
assert(card.includes('weatherFreshness(')&&card.includes("data-weather-card=\"expired\"")&&card.includes("data-weather-card=\"unavailable\""));

// GP02: aparelhos simultâneos gastam uma única consulta; falha não vira laço.
(async()=>{
  const docs=new Map();let calls=0,queue=Promise.resolve(),fail=false;
  const ref=id=>({id,async get(){return {data:()=>docs.get(id)};},async set(value,options){docs.set(id,options?.merge?{...docs.get(id),...value}:value);}});
  const adminDb={collection:()=>({doc:ref}),runTransaction(work){const run=queue.then(()=>work({get:r=>r.get(),set:(r,v,o)=>r.set(v,o)}));queue=run.catch(()=>{});return run;}};
  const server=(db,fetcher)=>load('lib/weather/server.ts',{'@/lib/integration/server/admin':{adminDb:db},'@/lib/weather/contract':contract,'@/lib/operation-region':load('lib/operation-region.ts'),'@/lib/weather/weatherapi':{fetchWeatherApi:fetcher}});
  const live=load('app/api/weather/route.ts',{
    'next/server':{NextResponse:{json:(body,init)=>({body,status:init?.status||200})}},
    '@/lib/access/roles':{isSuperadminUid:()=>true},
    '@/lib/integration/server/admin':{adminDb,adminAuth:{verifyIdToken:async()=>({uid:'owner'})}},
    '@/lib/weather/contract':contract,
    '@/lib/weather/server':server(adminDb,async()=>{calls+=1;await new Promise(done=>setTimeout(done,10));return fail?null:{...report,fetchedAt:Date.now()};}),
  });
  process.env.WEATHER_API_KEY='sintetica';
  const request=()=>({headers:{get:name=>name==='authorization'?'Bearer t':''},nextUrl:{searchParams:new URLSearchParams('city=Patos de Minas&uf=MG')}});
  const answers=await Promise.all([1,2,3,4].map(()=>live.GET(request())));
  assert.equal(calls,1,'uma consulta para quatro aparelhos');
  assert.equal(answers.filter(a=>a.body.status==='ok').length,1);
  assert.equal((await live.GET(request())).body.status,'ok','depois, todos leem o cache');assert.equal(calls,1);
  docs.clear();fail=true;calls=0;
  await live.GET(request());await live.GET(request());
  assert.equal(calls,1,'falha do fornecedor espera antes de repetir');
  // R19: atualização, indisponibilidade e recuperação com o relógio controlado.
  {
    const realNow=Date.now;let clock=realNow();Date.now=()=>clock;const minutes=value=>{clock+=value*60_000;};
    try{
      const get=async()=>(await live.GET(request())).body;
      docs.clear();fail=false;calls=0;
      const first=await get();assert.equal(first.status,'ok');assert.equal(first.stale,false);
      minutes(19);assert.equal((await get()).report.fetchedAt,first.report.fetchedAt);assert.equal(calls,1,'dentro de 20 min usa o cache');
      minutes(2);const updated=await get();assert.equal(calls,2,'passados 20 min consulta de novo');assert(updated.report.fetchedAt>first.report.fetchedAt);
      fail=true;minutes(25);const kept=await get();assert.equal(kept.status,'ok');assert.equal(kept.stale,true,'sem fornecedor, a última leitura segue marcada como antiga');assert.equal(kept.report.fetchedAt,updated.report.fetchedAt);
      const spent=calls;minutes(1);await get();assert.equal(calls,spent,'não insiste antes de 2 min');
      minutes(3*60);assert.equal((await get()).status,'unavailable','leitura com mais de 3 horas não é mostrada');
      fail=false;minutes(3);const back=await get();assert.equal(back.status,'ok');assert.equal(back.stale,false,'volta sozinha quando o fornecedor responde');assert(back.report.fetchedAt>updated.report.fetchedAt);
    }finally{Date.now=realNow;}
  }
  // Conta de teste: só na homologação, autenticada, na lista e não revogada.
  const revoked=new Set();let principal='museTester0001';
  const guarded=load('app/api/weather/route.ts',{
    'next/server':{NextResponse:{json:(body,init)=>({body,status:init?.status||200})}},
    '@/lib/access/roles':{isSuperadminUid:uid=>uid==='owner'},
    '@/lib/integration/server/admin':{adminApp:{options:{}},adminDb:{collection:name=>({doc:id=>name==='hml_revoked_uids'?{get:async()=>({exists:revoked.has(id)})}:ref(id)}),runTransaction:adminDb.runTransaction.bind(adminDb)},adminAuth:{verifyIdToken:async()=>({uid:principal})}},
    '@/lib/tracking/hml/policy':load('lib/tracking/hml/policy.ts'),
    '@/lib/weather/contract':contract,
    '@/lib/weather/server':server({collection:()=>({doc:ref}),runTransaction:adminDb.runTransaction.bind(adminDb)},async()=>({...report,fetchedAt:Date.now()})),
  });
  fail=false;docs.clear();
  const hml={DFL_HML_TRACKING_ENABLED:'1',DFL_TRACKING_TENANT_ID:'DFL_HML_A',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance',DFL_TRACKING_HML_OWNER_OPT_IN:'1',DFL_TRACKING_HML_TESTER_UIDS:'museTester0001',FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}'};
  const status=async()=>(await guarded.GET(request())).status;
  assert.equal(await status(),401,'produção: conta de teste não lê');
  Object.assign(process.env,hml);
  assert.equal(await status(),200,'homologação: conta autorizada lê');
  assert.equal((await guarded.GET({...request(),headers:{get:()=>''}})).status,401,'sem sessão não há acesso público');
  principal='foraDaLista001';assert.equal(await status(),401,'fora da lista não lê');
  principal='museTester0001';revoked.add(principal);assert.equal(await status(),401,'revogada não lê');revoked.clear();
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON='{"project_id":"dfl-painel"}';assert.equal(await status(),401,'credencial produtiva fecha o gate');
  for(const key of Object.keys(hml))delete process.env[key];
  principal='owner';assert.equal(await status(),200,'proprietário continua lendo');
  // Chuva no próximo expediente: só dentro da janela, só acima do limite e nunca com leitura vencida.
{const r={...report,fetchedAt:now};assert.equal(contract.shiftRainChance(r,false,now+3600000,now+3*3600000,now),80);
assert.equal(contract.shiftRainChance(r,false,now+30*86400000,now+31*86400000,now),null);
assert.equal(contract.shiftRainChance(r,false,now,now+3*3600000,now+4*3600000),null);}
// Coletor (VPS) e Site: mesmo cache, sem chave exposta e sem consulta nova pela porta pública.
assert(read('app/api/integration/worker/route.ts').includes("stage('weather', collectStoreWeather)"));
const open=read('app/api/public/weather/route.ts');assert(open.includes('cachedWeather(')&&!/WEATHER_API_KEY|sharedWeather|fetchWeatherApi/.test(open));
console.log('METEOROLOGIA: PASS');
})().catch(error=>{console.error(error);process.exit(1);});
