'use strict';
// AD07–AD13: ordem soberana do destino, nada de falsa localização e uma memória só do diagnóstico.
const assert=require('assert'),fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module');
const root=path.resolve(__dirname,'..'),cache=new Map(),store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)}};
function load(rel){if(cache.has(rel))return cache.get(rel);const base=path.join(root,rel),file=fs.existsSync(base+'.ts')?base+'.ts':base+'/index.ts';
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const m=new Module(file,module);m.paths=module.paths;cache.set(rel,m.exports);m.require=id=>id.startsWith('@/')?load(id.slice(2)):id.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(file),id))):require(id);m._compile(js,file);cache.set(rel,m.exports);return m.exports;}
const {resolveDestination,destinationNeedsCheck}=load('lib/operation/destination-authority'),{rememberGeoEvidence,geoEvidence}=load('lib/operation/geo-evidence');
const address='Rua dos Ipês, 120, Jardim Quebec',manual='https://maps.app.goo.gl/abc123';
const search='https://www.google.com/maps/search/?api=1&query=Rua%20dos%20Ip%C3%AAs%2C%20120';
const order=(link='')=>({address_string:address,maps_link:link});
// 1) link manual vence tudo, inclusive um diagnóstico automático diferente.
rememberGeoEvidence(address,{kind:'exact',point:{lat:-18.6,lng:-46.5}});
assert.deepStrictEqual([resolveDestination(order(manual)).state,resolveDestination(order(manual)).url],['order',manual]);
// 2) mapa confirmado no mesmo endereço do cliente vence o automático.
assert.strictEqual(resolveDestination(order(),{address,maps_link:manual}).state,'customer');
// 3) automático exato usa as coordenadas.
let d=resolveDestination(order());assert.strictEqual(d.state,'automatic');assert(d.url.endsWith('query=-18.6,-46.5'));assert(!destinationNeedsCheck(d.state));
// Link de pesquisa gravado no pedido ou no cadastro NÃO é localização salva.
store['dfl-geo-evidence-v1']='{}';
for(const view of [resolveDestination(order(search)),resolveDestination(order(),{address,maps_link:search})]){assert.strictEqual(view.state,'search');assert.strictEqual(view.savedLink,'');assert(destinationNeedsCheck(view.state));}
// 4) correspondência aproximada é só sugestão.
rememberGeoEvidence(address,{kind:'approximate',point:{lat:-18.6,lng:-46.5}});assert.strictEqual(resolveDestination(order()).state,'suggested');
// 5) não encontrado: nenhum link é fabricado.
rememberGeoEvidence(address,{kind:'not_found'});d=resolveDestination(order(search));assert.deepStrictEqual([d.state,d.url,d.savedLink],['not_found','','']);
// Diagnóstico de não encontrado vence; o link manual posterior resolve.
assert.strictEqual(resolveDestination(order(manual)).state,'order');
assert.strictEqual(geoEvidence(address,Date.now()+8*86_400_000),null,'diagnóstico vence e é refeito');
assert.strictEqual(geoEvidence('Rua Outra, 1'),null);
// O serviço sem resposta nunca vira "não encontrado".
const geocoding=fs.readFileSync(path.join(root,'lib/store-geocoding.ts'),'utf8');
assert(geocoding.includes("if (answered && !failures.length) rememberGeoEvidence(address, { kind: 'not_found' });"));
assert(/if \(!key\) return null;/.test(geocoding));
// Mensagem ao entregador distingue os estados (mesma autoridade para uma ou várias paradas).
const whatsapp=fs.readFileSync(path.join(root,'lib/whatsapp.ts'),'utf8');
for(const text of ['Endereço não localizado no mapa','Busca pelo endereço (local não confirmado)','Localização a conferir'])assert(whatsapp.includes(text),text);
console.log('AUTORIDADE GEOGRÁFICA: PASS');

// Ficha, conferência e cadastro consomem a mesma autoridade.
const {customerLocationPatch}=load('lib/operation/destination-authority');
const customer={address:'Rua A, 1',addresses:[]};
assert.deepStrictEqual(customerLocationPatch(customer,'Rua A, 1',manual,'n1'),{patch:{maps_link:manual},isNewAddress:false});
assert.strictEqual(customerLocationPatch(customer,'Rua B, 2',manual,'n2').patch.addresses[0].id,'n2','outro endereço do mesmo cliente');
assert.strictEqual(customerLocationPatch(customer,'Rua B, 2',manual,'n2').patch.maps_link,undefined,'não troca o endereço principal');
assert.strictEqual(customerLocationPatch(customer,'Rua A, 1',search,'n3'),null,'pesquisa não é gravada como localização');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');
assert(source('app/entregas/details/page.tsx').includes('<LocationStatusCard'));
const card=source('components/deliveries/LocationStatusCard.tsx');
for(const text of ['Pedir localização ao cliente','Colar link da localização','O endereço original permanece preservado.','Usar somente neste pedido'])assert(card.includes(text),text);
assert(!/wa\.me|sendMessage/.test(card),'pedir localização só copia o texto; nada é enviado sozinho');
const departure=source('components/routes/RouteDepartureChecklist.tsx');
assert(departure.includes('data-route-destinations')&&departure.includes('unresolved>0')&&departure.includes('antes de sair'),'nunca tudo conferido com destino pendente');
console.log('AUTORIDADE GEOGRÁFICA NAS TELAS: PASS');

// AD13: conferência na entrada, sem travar o cadastro, um por vez e com teto.
const evaluation=source('hooks/useDestinationEvaluation.ts');
assert(evaluation.includes('SESSION_LIMIT')&&evaluation.includes("state === 'search'")&&evaluation.includes('navigator.onLine'));
assert(source('components/operation/OperationalNotifications.tsx').includes('useDestinationEvaluation(deliveries)'));
console.log('CONFERÊNCIA NA ENTRADA: PASS');
