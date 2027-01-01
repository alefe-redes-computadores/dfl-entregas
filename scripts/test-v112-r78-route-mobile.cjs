#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');let count=0;
const ok=(v,m)=>{assert.ok(v,'R78: '+m);count++;console.log('✓ '+m)};
for(const file of ['components/home/DeliveryCard.tsx','app/loja/page.tsx','lib/delivery-presentation.ts']){
 const ast=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 ok(ast.parseDiagnostics.length===0,'TypeScript/JSX '+file);
}
const card=read('components/home/DeliveryCard.tsx'),store=read('app/loja/page.tsx');
ok(card.includes('moveDeliveryToIndex(route.id, delivery.id, boundedTarget)'),'reordenacao usa store existente por parada');
ok(card.includes("route.status === 'aberta' && !delivery.completed")&&card.includes('pendingCount > 1'),'nao move rota fechada ou parada concluida');
ok(require('./lib/design-contracts.cjs').visibleGroup(card,'Subir ou descer parada')&&!card.includes('rounded-xl border border-zinc-800 bg-zinc-950 sm:flex'),'setas voltaram ao Android');
ok(card.includes('Mover uma posição para cima')&&card.includes('Mover uma posição para baixo')&&card.includes('disabled={reorderBusy || (position || 1) <= 1}'),'setas acessiveis, bloqueio por operacao e limites');
ok(card.includes('setMoveSheetOpen(true)')&&card.includes('toggleStopLock')&&card.includes('moveSheetOpen'),'move sheet e fixar permanecem');
ok(!card.includes('toggleDeliveryExpansion(item.id, false)')&&!card.includes('if (delivery.is_expanded) toggleDeliveryExpansion(delivery.id, false)'), 'abrir um cartão não fecha os demais nem reinicializa ao montar');
ok(card.includes('toggleDeliveryExpansion(delivery.id, !isExpanded)'),'minimizar continua explícito');
ok(card.includes('aria-label="Minimizar esta parada"') && card.includes('aria-label="Expandir detalhes da parada"') && card.includes('openOrderDetails(delivery.id);\n          }}') && !card.includes('toggleDeliveryExpansion(delivery.id, !isExpanded);\n          }}') && card.includes("if (dx > 0) void handleTriggerAction('expand');") && card.includes('aria-label="Abrir ficha individual do pedido"') && !card.includes('Expandir detalhes da parada" className="ml-auto'), 'toque no cartão abre a ficha; arraste à direita expande; alternativa acessível aos gestos');
ok(card.includes('channelStyle.rail')&&card.includes('data-dfl-origin-rail')&&card.includes('w-[3px]')&&card.includes('<DeliveryOriginBadge channel={visualOrigin} square/>'),'RT01-R3: faixa relacional discreta, badge oficial e ícones Lucide');
for(const label of ["label: 'IFOOD'","label: '99FOOD'","label: 'SITE'","label: 'LOJA'","label: 'MISTO'"])ok(card.includes(label),'origem distinta '+label);
ok(!card.includes("label: 'WHATSAPP'"),'origem WhatsApp não substitui Loja');
ok(card.includes('mixedOrigins')&&card.includes('deliveryChannel(item) !== visualOrigin'),'paradas multi-origem nao apresentam bandeira falsa');
const compras=store.indexOf("router.push(withCurrentOperationalReturnTo('/abastecimentos',true))"),estoque=store.indexOf("router.push(withCurrentOperationalReturnTo('/estoque',true))"),gestao=store.indexOf('id="dfl-loja-gestao"');
ok(gestao>0&&compras>gestao&&estoque>compras&&!store.includes('showManagement'),'Compras e Estoque diretamente no grupo Gestão, sem funil');
ok(store.includes("router.push(withCurrentOperationalReturnTo('/clientes',true))")&&store.includes("router.push(withCurrentOperationalReturnTo('/equipe',true))")&&store.includes('id="dfl-loja-gestao"')&&store.includes('Pessoas e entregadores · acesso imediato')&&store.includes("router.push(withCurrentOperationalReturnTo('/motoboys',true))")&&store.includes('Pessoas e equipe'),'Gestão e clientes existentes mantidos');
// Check real source authority (not hardcoded visual guesses).
const presentation=read('lib/delivery-presentation.ts');
const js=ts.transpileModule(presentation,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};
vm.runInNewContext(`(function(require,module,exports){${js}\n})`,{}, {filename:'lib/delivery-presentation.ts'})(id=>{if(id==='@/lib/operational-address')return {canonicalizeOperationalAddress:v=>({address:v||''})};throw Error('dep unexpected '+id)},mod,mod.exports);
const channel=mod.exports.deliveryChannel;
ok(channel({origin:'ifood'})==='ifood','origem iFood vermelha');
ok(channel({origin:'food99'})==='food99','origem 99Food amarela');
ok(channel({origin:'loja'})==='store','WhatsApp/Instagram/presencial continuam Loja verde');
ok(channel({origin:'ifood',source_system:'dfl_site'})==='site','pedido do Site prevalece azul');
ok(channel({origin:'loja',source_system:'dfl_entregas'})==='store','pedido local da Loja não herda azul do Site');
ok(channel({origin:'loja',source_system:'dfl_site'})==='site','pedido realmente integrado preserva autoridade Site');
ok(channel({})==='unknown'&&channel({origin:'unrecognized'})==='unknown','origem ausente ou desconhecida é neutra, sem inferência');
ok(read('scripts/pre-apk.cjs').includes('scripts/test-v112-r78-route-mobile.cjs'),'R78 integrada no PRE-APK');
console.log(`R78: ${count} verificacoes reais/estruturais aprovadas`);
