#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const s=fs.readFileSync('app/entregas/nova/page.tsx','utf8');
const edit=fs.readFileSync('app/entregas/editar/page.tsx','utf8');
let n=0;const ok=(x,label)=>{assert.ok(x,'R58 WHATSAPP '+label);n++};
ok(ts.createSourceFile('nova.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length===0,'TSX valido');
ok(s.includes('const [whatsappNoticeRequested, setWhatsappNoticeRequested] = useState(true);'),'preferencia inicia marcada no formulario novo');
ok(s.includes('checked={whatsappNoticeRequested}') && s.includes('setWhatsappNoticeRequested(event.target.checked)'),'preferencia pode ser desmarcada');
const source=fs.readFileSync('lib/integration/manualMessagingPolicy.ts','utf8');
function pure(source,filename,deps={}){
 const code=ts.transpileModule(source,{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};new Function('require','module','exports',code)(id=>{if(!Object.hasOwn(deps,id))throw Error(id);return deps[id]},mod,mod.exports);return mod.exports;
}
const phone=pure(fs.readFileSync('lib/phone.ts','utf8'),'phone.ts');
const {manualOrderNoticeEligible,manualOrderConsentAtSave}=pure(source,'manualMessagingPolicy.ts',{'../phone':phone});
const base={phone:'34999990000',customerName:'Cliente Teste',origin:'loja',orderId:'test',fulfillmentMode:'delivery',extraOrders:0,requested:true,submitted:true};
const consent=patch=>manualOrderConsentAtSave({...base,...patch});
ok(Boolean(consent({})),'salvar marcado autoriza somente o destinatário atual');
ok(consent({phone:'+55 34 99999-0000'})===consent({})&&consent({phone:'5534999990000'})===consent({}),'DDI brasileiro válido e formato nacional identificam o mesmo destinatário');
ok(Boolean(consent({phone:'553499992756'})),'DDI 55 sem máscara seguido de telefone fixo válido não é DDD excedente');
for(const patch of [{requested:false},{submitted:false},{phone:''},{phone:'(55) 34999-92756'},{customerName:''},{origin:'ifood',extraOrders:1},{origin:'food99',fulfillmentMode:'external_delivery'},{origin:'loja',fulfillmentMode:'counter'}])ok(consent(patch)===null,'bloqueio: '+JSON.stringify(patch));
for(const patch of [{phone:'34999990001'},{customerName:'Outro Cliente'},{orderId:'other'},{origin:'keeta'},{fulfillmentMode:'pickup'}])ok(consent(patch)&&consent(patch)!==consent({}),'autorização individual: '+JSON.stringify(patch));
for(const origin of ['ifood','food99','keeta']){
 ok(Boolean(consent({origin,fulfillmentMode:'external_delivery',allowExternalKitchen:true})),'external kitchen-only consent '+origin);
 ok(Boolean(consent({origin,fulfillmentMode:'pickup'})),'consentimento explícito da retirada '+origin);
 ok(consent({origin,fulfillmentMode:'pickup',extraOrders:1})===null,'lote de retirada não herda opt-in '+origin);
}
ok(manualOrderNoticeEligible(base)&&!manualOrderNoticeEligible({...base,phone:''}),'controle visível somente com telefone válido');
ok(s.includes('const consentRecipientKey = manualOrderConsentAtSave({phone, customerName, origin, orderId, fulfillmentMode, extraOrders: extraIfoodOrders.length, requested: whatsappNoticeRequested, submitted: true, allowExternalKitchen: true});')&&s.indexOf('const consentRecipientKey =')>s.indexOf('const handleSubmit = async'),'consentimento materializado no envio explícito do formulário');
ok(s.includes('const notifyWhatsapp = Boolean(consentRecipientKey);')&&s.includes('if (noticeSelected && !notifyWhatsapp)'),'sem identidade não salva autorizado');
ok(s.includes('Ao salvar marcado, confirmo que o cliente autorizou')&&s.includes('Salvar e autorizar avisos'),'ato explícito no botão de salvar');
ok(!s.includes('Confirmar autorização')&&!s.includes('setConfirmedWhatsappRecipient'),'sem dupla confirmação');
ok(edit.includes('checked={manualNoticeSelected}')&&edit.includes("setR74ConsentKey(checked?currentR74ConsentKey:'')")&&edit.includes("setRecoverNoticeKey('')"),'edição vincula controle único ao destinatário e limpa seleção obsoleta');
ok(s.includes('notify_whatsapp:notifyWhatsapp,manual_order_items:origin'), 'campo enviado depende do opt-in efetivo');
ok(s.includes('manual_messaging_opt_in_v1:')&&s.includes('notifyWhatsapp'),'policy de envio depende de opt-in efetivo');
ok(edit.includes('setNotifyWhatsapp(delivery.notify_whatsapp || false);'),'edicao preserva escolha gravada no pedido existente');
ok(s.includes('manualOrderNoticeEligible({phone, origin, fulfillmentMode, extraOrders: extraIfoodOrders.length, allowExternalKitchen: true})') && !s.includes('setNotifyWhatsappPreference'), 'marketplaces nao herdam opt-in presumido');
console.log(`R58 WHATSAPP DEFAULT OK | ${n} contratos sem enviar mensagens.`);
