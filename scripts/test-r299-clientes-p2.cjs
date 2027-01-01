#!/usr/bin/env node
'use strict';
// R299 P2 - test hermetico, sem rede, Firestore, WhatsApp ou alteracao de clientes.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
let checks=0;
function ok(cond,label){assert.ok(cond,`R299 P2: ${label}`);checks++;console.log('OK R299 P2:',label)}
const read=p=>fs.readFileSync(p,'utf8');
const files=[
 'app/page.tsx',
 'components/customers/CustomerForm.tsx',
 'app/clientes/page.tsx',
 'app/clientes/duplicados/page.tsx',
 'app/clientes/details/page.tsx'
];
for(const file of files){
 const parsed=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 ok(!parsed.parseDiagnostics.length,`AST JSX ${file} (${parsed.parseDiagnostics.map(x=>x.messageText).join(', ')})`);
}
const home=read(files[0]);
const presentation={exports:{}};
new Function('require','module','exports',ts.transpileModule(read('lib/delivery-presentation.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(id==='@/lib/operational-address')return {canonicalizeOperationalAddress:v=>({address:v||''})};throw Error(id)},presentation,presentation.exports);
const {externalPlatformDeliveryLabel,deliveryCustomerDisplayName}=presentation.exports;
for(const [origin,label] of [['ifood','Entrega iFood'],['food99','Entrega 99Food'],['keeta','Entrega Keeta'],['loja','Entrega pela plataforma']])ok(externalPlatformDeliveryLabel({origin})===label,'canal comercial distinto: '+origin);
ok(home.includes('const platformDeliveryLabel=externalPlatformDeliveryLabel;')&&home.includes('platformCounts.map')&&home.includes("food99:'border-amber-400/25 bg-amber-400/10 text-amber-300'")&&home.includes("keeta:'border-keeta/25 bg-keeta/10 text-keeta-soft'")&&home.includes("ifood:'border-red-500/25 bg-red-500/10 text-red-300'"),'Home utiliza a função real, contagens e cores distintas');
ok(deliveryCustomerDisplayName({origin:'ifood',customer_name:'p0d130050829'})==='Cliente iFood','não expõe ID bruto como nome');
ok(deliveryCustomerDisplayName({origin:'food99',customer_name:'12345',order_id:'12345'},'Nome válido')==='Nome válido','nome vinculado tem precedência');
ok(deliveryCustomerDisplayName({origin:'keeta',customer_name:'Maria de Teste'})==='Maria de Teste','nome válido é preservado');
ok(deliveryCustomerDisplayName({origin:'loja',customer_name:'fixture',customer_id:'fixture'})==='Cliente não informado','ID vinculado não vira nome');
const orderRow=read('components/deliveries/OrderSummaryRow.tsx');
ok((home.match(/<OrderSummaryRow /g)||[]).length===2&&orderRow.includes('deliveryCustomerDisplayName(order)')&&orderRow.includes('<DeliveryOriginBadge channel={deliveryChannel(order)}')&&orderRow.includes('deliveryCommercialNumber(order)'),'cards ativos e concluídos usam a mesma apresentação comercial (DE15)');
const form=read(files[1]);
for(const x of ["['ifood','iFood',Smartphone]","['food99','99Food',ShoppingBag]","['keeta','Keeta',ShoppingBag]","['loja','Loja',Store]","value==='keeta'?'bg-keeta text-zinc-950'",'setOrigin(value)','exclude_from_rankings:excludeRankings','exclude_from_analytics:excludeAnalytics'])ok(form.includes(x),'formulario preserva '+x);
ok(!/(?:getDocs|onSnapshot|runTransaction|setDoc)\s*\(/.test(form),'formulario nao adiciona consultas diretas');
const list=read(files[2]);
for(const x of ['const [compactCards,setCompactCards]=useState(true)', 'ranked.slice(0,3)','ranked.slice(0,rankLimit)','setRankSheet(\'ranking\')', 'aria-pressed={compactCards}', '{!compactCards&&<div', "['keeta','Keeta']", 'customerOrigin===\'keeta\''])ok(list.includes(x),'listagem preserva '+x);
ok(list.indexOf('aria-label="Inteligência de clientes"')<list.indexOf('data-customer-id=')&&list.includes('ranked.length>rankLimit'),'ranking acessível antes do diretório, universo completo por paginação');
const dup=read(files[3]);
for(const x of ['const allCandidates = useMemo(', 'const candidates = useMemo(', 'groupsCount', 'value={search}', 'setVisibleCount(30)', 'candidates.slice(0, visibleCount).map', 'Toque para comparar','<details','<DuplicateGuide'])ok(dup.includes(x),'revisao preserva '+x);
const guideSource=require('fs').readFileSync('components/customers/DuplicateGuide.tsx','utf8');
for(const x of ["action: 'check'","action: 'merge', sourceId: row.customer.id, targetId: keeper.customer.id, automatic: false",'running.current','disabled={busy || !eligible.length}'])ok(guideSource.includes(x),'unificacao guiada preserva '+x);
ok(!/\b(?:getDocs|onSnapshot|runTransaction|setDoc)\s*\(/.test(dup),'duplicados nao adicionam acesso remoto direto');
const detail=read(files[4]);
ok(detail.includes('const [historyLimit,setHistoryLimit]=useState(8)'), 'ficha inicia com historico compacto');
ok(detail.includes('stats.deliveries.slice(0,historyLimit)')&&detail.includes('const next=historyLimit+24;setHistoryLimit(next);writeVisualLimit(historyKey,next)')&&detail.includes('readVisualLimit(historyKey,8)'), 'ficha preserva navegacao progressiva de pedidos');
ok(detail.includes("customer.origin==='keeta'?'Keeta':")&&detail.includes("'não registrada'"), 'ficha preserva identidade Keeta R299 P1');
const pre=read('scripts/pre-apk.cjs');
ok(pre.includes("'scripts/test-r299-clientes-p2.cjs'")&&pre.includes("'scripts/test-r299-core-p1.cjs'"),'PRE-APK inclui P1 e P2');
console.log(`R299 P2 APROVADA: ${checks} validacoes locais, zero rede e sem modificacao de dados.`);
