'use strict';
// R15 (D01–D03): cartão após a reentrada, mensagem adaptada ao que o cliente enviou e painel de condições.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.join(__dirname,'..');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(request,...rest){return resolve.call(this,request.startsWith('@/')?path.join(root,request.slice(2)):request,...rest);};
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {redeliveryCardNote}=require(path.join(root,'lib/operation/redelivery-card.ts'));
const {redeliveryMessage}=require(path.join(root,'lib/operation/redelivery-message.ts'));
const at='2026-12-27T12:00:00.000Z';
const request=extra=>({attempt_id:'t1',version:0,requested_at:at,status:'confirmed',fee_cents:null,fee_state:'none',channel:'whatsapp',...extra});
const back={id:'x',origin:'loja',order_id:'1234',customer_name:'João Silva',route_id:'r',delivery_attempts:[{id:'t1',at}],return_to_store:{attempt_id:'t1',route_id:'r',at}};
const resent={...back,return_to_store:null,redispatch:{after_attempt_id:'t1',at}};

// Cartão: só depois da reentrada, sem prometer o que não existe.
assert.equal(redeliveryCardNote(back,false),null,'devolvido ainda está na loja');
assert.equal(redeliveryCardNote({...resent,completed:true},true),null);
assert.deepEqual(redeliveryCardNote(resent,false),{title:'2ª tentativa · aguardando saída',location:false,reference:'',feeCents:0,feeLabel:'none'});
const located=redeliveryCardNote({...resent,redelivery_request:request({location:{lat:-18.5,lng:-46.5},fee_cents:500,fee_state:'accepted'})},true);
assert.equal(located.title,'2ª tentativa · na rua');assert.equal(located.location,true);assert.deepEqual([located.feeCents,located.feeLabel],[500,'due']);
const paid=redeliveryCardNote({...resent,redelivery_request:request({fee_cents:500,fee_state:'accepted'}),redelivery_fee_receipts:[{attempt_id:'t1',amount_cents:500,received_at:at}]},true);
assert.equal(paid.feeLabel,'paid','taxa recebida não é cobrada de novo');
assert.equal(redeliveryCardNote({...resent,redelivery_request:request({attempt_id:'outra',reference:'x'})},true).reference,'','pedido de outra tentativa não vale');

// Três cenários de mensagem (OI43–OI45).
const say=extra=>redeliveryMessage({...back,redelivery_request:request(extra),...(extra.history?{maps_link:'https://maps/novo',destination_history:[{previous_maps_link:''}]}:{})});
assert.match(say({location:{lat:1,lng:2}}),/localização atualizada/);
assert.match(say({history:true}),/localização atualizada/);
assert.match(say({reference:'Portão azul'}),/nova referência/);
assert.match(say({}),/endereço informado anteriormente/);
assert.match(say({}),/Não haverá cobrança de uma nova taxa/);
assert.match(say({fee_cents:500,fee_state:'accepted'}),/taxa combinada de R\$\s5,00 será cobrada/);
assert.match(say({fee_cents:500,fee_state:'proposed'}),/Você confirma\?/);

// Painel: três condições; a indefinida não confirma nada.
const panel=fs.readFileSync(path.join(root,'components/operation/RedeliveryRequestPanel.tsx'),'utf8');
for(const option of ['Sem cobrança adicional','Cobrar nova taxa de entrega','Definir posteriormente'])assert.ok(panel.includes(option));
assert.match(panel,/disabled=\{disabled \|\| terms === 'later'/);
console.log('R15 retentativas: cartão, mensagens por cenário e condições: OK');
