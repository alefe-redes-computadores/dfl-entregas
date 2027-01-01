'use strict';
const real=(file)=>{const path=require('node:path'),m={exports:{}};const at=(n)=>n.startsWith('@/')?n.slice(2):path.join(path.dirname(file),n);new Function('module','exports','require',require('typescript').transpileModule(require('node:fs').readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports,(n)=>n.startsWith('.')||n.startsWith('@/')?real(at(n)+'.ts'):require(n));return m.exports;};
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const crypto=require('node:crypto');
function load(path, env={}, extras='', supplied={}) {
  const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{
    fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText+'\n'+extras;
  const exports={};
  // Transporte ao Site fica fora deste teste: qualquer chamada real é erro.
  const imports={'@/lib/environment-isolation':(()=>{const load=(file,deps={})=>{const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(x=>deps[x],m,m.exports,{env:{}});return m.exports;};return load('lib/environment-isolation.ts',{'@/lib/app-variant':load('lib/app-variant.ts')});})(),'server-only':{},'node:crypto':crypto,'./admin':{adminDb:{}},'@/lib/integration/server/siteFetch':{siteFetch:()=>{throw Error('R52: teste sem rede');}},...supplied};
  const context={exports,require(name){if(Object.hasOwn(imports,name))return imports[name];if(require('./helpers/new-modules.cjs')[name])return require('./helpers/new-modules.cjs')[name];if(name==='@/lib/operation-region')return require('./helpers/region.cjs')[name];if(/^\.\.\/manual\w+Policy$/.test(name))return real('lib/integration/'+name.slice(3)+'.ts');throw Error('R52 unexpected import '+name+' at '+path);},process:{env},Date,Number,String,Math,Map,Set,JSON,RegExp,URL,AbortController,setTimeout,clearTimeout,console};
  vm.runInNewContext(code,context,{filename:path});
  return exports;
}
const policy=load('lib/integration/manualMessagingPolicy.ts',{},'',{'../phone':load('lib/phone.ts')});
const pilot='5534999999999';
const env={DFL_MANUAL_OWNER_PILOT_ENABLED:'true',DFL_MANUAL_MESSAGING_SCOPE:'canary',DFL_MANUAL_MESSAGING_ENABLED:'true',DFL_MANUAL_MESSAGING_KILL_SWITCH:'false',DFL_MANUAL_NEXT_STOP_ENABLED:'true',DFL_MANUAL_NEXT_STOP_KILL_SWITCH:'false',DFL_MANUAL_NEXT_STOP_SCOPE:'canary',DFL_MESSAGING_PILOT_PHONE_E164:pilot};
const time=new Date().toISOString();
const base={id:'dfl-12345678-1234-1234-1234-123456789abc',source_system:undefined,origin:'loja',phone:pilot,customer_name:'Titular piloto',fulfillment_mode:'delivery',address_string:'Rua Nova, 100',developer_test:true,owner_order_context:'owner_test',exclude_from_reports:true,notify_whatsapp:true,manual_messaging_opt_in_v1:true,created_at:time,createdAt:time,completed:false};
const before=policy.planManualMessage({delivery:base,reason:'created'});
assert.equal(before.eligible,false,'política pura continua negando DEV');
function messaging(e){return load('lib/integration/server/manualMessaging.ts',e,'exports.__R52_ownerPilot=ownerPilot;exports.__R52_plan=plannedManualMessage;',{'../manualMessagingPolicy':policy});}
function next(e){return load('lib/integration/server/manualNextStop.ts',e,'exports.__R52_auth=authorizedCandidate;exports.__R52_enabled=enabled;',{'../manualMessagingPolicy':policy,'../manualNextStopPolicy':{planManualNextStopTransition(){return null}}});}
const s=messaging(env),n=next(env);
assert.equal(s.__R52_ownerPilot(base),true,'exceção somente para titular explicitamente autorizado');
assert.equal(s.__R52_plan(base,'created').eligible,true,'cadastro titular piloto elegível com gate');
assert.equal(n.__R52_auth(base,pilot),true,'próxima parada titular piloto elegível com gate');
for(const [reason,over] of [
 ['flag OFF',{}],['outro escopo',{DFL_MANUAL_MESSAGING_SCOPE:'consented_customers'}],
 ['outro telefone',{DFL_MESSAGING_PILOT_PHONE_E164:'5534998888888'}],
 ['kill switch',{DFL_MANUAL_MESSAGING_KILL_SWITCH:'true'}]
]) {
  const e=reason==='flag OFF'?{...env,DFL_MANUAL_OWNER_PILOT_ENABLED:'false'}:{...env,...over};
  assert.equal(messaging(e).__R52_plan(base,'created').eligible,false,reason+' cadastro negado');
  const nextState=next(e);
  if(reason==='kill switch') assert.equal(nextState.__R52_enabled(),false,reason+' desliga toda próxima parada');
  else assert.equal(nextState.__R52_auth(base,e.DFL_MESSAGING_PILOT_PHONE_E164),false,reason+' próxima parada negada');
}
for(const [reason,over] of [
 ['sem consentimento',{notify_whatsapp:false}],
 ['opt-in incompleto',{manual_messaging_opt_in_v1:false}],
 ['origem marketplace',{origin:'ifood'}],
 ['pedido Site',{source_system:'dfl_site'}],
 ['externo',{external_order_id:'123'}],
 ['não é DEV',{developer_test:false}],
 ['contexto provisório',{owner_order_context:'owner_provisional'}],
 ['retirada',{fulfillment_mode:'pickup'}],
 ['outro destinatário',{phone:'5534988888888'}]
]) {
  assert.equal(s.__R52_plan({...base,...over},'created').eligible,false,reason+' cadastro negado');
  assert.equal(n.__R52_auth({...base,...over},pilot),false,reason+' próxima parada negada');
}
const a=load('lib/operational-address.ts');
const best=a.bestOperationalAddress('Rua Nova, 100 - Bairro Novo','Rua Antiga, 999 - Bairro Antigo');
assert.match(best,/Rua Nova/,'snapshot sempre prevalece');
assert.doesNotMatch(best,/Rua Antiga/,'não mostra endereço principal antigo');
const compact=a.compactAddressForCard('Rua Nova, 100','Rua Antiga, 999','Bairro Antigo');
assert.match(compact,/Rua Nova/,'cartão usa destino específico');
assert.doesNotMatch(compact,/Bairro Antigo/,'bairro do cliente não contamina outro destino');
const card=fs.readFileSync('components/home/DeliveryCard.tsx','utf8');
assert.match(card,/!delivery\.address_string\?\.trim\(\) \? customer\?\.maps_link : ''/,'Maps padrão apenas sem endereço do pedido');
const form=fs.readFileSync('app/entregas/nova/page.tsx','utf8');
assert.match(form,/setMapsLink\(locationPin\.linkFor\(next\)\)/,'troca de destino revalida a geolocalização pelo endereço em que foi obtida');
assert.equal(a.sameAddressPinAnchor('Rua Plutão, 8 - Jardim Peluzzo','Rua Plutão, 8 - Jardim Andrades'),true,'corrigir bairro mantém pin do mesmo número');
assert.equal(a.sameAddressPinAnchor('Rua Plutão, 8 - Jardim Peluzzo','Rua Plutão, 18 - Jardim Andrades'),false,'outro número invalida pin');
assert.equal(a.sameAddressPinAnchor('Rua Plutão, 8','Rua Marte, 8'),false,'outra rua invalida pin');
assert.equal(a.sameAddressPinAnchor('Rua 15','Rua 15 - Jardim Quebec'),false,'rua sem número não prova destino');
assert.match(fs.readFileSync('app/entregas/editar/page.tsx','utf8'),/setMapsLink\(locationPin\.linkFor\(next\)\)/,'editar usa a mesma guarda');
const resolved=real('lib/operation/resolved-location.ts');
const pinned={address:'Rua Plutão, 8 - Jardim Peluzzo',link:'https://www.google.com/maps/search/?api=1&query=-18.5,-46.5'};
assert.equal(resolved.linkForAddress(pinned,'Rua Plutão, 18 - Jardim Peluzzo'),'','outro número descarta o ponto');
assert.equal(resolved.linkForAddress(pinned,'Rua Marte, 8 - Jardim Peluzzo'),'','outra rua descarta o ponto');
assert.equal(resolved.linkForAddress(pinned,'Rua Plutão, 8 - Jardim Andrades'),pinned.link,'corrigir bairro conserva o ponto');
assert.match(form,/sameStopSource && !isCancelledSiteDelivery\(sameStopSource\) && sameCustomerAddress\(sameStopSource\.address_string,cleanStreet\)/,'não reutiliza parada com outro endereço nem de pedido cancelado');
const kick=fs.readFileSync('lib/integration/client/manualMessagingKick.ts','utf8');
assert.match(kick,/controller\.abort\(\),16000/,'timeout do cliente acompanha o backend');
const route=fs.readFileSync('app/api/integration/route-kick/route.ts','utf8');
assert.match(route,/\[integration\/manual-canary\]/,'diagnóstico seguro em logs');
// R52 R2: os fallbacks `off` nao possuem `reason`, portanto estreitar a union.
assert.match(route,/['"]reason['"] in manualMessaging/,'razão tipada apenas quando existe no retorno manual');
assert.match(route,/['"]reason['"] in manualNextStop/,'razão tipada apenas quando existe no retorno próxima parada');
assert.doesNotMatch(route,/console\.info\('\[integration\/manual-canary\]'[^;]*customer_phone/,'sem telefone no log da ponte');
console.log('R52: 30+ verificações de piloto DEV restrito, consentimento, snapshots, Maps e auditoria OK');
