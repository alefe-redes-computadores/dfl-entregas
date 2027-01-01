#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
let checks=0;
function ok(condition,message){assert.ok(condition,'R90: '+message);console.log('OK R90:',message);checks++;}
function read(f){return fs.readFileSync(f,'utf8')}
const files=[
 'app/page.tsx',
 'components/home/ClosedRoutesSection.tsx',
 'components/home/LazyClosedRouteCard.tsx',
 'components/home/DeliveryCard.tsx',
 'scripts/pre-apk.cjs',
];
for(const f of files){
 const text=read(f);
 if(!f.endsWith('.cjs')){
   const tree=ts.createSourceFile(f,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
   ok(tree.parseDiagnostics.length===0,`TSX válido ${f}`);
 }
}
const home=read('app/page.tsx');
const closed=read('components/home/ClosedRoutesSection.tsx');
const lazy=read('components/home/LazyClosedRouteCard.tsx');
const card=read('components/home/DeliveryCard.tsx');
const pre=read('scripts/pre-apk.cjs');
// Paginação limita montagem, jamais a contagem financeira e operacional.
ok(home.includes('useState(8)'),'Home inicia com oito pedidos comerciais');
ok(home.includes('pendingStoreOrders.slice(0, storeOrdersVisibleLimit).map('),'somente oito pendentes são montados inicialmente');
ok(home.includes('completedStoreOrdersOpen && (')&&home.includes('visibleCompletedOrders.slice(0, completedStoreOrdersVisibleLimit).map('),'concluídos só renderizam após expansão, limitados a oito');
ok(home.includes('const next=storeOrdersVisibleLimit+12;setStoreOrdersVisibleLimit(next);writeVisualLimit('),'pedidos restantes são acessíveis progressivamente');
ok(home.includes('pendingStoreOrders.length > storeOrdersVisibleLimit')&&home.includes('visibleCompletedOrders.length > completedStoreOrdersVisibleLimit'),'botões só aparecem se houver itens ocultos na respectiva seção');
ok(home.includes('const next=completedStoreOrdersVisibleLimit+12;setCompletedStoreOrdersVisibleLimit(next);writeVisualLimit('),'concluídos restantes também podem ser acessados progressivamente');
ok(home.includes("const homeVisualScope = `home:${selectedDateKey}:${globalMotoboy || 'all'}`")&&home.includes('readVisualLimit(`${homeVisualScope}:store-limit`,8)')&&home.includes('readVisualLimit(`${homeVisualScope}:completed-limit`,5)')&&home.includes('[selectedDateKey, homeVisualScope]'),'limites isolados por período e motoboy, com padrão oito (pendentes) e cinco (concluídos) em contexto novo');
ok(home.includes('const ordersDoDia=ordersForContext(deliveries,routeIndex,selectedDateKey,globalMotoboy)')&&home.includes('const faturamentoTotal = ordersDoDia.reduce(')&&home.includes('summaryValue=liveContext?faturamentoTotal:distributionOrders.reduce('),'faturamento inclui a lista total, não a fatia visual');
ok(home.includes('const pickupCount =')&&home.includes('const counterCount =')&&home.includes('const platformCount ='),'contagem de todas as modalidades preservada');
ok(home.includes('isPrivacyMode')&&home.includes('Valor dos pedidos')&&home.includes('Valor dos concluídos'),'privacidade mantida no painel');
// Histórico leve, só monta quando necessário e preserva acesso aos detalhes.
ok(closed.includes('recentFirst.slice(0, visibleLimit)'),'histórico mantém paginação de rotas');
ok(closed.includes('changeLimit(visibleLimit + 10)')&&closed.includes('setVisibleLimit(next);writeVisualLimit(limitKey,next)'),'histórico completo pode ser alcançado');
ok(closed.includes('motoboyById.get(groupKey.slice(3))')&&closed.includes("const groupKey=personId?'id:'+personId:'legacy:'+route.id"),'agrupamento dos motoboys preservado');
ok((closed.match(/<LazyClosedRouteCard [^>]*key=\{route\.id\} route=\{route\} orderCount=\{deliveries\?counts\.get\(route\.id\)\|\|0:undefined\}/g)||[]).length===2&&!closed.includes('<RouteAccordion'),'rotas fechadas usam preview de custo reduzido');
ok(!closed.includes('<RouteAccordion'),'histórico recolhido não monta accordion pesado');
ok(lazy.includes('memo(function LazyClosedRouteCard'),'prévia memoizada por rota');
ok(lazy.includes('if (showDetails)'),'accordion é montado somente quando usuário solicita');
ok(lazy.includes('<RouteAccordion route={route} defaultOpen={true} hideMotoboyActions={hideMotoboyActions} onCollapse={()=>changeDetails(false)} />')&&closed.includes('hideMotoboyActions={hideMotoboyActions}'),'todos os detalhes antigos continuam acessíveis');
ok(lazy.includes('changeDetails(false)')&&lazy.includes('setShowDetails(next)')&&lazy.includes('writeAccordionFlag(visualKey,next)'),'recolher desmonta o accordion e libera os recursos');
ok(!lazy.includes('useAppStore')&&!lazy.includes('onSnapshot')&&!lazy.includes('getDocs('),'prévia não cria listener Firestore/Zustand adicional');
ok(lazy.includes('aria-expanded={false}')&&read('components/home/RouteAccordion.tsx').includes('aria-expanded={isOpen}')&&read('components/home/RouteAccordion.tsx').includes('onCollapse();'),'histórico com estado acessível');
// Gesto segue semântica R82; animação agora limitada a um frame visual.
ok(card.includes('swipeFrameRef = useRef<number | null>(null)'),'um único quadro de animação ativo por cartão');
ok(card.includes('if (swipeFrameRef.current === null)'),'eventos de toque coalescidos');
ok(card.includes('window.requestAnimationFrame'),'transform é aplicado no ritmo da tela');
ok(card.includes('window.cancelAnimationFrame(swipeFrameRef.current)'),'frame agendado é cancelado ao terminar ou interromper');
ok(card.includes('useEffect(() => () => {'),'desmontagem também cancela frames pendentes');
ok(card.includes('style.willChange = \'auto\'')&&card.includes('style.willChange = \'transform\''),'camada GPU só durante gesto horizontal');
ok(card.includes('translate3d(${swipeOffsetRef.current}px,0,0)'),'composição acelerada na movimentação');
ok(card.includes('if (Math.abs(dx) < 88 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;'),'limiar e proteção contra gesto diagonal preservados');
ok(card.includes("if (dx < 0 && swipeCanCompleteOrUndo) void handleTriggerAction('complete')")&&card.includes("if (dx > 0) void handleTriggerAction('expand')"),'baixa, desfazer e expansão preservam suas direções');
ok(card.includes('touchAction: \'pan-y\''),'rolagem vertical do Android preservada');
ok(card.includes('onTouchCancel={handleTouchCancel}'),'cancelamento de gestos continua seguro');
ok(home.includes('[...completedProjection.visible].sort(')&&home.includes('completedOrderProjection(completedStoreOrders,completedOrigin,completedReview'),'filtro visual preserva universo concluído');
ok(!lazy.includes('firebase')&&!home.includes('collection(db,')&&!card.includes('collection(db,'),'sem consultas Firestore adicionais');
const scripts=[...pre.matchAll(/^\s*'(scripts\/[^']+\.cjs)'/gm)].map(m=>m[1]);
ok(pre.includes("'scripts/test-v112-r90-home-card-performance.cjs'"),'contrato R90 registrado no pré-APK');
ok(scripts.length>200&&new Set(scripts).size===scripts.length,'pré-APK preserva lista de testes sem duplicatas');
for(const tag of ['r85-message-policy','r86-form-feedback','r87-operational-cards','r88-home-settlement','r89-performance'])ok(pre.includes(tag),`contratos ${tag} preservados`);
console.log(`V112 R90: ${checks} contratos de Home, histórico e gesto aprovados.`);
