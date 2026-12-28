'use strict';
// Regra do dono (28/12/2026): Pix antecipado só sai confirmado; na entrega/retirada sai com cobrança pendente.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const src=fs.readFileSync('lib/integration/site-order.ts','utf8'),store=fs.readFileSync('store/useAppStore.ts','utf8');
const part=src.slice(src.indexOf('export const sitePixMoment'),src.indexOf('export function isSiteOrderAwaitingConfirmation'));
const out=ts.transpileModule(part,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};new Function('module','exports',out)(m,m.exports);
const {isSitePixAwaitingAdvance:hold,sitePixMoment}=m.exports;
const base={source_system:'dfl_site',site_pix_moment:'antecipado',payment_method:'pix',is_paid:false};
assert.equal(hold(base),true,'antecipado sem confirmação segura a saída');
assert.equal(hold({...base,is_paid:true}),false,'confirmado segue o fluxo normal');
assert.equal(hold({...base,payment_state:'paid'}),false);
assert.equal(hold({...base,site_pix_moment:'entrega'}),false,'Pix na entrega sai pendente');
assert.equal(hold({...base,site_pix_moment:undefined}),false,'pedido sem escolha não é bloqueado');
assert.equal(hold({...base,payment_method:'dinheiro'}),false,'troca de forma de cobrança libera');
assert.equal(hold({...base,source_system:undefined}),false,'pedido manual não é afetado');
assert.equal(hold({...base,completed:true}),false);
assert.equal(sitePixMoment('entrega'),'entrega');assert.equal(sitePixMoment('qualquer'),undefined);
// Todas as portas de saída usam a mesma regra: conferência, saída, entrada em rota iniciada, transferência e retirada.
assert((store.match(/isSitePixAwaitingAdvance/g)||[]).length>=8,'alguma porta de saída ficou sem a regra');
// Troca do momento pelo gestor: não é etapa do pedido e não trava o que já saiu.
const persistence=fs.readFileSync('lib/integration/server/siteOrderPersistence.ts','utf8');
assert(persistence.includes("paymentMomentOnly===true ? delivery.site_order_timeline"),'troca de momento virou etapa');
assert(persistence.includes("incomingPixMoment=undefined"),'pedido na rua passou a exigir antecipação');
console.log('OK Pix antecipado x Pix na entrega: saída e retirada protegidas');
