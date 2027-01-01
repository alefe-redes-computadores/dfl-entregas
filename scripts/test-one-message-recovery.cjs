/** MSG01–MSG09: pedido sem telefone, telefone e autorização depois, recuperação conferida e autorizada na ficha. */
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const load=(file,deps)=>{const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(id=>{if(id in deps)return deps[id];throw Error('dep '+id);},mod,mod.exports);return mod.exports;};
const phoneLib={explicitBrazilPhone:v=>/\d{10,}/.test(String(v||'').replace(/\D/g,''))?String(v):''};
const {botRecoveryStages}=load('lib/integration/botRecoveryPolicy.ts',{'@/lib/phone':phoneLib,'./manualNextStopPolicy':{planManualNextStopTransition:()=>null}});
const now=Date.parse('2026-12-25T18:00:00Z'),iso=m=>new Date(now-m*60000).toISOString();
const base={id:'dfl-123456789012-msg',origin:'loja',fulfillment_mode:'delivery',created_at:iso(90),route_id:'r',phone:''};
const route={id:'r',status:'aberta',started_at:iso(10)};
assert.deepEqual(botRecoveryStages(base,route,[base],now),[],'sem telefone nada é oferecido');
const fixed={...base,phone:'(34) 99999-0000'};
const stages=botRecoveryStages(fixed,route,[fixed],now).map(s=>s.eventType);
assert.deepEqual(stages,['delivery.started'],'só o estado atual: avisos antigos incompatíveis não voltam');
assert.deepEqual(botRecoveryStages({...fixed,completed:true,completed_at:iso(2)},route,[fixed],now).map(s=>s.eventType),['delivery.completed']);
assert.deepEqual(botRecoveryStages({...fixed,external_order_id:'x'},route,[fixed],now),[],'pedido do Site tem recuperação própria');

// Cada falha do servidor tem explicação própria; nenhuma é apresentada como "nada a enviar".
let reply;
global.fetch=async()=>{if(reply==='network')throw Error('offline');return {ok:reply.status===200,json:async()=>reply.body};};
const kick=load('lib/integration/client/manualMessagingKick.ts',{'@/lib/native/client-credentials':{clientCredentials:()=>'omit'},'@capacitor/core':{Capacitor:{isNativePlatform:()=>false}},'@/lib/firebase':{auth:{currentUser:{getIdToken:async()=>'t'}}}});
(async()=>{
 const run=async value=>{reply=value;return kick.reviewBotRecovery(base.id);};
 assert.equal((await run({status:200,body:{ok:true,status:'off'}})).state,'off');
 assert.equal((await run({status:503,body:{ok:false,status:'review_required'}})).state,'server');
 assert.equal((await run('network')).state,'network');
 assert.equal((await run({status:200,body:{ok:true,status:'skipped',reason:'invalid_phone'}})).state,'skipped');
 assert.equal((await run({status:200,body:{ok:true,status:'reviewed',stages:[]}})).state,'reviewed');
 for(const state of ['off','server','network','skipped'])assert.ok(kick.recoveryReviewExplanation({state}).detail.length>20,state);

 const card=fs.readFileSync('components/messaging/MessageRecoveryCard.tsx','utf8');
 assert.ok(!card.includes('useEffect'),'recuperação nunca consulta nem envia sozinha');
 assert.ok(card.includes("if (!/^bot-v1-[A-Za-z0-9_-]{16,100}$/.test(revision))"),'revisão existente é reaproveitada para não duplicar');
 assert.ok(card.includes('Autorizar envio')&&card.includes('Resultado desconhecido'));
 const panel=fs.readFileSync('components/messaging/OrderCommunicationPanel.tsx','utf8');
 assert.ok(panel.includes('<MessageRecoveryCard')&&panel.includes('Tentar novamente')&&panel.includes('Pedido e autorização preservados.'));
 // V14: cliente e integração separados; envio sem confirmação não ganha botão de reenvio.
 assert.ok(panel.includes('role="tablist"')&&panel.includes("'Integração'")&&panel.includes('Não dá para confirmar que esta mensagem chegou'));
 assert.ok(!panel.includes('kickBotRecovery'),'reenvio só pela revisão do servidor');
 // V15: a baixa automática só aparece enquanto explica o saldo atual.
 const deduction=fs.readFileSync('components/stock/AutomaticDeductionCard.tsx','utf8');
 assert.ok(deduction.includes('latest.balance_after === product.current_quantity')&&deduction.includes('isBeverageAutoReceipt'));
 console.log('ONE message recovery PASS');
})().catch(error=>{console.error(error);process.exit(1);});
